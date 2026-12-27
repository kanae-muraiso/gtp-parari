-- Only parari-dev. Synthetic accounts/works/ledger records and messages.
-- No provider calls or external deliveries. Exception subtransaction rolls all rows back.
DO $test$
DECLARE a uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); x uuid:=gen_random_uuid();
 w uuid:=gen_random_uuid(); n uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); paidbook uuid:=gen_random_uuid();
 prod uuid:=gen_random_uuid(); purchase uuid:=gen_random_uuid(); paidprod uuid:=gen_random_uuid(); contract uuid:=gen_random_uuid();
 req uuid:=gen_random_uuid(); th uuid; result jsonb;
 src text:='[PAGE]'||chr(10)||'title: Synthetic'||chr(10)||'[TEXT]'||chr(10)||'Test only';
 news text:='[BOOK]'||chr(10)||'title: Synthetic newsletter'||chr(10)||'mode: newsletter'||chr(10)||'subscription: free';
 paidnews text:='[BOOK]'||chr(10)||'title: Synthetic paid newsletter'||chr(10)||'mode: newsletter'||chr(10)||'subscription: paid';
 dg text:=encode(sha256(convert_to(src,'UTF8')),'hex'); ndg text:=encode(sha256(convert_to(news,'UTF8')),'hex');
 pdg text:=encode(sha256(convert_to(paidnews,'UTF8')),'hex'); fp text:=repeat('a',64);
 before_row jsonb; purchase_row jsonb;
