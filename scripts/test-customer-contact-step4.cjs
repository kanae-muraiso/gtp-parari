// Real STEP 4 server/API modules; strictly scoped synthetic database and Auth.
const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
function load(file,imports={}){
 const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:require(name),m,m.exports);return m.exports;
}
const policy=load("src/lib/parari/customerContacts/permissions.ts"),types=load("src/lib/parari/customerContacts/relationshipTypes.ts");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const A=id(1),B=id(2),W=id(3),OTHER=id(4),APP=id(5),CLASS=id(6),P=id(7),C=id(8),R=id(9),LEGACY=id(10),CHANGED=id(11),REVOKED=id(12),EXPIRED=id(13),WRONG=id(14),PAID=id(15),N=id(16);
const stamp="2026-12-20T00:00:00Z";
const users=new Map([A,B,R,LEGACY,CHANGED,REVOKED,EXPIRED,WRONG,PAID,N].map(uid=>[uid,{id:uid,email:uid+"@example.invalid",email_confirmed_at:stamp}]));
const fp=uid=>policy.verifiedEmailFingerprint(users.get(uid));
const receipt=(u,author=A)=>({book_id:W,user_id:u,created_at:stamp,share_author_id:author,share_notice_version:policy.NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,share_email_fingerprint:fp(u),share_consented_at:stamp,share_revoked_at:null});
const permission=(u,author=A)=>({author_id:author,reader_id:u,state:"granted",notice_version:policy.AUTHOR_EMAIL_MARKETING_NOTICE_VERSION,email_fingerprint:fp(u),channel:"email",purpose:"marketing"});
const tables={
 parari_books:[{id:W,owner:A,title:"QA",content:"newsletter"},{id:OTHER,owner:B,title:"secret",content:"newsletter"}],
 parari_newsletter_subscriptions:[receipt(R),{book_id:W,user_id:LEGACY,created_at:stamp,share_author_id:null,share_notice_version:null,share_consented_at:null,share_revoked_at:null},receipt(CHANGED),{...receipt(REVOKED),share_revoked_at:stamp},receipt(EXPIRED),receipt(WRONG,B),receipt(PAID),{...receipt(N),book_id:OTHER}],
 parari_author_contact_permissions:[permission(R),permission(LEGACY),permission(CHANGED),permission(EXPIRED),permission(PAID,B)],
 applications:[{id:APP,owner_user_id:A,title:"application",class_event_school_id:null},{id:CLASS,owner_user_id:A,title:"class",class_event_school_id:id(19)}],
 application_entries:[{id:id(20),application_id:APP,user_id:R,status:"confirmed",payment_status:"paid",created_at:stamp,applicant_email:"old@app.invalid",answers:["secret"]},{id:id(21),application_id:APP,user_id:null,status:"cancelled",payment_status:"not_required",created_at:stamp,applicant_email:"guest@app.invalid"},{id:id(22),application_id:CLASS,user_id:N,status:"confirmed",payment_status:"paid",created_at:stamp}],
 commerce_products:[{id:P,owner_user_id:A,name:"book",billing_interval:"one_time"},{id:C,owner_user_id:A,name:"monthly",billing_interval:"monthly"}],
 commerce_purchases:[{id:id(30),product_id:P,owner_user_id:A,buyer_user_id:R,status:"paid",created_at:stamp,completed_at:stamp,buyer_email:"old@sales.invalid"},{id:id(31),product_id:P,owner_user_id:A,buyer_user_id:PAID,status:"refunded",created_at:stamp,completed_at:stamp},{id:id(32),product_id:P,owner_user_id:A,buyer_user_id:N,status:"pending",created_at:stamp},{id:id(33),product_id:P,owner_user_id:B,buyer_user_id:WRONG,status:"paid",created_at:stamp}],
 commerce_subscriptions:[{id:id(40),product_id:C,owner_user_id:A,buyer_user_id:R,status:"ACTIVE",created_at:stamp,last_payment_at:stamp,provider_subscription_id:"contract-one",buyer_email:"tx@sales.invalid"},{id:id(41),product_id:C,owner_user_id:A,buyer_user_id:N,status:"PENDING",created_at:stamp,last_payment_at:null,provider_subscription_id:"never-confirmed"}],
 commerce_entitlements:[{product_id:P,user_id:R,source_purchase_id:id(30),status:"active",starts_at:stamp,expires_at:null},{product_id:P,user_id:PAID,source_purchase_id:id(31),status:"revoked",starts_at:stamp,expires_at:null},{product_id:P,user_id:N,source_purchase_id:id(30),status:"active",starts_at:stamp,expires_at:null},{product_id:C,user_id:R,source_subscription_id:"contract-one",status:"active",starts_at:stamp,expires_at:"2026-12-21T00:00:00Z"}],
};
users.get(CHANGED).email="changed@example.invalid";
let queries=[],authLookups=[],onIdentity=null,afterAudience=null,actor=null;
class Query{
 constructor(table){this.table=table;this.filters=[];this.start=0;this.end=Infinity;this.fields=[];this.count=null;this.orders=[]}
 select(fields,opts){this.fields=fields.split(",");this.count=opts?.count;return this}
 eq(k,v){this.filters.push(r=>r[k]===v);return this}
 in(k,v){this.filters.push(r=>v.includes(r[k]));return this}
 is(k,v){this.filters.push(r=>r[k]===v);return this}
 not(k,op,v){assert.equal(op,"is");this.filters.push(r=>r[k]!==v&&r[k]!==undefined);return this}
 order(k){this.orders.push(k);return this}
 range(a,b){this.start=a;this.end=b;return this}
 run(single=false){
  queries.push(this.table);
  const matching=(tables[this.table]??[]).filter(r=>this.filters.every(f=>f(r))).sort((a,b)=>this.orders.map(k=>String(a[k]).localeCompare(String(b[k]))).find(x=>x)||0);
  const data=matching.slice(this.start,this.end+1).map(row=>Object.fromEntries(this.fields.map(k=>[k,row[k]])));
  return {data:single?data[0]??null:data,count:this.count?matching.length:null,error:null};
 }
 maybeSingle(){return Promise.resolve(this.run(true))}
 then(resolve,reject){return Promise.resolve(this.run()).then(resolve,reject)}
}
const db={from:t=>new Query(t),auth:{admin:{getUserById:async uid=>{authLookups.push(uid);onIdentity?.(uid);return {data:{user:users.get(uid)??null},error:null}}}}};
const news={
 subscriptionTable:"parari_newsletter_subscriptions",
 availableNewsletterBook:async uid=>tables.parari_books.find(b=>b.id===uid)??null,
 newsletterReaderAudience:async (_book,uid)=>{afterAudience?.(uid);return uid===EXPIRED?"public":uid===PAID?"paid":"subscriber"},
};
const imports={"@/lib/billing/supabaseAdmin":{supabaseAdmin:db},"@/lib/parari/newsletter/subscriptionsServer":news,
 "@/lib/parari/newsletter/issues":{isNewsletterBook:s=>s==="newsletter",newsletterAllowsFreeSubscription:()=>true},"@/lib/parari/newsletter/subscribeSsot":{newsletterUuid:/^[0-9a-f-]{36}$/},
 "@/lib/parari/workSubscriptions/offerServer":{subscriptionActor:async t=>t?actor:null},"@/lib/parari/workSubscriptions/links":{WORK_ID:/^[0-9a-f-]{36}$/},"./permissions":policy};
