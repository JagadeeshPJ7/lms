BEGIN;
-- Run in a disposable database, or as one complete transaction. No fixtures persist.
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('b1990111-1717-4a12-8000-000000000001','inavap-mfa-test@example.invalid','{}'::jsonb),
 ('b1990111-1717-4a12-8000-000000000002','inavap-mfa-unenrolled@example.invalid','{}'::jsonb),
 ('b1990111-1717-4a12-8000-000000000003','inavap-mfa-admin@example.invalid','{}'::jsonb);
INSERT INTO auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at,friendly_name)
 VALUES ('b1990111-1717-4a12-8000-000000000011','b1990111-1717-4a12-8000-000000000001','totp','verified',now(),now(),'Rollback-only test'),
 ('b1990111-1717-4a12-8000-000000000012','b1990111-1717-4a12-8000-000000000002','totp','unverified',now(),now(),'Rollback-only test');
INSERT INTO public.organizations(id,name,type,status) VALUES
 ('b1990111-1717-4a12-8000-000000000020','INAVAP temporary verification A','institute','active'),
 ('b1990111-1717-4a12-8000-000000000021','INAVAP temporary verification B','institute','active');
UPDATE public.profiles SET organization_id='b1990111-1717-4a12-8000-000000000020' WHERE id IN ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000002');
UPDATE public.profiles SET role='super_admin' WHERE id='b1990111-1717-4a12-8000-000000000003';
INSERT INTO public.courses(id,title,organization_id,status) VALUES
 ('b1990111-1717-4a12-8000-000000000031','Rollback test published','b1990111-1717-4a12-8000-000000000020','published'),
 ('b1990111-1717-4a12-8000-000000000032','Rollback test draft','b1990111-1717-4a12-8000-000000000020','draft'),
 ('b1990111-1717-4a12-8000-000000000033','Rollback test foreign','b1990111-1717-4a12-8000-000000000021','published'),
 ('b1990111-1717-4a12-8000-000000000034','Rollback test shared',null,'published');
INSERT INTO public.assignments(id,course_id,title) VALUES
 ('b1990111-1717-4a12-8000-000000000041','b1990111-1717-4a12-8000-000000000031','Rollback test assignment');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','b1990111-1717-4a12-8000-000000000001',true),set_config('request.jwt.claims','{"sub":"b1990111-1717-4a12-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
DO $test$ BEGIN
 IF private.is_active_account() OR EXISTS(SELECT 1 FROM public.profiles WHERE id='b1990111-1717-4a12-8000-000000000001') OR EXISTS(SELECT 1 FROM public.courses WHERE id='b1990111-1717-4a12-8000-000000000031') THEN RAISE EXCEPTION 'MFA bypass from AAL1'; END IF;
 BEGIN INSERT INTO public.enrollments(student_id,course_id) VALUES ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000031'); RAISE EXCEPTION 'MFA bypass on write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claims','{"sub":"b1990111-1717-4a12-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
DO $test$ BEGIN
 IF NOT private.is_active_account() OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id='b1990111-1717-4a12-8000-000000000001') THEN RAISE EXCEPTION 'AAL2 denied'; END IF;
 INSERT INTO public.enrollments(student_id,course_id) VALUES ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000031');
 INSERT INTO public.enrollments(student_id,course_id) VALUES ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000034');
 INSERT INTO public.submissions(student_id,assignment_id,submission_text) VALUES ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000041','Test only');
 UPDATE public.submissions SET submission_text='Revision' WHERE assignment_id='b1990111-1717-4a12-8000-000000000041'; IF NOT FOUND THEN RAISE EXCEPTION 'Own ungraded submission update failed'; END IF;
 BEGIN INSERT INTO public.enrollments(student_id,course_id) VALUES ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000032'); RAISE EXCEPTION 'Draft enrollment allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.enrollments(student_id,course_id) VALUES ('b1990111-1717-4a12-8000-000000000001','b1990111-1717-4a12-8000-000000000033'); RAISE EXCEPTION 'Foreign tenant enrollment allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claim.sub','b1990111-1717-4a12-8000-000000000002',true),set_config('request.jwt.claims','{"sub":"b1990111-1717-4a12-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
DO $test$ BEGIN
 IF NOT private.is_active_account() OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id='b1990111-1717-4a12-8000-000000000002') THEN RAISE EXCEPTION 'Incomplete enrollment locked account'; END IF;
 BEGIN INSERT INTO public.submissions(student_id,assignment_id,submission_text) VALUES ('b1990111-1717-4a12-8000-000000000002','b1990111-1717-4a12-8000-000000000041','Not enrolled'); RAISE EXCEPTION 'Unenrolled submission allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT 1 FROM public.submissions WHERE student_id='b1990111-1717-4a12-8000-000000000001') THEN RAISE EXCEPTION 'Foreign student submission visible'; END IF;
END $test$;
SELECT set_config('request.jwt.claim.sub','b1990111-1717-4a12-8000-000000000003',true),set_config('request.jwt.claims','{"sub":"b1990111-1717-4a12-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
DO $test$ BEGIN
 IF NOT private.is_active_account() THEN RAISE EXCEPTION 'Unenrolled admin locked out'; END IF;
 UPDATE public.submissions SET score=80,feedback='Test grade' WHERE assignment_id='b1990111-1717-4a12-8000-000000000041'; IF NOT FOUND THEN RAISE EXCEPTION 'Manager grading blocked'; END IF;
END $test$;
RESET ROLE;
SELECT 'MFA and direct API policy authorization checks passed (rolled back)' AS result;
ROLLBACK;
