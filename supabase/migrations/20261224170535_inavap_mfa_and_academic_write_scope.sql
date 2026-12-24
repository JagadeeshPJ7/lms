-- Verified MFA factors require a second factor for every existing protected table and RPC.
-- Existing users without verified factors retain access. No credentials/factors are modified.
CREATE OR REPLACE FUNCTION private.is_active_account()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS (
   SELECT 1 FROM public.profiles p
   LEFT JOIN public.organizations o ON o.id=p.organization_id
   WHERE p.id=(SELECT auth.uid()) AND p.status='active'
    AND (p.role IN ('admin','super_admin') OR p.organization_id IS NULL OR o.status='active')
    AND (
      (SELECT auth.jwt()->>'aal')='aal2'
      OR NOT EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=p.id AND f.status='verified')
    )
 )
$function$;

-- Keep direct PostgREST enrollment and assignment submissions aligned with the API.
CREATE POLICY inavap_self_enrollment_scope ON public.enrollments AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (
 private.manages_course(course_id) OR (
  student_id=(SELECT auth.uid()) AND (SELECT private.my_role())='student' AND status='active'
  AND EXISTS(SELECT 1 FROM public.courses c WHERE c.id=enrollments.course_id AND c.status='published'
    AND (c.organization_id IS NULL OR c.organization_id=(SELECT private.my_org())))
 )
);

CREATE POLICY inavap_submission_insert_scope ON public.submissions AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (
 student_id=(SELECT auth.uid()) AND (SELECT private.my_role())='student'
 AND EXISTS(SELECT 1 FROM public.assignments a JOIN public.enrollments e ON e.course_id=a.course_id
    WHERE a.id=submissions.assignment_id AND e.student_id=(SELECT auth.uid()) AND e.status='active')
);
CREATE POLICY inavap_submission_update_scope ON public.submissions AS RESTRICTIVE FOR UPDATE TO authenticated
USING (
 private.manages_assignment(assignment_id) OR (
  student_id=(SELECT auth.uid()) AND (SELECT private.my_role())='student'
  AND EXISTS(SELECT 1 FROM public.assignments a JOIN public.enrollments e ON e.course_id=a.course_id
      WHERE a.id=submissions.assignment_id AND e.student_id=(SELECT auth.uid()) AND e.status='active')
 )
)
WITH CHECK (
 private.manages_assignment(assignment_id) OR (
  student_id=(SELECT auth.uid()) AND (SELECT private.my_role())='student'
  AND EXISTS(SELECT 1 FROM public.assignments a JOIN public.enrollments e ON e.course_id=a.course_id
      WHERE a.id=submissions.assignment_id AND e.student_id=(SELECT auth.uid()) AND e.status='active')
 )
);
