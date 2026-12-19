-- TEST attempts are independent of the saved SSOT and only accessible through the server.
CREATE TABLE public.parari_test_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 work_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
 test_id uuid NOT NULL,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 source_hash text NOT NULL CHECK(length(source_hash)=64),
 selection jsonb NOT NULL CHECK(jsonb_typeof(selection)='array' AND jsonb_array_length(selection) BETWEEN 1 AND 50),
 created_at timestamptz NOT NULL DEFAULT now(),
 submitted_at timestamptz,
 score integer CHECK(score BETWEEN 0 AND 100),
 passed boolean,
 correct jsonb,
 CHECK ((submitted_at IS NULL AND score IS NULL AND passed IS NULL AND correct IS NULL) OR
        (submitted_at IS NOT NULL AND score IS NOT NULL AND passed IS NOT NULL AND jsonb_typeof(correct)='array'))
);
CREATE INDEX parari_test_attempts_scope ON public.parari_test_attempts(work_id,test_id,user_id,created_at DESC);
ALTER TABLE public.parari_test_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parari_test_attempts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.parari_test_attempts TO service_role;
CREATE POLICY test_attempts_server ON public.parari_test_attempts TO service_role USING(true) WITH CHECK(true);

CREATE FUNCTION public.parari_test_start(p_work uuid,p_test uuid,p_user uuid,p_hash text,p_selection jsonb,p_retry integer,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a public.parari_test_attempts%ROWTYPE; n integer;
BEGIN
 IF p_retry NOT IN (0,1,3) THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_work::text||p_test::text||p_user::text,0));
 PERFORM 1 FROM public.parari_books WHERE id=p_work AND revision=p_revision AND is_deleted IS NOT TRUE AND (expires_at IS NULL OR expires_at>now()) FOR SHARE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT count(*) INTO n FROM public.parari_test_attempts WHERE work_id=p_work AND test_id=p_test AND user_id=p_user AND submitted_at IS NOT NULL;
 IF p_retry>0 AND n>=p_retry THEN RETURN jsonb_build_object('limited',true); END IF;
 SELECT * INTO a FROM public.parari_test_attempts WHERE work_id=p_work AND test_id=p_test AND user_id=p_user AND source_hash=p_hash AND submitted_at IS NULL AND created_at>now()-interval '24 hours' ORDER BY created_at DESC LIMIT 1;
 IF NOT FOUND THEN
   -- Remove abandoned attempts; a single open attempt per user/test is sufficient.
   DELETE FROM public.parari_test_attempts WHERE work_id=p_work AND test_id=p_test AND user_id=p_user AND submitted_at IS NULL;
   INSERT INTO public.parari_test_attempts(work_id,test_id,user_id,source_hash,selection) VALUES(p_work,p_test,p_user,p_hash,p_selection) RETURNING * INTO a;
 END IF;
 RETURN jsonb_build_object('id',a.id,'selection',a.selection);
END $$;

CREATE FUNCTION public.parari_test_submit(p_work uuid,p_test uuid,p_user uuid,p_attempt uuid,p_hash text,p_score integer,p_pass boolean,p_correct jsonb,p_retry integer,p_revision integer,p_step uuid,p_step_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a public.parari_test_attempts%ROWTYPE; n integer;
BEGIN
 IF p_retry NOT IN (0,1,3) OR p_score NOT BETWEEN 0 AND 100 OR p_pass IS NULL OR jsonb_typeof(p_correct) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_work::text||p_test::text||p_user::text,0));
 SELECT * INTO a FROM public.parari_test_attempts WHERE id=p_attempt AND work_id=p_work AND test_id=p_test AND user_id=p_user AND source_hash=p_hash FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF a.submitted_at IS NOT NULL THEN RETURN jsonb_build_object('score',a.score,'passed',a.passed,'correct',a.correct); END IF;
 IF a.created_at<=now()-interval '24 hours' OR jsonb_array_length(a.selection)<>jsonb_array_length(p_correct) THEN RETURN NULL; END IF;
 SELECT count(*) INTO n FROM public.parari_test_attempts WHERE work_id=p_work AND test_id=p_test AND user_id=p_user AND submitted_at IS NOT NULL;
 IF p_retry>0 AND n>=p_retry THEN RETURN NULL; END IF;
 PERFORM 1 FROM public.parari_books WHERE id=p_work AND revision=p_revision AND is_deleted IS NOT TRUE AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_step IS NOT NULL THEN
  IF NOT public.parari_stepbook_record(p_work,p_user,p_step,p_revision,p_step_revision,false,p_score,p_pass) THEN RETURN NULL; END IF;
 END IF;
 UPDATE public.parari_test_attempts SET submitted_at=now(),score=p_score,passed=p_pass,correct=p_correct WHERE id=a.id;
 RETURN jsonb_build_object('score',p_score,'passed',p_pass,'correct',p_correct);
END $$;
REVOKE ALL ON FUNCTION public.parari_test_start(uuid,uuid,uuid,text,jsonb,integer,integer),public.parari_test_submit(uuid,uuid,uuid,uuid,text,integer,boolean,jsonb,integer,integer,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.parari_test_start(uuid,uuid,uuid,text,jsonb,integer,integer),public.parari_test_submit(uuid,uuid,uuid,uuid,text,integer,boolean,jsonb,integer,integer,uuid,integer) TO service_role;
-- Readers of sold/membership works may have direct SELECT grants for legacy
-- works. A TEST-bearing source is an authoring artifact, not a reader payload.
-- Existing work authorization, ordinary QA, and all non-TEST rows stay intact.
CREATE POLICY test_source_author_only ON public.parari_books AS RESTRICTIVE FOR SELECT TO anon,authenticated
 USING (
   COALESCE(content,'') !~* '(?n)^[[:blank:]]*\[TEST([[:blank:]:]|\])'
   OR owner=(SELECT auth.uid())
   OR EXISTS(SELECT 1 FROM public.parari_work_collaborators c WHERE c.work_id=parari_books.id AND c.user_id=(SELECT auth.uid()) AND c.role='editor')
 );
