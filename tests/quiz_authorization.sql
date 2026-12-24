BEGIN;
-- Rollback-only fixtures; run after the staged quiz SQL within BEGIN ... ROLLBACK.
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('b2990111-1717-4a12-8000-000000000001','inavap-quiz-instructor@example.invalid','{}'::jsonb),
 ('b2990111-1717-4a12-8000-000000000002','inavap-quiz-student@example.invalid','{}'::jsonb),
 ('b2990111-1717-4a12-8000-000000000003','inavap-quiz-other@example.invalid','{}'::jsonb);
INSERT INTO public.organizations(id,name,type,status) VALUES ('b2990111-1717-4a12-8000-000000000010','Rollback Quiz A','institute','active'),('b2990111-1717-4a12-8000-000000000011','Rollback Quiz B','institute','active');
UPDATE public.profiles SET role='instructor',organization_id='b2990111-1717-4a12-8000-000000000010' WHERE id='b2990111-1717-4a12-8000-000000000001';
UPDATE public.profiles SET organization_id='b2990111-1717-4a12-8000-000000000010' WHERE id='b2990111-1717-4a12-8000-000000000002';
UPDATE public.profiles SET organization_id='b2990111-1717-4a12-8000-000000000011' WHERE id='b2990111-1717-4a12-8000-000000000003';
INSERT INTO public.courses(id,title,status,organization_id,instructor_id) VALUES ('b2990111-1717-4a12-8000-000000000020','Rollback quiz course','published','b2990111-1717-4a12-8000-000000000010','b2990111-1717-4a12-8000-000000000001');
INSERT INTO public.enrollments(course_id,student_id) VALUES ('b2990111-1717-4a12-8000-000000000020','b2990111-1717-4a12-8000-000000000002');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','b2990111-1717-4a12-8000-000000000001',true),set_config('request.jwt.claims','{"sub":"b2990111-1717-4a12-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
DO $test$ DECLARE q uuid; BEGIN
 q:=public.create_course_quiz('b2990111-1717-4a12-8000-000000000020','Rollback quiz',null,'[{"prompt":"First test question?","options":["Choice A","Choice B"],"correct_index":1}]'::jsonb);
 PERFORM set_config('inavap.test_quiz',q::text,true);
 IF NOT EXISTS(SELECT 1 FROM public.quiz_questions WHERE quiz_id=q) THEN RAISE EXCEPTION 'Instructor cannot see quiz'; END IF;
 BEGIN PERFORM public.create_course_quiz('b2990111-1717-4a12-8000-000000000020','Invalid quiz',null,'[{"prompt":"Test","options":["A","A"],"correct_index":1}]'::jsonb); RAISE EXCEPTION 'Duplicate options accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claim.sub','b2990111-1717-4a12-8000-000000000002',true),set_config('request.jwt.claims','{"sub":"b2990111-1717-4a12-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
DO $test$ DECLARE q uuid:=current_setting('inavap.test_quiz')::uuid; question uuid; result jsonb; BEGIN
 SELECT id INTO question FROM public.quiz_questions WHERE quiz_id=q;
 IF question IS NULL THEN RAISE EXCEPTION 'Enrolled student cannot read quiz'; END IF;
 BEGIN PERFORM correct_index FROM private.quiz_answer_keys WHERE question_id=question; RAISE EXCEPTION 'Answer key exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.create_course_quiz('b2990111-1717-4a12-8000-000000000020','No access',null,'[]'); RAISE EXCEPTION 'Student created quiz'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.submit_course_quiz(q,'{}'); RAISE EXCEPTION 'Incomplete quiz accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 result:=public.submit_course_quiz(q,jsonb_build_object(question::text,1));
 IF result->>'score'<>'1' OR result->>'total'<>'1' THEN RAISE EXCEPTION 'Score incorrect'; END IF;
 BEGIN PERFORM public.submit_course_quiz(q,jsonb_build_object(question::text,0)); RAISE EXCEPTION 'Repeated attempt accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN UPDATE public.quiz_attempts SET score=0 WHERE quiz_id=q; RAISE EXCEPTION 'Score tampering allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claim.sub','b2990111-1717-4a12-8000-000000000003',true),set_config('request.jwt.claims','{"sub":"b2990111-1717-4a12-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
DO $test$ DECLARE q uuid:=current_setting('inavap.test_quiz')::uuid; BEGIN
 IF EXISTS(SELECT 1 FROM public.quizzes WHERE id=q) OR EXISTS(SELECT 1 FROM public.quiz_questions WHERE quiz_id=q) OR EXISTS(SELECT 1 FROM public.quiz_attempts WHERE quiz_id=q) THEN RAISE EXCEPTION 'Cross-tenant quiz leak'; END IF;
 BEGIN PERFORM public.submit_course_quiz(q,'{}'); RAISE EXCEPTION 'Cross-tenant quiz submission accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claim.sub','b2990111-1717-4a12-8000-000000000001',true),set_config('request.jwt.claims','{"sub":"b2990111-1717-4a12-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
DO $test$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.quiz_attempts WHERE quiz_id=current_setting('inavap.test_quiz')::uuid AND score=1) THEN RAISE EXCEPTION 'Instructor cannot view student result'; END IF; END $test$;
RESET ROLE;
SELECT 'Quiz authorization and automatic grading checks passed (rolled back)' AS result;

ROLLBACK;
