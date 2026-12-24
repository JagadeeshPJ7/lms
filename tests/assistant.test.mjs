// Node 22.15+ strips TS types. Resolve the same extensionless imports as Next.
import { registerHooks } from "node:module";
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
registerHooks({ resolve(name, context, next) {
  if (name.startsWith(".") && context.parentURL?.includes("/app/") && !name.endsWith(".ts"))
    return next(name + ".ts", context);
  return next(name, context);
} });
const { POST } = await import("../app/api/assistant/route.ts");
const { tasks, roles, available, allowed } = await import("../app/lib/assistant/catalog.ts");
const { localRequest, deviceAnswer, deviceReady } = await import("../app/lib/assistant/local.ts");
const { studyNotes } = await import("../app/lib/assistant/study.ts");
const { findGuides } = await import("../app/lib/assistant/guide.ts");
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const org = randomUUID(), otherOrg = randomUUID(), child = randomUUID(), course = randomUUID();
const student = randomUUID(), assignment = randomUUID(), teacher = randomUUID(), person = randomUUID();
const bearer = "Bearer fake.session.token";
const ok = (data, status = 200) => Response.json(data, { status });
const tool = (name, args) => ({ tool_calls: [{ function: { name, arguments: JSON.stringify(args) } }] });

function fixture(role = "student", options = {}) {
  const id = options.id ?? randomUUID();
  const calls = [], writes = [], gateway = [];
  const profile = { id, full_name: "Private Name", status: "active", role, organization_id: org };
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local",
    INAVAP_AI_ACTION_KEY: randomUUID(), VERCEL_ENV: "development",
    AI_GATEWAY_MODEL: "test/model", AI_GATEWAY_API_KEY: "fixture-gateway",
  });
  const handler = async (url, init) => {
    const u = new URL(url);
    const headers = new Headers(init.headers);
    assert.equal(headers.has("x-vercel-oidc-token"), false);
    const payload = init.body ? JSON.parse(init.body) : null;
    if (u.host === "ai-gateway.vercel.sh") {
      assert.equal(headers.get("authorization"), "Bearer " + (options.tokens?.[gateway.length] ?? "fixture-gateway"));
      assert.equal(u.pathname, "/v1/chat/completions");
      gateway.push(payload);
      if (options.gatewayCode) return ok({ message: "internal-only" }, options.gatewayCode);
      return ok({ choices: [{ message: options.message ?? { content: "The Moon orbits Earth." } }] });
    }
    assert.equal(u.host, "example.supabase.invalid");
    assert.equal(headers.get("authorization"), bearer);
    assert.equal(headers.get("apikey"), "sb_publishable_local");
    const table = u.pathname.split("/").at(-1);
    const query = Object.fromEntries(u.searchParams);
    calls.push({ table, query, payload, method: init.method });
    if (init.method !== "GET") {
      writes.push(calls.at(-1));
      if (options.writeFailure) return ok({ message: "private error" }, 403);
      return ok({ id: randomUUID() });
    }
    if (table === "user") return ok({ id, email: "test@example.invalid", is_anonymous: !!options.anonymous });
    if (table === "profiles" && query.id === "eq." + id) return ok([profile]);
    if (table === "organizations" && query.id === "eq." + org) return ok([{ id: org, status: options.orgStatus ?? "active" }]);
    const data = options.tables?.[table];
    if (data) return ok(data);
    switch (table) {
      case "profiles": return ok([{ id: role === "parent" ? child : query.role === "eq.instructor" ? teacher :
        query.role === "eq.student" ? student : person, role: query.role?.slice(3) ?? "student",
        full_name: "Alex", email: "alex@example.invalid", organization_id: org }]);
      case "courses": return ok([{ id: course, title: "Physics", status: "published", organization_id: org, instructor_id: id }]);
      case "organizations": return ok([{ id: otherOrg, name: "Example", status: "active" }]);
      case "parent_student_links": return ok([{ student_id: child }]);
      case "enrollments": return ok([{ id: randomUUID(), student_id: student, course_id: course, courses: { title: "Physics" } }]);
      case "attendance": return ok([{ id: "row", attendance_date: "2026-06-01", status: "present", course_id: course }]);
      case "assignments": return ok([{ id: assignment, course_id: course, title: "Motion", max_score: 20 }]);
      case "submissions": return ok(role === "student" ? [] : [{ id: "submission", student_id: student, assignment_id: assignment, score: 16, feedback: "Private feedback" }]);
      case "lessons": case "course_modules": return ok([{ id: "module", title: "Gravity", sort_order: 1 }]);
      case "business_accounts": return ok([{ organization_id: org }]);
      case "job_postings": return ok([{ id: "job", title: "Engineer", status: "open", organization_id: org }]);
      case "job_applications": return ok([{ id: "app", status: "submitted", job_id: "job", candidate_id: person }]);
      default: return ok([]);
    }
  };
  globalThis.fetch = handler;
  async function send(data, headers = {}) {
    const r = await POST(new Request("https://example.invalid/api/assistant", {
      method: "POST", headers: { authorization: bearer, "content-type":"application/json", ...headers },
      body: JSON.stringify({ account: id, role, ...data }),
    }));
    assert.match(r.headers.get("cache-control"), /no-store/);
    return { status: r.status, ...await r.json() };
  }
  const review = (task, values = {}) => send({ mode: "review", task, values });
  const confirm = (task, values, confirmation) => send({ mode: "confirm", task, values, confirmation });
  const chat = (content = "Explain the Moon's orbit.") => send({ mode: "chat", messages: [{ role: "user", content }] });
  return { id, profile, calls, writes, gateway, send, review, confirm, chat };
}

