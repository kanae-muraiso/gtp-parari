-- Learning assignments are operational data; the existing work SSOT remains canonical.
CREATE TABLE public.parari_learning_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.class_schools(id) ON DELETE CASCADE,
 work_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
 target_kind text NOT NULL CHECK (target_kind IN ('school','course','class','student')),
 target_id uuid,
 completion text NOT NULL CHECK (completion IN ('read','test','pass','stepbook')),
 test_id uuid,
 starts_at timestamptz NOT NULL DEFAULT now(),
 due_at timestamptz,
 archived_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((target_kind='school')=(target_id IS NULL)),
 CHECK ((completion IN ('test','pass'))=(test_id IS NOT NULL)),
 CHECK (due_at IS NULL OR due_at>=starts_at)
);
CREATE INDEX parari_learning_school_idx ON public.parari_learning_assignments(school_id,created_at DESC);
CREATE INDEX parari_learning_work_idx ON public.parari_learning_assignments(work_id) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX parari_learning_active_target_idx ON public.parari_learning_assignments(school_id,work_id,target_kind,coalesce(target_id,'00000000-0000-0000-0000-000000000000'::uuid)) WHERE archived_at IS NULL;
CREATE TABLE public.parari_learning_read_receipts (
 assignment_id uuid NOT NULL REFERENCES public.parari_learning_assignments(id) ON DELETE CASCADE,
 enrollment_id uuid NOT NULL REFERENCES public.school_enrollments(id) ON DELETE CASCADE,
 confirmed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(assignment_id,enrollment_id)
);
ALTER TABLE public.parari_learning_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parari_learning_read_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parari_learning_assignments,public.parari_learning_read_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.parari_learning_assignments,public.parari_learning_read_receipts TO service_role;

