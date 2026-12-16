// Isolated operational state test without production users or works.
const {PGlite}=require("@electric-sql/pglite"),assert=require("node:assert/strict"),fs=require("node:fs");
// Exercise the real TS predicate against the SQL one with the same inputs.
const path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const root=path.resolve(__dirname,".."),resolve=Module._resolveFilename;
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
for(const ext of [".ts",".tsx"]) require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {isNewsletterBook,canEnableNewsletterBook,newsletterBookHeader,disableNewsletterBook}=require("../src/lib/parari/newsletter/issues.ts");
const {isReferenceBookSsot,isLegacyBookSsot,isWritingPageWithBookInfo,parseBookPageRefs,parseBookSettings,updateBookSettings}=require("../src/lib/parari/book/pageRefs.ts");
const {makeDiaryTemplate,readDiaryMode}=require("../src/lib/parari/templates/diaryTemplates.ts");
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
 INSERT INTO parari_books VALUES('${book}','${owner}','[BOOK] News\nmode: newsletter\n\n','public',false,null),
 ('${issue}','${owner}','[PAGE] 1\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private',false,null),
 ('${next}','${owner}','[PAGE] 2\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private',false,null);
 INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES('${book}','${owner}');`);
 const migration=fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_newsletter_issue_reading.sql"));
 await db.exec(fs.readFileSync("supabase/migrations/"+migration,"utf8"));
 const joinMigration=fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_newsletter_join_reading.sql"));
 await db.exec(fs.readFileSync("supabase/migrations/"+joinMigration,"utf8"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/"+fs.readdirSync("database-migrations/supabase/migrations/").find(f=>f.endsWith("_book_mode_newsletter.sql")),"utf8"));
 // The original BOOK SSOT is not migrated; old modes are preserved by normal settings saves.
 const ref="\n\n[PAGE_REF id="+issue+"]";
 const cases=[
  ["ordinary", "[BOOK] Book\ntitle: Book"+ref,false,true],
  ["old authoringSet", "[BOOK] Book\nauthoringSet: newsletter"+ref,false,true],
  ["canonical", "[BOOK] Book\nmode: newsletter"+ref,true,true],
  ["BOOKINFO", "[BOOKINFO] Book\nmode: newsletter"+ref,true,true],
  ["CRLF/spaces", "  [BOOK]\r\n Mode : NEWSLETTER \r\n\r\n[PAGE_REF id="+issue+"]",true,true],
  ["legacy single","[BOOK] Old\nmode: single\n\n[PAGE] A\ntext",false,false],
  ["legacy multi","[BOOK] Old\nmode: multi\n\n[PAGE] A\ntext",false,false],
  ["legacy no mode","[BOOK] Old\n\n[PAGE] A\ntext",false,false],
  ["BOOKINFO PAGE","[BOOK]\nworkType: page\n\n[PAGE] A\ntext",false,false],
  ["PAGE not BOOK","[PAGE] A\nmode: newsletter",false,false],
  ["legacy diary","[BOOK]\ndiaryMode: personal"+ref,false,false],
  ["legacy exchange","[BOOK]\ndiaryMode: exchange"+ref,false,false],
  ["canonical diary","[BOOK]\nmode: diary\ndiaryMode: personal"+ref,false,false],
  ["canonical exchange","[BOOK]\nmode: diary\ndiaryMode: exchange"+ref,false,false],
  ["missing diary subtype","[BOOK]\nmode: diary"+ref,false,false],
  ["kindle","[BOOK]\nauthoringSet: kindle"+ref,false,false],
  ["contributions","[BOOK]\ncollaborationMode: contributions"+ref,false,false],
  ["chapter","[BOOK]\nmode: newsletter\n\n[BOOK_CHAPTER id=a] Chapter"+ref,false,false],
  ["duplicate","[BOOK]\nmode: newsletter\nmode: newsletter"+ref,false,false],
  ["conflict","[BOOK]\nmode: newsletter\ndiaryMode: exchange"+ref,false,false],
  ["unknown","[BOOK]\nmode: unknown"+ref,false,false],
  ["blank","[BOOK]\nmode:"+ref,false,false],
  ["body metadata","[BOOK]\ntitle: A\n\nmode: newsletter"+ref,false,false],
  ["title mentions mode","[BOOK] mode: newsletter\ntitle: mode: newsletter"+ref,false,true],
  ["legacy inline content","[BOOK]\nmode: newsletter\n\n[PAGE] A\ntext",false,false],
 ];
 for(const [name,source,expected,canEnable] of cases){
  assert.equal(isNewsletterBook(source),expected,name);
  assert.equal(canEnableNewsletterBook(source),canEnable,name);
  assert.equal((await db.query("select public.parari_is_newsletter_book($1) ok",[source])).rows[0].ok,expected,"SQL "+name);
  if(!canEnable){assert.throws(()=>newsletterBookHeader(source),/NEWSLETTER/);assert.equal(disableNewsletterBook(source),source);}
 }
 for(const subtype of ["personal","exchange"]){
  const diary=makeDiaryTemplate(subtype,"Diary").ssot;
  assert.match(diary,/^mode: diary$/m);
  assert.equal(readDiaryMode(diary),subtype);
  assert.equal(readDiaryMode(diary.replace("mode: diary\n","")),subtype);
  assert.equal(readDiaryMode(diary.replace("mode: diary","mode: single")),subtype);
  assert.equal(readDiaryMode(diary.replace("mode: diary","mode: newsletter")),null);
  assert.equal(isReferenceBookSsot(diary),true);
 }
 for(const subtype of ["single","multi"]){
  const old="[BOOK] Old\nmode: "+subtype+"\n\n[PAGE] A\ntext";
  assert.equal(isLegacyBookSsot(old),true);
  const updated=updateBookSettings(old,{...parseBookSettings(old),subtitle:"New"});
  assert.ok(updated.includes("mode: "+subtype));assert.ok(updated.includes("[PAGE] A\ntext"));
 }
 assert.equal(isWritingPageWithBookInfo(cases[8][1]),true);
 const converted=newsletterBookHeader(cases[1][1]);
 assert.match(converted,/^mode: newsletter$/m);
 assert.doesNotMatch(converted,/^authoringSet: newsletter$/m);
 assert.deepEqual(parseBookPageRefs(converted),[{id:issue}]);
 const ordinary=disableNewsletterBook(converted);
 assert.doesNotMatch(ordinary,/^mode:/m);assert.equal(isNewsletterBook(ordinary),false);
 assert.deepEqual(parseBookPageRefs(ordinary),[{id:issue}]);
 assert.match(updateBookSettings(converted,{...parseBookSettings(converted),subtitle:"New"}),/^mode: newsletter$/m);
 console.log("PASS: "+cases.length+" application/SQL BOOK-purpose cases, old BOOK settings preservation, diary templates and explicit NEWSLETTER toggle.");
 await db.exec("SET ROLE authenticated");
 await assert.rejects(db.query("SELECT * FROM parari_newsletter_issue_receipts"),/permission denied/);
 await assert.rejects(db.query("SELECT parari_record_newsletter_read($1,$2,$3,'open')",[book,issue,owner]),/permission denied/);
 await db.exec("RESET ROLE; SET ROLE service_role");
 const record=async(who,action,id=issue)=>(await db.query("SELECT parari_record_newsletter_read($1,$2,$3,$4) ok",[book,id,who,action])).rows[0].ok;
 const cohort=async()=>(await db.query("SELECT * FROM parari_newsletter_issue_publications ORDER BY issue_id")).rows;
 const receipts=async()=>(await db.query("SELECT * FROM parari_newsletter_issue_receipts ORDER BY issue_id,user_id")).rows;
 assert.equal(await record(owner,"open"),false);
 assert.equal((await cohort()).length,0);
 await db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[`[BOOK] News\nmode: newsletter\n\n[PAGE_REF id=${issue}]`,book]);
 assert.equal((await cohort())[0]?.recipient_count,1);assert.equal((await receipts())[0]?.counted_at_publication,true);assert.equal((await receipts())[0]?.opened_at,null);
 assert.equal(await record(outsider,"open"),false);
 assert.equal(await record(owner,"open"),true);const first=(await receipts())[0].opened_at;assert(first);
 assert.equal(await record(owner,"confirm"),true);const confirmed=(await receipts())[0].confirmed_at;assert(confirmed);
 assert.equal(await record(owner,"open"),true);assert.deepEqual((await receipts())[0].opened_at,first);assert.deepEqual((await receipts())[0].confirmed_at,confirmed);
 await db.exec("RESET ROLE");
 await db.query("INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES($1,$2)",[book,late]);
 await db.exec("SET ROLE service_role");
 assert.equal((await receipts())[1].counted_at_publication,false);assert.equal((await receipts())[1].opened_at,null);
 assert.equal(await record(late,"confirm"),true);assert.equal((await receipts())[1].counted_at_publication,false);assert.equal((await cohort())[0].recipient_count,1);
 await db.exec("RESET ROLE");
 await db.query("INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES($1,$2)",[book,outsider]);
 await db.exec("SET ROLE service_role");
 await db.query("UPDATE parari_books SET content=$1 WHERE id=$2",[`[BOOK] News\nmode: newsletter\n\n[PAGE_REF id=${next}]\n\n[PAGE_REF id=${issue}]`,book]);
 assert.deepEqual((await cohort()).map(r=>r.recipient_count),[1,3]);assert.equal((await receipts()).length,6);assert.equal((await receipts())[2].counted_at_publication,false);assert.equal((await receipts())[2].opened_at,null);
 await db.query("UPDATE parari_books SET content=content||E'\n' WHERE id=$1",[book]);
 assert.equal((await receipts()).length,6);
 await db.exec("RESET ROLE");
 await db.query("DELETE FROM parari_newsletter_subscriptions WHERE user_id=$1",[late]);
 await db.query("INSERT INTO commerce_products VALUES($1,'work',true,null)",[next]);
 await db.exec("SET ROLE service_role");
 assert.equal(await record(late,"open"),false);assert.equal(await record(owner,"confirm",next),false);
 await db.close();console.log("PASS: cohort snapshot, private grants, opening and confirmation monotonicity, backnumber exclusion, subsequent issue, ordinary edit and protection checks.");
})().catch(e=>{console.error(e);process.exitCode=1;});
