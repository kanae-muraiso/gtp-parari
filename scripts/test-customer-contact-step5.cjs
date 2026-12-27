// CONTACT: actual route, aggregation, STEP4 source adapters & reader preferences.
const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
function load(file,imports={}){
 const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:require(name),m,m.exports);return m.exports;
}
const P="src/lib/parari/customerContacts/",policy=load(P+"permissions.ts"),types=load(P+"contactsTypes.ts"),relationTypes=load(P+"relationshipTypes.ts");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const A=id(1),B=id(2),W=id(3),N=id(4),APP=id(5),CLASS=id(6),PRODUCT=id(7),CONTRACT=id(8),W2=id(9),OTH=id(10),N2=id(11);
const stamp="2026-12-26T00:00:00Z",R=id(101),R2=id(102),TX=id(500),OLD=id(501),STALE=id(502),FOREIGN=id(503),REVOKED=id(504);
const users=new Map([A,B,TX,OLD,STALE,FOREIGN,REVOKED,...Array.from({length:101},(_,i)=>id(101+i))].map(uid=>[uid,{id:uid,email:uid+"@example.invalid",email_confirmed_at:stamp}]));
users.get(R).email="=contact@example.invalid";
const fp=uid=>policy.verifiedEmailFingerprint(users.get(uid));
const wr=(uid,w=W,owner=A)=>({work_id:w,reader_id:uid,author_id:owner,state:"active",registered_at:stamp,share_notice_version:policy.WORK_EMAIL_SHARE_NOTICE_VERSION,email_fingerprint:fp(uid)});
const nr=(uid,book=N,owner=A)=>({book_id:book,user_id:uid,created_at:stamp,share_author_id:owner,share_notice_version:policy.NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,share_email_fingerprint:fp(uid),share_consented_at:stamp,share_revoked_at:null});
const grant=(uid,owner=A)=>({reader_id:uid,author_id:owner,state:"granted",notice_version:policy.AUTHOR_EMAIL_MARKETING_NOTICE_VERSION,email_fingerprint:fp(uid),channel:"email",purpose:"marketing",changed_at:stamp});
const tables={
 parari_books:[{id:W,owner:A,title:"QA ordinary",is_deleted:false,content:"work"},{id:W2,owner:B,title:"foreign",is_deleted:false,content:"work"},{id:N,owner:A,title:"QA newsletter",content:"newsletter"},{id:N2,owner:B,title:"secret newsletter",content:"newsletter"}],
 parari_work_subscription_policies:[{work_id:W,author_id:A,mode:"subscriber_only",enabled:true},{work_id:W2,author_id:B,mode:"subscriber_only",enabled:true}],
 parari_work_free_subscriptions:[...Array.from({length:99},(_,i)=>wr(id(101+i))),wr(STALE),wr(FOREIGN,W2),wr(FOREIGN,OTH,B),{...wr(REVOKED),state:"cancelled"}],
 parari_newsletter_subscriptions:[nr(R),nr(R2),nr(STALE),{...nr(REVOKED),share_revoked_at:stamp},nr(FOREIGN,N2),{book_id:N,user_id:OLD,created_at:stamp,share_consented_at:null}],
 parari_author_contact_permissions:[grant(R),grant(R2),grant(TX),grant(OLD),grant(STALE),grant(REVOKED),grant(FOREIGN,B)],
 profiles:[{user_id:A,display_name:"Author A"},{user_id:B,display_name:"Author B"}],
 applications:[{id:APP,owner_user_id:A,title:"QA application",class_event_school_id:null},{id:CLASS,owner_user_id:A,title:"CLASS hidden",class_event_school_id:id(1000)},{id:OTH,owner_user_id:B,title:"Foreign",class_event_school_id:null}],
 application_entries:[{id:id(7001),application_id:APP,user_id:R,status:"confirmed",payment_status:"paid",created_at:stamp},
 {id:id(7002),application_id:APP,user_id:null,status:"confirmed",payment_status:"paid",created_at:stamp,applicant_email:"same@guest.invalid"},
 {id:id(7003),application_id:APP,user_id:null,status:"cancelled",payment_status:"none",created_at:stamp,applicant_email:"same@guest.invalid"},
 {id:id(7004),application_id:CLASS,user_id:FOREIGN,status:"confirmed",payment_status:"paid",created_at:stamp}],
 commerce_products:[{id:PRODUCT,owner_user_id:A,name:"QA book",billing_interval:"one_time"},{id:CONTRACT,owner_user_id:A,name:"QA monthly",billing_interval:"monthly"}],
 commerce_purchases:[{id:id(7101),product_id:PRODUCT,owner_user_id:A,buyer_user_id:TX,status:"paid",created_at:stamp,completed_at:stamp,buyer_email:"snapshot@transaction.invalid"},
 {id:id(7102),product_id:PRODUCT,owner_user_id:A,buyer_user_id:R,status:"refunded",created_at:stamp,completed_at:stamp},
 {id:id(7103),product_id:PRODUCT,owner_user_id:A,buyer_user_id:FOREIGN,status:"pending",created_at:stamp},
 {id:id(7104),product_id:PRODUCT,owner_user_id:B,buyer_user_id:FOREIGN,status:"paid",created_at:stamp}],
 commerce_subscriptions:[{id:id(7201),product_id:CONTRACT,owner_user_id:A,buyer_user_id:R,status:"ACTIVE",created_at:stamp,last_payment_at:stamp,provider_subscription_id:"provider-secret"}],
 commerce_entitlements:[{product_id:CONTRACT,user_id:R,source_subscription_id:"provider-secret",status:"active",starts_at:stamp,expires_at:"2099-01-01T00:00:00Z"}],
};
users.get(STALE).email="changed@auth.invalid";
let queried=[],authLookups=[],onIdentity=null,failIdentity=false;
class Query{
 constructor(table){this.table=table;this.filters=[];this.start=0;this.end=Infinity;this.fields=[];this.count=null;this.orders=[];}
 select(fields,opt){this.fields=fields.split(",");this.count=opt?.count;return this}
 eq(k,v){this.filters.push(r=>r[k]===v);return this}
 in(k,v){this.filters.push(r=>v.includes(r[k]));return this}
 is(k,v){this.filters.push(r=>r[k]===v);return this}
 not(k,op,v){assert.equal(op,"is");this.filters.push(r=>r[k]!==v&&r[k]!==undefined);return this}
 order(k){this.orders.push(k);return this}
 range(a,b){this.start=a;this.end=b;return this}
 run(single=false){
  queried.push(this.table);
  const matches=(tables[this.table]??[]).filter(r=>this.filters.every(f=>f(r))).sort((a,b)=>this.orders.map(k=>String(a[k]).localeCompare(String(b[k]))).find(x=>x)||0);
  const data=matches.slice(this.start,this.end+1).map(r=>Object.fromEntries(this.fields.map(k=>[k,r[k]])));
  return {data:single?data[0]??null:data,count:this.count?matches.length:null,error:null};
 }
 maybeSingle(){return Promise.resolve(this.run(true))}
 then(resolve,reject){return Promise.resolve(this.run()).then(resolve,reject)}
}
const db={from:t=>new Query(t),auth:{admin:{getUserById:async uid=>{authLookups.push(uid);onIdentity?.(uid);return failIdentity?{data:{user:null},error:{status:500}}:{data:{user:users.get(uid)??null},error:null}}}}};
const actor={subscriptionActor:async t=>t==="unverified"?{id:A}:t&&users.get(t)||null};
const news={subscriptionTable:"parari_newsletter_subscriptions",availableNewsletterBook:async uid=>tables.parari_books.find(b=>b.id===uid)??null,newsletterReaderAudience:async (_book,uid)=>uid===R2?"paid":"subscriber"};
const workAdapter={workSubscriptionEmailPermissions:(a,u,r,g)=>policy.relationshipEmailPermissions(a,u,true,r,policy.WORK_EMAIL_SHARE_NOTICE_VERSION,g),verifiedEmailFingerprint:policy.verifiedEmailFingerprint,WORK_SUBSCRIPTION_NOTICE_VERSION:policy.WORK_EMAIL_SHARE_NOTICE_VERSION};
const common={"@/lib/billing/supabaseAdmin":{supabaseAdmin:db},"@/lib/parari/newsletter/subscriptionsServer":news,"@/lib/parari/newsletter/issues":{isNewsletterBook:s=>s==="newsletter",newsletterAllowsFreeSubscription:()=>true},"@/lib/parari/newsletter/subscribeSsot":{newsletterUuid:/^[0-9a-f-]{36}$/},"@/lib/parari/workSubscriptions/offerServer":actor,"@/lib/parari/workSubscriptions/links":{WORK_ID:/^[0-9a-f-]{36}$/},"@/lib/parari/workSubscriptions/server":workAdapter,"./permissions":policy};
const consent=load(P+"newsletterConsentServer.ts",common);
const relations=load(P+"relationshipsServer.ts",{...common,"./newsletterConsentServer":consent,"./relationshipTypes":relationTypes});
const cfg={SUBSCRIBER_PAGE_SIZE:25,MAX_SUBSCRIBER_EXPORT:500};
const workManagement=load("src/lib/parari/workSubscriptions/managementServer.ts",{...common,"@/lib/parari/customerContacts/permissions":policy,"./offerServer":actor,"./server":workAdapter,"./policyStore":{workSubscriptionPolicy:async id=>tables.parari_work_subscription_policies.find(p=>p.work_id===id)??null},"./links":{WORK_ID:/^[0-9a-f-]{36}$/},"./managementConfig":cfg});
const csv=load("src/lib/parari/workSubscriptions/subscriberCsv.ts");
const messageTypes=load("src/lib/parari/messages/customerTypes.ts");
const service=load(P+"contactsServer.ts",{...common,"@/lib/parari/messages/customerTypes":messageTypes,"@/lib/parari/messages/customerServer":{customerMessage:async (author,selection)=>author===A&&selection.kind==="work_subscription"&&selection.readerId===R?{canSend:true}:null},"@/lib/parari/workSubscriptions/managementServer":workManagement,"@/lib/parari/workSubscriptions/subscriberCsv":csv,"./newsletterConsentServer":consent,"./relationshipTypes":relationTypes,"./contactsTypes":types,"./relationshipsServer":relations});
const reader=load(P+"readerNewsletterPreferences.ts",{...common,"@/lib/parari/workSubscriptions/managementConfig":cfg,"./newsletterConsentServer":consent});
class Res{constructor(body,o={}){Object.assign(this,{body,status:o.status??200,headers:o.headers??{}})}static json(body,o){return new Res(body,o)}}
const route=load("src/app/api/customer-contacts/route.ts",{"next/server":{NextResponse:Res},"@/lib/parari/customerContacts/contactsServer":service,"@/lib/parari/customerContacts/contactsTypes":types});
const req=(token=A,body={},query="")=>({headers:new Headers(token?{authorization:"Bearer "+token}:{}),nextUrl:new URL("https://fixture.invalid/?"+query),json:async()=>body});
const list=async (body={},token=A)=>{const r=await route.POST(req(token,body));assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.headers["Cache-Control"],"private, no-store");return r.body;};
const csvRequest=()=>route.GET(req(A,{},"format=csv"));
(async()=>{
 assert.equal((await route.POST(req(""))).status,401);assert.equal((await route.POST(req("unverified"))).status,403);assert.equal(queried.length,0);
 assert.equal((await route.POST(req(A,{authorId:B}))).status,400);
 assert.equal((await route.POST(req(A,{offset:1}))).status,400);
 let data=await list();assert.equal(data.summary.registeredCustomers,100);assert.equal(data.summary.guestRecords,2);assert.equal(data.summary.byKind.work,99);assert.equal(data.summary.byKind.newsletter,2);assert.equal(data.summary.byKind.purchase,2);assert.equal(data.summary.marketingCustomers,2);
 assert.ok(!authLookups.includes(TX)&&!authLookups.includes(OLD)&&!authLookups.includes(FOREIGN)&&!authLookups.includes(REVOKED));
 assert.doesNotMatch(JSON.stringify(data),/snapshot@|same@guest|provider-secret|secret newsletter|CLASS hidden|changed@auth|email_fingerprint/);
 tables.parari_work_free_subscriptions.push(wr(id(200)));data=await list();assert.equal(data.summary.registeredCustomers,101);
 const all=[];for(let offset=0;offset<data.total;offset+=25)all.push(...(await list({offset})).rows);
 assert.equal(new Set(all.map(r=>r.key)).size,103);assert.equal(all.filter(r=>r.guest).length,2);
 const merged=(await list({query:"=contact@example.invalid"})).rows[0];assert.equal(merged.relations.length,5);assert.equal(merged.marketing,true);
 const tx=(await list({filter:"purchase"})).rows.find(r=>!r.email);assert.ok(tx);assert.equal(tx.marketing,false);
 assert.equal((await list({filter:"guest"})).rows.length,2);assert.equal((await list({filter:"marketing"})).total,2);
 const other=await list({},B);assert.ok(!JSON.stringify(other).includes("QA ordinary"));assert.ok(!JSON.stringify(other).includes("contact@example.invalid"));
 onIdentity=uid=>{if(uid===R){tables.applications.find(a=>a.id===APP).owner_user_id=B;tables.commerce_products.find(p=>p.id===PRODUCT).owner_user_id=B;}};
 const transferred=await list({query:"=contact@example.invalid"});assert.equal(transferred.rows[0].relations.length,3);assert.equal(transferred.summary.guestRecords,0);
 onIdentity=null;tables.applications.find(a=>a.id===APP).owner_user_id=A;tables.commerce_products.find(p=>p.id===PRODUCT).owner_user_id=A;
 queried=[];let exported=await csvRequest();assert.equal(exported.status,200);assert.match(exported.body,/"'=contact@example.invalid"/);assert.equal(exported.body.split("\r\n").length,4);assert.ok(!queried.includes("applications")&&!queried.includes("commerce_purchases"));
 assert.doesNotMatch(exported.body,/snapshot@|same@guest|changed@auth|provider-secret/);
 // Consent withdrawn during Auth reads must be removed from a fresh export.
 onIdentity=uid=>{if(uid===R)tables.parari_author_contact_permissions.find(p=>p.reader_id===R).state="revoked";};
 exported=await csvRequest();assert.equal(exported.status,200);assert.doesNotMatch(exported.body,/contact@example.invalid/);onIdentity=null;
 // Entire relationship lost, even though author-wide marketing still granted.
 tables.parari_newsletter_subscriptions.find(r=>r.user_id===R2).share_revoked_at=stamp;
 tables.parari_work_free_subscriptions.find(r=>r.reader_id===R2).state="cancelled";
 exported=await csvRequest();assert.equal(exported.body.split("\r\n").length,2);
 tables.parari_author_contact_permissions.find(p=>p.reader_id===R).state="granted";
 onIdentity=uid=>{if(uid===R){tables.parari_books.find(r=>r.id===W).owner=B;tables.parari_books.find(r=>r.id===N).owner=B;}};
 exported=await csvRequest();assert.doesNotMatch(exported.body,/contact@example.invalid/);onIdentity=null;
 tables.parari_books.find(r=>r.id===W).owner=A;tables.parari_books.find(r=>r.id===N).owner=A;
 failIdentity=true;assert.equal((await csvRequest()).status,503);failIdentity=false;
 const own=await reader.readerNewsletterPreferences(R,0);assert.equal(own.scope,"newsletter");assert.equal(own.rows.length,1);assert.equal(own.rows[0].bookId,N);assert.equal(own.rows[0].shareValid,true);assert.doesNotMatch(JSON.stringify(own),/fingerprint|secret newsletter/);
 const legacy=await reader.readerNewsletterPreferences(OLD,0);assert.equal(legacy.rows.length,1);assert.equal(legacy.rows[0].shareValid,false);
 // Operational limit must fail closed, not return a truncated apparent total.
 tables.parari_work_free_subscriptions.push(...Array.from({length:1001},(_,i)=>({...wr(R,id(9000+i)),reader_id:R})));
 assert.equal((await route.POST(req())).status,422);
 assert.equal((await csvRequest()).status,422);
 console.log("PASS: 100/101 registered contacts, multi-source dedup, guest separation, source ownership, no transaction email, pagination/search/filter, fresh consent-only formula-safe CSV, revocation/transfer race, reader preferences, fail-closed limit.");
})().catch(e=>{console.error(e);process.exitCode=1});