-- Only a directly linked, active, unambiguous learner is supported in v1.
-- Never grant a guardian the learner's TEST identity.
CREATE FUNCTION public.parari_learning_members(p_school uuid) RETURNS TABLE(enrollment_id uuid,user_id uuid,name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT e.id,e.user_id,e.name FROM public.school_enrollments e
 JOIN public.class_schools s ON s.id=e.school_id
 WHERE e.school_id=p_school AND s.archived_at IS NULL AND e.status='active' AND e.user_id IS NOT NULL
 AND e.user_id<>s.owner_user_id
 AND coalesce((to_jsonb(e)->>'ends_on')::date,'infinity'::date)>=(now() AT TIME ZONE 'Asia/Tokyo')::date
 AND (SELECT count(*) FROM public.school_enrollments n WHERE n.school_id=e.school_id AND n.user_id=e.user_id AND n.status='active')=1
 AND NOT EXISTS(SELECT 1 FROM public.school_admission_cases c WHERE c.school_id=e.school_id AND c.enrollment_id=e.id AND (
   c.starts_on> (now() AT TIME ZONE 'Asia/Tokyo')::date
   OR (c.learner_user_id IS NOT NULL AND c.learner_user_id<>e.user_id)
   OR (c.applicant_user_id=e.user_id AND c.learner_user_id IS DISTINCT FROM e.user_id AND
       (c.applicant_audience='minor' OR c.application_fields ? 'guardianEmail' OR c.briefing_followup #>> '{design,audience}'='minor'))
 ))
$$;

-- Do not give class assignments purchase, membership, newsletter, contribution,
-- or direct access to a dedicated STEP. Recheck the current work at every grant.
CREATE FUNCTION public.parari_learning_work_allowed(p_work uuid,p_school uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.parari_books w JOIN public.class_schools s ON s.id=p_school AND s.owner_user_id=w.owner
  WHERE w.id=p_work AND s.archived_at IS NULL AND w.is_deleted IS NOT TRUE
  AND (w.expires_at IS NULL OR w.expires_at>now()) AND w.visibility IN ('private','public','unlisted')
  AND parari_stepbook_private.header(w.content) ~* E'^\\[(PAGE|PAGEINFO|BOOK|BOOKINFO)([: \\t\\]])'
  AND NOT parari_stepbook_private.is_page(w.content)
  AND parari_stepbook_private.field(w.content,'originBookId') IS NULL
  AND lower(coalesce(parari_stepbook_private.field(w.content,'authoringSet'),'')) NOT IN ('newsletter','kindle')
  AND lower(coalesce(parari_stepbook_private.field(w.content,'mode'),'')) IN ('','stepbook')
  AND parari_stepbook_private.field(w.content,'diaryMode') IS NULL
  AND parari_stepbook_private.field(w.content,'collaborationMode') IS NULL
  AND NOT EXISTS(SELECT 1 FROM public.commerce_products p WHERE p.work_id=w.id AND p.active IS TRUE)
  AND NOT EXISTS(
    SELECT 1 FROM regexp_matches(coalesce(w.content,''),'(?im)^\s*\[PAGE_REF\s+id=([^\]\s]+)\]\s*$','g') r
    LEFT JOIN public.parari_books child ON child.id::text=r[1]
    WHERE child.id IS NULL OR child.owner<>w.owner OR child.visibility IS NULL OR child.visibility NOT IN ('private','public','unlisted')
      OR child.is_deleted IS TRUE OR child.expires_at<=now()
      OR lower(coalesce(parari_stepbook_private.field(child.content,'authoringSet'),''))='newsletter'
      OR (parari_stepbook_private.is_page(child.content) AND NOT parari_stepbook_private.is_book(w.content))
      OR EXISTS(SELECT 1 FROM public.commerce_products p WHERE p.work_id=child.id AND p.active IS TRUE)
  )
 )
$$;
CREATE FUNCTION public.parari_learning_recipients(p_assignment uuid) RETURNS TABLE(enrollment_id uuid,user_id uuid,name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT m.enrollment_id,m.user_id,m.name FROM public.parari_learning_assignments a
 CROSS JOIN LATERAL public.parari_learning_members(a.school_id) m
 WHERE a.id=p_assignment AND a.archived_at IS NULL
 AND public.parari_learning_work_allowed(a.work_id,a.school_id)
 AND (a.target_kind='school' OR (a.target_kind='student' AND a.target_id=m.enrollment_id)
 OR EXISTS(SELECT 1 FROM public.school_class_assignments ca JOIN public.school_classes c ON c.id=ca.class_id AND c.school_id=ca.school_id
 WHERE ca.school_id=a.school_id AND ca.enrollment_id=m.enrollment_id
 AND ((a.target_kind='class' AND c.id=a.target_id) OR (a.target_kind='course' AND c.product_id=a.target_id))))
$$;
CREATE FUNCTION public.parari_learning_can_read(p_work uuid,p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.parari_learning_assignments a
 CROSS JOIN LATERAL public.parari_learning_recipients(a.id) r
 WHERE a.work_id=p_work AND a.archived_at IS NULL AND a.starts_at<=now() AND r.user_id=p_user)
$$;
CREATE FUNCTION public.parari_learning_confirm(p_assignment uuid,p_user uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE member_id uuid;
BEGIN
 SELECT r.enrollment_id INTO member_id FROM public.parari_learning_assignments a
 CROSS JOIN LATERAL public.parari_learning_recipients(a.id) r
 WHERE a.id=p_assignment AND a.completion='read' AND a.starts_at<=now() AND r.user_id=p_user;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.parari_learning_read_receipts(assignment_id,enrollment_id) VALUES(p_assignment,member_id)
 ON CONFLICT DO NOTHING;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.parari_learning_members(uuid),public.parari_learning_work_allowed(uuid,uuid),public.parari_learning_recipients(uuid),public.parari_learning_can_read(uuid,uuid),public.parari_learning_confirm(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.parari_learning_members(uuid),public.parari_learning_work_allowed(uuid,uuid),public.parari_learning_recipients(uuid),public.parari_learning_can_read(uuid,uuid),public.parari_learning_confirm(uuid,uuid) TO service_role;

-- Extend the existing STEPBOOK functions, preserving the original checks,
-- locks and records. Private courses require an active CLASS assignment.
CREATE OR REPLACE FUNCTION public.parari_stepbook_join(p_book uuid,p_user uuid,p_revision integer) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.parari_books%ROWTYPE;
BEGIN
 SELECT * INTO b FROM public.parari_books WHERE id=p_book FOR UPDATE;
 IF NOT FOUND OR b.owner=p_user OR b.revision IS DISTINCT FROM p_revision OR (b.visibility IS NULL OR (b.visibility NOT IN ('public','unlisted') AND NOT (b.visibility='private' AND public.parari_learning_can_read(p_book,p_user)))) OR b.is_deleted IS TRUE
   OR (b.expires_at IS NOT NULL AND b.expires_at<=now()) OR NOT parari_stepbook_private.is_book(b.content)
   OR EXISTS(SELECT 1 FROM public.commerce_products WHERE work_id=p_book AND active IS TRUE)
 THEN RETURN false; END IF;
 INSERT INTO public.parari_stepbook_enrollments(book_id,user_id) VALUES(p_book,p_user)
 ON CONFLICT(book_id,user_id) DO UPDATE SET cancelled_at=NULL,notify=CASE WHEN b.visibility='private' THEN false ELSE parari_stepbook_enrollments.notify END;
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.parari_stepbook_record(p_book uuid,p_user uuid,p_page uuid,p_book_revision integer,p_page_revision integer,p_confirm boolean,p_score integer,p_pass boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.parari_books%ROWTYPE; p public.parari_books%ROWTYPE;
BEGIN
 SELECT * INTO b FROM public.parari_books WHERE id=p_book FOR UPDATE;
 IF NOT FOUND OR b.revision IS DISTINCT FROM p_book_revision OR (b.visibility IS NULL OR (b.visibility NOT IN ('public','unlisted') AND NOT (b.visibility='private' AND public.parari_learning_can_read(p_book,p_user)))) OR b.is_deleted IS TRUE
  OR (b.expires_at IS NOT NULL AND b.expires_at<=now()) OR NOT parari_stepbook_private.is_book(b.content)
  OR EXISTS(SELECT 1 FROM public.commerce_products WHERE work_id=p_book AND active IS TRUE) THEN RETURN false; END IF;
 PERFORM 1 FROM public.parari_stepbook_enrollments WHERE book_id=p_book AND user_id=p_user AND cancelled_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 SELECT * INTO p FROM public.parari_books WHERE id=p_page FOR UPDATE;
 IF NOT FOUND OR p.owner<>b.owner OR p.visibility<>'private' OR p.is_deleted IS TRUE OR p.revision IS DISTINCT FROM p_page_revision
  OR (p.expires_at IS NOT NULL AND p.expires_at<=now()) OR NOT parari_stepbook_private.is_page(p.content)
  OR parari_stepbook_private.field(p.content,'originBookId') IS DISTINCT FROM p_book::text
  OR NOT EXISTS(SELECT 1 FROM regexp_matches(b.content,'(?im)^\s*\[PAGE_REF\s+id=([^\]\s]+)\]\s*$','g') m WHERE m[1]=p_page::text)
  OR EXISTS(SELECT 1 FROM public.commerce_products WHERE work_id=p_page AND active IS TRUE)
  OR (p_pass AND (p_score IS NULL OR p_score NOT BETWEEN 0 AND 100)) THEN RETURN false; END IF;
 INSERT INTO public.parari_stepbook_progress(book_id,user_id,page_id,confirmed_at,passed_at,best_score)
 VALUES(p_book,p_user,p_page,CASE WHEN p_confirm THEN now() END,CASE WHEN p_pass THEN now() END,p_score)
 ON CONFLICT(book_id,user_id,page_id) DO UPDATE SET
 confirmed_at=coalesce(parari_stepbook_progress.confirmed_at,excluded.confirmed_at),
 passed_at=coalesce(parari_stepbook_progress.passed_at,excluded.passed_at),
 best_score=greatest(parari_stepbook_progress.best_score,excluded.best_score);
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.parari_stepbook_join(uuid,uuid,integer),public.parari_stepbook_record(uuid,uuid,uuid,integer,integer,boolean,integer,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.parari_stepbook_join(uuid,uuid,integer),public.parari_stepbook_record(uuid,uuid,uuid,integer,integer,boolean,integer,boolean) TO service_role;

CREATE FUNCTION public.parari_learning_catalog(p_school uuid,p_owner uuid) RETURNS TABLE(id uuid,title text,visibility text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT w.id,w.title,w.visibility FROM public.parari_books w
 JOIN public.class_schools s ON s.id=p_school AND s.owner_user_id=p_owner
 WHERE w.owner=p_owner AND public.parari_learning_work_allowed(w.id,p_school)
 ORDER BY w.updated_at DESC NULLS LAST,w.id
 LIMIT 501
$$;
CREATE FUNCTION public.parari_learning_my(p_user uuid) RETURNS TABLE(assignment_id uuid,enrollment_id uuid)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT a.id,r.enrollment_id FROM public.school_enrollments e
 JOIN public.parari_learning_assignments a ON a.school_id=e.school_id
 CROSS JOIN LATERAL public.parari_learning_recipients(a.id) r
 WHERE e.user_id=p_user AND e.status='active' AND r.enrollment_id=e.id AND r.user_id=p_user
 AND a.archived_at IS NULL AND a.starts_at<=now()
 ORDER BY a.created_at DESC,a.id LIMIT 101
$$;
REVOKE ALL ON FUNCTION public.parari_learning_catalog(uuid,uuid),public.parari_learning_my(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.parari_learning_catalog(uuid,uuid),public.parari_learning_my(uuid) TO service_role;
