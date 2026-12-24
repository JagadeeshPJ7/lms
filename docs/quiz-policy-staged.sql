-- Persistent multiple-choice course quizzes. Correct answers are kept outside the exposed API schema.
CREATE TABLE public.quizzes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
 description text CHECK (char_length(description)<=4000),
 created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.quiz_questions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
 prompt text NOT NULL CHECK (char_length(prompt) BETWEEN 1 AND 2000),
 options jsonb NOT NULL CHECK (jsonb_typeof(options)='array' AND jsonb_array_length(options) BETWEEN 2 AND 6),
 position integer NOT NULL CHECK (position BETWEEN 1 AND 30),
 UNIQUE(quiz_id,position)
);
CREATE TABLE private.quiz_answer_keys (
 question_id uuid PRIMARY KEY REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
 correct_index integer NOT NULL CHECK (correct_index BETWEEN 0 AND 5)
);
CREATE TABLE public.quiz_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 responses jsonb NOT NULL CHECK(jsonb_typeof(responses)='object'),
 score integer NOT NULL CHECK(score>=0),
 total integer NOT NULL CHECK(total BETWEEN 1 AND 30 AND score<=total),
 submitted_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(quiz_id,student_id)
);
CREATE INDEX quizzes_course_idx ON public.quizzes(course_id);
CREATE INDEX quiz_attempts_student_idx ON public.quiz_attempts(student_id);
CREATE INDEX quizzes_creator_idx ON public.quizzes(created_by);
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.quiz_answer_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.quizzes,public.quiz_questions,public.quiz_attempts,private.quiz_answer_keys FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.quizzes,public.quiz_questions,public.quiz_attempts TO authenticated;
CREATE POLICY quizzes_read ON public.quizzes FOR SELECT TO authenticated USING (
 (SELECT private.is_active_account()) AND (private.manages_course(course_id) OR
 ((SELECT private.my_role())='student' AND EXISTS(SELECT 1 FROM public.enrollments e WHERE e.course_id=quizzes.course_id AND e.student_id=(SELECT auth.uid()) AND e.status='active')))
);
CREATE POLICY quiz_questions_read ON public.quiz_questions FOR SELECT TO authenticated USING (
 (SELECT private.is_active_account()) AND EXISTS(SELECT 1 FROM public.quizzes q WHERE q.id=quiz_questions.quiz_id)
);
CREATE POLICY quiz_attempts_read ON public.quiz_attempts FOR SELECT TO authenticated USING (
 (SELECT private.is_active_account()) AND
 (student_id=(SELECT auth.uid()) OR private.is_parent_of(student_id) OR
 EXISTS(SELECT 1 FROM public.quizzes q WHERE q.id=quiz_attempts.quiz_id AND private.manages_course(q.course_id)))
);
CREATE FUNCTION private.create_course_quiz(p_course uuid,p_title text,p_description text,p_questions jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_quiz uuid; v_question uuid; v_item jsonb; v_options jsonb; v_option jsonb; v_index integer; v_pos integer:=0;
BEGIN
 IF NOT private.is_active_account() OR NOT private.manages_course(p_course) THEN RAISE EXCEPTION 'Permission denied' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.courses c WHERE c.id=p_course AND c.status='published') THEN RAISE EXCEPTION 'Course must be published' USING ERRCODE='22023'; END IF;
 IF p_title IS NULL OR char_length(btrim(p_title)) NOT BETWEEN 1 AND 200 OR char_length(coalesce(p_description,''))>4000 THEN RAISE EXCEPTION 'Invalid quiz title or description' USING ERRCODE='22023'; END IF;
 IF p_questions IS NULL OR jsonb_typeof(p_questions)<>'array' THEN RAISE EXCEPTION 'Questions must be an array' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_questions) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Quiz must contain 1 to 30 questions' USING ERRCODE='22023'; END IF;
 INSERT INTO public.quizzes(course_id,title,description,created_by) VALUES(p_course,btrim(p_title),nullif(btrim(p_description),''),(SELECT auth.uid())) RETURNING id INTO v_quiz;
 FOR v_item IN SELECT value FROM jsonb_array_elements(p_questions) LOOP
  v_pos:=v_pos+1;
  IF jsonb_typeof(v_item)<>'object' OR jsonb_typeof(v_item->'prompt') IS DISTINCT FROM 'string' OR char_length(btrim(v_item->>'prompt')) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Invalid question' USING ERRCODE='22023'; END IF;
  v_options:=v_item->'options';
  IF jsonb_typeof(v_options) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid options' USING ERRCODE='22023'; END IF;
  IF jsonb_array_length(v_options) NOT BETWEEN 2 AND 6 THEN RAISE EXCEPTION 'Provide 2 to 6 options' USING ERRCODE='22023'; END IF;
  FOR v_option IN SELECT value FROM jsonb_array_elements(v_options) LOOP
   IF jsonb_typeof(v_option)<>'string' OR char_length(btrim(v_option#>>'{}')) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Invalid option text' USING ERRCODE='22023'; END IF;
  END LOOP;
  IF (SELECT count(DISTINCT lower(btrim(value))) FROM jsonb_array_elements_text(v_options))<>jsonb_array_length(v_options) THEN RAISE EXCEPTION 'Answer choices must be distinct' USING ERRCODE='22023'; END IF;
  IF jsonb_typeof(v_item->'correct_index') IS DISTINCT FROM 'number' OR coalesce(v_item->>'correct_index','')!~'^[0-5]$' THEN RAISE EXCEPTION 'Invalid correct answer' USING ERRCODE='22023'; END IF;
  v_index:=(v_item->>'correct_index')::integer;
  IF v_index>=jsonb_array_length(v_options) THEN RAISE EXCEPTION 'Correct answer is outside options' USING ERRCODE='22023'; END IF;
  INSERT INTO public.quiz_questions(quiz_id,prompt,options,position) VALUES(v_quiz,btrim(v_item->>'prompt'),v_options,v_pos) RETURNING id INTO v_question;
  INSERT INTO private.quiz_answer_keys(question_id,correct_index) VALUES(v_question,v_index);
 END LOOP;
 RETURN v_quiz;
END $fn$;

CREATE FUNCTION private.submit_course_quiz(p_quiz uuid,p_responses jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_user uuid:=(SELECT auth.uid()); v_course uuid; v_total integer; v_score integer:=0; v_q record; v_value jsonb; v_index integer; v_id uuid;
BEGIN
 IF NOT private.is_active_account() OR private.my_role() IS DISTINCT FROM 'student'::public.user_role THEN RAISE EXCEPTION 'Permission denied' USING ERRCODE='42501'; END IF;
 SELECT course_id INTO v_course FROM public.quizzes WHERE id=p_quiz;
 IF v_course IS NULL OR NOT EXISTS(SELECT 1 FROM public.enrollments e WHERE e.course_id=v_course AND e.student_id=v_user AND e.status='active') THEN RAISE EXCEPTION 'Permission denied' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.quiz_attempts a WHERE a.quiz_id=p_quiz AND a.student_id=v_user) THEN RAISE EXCEPTION 'Quiz already submitted' USING ERRCODE='23505'; END IF;
 IF p_responses IS NULL OR jsonb_typeof(p_responses)<>'object' THEN RAISE EXCEPTION 'Invalid responses' USING ERRCODE='22023'; END IF;
 SELECT count(*) INTO v_total FROM public.quiz_questions WHERE quiz_id=p_quiz;
 IF v_total<1 OR (SELECT count(*) FROM jsonb_object_keys(p_responses))<>v_total THEN RAISE EXCEPTION 'Answer every question' USING ERRCODE='22023'; END IF;
 FOR v_q IN SELECT q.id,q.options,k.correct_index FROM public.quiz_questions q JOIN private.quiz_answer_keys k ON k.question_id=q.id WHERE q.quiz_id=p_quiz LOOP
  v_value:=p_responses->v_q.id::text;
  IF jsonb_typeof(v_value) IS DISTINCT FROM 'number' OR coalesce(v_value::text,'')!~'^[0-5]$' THEN RAISE EXCEPTION 'Invalid answer' USING ERRCODE='22023'; END IF;
  v_index:=(v_value::text)::integer;
  IF v_index>=jsonb_array_length(v_q.options) THEN RAISE EXCEPTION 'Invalid answer option' USING ERRCODE='22023'; END IF;
  IF v_index=v_q.correct_index THEN v_score:=v_score+1; END IF;
 END LOOP;
 INSERT INTO public.quiz_attempts(quiz_id,student_id,responses,score,total) VALUES(p_quiz,v_user,p_responses,v_score,v_total)
 ON CONFLICT (quiz_id,student_id) DO NOTHING RETURNING id INTO v_id;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Quiz already submitted' USING ERRCODE='23505'; END IF;
 RETURN jsonb_build_object('id',v_id,'score',v_score,'total',v_total);
END $fn$;

-- Public entry points are security-invoker; protected operations run only through checked private functions.
CREATE FUNCTION public.create_course_quiz(p_course uuid,p_title text,p_description text,p_questions jsonb)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT private.create_course_quiz(p_course,p_title,p_description,p_questions)
$fn$;
CREATE FUNCTION public.submit_course_quiz(p_quiz uuid,p_responses jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$
 SELECT private.submit_course_quiz(p_quiz,p_responses)
$fn$;
REVOKE ALL ON FUNCTION private.create_course_quiz(uuid,text,text,jsonb),private.submit_course_quiz(uuid,jsonb),public.create_course_quiz(uuid,text,text,jsonb),public.submit_course_quiz(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.create_course_quiz(uuid,text,text,jsonb),private.submit_course_quiz(uuid,jsonb),public.create_course_quiz(uuid,text,text,jsonb),public.submit_course_quiz(uuid,jsonb) TO authenticated;
