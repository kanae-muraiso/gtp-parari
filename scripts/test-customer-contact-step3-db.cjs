// Actual proposed DDL with existing subscription and work marketing migration
// in an isolated PostgreSQL (PGlite) fixture; no real customer records.
const {PGlite}=require("@electric-sql/pglite");const assert=require("node:assert/strict"),fs=require("node:fs"),crypto=require("node:crypto");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),A=id(1),B=id(2),R=id(3),N=id(4),W=id(5),V=id(6),O=id(7);
const fp="a".repeat(64),fp2="b".repeat(64),raw="newsletter",digest=crypto.createHash("sha256").update(raw).digest("hex");
(async()=>{
 const db=await PGlite.create();
 const sql=q=>db.exec(q),query=(q,p=[])=>db.query(q,p),one=async(q,p=[])=>Object.values((await query(q,p)).rows[0])[0];
 await sql(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE TABLE public.parari_books(id uuid PRIMARY KEY,owner uuid REFERENCES auth.users(id),content text,visibility text,
 is_public boolean DEFAULT false,is_deleted boolean DEFAULT false,expires_at timestamptz,application_enabled boolean DEFAULT false);
 CREATE TABLE public.commerce_products(work_id uuid,product_type text,active boolean,listing_visibility text);
 GRANT SELECT,UPDATE ON public.parari_books TO service_role;GRANT SELECT ON public.commerce_products TO service_role;
 -- Fixtures for the existing newsletter classifiers and paid grant (actual
 -- database RPCs remain untouched, independently checked in dev).
 CREATE FUNCTION public.parari_is_newsletter_book(text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$SELECT $1 IN ('newsletter','paid')$$;
 CREATE FUNCTION public.parari_newsletter_free_policy(text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$SELECT $1='newsletter'$$;
 CREATE FUNCTION public.parari_newsletter_paid_grant(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;`);
 for(const u of [A,B,R,N])await query("INSERT INTO auth.users VALUES($1)",[u]);
 for(const [w,o,c] of [[W,A,raw],[V,B,raw],[O,A,"ordinary"]])await query("INSERT INTO parari_books(id,owner,content,visibility,is_public) VALUES($1,$2,$3,'public',true)",[w,o,c]);
 const old=fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_newsletter_free_subscriptions.sql"));
 await sql(fs.readFileSync("supabase/migrations/"+old,"utf8"));
 await sql(fs.readFileSync("database-migrations/supabase/migrations/20261225214238_parari_work_subscriptions_step1.sql","utf8"));
 // Legacy subscriber before additive migration: no inferred consent.
 await query("INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES($1,$2)",[W,R]);
 await sql(fs.readFileSync("database-migrations/supabase/migrations/20261226221000_parari_customer_contact_consent_step3.sql","utf8"));
 const call=(action="grant",book=W,reader=R,author=A,dg=digest,f=fp,opt=false,version="newsletter-email-share-v1",mv=opt?"work-subscription-v1":null)=>
  one("SELECT public.parari_newsletter_contact_consent($1,$2,$3,$4,$5,$6,$7,$8,$9)",[action,book,reader,author,dg,f,version,opt,mv]);
 const count=table=>one("SELECT count(*)::int FROM "+table);
 const grants=()=>count("parari_author_contact_permissions");
 const events=()=>count("parari_work_subscription_events");
 const receipt=(w=W,u=R)=>query("SELECT * FROM parari_newsletter_subscriptions WHERE book_id=$1 AND user_id=$2",[w,u]).then(x=>x.rows[0]);
 assert.equal((await receipt()).share_author_id,null);
 assert.equal(await grants(),0);assert.equal(await events(),0);
 for(const role of ["anon","authenticated"]){
  await sql("SET ROLE "+role);await assert.rejects(call(),/permission denied/);await assert.rejects(query("SELECT * FROM parari_newsletter_subscriptions"),/permission denied/);await sql("RESET ROLE");
 }
 await sql("SET ROLE service_role");
 await assert.rejects(query("UPDATE parari_newsletter_subscriptions SET book_id=book_id WHERE book_id=$1",[W]),/permission denied/);
 assert.equal(await call("grant",W,R,B),"unavailable");assert.equal(await call("grant",W,R,A,"wrong"),"unavailable");
 assert.equal(await call("grant",W,R,A,digest,fp,false,"old"),"invalid");
 assert.equal(await call("grant",W,N),"unavailable");
 assert.equal(await grants(),0);assert.equal(await events(),0);
 assert.equal(await call(),"saved");assert.equal((await receipt()).share_author_id,A);assert.equal(await grants(),0);
 const created=(await receipt()).created_at;assert.equal(await call(),"saved");assert.equal(await events(),1);
 assert.equal(await call("grant",W,R,A,digest,fp,true),"saved");assert.equal(await grants(),1);assert.equal(await events(),2);
 assert.equal(await call("grant",W,R,A,digest,fp,false),"saved");assert.equal(await grants(),1);
 assert.equal(await call("revoke",W,R,null,null,null),"revoked");assert.ok((await receipt()).share_revoked_at);
 assert.equal((await receipt()).created_at.toString(),created.toString());assert.equal(await grants(),1);
 assert.equal(await call("revoke",W,R,null,null,null),"revoked");assert.equal(await events(),3);
 assert.equal(await call("grant",W,R,A,digest,fp2,false),"saved");assert.equal((await receipt()).share_email_fingerprint,fp2);
 assert.equal(await one("SELECT email_fingerprint FROM parari_author_contact_permissions WHERE author_id=$1 AND reader_id=$2",[A,R]),fp);
 assert.equal(await one("SELECT public.parari_revoke_work_marketing($1,$2)",[A,R]),true);
 assert.equal(await call("grant",W,R,A,digest,fp2,false),"saved");
 assert.equal(await one("SELECT state FROM parari_author_contact_permissions WHERE author_id=$1 AND reader_id=$2",[A,R]),"revoked");
 assert.equal(await call("join",W,N),"saved");assert.equal((await receipt(W,N)).share_author_id,A);
 assert.equal(await call("join",O,N,A,crypto.createHash("sha256").update("ordinary").digest("hex")),"unavailable");
 assert.equal(await count("parari_newsletter_subscriptions"),2);
 await query("DELETE FROM parari_newsletter_subscriptions WHERE book_id=$1 AND user_id=$2",[W,N]);
 assert.equal(await one("SELECT parari_join_newsletter($1,$2)",[W,N]),true);
 assert.equal((await receipt(W,N)).share_author_id,null,"legacy rejoin never revives sharing");
 await sql("RESET ROLE");await query("UPDATE parari_books SET owner=$2 WHERE id=$1",[W,B]);
 await sql("SET ROLE service_role");assert.equal(await call("grant",W,R,A),"unavailable");
 assert.equal(await call("grant",W,R,B,digest,fp2,false),"saved");assert.equal((await receipt()).share_author_id,B);
 assert.equal(await grants(),1,"new owner does not inherit marketing grant");
 // Independent opt-in function uses existing rows only. Apply exact migration.
 await sql("RESET ROLE");
 const migration=fs.readdirSync("database-migrations/supabase/migrations").find(f=>f.endsWith("_parari_grant_subscription_marketing.sql"));
 await sql(fs.readFileSync("database-migrations/supabase/migrations/"+migration,"utf8"));
 await query("INSERT INTO parari_work_subscription_policies(work_id,author_id,mode,enabled) VALUES($1,$2,'public_opt_in',true)",[O,A]);
 const ordinaryDigest=crypto.createHash("sha256").update("ordinary").digest("hex");
 const allow=(kind,work,reader,author,dg,f=fp)=>one("SELECT public.parari_grant_subscription_marketing($1,$2,$3,$4,$5,$6,'work-subscription-v1')",[kind,work,reader,author,dg,f]);
 for(const role of ["anon","authenticated"]){await sql("SET ROLE "+role);await assert.rejects(allow("work",O,R,A,ordinaryDigest),/permission denied/);await sql("RESET ROLE");}
 await sql("SET ROLE service_role");
 assert.equal(await allow("work",O,R,A,ordinaryDigest),false,"no subscription cannot grant or enroll");
 assert.equal(await one("SELECT public.parari_register_work_subscription($1,$2,$3,$4,$5,$6,false)",[O,R,A,ordinaryDigest,fp,"work-subscription-v1"]),true);
 const workReceipt=()=>query("SELECT * FROM parari_work_free_subscriptions WHERE work_id=$1 AND reader_id=$2",[O,R]).then(r=>r.rows[0]);
 const originalWork=await workReceipt(),beforeEvents=await events();
 assert.equal(await allow("work",O,R,B,ordinaryDigest),false);assert.equal(await allow("work",O,R,A,ordinaryDigest,fp2),false);assert.equal(await allow("work",O,R,A,"wrong"),false);
 assert.equal(await allow("work",O,R,A,ordinaryDigest),true);assert.deepEqual(await workReceipt(),originalWork);assert.equal(await events(),beforeEvents+1);
 assert.equal(await allow("work",O,R,A,ordinaryDigest),true);assert.equal(await events(),beforeEvents+1,"idempotent grant");
 assert.equal(await one("SELECT public.parari_cancel_work_subscription($1,$2)",[O,R]),true);
 const cancelled=await workReceipt();assert.equal(cancelled.state,"cancelled");
 assert.equal(await one("SELECT public.parari_revoke_work_marketing($1,$2)",[A,R]),true);
 assert.equal(await allow("work",O,R,A,ordinaryDigest),false,"cancelled subscription never reactivates");
 assert.deepEqual(await workReceipt(),cancelled);
 const originalNewsletter=await receipt();
 assert.equal(await allow("newsletter",W,R,B,digest,fp2),true);assert.deepEqual(await receipt(),originalNewsletter);
 assert.equal(await call("revoke",W,R,null,null,null),"revoked");
 assert.equal(await one("SELECT public.parari_revoke_work_marketing($1,$2)",[B,R]),true);
 assert.equal(await allow("newsletter",W,R,B,digest,fp2),false,"revoked email sharing never restored");
 assert.ok((await receipt()).share_revoked_at);
 await db.close();console.log("PASS: additive newsletter receipt, legacy join/rejoin, scoped service-only RPC, separate withdrawal, changed fingerprint/owner, idempotent marketing, atomic opt-in join and audit events (isolated SQL).");
})().catch(e=>{console.error(e);process.exitCode=1});
