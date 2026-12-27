// Pure policy + actual server/API adapters, mocked Auth/DB, no real emails.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const root=path.resolve(__dirname,"..");
let ts;try{ts=require("typescript")}catch{}
function load(file,imports={}){
 const source=fs.readFileSync(path.join(root,file),"utf8");let output;
 if(ts){
  const r=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);output=r.outputText;
 }else{
  output=require("node:module").stripTypeScriptTypes(source,{mode:"transform"});
  const names=[...output.matchAll(/export (?:async )?(?:function|const) (\w+)/g)].map(m=>m[1]);
  output=output.replace(/import ["']server-only["'];?/g,"").replace(/import\s+(\{[\s\S]*?\})\s+from\s+["']([^"']+)["'];?/g,(_,n,k)=>`const ${n.replace(/\bas\b/g,":")}=require(${JSON.stringify(k)});`).replace(/export (?=(?:async )?(?:function|const) )/g,"");
  output+="\nObject.assign(exports,{"+names.join(",")+"});";
 }
 const m={exports:{}};new Function("require","module","exports",output)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:require(name),m,m.exports);return m.exports;
}
const policy=load("src/lib/parari/customerContacts/permissions.ts");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),A=id(1),B=id(2),R=id(3),W=id(4),X=id(5);
const reader={id:R,email:"reader@example.invalid",email_confirmed_at:"2026-12-26T00:00:00Z"},fp=policy.verifiedEmailFingerprint(reader);
assert.equal(fp,crypto.createHash("sha256").update(JSON.stringify([R,reader.email,reader.email_confirmed_at])).digest("hex"),"legacy fingerprint exact");
const workVersion=policy.WORK_EMAIL_SHARE_NOTICE_VERSION,newsVersion=policy.NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,marketingVersion=policy.AUTHOR_EMAIL_MARKETING_NOTICE_VERSION;
const workReceipt={reader_id:R,author_id:A,state:"active",email_fingerprint:fp,share_notice_version:workVersion};
const marketing={reader_id:R,author_id:A,state:"granted",email_fingerprint:fp,notice_version:marketingVersion,channel:"email",purpose:"marketing"};
assert.deepEqual(policy.relationshipEmailPermissions(A,reader,true,workReceipt,workVersion,marketing),{share:true,promote:true});
for(const [owner,user,active,receipt,version,mkt] of [
 [B,reader,true,workReceipt,workVersion,marketing],[A,reader,false,workReceipt,workVersion,marketing],
 [A,{...reader,email:"new@example.invalid"},true,workReceipt,workVersion,marketing],
 [A,{...reader,email_confirmed_at:"reconfirmed"},true,workReceipt,workVersion,marketing],
 [A,{...reader,is_anonymous:true},true,workReceipt,workVersion,marketing],[A,reader,true,null,workVersion,marketing],
 [A,reader,true,workReceipt,newsVersion,marketing],[A,reader,true,{...workReceipt,reader_id:X},workVersion,marketing],
 [A,reader,true,{...workReceipt,state:"cancelled"},workVersion,marketing],
])assert.deepEqual(policy.relationshipEmailPermissions(owner,user,active,receipt,version,mkt),{share:false,promote:false});
for(const m of [null,{...marketing,state:"revoked"},{...marketing,author_id:B},{...marketing,notice_version:"future"},{...marketing,channel:"LINE"}])
 assert.deepEqual(policy.relationshipEmailPermissions(A,reader,true,workReceipt,workVersion,m),{share:true,promote:false});

const calls=[];let actor=reader,book={id:W,owner:A,title:"QA newsletter",content:"newsletter"},audience="subscriber",receipt=null,currentMarketing=marketing;
const admin={from(table){
  const filters={};const q={select(){return this},eq(k,v){filters[k]=v;return this},maybeSingle:async()=>{
   calls.push(["read",table,filters]);
   if(table==="profiles")return {data:{display_name:"QA author"},error:null};
   if(table==="parari_newsletter_subscriptions"){assert.equal(filters.user_id,actor.id);return {data:receipt,error:null}}
   if(table==="parari_author_contact_permissions"){assert.equal(filters.author_id,book.owner);assert.equal(filters.reader_id,actor.id);return {data:currentMarketing,error:null}}
   throw Error("unexpected table");
  }};return q;
 },rpc:async(name,args)=>{calls.push(["rpc",name,args]);return {data:args.p_action==="revoke"?"revoked":"saved",error:null}}};
