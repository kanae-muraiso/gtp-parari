// STEP 2: actual route implementation with mocked Auth/PostgREST and reader
// compiler. Separate PostgreSQL script verifies the RPC and RLS.
const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs"),Module=require("node:module"),ts=require("typescript");
const root=path.join(__dirname,".."),A="00000000-0000-4000-8000-000000000021",R="00000000-0000-4000-8000-000000000022",W="00000000-0000-4000-8000-000000000024";
const work={id:W,title:"Synthetic",owner:A,content:"[PAGE]\ntitle: Protected synthetic\n\n[TEXT]\nSECRET_TEST_BODY",visibility:"private",is_public:false,is_deleted:false,expires_at:null,application_enabled:false};
let row=work,policy={work_id:W,author_id:A,mode:"subscriber_only",enabled:true},granted=false,policyError=false,compilerCalls=0;
const query=(table)=>{
 const result=()=>table==="parari_books"?row:table==="parari_work_subscription_policies"?policy:null;
 const error=()=>table==="parari_work_subscription_policies"&&policyError?new Error("policy unavailable"):null;
 const o={select:()=>o,eq:()=>o,or:()=>o,in:()=>o,lte:()=>o,limit:()=>o,maybeSingle:async()=>({data:result(),error:error()}),
 then:(resolve)=>Promise.resolve({data:result()?[result()]:[],error:error()}).then(resolve)};
 return o;
};
const admin={from:query,auth:{getUser:async token=>({data:{user:token==="reader-token"?{id:R}:token==="owner-token"?{id:A}:null}})},
 rpc:async(name,args)=>{assert.equal(name,"parari_work_subscription_reader_grant");assert.equal(args.p_reader_id,R);return {data:granted,error:null}}};
const compiled={reader:{document:{format:"book",book:{}}},missingPageIds:[],error:false};
const mocks={
 "server-only":{},
 "next/server":{NextResponse:{json:(data,options={})=>({data,status:options.status??200,headers:options.headers??{}})}},
 "@/lib/billing/supabaseAdmin":{supabaseAdmin:admin},
 "@/lib/parari/workSubscriptions/server":{isOrdinarySubscriptionSource:()=>true},
 "./server":{isOrdinarySubscriptionSource:()=>true},
 "@/lib/parari/reader/compileAuthorizedWork":{compileAuthorizedWork:async()=>{compilerCalls++;return compiled}},
 "@/lib/parari/i18n/buildSavedPageTranslationManifest":{},
 "@/lib/parari/i18n/pageTranslationSource":{},
 "@/lib/parari/i18n/pageTranslationSsot":{},
 "@/lib/parari/i18n/pageContentLocale":{},
 "@/lib/parari/i18n/pageTranslationFields":{},
 "@/lib/parari/i18n/locale":{},
 "@/lib/parari/i18n/pageViewerLanguage":{},
 "@/lib/parari/ssot-v2/panelAudience":{},
 "@/lib/parari/ssot-v2/parseBlocks":{},
 "@/components/parari/panels/shared/metaFields":{},
};
const oldLoad=Module._load,oldTs=require.extensions[".ts"];
Module._load=function(request,parent,isMain){
 if(Object.hasOwn(mocks,request))return mocks[request];
 if(request.startsWith("@/"))request=path.join(root,"src",request.slice(2));
 return oldLoad.call(this,request,parent,isMain);
};
require.extensions[".ts"]=(mod,file)=>{
 const result=ts.transpileModule(fs.readFileSync(file,"utf8"),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},reportDiagnostics:true});
 assert.equal(result.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error).length??0,0,file);
 mod._compile(result.outputText,file);
};
const request=(kind,token)=>({nextUrl:new URL("https://test.invalid/?"+(kind==="share"?"id":"workId")+"="+W),headers:{get:key=>key==="authorization"&&token?"Bearer "+token:null}});
(async()=>{
 const share=require("../src/app/api/works/share-read/route.ts"),book=require("../src/app/api/works/book-resolve/route.ts");
 const access=require("../src/lib/parari/workSubscriptions/accessServer.ts");
 for(const [kind,route] of [["share",share],["book",book]]){
  compilerCalls=0;granted=false;
  let res=await route.GET(request(kind));assert.equal(res.status,403);assert.equal(res.data.subscriptionRequired,true);assert.equal(compilerCalls,0);
  res=await route.GET(request(kind,"reader-token"));assert.equal(res.status,403);assert.equal(compilerCalls,0);
  granted=true;res=await route.GET(request(kind,"reader-token"));assert.equal(res.status,200);assert.equal(compilerCalls,1);
  assert.ok(!JSON.stringify(res.data).includes("SECRET_TEST_BODY"));assert.ok(!JSON.stringify(res.data).includes(work.content));
  assert.equal(res.headers["Cache-Control"],"private, no-store");
  if(kind==="share")assert.equal(res.data.book.content,null);
  granted=false;res=await route.GET(request(kind,"reader-token"));assert.equal(res.status,403);assert.equal(compilerCalls,1);
  res=await route.GET(request(kind,"owner-token"));assert.equal(res.status,200);assert.equal(compilerCalls,2);
  policy={...policy,enabled:false};res=await route.GET(request(kind,"reader-token"));assert.ok(res.status>=400);assert.equal(compilerCalls,2);
  policy={...policy,enabled:true,author_id:R};res=await route.GET(request(kind,"reader-token"));assert.ok(res.status>=400);assert.equal(compilerCalls,2);
  policy={work_id:W,author_id:A,mode:"subscriber_only",enabled:true};
  policyError=true;res=await route.GET(request(kind,"reader-token"));assert.ok(res.status>=400);assert.equal(compilerCalls,2);policyError=false;
  policy=null;row={...work,visibility:"public",is_public:true};res=await route.GET(request(kind));assert.equal(res.status,200);assert.equal(compilerCalls,3);
  policy={work_id:W,author_id:A,mode:"subscriber_only",enabled:true};row=work;
 }
 // Known alternate body paths must retain a guard before emitting source.
 const source=file=>fs.readFileSync(path.join(root,file),"utf8");
 const shelf=source("src/app/api/my-shelf/route.ts");
 assert.match(shelf,/subscriptionProtectedIds\.has\(book\.id\) && book\.owner!==userId/);
 const delivery=source("src/app/api/application/delivery/work/route.ts");
 assert.ok(delivery.indexOf("protectedSubscriptionWorkIds([work.id])")<delivery.indexOf("content:\n          work.content"));
 const compiler=source("src/lib/parari/reader/compileAuthorizedWork.ts");
 assert.match(compiler,/subscriptionReaderDecision\(work,userId\)/);assert.match(compiler,/protectedSubscriptionWorkIds\(uniqueIds\)/);
 assert.equal(await access.subscriptionReaderDecision(work,null),"locked");
 console.log("STEP 2 reader contracts passed: direct and reference API lock/grant, cancellation, owner, ordinary public, stale/disabled policy, lookup failure, no SSOT in response.");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{Module._load=oldLoad;if(oldTs)require.extensions[".ts"]=oldTs;else delete require.extensions[".ts"]});
