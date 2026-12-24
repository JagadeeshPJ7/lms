# INAVAP AI

Open **Ask AI** in a signed-in workspace. On a narrow screen the button shows a sparkle beside Search. The public demo has no assistant. Use **New chat** to clear the conversation.

| Workspace | Example request |
| --- | --- |
| Student | Show my grades |
| Parent | Check my child’s attendance |
| Instructor | Create a quiz |
| Institute administrator | Link a parent and student |
| Administrator | Create a course |
| Super administrator | Show recent activity |
| Business | Show applications |

**Chat** recognizes common requests locally. If cloud chat is configured, other questions go to the model with the user’s verified role and recent chat text. The model can explain general topics, respond to follow-ups and propose one allowed operation at a time. A proposal opens the corresponding task. The application supplies the task labels, forms, permissions and execution logic. The model receives no automated export of task results, learner records, database identifiers, form fields, credentials or student quiz keys. Text deliberately typed into Chat may contain personal information. Use **Tasks** for names, grades, submissions and other private details. Chat history is held in page memory, with up to four previous exchanges sent per model request. Provider logging and retention are separate from application storage.

If cloud chat is disabled or the provider rejects a request, the assistant can use an already installed browser language model for general explanations. It never starts a model download. After a provider failure, subsequent messages stay on the device until **New chat** clears the conversation and retries cloud access on the next general question. Local commands, task requests that opened a form, and private results are excluded from follow-up model requests. When neither model is available, the interface supports local commands, Tasks and Study. Browser model answers are text only.

**Tasks** lists the operations available to this role. Open a task directly, or ask for it in Chat. Parent access is read-only and requires an existing student link. Results come from the signed-in account’s Supabase data access policies. Lookups use active enrollments for academic summaries. Results show up to 20 matches. Summaries refuse to calculate on collections that exceed the 500-record input limit. Dates in results use UTC. Exact names and titles must identify one record. Use an email or the original module to resolve ambiguous people. Students enter their own submission text and take graded quizzes in the course module. Faculty can prepare multiple-choice quizzes with one question per block, choices on separate lines, and an asterisk marking the correct choice. The existing quiz function stores answer keys and computes grades.

**Study** ranks sentences in notes on the device and makes up to five fill-in-the-blank cards. The notes stay out of the chat and database.

## Configuration

Use the existing project’s Supabase URL and publishable key. The assistant endpoint accepts the current user’s bearer token. It verifies the user through Auth and reads a fresh active profile under RLS, including the existing verified-factor policy and organization checks. No service key or new migration is required.

- Configure an approved tool-capable chat completion model with server-side `AI_GATEWAY_MODEL` and rebuild. For a private trial, scope the setting to the preview branch. On Vercel the route reads the rotating OIDC token for each request. For a local integration test, use a private `AI_GATEWAY_API_KEY` in an ignored environment file. Never use a public prefix for these keys. Model requests may consume credits.
- The endpoint limits each account to 10 model requests and 40 total requests per minute per running server instance. Set an appropriate project spending limit and shared request controls before a broad rollout. This process-local limit does not cap spend across instances.
- Vercel previews always stop at review, since they can share a live database. With no signing key, other deployments also stop at review. To test confirmed changes, use an isolated test database outside Vercel preview and a private, random `INAVAP_AI_ACTION_KEY` of at least 32 characters. A new review produces a two-minute confirmation bound to the account, organization, role, task, values and resolved targets. Confirmation reruns authorization and target resolution. Secrets and confirmations never belong in chat.
- Before enabling writes for real users, test the complete flow with dedicated users and the intended RLS policies. Replay tracking in memory is per instance. Most inserts also use the review nonce as their primary key. Implement shared, persistent idempotency and an audit trail before enabling multi-instance writes, particularly for RPCs and privileged changes. A failed or interrupted save should be checked in the original module before retrying.

## Verification

Use Node 24 and the committed lockfile. Run `npm ci`, `npm run test:assistant`, `node --test tests/inavap-api.test.mjs`, `npm run typecheck` and `npm run build`. Tests use fictional identities, mocked Supabase transport and simulated model replies. They exercise the task catalog, role enforcement, signed review changes, stale authorization, isolated private results, quiz validation, model errors and local features. They do not verify a live provider or replace testing with dedicated signed-in users.