const server=load("src/lib/parari/customerContacts/newsletterConsentServer.ts",{
 "@/lib/billing/supabaseAdmin":{supabaseAdmin:admin},"@/lib/parari/newsletter/subscriptionsServer":{availableNewsletterBook:async()=>book,newsletterReaderAudience:async()=>audience,subscriptionTable:"parari_newsletter_subscriptions"},
 "@/lib/parari/newsletter/issues":{isNewsletterBook:()=>true,newsletterAllowsFreeSubscription:()=>true},
 "@/lib/parari/newsletter/subscribeSsot":{newsletterUuid:/^[0-9a-f-]{36}$/},
 "@/lib/parari/workSubscriptions/offerServer":{subscriptionActor:async token=>token&&!actor?.is_anonymous?actor:null},"./permissions":policy
});
const route=load("src/app/api/newsletter/contact-consent/route.ts",{"next/server":{NextResponse:{json:(body,opts)=>({body,...opts})}},"@/lib/parari/customerContacts/newsletterConsentServer":server});
const req=(body,token=true)=>({headers:new Headers(token?{authorization:"Bearer test"}:{}),nextUrl:new URL("https://reader.invalid/?bookId="+W),json:async()=>body});
const input={action:"grant",bookId:W,expectedAuthorId:A,expectedEmail:reader.email,confirmed:true,shareEmail:true,shareNoticeVersion:newsVersion,marketingOptIn:false};
const rpcCalls=()=>calls.filter(c=>c[0]==="rpc");
(async()=>{
 assert.equal((await route.GET(req(null,false))).status,401);
 let result=await route.GET(req(null));assert.equal(result.status,200);assert.equal(result.body.offer.share,false);assert.equal(result.body.offer.marketingGranted,true);
 assert.equal(result.headers["Cache-Control"],"private, no-store");assert.ok(!JSON.stringify(result.body).includes(fp));assert.equal(rpcCalls().length,0);
 for(const bad of [{...input,confirmed:false},{...input,shareEmail:false},{...input,shareNoticeVersion:"old"},{...input,marketingOptIn:true},{...input,expectedAuthorId:B},{...input,expectedEmail:"stale@example.invalid"}]){
  assert.ok((await route.POST(req(bad))).status>=400);assert.equal(rpcCalls().length,0);
 }
 actor={...reader,email_confirmed_at:null};assert.equal((await route.POST(req(input))).status,403);assert.equal(rpcCalls().length,0);actor=reader;
 actor={...reader,is_anonymous:true};assert.equal((await route.POST(req(input))).status,401);actor=reader;
 audience="public";assert.equal((await route.POST(req(input))).status,409);audience="subscriber";
 assert.equal((await route.POST(req({...input,action:"join",readerId:X}))).status,200);
 let args=rpcCalls().at(-1)[2];assert.equal(args.p_reader_id,R);assert.equal(args.p_expected_author_id,A);assert.equal(args.p_marketing_opt_in,false);
 assert.equal(args.p_email_fingerprint,fp);
 receipt={user_id:R,share_author_id:A,share_notice_version:newsVersion,share_email_fingerprint:fp,share_consented_at:"now",share_revoked_at:null};
 result=await route.GET(req(null));assert.equal(result.body.offer.share,true);assert.equal(result.body.offer.promote,true);
 assert.equal(server.newsletterContactPermissions(A,reader,false,receipt,marketing).share,false);
 book={...book,owner:B};result=await route.GET(req(null));assert.equal(result.body.offer.share,false);assert.equal(result.body.offer.canRevoke,true);
 actor={...reader,email_confirmed_at:null};
 assert.equal((await route.POST(req({action:"revoke",bookId:W,confirmed:true,readerId:X}))).status,200);
 args=rpcCalls().at(-1)[2];assert.equal(args.p_reader_id,R);assert.equal(args.p_marketing_opt_in,false);assert.equal(args.p_expected_author_id,null);
 console.log("PASS: customer contact common permission, exact legacy fingerprint, independent author grant, old/no consent, current owner & verified email, explicit reader-only newsletter API, no GET mutation, opt-out after change.");
})().catch(e=>{console.error(e);process.exitCode=1});
