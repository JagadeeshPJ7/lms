import { allowed, available, tasks, type Role, type Task } from "./catalog";
import { findGuides } from "./guide";
import type { Message } from "./chat";

// Resolve common commands without sending any text to a model. Use exact
// commands only. A request with extra details must not silently lose them.
const commands: [Task, RegExp][] = [
  ["attendance", /^(attendance|attendance rate|attendance percentage)$/],
  ["grades", /^(grades?|marks|scores|grades and feedback)$/],
  ["deadlines", /^(pending (work|assignments|homework)|upcoming deadlines|due dates|assignments|deadlines|due|due next|homework)$/],
  ["progress", /^(academic progress|progress|report card|dashboard|performance)$/],
  ["certificates", /^(certificates?|credentials)$/],
  ["announcements", /^(announcements?|news|updates)$/],
  ["courses", /^(courses|classes|course catalog)$/],
  ["jobs", /^(jobs|job openings|open positions)$/],
  ["applications", /^(job applications|applications)$/],
  ["activity", /^(activity|audit logs?|recent activity)$/],
  ["organizations", /^(organizations|institutes)$/],
  ["people", /^(users|people|roles|people and roles)$/],
  ["roster", /^(roster|enrolled students|students)$/],
  ["submissions", /^(submissions|student work)$/],
  ["quizzes", /^(quiz scores|quizzes)$/],
  ["addQuiz", /^(make|create|publish) (a )?quiz$/],
  ["addAssignment", /^(add|create|publish) (an? )?assignment$/],
  ["recordAttendance", /^(take|mark|record) attendance$/],
  ["announce", /^(write|post|create) (an? )?announcement$/],
  ["enroll", /^(enroll|enrol|join)( in)? (a )?course$/],
  ["submit", /^submit (my |an? )?(work|assignment|homework)$/],
  ["createCourse", /^(add|create) (a )?course$/],
  ["createOrg", /^(add|create) (an? )?(institute|organization)$/],
  ["linkFamily", /^link (a )?parent( and student)?$/],
  ["postJob", /^(post|publish) (a )?job$/],
];

export function localRequest(role: Role, items: {label:string;href:string}[], query: string) {
  const clean = query.toLowerCase().replace(/[’]/g, "'").trim().replace(/[.!?]+$/, "").replace(/^please /,"").replace(/ please$/,"");
  const intent = clean.replace(/^(?:show|list|check|find|view|see|display|get|open|what is|what are|what's|how is|give)(?: me)? /,"")
    .replace(/^(?:my |the )?(?:child's |student's )?(?:current |latest )?/,"");
  const task = available(role).find(k => tasks[k].title.toLowerCase() === clean) ??
    commands.find(([name, pattern]) => allowed(role, name) && pattern.test(intent))?.[0];
  if (task) return { task };
  if (/^(how (do|can) i|where (do|can) i|where is|where are) /.test(clean)) {
    const guide = findGuides(items, clean)[0];
    if (guide) return { text: guide.answer, href: guide.href, label: guide.label };
  }
  return null;
}

type DeviceModel = {
  availability: () => Promise<string>;
  create: (options: { signal: AbortSignal; initialPrompts: {role:string;content:string}[] }) =>
    Promise<{prompt: (text:string, options:{signal:AbortSignal}) => Promise<string>; destroy:()=>void }>;
};
function model() {
  return (globalThis as typeof globalThis & { LanguageModel?: DeviceModel }).LanguageModel;
}
export async function deviceReady() {
  // Never initiate a model download. Only use an already available browser model.
  try { return await model()?.availability() === "available"; } catch { return false; }
}
export async function deviceAnswer(messages: Message[], signal: AbortSignal) {
  const api = model();
  if (!api || !(await deviceReady())) throw new Error("General AI chat isn’t connected here. Try a workspace request or open Tasks.");
  const session = await api.create({ signal, initialPrompts: [
    { role: "system", content: "You are INAVAP AI. Answer general questions on any topic in clear language with examples. For graded work, coach with hints. You have no access to records, accounts or systems. Direct workspace requests to Tasks and never claim to have performed an action." },
    ...messages.slice(0,-1),
  ] });
  try { return (await session.prompt(messages[messages.length-1].content, {signal})).trim().slice(0, 7900); }
  finally { session.destroy(); }
}
