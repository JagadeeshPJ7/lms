CREATE POLICY quiz_answer_key_deny_direct ON private.quiz_answer_keys AS RESTRICTIVE FOR ALL TO anon,authenticated USING (false) WITH CHECK (false);
