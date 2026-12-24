# Course quizzes

Managers of a published course can publish fixed, multiple-choice quizzes from the course page. Students with active enrollment can complete a quiz once and receive a server-calculated score. Course managers can see student attempts. The answer key is private and never sent to the student browser; clients cannot write or revise scores. The quiz schema does not modify existing data. Quiz grades are separate from assignment-grade analytics for this first module.

Deploy the staged quiz schema after preview build and rollback-only SQL tests pass. Run the staged schema plus tests/quiz_authorization.sql inside a single transaction and ROLLBACK. Then verify populated roles, creation, submission, results and cross-tenant denial using dedicated test users. Do not expose solution keys, real credentials, or production records in test output. 
