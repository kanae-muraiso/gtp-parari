const {PGlite}=require("@electric-sql/pglite"),assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 const db=new PGlite();
 const book="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",p1="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",p2="cccccccc-cccc-4ccc-8ccc-cccccccccccc",owner="dddddddd-dddd-4ddd-8ddd-dddddddddddd",reader="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",other="ffffffff-ffff-4fff-8fff-ffffffffffff";
 const src="[BOOK]\ntitle: Course\nmode: stepbook\nstepRule: time\nstepHours: 24\n\n[PAGE_REF id="+p1+"]\n[PAGE_REF id="+p2+"]";
 const page="[PAGE]\ntitle: Step\noriginBookId: "+book+"\nstepbookStep: true\nvisibility: private\n\n[T]\nSECRET";
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE TABLE parari_books(id uuid PRIMARY KEY,owner uuid,content text,visibility text,is_public bool,is_deleted bool,expires_at timestamptz,revision integer);CREATE TABLE commerce_products(work_id uuid,active bool);CREATE TABLE parari_newsletter_push_devices(id uuid PRIMARY KEY);GRANT SELECT,UPDATE ON parari_books TO service_role;GRANT SELECT ON commerce_products TO service_role;`);
 const file=fs.readdirSync("database-migrations/supabase/migrations").find(f=>f.endsWith("_parari_stepbook.sql"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/"+file,"utf8"));
 for(const id of [owner,reader,other])await db.query("INSERT INTO auth.users VALUES($1)",[id]);
 await db.query("INSERT INTO parari_books VALUES($1,$2,$3,'public',true,false,null,1)",[book,owner,src]);
 for(const id of [p1,p2])await db.query("INSERT INTO parari_books VALUES($1,$2,$3,'private',false,false,null,1)",[id,owner,page]);
 await assert.rejects(db.query("UPDATE parari_books SET visibility='public' WHERE id=$1",[p1]),/STEPBOOK pages must remain private/);
 await assert.rejects(db.query("UPDATE parari_books SET content='[PAGE]' WHERE id=$1",[p1]),/STEPBOOK pages must remain private/);
 for(const role of ["anon","authenticated"]){await db.exec("SET ROLE "+role);await assert.rejects(db.query("SELECT * FROM parari_stepbook_progress"),/permission denied/);await assert.rejects(db.query("SELECT * FROM parari_stepbook_push_receipts"),/permission denied/);await assert.rejects(db.query("SELECT parari_stepbook_join($1,$2,1)",[book,reader]),/permission denied/);await db.exec("RESET ROLE");}
 await db.exec("SET ROLE service_role");
 const join=async(user,rev=1)=>(await db.query("SELECT parari_stepbook_join($1,$2,$3) AS ok",[book,user,rev])).rows[0].ok;
 const record=async(user,rev=1)=>(await db.query("SELECT parari_stepbook_record($1,$2,$3,1,$4,true,100,true) AS ok",[book,user,p1,rev])).rows[0].ok;
 assert.equal(await join(owner),false);assert.equal(await join(reader,2),false);assert.equal(await join(reader),true);assert.equal(await join(reader),true);assert.equal(await record(other),false);assert.equal(await record(reader,2),false);assert.equal(await record(reader),true);
 const first=(await db.query("SELECT started_at FROM parari_stepbook_enrollments")).rows[0].started_at;
 await db.query("UPDATE parari_stepbook_enrollments SET cancelled_at=now() WHERE user_id=$1",[reader]);assert.equal(await record(reader),false);assert.equal(await join(reader),true);assert.deepEqual((await db.query("SELECT started_at FROM parari_stepbook_enrollments")).rows[0].started_at,first);
 await db.exec("RESET ROLE");
 await assert.rejects(db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[src.replace(p1,"placeholder").replace(p2,p1).replace("placeholder",p2),book]),/sequence and rules locked/);
 await assert.rejects(db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[src.replace("stepHours: 24","stepHours: 48"),book]),/sequence and rules locked/);
 await db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[page.replace("SECRET","NEW"),p1]);
 await db.close();console.log("PASS: STEPBOOK DB access, private PAGE, revisions, frozen sequence, resume.");
})().catch(e=>{console.error(e);process.exitCode=1});