BEGIN
 PERFORM set_config('plpgsql.check_asserts','on',true);
 BEGIN
   INSERT INTO auth.users(id,email,email_confirmed_at)
    SELECT id,'customer-message-'||id::text||'@example.invalid',now() FROM unnest(ARRAY[a,r,x]) id;
   INSERT INTO public.parari_books(id,owner,title,stable_slug,content,visibility,is_public,show_in_profile_works)
    VALUES(w,a,'Synthetic PAGE','customer-message-'||w::text,src,'public',true,false),
          (n,a,'Synthetic newsletter','customer-message-'||n::text,news,'public',true,false),
          (paidbook,a,'Synthetic paid newsletter','customer-message-'||paidbook::text,paidnews,'unlisted',false,false),
          (p,a,'Synthetic sale','customer-message-'||p::text,src,'private',false,false);
   INSERT INTO public.commerce_products(id,owner_user_id,product_type,work_id,name,amount,currency,billing_interval,listing_visibility)
    VALUES(prod,a,'work',p,'Synthetic product',100,'JPY','one_time','unlisted'),
          (paidprod,a,'recurring',paidbook,'Synthetic contract',100,'JPY','monthly',NULL);
   INSERT INTO public.commerce_purchases(id,product_id,owner_user_id,buyer_user_id,status,amount,currency,merchant_id,location_id,idempotency_key,completed_at)
    VALUES(purchase,prod,a,r,'paid',100,'JPY','synthetic','synthetic',purchase::text,now());
   INSERT INTO public.commerce_subscriptions(id,product_id,owner_user_id,buyer_user_id,provider_subscription_id,billing_amount,billing_currency,status,last_payment_at)
    VALUES(contract,paidprod,a,r,'synthetic-'||contract::text,100,'JPY','ACTIVE',now());
   INSERT INTO public.commerce_entitlements(user_id,product_id,work_id,source_purchase_id,source_subscription_id,status,starts_at,expires_at)
    VALUES(r,prod,p,purchase,NULL,'active',now(),NULL),
          (r,paidprod,NULL,NULL,'synthetic-'||contract::text,'active',now(),now()+interval '1 day');
   SET LOCAL ROLE service_role;
   ASSERT public.parari_set_work_subscription_policy(w,a,dg,'public_opt_in',true,null,false);
   ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,'work-subscription-v1',false);
   ASSERT public.parari_newsletter_contact_consent('join',n,r,a,ndg,fp,'newsletter-email-share-v1',false,null)='saved';
   SELECT to_jsonb(z) INTO before_row FROM public.parari_work_free_subscriptions z WHERE work_id=w AND reader_id=r;
   SELECT to_jsonb(z) INTO purchase_row FROM public.commerce_purchases z WHERE id=purchase;
   ASSERT public.parari_customer_message_settings(a,NULL,NULL,NULL)->>'accepting'='false';
   ASSERT public.parari_customer_message(r,'work_subscription',w,NULL,NULL,NULL,dg,NULL,NULL)->>'canSend'='false';
   ASSERT public.parari_customer_message(x,'work_subscription',w,r,NULL,NULL,dg,NULL,NULL) IS NULL;
   ASSERT public.parari_customer_message(r,'work_subscription',w,NULL,a,NULL,dg,'not accepted',req) IS NULL;
   ASSERT (SELECT count(*)=0 FROM public.message_threads WHERE a IN(user_a_id,user_b_id));
   PERFORM public.parari_customer_message_settings(a,true,NULL,NULL);
   result:=public.parari_customer_message(r,'work_subscription',w,NULL,a,NULL,dg,'synthetic question',req);
   ASSERT result IS NOT NULL;
   th:=(result->>'threadId')::uuid;
   ASSERT public.parari_customer_message(r,'work_subscription',w,NULL,a,NULL,dg,'synthetic question',req)=result;
   ASSERT public.parari_customer_message(a,'work_subscription',w,r,r,th,dg,'synthetic answer',gen_random_uuid())->>'threadId'=th::text;
   PERFORM public.parari_customer_message_settings(r,NULL,th,true);
   ASSERT public.parari_customer_message(a,'work_subscription',w,r,r,th,dg,'blocked',gen_random_uuid()) IS NULL;
   PERFORM public.parari_customer_message_settings(r,NULL,th,false);
   ASSERT public.parari_customer_message(r,'newsletter_subscription',n,NULL,a,NULL,ndg,'newsletter',gen_random_uuid())->>'threadId'=th::text;
   ASSERT public.parari_newsletter_paid_grant(paidbook,r);
   ASSERT public.parari_customer_message(r,'newsletter_subscription',paidbook,NULL,a,NULL,pdg,'paid newsletter',gen_random_uuid())->>'threadId'=th::text;
   ASSERT public.parari_customer_message(r,'work_purchase',purchase,NULL,a,NULL,dg,'purchase',gen_random_uuid())->>'threadId'=th::text;
   ASSERT (SELECT count(*)=5 FROM public.messages WHERE thread_id=th);
   ASSERT (SELECT count(*)=1 FROM public.message_threads WHERE a IN(user_a_id,user_b_id));
   ASSERT (SELECT to_jsonb(z)=before_row FROM public.parari_work_free_subscriptions z WHERE work_id=w AND reader_id=r);
   ASSERT (SELECT to_jsonb(z)=purchase_row FROM public.commerce_purchases z WHERE id=purchase);
   ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id=r);
   ASSERT public.parari_cancel_work_subscription(w,r);
   ASSERT public.parari_customer_message(r,'work_subscription',w,r,a,th,dg,'cancelled',gen_random_uuid()) IS NULL;
   UPDATE public.commerce_purchases SET status='refunded' WHERE id=purchase;
   ASSERT public.parari_customer_message(r,'work_purchase',purchase,NULL,a,th,dg,'refunded',gen_random_uuid()) IS NULL;
   UPDATE public.commerce_entitlements SET status='revoked' WHERE product_id=paidprod AND user_id=r;
   ASSERT public.parari_customer_message(r,'newsletter_subscription',paidbook,r,a,th,pdg,'expired',gen_random_uuid()) IS NULL;
   ASSERT public.parari_customer_message(r,'newsletter_subscription',n,r,a,th,ndg,NULL,NULL)->>'canSend'='true';
   DELETE FROM public.parari_newsletter_subscriptions WHERE book_id=n AND user_id=r;
   ASSERT public.parari_customer_message(r,'newsletter_subscription',n,r,a,th,ndg,'ended',gen_random_uuid()) IS NULL;
   ASSERT (SELECT count(*)=5 FROM public.messages WHERE thread_id=th);
   RESET ROLE;
   RAISE SQLSTATE 'P7777' USING MESSAGE='CUSTOMER_MESSAGE_EXPECTED_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'P7777' THEN
   IF SQLERRM<>'CUSTOMER_MESSAGE_EXPECTED_ROLLBACK' THEN RAISE; END IF;
 END;
 ASSERT (SELECT count(*)=0 FROM auth.users WHERE id IN(a,r,x));
 ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,n,p,paidbook));
 ASSERT (SELECT count(*)=0 FROM public.message_threads WHERE a IN(user_a_id,user_b_id));
 ASSERT (SELECT count(*)=0 FROM public.commerce_purchases WHERE id=purchase);
 ASSERT (SELECT count(*)=0 FROM public.parari_customer_message_preferences WHERE user_id IN(a,r,x));
END $test$;
SELECT 'CUSTOMER_MESSAGE_DEV_ROLLBACK_TEST_PASSED' AS result;
