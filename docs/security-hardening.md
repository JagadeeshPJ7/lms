# INAVAP security hardening — 2026-12-23

## Deployed database controls

Migration `20261223205119_inavap_active_account_and_privilege_hardening` applied to the linked Supabase database. The SQL is recorded in the migration file. It adds a restrictive active-account policy to all 19 existing public tables without replacing tenant/ownership policies. Active platform administrators remain independent of organization suspension, so authorized Super Admins can reactivate a tenant.

Other changes: ordinary admins cannot assign or manage privileged platform admin roles; neither admin type may edit their own profile through the admin API. Recruiters can access only candidate profiles for applicants to jobs they manage. Anonymous table grants and unnecessary authenticated TRUNCATE/TRIGGER/REFERENCES grants are revoked; clients cannot directly write audit events. The existing certificate and organization-status RPC names remain available to authenticated users, but run guarded private-schema implementations through security-invoker wrappers.

The rollback-only test in `tests/security_authorization.sql` uses fictional auth users, tests positive and negative authorization, and rolls back all fixtures. Run against an authorized test database (with the migration already applied) as a database administrator. It checks active/suspended account and organization, candidate privacy, admin role escalation, certificate issuance, audit-event writes and authorized organization reactivation.

## App controls

All protected routes wait for a verified Supabase user and an RLS-visible active profile. Focus/periodic checks detect loss of access; database RLS denies new requests immediately. Common browser security headers mitigate framing, MIME sniffing, insecure transport and unauthorized resource origins. The CSP still allows inline scripts/styles for Next.js hydration; a stronger nonce-based policy requires a separate rollout and regression test. Signup and password reset UI require 12 characters; existing logins are unaffected. Server auth password policy still needs configuration.

## Remaining work and rollout considerations

- Supabase advisor reports leaked-password protection disabled. Enable it through Supabase Auth settings if the current plan supports it, and set an appropriate server-side password minimum. UI validation alone is not server enforcement.
- Implement TOTP MFA enrollment, challenge, recovery, and staged AAL2 enforcement for privileged roles after confirming that the existing Super Admin can enroll. Do not enable mandatory MFA without testing recovery.
- Review rate limits/auth bot controls and monitoring. The app's database policies remain the access control boundary, not the client router.
- Validate real accounts across roles and mobile, including registration and password recovery. The transaction test does not exercise email delivery or browser auth.
