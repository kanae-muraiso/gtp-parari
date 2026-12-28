// 2026-12-26 JST | STEP 1 server contract. Actual current SSOT helpers,
// fake Auth/DB/sale adapters. No live credentials or external writes.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
const root=path.join(__dirname,"..");
const A="00000000-0000-4000-8000-000000000001", R="00000000-0000-4000-8000-000000000003",
 W="00000000-0000-4000-8000-000000000004";
const work={id:W,owner:A,content:"[PAGE]\ntitle: Example\n\n[TEXT]\nHello",visibility:"private",is_public:false,is_deleted:false,application_enabled:false,expires_at:null};
const user={id:R,email:"test@example.invalid",email_confirmed_at:"2026-12-01T00:00:00Z",is_anonymous:false};
let actor=user, row=work, policy={author_id:A,mode:"subscriber_only",enabled:true}, prior=null, sale=false, calls=[];
const admin={
 auth:{getUser:async token=>({data:{user:token==="test-token"?actor:null},error:null})},
 from(table){
   const tableData=()=>table==="parari_books"?row:table==="parari_work_subscription_policies"?policy:table==="parari_work_free_subscriptions"?prior:table==="profiles"?{display_name:"Author"}:null;
   const query={
     select(){return query;},eq(){return query;},order(){return query;},in(){return query;},
     async maybeSingle(){return {data:tableData(),error:null};},
     async range(){return {data:policy?[{...policy,work_id:W}]:[],error:null};},
     then(resolve){return Promise.resolve({data:row?[row]:[],error:null}).then(resolve);}
   };return query;
 },
 async rpc(name,args){calls.push({name,args});return {data:true,error:null};}
};
const originalLoad=Module._load, originalTs=require.extensions[".ts"];
Module._load=function(request,parent,isMain){
 if(request==="server-only")return {};
 if(request==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:admin};
 if(request==="@/lib/parari/sales/server")return {protectedSaleWorkIds:async()=>new Set(sale?[W]:[])};
 if(request.startsWith("@/"))request=path.join(root,"src",request.slice(2));
 return originalLoad.call(this,request,parent,isMain);
};
require.extensions[".ts"]=(module,filename)=>{
 const source=readFileSync(filename,"utf8");
 const result=ts.transpileModule(source,{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},reportDiagnostics:true});
 assert.equal(result.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error).length??0,0,filename);
 module._compile(result.outputText,filename);
};
(async()=>{
 const s=require("../src/lib/parari/workSubscriptions/server.ts");
 const confirm={workId:W,expectedAuthorId:A,noticeVersion:s.WORK_SUBSCRIPTION_NOTICE_VERSION,shareEmail:true,marketingOptIn:false};
 const register=(input=confirm,token="test-token")=>s.registerWorkSubscription(token,input);
 assert.equal(s.isOrdinarySubscriptionSource(work.content),true);
 assert.equal(s.isOrdinarySubscriptionSource("[BOOK]\ntitle: Test\n\n[PAGE] One\nHello\n[PAGE] Two\nWorld"),true);
 for(const ssot of [
  "[BOOK]\nmode: newsletter\n\n[PAGE_REF] "+W,
  "[BOOK]\nmode: stepbook\n\n[PAGE_REF] "+W,
  "[BOOK]\ntitle: Reference\n\n[PAGE_REF] "+W,
  "[PAGE]\nauthoringSet: newsletter\n\n[TEXT]\nHello",
  "[PAGE]\noriginBookId: "+W+"\n\n[TEXT]\nHello",
  "[PAGE]\ntitle: Newsletter\n\n[SUBSCRIBE]\nbookId: "+W,
  "[WEB]\ntitle: Website"
 ]) assert.equal(s.isOrdinarySubscriptionSource(ssot),false,ssot);
 assert.ok(s.verifiedEmailFingerprint(user));
 assert.equal(s.verifiedEmailFingerprint({...user,email_confirmed_at:undefined}),null);
 assert.equal(s.verifiedEmailFingerprint({...user,is_anonymous:true}),null);
 assert.notEqual(s.verifiedEmailFingerprint(user),s.verifiedEmailFingerprint({...user,email:"new@example.invalid"}));
 assert.notEqual(s.verifiedEmailFingerprint(user),s.verifiedEmailFingerprint({...user,email_confirmed_at:"2026-12-26T00:00:00Z"}));
 const fp=s.verifiedEmailFingerprint(user);
 const receipt={author_id:A,reader_id:R,state:"active",email_fingerprint:fp,share_notice_version:s.WORK_SUBSCRIPTION_NOTICE_VERSION};
 const permission={...receipt,state:"granted",channel:"email",purpose:"marketing",notice_version:s.WORK_SUBSCRIPTION_NOTICE_VERSION};
 assert.deepEqual(s.workSubscriptionEmailPermissions(A,user,receipt,null),{share:true,promote:false});
 assert.deepEqual(s.workSubscriptionEmailPermissions(A,user,receipt,permission),{share:true,promote:true});
 assert.deepEqual(s.workSubscriptionEmailPermissions(A,user,receipt,{...permission,state:"revoked"}),{share:true,promote:false});
 assert.deepEqual(s.workSubscriptionEmailPermissions(A,{...user,email:"new@example.invalid"},receipt,permission),{share:false,promote:false});
 assert.deepEqual(s.workSubscriptionEmailPermissions(R,user,receipt,permission),{share:false,promote:false});
 assert.deepEqual(s.workSubscriptionEmailPermissions(A,user,{...receipt,state:"cancelled"},permission),{share:false,promote:false});
 assert.equal(await register(confirm,"not-a-token"),"unauthenticated");
 assert.equal(await register({...confirm,shareEmail:false}),"invalid_confirmation");
 assert.equal(await register({...confirm,marketingOptIn:undefined}),"invalid_confirmation");
 assert.equal(await register({...confirm,noticeVersion:"old"}),"invalid_confirmation");
 assert.equal(await register({...confirm,expectedEmail:"changed@example.invalid"}),"invalid_confirmation");
 actor={...user,email_confirmed_at:undefined};
 assert.equal(await register(),"unverified_email");
 actor=user;
 policy={...policy,enabled:false};assert.equal(await register(),"unavailable");
 policy={...policy,enabled:true,mode:"subscriber_only"};
 for(const visibility of ["public","unlisted",null]){row={...work,visibility};assert.equal(await register(),"unavailable");}
 row={...work,is_public:true};assert.equal(await register(),"unavailable");
 policy={...policy,mode:"public_opt_in"};
 for(const visibility of ["public","unlisted","private"]){row={...work,visibility};assert.equal(await register(),"unavailable");}
 row={...work,visibility:"public"};prior={...receipt,state:"cancelled"};assert.equal(await register(),"unavailable");
 prior=null;row=work;policy={...policy,mode:"subscriber_only"};
 sale=true;assert.equal(await register(),"unavailable");sale=false;
 row={...work,application_enabled:true};assert.equal(await register(),"unavailable");
 row={...work,visibility:"public"};assert.equal(await register(),"unavailable");
 row={...work,content:"[PAGE]\nauthoringSet: newsletter\n\n[TEXT]\nHi"};assert.equal(await register(),"unavailable");
 row=work;
 assert.equal(calls.length,0);
 assert.equal(await register({...confirm,expectedEmail:user.email,readerId:A}),"registered"); // forged caller field ignored
 assert.equal(calls[0].name,"parari_register_work_subscription");
 assert.equal(calls[0].args.p_reader_id,R);
 assert.equal(calls[0].args.p_marketing_opt_in,false);
 row={...work,content:"[BOOK]\ntitle: Example\n\n[PAGE] One\nHello\n[PAGE] Two\nWorld"};
 assert.equal(await register(),"registered","ordinary private BOOK");
 row=work;
 assert.ok(!JSON.stringify(calls).includes(user.email));
 // Legacy active receipt can be refreshed only via the atomic legacy-only RPC.
 row={...work,visibility:"public",is_public:true};policy={...policy,mode:"public_opt_in"};prior=receipt;
 assert.equal(await register(),"registered");assert.equal(calls.at(-1).name,"parari_reconfirm_legacy_work_subscription");
 const o=require("../src/lib/parari/workSubscriptions/offerServer.ts");
 const offer=await o.subscriptionOffer(W,"test-token");assert.equal(offer.acceptsNew,false);assert.equal(offer.active,true);
 prior={...receipt,state:"cancelled"};assert.equal(await o.subscriptionOffer(W,"test-token"),null);
 prior=null;assert.equal(await o.subscriptionOffer(W,"test-token"),null);assert.equal(await o.subscriptionOffer(W,null),null);
 actor={...user,id:A};
 const change=(mode,enabled,expectedMode="public_opt_in",expectedEnabled=true)=>o.updateAuthorSubscriptionSettings(W,"test-token",{mode,enabled,expectedMode,expectedEnabled,confirmed:true});
 const before=calls.length;
 assert.equal(await change("public_opt_in",true),"conflict");
 assert.equal(await change("subscriber_only",true),"conflict");
 assert.equal((await o.authorSubscriptionChoices("test-token",0)).choices.length,0);
 assert.equal(calls.length,before);
 assert.equal(await change("public_opt_in",false),"saved");
 row={...work,visibility:"unlisted"};assert.equal(await change("subscriber_only",true),"conflict");
 row={...work,is_public:true};assert.equal(await change("subscriber_only",true),"conflict");
 row=work;assert.equal(await change("subscriber_only",true),"saved");
 policy={...policy,mode:"subscriber_only"};
 assert.equal((await o.authorSubscriptionChoices("test-token",0)).choices.length,1);
 assert.equal((await o.subscriptionOffer(W,null)).acceptsNew,true);
 actor=user;prior=null;
 assert.equal(await s.cancelWorkSubscription("test-token",W),true);
 assert.equal(calls.at(-1).args.p_reader_id,R);
 assert.equal(await s.revokeWorkMarketing("test-token",A),true);
 assert.equal(calls.at(-1).args.p_reader_id,R);
 console.log("Server tests passed: private PAGE/BOOK only, no legacy enrollment, existing active legacy confirmation, filtered choices and author policy, verified actor, consent validation, special modes, paid sale, no client-supplied reader ID or copied email.");
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
 Module._load=originalLoad;
 if(originalTs)require.extensions[".ts"]=originalTs;else delete require.extensions[".ts"];
});
