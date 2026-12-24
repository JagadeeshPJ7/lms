import { test } from "node:test";
import assert from "node:assert/strict";
import { handleApi } from "../app/lib/server/inavap-api.ts";

const student = "10000000-0000-4000-8000-000000000001";
const org = "10000000-0000-4000-8000-000000000002";
const course = "10000000-0000-4000-8000-000000000003";
const assignment = "10000000-0000-4000-8000-000000000004";
const other = "10000000-0000-4000-8000-000000000005";
const token = "test.user.signature";
const response = (body, status = 200) => Response.json(body, { status });
function fixture(options = {}) {
  const calls = [];
  const config = {
    url: "https://example.supabase.invalid",
    key: "sb_publishable_test",
    fetcher: async (target, init) => {
      const url = new URL(target);
      const resource = url.pathname.split("/").at(-1);
      const payload = init.body ? JSON.parse(init.body) : null;
      const call = { resource, query: Object.fromEntries(url.searchParams), method: init.method, headers: init.headers, payload };
      calls.push(call);
      if (options.override) {
        const overridden = options.override(call);
        if (overridden) return overridden;
      }
      switch (resource) {
        case "user": return response({ id: student });
        case "profiles": return response([{ id: student, role: options.role ?? "student", organization_id: org, status: options.profileStatus ?? "active" }]);
        case "organizations": return response([{ id: org, status: options.orgStatus ?? "active" }]);
        case "courses": return response(options.courses ?? [{ id: course, title: "Java", organization_id: org, status: "published", instructor_id: student }]);
        case "enrollments": return response(init.method === "POST" ? [{ id: other, ...payload }] : options.enrollments ?? [{ id: other }]);
        case "assignments": return response(init.method === "POST" ? [{ id: assignment, ...payload }] : [{ id: assignment, course_id: course }]);
        case "submissions": return response(init.method === "PATCH" && options.graded ? [] : [{ id: other, ...payload }]);
        default: return response([]);
      }
    },
  };
  return { config, calls };
}
function request(resource, { method = "GET", query = "", payload, auth = "Bearer " + token, contentType = "application/json" } = {}) {
  const headers = {};
  if (auth) headers.authorization = auth;
  if (payload !== undefined) headers["content-type"] = contentType;
  return new Request("https://inavap.invalid/api/v1/" + resource + query, {
    method, headers, ...(payload !== undefined ? { body: typeof payload === "string" ? payload : JSON.stringify(payload) } : {}),
  });
}
async function run(resource, opts = {}, state = fixture()) {
  const res = await handleApi(request(resource, opts), resource, state.config);
  return { status: res.status, json: await res.json(), headers: res.headers, calls: state.calls };
}
test("public liveness is independent of the data service", async () => {
  const r = await run("health", { auth: "" });
  assert.equal(r.status, 200);
  assert.equal(r.json.data.service, "INAVAP API");
  assert.equal(r.calls.length, 0);
  assert.match(r.headers.get("cache-control"), /no-store/);
});
test("missing or malformed tokens are rejected before any upstream request", async () => {
  for (const auth of ["", "Bearer nonsense", "Basic a.b.c"]) {
    const r = await run("me", { auth });
    assert.equal(r.status, 401);
    assert.equal(r.headers.get("www-authenticate"), "Bearer");
    assert.equal(r.calls.length, 0);
  }
});
test("all common auth failure statuses become 401 without leaking upstream details", async () => {
  for (const status of [400, 401, 403]) {
    const r = await run("me", {}, fixture({ override: c => c.resource === "user" ? response({ message: "private" }, status) : null }));
    assert.equal(r.status, 401);
    assert.doesNotMatch(JSON.stringify(r.json), /private/);
  }
});
test("authentication validates user and returns only profile data", async () => {
  const r = await run("me");
  assert.equal(r.status, 200);
  assert.equal(r.json.data.id, student);
  assert.deepEqual(r.calls.map(c => c.resource), ["user", "profiles", "organizations"]);
  for (const c of r.calls) {
    assert.equal(c.headers.Authorization, "Bearer " + token);
    assert.equal(c.headers.apikey, "sb_publishable_test");
  }
  assert.equal(r.calls[1].query.id, "eq." + student);
});
test("secret key misconfiguration fails closed", async () => {
  const state = fixture();
  state.config.key = "sb_secret_not_a_real_secret";
  const r = await run("me", {}, state);
  assert.equal(r.status, 503);
  assert.equal(r.calls.length, 0);
});
test("suspended profiles and organizations are denied", async () => {
  for (const opts of [{ profileStatus: "suspended" }, { orgStatus: "suspended" }, { role: "unknown" }]) {
    const r = await run("courses", {}, fixture(opts));
    assert.equal(r.status, 403);
    assert.ok(!r.calls.find(c => c.resource === "courses"));
  }
});
test("missing profile is denied", async () => {
  const r = await run("me", {}, fixture({ override: c => c.resource === "profiles" ? response([]) : null }));
  assert.equal(r.status, 403);
});
test("course catalog applies published filter and pagination", async () => {
  const r = await run("courses", { query: "?limit=1&offset=2" }, fixture({ courses: [{ id: course }, { id: other }] }));
  assert.equal(r.status, 200);
  assert.equal(r.json.data.length, 1);
  assert.deepEqual(r.json.meta, { limit: 1, offset: 2, hasMore: true });
  assert.equal(r.calls.at(-1).query.status, "eq.published");
  assert.equal(r.calls.at(-1).query.limit, "2");
});
test("invalid, repeated and injected query parameters are denied", async () => {
  for (const query of ["?limit=0", "?limit=101", "?limit=1&limit=2", "?offset=-2", "?student_id=" + other, "?select=*"]) {
    assert.equal((await run("courses", { query })).status, 400);
  }
});
test("unknown resource and unsupported method are rejected", async () => {
  assert.equal((await run("profiles")).status, 404);
  assert.equal((await run("__proto__")).status, 404);
  const r = await run("courses", { method: "POST", payload: {} });
  assert.equal(r.status, 405);
  assert.equal(r.headers.get("allow"), "GET");
});
test("attendance, enrollments and certificates are scoped to caller identity", async () => {
  for (const resource of ["attendance", "enrollments", "certificates"]) {
    const r = await run(resource);
    assert.equal(r.status, 200);
    assert.equal(r.calls.at(-1).query.student_id, "eq." + student);
  }
});
test("assignment list requires active enrollment and scopes embedded answers", async () => {
  const query = "?course_id=" + course;
  const r = await run("assignments", { query });
  assert.equal(r.status, 200);
  assert.equal(r.calls.find(c => c.resource === "enrollments").query.status, "eq.active");
  assert.equal(r.calls.at(-1).query["submissions.student_id"], "eq." + student);
  assert.equal((await run("assignments", { query }, fixture({ enrollments: [] }))).status, 403);
});
test("only students may self-enroll; caller ID cannot be spoofed", async () => {
  const options = { method: "POST", payload: { course_id: course } };
  assert.equal((await run("enrollments", options, fixture({ role: "parent" }))).status, 403);
  assert.equal((await run("enrollments", { ...options, payload: { course_id: course, student_id: other } })).status, 400);
  const r = await run("enrollments", options);
  assert.equal(r.status, 201);
  assert.deepEqual(r.calls.at(-1).payload, { course_id: course, student_id: student });
});
test("students cannot enroll in foreign organization or unpublished courses", async () => {
  for (const row of [{ id: course, organization_id: other, status: "published" }, { id: course, organization_id: org, status: "draft" }]) {
    const r = await run("enrollments", { method: "POST", payload: { course_id: course } }, fixture({ courses: [row] }));
    assert.equal(r.status, 403);
    assert.ok(!r.calls.some(c => c.method === "POST"));
  }
});
test("duplicate enrollment responds with controlled conflict, not a rejected promise", async () => {
  const r = await run("enrollments", { method: "POST", payload: { course_id: course } }, fixture({ override: c => c.method === "POST" ? response({ code: "23505", details: "private" }, 409) : null }));
  assert.equal(r.status, 409);
  assert.doesNotMatch(JSON.stringify(r.json), /private/);
});
test("instructor may create an assignment for their published course", async () => {
  const r = await run("assignments", { method: "POST", payload: { course_id: course, title: " Lab 1 ", max_score: 50, due_at: "2027-01-01T12:00:00Z" } }, fixture({ role: "instructor" }));
  assert.equal(r.status, 201);
  assert.equal(r.calls.at(-1).payload.title, "Lab 1");
  assert.equal(r.calls.at(-1).payload.max_score, 50);
  assert.equal(r.calls.at(-1).payload.due_at, "2027-01-01T12:00:00.000Z");
});
test("instructor may not create assignments for someone else's course", async () => {
  const r = await run("assignments", { method: "POST", payload: { course_id: course, title: "Lab" } }, fixture({ role: "instructor", courses: [{ id: course, organization_id: org, status: "published", instructor_id: other }] }));
  assert.equal(r.status, 403);
});
test("invalid assignment score, time, title and unexpected field are rejected", async () => {
  for (const bad of [{ max_score: -1 }, { max_score: "100" }, { due_at: "tomorrow" }, { title: " " }, { created_by: other }]) {
    const r = await run("assignments", { method: "POST", payload: { course_id: course, title: "Lab", ...bad } }, fixture({ role: "instructor" }));
    assert.equal(r.status, 400);
    assert.ok(!r.calls.some(c => c.method === "POST"));
  }
});
test("student answer is accepted only with active enrollment; cannot set grades", async () => {
  const opts = { method: "POST", payload: { assignment_id: assignment, submission_text: "My answer" } };
  const r = await run("submissions", opts);
  assert.equal(r.status, 201);
  assert.deepEqual(r.calls.at(-1).payload, { assignment_id: assignment, student_id: student, submission_text: "My answer" });
  assert.equal((await run("submissions", opts, fixture({ enrollments: [] }))).status, 403);
  assert.equal((await run("submissions", { ...opts, payload: { ...opts.payload, score: 100 } })).status, 400);
});
test("submission revision atomically restricts update to caller's ungraded submission", async () => {
  const opts = { method: "PATCH", payload: { assignment_id: assignment, submission_text: "Revised answer" } };
  const r = await run("submissions", opts);
  assert.equal(r.status, 200);
  assert.equal(r.calls.at(-1).query.score, "is.null");
  assert.equal(r.calls.at(-1).query.student_id, "eq." + student);
  assert.equal((await run("submissions", opts, fixture({ graded: true }))).status, 409);
});
test("job listing is limited to currently open jobs", async () => {
  const r = await run("jobs");
  assert.equal(r.status, 200);
  assert.equal(r.calls.at(-1).query.status, "eq.open");
  assert.match(r.calls.at(-1).query.or, /expires_at.gt./);
  assert.equal((await run("jobs", {}, fixture({ role: "parent" }))).status, 403);
});
test("malformed JSON, unsupported media type and oversized body rejected", async () => {
  assert.equal((await run("enrollments", { method: "POST", payload: "{" })).status, 400);
  assert.equal((await run("enrollments", { method: "POST", payload: {}, contentType: "text/plain" })).status, 415);
  assert.equal((await run("enrollments", { method: "POST", payload: "x".repeat(128001) })).status, 413);
});
test("data service failures are sanitized", async () => {
  const r = await run("courses", {}, fixture({ override: c => c.resource === "courses" ? response({ message: "private database failure" }, 500) : null }));
  assert.equal(r.status, 503);
  assert.doesNotMatch(JSON.stringify(r.json), /private/);
});