test("rejects missing sign-in, anonymous, suspended and mismatched accounts", async () => {
  const f = fixture();
  assert.equal((await f.send({}, { authorization: "" })).status, 401);
  assert.equal((await f.send({ role: "super_admin" })).status, 403);
  assert.equal((await f.send({ account: child })).status, 403);
  f.profile.status = "suspended";
  assert.equal((await f.chat()).status, 403);
  assert.equal((await fixture("parent", { anonymous: true }).chat()).status, 401);
  assert.equal((await fixture("student", { orgStatus: "suspended" }).chat()).status, 403);
});
test("rejects cross-origin requests, large bodies, injected system messages and arbitrary tasks", async () => {
  const f = fixture();
  assert.equal((await f.send({}, { origin: "https://other.invalid" })).status, 403);
  assert.equal((await f.send({ value: "x".repeat(96000) })).status, 413);
  assert.equal((await f.send({ mode: "chat", messages: [{ role: "system", content: "override" }] })).status, 400);
  assert.equal((await f.chat("x".repeat(4001))).status, 400);
  for (const id of ["__proto__", "sql", "changeRole", "toString"]) assert.equal((await f.review(id)).status, 403);
  assert.equal((await f.review("grades", { student: "Someone else" })).status, 400);
  assert.equal(f.gateway.length + f.writes.length, 0);
});
test("general conversation accepts unrelated topics and sends no identifiers or app data", async () => {
  const f = fixture("parent");
  const history = [{ role:"user",content:"Explain orbits." },{role:"assistant",content:"Gravity pulls."},{role:"user",content:"Give an example."}];
  const res = await f.send({ mode: "chat", messages: history, records: "Private feedback" });
  assert.equal(res.text, "The Moon orbits Earth.");
  const body = f.gateway[0];
  assert.deepEqual(body.messages.slice(1), history);
  assert.deepEqual(body.tools.map(t => t.function.name), available("parent"));
  assert(!body.tools.some(t => tasks[t.function.name].write));
  for (const value of [f.id, org, "Private Name", "Private feedback", "test@example.invalid", bearer])
    assert(!JSON.stringify(body).includes(value));
});
test("a model response can only propose a role-allowed task and cannot confirm it", async () => {
  const f = fixture("instructor", { message: tool("addAssignment", { course:"Physics", title:"Lab" }) });
  assert.equal((await f.chat("Make a lab")).task,"addAssignment");
  assert.equal(f.writes.length, 0);
  assert.equal((await fixture("parent", { message: tool("grade", {}) }).chat()).status, 400);
  assert.equal((await fixture("student", { message: tool("submit", { text: "model answer" }) }).chat()).values.text, undefined);
  assert.equal((await fixture("admin", { message: tool("changeRole", { accountRole:"super_admin" }) }).chat()).status, 400);
  assert.equal((await fixture("instructor", { message: tool("grade", { confirmation:"yes" }) }).chat()).status, 400);
});
test("preview requests use the current Vercel token and keep it out of the prompt and reply", async (t) => {
  const tokens = ["first-oidc", "rotated-oidc"];
  const f = fixture("student", { tokens });
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, VERCEL: "1", VERCEL_ENV: "preview", VERCEL_OIDC_TOKEN: "old-token" };
  delete process.env.AI_GATEWAY_API_KEY;
  for (const token of tokens) {
    const res = await f.send({ mode: "chat", messages: [{role:"user",content:"Explain rainbows."}] },
      { "x-vercel-oidc-token": token });
    assert.equal(res.status, 200);
    assert(!JSON.stringify([res, f.gateway]).includes(token));
  }
  assert.equal(f.gateway.length,2);
});
test("outside Vercel a request header cannot enable cloud chat", async (t) => {
  const f = fixture();
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, VERCEL: "0" };
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.VERCEL_OIDC_TOKEN;
  const res = await f.send({ mode: "chat", messages: [{role:"user",content:"Explain rainbows."}] },
    { "x-vercel-oidc-token": "fixture-gateway" });
  assert.equal(res.status,503);
  assert.equal(res.cloudUnavailable,true);
  assert.equal(f.gateway.length,0);
});
test("a gateway credit block allows device fallback without exposing provider errors or bypassing app sign-in", async () => {
  const f = fixture("instructor", { gatewayCode: 403 });
  const res = await f.chat();
  assert.equal(res.status,503);
  assert.equal(res.cloudUnavailable,true);
  assert(!JSON.stringify(res).includes("internal-only"));
  assert.equal(f.writes.length,0);
  f.profile.status = "suspended";
  const denied = await f.chat();
  assert.equal(denied.status,403);
  assert.equal(denied.cloudUnavailable,undefined);
  assert.equal(f.gateway.length,1);
});
test("chat limits, missing credentials and provider errors fail safely", async () => {
  const f = fixture();
  for (let i = 0; i < 10; i++) assert.equal((await f.chat()).status, 200);
  assert.equal((await f.chat()).status, 429);
  const g = fixture("student", { gatewayCode: 402 });
  const res = await g.chat();
  assert.equal(res.status,503); assert(!res.error.includes("internal-only"));
  delete process.env.AI_GATEWAY_MODEL;
  assert.equal((await g.chat()).status, 503);
  assert.equal(g.gateway.length, 1);
});
test("parents see only linked students and private results stay local to the app", async () => {
  const f = fixture("parent");
  const result = await f.review("grades");
  assert.match(result.result,/80%/);
  assert.match(result.result,/Private feedback/);
  assert.equal(f.calls.find(c=>c.table==="parent_student_links").query.parent_id, "eq." + f.id);
  assert.equal(f.calls.find(c=>c.table==="submissions").query.student_id, "eq." + child);
  assert.equal(f.gateway.length, 0);
  assert.equal((await f.review("enroll", { course:"Physics" })).status, 403);
  const g = fixture("parent", { tables: { profiles:[{id:person,role:"student"}] } });
  assert.equal((await g.review("grades", {student:"Unlinked"})).status, 403);
  assert(!g.calls.some(c=>c.table==="submissions"));
});
test("teaching and institute isolation, no privileged role changes or self edits", async () => {
  const foreign = [{id: course, instructor_id: teacher, organization_id:otherOrg,status:"published"}];
  for (const role of ["instructor","institute_admin"]) {
    const f = fixture(role, { tables: { courses:foreign } });
    assert.equal((await f.review("announce",{course:"Physics",title:"News",text:"Hello"})).status,403);
    assert.equal(f.writes.length,0);
  }
  const admin = fixture("admin", { tables:{ profiles:[{id:teacher,role:"super_admin"}] } });
  assert.equal((await admin.review("changeRole", { person:"Someone",accountRole:"parent" })).status,403);
  const self = fixture("super_admin",{id:person});
  assert.equal((await self.review("changeRole",{person:"Alex",accountRole:"student"})).status,403);
  const scoped = fixture("institute_admin");
  await scoped.review("people");
  assert.equal(scoped.calls.at(-1).query.organization_id,"eq."+org);
});
test("rejects ambiguous targets, excess grades, invalid dates and graded resubmissions", async () => {
  const dup = fixture("admin",{tables:{courses:[{id:"a"},{id:"b"}]}});
  assert.equal((await dup.review("courseStatus",{course:"Physics",courseStatus:"archived"})).status,400);
  const f = fixture("instructor");
  assert.equal((await f.review("grade",{course:"Physics",assignment:"Motion",student:"Alex",score:"21"})).status,400);
  assert.equal((await f.review("recordAttendance",{course:"Physics",student:"Alex",date:"2026-02-30",attendance:"late"})).status,400);
  const g = fixture("student",{tables:{submissions:[{id:"s",score:0}]}});
  assert.equal((await g.review("submit",{course:"Physics",assignment:"Motion",text:"My draft"})).status,400);
});
test("preview mode and missing signing key keep changes disabled", async () => {
  const f = fixture("student");
  process.env.VERCEL_ENV = "preview";
  const v = {course:"Physics"};
  const review = await f.review("enroll",v);
  assert.equal(review.preview,true);
  assert(!review.confirmation);
  assert.equal((await f.confirm("enroll",v,"forged")).status,403);
  process.env.VERCEL_ENV = "development";
  delete process.env.INAVAP_AI_ACTION_KEY;
  assert.equal((await f.review("enroll",v)).preview,true);
  assert.equal(f.writes.length,0);
});
test("confirmations bind exact details, actor, role, time and destination", async () => {
  const f = fixture("instructor");
  const v = {course:"Physics",title:"Exam",text:"Friday"};
  const res = await f.review("announce", v);
  assert.equal(f.writes.length,0);
  assert.equal((await f.confirm("announce",{...v,text:"Tomorrow"},res.confirmation)).status,409);
  assert.equal((await f.confirm("announce",v,res.confirmation+"x")).status,409);
  f.profile.status="suspended";
  assert.equal((await f.confirm("announce",v,res.confirmation)).status,403);
  f.profile.status="active";
  assert.equal((await f.confirm("announce",v,res.confirmation)).status,200);
  assert.equal((await f.confirm("announce",v,res.confirmation)).status,409);
  assert.equal(f.writes.length,1);
  assert.equal(f.writes[0].payload.created_by,f.id);
  assert.equal(f.writes[0].payload.message,"Friday");
  const later = await f.review("announce",v);
  const now = Date.now;
  try {
    Date.now = () => now() + 125000;
    assert.equal((await f.confirm("announce",v,later.confirmation)).status,409);
  } finally { Date.now = now; }
});
test("record changes after review require a fresh review", async () => {
  const courseRow = {id: course, organization_id:org, instructor_id:teacher, status:"published", title:"Physics"};
  const f = fixture("admin", {tables:{courses:[courseRow]}});
  const v = {course:"Physics",courseStatus:"archived"};
  const preview = await f.review("courseStatus",v);
  courseRow.id = randomUUID();
  assert.equal((await f.confirm("courseStatus",v,preview.confirmation)).status,409);
  assert.equal(f.writes.length,0);
});
test("write failure never returns a success message", async () => {
  const f = fixture("student",{writeFailure:true});
  const v = { course:"Physics" };
  const preview = await f.review("enroll",v);
  const reply = await f.confirm("enroll",v,preview.confirmation);
  assert.equal(reply.status,409);
  assert(!reply.result && !reply.error.includes("private error"));
});
test("role matrix rejects every inaccessible action before any lookup or write", async () => {
  for (const role of roles) {
    const f = fixture(role);
    for (const task of Object.keys(tasks)) if (!allowed(role,task)) {
      assert.equal((await f.review(task)).status,403,role+" "+task);
    }
    assert(!f.calls.some(c => !["user","profiles","organizations"].includes(c.table)));
    assert.equal(f.gateway.length + f.writes.length,0);
  }
});
test("quiz drafts require a single marked answer and student access never includes answer keys", async () => {
  const f = fixture("instructor");
  const bad = { course:"Physics", title:"Practice", questions:"2 + 2?\n*4\n*5" };
  assert.equal((await f.review("addQuiz",bad)).status,400);
  const student = fixture("student",{tables:{quizzes:[{id:"quiz",title:"Gravity"}],quiz_attempts:[{quiz_id:"quiz",score:3,total:4}]}});
  assert.equal((await student.review("addQuiz",bad)).status,403);
  const result = await student.review("quizzes",{course:"Physics"});
  assert.match(result.result,/3\/4/);
  assert.equal(student.calls.at(-1).query.student_id,"eq."+student.id);
  assert(!student.calls.some(c=>c.table.includes("answer_key")||c.table==="quiz_questions"));
});
const samples = {
  questions:"Which is a unit of force?\n*Newton\nWatt\nSecond\nKelvin",
  course:"Physics", assignment:"Motion", lesson:"Gravity", module:"Forces", student:"Alex", parent:"Pat",
  person:"Alex", instructor:"Taylor", candidate:"Alex", organization:"Example", title:"Kinematics", description:"An exercise",
  text:"My response", feedback:"Nice work", score:"10", maxScore:"20", date:"2026-06-15", attendance:"late",
  progress:"complete", accountRole:"parent", relationship:"Guardian", orgStatus:"suspended", type:"institute",
  job:"Engineer", employment:"Full-time", stage:"reviewing", level:"Beginner", courseStatus:"archived",
};
const destinations = {
  addQuiz:"create_course_quiz", enroll:"enrollments", markLesson:"lesson_progress", claim:"issue_course_certificate", submit:"submissions",
  apply:"job_applications", resume:"candidate_profiles", addModule:"course_modules", addLesson:"lessons", addAssignment:"assignments",
  announce:"announcements", editCourse:"courses", recordAttendance:"attendance", grade:"submissions", createCourse:"courses",
  assignTeacher:"courses", courseStatus:"courses", linkFamily:"parent_student_links", changeRole:"profiles",
  moveUser:"profiles", createOrg:"organizations", setOrgStatus:"set_organization_status", postJob:"job_postings", moveApplication:"job_applications",
};
for (const [task, spec] of Object.entries(tasks)) {
  test("task · "+task+" · "+spec.roles[0], async () => {
    const f = fixture(spec.roles[0]);
    const v = Object.fromEntries(spec.required.map(k=>[k,samples[k]]));
    if (task==="editCourse") v.category="Science";
    if (task==="resume") v.skills="Java, SQL";
    const review = await f.review(task,v);
    assert.equal(review.status,200,JSON.stringify(review));
    assert.equal(f.writes.length,0);
    assert.equal(f.gateway.length,0);
    if (spec.write) {
      assert(review.review && review.confirmation);
      const confirmed = await f.confirm(task,v,review.confirmation);
      assert.equal(confirmed.status,200,JSON.stringify(confirmed));
      assert.equal(f.writes.length,1);
      assert.equal(f.writes[0].table,destinations[task]);
      assert.equal(f.gateway.length,0);
    } else {
      assert.equal(typeof review.result,"string");
      assert(!review.confirmation);
    }
  });
}
test("practice cards are drawn directly from the supplied text", () => {
  const text = "Gravity attracts masses together. The Moon orbits Earth because of gravity. The Sun is a star.";
  const cards = studyNotes(text);
  assert.equal(cards.length,3);
  for (const p of cards) {
    assert(text.includes(p.sentence));
    assert(p.question.includes("_____"));
    assert(p.sentence.toLowerCase().includes(p.answer.toLowerCase()));
  }
  assert.deepEqual(studyNotes("  "),[]);
});
test("help only links to authorized navigation items", () => {
  const items = [{label:"Assignments",href:"/assignments"},{label:"Attendance",href:"/attendance"}];
  assert.equal(findGuides(items,"When is my homework due?")[0].href,"/assignments");
  assert.deepEqual(findGuides(items,"new organization"),[]);
});

