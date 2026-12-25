// STEP 3 pure-link and API boundary regression, no network/database.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.resolve(__dirname,"..");
function load(file,imports={}){
 const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});
 assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);return m.exports;
}
const locale=load("src/lib/parari/i18n/locale.ts"),auth=load("src/lib/parari/auth/returnTo.ts");
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":auth,"@/lib/parari/i18n/locale":locale});
const {workSubscriptionCopy}=load("src/lib/parari/workSubscriptions/copy.ts");
const id="00000000-0000-4000-8000-000000000024",origin="/p/other?contentLang=fr#chapter-3";
for(const {code} of locale.UI_LOCALES){
 const copy=workSubscriptionCopy(code);
 assert.equal(Object.keys(copy).length,31);
 assert.ok(Object.values(copy).every(v=>typeof v==="string"&&v.trim()));
 for(const action of ["register","subscribe","continue"]){
  const href=links.registrationHref(action,id),u=new URL(links.registrationLinkInContext(href,origin,code),"https://parari.invalid");
  assert.equal(links.registrationLink(href).action,action);
  assert.equal(u.searchParams.get("returnTo"),origin);
  assert.equal(u.searchParams.get("lang"),code);
  const login=new URL(links.registrationLoginHref(u.pathname+u.search,code),"https://parari.invalid");
  assert.equal(login.searchParams.get("returnTo"),u.pathname+u.search);
  assert.equal(login.searchParams.get("reauth"),"1","guest/stale sessions cannot bypass fresh registration login");
 }
 assert.equal(links.registrationResultHref("subscribe",id,origin,code),"/p/other?contentLang=fr&lang="+code+"#chapter-3");
 assert.equal(links.registrationResultHref("continue",id,origin,code),"/p/"+id+"?contentLang=fr&lang="+code);
}
for(const bad of ["//external.test","https://external.test","/%2fexternal.test","/%61pi/test","/%6aoin/test","/auth/callback","/login","/api/test","/join/work/test"]){
 assert.equal(links.safeRegistrationOrigin(bad),"/mypage");
}
assert.equal(links.registrationLink("/example"),null);
assert.equal(links.registrationLink("https://external.test/join/parari-registration"),null);
assert.equal(links.registrationHref("subscribe","bad"),null);
const calls=[];
const server={registerWorkSubscription:async(token,body)=>{calls.push(["register",token,body]);return body.shareEmail===true&&typeof body.marketingOptIn==="boolean"?"registered":"invalid_confirmation";},cancelWorkSubscription:async()=>{calls.push(["cancel"]);return true;}};
const offer={workId:id,title:"Synthetic title",authorId:id,authorName:"Synthetic author"};
const offerServer={subscriptionOffer:async()=>offer,authorSubscriptionChoices:async()=>({choices:[],more:false}),authorSubscriptionSettings:async()=>({status:"ok",settings:{id,title:"title",visibility:"private",mode:null,enabled:false,eligible:true,digest:"do not expose",actorId:id,policyAuthor:id}}),updateAuthorSubscriptionSettings:async()=>{calls.push(["settings"]);return "saved";}};
const next={NextResponse:{json:(data,opts)=>({data,...opts})}};
const reader=load("src/app/api/works/subscription/route.ts",{"next/server":next,"@/lib/parari/workSubscriptions/offerServer":offerServer,"@/lib/parari/workSubscriptions/server":server});
const writer=load("src/app/api/works/subscription-policy/route.ts",{"next/server":next,"@/lib/parari/workSubscriptions/offerServer":offerServer});
const req=(body,token=true)=>({headers:new Headers(token?{authorization:"Bearer test"}:{}),nextUrl:new URL("https://parari.invalid/?workId="+id),json:async()=>body});
(async()=>{
 assert.equal((await reader.GET(req(null,false))).status,200);
 assert.equal(calls.length,0,"GET never registers");
 assert.equal((await reader.POST(req({action:"register"},false))).status,401);
 assert.equal((await reader.POST(req({action:"invalid"}))).status,400);
 assert.equal((await reader.POST(req({action:"register",shareEmail:false,marketingOptIn:false}))).status,400);
 assert.equal((await reader.POST(req({action:"register",shareEmail:true,marketingOptIn:false}))).status,200);
 assert.equal(calls.at(-1)[2].marketingOptIn,false);
 assert.equal((await reader.POST(req({action:"cancel",confirmed:false}))).status,409);
 assert.equal((await reader.POST(req({action:"cancel",confirmed:true}))).status,200);
 const settings=await writer.GET(req(null));assert.equal(settings.status,200);assert.equal(settings.headers["Cache-Control"],"private, no-store");
 assert.equal(settings.data.settings.digest,undefined);assert.equal(settings.data.settings.actorId,undefined);
 assert.equal((await writer.POST(req({workId:id}))).status,200);
 console.log("STEP 3 links and API boundary passed: 3 actions × 10 languages, preserved origin/query/hash, safe return targets, read-only GET, explicit POST and safe settings DTO.");
})().catch(e=>{console.error(e);process.exitCode=1});
