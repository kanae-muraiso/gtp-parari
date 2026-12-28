// Actual server projection/route code and shared permission predicate; fake
// Auth and query transport, no external calls, no real subscriber information.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.resolve(__dirname,"..");
function load(file,imports={}){
 const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});
 assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:name.startsWith("@/")?{}:require(name),m,m.exports);return m.exports;
}
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const A=id(1),B=id(2),W=id(3),V=id(4),R=id(5),N=id(6),C=id(7),D=id(8),X=id(9),S=id(10),Y=id(11),G=id(12);
const ts0="2026-12-25T12:00:00Z",ts1="2026-12-25T13:00:00Z",notice="work-subscription-v1";
const users=new Map([A,B,R,N,C,D,X,S,Y,G].map((user,i)=>[user,{id:user,email:"u"+i+"@example.invalid",email_confirmed_at:ts0}]));
users.get(G).is_anonymous=true;
const tokens=new Map([["author",A],["other",B],["reader",R],["guest",G],["mismatch",C],["no-consent",N]]);
const tables={
 parari_books:[{id:W,owner:A,title:"Author work",is_deleted:false},{id:V,owner:B,title:"Other work",is_deleted:false}],
 parari_work_subscription_policies:[{work_id:W,author_id:A,mode:"subscriber_only",enabled:true},{work_id:V,author_id:B,mode:"public_opt_in",enabled:true}],
 parari_work_free_subscriptions:[],parari_author_contact_permissions:[],
 profiles:[{user_id:A,display_name:"Author A"},{user_id:B,display_name:"Author B"}]};
