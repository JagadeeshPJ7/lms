-- INAVAP database hardening: preserve existing permissive ownership policies
-- and add a restrictive gate that requires an active account for every Data API request.
CREATE OR REPLACE FUNCTION private.is_active_account()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
 SELECT EXISTS (
   SELECT 1 FROM public.profiles p
   LEFT JOIN public.organizations o ON o.id=p.organization_id
   WHERE p.id=(SELECT auth.uid()) AND p.status='active'
    AND (p.role IN ('admin','super_admin') OR p.organization_id IS NULL OR o.status='active')
 )
$function$;
REVOKE ALL ON FUNCTION private.is_active_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_account() TO authenticated;
CREATE POLICY inavap_active_account ON public.announcements AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.assignments AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.attendance AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.audit_logs AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.business_accounts AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.candidate_profiles AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.certificates AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.course_categories AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.course_modules AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.courses AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.enrollments AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.job_applications AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.job_postings AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.lesson_progress AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.lessons AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.organizations AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.parent_student_links AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.profiles AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
CREATE POLICY inavap_active_account ON public.submissions AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT private.is_active_account())) WITH CHECK ((SELECT private.is_active_account()));
-- Anonymous Data API users do not have any applicable ownership policies. Remove their table grants.
REVOKE ALL PRIVILEGES ON TABLE public.announcements, public.assignments, public.attendance, public.audit_logs, public.business_accounts, public.candidate_profiles, public.certificates, public.course_categories, public.course_modules, public.courses, public.enrollments, public.job_applications, public.job_postings, public.lesson_progress, public.lessons, public.organizations, public.parent_student_links, public.profiles, public.submissions FROM anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE public.announcements, public.assignments, public.attendance, public.audit_logs, public.business_accounts, public.candidate_profiles, public.certificates, public.course_categories, public.course_modules, public.courses, public.enrollments, public.job_applications, public.job_postings, public.lesson_progress, public.lessons, public.organizations, public.parent_student_links, public.profiles, public.submissions FROM authenticated;
-- Candidate resumes may be read by the candidate, authorized admins, and employers
-- whose own managed job received an application from that candidate.
ALTER POLICY candidate_profiles_select ON public.candidate_profiles
USING (profile_id = (SELECT auth.uid()) OR (SELECT private.is_platform_admin())
 OR private.admin_of_profile(profile_id)
 OR ((SELECT private.is_recruiter()) AND private.applied_to_my_jobs(profile_id)));
-- Ordinary platform admins cannot create, edit or delete privileged platform users;
-- neither admin type may change or delete its own profile via the administration API.
ALTER POLICY profiles_insert ON public.profiles WITH CHECK (
 (SELECT private.is_super_admin()) OR ((SELECT private.is_platform_admin()) AND role NOT IN ('admin','super_admin'))
);
ALTER POLICY profiles_update ON public.profiles USING (
 id <> (SELECT auth.uid()) AND ((SELECT private.is_super_admin()) OR
 ((SELECT private.is_platform_admin()) AND role NOT IN ('admin','super_admin')))
) WITH CHECK (
 id <> (SELECT auth.uid()) AND ((SELECT private.is_super_admin()) OR
 ((SELECT private.is_platform_admin()) AND role NOT IN ('admin','super_admin')))
);
ALTER POLICY profiles_delete ON public.profiles USING (
 id <> (SELECT auth.uid()) AND ((SELECT private.is_super_admin()) OR
 ((SELECT private.is_platform_admin()) AND role NOT IN ('admin','super_admin')))
);
-- Protect the integrity of audit events. Status changes are logged by the guarded function.
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;
-- Keep existing RPC names for clients but put elevated implementation in the private schema.
ALTER FUNCTION public.issue_course_certificate(uuid,uuid) SET SCHEMA private;
CREATE OR REPLACE FUNCTION private.issue_course_certificate(p_student uuid,p_course uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE cert_id uuid; total_lessons integer; completed_lessons integer;
BEGIN
 IF NOT private.is_active_account() OR p_student IS DISTINCT FROM auth.uid()
    OR private.my_role() IS DISTINCT FROM 'student'::public.user_role THEN
  RAISE EXCEPTION 'Not authorized to issue this certificate' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.enrollments WHERE student_id=p_student AND course_id=p_course AND status='active') THEN
  RAISE EXCEPTION 'An active enrollment is required' USING ERRCODE='42501';
 END IF;
 SELECT count(*) INTO total_lessons FROM public.lessons WHERE course_id=p_course;
 SELECT count(DISTINCT lp.lesson_id) INTO completed_lessons FROM public.lesson_progress lp
 JOIN public.lessons l ON l.id=lp.lesson_id
 WHERE lp.student_id=p_student AND lp.completed=true AND l.course_id=p_course;
 IF total_lessons=0 OR completed_lessons<total_lessons THEN
  RAISE EXCEPTION 'Course is not complete';
 END IF;
 INSERT INTO public.certificates(student_id,course_id,certificate_number)
 VALUES(p_student,p_course,'INAVAP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)))
 ON CONFLICT(student_id,course_id) DO UPDATE SET issued_at=public.certificates.issued_at RETURNING id INTO cert_id;
 RETURN cert_id;
END;
$function$;
REVOKE ALL ON FUNCTION private.issue_course_certificate(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.issue_course_certificate(uuid,uuid) TO authenticated;
CREATE FUNCTION public.issue_course_certificate(p_student uuid,p_course uuid)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $function$ SELECT private.issue_course_certificate(p_student,p_course) $function$;
REVOKE ALL ON FUNCTION public.issue_course_certificate(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_course_certificate(uuid,uuid) TO authenticated;
ALTER FUNCTION public.set_organization_status(uuid,text) SET SCHEMA private;
CREATE OR REPLACE FUNCTION private.set_organization_status(p_org uuid,p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
 IF NOT private.is_active_account() OR NOT private.is_super_admin() THEN
   RAISE EXCEPTION 'Super administrator required' USING ERRCODE='42501';
 END IF;
 IF p_status IS NULL OR p_status NOT IN ('active','suspended') THEN
   RAISE EXCEPTION 'Invalid organization status' USING ERRCODE='22023';
 END IF;
 UPDATE public.organizations SET status=p_status WHERE id=p_org;
 IF NOT FOUND THEN RAISE EXCEPTION 'Organization not found' USING ERRCODE='P0002'; END IF;
 INSERT INTO public.audit_logs(actor_id,organization_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),p_org,'organization_status_changed','organization',p_org,jsonb_build_object('status',p_status));
END;
$function$;
REVOKE ALL ON FUNCTION private.set_organization_status(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.set_organization_status(uuid,text) TO authenticated;
CREATE FUNCTION public.set_organization_status(p_org uuid,p_status text)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $function$ SELECT private.set_organization_status(p_org,p_status) $function$;
REVOKE ALL ON FUNCTION public.set_organization_status(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_organization_status(uuid,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
