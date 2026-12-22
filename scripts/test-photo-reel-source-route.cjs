const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
const path=require("node:path");
function load(file,mocks={}){
 const code=ts.transpileModule(fs.readFileSync(path.resolve(file),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const module={exports:{}};
 new Function("require","module","exports",code)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),module,module.exports);
 return module.exports;
}
const owner="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222",id="33333333-3333-4333-8333-333333333333";
const base="https://example.supabase.co",src=base+"/storage/v1/object/public/parari-images/"+owner+"/test.jpg";
process.env.NEXT_PUBLIC_SUPABASE_URL=base;
process.env.NEXT_PUBLIC_PARARI_REELS_ENABLED="1";
const policy=load("src/lib/parari/reels/sourcePolicy.ts");
const defaultWork={id,owner,title:"Trip",content:"SECRET SSOT",visibility:"public",is_deleted:false,expires_at:null};
let work=defaultWork,sale=null,authenticated=true,queryError=false,compileCalls=0,filters=[];
const admin={auth:{getUser:async(token)=>({data:{user:authenticated&&token==="test"?{id:owner}:null},error:null})},from(table){
 const query={select(){return query;},eq(key,value){filters.push([table,key,value]);return query;},limit(){return query;},async maybeSingle(){return {data:table==="parari_books"?work:sale,error:queryError?{}:null};}};return query;
}};
const {POST}=load("src/app/api/works/reel-source/route.ts",{
 "next/server":{NextResponse:{json:(data,opts)=>Response.json(data,opts)}},
 "@/lib/billing/supabaseAdmin":{supabaseAdmin:admin},
 "@/lib/parari/reels/sourcePolicy":policy,
 "@/lib/parari/reader/compileAuthorizedWork":{compileAuthorizedWork:async(w,audience)=>{compileCalls++;assert.equal(w,work);assert.equal(audience,null);return {reader:{document:{format:"page",book:{title:"Trip",pageSheets:[{id:"p",title:"Trip"}]}},blocksBySheetId:{p:[{kind:"image",src,caption:"Public caption"}]}}};}}
});
const request=(token="test",workId=id)=>new Request("https://example.test",{method:"POST",headers:{authorization:token?"Bearer "+token:"","content-type":"application/json"},body:JSON.stringify({workId})});
(async()=>{
 for(const [token,workId,status] of [["",id,401],["wrong",id,401],["test","bad",400]])assert.equal((await POST(request(token,workId))).status,status);
 for(const override of [{owner:other},{visibility:"private"},{visibility:"unlisted"},{is_deleted:true},{expires_at:"2000-01-01"}]){work={...defaultWork,...override};assert.equal((await POST(request())).status,404);}
 work=defaultWork;sale={id:"sale"};assert.equal((await POST(request())).status,403);
 sale=null;queryError=true;assert.equal((await POST(request())).status,503);queryError=false;
 process.env.NEXT_PUBLIC_PARARI_REELS_ENABLED="";assert.equal((await POST(request())).status,404);process.env.NEXT_PUBLIC_PARARI_REELS_ENABLED="1";
 assert.equal(compileCalls,0);filters=[];
 const response=await POST(request());assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"private, no-store");
 const result=await response.json();
 assert.deepEqual(result.source.photos.map(p=>p.src),[src]);assert.ok(!JSON.stringify(result).includes("SECRET SSOT"));assert.equal(compileCalls,1);
 assert.ok(filters.some(f=>f[0]==="parari_books"&&f[1]==="owner"&&f[2]===owner));
 assert.ok(filters.some(f=>f[0]==="commerce_products"&&f[1]==="active"&&f[2]===true));
 console.log("Reel source route owner, public audience, sale, flag and cache checks passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