const consent=load("src/lib/parari/customerContacts/newsletterConsentServer.ts",imports);
const service=load("src/lib/parari/customerContacts/relationshipsServer.ts",{...imports,"./newsletterConsentServer":consent,"./relationshipTypes":types});
const {GET}=load("src/app/api/customer-contacts/relationships/route.ts",{"next/server":{NextResponse:{json:(body,opts)=>({body,...opts})}},"@/lib/parari/customerContacts/relationshipsServer":service,"@/lib/parari/customerContacts/relationshipTypes":types});
const req=(kind,sourceId,token="author",extra="")=>({headers:new Headers(token?{authorization:"Bearer "+token}:{}),nextUrl:new URL("https://fixture.invalid/?kind="+kind+"&sourceId="+sourceId+extra)});
const get=async(kind,sourceId)=>{const r=await GET(req(kind,sourceId));assert.equal(r.status,200);assert.equal(r.headers["Cache-Control"],"private, no-store");return r.body};
(async()=>{
 assert.equal((await GET(req("newsletter",W,""))).status,401);assert.equal(queries.length,0);
 actor={...users.get(A),email_confirmed_at:null};assert.equal((await GET(req("newsletter",W))).status,403);assert.equal(queries.length,0);
 actor=users.get(B);assert.equal((await GET(req("newsletter",W))).status,404);assert.deepEqual(queries,["parari_books"]);queries=[];
 assert.equal((await GET(req("application",APP))).status,404);assert.deepEqual(queries,["applications"]);queries=[];
 assert.equal((await GET(req("purchase",P))).status,404);assert.deepEqual(queries,["commerce_products"]);queries=[];
 actor=users.get(A);
 assert.equal((await GET(req("newsletter",W,"author","&offset=1"))).status,400);
 assert.equal((await GET(req("newsletter",W,"author","&format=csv"))).status,400);
 let result=await get("newsletter",W);assert.equal(result.rows.length,2);assert.deepEqual(new Set(result.rows.map(r=>r.readerId)),new Set([R,PAID]));
 assert.equal(result.rows.find(r=>r.readerId===R).marketing,"allowed");assert.equal(result.rows.find(r=>r.readerId===PAID).tier,"paid");assert.equal(result.rows.find(r=>r.readerId===PAID).marketing,"not_allowed");
 assert.ok(!authLookups.includes(LEGACY)&&!authLookups.includes(REVOKED)&&!authLookups.includes(WRONG)&&!authLookups.includes(N));
 assert.doesNotMatch(JSON.stringify(result),/share_email_fingerprint|PAGE_REF|changed@example|consented_at/);
 onIdentity=uid=>{if(uid===R)tables.parari_newsletter_subscriptions.find(r=>r.user_id===R).share_revoked_at=stamp};
 result=await get("newsletter",W);assert.deepEqual(result.rows.map(r=>r.readerId),[PAID]);onIdentity=null;
 tables.parari_newsletter_subscriptions.find(r=>r.user_id===R).share_revoked_at=null;
 afterAudience=uid=>{if(uid===R)tables.parari_author_contact_permissions.find(r=>r.reader_id===R).state="revoked"};
 result=await get("newsletter",W);assert.equal(result.rows.find(r=>r.readerId===R).marketing,"not_allowed");afterAudience=null;
 onIdentity=()=>{tables.parari_books[0].owner=B};assert.equal((await GET(req("newsletter",W))).status,404);onIdentity=null;tables.parari_books[0].owner=A;
 authLookups=[];result=await get("application",APP);assert.equal(result.rows.length,2);assert.equal(result.rows.find(r=>r.recordId===id(21)).readerId,null);assert.equal(result.rows[0].contactPurpose,"application_only");assert.doesNotMatch(JSON.stringify(result),/guest@app|old@app|answers|secret|marketing/);
 assert.equal((await GET(req("application",CLASS))).status,404);
 result=await get("purchase",P);assert.equal(result.rows.length,2);assert.equal(result.rows.find(r=>r.readerId===R).entitlementActive,true);assert.equal(result.rows.find(r=>r.readerId===PAID).entitlementActive,false);assert.doesNotMatch(JSON.stringify(result),/old@sales|pending|marketing/);
 result=await get("contract",C);assert.equal(result.rows.length,1);assert.equal(result.rows[0].entitlementActive,false);assert.equal(result.rows[0].readerId,R);assert.doesNotMatch(JSON.stringify(result),/tx@sales|contract-one|marketing/);
 assert.equal(authLookups.length,0,"no current email lookups for transaction data");
 assert.equal((await GET(req("application",APP,"author","&authorId="+B))).status,200);
 console.log("PASS: owner-scoped newsletter / application / purchase / contract projections, no inferred consent, account/email change and revocation, paid/expired access, independent historical records, no guest merge or transaction email disclosure, no CSV, no mutation.");
})().catch(e=>{console.error(e);process.exitCode=1});
