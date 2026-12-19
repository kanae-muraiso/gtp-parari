const {PGlite}=require("@electric-sql/pglite"),assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const db=new PGlite(),work="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",test="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",user="cccccccc-cccc-4ccc-8ccc-cccccccccccc",other="dddddddd-dddd-4ddd-8ddd-dddddddddddd",hash="a".repeat(64);
 await db.exec("CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;CREATE TABLE parari_books(id uuid PRIMARY KEY,revision integer,is_deleted bool,expires_at timestamptz,content text,owner uuid);CREATE TABLE parari_work_collaborators(work_id uuid,user_id uuid,role text);ALTER TABLE parari_books ENABLE ROW LEVEL SECURITY;CREATE POLICY fixture_read ON parari_books FOR SELECT USING(true);GRANT SELECT ON parari_books,parari_work_collaborators TO anon,authenticated;GRANT USAGE ON SCHEMA auth TO anon,authenticated;GRANT SELECT,UPDATE ON parari_books TO service_role;CREATE FUNCTION parari_stepbook_record(uuid,uuid,uuid,integer,integer,boolean,integer,boolean) RETURNS boolean LANGUAGE sql AS 'SELECT $5=1';");
 await db.query("INSERT INTO parari_books VALUES($1,1,false,null,$2,$3)",[work,"[PAGE]\n[TEST]\nSECRET\n[/TEST]",user]);for(const id of [user,other])await db.query("INSERT INTO auth.users VALUES($1)",[id]);
 const migration=fs.readdirSync("database-migrations/supabase/migrations").find(f=>f.endsWith("_parari_test_panel.sql"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/"+migration,"utf8"));
 for(const role of ["anon","authenticated"]){await db.exec("SET ROLE "+role);assert.equal((await db.query("SELECT * FROM parari_books")).rows.length,0);await assert.rejects(db.query("SELECT * FROM parari_test_attempts"),/permission denied/);await assert.rejects(db.query("SELECT parari_test_start($1,$2,$3,$4,'[{}]',1,1)",[work,test,user,hash]),/permission denied/);await db.exec("RESET ROLE");}
 await db.exec("SET ROLE service_role");
 const start=async(u=user,rev=1)=>(await db.query("SELECT parari_test_start($1,$2,$3,$4,'[{\"index\":0,\"order\":[]} ]',1,$5) AS v",[work,test,u,hash,rev])).rows[0].v;
 const submit=async(id,u=user,step=null,rev=null)=>(await db.query("SELECT parari_test_submit($1,$2,$3,$4,$5,100,true,'[true]',1,1,$6,$7) AS v",[work,test,u,id,hash,step,rev])).rows[0].v;
 const a=await start();assert.ok(a.id);assert.deepEqual(await start(),a);assert.equal(await start(user,2),null);
 assert.equal(await submit(a.id,other),null);
 assert.equal(await submit(a.id,user,test,2),null);
 assert.equal((await submit(a.id,user,test,1)).passed,true);assert.deepEqual(await submit(a.id),{score:100,passed:true,correct:[true]});
 assert.deepEqual(await start(),{limited:true});assert.ok((await start(other)).id);
 await db.close();console.log("PASS: TEST DB RLS, owner scope, idempotency, retry limit, revision/progress transaction.");
})().catch(e=>{console.error(e);process.exitCode=1});