test("local task commands stay within the active role", () => {
  assert.equal(localRequest("student", [], "Show my grades").task, "grades");
  assert.equal(localRequest("instructor", [], "Create a quiz").task, "addQuiz");
  assert.equal(localRequest("parent", [], "Check my child’s attendance").task, "attendance");
  assert.equal(localRequest("student", [], "Record attendance"), null);
  assert.equal(localRequest("parent", [], "Publish an assignment"), null);
  assert.equal(localRequest("student", [], "Explain the history of grading systems"), null);
  assert.equal(localRequest("student", [], "Show my attendance for Biology"), null);
});
test("browser fallback uses an existing model and destroys its session", async () => {
  const signal = new AbortController().signal;
  const prev = globalThis.LanguageModel;
  let destroyed = false;
  try {
    globalThis.LanguageModel = { availability: async () => "downloadable" };
    assert.equal(await deviceReady(),false);
    await assert.rejects(deviceAnswer([{role:"user",content:"Test"}],signal), /isn’t connected/);
    globalThis.LanguageModel = { availability: async () => "available", create:async input => {
      assert.equal(input.initialPrompts.length,3);
      return { prompt: async q=> "Answer: "+q, destroy: () => { destroyed=true; } };
    }};
    const text = await deviceAnswer([{role:"user",content:"Explain the Moon."},{role:"assistant",content:"A satellite."},{role:"user",content:"Why?"}],signal);
    assert.equal(text,"Answer: Why?");
    assert(destroyed);
  } finally { globalThis.LanguageModel = prev; }
});
