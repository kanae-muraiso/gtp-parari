const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
function load(file,mocks={}){
 const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const module={exports:{}};
 new Function("require","module","exports",code)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),module,module.exports);return module.exports;
}
const origin="https://preview.example.test",owner="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222",job="33333333-3333-4333-8333-333333333333";
Object.assign(process.env,{VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://nthvimbghnxiqrilwgkp.supabase.co",NEXT_PUBLIC_PARARI_REELS_ENABLED:"1",PARARI_INSTAGRAM_REDIRECT_URI:origin+"/api/instagram/oauth/callback"});
let begins=0,current="available",outcome="queued",reject=false;
const next={json:(data,init)=>{const r=Response.json(data,init);r.cookies={set:(name,value,options)=>{r.cookie={name,value,options};}};return r;}};
const route=load("src/app/api/instagram/data-deletion/route.ts",{
 "next/server":{NextResponse:next},"@/lib/billing/supabaseAdmin":{supabaseAdmin:{auth:{getUser:async token=>({data:{user:token==="synthetic"?{id:owner}:null},error:null})}}},
 "@/lib/parari/instagram/deletionStore":{instagramDeletionStatus:async id=>{assert.equal(id,owner);if(reject)throw Error("db");return current;},beginInstagramDeletion:async id=>{assert.equal(id,owner);begins++;return outcome;}},
 "@/lib/parari/instagram/connectionPolicy":{IG_COOKIE:"__Host-parari-ig-oauth"},
 "@/lib/parari/instagram/releasePolicy":load("src/lib/parari/instagram/releasePolicy.ts",{"server-only":{}})
});
function req({method="GET",url=origin,token="synthetic",originHeader=origin,body}={}){
 const r=new Request(url+"/api/instagram/data-deletion",{method,headers:{Authorization:"Bearer "+token,Origin:originHeader,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});r.nextUrl=new URL(r.url);return r;
}
const valid={action:"deleteInstagramData",confirmed:true};
async function routeTests(){
 assert.equal((await route.GET(req({token:"bad"}))).status,401);
 assert.equal((await route.GET(req({url:"https://evil.test"}))).status,404);
 assert.equal((await route.POST(req({method:"POST",originHeader:"https://evil.test",body:valid}))).status,403);
 assert.equal((await route.POST(req({method:"POST",token:"bad",body:valid}))).status,401);
 assert.equal((await route.POST(req({method:"POST",body:{...valid,owner:other}}))).status,400);
 assert.equal((await route.POST(req({method:"POST",body:{...valid,confirmed:false}}))).status,400);
 assert.equal(begins,0);
 let r=await route.GET(req());assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"private, no-store");assert.deepEqual(await r.json(),{ok:true,status:"available"});
 reject=true;assert.equal((await route.GET(req())).status,503);reject=false;
 outcome="busy";assert.equal((await route.POST(req({method:"POST",body:valid}))).status,409);
 outcome="queued";r=await route.POST(req({method:"POST",body:valid}));assert.equal(r.status,202);assert.deepEqual(await r.json(),{ok:true,status:"pending"});assert.equal(r.cookie.options.maxAge,0);
 outcome="pending";assert.equal((await route.POST(req({method:"POST",body:valid}))).status,202);
 current="pending";assert.deepEqual(await (await route.GET(req())).json(),{ok:true,status:"pending"});
 current="empty";assert.deepEqual(await (await route.GET(req())).json(),{ok:true,status:"empty"});
 process.env.VERCEL_ENV="production";assert.equal((await route.POST(req({method:"POST",body:valid}))).status,404);
 assert.equal(begins,3);
 const prod="https://parari.app";
 Object.assign(process.env,{NEXT_PUBLIC_SUPABASE_URL:"https://gqlwepkldjxqvlfxsoel.supabase.co",PARARI_INSTAGRAM_PRODUCTION_DATA_ENABLED:"1",PARARI_INSTAGRAM_PRODUCTION_ENABLED:"0",PARARI_INSTAGRAM_CONNECT_ENABLED:"0",NEXT_PUBLIC_PARARI_REELS_ENABLED:"0"});
 assert.equal((await route.GET(req({url:prod}))).status,200);
 assert.equal((await route.POST(req({method:"POST",url:prod,originHeader:prod,body:valid}))).status,202);
 assert.equal((await route.POST(req({method:"POST",url:prod,originHeader:origin,body:valid}))).status,403);
 process.env.NEXT_PUBLIC_SUPABASE_URL="https://nthvimbghnxiqrilwgkp.supabase.co";
 assert.equal((await route.GET(req({url:prod}))).status,404);
 assert.equal(begins,4);
 console.log("PASS: deletion API exact preview, origin, bearer, confirmation, owner isolation, busy/retry, no-secret status, production gated, deletion available during a post pause.");
}
const {sweepInstagramDeletions}=load("supabase/functions/parari-reel-cleanup/deletionSweep.ts");
function fakeDb({finishAfter,files=[],badRemove=false,held=false}){
 let marker=true,leased=held,removed=[],calls=0;const storageFiles=files.slice();
 return {get marker(){return marker;},get removed(){return removed;},get leased(){return leased;},get calls(){return calls;},
  from(table){assert.equal(table,"parari_instagram_deletions");let op="select",changes;
   const q={select:()=>q,or:()=>q,order:()=>q,limit:async()=>({data:marker&&!leased?[{owner_user_id:owner}]:[],error:null}),
    update:x=>{op="update";changes=x;return q;},delete:()=>{op="delete";return q;},eq:(key,value)=>{if(key==="owner_user_id")assert.equal(value,owner);return q;},
    maybeSingle:async()=>{if(op==="update"){if(leased)return {data:null,error:null};leased=true;return {data:{finish_after:finishAfter},error:null};}if(op==="delete"){assert.ok(leased);marker=false;leased=false;return {data:{owner_user_id:owner},error:null};}throw Error("bad");},
    then(resolve){assert.equal(op,"update");assert.equal(changes.lease_id,null);leased=false;return Promise.resolve({error:null}).then(resolve);}
   };return q;},
  storage:{from(b){assert.equal(b,"parari-reel-temporary");return {list:async id=>{assert.equal(id,owner);calls++;return {data:storageFiles.slice(),error:null};},remove:async paths=>{assert.ok(leased);assert.ok(paths.every(p=>p===owner+"/"+job+".mp4"));if(badRemove)return {error:"failure"};removed.push(...paths);storageFiles.length=0;return {error:null};}};}}
 };
}
async function sweepTests(){
 const now=new Date("2026-12-23T00:00:00Z"),future=new Date(now.getTime()+1000).toISOString(),past=new Date(now.getTime()-1000).toISOString(),file={id:"synthetic",name:job+".mp4"};
 let db=fakeDb({finishAfter:future,files:[file]});
 assert.deepEqual(await sweepInstagramDeletions(db,now,()=>job),{completed:0,removed:1,failed:0});assert.ok(db.marker);assert.equal(db.leased,false);
 db=fakeDb({finishAfter:past,files:[file]});assert.deepEqual(await sweepInstagramDeletions(db,now,()=>job),{completed:1,removed:1,failed:0});assert.equal(db.marker,false);
 db=fakeDb({finishAfter:past,files:[file],badRemove:true});assert.equal((await sweepInstagramDeletions(db,now,()=>job)).failed,1);assert.ok(db.marker);assert.equal(db.leased,false);
 db=fakeDb({finishAfter:past,files:[{id:"x",name:"../evil.jpg"}]});assert.equal((await sweepInstagramDeletions(db,now,()=>job)).failed,1);assert.equal(db.removed.length,0);assert.ok(db.marker);
 db=fakeDb({finishAfter:past,files:[file],held:true});assert.equal((await sweepInstagramDeletions(db,now,()=>job)).completed,0);assert.equal(db.calls,0);
 console.log("PASS: deletion worker owner/bucket scope, URL expiry window, later re-upload sweep, exclusive lease, retry on failure, unexpected path blocked.");
}
(async()=>{await routeTests();await sweepTests();})().catch(e=>{console.error(e);process.exitCode=1;});
