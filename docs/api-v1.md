# INAVAP API v1

INAVAP owns these application-facing REST endpoints. They are served by the existing Next.js application, backed by the existing Supabase authentication and PostgreSQL data service. No new dependencies, vendor accounts, secrets, or schema migrations are required. The course catalog, attendance and certificates use this interface with a shared client list hook, loading/error states and pagination. Student enrollment and assignment submission/revision, and manager assignment creation also use the API. Remaining screens still use the existing direct Supabase client until migrated.

## Contract

Base path: `/api/v1` on the same INAVAP deployment. All routes except health require the signed-in user's access token in `Authorization: Bearer <access-token>`. The API verifies the token with the auth service, looks up the caller's active profile and organization (platform administrators remain independent of tenant status), and forwards the user's token and existing publishable key to the data layer. PostgreSQL RLS remains authoritative. Never use a service-role key here, or log real tokens. The health endpoint is liveness only; it does not verify database availability.

| Method | Path (relative to base) | Purpose and permissions |
| --- | --- | --- |
| GET | /health | Public service liveness |
| GET | /me | Authenticated caller's profile |
| GET | /courses | Published, RLS-visible course catalog; active signed-in users |
| GET | /enrollments | Student's own enrollments |
| POST | /enrollments | Student self-enrolls in a published same-organization/shared course |
| GET | /attendance | Student's own attendance |
| GET | /assignments?course_id=UUID | Assignments and own submissions for actively enrolled student |
| POST | /assignments | Instructor/course manager creates an assignment on a published course (manager checks plus RLS) |
| GET | /submissions?assignment_id=UUID | Student's own answers for an actively enrolled course |
| POST | /submissions | Student submits an answer |
| PATCH | /submissions | Student revises own ungraded answer only |
| GET | /certificates | Student's own certificates |
| GET | /jobs | Student's visible open, unexpired job postings |

Lists accept `limit` (1–100, default 25) and `offset` (0–100000, default 0). Unexpected query/body fields are rejected. This first version intentionally does not allow arbitrary database filtering or selecting fields. Successful list responses are shaped as `{"data":[],"meta":{"limit":25,"offset":0,"hasMore":false}}`; a successful single record is `{"data":{...}}`. Creation returns 201. Other successful operations return 200. No credentials are needed for health.

## Examples

Use a preview deployment first and an authorized test user's token, not a service-role key. The following values are placeholders; don't commit or share real access tokens.

```sh
curl "$BASE/api/v1/health"
curl "$BASE/api/v1/me" -H "Authorization: Bearer $TOKEN"
curl "$BASE/api/v1/courses?limit=25&offset=0" -H "Authorization: Bearer $TOKEN"
curl -X POST "$BASE/api/v1/enrollments" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"course_id":"00000000-0000-4000-8000-000000000001"}'
```

Assignment creation JSON fields: `course_id`, `title` (required); optional `description`, `due_at` (ISO 8601 with timezone), `max_score` (positive number up to 100000, default 100). Submission creation/revision JSON fields: `assignment_id`, `submission_text`. Caller IDs, role, scores and feedback cannot be supplied by students. Revisions apply an ungraded condition directly to the update query. The database's existing constraints still determine duplicate handling.

All errors have the shape `{"error":{"code":"...","message":"..."}}`, with 400 invalid inputs, 401 missing/invalid session, 403 forbidden, 404 missing resources, 405 unsupported methods, 409 conflicting records, 413 large bodies, 415 unsupported media type, 429 upstream throttling, 502 unexpected upstream responses, and 503 unavailable upstream/config. Responses are non-cacheable. A request is limited to 128 KB of JSON.

## Verification and portability

Run `node --test tests/inavap-api.test.mjs` (Node.js 24 recommended) for the dependency-free mocked service tests. They cover token validation, profile/organization suspension, scoping, pagination, enrollment, assignment creation, submission/revision and failure handling. Run `npm run typecheck` and `npm run build` with the project's normal dependencies before deployment. The GitHub Actions quality workflow runs these checks and the mocked API tests on pull requests and the main branch using placeholder configuration, not live credentials. Mock tests are not a substitute for integration tests with a real test institution and role-specific accounts.

Next steps: migrate remaining browser pages; build faculty grading and attendance write APIs, parent/student linking, institute and platform administration, employer write operations and learning progress; add staging-only multi-role and cross-tenant tests, audit trails and API-level rate limits. Direct Supabase access remains available to existing screens subject to existing RLS. Before removing it, migrate all workflows and enforce required business rules at the data layer. Separate the data/auth transport from business rules further before moving to a separately hosted PostgreSQL or identity provider. Self-hosting and provider migration are separate operational projects requiring backup, restore, credential/session migration, monitoring and recovery plans.
