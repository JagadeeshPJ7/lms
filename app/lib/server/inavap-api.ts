// INAVAP v1 API. Transport uses only the user's token and a publishable key.
// Never introduce a service-role credential here: database RLS remains authoritative.

type Json = Record<string, unknown>;
type Config = { url?: string; key?: string; fetcher?: typeof fetch };
type Caller = { id: string; role: string; organization_id: string | null; profile: Json };
type Query = Record<string, string>;

class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const roles = new Set(["student", "instructor", "parent", "business", "admin", "institute_admin", "super_admin"]);
const methods: Record<string, string[]> = {
  health: ["GET"], me: ["GET"], courses: ["GET"], enrollments: ["GET", "POST"],
  attendance: ["GET"], assignments: ["GET", "POST"], submissions: ["GET", "POST", "PATCH"],
  certificates: ["GET"], jobs: ["GET"],
};
const courseFields = "id,title,description,category,level,status,organization_id";
const enrollmentFields = "id,course_id,student_id,status,enrolled_at";
const assignmentFields = "id,course_id,title,description,due_at,max_score,created_at";
const submissionFields = "id,assignment_id,student_id,submission_text,submitted_at,score,feedback";

function bad(message: string): never { throw new ApiError(400, "invalid_request", message); }
function forbidden(message = "You do not have permission for this action."): never {
  throw new ApiError(403, "forbidden", message);
}
function missing(message = "Resource not found."): never { throw new ApiError(404, "not_found", message); }
function conflict(message: string): never { throw new ApiError(409, "conflict", message); }
function json(body: unknown, status = 200, extra: Record<string,string> = {}) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...extra,
  } });
}
function success(data: unknown, status = 200, meta?: Json) {
  return json({ data, ...(meta ? { meta } : {}) }, status);
}
function uuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !uuidPattern.test(value)) bad(field + " must be a UUID.");
  return value;
}
function str(value: unknown, field: string, max: number): string {
  if (typeof value !== "string") bad(field + " must be text.");
  const text = value.trim();
  if (!text || text.length > max) bad(field + " must contain 1 to " + max + " characters.");
  return text;
}
function optionalText(value: unknown, field: string, max: number): string | null {
  return value == null ? null : str(value, field, max);
}
function timestamp(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(value) || !Number.isFinite(Date.parse(value))) {
    bad("due_at must be an ISO 8601 timestamp with a timezone.");
  }
  return new Date(value).toISOString();
}
function authorize(caller: Caller, allowed: string[]) {
  if (!allowed.includes(caller.role)) forbidden();
}
function pageParams(url: URL) {
  const read = (key: string, fallback: number, min: number, max: number) => {
    const values = url.searchParams.getAll(key);
    if (!values.length) return fallback;
    if (values.length !== 1 || !/^\d+$/.test(values[0])) bad(key + " must be an integer.");
    const n = Number(values[0]);
    if (!Number.isSafeInteger(n) || n < min || n > max) bad(key + " is outside the allowed range.");
    return n;
  };
  const limit = read("limit", 25, 1, 100);
  const offset = read("offset", 0, 0, 100000);
  return { limit, offset };
}
function oneParam(url: URL, key: string): string {
  const values = url.searchParams.getAll(key);
  if (values.length !== 1) bad(key + " is required once.");
  return uuid(values[0], key);
}
function allowQuery(url: URL, keys: string[]) {
  for (const key of url.searchParams.keys()) if (!keys.includes(key)) bad("Unknown query parameter: " + key);
}
async function body(request: Request, allowed: string[]): Promise<Json> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError(415, "unsupported_media_type", "Use application/json.");
  }
  // Bound streaming input, including requests with missing or misleading Content-Length.
  const reader = request.body?.getReader();
  if (!reader) bad("JSON body is required.");
  const decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > 128_000) {
        await reader.cancel();
        throw new ApiError(413, "payload_too_large", "Request body exceeds 128 KB.");
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  let obj: unknown;
  try { obj = JSON.parse(text); } catch { bad("Malformed JSON."); }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) bad("A JSON object is required.");
  for (const key of Object.keys(obj)) if (!allowed.includes(key)) bad("Unknown field: " + key);
  return obj as Json;
}

