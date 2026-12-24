# MFA rollout and verification

Account security offers optional time-based authenticator enrollment, verification,
backup-factor enrollment, and removal after MFA verification. A password-only
session for an enrolled user is redirected to the MFA challenge. The database
requires AAL2 for accounts with any verified MFA factor, including direct API
requests; accounts without verified factors retain their existing access. The
same migration aligns direct self-enrollment and submission permissions with
the first-party API. It changes no existing user credentials or factors.

The migration is recorded in supabase/migrations. Run tests/mfa_authorization.sql
as a complete transaction; all fictional fixtures roll back. On December 24,
2026 the database authorization tests passed before and after migration,
including AAL1 denial for a verified factor, AAL2 allowance, incomplete setup
allowance, and no lockout for unenrolled administrators. The preview build,
CI type check and 27 mocked API tests passed.

Live Auth/TOTP enrollment/sign-in with a dedicated test account is still to
be verified. Do not use real users' credentials or share QR codes, enrollment
secrets or tokens. Test incorrect and correct codes, sign out and fresh sign-in,
and confirm direct API access cannot bypass the challenge. Keep a backup
authenticator: losing the last factor requires verified account recovery through
an authorized Supabase administrator; no self-service recovery codes are provided.
Compromised-password protection remains a separate Supabase Auth configuration item.
