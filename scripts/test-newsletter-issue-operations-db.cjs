// Isolated migration test: no actual works or recipients.
const {PGlite}=require("@electric-sql/pglite"),assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const db=new PGlite();
 const owner="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",book="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",issue="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid PRIMARY KEY);
 CREATE TABLE public.parari_books(id uuid PRIMARY KEY,owner uuid,title text,content text,visibility text,revision integer DEFAULT 1,is_deleted bool DEFAULT false,expires_at timestamptz,updated_at timestamptz,updated_by uuid);
 CREATE TABLE public.commerce_products(work_id uuid,product_type text,active bool,listing_visibility text);
 CREATE FUNCTION bump() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.revision=OLD.revision+1; RETURN NEW; END $$;
 CREATE TRIGGER version BEFORE UPDATE ON parari_books FOR EACH ROW EXECUTE FUNCTION bump();
 GRANT SELECT,UPDATE ON public.parari_books TO service_role; GRANT SELECT ON commerce_products TO service_role;
 INSERT INTO auth.users VALUES('${owner}'),('${other}');
 INSERT INTO parari_books(id,owner,content,visibility) VALUES('${book}','${owner}','[BOOK]','unlisted'),('${issue}','${owner}','[PAGE]','private');`);
 const migration=fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_newsletter_issue_operations.sql"));
 await db.exec(fs.readFileSync("supabase/migrations/"+migration,"utf8"));
 await db.exec("SET ROLE authenticated");
 await assert.rejects(db.query("SELECT * FROM parari_newsletter_issue_operations"),/permission denied/);
 await assert.rejects(db.query("SELECT parari_set_newsletter_operation($1,$2,$3,1,1,'test',$4,null)",[book,issue,owner,[owner]]),/permission denied/);
 await assert.rejects(db.query("SELECT parari_publish_scheduled_newsletter($1,$2,$3,$4,1,1,'a','b','c')",[book,issue,owner,issue]),/permission denied/);
 await db.exec("RESET ROLE; SET ROLE anon");
 await assert.rejects(db.query("SELECT * FROM parari_newsletter_issue_operations"),/permission denied/);
 await db.exec("RESET ROLE; SET ROLE service_role");
 const set=async(action,rev=1,recipients=[owner,other],who=owner)=>(await db.query("SELECT parari_set_newsletter_operation($1,$2,$3,1,$4,$5,$6,now()+interval '1 hour') AS ok",[book,issue,who,rev,action,recipients])).rows[0].ok;
 const op=async()=>(await db.query("SELECT * FROM parari_newsletter_issue_operations")).rows[0];
 assert.equal(await set("test",1,[other],other),false);
 assert.equal(await set("test",1,[other]),false);
 assert.equal(await set("test",1,Array(12).fill(owner)),false);
 assert.equal(await set("test"),true);
 assert.deepEqual((await op()).test_recipients,[owner,other]);
 assert.equal((await op()).test_revision,1);
 assert.equal(await set("schedule"),true);const first=(await op()).schedule_token;
 assert.equal(await set("schedule"),true);assert.notEqual((await op()).schedule_token,first);
 assert.equal(await set("cancel"),true);assert.equal((await op()).scheduled_at,null);assert.equal((await op()).test_revision,1);
 assert.equal(await set("schedule"),true);
 await db.query("UPDATE parari_books SET content='[PAGE] revised' WHERE id=$1",[issue]);
 assert.equal((await op()).scheduled_at,null);assert.equal((await op()).test_revision,null);
 assert.match((await op()).schedule_error,/予約を解除/);assert.deepEqual((await op()).test_recipients,[owner,other]);
 assert.equal(await set("schedule"),false);assert.equal(await set("test",2),true);
 assert.equal(await set("stop-test",2),true);assert.equal((await op()).test_revision,null);
 assert.equal(await set("test",2),true);assert.equal(await set("schedule",2),true);
 const token=(await op()).schedule_token;
 const publish=async(t)=>(await db.query("SELECT parari_publish_scheduled_newsletter($1,$2,$3,$4,1,2,$5,$6,$7) AS ok",[book,t,owner,issue,`[BOOK]\n[PAGE_REF id=${issue}]`,"[PAGE] published","第1号"])).rows[0].ok;
 assert.equal(await publish(token),false); // cannot run early
 await db.query("UPDATE parari_newsletter_issue_operations SET scheduled_at=now()-interval '1 minute'");
 assert.equal(await publish(first),false); // obsolete token
 assert.equal(await publish(token),true);
 assert.equal(await publish(token),false); // replay
 assert.equal((await op()).test_revision,null);assert.equal((await op()).scheduled_at,null);assert.equal((await op()).schedule_error,null);
 const rows=(await db.query("SELECT id,content,revision,visibility FROM parari_books ORDER BY id")).rows;
 assert.equal(rows[0].content,`[BOOK]\n[PAGE_REF id=${issue}]`);assert.equal(rows[0].revision,2);
 assert.equal(rows[1].content,"[PAGE] published");assert.equal(rows[1].visibility,"private");assert.equal(rows[1].revision,3);
 await db.close();console.log("PASS: private grants, retained recipients, schedule revision/changes/cancel, ordinary save invalidation, atomic publication and no duplicate.");
})().catch(e=>{console.error(e);process.exitCode=1;});