function database(request: Request, config: Config) {
  const auth = request.headers.get("authorization");
  const match = auth && /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(auth);
  if (!match || match[1].length > 8192) throw new ApiError(401, "unauthenticated", "A valid user access token is required.");
  const url = config.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = config.key ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || key.startsWith("sb_secret_")) throw new ApiError(503, "unavailable", "Authentication service is not configured.");
  // Legacy anon keys are accepted; reject a privileged JWT key even if misconfigured.
  if (!key.startsWith("sb_publishable_")) {
    try {
      const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
      if (claims.role !== "anon") throw new Error();
    } catch { throw new ApiError(503, "unavailable", "Authentication service is not configured."); }
  }
  const fetcher = config.fetcher ?? fetch;
  async function call(path: string, query: Query = {}, method = "GET", payload?: Json): Promise<unknown> {
    const target = new URL(path, url);
    target.search = new URLSearchParams(query).toString();
    let res: Response;
    try {
      res = await fetcher(target, {
        method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
        headers: { apikey: key!, Authorization: "Bearer " + match![1], Accept: "application/json",
          ...(payload ? { "Content-Type": "application/json", Prefer: "return=representation" } : {}) },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
    } catch { throw new ApiError(503, "unavailable", "The data service is temporarily unavailable."); }
    if (!res.ok) {
      const details = await res.json().catch(() => ({})) as Json;
      if (res.status === 401 || (path === "/auth/v1/user" && [400, 403].includes(res.status))) throw new ApiError(401, "unauthenticated", "Your session is invalid or expired.");
      if (res.status === 403 || details.code === "42501") forbidden();
      if (res.status === 409 || details.code === "23505") conflict("The record already exists or conflicts with existing data.");
      if (res.status === 429) throw new ApiError(429, "rate_limited", "Too many requests. Try again later.");
      if (res.status >= 500) throw new ApiError(503, "unavailable", "The data service is temporarily unavailable.");
      throw new ApiError(502, "data_error", "The data service could not complete the request.");
    }
    try { return await res.json(); }
    catch { throw new ApiError(502, "data_error", "Unexpected response from the data service."); }
  }
  async function rows(table: string, query: Query, method = "GET", payload?: Json): Promise<Json[]> {
    const result = await call("/rest/v1/" + table, query, method, payload);
    if (!Array.isArray(result)) throw new ApiError(502, "data_error", "Unexpected response from the data service.");
    return result as Json[];
  }
  async function caller(): Promise<Caller> {
    const user = await call("/auth/v1/user") as Json;
    const id = typeof user?.id === "string" && uuidPattern.test(user.id) ? user.id : null;
    if (!id || user.is_anonymous === true) throw new ApiError(401, "unauthenticated", "A valid user account is required.");
    const [profile] = await rows("profiles", { select: "id,full_name,email,role,organization_id,status", id: "eq." + id, limit: "1" });
    if (!profile || profile.status !== "active" || typeof profile.role !== "string" || !roles.has(profile.role)) forbidden("An active INAVAP profile is required.");
    const organization_id = profile.organization_id;
    if (organization_id !== null && (typeof organization_id !== "string" || !uuidPattern.test(organization_id))) forbidden();
    // Platform administrators are independent of tenant state, matching private.is_active_account().
    if (organization_id && !["admin", "super_admin"].includes(profile.role)) {
      const [org] = await rows("organizations", { select: "id,status", id: "eq." + organization_id, limit: "1" });
      if (!org || org.status !== "active") forbidden("An active organization is required.");
    }
    return { id, role: profile.role, organization_id: organization_id as string | null, profile };
  }
  return { rows, caller };
}

export async function handleApi(request: Request, resource: string, config: Config = {}): Promise<Response> {
  try {
    if (!Object.hasOwn(methods, resource)) missing();
    const allowed = methods[resource];
    if (!allowed.includes(request.method)) return json({ error: { code: "method_not_allowed", message: "Method not supported." } }, 405, { Allow: allowed.join(", ") });
    if (resource === "health") return success({ service: "INAVAP API", version: "v1", status: "ok" });
    const db = database(request, config);
    const caller = await db.caller();
    const url = new URL(request.url);
    const studentOnly = () => authorize(caller, ["student"]);
    const academicManager = () => authorize(caller, ["instructor", "institute_admin", "admin", "super_admin"]);
    const own = "eq." + caller.id;
    const sameOrgOrGlobal = (course: Json) => course.organization_id === null || course.organization_id === caller.organization_id;
    async function getCourse(id: string) {
      const [course] = await db.rows("courses", { select: courseFields + ",instructor_id", id: "eq." + id, limit: "1" });
      if (!course) missing("Course not found.");
      return course;
    }
    async function enrolled(courseId: string) {
      const [record] = await db.rows("enrollments", { select: "id", student_id: own, course_id: "eq." + courseId, status: "eq.active", limit: "1" });
      if (!record) forbidden("Active enrollment is required.");
    }
    async function studentAssignment(id: string) {
      const [assignment] = await db.rows("assignments", { select: "id,course_id", id: "eq." + id, limit: "1" });
      if (!assignment) missing("Assignment not found.");
      await enrolled(uuid(assignment.course_id, "course_id"));
      return assignment;
    }
    async function insert(table: string, select: string, values: Json) {
      const [record] = await db.rows(table, { select }, "POST", values);
      if (!record) throw new ApiError(502, "data_error", "The data service did not confirm the new record.");
      return success(record, 201);
    }
    if (request.method === "GET") {
      if (resource === "me") { allowQuery(url, []); return success(caller.profile); }
      const specific = resource === "assignments" ? ["course_id"] : resource === "submissions" ? ["assignment_id"] : [];
      allowQuery(url, ["limit", "offset", ...specific]);
      const { limit, offset } = pageParams(url);
      const pagination = { limit: String(limit + 1), offset: String(offset) };
      let data: Json[];
      switch (resource) {
        case "courses":
          // Catalog lists published courses only; existing RLS determines visibility.
          data = await db.rows("courses", { ...pagination, select: courseFields, status: "eq.published", order: "created_at.desc,id.asc" }); break;
        case "enrollments":
          studentOnly(); data = await db.rows("enrollments", { ...pagination, select: enrollmentFields, student_id: own, order: "enrolled_at.desc,id.asc" }); break;
        case "attendance":
          studentOnly(); data = await db.rows("attendance", { ...pagination, select: "id,course_id,attendance_date,status,notes,courses(title)", student_id: own, order: "attendance_date.desc,id.asc" }); break;
        case "assignments": {
          studentOnly(); const id = oneParam(url, "course_id"); await enrolled(id);
          data = await db.rows("assignments", { ...pagination, select: assignmentFields + ",courses(title),submissions(" + submissionFields + ")", course_id: "eq." + id, "submissions.student_id": own, order: "due_at.asc.nullslast,id.asc" }); break;
        }
        case "submissions": {
          studentOnly(); const id = oneParam(url, "assignment_id"); await studentAssignment(id);
          data = await db.rows("submissions", { ...pagination, select: submissionFields, student_id: own, assignment_id: "eq." + id, order: "submitted_at.desc,id.asc" }); break;
        }
        case "certificates":
          studentOnly(); data = await db.rows("certificates", { ...pagination, select: "id,certificate_number,issued_at,course_id,courses(title,category,level)", student_id: own, order: "issued_at.desc,id.asc" }); break;
        case "jobs":
          authorize(caller, ["student"]); data = await db.rows("job_postings", { ...pagination, select: "id,title,description,location,employment_type,skills,expires_at", status: "eq.open", or: "(expires_at.is.null,expires_at.gt." + new Date().toISOString() + ")", order: "created_at.desc,id.asc" }); break;
        default: missing();
      }
      return success(data.slice(0, limit), 200, { limit, offset, hasMore: data.length > limit });
    }
    allowQuery(url, []);
    if (resource === "enrollments") {
      studentOnly();
      const input = await body(request, ["course_id"]);
      const id = uuid(input.course_id, "course_id");
      const course = await getCourse(id);
      if (course.status !== "published" || !sameOrgOrGlobal(course)) forbidden("Only published courses in your organization or the shared catalog can be joined.");
      return await insert("enrollments", enrollmentFields, { course_id: id, student_id: caller.id });
    }
    if (resource === "assignments") {
      academicManager();
      const input = await body(request, ["course_id", "title", "description", "due_at", "max_score"]);
      const id = uuid(input.course_id, "course_id");
      const course = await getCourse(id);
      const manages = ["admin", "super_admin"].includes(caller.role) ||
        (caller.role === "instructor" && course.instructor_id === caller.id && course.organization_id === caller.organization_id) ||
        (caller.role === "institute_admin" && caller.organization_id !== null && course.organization_id === caller.organization_id);
      if (!manages || course.status !== "published") forbidden("Only the course manager can publish assignments for a published course.");
      const score = input.max_score ?? 100;
      if (typeof score !== "number" || !Number.isFinite(score) || score <= 0 || score > 100000) bad("max_score must be a number greater than 0 and at most 100000.");
      return await insert("assignments", assignmentFields, { course_id: id, title: str(input.title,"title",200), description: optionalText(input.description,"description",20000), due_at: timestamp(input.due_at), max_score: score });
    }
    if (resource === "submissions") {
      studentOnly();
      const input = await body(request, ["assignment_id", "submission_text"]);
      const id = uuid(input.assignment_id, "assignment_id");
      const answer = str(input.submission_text, "submission_text", 20000);
      await studentAssignment(id);
      if (request.method === "POST") return await insert("submissions", submissionFields, { assignment_id: id, student_id: caller.id, submission_text: answer });
      // Apply the ungraded condition in the update query itself, not just a pre-check.
      const [record] = await db.rows("submissions", { select: submissionFields, assignment_id: "eq." + id, student_id: own, score: "is.null" }, "PATCH", { submission_text: answer });
      if (!record) conflict("No editable submission exists; graded submissions cannot be changed.");
      return success(record);
    }
    missing();
  } catch (error) {
    const failure = error instanceof ApiError ? error : new ApiError(500, "internal_error", "The request could not be completed.");
    return json({ error: { code: failure.code, message: failure.message } }, failure.status,
      failure.status === 401 ? { "WWW-Authenticate": "Bearer" } : {});
  }
}