const getByIdCalls=[],rpcCalls=[];
let authFailure=false,duringAuth=null,duringPermissions=null,forceCount=null;
class Query{
 constructor(table){this.table=table;this.rows=tables[table];this.filters=[];this.sort=[];this.start=0;this.end=Infinity;this.count=false;}
 select(fields,opts){this.fields=fields.split(",");this.count=opts?.count==="exact";return this;}
 eq(k,v){this.filters.push(row=>row[k]===v);return this;}
 in(k,v){this.filters.push(row=>v.includes(row[k]));return this;}
 order(k,opts){this.sort.push([k,opts?.ascending!==false]);return this;}
 range(a,b){this.start=a;this.end=b;return this;}
 result(single=false){
  if(this.table==="parari_author_contact_permissions"&&duringPermissions){const fn=duringPermissions;duringPermissions=null;fn();}
  let rows=this.rows.filter(x=>this.filters.every(f=>f(x)));
  rows.sort((a,b)=>{for(const [key,asc] of this.sort){if(a[key]!==b[key])return (a[key]>b[key]?1:-1)*(asc?1:-1);}return 0;});
  const count=this.count?(forceCount??rows.length):null;
  rows=rows.slice(this.start,this.end+1).map(row=>Object.fromEntries(this.fields.map(k=>[k,row[k]])));
  return {data:single?rows[0]??null:rows,error:null,count};
 }
 maybeSingle(){return Promise.resolve(this.result(true));}
 then(resolve,reject){return Promise.resolve().then(()=>this.result()).then(resolve,reject);}
}
const admin={from:name=>new Query(name),auth:{getUser:async t=>({data:{user:users.get(tokens.get(t))??null},error:null}),admin:{getUserById:async reader=>{
 getByIdCalls.push(reader);if(duringAuth){const fn=duringAuth;duringAuth=null;fn();}
 if(authFailure)return {data:{user:null},error:{status:503,code:"unavailable"}};
 return {data:{user:users.get(reader)??null},error:users.has(reader)?null:{status:404}};
}}},rpc:async(name,input)=>{rpcCalls.push([name,input]);return {data:true,error:null}}};
const contacts=load("src/lib/parari/customerContacts/permissions.ts");
const common={"@/lib/billing/supabaseAdmin":{supabaseAdmin:admin},"@/lib/parari/customerContacts/permissions":contacts,"./enrollmentPolicy":load("src/lib/parari/workSubscriptions/enrollmentPolicy.ts")};
const server=load("src/lib/parari/workSubscriptions/server.ts",common);
const {verifiedEmailFingerprint:fp}=server;
const actor=load("src/lib/parari/workSubscriptions/offerServer.ts",{...common,"./server":server,"./policyStore":{},"./links":{WORK_ID:/^[0-9a-f-]{36}$/}});
const policy=load("src/lib/parari/workSubscriptions/policyStore.ts",common);
const locale=load("src/lib/parari/i18n/locale.ts");
const auth={safeAuthReturnTo:x=>x};
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":auth,"@/lib/parari/i18n/locale":locale});
const config=load("src/lib/parari/workSubscriptions/managementConfig.ts");
const management=load("src/lib/parari/workSubscriptions/managementServer.ts",{...common,"./offerServer":actor,"./server":server,"./policyStore":policy,"./links":links,"./managementConfig":config});
const csv=load("src/lib/parari/workSubscriptions/subscriberCsv.ts");
const {workSubscriberCopy}=load("src/lib/parari/workSubscriptions/managementCopy.ts",{"./managementConfig":config});
for(const l of locale.UI_LOCALES){const c=workSubscriberCopy(l.code);assert.equal(Object.keys(c).length,34);assert.ok(Object.values(c).every(s=>typeof s==="string"&&s.trim()));}
const receipt=(reader,author=A,work=W,state="active",fingerprint=fp(users.get(reader)))=>({work_id:work,reader_id:reader,author_id:author,state,registered_at:ts0,share_notice_version:notice,email_fingerprint:fingerprint});
const marketing=(reader,author=A,state="granted",fingerprint=fp(users.get(reader)))=>({reader_id:reader,author_id:author,state,channel:"email",purpose:"marketing",notice_version:notice,email_fingerprint:fingerprint,changed_at:ts1});
tables.parari_work_free_subscriptions.push(receipt(R),receipt(N),receipt(C,A,W,"active","old-email"),receipt(D),receipt(X,A,W,"cancelled"),receipt(S,B,V),receipt(Y,B,W)); // stale previous-owner receipt
tables.parari_author_contact_permissions.push(marketing(R),marketing(C,A,"granted","old-email"),marketing(D,A,"revoked"),marketing(X),marketing(S,B),marketing(Y,B));
class Res{constructor(text,init){this.text=text;Object.assign(this,init);}static json(body,init){return {body,...init};}}
const route=load("src/app/api/works/subscribers/route.ts",{"next/server":{NextResponse:Res},"@/lib/parari/workSubscriptions/managementServer":management,"@/lib/parari/workSubscriptions/subscriberCsv":csv});
const combined=load("src/lib/parari/workSubscriptions/readerCombinedPreferences.ts",{...common,"./offerServer":actor,"./managementServer":management,"./managementConfig":config,"@/lib/parari/customerContacts/readerNewsletterPreferences":{readerNewsletterPreferences:async()=>({scope:"newsletter",rows:[{bookId:V,authorId:A,title:"Newsletter",authorName:"Author",registeredAt:ts0,shareValid:true,paid:false,subscribed:true}],total:1,offset:0})}});
const grant=load("src/lib/parari/workSubscriptions/readerMarketingGrant.ts",{...common,"./offerServer":{...actor,subscriptionOffer:async()=>({authorId:A,active:true,alreadySubscribed:true,email:users.get(R).email})},"./server":{isOrdinarySubscriptionSource:()=>true},"./links":links,"@/lib/parari/customerContacts/newsletterConsentServer":{newsletterConsentOffer:async()=>({status:"ok",offer:{available:true,authorId:A,subscribed:true,share:true,canGrant:true,email:users.get(R).email}})}});
const prefs=load("src/app/api/works/subscription-preferences/route.ts",{"@/lib/parari/workSubscriptions/readerCombinedPreferences":combined,"@/lib/parari/workSubscriptions/readerMarketingGrant":grant,"@/lib/parari/customerContacts/readerNewsletterPreferences":{readerNewsletterPreferences:async()=>{throw Error("unknown scope in legacy fixture")}},"next/server":{NextResponse:Res},"@/lib/parari/workSubscriptions/managementServer":management,"@/lib/parari/workSubscriptions/offerServer":actor,"@/lib/parari/workSubscriptions/server":server,"@/lib/parari/workSubscriptions/links":links});
const request=(token,query="",body=null)=>({headers:new Headers(token?{authorization:"Bearer "+token}:{}),nextUrl:new URL("https://example.invalid/?"+query),json:async()=>body});
(async()=>{
 let r=await route.GET(request(null,"workId="+W));assert.equal(r.status,401);
 r=await route.GET(request("guest","workId="+W));assert.equal(r.status,401);
 r=await route.GET(request("other","workId="+W));assert.equal(r.status,404);assert.deepEqual(getByIdCalls,[]);
 r=await route.GET(request("author","workId="+W));assert.equal(r.status,200);
 assert.equal(r.body.total,4);assert.equal(r.body.rows.length,4);
 assert.deepEqual(r.body.rows.map(x=>x.marketing),["allowed","not_allowed","recheck","not_allowed"]);
 assert.equal(r.body.rows[2].email,null);
 assert.ok(!JSON.stringify(r.body).includes("old-email"));assert.ok(!JSON.stringify(r.body).includes(X));assert.ok(!JSON.stringify(r.body).includes(Y));assert.ok(!getByIdCalls.includes(S));assert.ok(!getByIdCalls.includes(Y));
 assert.equal(r.headers["Cache-Control"],"private, no-store");
 getByIdCalls.length=0;
 r=await route.GET(request("author","workId="+W+"&format=csv"));assert.equal(r.status,200);assert.match(r.headers["Content-Type"],/^text\/csv/);assert.match(r.text,/u2@example\.invalid/);assert.ok(!r.text.includes("u3@example.invalid"));assert.ok(!r.text.includes("u4@example.invalid"));assert.ok(!r.text.includes("u5@example.invalid"));assert.ok(!r.text.includes("u6@example.invalid"));
 assert.deepEqual(getByIdCalls,[R,C]); // no lookups for nonconsenting or revoked
 assert.ok(!r.text.includes("email_fingerprint"));
 assert.equal(csv.safeCsvCell("=A1"),"\"'=A1\"");assert.equal(csv.safeCsvCell("+name@example.invalid"),"\"'+name@example.invalid\"");assert.equal(csv.safeCsvCell("a\"b"),"\"a\"\"b\"");
 forceCount=config.MAX_SUBSCRIBER_EXPORT+1;r=await route.GET(request("author","workId="+W+"&format=csv"));assert.equal(r.status,422);forceCount=null;
 authFailure=true;r=await route.GET(request("author","workId="+W+"&format=csv"));assert.equal(r.status,503);authFailure=false;
 duringAuth=()=>{tables.parari_author_contact_permissions[0].state="revoked";};
 r=await route.GET(request("author","workId="+W+"&format=csv"));assert.equal(r.status,200);assert.ok(!r.text.includes("u2@example.invalid"),"withdrawal during export");
 tables.parari_author_contact_permissions[0].state="granted";
 duringAuth=()=>{tables.parari_work_free_subscriptions[0].state="cancelled";};
 r=await route.GET(request("author","workId="+W+"&format=csv"));assert.ok(!r.text.includes("u2@example.invalid"),"cancellation during export");tables.parari_work_free_subscriptions[0].state="active";
 duringAuth=()=>{tables.parari_books[0].owner=B;};
 r=await route.GET(request("author","workId="+W+"&format=csv"));assert.equal(r.status,404,"owner transfer during export");tables.parari_books[0].owner=A;
 const prefsWorks=await prefs.GET(request("reader","scope=works"));assert.equal(prefsWorks.status,200);assert.equal(prefsWorks.body.rows.length,1);assert.equal(prefsWorks.body.rows[0].workId,W);
 let both=await prefs.GET(request("reader","scope=combined"));assert.equal(both.status,200);assert.equal(both.body.rows.length,2);assert.ok(both.body.rows.every(row=>row.marketingGranted));assert.doesNotMatch(JSON.stringify(both.body),/email_fingerprint/);
 let m=await prefs.GET(request("reader","scope=marketing"));assert.equal(m.body.rows[0].authorId,A);assert.equal(m.body.rows[0].valid,true);assert.ok(!JSON.stringify(m.body).includes("email_fingerprint"));
 const stale=await prefs.GET(request("mismatch","scope=marketing"));assert.equal(stale.body.rows[0].valid,false);
 tables.parari_work_free_subscriptions[0].state="cancelled";m=await prefs.GET(request("reader","scope=marketing"));assert.equal(m.body.rows.length,1,"last cancellation does not prevent withdrawal");
 assert.equal(rpcCalls.length,0,"no GET writes");
 assert.equal((await prefs.POST(request("reader","",{action:"revoke_marketing",authorId:A,confirmed:false}))).status,400);
 assert.equal((await prefs.POST(request("guest","",{action:"revoke_marketing",authorId:A,confirmed:true}))).status,401);
 assert.equal((await prefs.POST(request("reader","",{action:"revoke_marketing",authorId:A,readerId:N,confirmed:true}))).status,200);
 assert.deepEqual(rpcCalls.at(-1),["parari_revoke_work_marketing",{p_author_id:A,p_reader_id:R}]);
 assert.equal((await prefs.POST(request("reader","",{action:"cancel_work",workId:W,readerId:N,confirmed:true}))).status,200);
 assert.deepEqual(rpcCalls.at(-1),["parari_cancel_work_subscription",{p_work_id:W,p_reader_id:R}]);
 assert.equal((await prefs.POST(request("reader","",{action:"grant_marketing",kind:"work",workId:W,authorId:B,confirmed:true}))).status,409);
 assert.equal((await prefs.POST(request("reader","",{action:"grant_marketing",kind:"work",workId:W,authorId:A,confirmed:false}))).status,400);
 assert.equal((await prefs.POST(request("reader","",{action:"grant_marketing",kind:"work",workId:W,authorId:A,confirmed:true}))).status,200);
 assert.equal(rpcCalls.at(-1)[0],"parari_grant_subscription_marketing");assert.equal(rpcCalls.at(-1)[1].p_reader_id,R);
 assert.equal((await prefs.POST(request("reader","",{action:"grant_marketing",kind:"newsletter",workId:W,authorId:A,confirmed:true}))).status,200);
 assert.equal(rpcCalls.at(-1)[1].p_kind,"newsletter");
 console.log("STEP 4 server passed: current owner, active receipt, verified Auth fingerprint, stale consent/withdrawal/cancellation/transfer, scoped lookups, no-cache, marketing-only CSV, formula escaping, 10 locales, independent reader opt-out.");
})().catch(e=>{console.error(e);process.exitCode=1;});
