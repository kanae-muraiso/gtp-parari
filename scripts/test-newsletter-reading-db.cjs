// Isolated operational state test without production users or works.
const {PGlite}=require("@electric-sql/pglite"),assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const db=new PGlite();
 const owner="00000000-0000-4000-8000-000000000001",late="00000000-0000-4000-8000-000000000002",outsider="00000000-0000-4000-8000-000000000003",book="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",issue="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",next="cccccccc-cccc-4ccc-cccc-cccccccccccc";
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE TABLE public.parari_books(id uuid PRIMARY KEY,owner uuid,content text,visibility text,is_deleted bool DEFAULT false,expires_at timestamptz);
 CREATE TABLE public.commerce_products(work_id uuid,product_type text,active bool,listing_visibility text);
 CREATE TABLE public.parari_newsletter_subscriptions(book_id uuid,user_id uuid,created_at timestamptz DEFAULT now(),PRIMARY KEY(book_id,user_id));
 GRANT SELECT,UPDATE ON public.parari_books TO service_role; GRANT SELECT ON commerce_products,parari_newsletter_subscriptions TO service_role;
 INSERT INTO auth.users VALUES('${owner}'),('${late}'),('${outsider}');
 INSERT INTO parari_books VALUES('${book}','${owner}','[BOOK] News\nauthoringSet: newsletter\n\n','public',false,null),
 ('${issue}','${owner}','[PAGE] 1\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private',false,null),
 ('${next}','${owner}','[PAGE] 2\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private',false,null);
 INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES('${book}','${owner}');`);
 const migration=fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_newsletter_issue_reading.sql"));
 await db.exec(fs.readFileSync("supabase/migrations/"+migration,"utf8"));
 await db.exec("SET ROLE authenticated");
 await assert.rejects(db.query("SELECT * FROM parari_newsletter_issue_receipts"),/permission denied/);
 await assert.rejects(db.query("SELECT parari_record_newsletter_read($1,$2,$3,'open')",[book,issue,owner]),/permission denied/);
 await db.exec("RESET ROLE; SET ROLE service_role");
 const record=async(who,action,id=issue)=>(await db.query("SELECT parari_record_newsletter_read($1,$2,$3,$4) ok",[book,id,who,action])).rows[0].ok;
 const cohort=async()=>(await db.query("SELECT * FROM parari_newsletter_issue_publications ORDER BY issue_id")).rows;
 const receipts=async()=>(await db.query("SELECT * FROM parari_newsletter_issue_receipts ORDER BY issue_id,user_id")).rows;
 assert.equal(await record(owner,"open"),false);
 assert.equal((await cohort()).length,0);
 await db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[`[BOOK] News\nauthoringSet: newsletter\n\n[PAGE_REF id=${issue}]`,book]);
 assert.equal((await cohort())[0]?.recipient_count,1);assert.equal((await receipts())[0]?.counted_at_publication,true);assert.equal((await receipts())[0]?.opened_at,null);
 assert.equal(await record(outsider,"open"),false);
 assert.equal(await record(owner,"open"),true);const first=(await receipts())[0].opened_at;assert(first);
 assert.equal(await record(owner,"confirm"),true);const confirmed=(await receipts())[0].confirmed_at;assert(confirmed);
 assert.equal(await record(owner,"open"),true);assert.deepEqual((await receipts())[0].opened_at,first);assert.deepEqual((await receipts())[0].confirmed_at,confirmed);
 await db.exec("RESET ROLE");
 await db.query("INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES($1,$2)",[book,late]);
 await db.exec("SET ROLE service_role");
 assert.equal(await record(late,"confirm"),true);assert.equal((await receipts())[1].counted_at_publication,false);assert.equal((await cohort())[0].recipient_count,1);
 await db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[`[BOOK] News\nauthoringSet: newsletter\n\n[PAGE_REF id=${next}]\n\n[PAGE_REF id=${issue}]`,book]);
 assert.deepEqual((await cohort()).map(r=>r.recipient_count),[1,2]);assert.equal((await receipts()).length,4);
 await db.query("UPDATE parari_books SET content=content||E'\n' WHERE id=$1",[book]);
 assert.equal((await receipts()).length,4);
 await db.exec("RESET ROLE");
 await db.query("DELETE FROM parari_newsletter_subscriptions WHERE user_id=$1",[late]);
 await db.query("INSERT INTO commerce_products VALUES($1,'work',true,null)",[next]);
 await db.exec("SET ROLE service_role");
 assert.equal(await record(late,"open"),false);assert.equal(await record(owner,"confirm",next),false);
 await db.close();console.log("PASS: cohort snapshot, private grants, opening and confirmation monotonicity, backnumber exclusion, subsequent issue, ordinary edit and protection checks.");
})().catch(e=>{console.error(e);process.exitCode=1;});