test("platform admin remains authorized independently of tenant status", async () => {
  for (const role of ["admin", "super_admin"]) {
    const r = await run("me", {}, fixture({ role, orgStatus: "suspended" }));
    assert.equal(r.status, 200);
    assert.ok(!r.calls.some(c => c.resource === "organizations"));
  }
});
test("every non-student role is denied student-only resources", async () => {
  for (const role of ["admin","super_admin","institute_admin","instructor","parent","business"]) {
    for (const [resource,query] of [["enrollments",""],["attendance",""],["assignments","?course_id="+course],["submissions","?assignment_id="+assignment],["certificates",""],["jobs",""]]) {
      const r = await run(resource, { query }, fixture({role}));
      assert.equal(r.status, 403, role + " accessing " + resource);
    }
  }
});
test("institute admins cannot create assignments in a foreign organization", async () => {
  const opts = { method:"POST", payload:{ course_id:course, title:"Lab" } };
  assert.equal((await run("assignments",opts,fixture({ role:"institute_admin", courses:[{id:course,organization_id:other,status:"published"}] }))).status,403);
  assert.equal((await run("assignments",opts,fixture({ role:"institute_admin" }))).status,201);
});
test("RLS denial is sanitized and fails closed before further access", async () => {
  const r=await run("courses",{},fixture({override:c=>c.resource==="profiles"?response({code:"42501",message:"private"},403):null}));
  assert.equal(r.status,403);
  assert.ok(!r.calls.some(c=>c.resource==="courses"));
  assert.doesNotMatch(JSON.stringify(r.json),/private/);
});
