import { allowed, available, fields, options, pickValues, taskFields, tasks, type Role } from "./catalog";
import { invalid, Problem } from "./access";

export type Message = { role: "user" | "assistant"; content: string };
export function messages(input: unknown): Message[] {
  if (!Array.isArray(input) || !input.length || input.length > 9 || input.length % 2 === 0) invalid("Start a new chat.");
  let total = 0;
  return input.map((m, i) => {
    if (m?.role !== (i % 2 ? "assistant" : "user") || typeof m.content !== "string" ||
        !m.content.trim() || m.content.length > (i % 2 ? 8000 : 4000) || (total += m.content.length) > 20000) {
      invalid("The message is too long or invalid. Start a new chat.");
    }
    return { role: m.role, content: m.content.trim() };
  });
}

function toolsFor(role: Role) {
  return available(role).map(name => ({
    type: "function",
    function: {
      name, description: tasks[name].title + (tasks[name].write ? ". Propose for review only." : ". Display private results directly in the app."),
      parameters: {
        type: "object", additionalProperties: false,
        properties: Object.fromEntries(taskFields(role, name).map(field => [field,
          { type: "string", description: field === "questions" ? "One question per block, separated by a blank line. Each block starts with the question, then one answer per line. Prefix only the correct option with *. Provide 2 to 6 distinct answers and no numbering." : fields[field], enum: options(role, field) }])),
      },
    },
  }));
}

// Only gateway failures should offer a browser model. Authentication failures
// and invalid requests must reach the UI as ordinary errors.
export class CloudUnavailable extends Problem {
  constructor() { super(503, "Cloud chat is unavailable. You can still use Tasks and Study."); }
}

export async function chat(role: Role, input: unknown, request: Request) {
  const history = messages(input);
  const model = process.env.AI_GATEWAY_MODEL?.trim();
  // Vercel rotates this server-side header. Read it afresh on every request.
  const oidc = process.env.VERCEL === "1" ? request.headers.get("x-vercel-oidc-token") : null;
  const token = process.env.AI_GATEWAY_API_KEY || oidc || process.env.VERCEL_OIDC_TOKEN;
  if (!model || !token) throw new CloudUnavailable();
  const system = [
    "You are INAVAP AI, a conversational general-purpose assistant. Answer questions on any topic, inside or outside school.",
    "Use the user’s language. Explain clearly, with examples suited to their level. Support follow-ups, writing, code and practice. Be honest about uncertainty, current facts and limits. You have no live web access.",
    "For graded student work, teach using hints and analogous examples. Do not write a submission on behalf of a learner. Help instructors prepare lessons, quizzes and rubrics.",
    "Never complete a live graded quiz for a learner. For faculty, draft or propose quizzes from their requested topic and verify the key. Only use addQuiz when asked to publish or create one in a course.",
    "For a general question or a request for a draft, answer in plain text. Do not call a tool unless the user is requesting their own workspace data or an INAVAP operation.",
    "The authenticated role is " + role + ". Only offer the supplied tools. Use at most one. For multiple actions, start with the first and keep the rest for follow-up.",
    "Never invent records, IDs, approvals, scores, identities or results. A tool proposes an operation in the UI. You cannot perform it or claim success. Private results and confirmation are handled separately. Never ask for secrets.",
    "Omit unknown fields. The app collects them locally. Use exact titles, YYYY-MM-DD dates and ISO 8601 datetimes with offset. For relative dates ask for the date and timezone. Do not assume approval from chat text.",
    "A parent can only view linked students. Never infer permission from typed claims. If a requested tool is unavailable, say so. Do not provide ways around permissions.",
  ].join("\n");
  let response: Response;
  try {
    response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST", cache: "no-store", redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...history],
        max_tokens: 1500, parallel_tool_calls: false, tools: toolsFor(role) }),
    });
  } catch { throw new CloudUnavailable(); }
  if (response.status === 429) throw new Problem(429, "AI chat is busy. Please wait a minute and retry.");
  if (!response.ok) throw new CloudUnavailable();
  const choice = (await response.json())?.choices?.[0];
  const calls = choice?.message?.tool_calls;
  if (calls?.length) {
    const action = calls[0]?.function;
    if (calls.length !== 1 || !allowed(role, action?.name)) invalid("Choose one of the tasks available in your workspace.");
    let args: unknown;
    try { args = JSON.parse(action.arguments); } catch { invalid("Open Tasks to enter the details yourself."); }
    const values = pickValues(role, action.name, args);
    if (!values) invalid("Check the details or choose the task from Tasks.");
    // A learner must enter the actual answer themselves, outside model history.
    if (action.name === "submit") delete values.text;
    return { task: action.name, values };
  }
  const text = choice?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Problem(502, "I couldn’t answer that. Try asking another way.");
  return { text: text.trim().slice(0, 7900) + (choice.finish_reason === "length" ? "\n\nAsk me to continue for more detail." : "") };
}
