BEGIN;
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000001','inavap-security-student@example.invalid','{}'::jsonb),
('79aeb3f7-3ca7-4a2e-93c3-000000000002','inavap-security-other@example.invalid','{}'::jsonb),
('79aeb3f7-3ca7-4a2e-93c3-000000000003','inavap-security-suspended@example.invalid','{}'::jsonb),
('79aeb3f7-3ca7-4a2e-93c3-000000000004','inavap-security-tenant@example.invalid','{}'::jsonb),
('79aeb3f7-3ca7-4a2e-93c3-000000000005','inavap-security-recruiter@example.invalid','{}'::jsonb),
('79aeb3f7-3ca7-4a2e-93c3-000000000006','inavap-security-admin@example.invalid','{}'::jsonb),
('79aeb3f7-3ca7-4a2e-93c3-000000000007','inavap-security-super@example.invalid','{}'::jsonb);
INSERT INTO public.organizations(id,name,type,status) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000008','Security test tenant','institute','suspended');
UPDATE public.profiles SET status='suspended' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000003';
UPDATE public.profiles SET organization_id='79aeb3f7-3ca7-4a2e-93c3-000000000008' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000004';
UPDATE public.profiles SET role='business' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000005';
UPDATE public.profiles SET role='admin' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000006';
UPDATE public.profiles SET role='super_admin' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000007';
INSERT INTO public.candidate_profiles(profile_id,headline) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000001','Applicant'),('79aeb3f7-3ca7-4a2e-93c3-000000000002','Unrelated candidate');
INSERT INTO public.business_accounts(company_name,contact_email) VALUES ('Security test business','inavap-security-recruiter@example.invalid');
INSERT INTO public.job_postings(id,posted_by,title,description) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000009','79aeb3f7-3ca7-4a2e-93c3-000000000005','Security test job','Fictional transaction only');
INSERT INTO public.job_applications(job_id,candidate_id) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000009','79aeb3f7-3ca7-4a2e-93c3-000000000001');
INSERT INTO public.course_categories(id,name) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000012','Security test category 79aeb3f7');
INSERT INTO public.courses(id,title) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000010','Security test course');
INSERT INTO public.lessons(id,course_id,title) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000011','79aeb3f7-3ca7-4a2e-93c3-000000000010','Security test lesson');
INSERT INTO public.enrollments(student_id,course_id,status) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000001','79aeb3f7-3ca7-4a2e-93c3-000000000010','active');
INSERT INTO public.lesson_progress(student_id,lesson_id,completed) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000001','79aeb3f7-3ca7-4a2e-93c3-000000000011',true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000001',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000001","role":"authenticated"}',true);
DO $test$ BEGIN
 IF NOT private.is_active_account() OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000001') THEN RAISE EXCEPTION 'Active student blocked'; END IF;
 IF EXISTS(SELECT 1 FROM public.candidate_profiles WHERE profile_id='79aeb3f7-3ca7-4a2e-93c3-000000000002') THEN RAISE EXCEPTION 'Student reads unrelated candidate'; END IF;
 IF public.issue_course_certificate('79aeb3f7-3ca7-4a2e-93c3-000000000001','79aeb3f7-3ca7-4a2e-93c3-000000000010') IS NULL THEN RAISE EXCEPTION 'Authorized certificate failed'; END IF;
 BEGIN PERFORM public.issue_course_certificate('79aeb3f7-3ca7-4a2e-93c3-000000000002','79aeb3f7-3ca7-4a2e-93c3-000000000010'); RAISE EXCEPTION 'Unauthorized certificate allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO public.audit_logs(actor_id,action) VALUES ('79aeb3f7-3ca7-4a2e-93c3-000000000001','forged'); RAISE EXCEPTION 'Audit forgery allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000003',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000003","role":"authenticated"}',true);
DO $test$ BEGIN IF private.is_active_account() OR EXISTS(SELECT 1 FROM public.profiles WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000003') OR EXISTS(SELECT 1 FROM public.course_categories WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000012') THEN RAISE EXCEPTION 'Suspended account allowed'; END IF; END $test$;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000004',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000004","role":"authenticated"}',true);
DO $test$ BEGIN IF private.is_active_account() OR EXISTS(SELECT 1 FROM public.profiles WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000004') THEN RAISE EXCEPTION 'Suspended tenant allowed'; END IF; END $test$;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000005',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000005","role":"authenticated"}',true);
DO $test$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.candidate_profiles WHERE profile_id='79aeb3f7-3ca7-4a2e-93c3-000000000001') THEN RAISE EXCEPTION 'Recruiter cannot see own applicant'; END IF;
 IF EXISTS(SELECT 1 FROM public.candidate_profiles WHERE profile_id='79aeb3f7-3ca7-4a2e-93c3-000000000002') THEN RAISE EXCEPTION 'Recruiter sees unrelated candidate'; END IF;
 BEGIN PERFORM public.set_organization_status('79aeb3f7-3ca7-4a2e-93c3-000000000008','active'); RAISE EXCEPTION 'Unauthorized suspension RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000006',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000006","role":"authenticated"}',true);
DO $test$ BEGIN
 UPDATE public.profiles SET full_name='Not allowed' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000007'; IF FOUND THEN RAISE EXCEPTION 'Admin changed super administrator'; END IF;
 BEGIN UPDATE public.profiles SET role='super_admin' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000002'; RAISE EXCEPTION 'Admin promoted user'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.profiles SET full_name='Authorized edit' WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000002'; IF NOT FOUND THEN RAISE EXCEPTION 'Admin cannot manage normal users'; END IF;
END $test$;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000007',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000007","role":"authenticated"}',true);
DO $test$ BEGIN
 PERFORM public.set_organization_status('79aeb3f7-3ca7-4a2e-93c3-000000000008','active');
 IF NOT EXISTS (SELECT 1 FROM public.audit_logs WHERE entity_id='79aeb3f7-3ca7-4a2e-93c3-000000000008' AND action='organization_status_changed') THEN RAISE EXCEPTION 'Status audit missing'; END IF;
END $test$;
SELECT set_config('request.jwt.claim.sub','79aeb3f7-3ca7-4a2e-93c3-000000000004',true),set_config('request.jwt.claims','{"sub":"79aeb3f7-3ca7-4a2e-93c3-000000000004","role":"authenticated"}',true);
DO $test$ BEGIN IF NOT private.is_active_account() OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id='79aeb3f7-3ca7-4a2e-93c3-000000000004') THEN RAISE EXCEPTION 'Reactivated tenant blocked'; END IF; END $test$;
RESET ROLE;
SELECT 'All authorization checks passed (transaction rolls back)' AS result;
ROLLBACK;