// 2026-12-26 JST | STEP 1: real PostgreSQL behavior in isolated PGlite.
// No project credentials, external DB, or existing user data.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {createHash}=require("node:crypto");
const {PGlite}=require("@electric-sql/pglite");
const sql=readFileSync(join(__dirname,"../database-migrations/supabase/migrations/20261225214238_parari_work_subscriptions_step1.sql"),"utf8");
const indexSql=readFileSync(join(__dirname,"../database-migrations/supabase/migrations/20261225214935_parari_work_subscription_policies_author_index.sql"),"utf8");
const A="00000000-0000-4000-8000-000000000001", B="00000000-0000-4000-8000-000000000002",
 R="00000000-0000-4000-8000-000000000003", W="00000000-0000-4000-8000-000000000004",
 W2="00000000-0000-4000-8000-000000000005", X="00000000-0000-4000-8000-000000000006";
const raw="[PAGE]\ntitle: Test", sha=s=>createHash("sha256").update(s).digest("hex");
const fingerprint=sha("synthetic verified email state"), changed=sha("new verified email state");
(async()=>{
 const db=await PGlite.create();
 const exec=sql=>db.exec(sql);
 const query=(sql,params=[])=>db.query(sql,params);
 const one=async(sql,params=[])=>Object.values((await query(sql,params)).rows[0])[0];
 const count=async(table)=>Number(await one("SELECT count(*) FROM public."+table));
 const events=type=>one("SELECT count(*) FROM public.parari_work_subscription_events WHERE event=$1",[type]).then(Number);
 const reg=async({work=W,reader=R,author=A,digest=sha(raw),fp=fingerprint,notice="work-subscription-v1",opt=false}={})=>
   one("SELECT public.parari_register_work_subscription($1,$2,$3,$4,$5,$6,$7)",[work,reader,author,digest,fp,notice,opt]);
 const policy="parari_work_subscription_policies",subs="parari_work_free_subscriptions",consent="parari_author_contact_permissions",audit="parari_work_subscription_events";
 const role=async(name)=>exec("RESET ROLE; SET ROLE "+name);
 try {
  await exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE TABLE public.parari_books(id uuid PRIMARY KEY,owner uuid REFERENCES auth.users(id),content text,visibility text,
      is_deleted boolean DEFAULT false,expires_at timestamptz,application_enabled boolean DEFAULT false);
    CREATE TABLE public.commerce_products(work_id uuid,product_type text,active boolean,listing_visibility text);
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    GRANT SELECT,UPDATE ON public.parari_books TO service_role;
    GRANT SELECT ON public.commerce_products TO service_role;
    -- Simulate permissive preexisting default privileges and ensure migration removes them.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
  `);
  for(const id of [A,B,R,X]) await query("INSERT INTO auth.users VALUES ($1)",[id]);
  for(const id of [W,W2]) await query("INSERT INTO public.parari_books(id,owner,content,visibility) VALUES($1,$2,$3,'public')",[id,A,raw]);
  await exec(sql);
  await exec(indexSql);
  assert.equal(await one("SELECT to_regclass('public.parari_work_subscription_policies_author_idx') IS NOT NULL"),true);
  assert.equal(await count(subs),0); assert.equal(await count(policy),0);
  for(const r of ["anon","authenticated"]){
    await role(r);
    for(const t of [subs,policy,consent,audit]) {
      await assert.rejects(query("SELECT * FROM public."+t),/permission denied/);
      await assert.rejects(query("DELETE FROM public."+t),/permission denied/);
    }
    await assert.rejects(reg(),/permission denied/);
    await assert.rejects(query("SELECT public.parari_cancel_work_subscription($1,$2)",[W,R]),/permission denied/);
    await assert.rejects(query("SELECT public.parari_revoke_work_marketing($1,$2)",[A,R]),/permission denied/);
  }
  await role("service_role");
  assert.equal(await reg(),false); // default off
  await exec("RESET ROLE");
  await query("INSERT INTO public."+policy+"(work_id,author_id,mode) VALUES($1,$2,'public_opt_in'),($3,$2,'public_opt_in')",[W,A,W2]);
  await role("service_role"); assert.equal(await reg(),false);
  await exec("RESET ROLE; UPDATE public."+policy+" SET enabled=true");
  await role("service_role");
  assert.equal(await reg({reader:A}),false);
  assert.equal(await reg({author:B}),false);
  assert.equal(await reg({digest:sha("changed work")}),false);
  assert.equal(await reg({notice:"old"}),false);
  assert.equal(await reg({fp:"invalid"}),false);
  assert.equal(await reg({opt:null}),false);
  assert.equal(await reg(),true);
  assert.equal(await reg(),true);
  assert.equal(await count(subs),1); assert.equal(await count(consent),0); assert.equal(await events("registered"),1);
  assert.equal(await reg({opt:true}),true); assert.equal(await reg({opt:true}),true);
  assert.equal(await count(consent),1); assert.equal(await events("marketing_granted"),1);
  assert.equal(await reg({work:W2}),true);
  assert.equal(await one("SELECT state FROM public."+consent),"granted"); // unchecked new work is not withdrawal
  assert.equal(await reg({fp:changed}),true);
  assert.equal(await one("SELECT email_fingerprint FROM public."+subs+" WHERE work_id=$1",[W]),changed);
  assert.equal(await one("SELECT email_fingerprint FROM public."+consent),fingerprint); // stale permission, must not export
  assert.equal(await events("share_reconfirmed"),1);
  await query("SELECT public.parari_revoke_work_marketing($1,$2)",[A,R]);
  await query("SELECT public.parari_revoke_work_marketing($1,$2)",[A,R]);
  assert.equal(await events("marketing_revoked"),1);
  assert.equal(await one("SELECT state FROM public."+consent),"revoked");
  assert.equal(Number(await one("SELECT count(*) FROM public."+subs+" WHERE state='active'")),2);
  assert.equal(await reg({fp:changed,opt:true}),true);
  assert.equal(await one("SELECT email_fingerprint FROM public."+consent),changed);
  assert.equal(await events("marketing_granted"),2);
  await query("SELECT public.parari_cancel_work_subscription($1,$2)",[W,R]);
  await query("SELECT public.parari_cancel_work_subscription($1,$2)",[W,R]);
  assert.equal(await events("cancelled"),1);
  assert.equal(await one("SELECT state FROM public."+subs+" WHERE work_id=$1",[W]),"cancelled");
  assert.equal(await one("SELECT state FROM public."+consent),"granted"); // separate operations
  assert.equal(await reg({fp:changed}),true);
  assert.equal(await one("SELECT state FROM public."+subs+" WHERE work_id=$1",[W]),"active");
  await assert.rejects(query("UPDATE public."+audit+" SET event='cancelled'"),/permission denied/);
  await assert.rejects(query("DELETE FROM public."+audit),/permission denied/);
  await assert.rejects(query("UPDATE public."+policy+" SET enabled=false"),/permission denied/);
  await exec("RESET ROLE");
  // Every special or unsafe state fails before any registration or consent.
  for(const update of [
    "visibility='private'", "visibility='membership'", "is_deleted=true",
    "application_enabled=true", "expires_at=now()-interval '1 day'", "owner='"+B+"'"
  ]){
    await query("UPDATE public.parari_books SET "+update+" WHERE id=$1",[W]);
    await role("service_role"); assert.equal(await reg({reader:X,opt:true}),false);
    await exec("RESET ROLE");
    await query("UPDATE public.parari_books SET visibility='public',is_deleted=false,application_enabled=false,expires_at=NULL,owner=$2 WHERE id=$1",[W,A]);
  }
  await query("INSERT INTO public.commerce_products VALUES($1,'work',false,'unlisted')",[W]);
  await role("service_role"); assert.equal(await reg({reader:X,opt:true}),false);
  await exec("RESET ROLE; DELETE FROM public.commerce_products");
  await query("UPDATE public."+policy+" SET mode='subscriber_only' WHERE work_id=$1",[W]);
  await role("service_role"); assert.equal(await reg({reader:X,opt:true}),false);
  await exec("RESET ROLE");
  await query("UPDATE public."+policy+" SET mode='public_opt_in',author_id=$2 WHERE work_id=$1",[W,B]);
  await role("service_role"); assert.equal(await reg({reader:X,opt:true}),false);
  assert.equal(Number(await one("SELECT count(*) FROM public."+subs+" WHERE reader_id=$1",[X])),0);
  assert.equal(Number(await one("SELECT count(*) FROM public."+consent+" WHERE reader_id=$1",[X])),0);
  console.log("STEP 1 PostgreSQL tests passed: RLS/grants, default off, explicit consent, deduplication, email changes, revoke/cancel isolation, protected works, ownership, audit.");
 } finally { await db.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
