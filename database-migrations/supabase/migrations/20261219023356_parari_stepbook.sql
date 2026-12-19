-- STEPBOOK operational records; course manuscript continues to live in parari_books.content.
CREATE TABLE public.parari_stepbook_enrollments (
 book_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 started_at timestamptz NOT NULL DEFAULT now(),
 cancelled_at timestamptz,
 PRIMARY KEY(book_id,user_id)
);
CREATE INDEX parari_stepbook_enrollments_user_idx ON public.parari_stepbook_enrollments(user_id,book_id);
CREATE TABLE public.parari_stepbook_progress (
 book_id uuid NOT NULL,
 user_id uuid NOT NULL,
 page_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
 confirmed_at timestamptz,
 passed_at timestamptz,
 best_score integer CHECK(best_score BETWEEN 0 AND 100),
 PRIMARY KEY(book_id,user_id,page_id),
 FOREIGN KEY(book_id,user_id) REFERENCES public.parari_stepbook_enrollments(book_id,user_id) ON DELETE CASCADE
);
ALTER TABLE public.parari_stepbook_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parari_stepbook_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parari_stepbook_enrollments,public.parari_stepbook_progress FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.parari_stepbook_enrollments,public.parari_stepbook_progress TO service_role;

-- Only this internal schema may inspect enrollment rows from a work edit trigger.
CREATE SCHEMA IF NOT EXISTS parari_stepbook_private;
REVOKE ALL ON SCHEMA parari_stepbook_private FROM PUBLIC,anon,authenticated;
CREATE FUNCTION parari_stepbook_private.header(p_source text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT split_part(replace(ltrim(coalesce(p_source,'')),E'\r\n',E'\n'),E'\n\n',1)
$$;
CREATE FUNCTION parari_stepbook_private.is_book(p_source text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT parari_stepbook_private.header(p_source) ~* E'^\\[(BOOK|BOOKINFO)([: \\t\\]])' AND parari_stepbook_private.header(p_source) ~* E'(^|\\n)[ \\t]*mode[ \\t]*:[ \\t]*stepbook[ \\t]*(\\n|$)'
$$;
CREATE FUNCTION parari_stepbook_private.is_page(p_source text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT parari_stepbook_private.header(p_source) ~* E'^\\[(PAGE|PAGEINFO)([: \\t\\]])' AND parari_stepbook_private.header(p_source) ~* E'(^|\\n)[ \\t]*stepbookStep[ \\t]*:[ \\t]*true[ \\t]*(\\n|$)'
$$;
CREATE FUNCTION parari_stepbook_private.field(p_source text,p_key text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT btrim((regexp_match(parari_stepbook_private.header(p_source),'(?im)^'||p_key||'[ \t]*:[ \t]*([^\r\n]*)$'))[1])
$$;
CREATE FUNCTION parari_stepbook_private.guard_work() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_step boolean := false; old_book boolean := false; old_parent text; new_parent text; locked boolean;
BEGIN
 IF TG_OP='UPDATE' THEN
   old_step:=parari_stepbook_private.is_page(OLD.content); old_book:=parari_stepbook_private.is_book(OLD.content);
 END IF;
 IF old_step OR parari_stepbook_private.is_page(NEW.content) THEN
   new_parent:=parari_stepbook_private.field(NEW.content,'originBookId');
   IF NEW.visibility IS DISTINCT FROM 'private' OR NEW.is_public IS TRUE
     OR NOT parari_stepbook_private.is_page(NEW.content)
     OR coalesce(new_parent,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     THEN RAISE EXCEPTION 'STEPBOOK pages must remain private'; END IF;
   IF old_step THEN
     old_parent:=parari_stepbook_private.field(OLD.content,'originBookId');
     IF old_parent IS DISTINCT FROM new_parent OR OLD.owner IS DISTINCT FROM NEW.owner THEN RAISE EXCEPTION 'STEPBOOK page ownership cannot change'; END IF;
     SELECT EXISTS(SELECT 1 FROM public.parari_stepbook_enrollments WHERE book_id=new_parent::uuid) INTO locked;
     IF locked AND (parari_stepbook_private.field(OLD.content,'stepRule') IS DISTINCT FROM parari_stepbook_private.field(NEW.content,'stepRule')
       OR parari_stepbook_private.field(OLD.content,'stepHours') IS DISTINCT FROM parari_stepbook_private.field(NEW.content,'stepHours')
       OR parari_stepbook_private.field(OLD.content,'stepPass') IS DISTINCT FROM parari_stepbook_private.field(NEW.content,'stepPass'))
       THEN RAISE EXCEPTION 'STEPBOOK rule locked after enrollment'; END IF;
   END IF;
 END IF;
 IF old_book THEN
   IF NOT parari_stepbook_private.is_book(NEW.content) OR OLD.owner IS DISTINCT FROM NEW.owner THEN RAISE EXCEPTION 'STEPBOOK mode cannot be removed'; END IF;
   IF EXISTS(SELECT 1 FROM public.parari_stepbook_enrollments WHERE book_id=OLD.id) THEN
    IF ARRAY(SELECT m[1] FROM regexp_matches(coalesce(OLD.content,''),'(?im)^\s*\[PAGE_REF\s+id=([^\]\s]+)\]\s*$','g') m)
        IS DISTINCT FROM ARRAY(SELECT m[1] FROM regexp_matches(coalesce(NEW.content,''),'(?im)^\s*\[PAGE_REF\s+id=([^\]\s]+)\]\s*$','g') m)
      OR parari_stepbook_private.field(OLD.content,'stepRule') IS DISTINCT FROM parari_stepbook_private.field(NEW.content,'stepRule')
      OR parari_stepbook_private.field(OLD.content,'stepHours') IS DISTINCT FROM parari_stepbook_private.field(NEW.content,'stepHours')
      OR parari_stepbook_private.field(OLD.content,'stepPass') IS DISTINCT FROM parari_stepbook_private.field(NEW.content,'stepPass')
      THEN RAISE EXCEPTION 'STEPBOOK sequence and rules locked after enrollment'; END IF;
   END IF;
 END IF;
 RETURN NEW;
END
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA parari_stepbook_private FROM PUBLIC,anon,authenticated;
CREATE TRIGGER parari_stepbook_work_guard BEFORE INSERT OR UPDATE OF content,visibility,is_public,owner ON public.parari_books
FOR EACH ROW EXECUTE FUNCTION parari_stepbook_private.guard_work();
-- Serialize enrollment and receipt writes with the authoritative work revision.
GRANT USAGE ON SCHEMA parari_stepbook_private TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA parari_stepbook_private TO service_role;
CREATE FUNCTION public.parari_stepbook_join(p_book uuid,p_user uuid,p_revision integer) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.parari_books%ROWTYPE;
BEGIN
 SELECT * INTO b FROM public.parari_books WHERE id=p_book FOR UPDATE;
 IF NOT FOUND OR b.owner=p_user OR b.revision IS DISTINCT FROM p_revision OR b.visibility NOT IN ('public','unlisted') OR b.is_deleted IS TRUE
   OR (b.expires_at IS NOT NULL AND b.expires_at<=now()) OR NOT parari_stepbook_private.is_book(b.content)
   OR EXISTS(SELECT 1 FROM public.commerce_products WHERE work_id=p_book AND active IS TRUE)
 THEN RETURN false; END IF;
 INSERT INTO public.parari_stepbook_enrollments(book_id,user_id) VALUES(p_book,p_user)
 ON CONFLICT(book_id,user_id) DO UPDATE SET cancelled_at=NULL;
 RETURN true;
END $$;
CREATE FUNCTION public.parari_stepbook_record(p_book uuid,p_user uuid,p_page uuid,p_book_revision integer,p_page_revision integer,p_confirm boolean,p_score integer,p_pass boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.parari_books%ROWTYPE; p public.parari_books%ROWTYPE;
BEGIN
 SELECT * INTO b FROM public.parari_books WHERE id=p_book FOR UPDATE;
 IF NOT FOUND OR b.revision IS DISTINCT FROM p_book_revision OR b.visibility NOT IN ('public','unlisted') OR b.is_deleted IS TRUE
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
-- Separate opt-in and deduplication for STEPBOOK. Existing NEWSLETTER device
-- registration and global notification preference are reused, not duplicated.
ALTER TABLE public.parari_stepbook_enrollments ADD COLUMN notify boolean NOT NULL DEFAULT false,
 ADD COLUMN next_scan_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX parari_stepbook_notify_idx ON public.parari_stepbook_enrollments(next_scan_at) WHERE notify AND cancelled_at IS NULL;
CREATE TABLE public.parari_stepbook_push_receipts(
 book_id uuid NOT NULL,user_id uuid NOT NULL,page_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
 device_id uuid NOT NULL REFERENCES public.parari_newsletter_push_devices(id) ON DELETE CASCADE,
 claimed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(book_id,user_id,page_id,device_id),
 FOREIGN KEY(book_id,user_id) REFERENCES public.parari_stepbook_enrollments(book_id,user_id) ON DELETE CASCADE
);
ALTER TABLE public.parari_stepbook_push_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.parari_stepbook_push_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.parari_stepbook_push_receipts TO service_role;
