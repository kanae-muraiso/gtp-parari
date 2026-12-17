// Test the actual migrations and SQL queue under isolated synthetic accounts.
const {PGlite}=require("@electric-sql/pglite"),assert=require("node:assert/strict"),fs=require("node:fs");
const migration=s=>fs.readFileSync("supabase/migrations/"+fs.readdirSync("supabase/migrations").find(f=>f.endsWith("_"+s+".sql")),"utf8");
(async()=>{
 const db=new PGlite();
 try{
 const owner="00000000-0000-4000-8000-000000000001",reader="00000000-0000-4000-8000-000000000002",late="00000000-0000-4000-8000-000000000003",other="00000000-0000-4000-8000-000000000004",book="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",first="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",second="cccccccc-cccc-4ccc-cccc-cccccccccccc",third="dddddddd-dddd-4ddd-addd-dddddddddddd",fourth="eeeeeeee-eeee-4eee-aeee-eeeeeeeeeeee",session="10000000-0000-4000-8000-000000000001",origin="https://preview.parari.app";
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE TABLE auth.sessions(id uuid PRIMARY KEY);
 CREATE TABLE public.parari_books(id uuid PRIMARY KEY,owner uuid,content text,visibility text,is_deleted bool DEFAULT false,expires_at timestamptz,is_public bool);
 CREATE TABLE public.commerce_products(id uuid PRIMARY KEY,work_id uuid,owner_user_id uuid,product_type text,active bool,listing_visibility text,billing_interval text);
 CREATE TABLE public.commerce_subscriptions(id uuid PRIMARY KEY,product_id uuid,owner_user_id uuid,buyer_user_id uuid,provider text,provider_subscription_id text,last_payment_at timestamptz);
 CREATE TABLE public.commerce_entitlements(user_id uuid,product_id uuid,source_subscription_id text,work_id uuid,status text,starts_at timestamptz,expires_at timestamptz,updated_at timestamptz,PRIMARY KEY(user_id,product_id));
 GRANT SELECT ON commerce_subscriptions TO service_role;
 GRANT SELECT,INSERT,UPDATE ON commerce_entitlements TO service_role;
 CREATE TABLE public.parari_newsletter_subscriptions(book_id uuid,user_id uuid,created_at timestamptz DEFAULT now(),PRIMARY KEY(book_id,user_id));
 CREATE TABLE public.parari_notifications(id uuid primary key default gen_random_uuid(),source text check(source in ('collaboration','messages','writers','class','application','system')),kind text,actor_id uuid,book_id uuid,page_id uuid,dedupe_key text unique,created_at timestamptz default now(),thread_id uuid,message_id uuid);
 CREATE TABLE public.parari_notification_recipients(notification_id uuid,user_id uuid,read_at timestamptz,dismissed_at timestamptz,primary key(notification_id,user_id));
 CREATE TABLE public.parari_notification_preferences(user_id uuid,source text check(source in ('collaboration','writers','class','application','messages')),enabled bool default true,primary key(user_id,source));
 CREATE TABLE public.parari_contribution_books(book_id uuid);
 CREATE TABLE public.parari_book_contributions(book_id uuid,page_id uuid,author_id uuid,delivered_at timestamptz);
 CREATE TABLE public.parari_work_collaborators(work_id uuid,user_id uuid,role text);
 CREATE TABLE public.message_threads(id uuid,user_a_id uuid,user_b_id uuid);
 CREATE TABLE public.messages(id uuid,thread_id uuid,sender_user_id uuid);
 GRANT SELECT,UPDATE ON public.parari_books TO service_role; GRANT INSERT,DELETE ON parari_newsletter_subscriptions TO service_role; GRANT SELECT ON commerce_products,parari_newsletter_subscriptions,parari_notification_preferences,parari_notification_recipients,parari_notifications,parari_contribution_books,parari_book_contributions,parari_work_collaborators,message_threads,messages TO service_role;
 INSERT INTO auth.users VALUES('${owner}'),('${reader}'),('${late}'),('${other}'); INSERT INTO auth.sessions VALUES('${session}');
 INSERT INTO parari_books(id,owner,content,visibility) VALUES('${book}','${owner}','[BOOK] News\nmode: newsletter\n\n','public'),
 ('${first}','${owner}','[PAGE] 1\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private'),
 ('${second}','${owner}','[PAGE] 2\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private'),
 ('${third}','${owner}','[PAGE] 3\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private'),
 ('${fourth}','${owner}','[PAGE] 4\nauthoringSet: newsletter\noriginBookId: ${book}\n\n[COVER]','private');
 INSERT INTO parari_newsletter_subscriptions(book_id,user_id) VALUES('${book}','${reader}');`);
 await db.exec(migration("newsletter_free_subscriptions").slice(migration("newsletter_free_subscriptions").indexOf("CREATE FUNCTION public.parari_join_newsletter")));
 await db.exec(migration("newsletter_issue_reading"));await db.exec(migration("newsletter_join_reading"));await db.exec(migration("newsletter_web_push"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/"+fs.readdirSync("database-migrations/supabase/migrations/").find(f=>f.endsWith("_book_mode_newsletter.sql")),"utf8"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/"+fs.readdirSync("database-migrations/supabase/migrations/").find(f=>f.endsWith("_newsletter_reader_policy.sql")),"utf8"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/"+fs.readdirSync("database-migrations/supabase/migrations/").find(f=>f.endsWith("_newsletter_unlisted_subscriptions.sql")),"utf8"));
 await db.exec(fs.readFileSync("database-migrations/supabase/migrations/20261217210000_newsletter_paid_subscriptions.sql","utf8"));
 const scalar=async(q,params=[])=>Object.values((await db.query(q,params)).rows[0])[0];
 const q=async(q,params=[])=> (await db.query(q,params)).rows;
 const endpoint="https://fcm.googleapis.com/fcm/send/token";
 await db.exec("set role authenticated");
 await assert.rejects(q("select * from parari_newsletter_push_devices"),/permission denied/);
 await assert.rejects(q("select parari_newsletter_free_policy('test')"),/permission denied/);
 await assert.rejects(q("select * from parari_newsletter_push_deliveries"),/permission denied/);
 await assert.rejects(q("select * from parari_claim_newsletter_push($1,20)",[origin]),/permission denied/);
 await db.exec("reset role; set role service_role");
 const register=()=>scalar("select parari_register_newsletter_push($1,$2,$3,$4,$5,$6)",[reader,session,origin,endpoint,"A".repeat(87),"B".repeat(22)]);
 const device=await register();assert.equal(await register(),device);
 let refs=[],policy="";
 const saveBook=()=>q("update parari_books set content=$1 where id=$2",["[BOOK] News\nmode: newsletter\n"+policy+"\n"+refs.map(id=>"[PAGE_REF id="+id+"]").join("\n"),book]);
 const setPolicy=async fields=>{policy=fields?fields+"\n":"";await saveBook();};
 const pub=async id=>{refs.unshift(id);await saveBook();};
 const appendIssue=async id=>{await db.exec("reset role");await q("insert into parari_books(id,owner,content,visibility) values($1,$2,$3,'private')",[id,owner,"[PAGE] Additional\nauthoringSet: newsletter\noriginBookId: "+book+"\n\n[COVER]"]);await db.exec("set role service_role");await pub(id);};
 const inbox=who=>q("select * from parari_visible_notifications($1)",[who]);
 const claim=(o=origin)=>q("select * from parari_claim_newsletter_push($1,20)",[o]);
 const still=(c)=>scalar("select parari_newsletter_push_still_due($1,$2,$3)",[c.id,c.attempt,origin]);
 const due=id=>q("update parari_newsletter_push_deliveries set due_at=now()-interval '1 minute' where id=$1",[id]);
 assert.equal((await claim()).length,0);assert.equal((await inbox(reader)).length,0);
 await pub(first);assert.equal((await inbox(reader)).length,1);assert.equal((await inbox(other)).length,0);
 assert.equal((await claim("https://www.parari.app")).length,0);
 let [c]=await claim();assert.equal(c.attempt,1);assert.equal(await still(c),true);
 assert.equal((await claim()).length,0); // repeated worker cannot claim same slot
 assert((await scalar("select due_at>now()+interval '23 hours' from parari_newsletter_push_deliveries where id=$1",[c.id])));
 await due(c.id);[c]=await claim();assert.equal(c.attempt,2);
 await due(c.id);[c]=await claim();assert.equal(c.attempt,3);
 await due(c.id);assert.equal((await claim()).length,0);
 await db.exec("reset role");await q("insert into parari_newsletter_subscriptions(book_id,user_id) values($1,$2)",[book,late]);await db.exec("set role service_role");
 assert.equal((await inbox(late)).length,0); // no historical replay
 await pub(second);assert.equal((await inbox(reader)).length,2);assert.equal((await inbox(late)).length,1);
 [c]=await claim();assert.equal(c.attempt,1);
 assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'open')",[book,second,reader]),true);
 assert.equal(await still(c),true); // opened does not stop until explicit confirmation
 assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'confirm')",[book,second,reader]),true);
 assert.equal(await still(c),false);await due(c.id);assert.equal((await claim()).length,0);
 await pub(third);[c]=await claim();assert.equal(await still(c),true);
 await db.exec("reset role");await q("update parari_books set visibility='private' where id=$1",[book]);await db.exec("set role service_role");assert.equal(await still(c),false);assert.equal((await inbox(reader)).length,0);
 await db.exec("reset role");await q("update parari_books set visibility='public' where id=$1",[book]);await q("delete from parari_newsletter_subscriptions where book_id=$1 and user_id=$2",[book,reader]);await db.exec("set role service_role");assert.equal(await still(c),false);assert.equal((await inbox(reader)).length,0);
 await db.exec("reset role");await q("insert into parari_newsletter_subscriptions(book_id,user_id) values($1,$2)",[book,reader]);await q("insert into parari_notification_preferences values($1,'newsletter',false)",[reader]);await db.exec("set role service_role");
 await pub(fourth);assert.equal((await claim()).length,0);
 // New SSOT policies are applied to actual trigger/claim/still-due functions.
 await db.exec("reset role");await q("delete from parari_notification_preferences where user_id=$1 and source='newsletter'",[reader]);await db.exec("set role service_role");
 const extra=i=>"f0000000-0000-4000-8000-"+String(i).padStart(12,"0");
 await setPolicy("subscription: free\nsubscriptionAccess: everyone\narchiveAccess: all\nnewsletterMode: general\nnotification: none");
 await appendIssue(extra(1));assert.equal((await claim()).length,0);assert.equal((await inbox(reader)).length,0);
 const n0=await scalar("select count(*)::int from parari_newsletter_push_deliveries where issue_id=$1",[extra(1)]);assert.equal(n0,0);
 await setPolicy("notification: publication\nreminder: automatic\nreadConfirmation: button");await appendIssue(extra(2));
 assert.equal((await inbox(reader)).some(n=>n.page_id===extra(1)),false); // no backfill
 [c]=await claim();assert.equal(c.attempt,1);assert.equal(await still(c),true);await due(c.id);assert.equal((await claim()).length,0);
 // Switching to all later cannot turn a first-only delivery into a reminder.
 await q("update parari_newsletter_push_deliveries set due_at=now()+interval '24 hours' where id=$1",[c.id]);
 await setPolicy("notification: all\nreminder: automatic\nreadConfirmation: button");
 assert.equal(await scalar("select expires_at<now()+interval '25 hours' from parari_newsletter_push_deliveries where id=$1",[c.id]),true);
 assert.equal(await scalar("select expires_at<due_at from parari_newsletter_push_deliveries where id=$1",[c.id]),true);assert.equal((await claim()).length,0);
 await appendIssue(extra(3));
 let claims=await claim();c=claims.find(x=>x.attempt===1);assert.ok(c);assert.equal(await still(c),true);
 await setPolicy("notification: none");assert.equal(await still(c),false);
 await setPolicy("notification: all\nreminder: automatic\nreadConfirmation: open");
 await appendIssue(extra(4));[c]=await claim();assert.ok(c);assert.equal(await still(c),true);
 assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'open')",[book,extra(4),reader]),true);
 assert.equal(await still(c),false);
 assert.equal(await scalar("select confirmed_at is null from parari_newsletter_issue_receipts where book_id=$1 and issue_id=$2 and user_id=$3",[book,extra(4),reader]),true);
 await setPolicy("notification: all\nreminder: manual\nreadConfirmation: button");
 await appendIssue(extra(5));[c]=await claim();assert.ok(c);await due(c.id);assert.equal((await claim()).length,0);
 // Unsupported policies deny subscription, reading grants and new deliveries.
 for(const fields of ["subscription: paid","subscriptionAccess: invited","archiveAccess: latest","newsletterMode: customer","subscription: free\nsubscription: paid"]){
   await setPolicy(fields);
   assert.equal(await scalar("select parari_newsletter_free_policy(content) from parari_books where id=$1",[book]),false);
   await assert.rejects(scalar("select parari_join_newsletter($1,$2)",[book,other]),/Newsletter unavailable/);
   assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'open')",[book,extra(5),reader]),false);
   assert.equal((await inbox(reader)).length,0);assert.equal((await claim()).length,0);
 }
 await appendIssue(extra(6));assert.equal(await scalar("select recipient_count from parari_newsletter_issue_publications where book_id=$1 and issue_id=$2",[book,extra(6)]),0);
 await setPolicy("subscription: free\nsubscriptionAccess: everyone\narchiveAccess: all\nnewsletterMode: general");
 assert.equal(await scalar("select parari_newsletter_free_policy(content) from parari_books where id=$1",[book]),true);
 assert.equal(await scalar("select parari_join_newsletter($1,$2)",[book,other]),true);
 console.log("PASS: SSOT access policy, no notification backfill, first-only limits, open vs confirmed, manual reminders, send-time opt-out and unsupported access denied.");
 // Unlisted books must establish current receipts and future notifications
 // through the same SQL RPCs, and never notify someone who has not subscribed.
 await q("update parari_books set visibility='unlisted' where id=$1",[book]);
 await q("delete from parari_newsletter_subscriptions where book_id=$1 and user_id=$2",[book,late]);
 await q("delete from parari_newsletter_subscriptions where book_id=$1 and user_id=$2",[book,other]);
 await appendIssue(extra(7));
 assert.equal(await scalar("select parari_join_newsletter($1,$2)",[book,late]),true);
 assert.equal(await scalar("select counted_at_publication from parari_newsletter_issue_receipts where book_id=$1 and issue_id=$2 and user_id=$3",[book,extra(7),late]),false);
 assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'open')",[book,extra(7),late]),true);
 assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'confirm')",[book,extra(7),late]),true);
 assert.equal((await inbox(other)).length,0);
 await appendIssue(extra(8));
 assert.equal((await inbox(late)).some(n=>n.page_id===extra(8)),true);
 assert.equal((await inbox(other)).length,0);
 assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(8),reader]),true);
 for(const scope of ["private","membership",null]){
   await q("update parari_books set visibility=$2 where id=$1",[book,scope]);
   await assert.rejects(scalar("select parari_join_newsletter($1,$2)",[book,other]),/Newsletter unavailable/);
   assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'open')",[book,extra(8),reader]),false);
   assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(8),reader]),false);
   assert.equal((await inbox(late)).length,0);
 }
 await q("update parari_books set visibility='unlisted' where id=$1",[book]);
 await setPolicy("subscription: paid");
 await assert.rejects(scalar("select parari_join_newsletter($1,$2)",[book,other]),/Newsletter unavailable/);
 assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(8),reader]),false);
 console.log("PASS: unlisted enrollment, initial/latest receipts, notifications only to subscribers, closed scope and paid policy rejected.");
 await db.exec("reset role");await q("delete from auth.sessions where id=$1",[session]);await db.exec("set role service_role");assert.equal(await scalar("select count(*)::int from parari_newsletter_push_devices"),0);
 // Real SQL functions, synthetic commerce rows. ACTIVE without payment is not access.
 const product="50000000-0000-4000-8000-000000000001",contract="50000000-0000-4000-8000-000000000002";
 await db.exec("reset role");
 await q("update parari_books set visibility='unlisted' where id=$1",[book]);
 await q("insert into commerce_products(id,work_id,owner_user_id,product_type,active,billing_interval) values($1,$2,$3,'recurring',true,'monthly')",[product,book,owner]);
 await q("insert into commerce_subscriptions values($1,$2,$3,$4,'square','synthetic-contract',null)",[contract,product,owner,other]);
 await db.exec("set role service_role");
 await setPolicy("subscription: paid");
 assert.equal(await scalar("select parari_newsletter_paid_grant($1,$2)",[book,other]),false);
 assert.equal(await scalar("select parari_apply_newsletter_payment('synthetic-contract',now()+interval '30 days',now(),true)"),false);
 await db.exec("reset role");
 await q("update commerce_subscriptions set last_payment_at=now() where id=$1",[contract]);
 await db.exec("set role service_role");
 const version=new Date().toISOString();
 assert.equal(await scalar("select parari_apply_newsletter_payment('synthetic-contract',now()+interval '30 days',$1,true)",[version]),true);
 assert.equal(await scalar("select parari_newsletter_paid_grant($1,$2)",[book,other]),true);
 assert.equal(await scalar("select count(*)::int from commerce_entitlements where work_id is not null"),0);
 assert.equal(await scalar("select count(*)::int from parari_newsletter_subscriptions where book_id=$1 and user_id=$2",[book,other]),1);
 await appendIssue(extra(9));
 assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(9),other]),true);
 assert.equal(await scalar("select parari_record_newsletter_read($1,$2,$3,'open')",[book,extra(9),other]),true);
 assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(9),reader]),false);
 await q("update commerce_entitlements set expires_at=now()-interval '1 second' where product_id=$1",[product]);
 assert.equal(await scalar("select parari_newsletter_paid_grant($1,$2)",[book,other]),false);
 assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(9),other]),false);
 await setPolicy("subscription: both");
 assert.equal(await scalar("select parari_newsletter_free_policy(content) from parari_books where id=$1",[book]),true);
 assert.equal(await scalar("select parari_newsletter_notification_eligible($1,$2,$3)",[book,extra(9),other]),true);
 const renewal=new Date(Date.parse(version)+1000).toISOString(),refund=new Date(Date.parse(version)+2000).toISOString();
 await scalar("select parari_apply_newsletter_payment('synthetic-contract',now()+interval '30 days',$1,true)",[renewal]);
 assert.equal(await scalar("select parari_newsletter_paid_grant($1,$2)",[book,other]),true);
 await scalar("select parari_apply_newsletter_payment('synthetic-contract',null,$1,false)",[refund]);
 assert.equal(await scalar("select parari_newsletter_paid_grant($1,$2)",[book,other]),false);
 await scalar("select parari_apply_newsletter_payment('synthetic-contract',now()+interval '30 days',$1,true)",[renewal]);
 assert.equal(await scalar("select parari_newsletter_paid_grant($1,$2)",[book,other]),false);
 await db.exec("reset role; set role authenticated");
 await assert.rejects(scalar("select parari_apply_newsletter_payment('synthetic-contract',now()+interval '30 days',now(),true)"),/permission denied/);
 await db.exec("reset role; set role service_role");
 console.log("PASS: paid-only/mixed SQL, grant after verified payment, no full-work entitlement, shelf, notifications, expiration, refund, replay, private RPC.");
 console.log("PASS: canonical publication, actual cohort, notification visibility, opt-out, session removal, origin isolation, 24-hour/3-attempt claims, late subscribe, confirmation, unsubscribe, private work, no direct client access.");
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
