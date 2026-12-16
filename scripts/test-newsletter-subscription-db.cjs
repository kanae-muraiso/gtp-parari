// Real migration in isolated PGlite; no production or development rows.
const {PGlite}=require("@electric-sql/pglite");const assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const db=new PGlite();
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE TABLE public.parari_books(id uuid PRIMARY KEY,visibility text,is_deleted bool,expires_at timestamptz);
 GRANT SELECT,UPDATE ON public.parari_books TO service_role;
 INSERT INTO parari_books(id,visibility) VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','public'),('bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','private');
 INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid FROM generate_series(1,101)i;`);
 const migration=fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_newsletter_free_subscriptions.sql"));
 await db.exec(fs.readFileSync("supabase/migrations/"+migration,"utf8"));
 const book="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",user=i=>"00000000-0000-4000-8000-"+String(i).padStart(12,"0");
 await db.exec("SET ROLE authenticated");
 await assert.rejects(db.query("SELECT * FROM parari_newsletter_subscriptions"),/permission denied/);
 await assert.rejects(db.query("SELECT parari_join_newsletter($1,$2)",[book,user(1)]),/permission denied/);
 await db.exec("RESET ROLE; SET ROLE anon");
 await assert.rejects(db.query("SELECT * FROM parari_newsletter_subscriptions"),/permission denied/);
 await db.exec("RESET ROLE; SET ROLE service_role");
 const join=async(i,id=book)=>(await db.query("SELECT parari_join_newsletter($1,$2) AS result",[id,user(i)])).rows[0].result;
 assert.equal(await join(1),true);assert.equal(await join(1),true);
 for(let i=2;i<=100;i++)assert.equal(await join(i),true);
 assert.equal(await join(101),false);assert.equal(await join(1),true);
 await db.query("DELETE FROM parari_newsletter_subscriptions WHERE book_id=$1 AND user_id=$2",[book,user(1)]);
 assert.equal(await join(101),true);assert.equal(await join(1),false);
 await assert.rejects(join(1,"bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb"),/Newsletter unavailable/);
 assert.equal(Number((await db.query("SELECT count(*) AS n FROM parari_newsletter_subscriptions")).rows[0].n),100);
 await db.close();console.log("PASS: idempotent newsletter registration, 100 capacity, cancellation and refill; anonymous/authenticated table and RPC denied.");
})().catch(e=>{console.error(e);process.exitCode=1;});
