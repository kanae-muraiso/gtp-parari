const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript"),path=require("node:path");
function load(file,mocks={}){
 const code=ts.transpileModule(fs.readFileSync(path.resolve(file),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const module={exports:{}};
 new Function("require","module","exports",code)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),module,module.exports);return module.exports;
}
const api=load("src/lib/parari/instagram/api.ts",{"server-only":{}});
const release=load("src/lib/parari/instagram/releasePolicy.ts",{"server-only":{}});
const policy=load("src/lib/parari/instagram/connectionPolicy.ts",{"server-only":{},"./api":api,"./releasePolicy":release});
const owner="11111111-1111-4111-8111-111111111111",work="22222222-2222-4222-8222-222222222222",key=Buffer.alloc(32,7).toString("base64url"),origin="https://preview.example.test";
Object.assign(process.env,{VERCEL_ENV:"preview",NEXT_PUBLIC_PARARI_REELS_ENABLED:"1",PARARI_INSTAGRAM_CONNECT_ENABLED:"1",PARARI_INSTAGRAM_APP_ID:"123456789",PARARI_INSTAGRAM_CONFIG_ID:"5555",PARARI_INSTAGRAM_APP_SECRET:"synthetic",PARARI_INSTAGRAM_API_VERSION:"v25.0",PARARI_INSTAGRAM_REDIRECT_URI:origin+"/api/instagram/oauth/callback",NEXT_PUBLIC_SUPABASE_URL:"https://nthvimbghnxiqrilwgkp.supabase.co",PARARI_INSTAGRAM_TOKEN_ENCRYPTION_KEY:key});
let deleting=false,row=null,started=0,claimCount=0,exchanges=0,confirmed=0,disconnected=0,workAllowed=true;
const store={
 getConnection:async id=>{assert.equal(id,owner);return row;},purgeExpiredPending:async()=>{},
 startConnection:async(id,fields)=>{assert.equal(id,owner);started++;row={...row,owner_user_id:id,...fields};},
 claimCallback:async(state,browser)=>{if(!row||row.oauth_state_hash!==state||row.oauth_browser_hash!==browser||row.oauth_claimed_at)return null;claimCount++;row={...row,oauth_claimed_at:new Date().toISOString()};return row;},
 stageConnection:async(r,fields)=>{assert.equal(r.owner_user_id,owner);row={...row,...fields};return true;},
 abandonConnection:async()=>{row={...row,...policy.clearPending};},
 confirmConnection:async(id,browser,configId)=>{assert.equal(id,owner);if(!policy.hasPending(row,browser)||row.pending_config_id!==configId)return null;confirmed++;row={...row,...policy.confirmedFields(row)};return row;},
 disconnectConnection:async id=>{assert.equal(id,owner);disconnected++;row=null;}
};
const next={json:(data,init)=>wrap(Response.json(data,init)),redirect:(url,status)=>wrap(new Response(null,{status,headers:{Location:String(url)}}))};
function wrap(r){r.cookie=null;r.cookies={set:(name,value,options)=>{r.cookie={name,value,options};}};return r;}
const admin={auth:{getUser:async token=>({data:{user:token==="test"?{id:owner}:null},error:null})},from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:workAllowed?{id:work,owner,visibility:"public"}:null,error:null})};return q;}};
const mocks={"next/server":{NextResponse:next},"@/lib/billing/supabaseAdmin":{supabaseAdmin:admin},"@/lib/parari/reels/sourcePolicy":{reelEnabled:()=>true,isPublicReelWork:(w,id)=>w.owner===id&&w.visibility==="public"},"@/lib/parari/instagram/api":{...api,exchangeInstagramCode:async()=>{exchanges++;return {accessToken:"synthetic_token",issuedAt:new Date().toISOString(),expiresAt:new Date(Date.now()+5184000000).toISOString(),grantedScopes:[...api.INSTAGRAM_SCOPES],clientBusinessId:"4321",configId:"5555",account:{userId:"1234",username:"test_creator",accountType:"PROFESSIONAL"}};}},"@/lib/parari/instagram/connectionPolicy":policy,"@/lib/parari/instagram/connectionStore":store,"@/lib/parari/instagram/deletionStore":{instagramDeletionPending:async id=>{assert.equal(id,owner);return deleting;}}};
const conn=load("src/app/api/instagram/connection/route.ts",mocks),cb=load("src/app/api/instagram/oauth/callback/route.ts",mocks);
function req({method="GET",url=origin+"/api/instagram/connection",token="test",body,cookie,originHeader=origin}={}){
 const r=new Request(url,{method,headers:{Authorization:"Bearer "+token,Origin:originHeader,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});r.nextUrl=new URL(url);r.cookies={get:()=>cookie?{value:cookie}:undefined};return r;
}
(async()=>{
 assert.equal((await conn.GET(req({token:"wrong"}))).status,401);
 process.env.PARARI_INSTAGRAM_CONNECT_ENABLED="0";assert.equal((await (await conn.GET(req())).json()).status.configured,false);process.env.PARARI_INSTAGRAM_CONNECT_ENABLED="1";
 assert.equal((await conn.POST(req({method:"POST",body:{action:"start",workId:work,locale:"ja"},originHeader:"https://evil.test"}))).status,403);
 workAllowed=false;assert.equal((await conn.POST(req({method:"POST",body:{action:"start",workId:work,locale:"ja"}}))).status,404);
 workAllowed=true;
 const start=await conn.POST(req({method:"POST",body:{action:"start",workId:work,locale:"ja"}}));assert.equal(start.status,200);assert.equal(start.headers.get("cache-control"),"private, no-store");assert.equal(start.cookie.options.httpOnly,true);assert.equal(start.cookie.options.secure,true);assert.equal(start.cookie.options.sameSite,"lax");
 const body=await start.json(),state=new URL(body.url).searchParams.get("state"),cookie=start.cookie.value;
 assert.equal(started,1);assert.equal(new URL(body.url).origin,"https://www.facebook.com");
 const callbackUrl=origin+"/api/instagram/oauth/callback?code=mock_code&state="+state;
 assert.equal((await cb.GET(req({url:callbackUrl,cookie:"bad"}))).status,303);assert.equal(exchanges,0);
 const result=await cb.GET(req({url:callbackUrl,cookie}));assert.equal(result.status,303);assert.ok(result.headers.get("location").includes("instagram=pending"));
 assert.equal(claimCount,1);assert.equal(exchanges,1);
 await cb.GET(req({url:callbackUrl,cookie}));assert.equal(exchanges,1);
 assert.equal((await conn.POST(req({method:"POST",body:{action:"confirm"},cookie:"bad"}))).status,409);assert.equal(confirmed,0);
 const status=await (await conn.GET(req({cookie}))).json();assert.equal(status.status.pending.username,"test_creator");assert.ok(!JSON.stringify(status).includes("synthetic_token"));
 const after=await conn.POST(req({method:"POST",body:{action:"confirm"},cookie}));assert.equal(after.status,200);assert.equal((await after.json()).status.connected.username,"test_creator");assert.equal(confirmed,1);assert.equal(after.cookie.options.maxAge,0);
 assert.equal((await conn.POST(req({method:"POST",body:{action:"confirm"},cookie}))).status,409);
 process.env.VERCEL_ENV="preview";deleting=true;
 assert.equal((await (await conn.GET(req())).json()).status.deletionPending,true);
 assert.equal((await conn.POST(req({method:"POST",body:{action:"start",workId:work,locale:"ja"}}))).status,409);
 deleting=false;
 assert.equal((await conn.POST(req({method:"POST",body:{action:"disconnect"},cookie}))).status,200);assert.equal(disconnected,1);assert.equal(row,null);
 // Simulate a future production deployment. No real provider calls.
 const prod="https://parari.app",prodReq={url:prod+"/api/instagram/connection",originHeader:prod};
 Object.assign(process.env,{VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://gqlwepkldjxqvlfxsoel.supabase.co",PARARI_INSTAGRAM_REDIRECT_URI:prod+"/api/instagram/oauth/callback",PARARI_INSTAGRAM_PRODUCTION_DATA_ENABLED:"1",PARARI_INSTAGRAM_PRODUCTION_ENABLED:"0"});
 assert.equal((await (await conn.GET(req(prodReq))).json()).status.configured,false);
 assert.equal((await conn.POST(req({...prodReq,method:"POST",body:{action:"start",workId:work,locale:"ja"}}))).status,503);
 process.env.PARARI_INSTAGRAM_PRODUCTION_ENABLED="1";deleting=true;
 assert.equal((await (await conn.GET(req(prodReq))).json()).status.deletionPending,true);
 assert.equal((await conn.POST(req({...prodReq,method:"POST",body:{action:"start",workId:work,locale:"ja"}}))).status,409);
 deleting=false;
 assert.equal((await (await conn.GET(req(prodReq))).json()).status.configured,true);
 assert.equal(started,1);assert.equal(exchanges,1);
 console.log("PASS: Instagram auth routes: owner auth, same-origin, work ownership, secure nonce cookie, one-time callback, staged confirmation, safe status, disconnect.");
})().catch(e=>{console.error(e);process.exitCode=1;});
