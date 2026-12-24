# Course quizzes

Course managers of a published course can publish fixed, multiple-choice quizzes
from the course page. Students with active enrollment can complete a quiz once
and receive a server-calculated score. Course managers can view student attempts.
The answer key is private and never sent to student browsers; clients cannot
write or revise scores. The result is separate from assignment-grade analytics
in this first module.

The quiz schema is recorded in supabase/migrations. Run tests/quiz_authorization.sql
as a complete transaction; all fictional fixtures roll back. The database tests
passed before and after migration on December 24, 2026; they covered creation,
validation, active enrollment, scoring, one attempt, score tampering, answer-key
access, cross-tenant isolation and manager result access. The preview build and
CI checks passed. Live signed-in UI testing with dedicated role accounts remains
pending.
