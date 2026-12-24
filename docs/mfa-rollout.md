# MFA rollout and verification

All existing workspaces offer Account security. Users can add a TOTP authenticator,
verify setup, and use a backup factor. The challenge page redirects to the workspace
only after AAL2. Users with no verified factors are not locked out.

The accompanying SQL is intentionally staged before production migration.
Apply only after the preview build succeeds and the signed-in authenticator flow
has been tested. It extends the existing private active-account helper to require
AAL2 for enrolled accounts, without changing existing account status or password
settings. It also aligns direct data API self-enrollment/submission policies with
the first-party API; a manager may continue grading.

Test the SQL in one transaction: BEGIN; run staged migration SQL; run
tests/mfa_authorization.sql; ROLLBACK. Do not execute the fixtures as a standalone
script without a transaction. Test the actual Auth/TOTP flow with a dedicated
authorized test user before rollout, including a new AAL1 session, incorrect code,
correct code, logout and sign-in. Check that a password-only session cannot access
protected tables or endpoints after verified enrollment. Do not share QR codes,
enrollment secrets, or session tokens.

Recovery: keep a backup authenticator. A lost last factor requires verified
account recovery through the authorized Supabase administrator; no self-service
recovery codes are provided. Once the staged migration has been applied, store
the generated migration history in supabase/migrations. 
