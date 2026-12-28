// STEP 2 PostgreSQL integration with actual STEP 1 + proposed STEP 2 DDL,
// synthetic rows/roles. No live project connections.
const assert=require("node:assert/strict"), {readFileSync}=require("node:fs");
const {join}=require("node:path"), {createHash}=require("node:crypto");
const {PGlite}=require("@electric-sql/pglite");
const read=p=>readFileSync(join(__dirname,"..",p),"utf8");
const A="00000000-0000-4000-8000-000000000021",R="00000000-0000-4000-8000-000000000022",
 X="00000000-0000-4000-8000-000000000023", W="00000000-0000-4000-8000-000000000024",
 P="00000000-0000-4000-8000-000000000025", B="00000000-0000-4000-8000-000000000026";
const raw="[PAGE]\ntitle: Synthetic protected page\n\n[TEXT]\nsecret test string";
const sha=x=>createHash("sha256").update(x).digest("hex"),fp=sha("synthetic email state"),dg=sha(raw);
(async()=>{
 const db=await PGlite.create();
 const exec=q=>db.exec(q), query=(q,p=[])=>db.query(q,p),one=async(q,p=[])=>Object.values((await query(q,p)).rows[0])[0];
 const role=async(r,uid)=>{await exec("RESET ROLE; SET ROLE "+r);await query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uid||""])};
 const root=()=>exec("RESET ROLE");
 const reg=(work=W,reader=R,digest=dg,opt=false)=>one("SELECT public.parari_register_work_subscription($1,$2,$3,$4,$5,'work-subscription-v1',$6)",[work,reader,A,digest,fp,opt]);
 const grant=(work=W,reader=R,digest=dg)=>one("SELECT public.parari_work_subscription_reader_grant($1,$2,$3,$4)",[work,reader,A,digest]);
 const visible=id=>one("SELECT count(*)::int FROM public.parari_books WHERE id=$1",[id]);
 try{
 await exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE SCHEMA private;
 GRANT USAGE ON SCHEMA auth,private,public TO anon,authenticated; GRANT USAGE ON SCHEMA auth,public TO service_role;
 CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE public.parari_books(id uuid PRIMARY KEY,owner uuid REFERENCES auth.users(id),content text,
  visibility text,is_public boolean NOT NULL DEFAULT false,is_deleted boolean DEFAULT false,expires_at timestamptz,application_enabled boolean DEFAULT false,participant_book_id uuid);
 CREATE TABLE public.applications(id uuid primary key,definition jsonb);
 CREATE TABLE public.application_entries(id uuid primary key,application_snapshot jsonb);
 GRANT SELECT ON public.applications,public.application_entries TO service_role;
 CREATE TABLE public.commerce_products(work_id uuid,product_type text,active boolean,listing_visibility text);
 CREATE TABLE public.commerce_entitlements(work_id uuid);
 CREATE TABLE public.parari_work_collaborators(work_id uuid);
 CREATE TABLE public.membership_works(book_id uuid);
 CREATE FUNCTION public.parari_page_ref_ids(source text) RETURNS SETOF text LANGUAGE sql IMMUTABLE AS
 $fn$ SELECT m[1] FROM regexp_matches(coalesce(source,''),'^\\s*\\[PAGE_REF\\s+id=([^\\]\\s]+)\\]\\s*$','gim') m $fn$;
 ALTER TABLE public.parari_books ENABLE ROW LEVEL SECURITY;
 -- Deliberately permissive fixture proves restrictive policy still protects raw source.
 CREATE POLICY legacy_select ON public.parari_books FOR SELECT TO anon,authenticated USING(true);
 CREATE POLICY owner_update ON public.parari_books FOR UPDATE TO authenticated USING(auth.uid()=owner) WITH CHECK(auth.uid()=owner);
 GRANT SELECT ON public.parari_books TO anon,authenticated;
 GRANT UPDATE ON public.parari_books TO authenticated;
 GRANT SELECT,UPDATE ON public.parari_books TO service_role;
 GRANT SELECT ON public.commerce_products TO service_role;
 `);
 for(const id of [A,R,X])await query("INSERT INTO auth.users VALUES ($1)",[id]);
 await exec(read("database-migrations/supabase/migrations/20261225214238_parari_work_subscriptions_step1.sql"));
 await exec(read("database-migrations/supabase/migrations/20261225214935_parari_work_subscription_policies_author_index.sql"));
 await exec(read("database-migrations/supabase/migrations/20261225222940_parari_work_subscriptions_step2_reader_protection.sql"));
 await exec(read("database-migrations/supabase/migrations/20261225225511_parari_work_subscriptions_step3_author_policy.sql"));
 await exec(read("database-migrations/supabase/migrations/20261225230122_parari_work_subscriptions_step3_delivery_normalization.sql"));
 for(const [id,visibility] of [[W,"private"],[P,"public"],[B,"public"]])await query("INSERT INTO public.parari_books(id,owner,content,visibility,is_public) VALUES($1,$2,$3,$4,$4='public')",[id,A,raw,visibility]);
 await assert.rejects(query("INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode,enabled) VALUES($1,$2,'subscriber_only',true)",[P,A]),/SUBSCRIPTION_WORK_MUST_BE_PRIVATE/);
 await query("UPDATE public.parari_books SET content=$2 WHERE id=$1",[B,"[BOOK]\n[PAGE_REF id="+W+"]"]);
 await assert.rejects(query("INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode,enabled) VALUES($1,$2,'subscriber_only',true)",[W,A]),/SUBSCRIPTION_REFERENCE_NOT_SUPPORTED/);
 await query("UPDATE public.parari_books SET content=$2 WHERE id=$1",[B,raw]);
 const setting=(work,author,digest,mode,enabled,prior=null,priorEnabled=false)=>one("select public.parari_set_work_subscription_policy($1,$2,$3,$4,$5,$6,$7)",[work,author,digest,mode,enabled,prior,priorEnabled]);
 const delivery={blocks:[{type:"delivery",targetType:"work",workId:" "+W+"\t",workTitle:"synthetic"}]};
 const app="00000000-0000-4000-8000-000000000031";
 await query("INSERT INTO public.applications VALUES($1,$2)",[app,delivery]);
 await role("service_role");
 assert.equal(await setting(W,A,dg,"subscriber_only",true),false);
 await root();await query("DELETE FROM public.applications WHERE id=$1",[app]);
 await query("INSERT INTO public.application_entries VALUES($1,$2)",[app,{definition:delivery}]);
 await role("service_role");assert.equal(await setting(W,A,dg,"subscriber_only",true),false);
 await root();await query("DELETE FROM public.application_entries WHERE id=$1",[app]);
 await query("UPDATE public.parari_books SET participant_book_id=$1 WHERE id=$2",[W,B]);
 await role("service_role");assert.equal(await setting(W,A,dg,"subscriber_only",true),false);
 await root();await query("UPDATE public.parari_books SET participant_book_id=NULL WHERE id=$1",[B]);
 await role("service_role");
 assert.equal(await setting(W,R,dg,"subscriber_only",true),false);
 assert.equal(await setting(W,A,fp,"subscriber_only",true),false);
 assert.equal(await setting(P,A,dg,"subscriber_only",true),false);
 assert.equal(await setting(W,A,dg,"subscriber_only",true),true);
 assert.equal(await setting(W,A,dg,"subscriber_only",false),false,"stale expected state");
 assert.equal(await setting(P,A,dg,"public_opt_in",true),true);
 await root();
 await assert.rejects(query("INSERT INTO public.applications VALUES($1,$2)",[app,delivery]),/SUBSCRIPTION_WORK_APPLICATION_DELIVERY_CONFLICT/);
 await assert.rejects(query("INSERT INTO public.application_entries VALUES($1,$2)",[app,{definition:delivery}]),/SUBSCRIPTION_WORK_APPLICATION_DELIVERY_CONFLICT/);
 await assert.rejects(query("UPDATE public.parari_books SET participant_book_id=$1 WHERE id=$2",[W,B]),/SUBSCRIPTION_WORK_APPLICATION_DELIVERY_CONFLICT/);
 await query("INSERT INTO public.applications VALUES($1,$2)",[app,{blocks:[{type:"delivery",targetType:"work",workId:P}]}]);
 await role("authenticated",A);await assert.rejects(setting(W,A,dg,"subscriber_only",false,"subscriber_only",true),/permission denied/);await root();
 await role("anon");assert.equal(await visible(W),0);assert.equal(await visible(P),1);await assert.rejects(grant(),/permission denied/);
 await role("authenticated",R);assert.equal(await visible(W),0);assert.equal(await visible(P),1);await assert.rejects(grant(),/permission denied/);
 await role("authenticated",A);assert.equal(await visible(W),1);
 await assert.rejects(query("UPDATE public.parari_books SET visibility='public',is_public=true WHERE id=$1",[W]),/SUBSCRIPTION_WORK_PROTECTED/);
 await role("service_role");
 assert.equal(await grant(),false);assert.equal(await reg(W,R),true);assert.equal(await reg(W,R),true);assert.equal(await grant(),true);assert.equal(await grant(W,X),false);assert.equal(await grant(W,R,fp),false);
 assert.equal(await reg(P,R),true); // Existing public opt-in stays functional.
 await query("SELECT public.parari_revoke_work_marketing($1,$2)",[A,R]);assert.equal(await grant(),true);
 await query("SELECT public.parari_cancel_work_subscription($1,$2)",[W,R]);assert.equal(await grant(),false);
 assert.equal(await reg(W,R),true);assert.equal(await grant(),true);
 await role("authenticated",R);assert.equal(await visible(W),0); // subscribed reader never gets raw SSOT
 await root();
 await assert.rejects(query("UPDATE public.parari_books SET visibility='unlisted' WHERE id=$1",[W]),/SUBSCRIPTION_WORK_PROTECTED/);
 await assert.rejects(query("UPDATE public.parari_books SET owner=$2 WHERE id=$1",[W,X]),/SUBSCRIPTION_WORK_PROTECTED/);
 await assert.rejects(query("UPDATE public.parari_books SET application_enabled=true WHERE id=$1",[W]),/SUBSCRIPTION_WORK_PROTECTED/);
 await assert.rejects(query("UPDATE public.parari_books SET content=$2 WHERE id=$1",[B,"[BOOK]\n[PAGE_REF id="+W+"]"]),/SUBSCRIPTION_REFERENCE_NOT_SUPPORTED/);
 await assert.rejects(query("INSERT INTO public.parari_work_collaborators VALUES($1)",[W]),/SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS/);
 await assert.rejects(query("INSERT INTO public.commerce_products VALUES($1,'work',false,'unlisted')",[W]),/SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS/);
 await assert.rejects(query("UPDATE public.parari_work_subscription_policies SET mode='public_opt_in' WHERE work_id=$1",[W]),/SUBSCRIPTION_POLICY_RELEASE_REQUIRES_REVIEW/);
 await query("UPDATE public.parari_work_subscription_policies SET enabled=false WHERE work_id=$1",[W]);
 await role("service_role");assert.equal(await grant(),false);assert.equal(await reg(W,R),false);
 await role("authenticated",R);assert.equal(await visible(W),0);assert.equal(await visible(P),1);
 // Apply only after constructing pre-migration legacy policy/receipt fixtures.
 await root();
 await exec(read("database-migrations/supabase/migrations/20261228131703_parari_private_only_work_enrollment.sql"));
 const reconfirm=(work,reader,fingerprint=fp)=>one("SELECT public.parari_reconfirm_legacy_work_subscription($1,$2,$3,$4,$5,'work-subscription-v1',false)",[work,reader,A,dg,fingerprint]);
 const oldDate=await one("SELECT registered_at FROM public.parari_work_free_subscriptions WHERE work_id=$1 AND reader_id=$2",[P,R]);
 await role("service_role");
 assert.equal(await setting(B,A,dg,"public_opt_in",true),false,"new public policy");
 assert.equal(await setting(P,A,dg,"public_opt_in",true,"public_opt_in",true),false,"legacy enable");
 assert.equal(await reg(P,X),false,"new legacy registration");
 assert.equal(await reconfirm(P,X),false,"new legacy confirmation");
 assert.equal(await reconfirm(P,R,sha("updated email")),true,"legacy active reconfirmation");
 assert.deepEqual(await one("SELECT registered_at FROM public.parari_work_free_subscriptions WHERE work_id=$1 AND reader_id=$2",[P,R]),oldDate,"original registration time");
 assert.equal(await one("SELECT count(*)::int FROM public.parari_work_subscription_events WHERE work_id=$1 AND reader_id=$2 AND event='share_reconfirmed'",[P,R]),1);
 await query("SELECT public.parari_cancel_work_subscription($1,$2)",[P,R]);
 assert.equal(await reg(P,R),false,"cancelled legacy may not rejoin");
 assert.equal(await reconfirm(P,R),false,"cancelled legacy may not reconfirm");
 await root();await query("UPDATE public.parari_books SET visibility='unlisted',is_public=false WHERE id=$1",[P]);
 await role("service_role");assert.equal(await reg(P,X),false,"unlisted legacy new registration");
 assert.equal(await setting(P,A,dg,"public_opt_in",false,"public_opt_in",true),true);
 assert.equal(await setting(P,A,dg,"public_opt_in",true,"public_opt_in",false),false);
 assert.equal(await setting(W,A,dg,"subscriber_only",true,"subscriber_only",false),true);
 assert.equal(await reg(W,R),true);assert.equal(await grant(),true);
 await role("anon");assert.equal(await visible(P),1);assert.equal(await visible(W),0);
 await assert.rejects(reconfirm(P,R),/permission denied/);
 await role("authenticated",R);await assert.rejects(reconfirm(P,R),/permission denied/);assert.equal(await visible(W),0);
 console.log("Private-only enrollment migration passed: public/unlisted creation and reactivation denied, existing active consent refresh retains history, legacy cancel cannot rejoin, private registration and reader grant retained.");
 console.log("STEP 3 SQL passed: policy owner and expected-state RPC; APPLICATION existing delivery and future delivery conflict guards; restrictive source RLS, private-only enrollment/grant, cancellation, default public compatibility, policy disabled protection, reference/sale/publication guard.");
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
