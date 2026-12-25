-- STEP 2, parari-dev ONLY. Synthetic fixtures; success and failure both roll
-- back all fixture data. Never execute on production.
DO $test$
DECLARE
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); x uuid:=gen_random_uuid();
 w uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); paid uuid:=gen_random_uuid(); sale uuid:=gen_random_uuid();
 src text:='[PAGE]'||chr(10)||'title: STEP 2 synthetic test'||chr(10)||chr(10)||'[TEXT]'||chr(10)||'SYNTHETIC_PROTECTED_BODY';
 src_book text:='[BOOK]'||chr(10)||'title: STEP 2 synthetic embedded BOOK'||chr(10)||chr(10)||'[PAGE]'||chr(10)||'title: synthetic page'||chr(10)||'[TEXT]'||chr(10)||'SYNTHETIC_PROTECTED_BODY';
 dg text:=encode(sha256(convert_to(src,'UTF8')),'hex');
 bg text:=encode(sha256(convert_to(src_book,'UTF8')),'hex');
 fp text:=encode(sha256(convert_to('synthetic verified email','UTF8')),'hex');
 notice text:='work-subscription-v1';
BEGIN
 PERFORM set_config('plpgsql.check_asserts','on',true);
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at)
    SELECT id,'step2-'||id::text||'@example.invalid',now() FROM unnest(ARRAY[a,b,r,x]) id;
  INSERT INTO public.parari_books(id,owner,title,stable_slug,content,visibility,is_public,show_in_profile_works)
    VALUES(w,a,'STEP 2 private PAGE','step2-'||w::text,src,'private',false,false),
          (p,a,'STEP 2 public PAGE','step2-'||p::text,src,'public',true,false),
          (u,b,'STEP 2 unlisted PAGE','step2-'||u::text,src,'unlisted',false,false),
          (c,b,'STEP 2 embedded BOOK','step2-'||c::text,src_book,'private',false,false),
          (paid,b,'STEP 2 ordinary paid PAGE','step2-'||paid::text,src,'private',false,false);
  -- Test policy is opt-in; public work cannot be locked without private visibility.
  BEGIN
    INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode,enabled) VALUES(p,a,'subscriber_only',true);
    RAISE EXCEPTION 'public policy unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_MUST_BE_PRIVATE'; END;
  UPDATE public.parari_books SET content='[BOOK]'||chr(10)||'[PAGE_REF id='||w::text||']' WHERE id=u;
  BEGIN
    INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode,enabled) VALUES(w,a,'subscriber_only',true);
    RAISE EXCEPTION 'reference preflight unexpectedly accepted';
  EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_REFERENCE_NOT_SUPPORTED'; END;
  UPDATE public.parari_books SET content=src WHERE id=u;
  INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode,enabled)
    VALUES(w,a,'subscriber_only',true),(c,b,'subscriber_only',true),(p,a,'public_opt_in',true);

  -- Actual anon role and both public views. Public/unlisted continue to work.
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  SET LOCAL ROLE anon;
  ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,c)), 'anon source';
  ASSERT (SELECT count(*)=0 FROM public.parari_public_works WHERE id IN(w,c)), 'anon public-source view';
  ASSERT (SELECT count(*)=0 FROM public.parari_public_work_cards WHERE id IN(w,c)), 'anon public-card view';
  -- The existing source view is security_invoker=true; anon lacks a permissive raw-source RLS.
  ASSERT (SELECT count(*)=0 FROM public.parari_public_works WHERE id IN(p,u)), 'public raw view remains source-protected';
  ASSERT (SELECT count(*)=1 FROM public.parari_public_work_cards WHERE id=p), 'public card remains accessible';
  BEGIN PERFORM public.parari_work_subscription_reader_grant(w,r,a,dg); RAISE EXCEPTION 'anon grant RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',r::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',r::text,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  ASSERT auth.uid()=r;
  ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,c)), 'nonmember raw source';
  BEGIN PERFORM public.parari_work_subscription_reader_grant(w,r,a,dg); RAISE EXCEPTION 'reader grant RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a::text,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT content=src FROM public.parari_books WHERE id=w), 'owner raw PAGE';
  BEGIN UPDATE public.parari_books SET visibility='public',is_public=true WHERE id=w;
    RAISE EXCEPTION 'owner public update allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_PROTECTED'; END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);

  SET LOCAL ROLE service_role;
  ASSERT (SELECT count(*)=2 FROM public.parari_public_works WHERE id IN(p,u)), 'server public/unlisted view';
  ASSERT NOT public.parari_work_subscription_reader_grant(w,r,a,dg), 'before enrollment';
  ASSERT NOT public.parari_work_subscription_reader_grant(c,r,b,bg), 'BOOK before enrollment';
  ASSERT NOT public.parari_register_work_subscription(w,a,a,dg,fp,notice,false), 'self registration';
  ASSERT NOT public.parari_register_work_subscription(w,r,b,dg,fp,notice,false), 'wrong owner';
  ASSERT NOT public.parari_register_work_subscription(w,r,a,fp,fp,notice,false), 'stale document';
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false), 'PAGE enrollment';
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false), 'idempotency';
  ASSERT public.parari_register_work_subscription(c,r,b,bg,fp,notice,false), 'BOOK enrollment';
  ASSERT public.parari_register_work_subscription(p,r,a,dg,fp,notice,false), 'ordinary public opt in';
  ASSERT public.parari_work_subscription_reader_grant(w,r,a,dg), 'PAGE grant';
  ASSERT public.parari_work_subscription_reader_grant(c,r,b,bg), 'BOOK grant';
  ASSERT NOT public.parari_work_subscription_reader_grant(w,x,a,dg), 'other reader denied';
  ASSERT NOT public.parari_work_subscription_reader_grant(w,r,a,fp), 'stale digest denied';
  ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id=r), 'marketing off';
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,true), 'explicit marketing';
  ASSERT public.parari_revoke_work_marketing(a,r), 'marketing revoked';
  ASSERT public.parari_work_subscription_reader_grant(w,r,a,dg), 'marketing independent';
  ASSERT public.parari_cancel_work_subscription(w,r), 'cancel PAGE';
  ASSERT NOT public.parari_work_subscription_reader_grant(w,r,a,dg), 'revisit denied';
  ASSERT public.parari_work_subscription_reader_grant(c,r,b,bg), 'other BOOK unaffected';
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false), 'rejoin';
  ASSERT public.parari_work_subscription_reader_grant(w,r,a,dg), 'rejoined';
  RESET ROLE;
  -- Real conflicting feature guards, before any live data is created.
  BEGIN UPDATE public.parari_books SET visibility='unlisted' WHERE id=w;
    RAISE EXCEPTION 'unlisted update allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_PROTECTED'; END;
  BEGIN UPDATE public.parari_books SET application_enabled=true WHERE id=w;
    RAISE EXCEPTION 'application update allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_PROTECTED'; END;
  BEGIN UPDATE public.parari_books SET owner=x WHERE id=w;
    RAISE EXCEPTION 'transfer allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_PROTECTED'; END;
  BEGIN UPDATE public.parari_books SET content='[BOOK]'||chr(10)||'[PAGE_REF id='||w::text||']' WHERE id=u;
    RAISE EXCEPTION 'incoming ref allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_REFERENCE_NOT_SUPPORTED'; END;
  BEGIN UPDATE public.parari_books SET content='[BOOK]'||chr(10)||'[PAGE_REF id='||u::text||']' WHERE id=c;
    RAISE EXCEPTION 'outgoing ref allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_REFERENCE_NOT_SUPPORTED'; END;
  BEGIN INSERT INTO public.commerce_products(owner_user_id,product_type,work_id,name,amount,active,listing_visibility)
    VALUES(a,'work',w,'STEP 2 blocked synthetic listing',100,false,'unlisted');
    RAISE EXCEPTION 'sale allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS'; END;
  BEGIN INSERT INTO public.parari_work_collaborators(work_id,user_id,role,invited_by) VALUES(w,r,'editor',a);
    RAISE EXCEPTION 'collaboration allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS'; END;
  BEGIN UPDATE public.parari_work_subscription_policies SET mode='public_opt_in' WHERE work_id=w;
    RAISE EXCEPTION 'mode release allowed'; EXCEPTION WHEN check_violation THEN ASSERT SQLERRM='SUBSCRIPTION_POLICY_RELEASE_REQUIRES_REVIEW'; END;
  -- Ordinary application toggle, collaborator, and paid entitlement work as before.
  UPDATE public.parari_books SET application_enabled=true WHERE id=u;
  ASSERT (SELECT application_enabled FROM public.parari_books WHERE id=u);
  UPDATE public.parari_books SET application_enabled=false WHERE id=u;
  INSERT INTO public.parari_work_collaborators(work_id,user_id,role,invited_by) VALUES(u,r,'editor',b);
  INSERT INTO public.commerce_products(id,owner_user_id,product_type,work_id,name,amount,active,listing_visibility)
    VALUES(sale,b,'work',paid,'STEP 2 ordinary synthetic listing',100,false,'unlisted');
  INSERT INTO public.commerce_entitlements(user_id,product_id,work_id,status,starts_at) VALUES(r,sale,paid,'active',now()-interval '1 minute');
  PERFORM set_config('request.jwt.claim.sub',r::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',r::text,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,c)), 'active subscribers cannot directly read raw SSOT';
  ASSERT (SELECT count(*)=1 FROM public.parari_books WHERE id=u), 'ordinary collaborator sees source';
  ASSERT (SELECT count(*)=1 FROM public.parari_books WHERE id=paid), 'ordinary entitlement sees source';
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  UPDATE public.parari_work_subscription_policies SET enabled=false WHERE work_id=w;
  SET LOCAL ROLE service_role;
  ASSERT NOT public.parari_work_subscription_reader_grant(w,r,a,dg), 'disabled policy locked';
  ASSERT NOT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false), 'disabled registration denied';
  ASSERT public.parari_work_subscription_reader_grant(c,r,b,bg), 'unrelated BOOK remains available';
  RESET ROLE;
  ASSERT (SELECT count(*)=0 FROM public.parari_newsletter_subscriptions WHERE book_id IN(w,c,p,u,paid) OR user_id IN(a,b,r,x)), 'newsletter separate';
  ASSERT (SELECT count(*)=0 FROM public.application_entries WHERE user_id IN(a,b,r,x)), 'application separate';
  ASSERT (SELECT count(*)=0 FROM public.commerce_entitlements WHERE work_id IN(w,c,p)), 'no purchases granted by subscription';
  RAISE SQLSTATE 'P7777' USING MESSAGE='STEP2_EXPECTED_TEST_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'P7777' THEN
  IF SQLERRM <> 'STEP2_EXPECTED_TEST_ROLLBACK' THEN RAISE; END IF;
 END;
 ASSERT (SELECT count(*)=0 FROM auth.users WHERE id IN(a,b,r,x)), 'auth rolled back';
 ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,c,p,u,paid)), 'works rolled back';
 ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_policies WHERE work_id IN(w,c,p,u,paid)), 'policies rolled back';
 ASSERT (SELECT count(*)=0 FROM public.parari_work_free_subscriptions WHERE reader_id IN(r,x)), 'subscriptions rolled back';
 ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id IN(r,x)), 'marketing rolled back';
 ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_events WHERE reader_id IN(r,x)), 'events rolled back';
 ASSERT (SELECT count(*)=0 FROM public.commerce_products WHERE id=sale), 'sales rolled back';
 ASSERT (SELECT count(*)=0 FROM public.commerce_entitlements WHERE product_id=sale), 'entitlements rolled back';
 ASSERT (SELECT count(*)=0 FROM public.parari_work_collaborators WHERE work_id IN(w,c,p,u,paid)), 'collaborations rolled back';
END $test$;
SELECT 'STEP2_DEV_ROLLBACK_TEST_PASSED' AS result;
