// Phase 1: actual migration with isolated PGlite, plus actual routes, real image codec,
// and an in-memory service-role/Storage adapter (no hosted writes or live auth).
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const {PGlite}=require("@electric-sql/pglite"),sharp=require("sharp"),crypto=require("node:crypto");
const root=process.cwd(),admin="11111111-1111-4111-8111-111111111111";
(async()=>{
 const pg=new PGlite();
 try{
   await pg.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]); alter default privileges in schema public grant all on tables to anon,authenticated,service_role;");
   await pg.exec(fs.readFileSync("database-migrations/supabase/migrations/20261216150219_parari_gallery_phase1.sql","utf8"));
   const q=async(sql,params=[]) => (await pg.query(sql,params)).rows;
   assert.equal((await q("select count(*)::int as n from parari_gallery_categories"))[0].n,5);
   assert.deepEqual(await q("select id,public from storage.buckets order by id"),[{id:"parari-gallery-drafts",public:false},{id:"parari-gallery-public",public:true}]);
   for(const role of ["anon","authenticated"]){
     await pg.exec("set role "+role);
     for(const table of ["parari_gallery_categories","parari_gallery_assets","parari_gallery_import_keys"]){
       await assert.rejects(q("select * from "+table),/permission denied/);
       await assert.rejects(q("insert into "+table+" default values"),/permission denied/);
     }
     await pg.exec("reset role");
   }
   await pg.exec("set role service_role");
   const row=crypto.randomUUID();
   await q("insert into parari_gallery_assets(id,category_slug,title,source,license,sha256,width,height,created_by) values($1,'editorial','test','source','license',$2,100,100,'test')",[row,"a".repeat(64)]);
   await assert.rejects(q("update parari_gallery_assets set status='published' where id=$1",[row]),/check constraint/);
   await q("update parari_gallery_assets set status='published',published_at=now() where id=$1",[row]);
   await q("update parari_gallery_assets set status='hidden' where id=$1",[row]);
   await assert.rejects(q("delete from parari_gallery_assets where id=$1",[row]),/permission denied/);
   await pg.exec("reset role");
   assert.equal((await q("select count(*)::int as n from parari_gallery_assets where published_at is not null and status='hidden'"))[0].n,1);
 }finally{await pg.close();}
 console.log("PASS: gallery migration, seeded categories, private/public buckets, no ordinary-role reads/writes, publish constraint, no service-role deletion.");

 // Adapter supports the subset of query-builder operations used by production gallery code.
 const tables={parari_gallery_categories:[{slug:"editorial",labels:{ja:"エディトリアル",en:"Editorial"},sort_order:30}],parari_gallery_assets:[],parari_gallery_import_keys:[]};
 const objects=new Map();
 const db={auth:{getUser:async token=>({data:{user:token==="admin"?{id:admin,email:"admin@test.invalid"}:token==="ordinary"?{id:"ordinary",email:"ordinary@test.invalid"}:null}})}};
 db.from=name=>{
   const rows=tables[name];assert(rows,name);
   let kind="select",values,selected="*",filter=[],range=null;
   const execute=()=>{
     let found=rows.filter(r=>filter.every(([k,v])=>r[k]===v));
     if(kind==="insert"){const r={created_at:"now",revoked_at:null,published_at:null,...values};if(!r.id)r.id=crypto.randomUUID();if(r.sha256&&rows.some(v=>v.sha256===r.sha256))return {data:null,error:{code:"23505"}};rows.push(r);found=[r];}
     if(kind==="upsert"){const i=rows.findIndex(r=>r.slug===values.slug);if(i<0)rows.push(values);else Object.assign(rows[i],values);found=[values];}
     if(kind==="update"){found.forEach(r=>Object.assign(r,values));}
     const count=found.length;if(range)found=found.slice(range[0],range[1]+1);
     return {data:found.map(r=>selected==="*"?{...r}:Object.fromEntries(selected.split(",").map(k=>[k,r[k]]))),count,error:null};
   };
   const chain={select:s=>{selected=s||"*";return chain},order:()=>chain,range:(a,b)=>{range=[a,b];return chain},eq:(k,v)=>{filter.push([k,v]);return chain},is:(k,v)=>{filter.push([k,v]);return chain},insert:v=>{kind="insert";values=v;return chain},upsert:v=>{kind="upsert";values=v;return chain},update:v=>{kind="update";values=v;return chain},maybeSingle:async()=>{const r=execute();return {...r,data:r.data?.[0]??null}},single:async()=>{const r=execute();return {...r,data:r.data?.[0]??null}},then:(yes,no)=>Promise.resolve(execute()).then(yes,no)};
   return chain;
 };
 db.storage={from:bucket=>({
   upload:async(p,b,opt)=>{assert.equal(opt.upsert,false);const k=bucket+"/"+p;if(objects.has(k))return {error:{code:"409"}};objects.set(k,Buffer.from(b));return {error:null}},
   download:async p=>{const v=objects.get(bucket+"/"+p);return v?{data:new Blob([v]),error:null}:{data:null,error:{code:"404"}}},
   remove:async ps=>{for(const p of ps)objects.delete(bucket+"/"+p);return {error:null}},
   createSignedUrl:async(p)=>({data:{signedUrl:"https://test.invalid/signed/"+p},error:null}),
   getPublicUrl:p=>({data:{publicUrl:"https://test.invalid/public/"+p}})
 })};
 process.env.PARARI_INTERNAL_ADMIN_USER_IDS=admin;
 const resolve=Module._resolveFilename;Module._resolveFilename=function(n,...a){return resolve.call(this,n.startsWith("@/")?path.join(root,"src",n.slice(2)):n,...a)};
 const load=Module._load;Module._load=function(n,...a){if(n==="server-only")return {};if(n==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:db};return load.call(this,n,...a)};
 for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
 const catalog=require("../src/app/api/internal/gallery/route.ts"),external=require("../src/app/api/gallery/import/route.ts"),internal=require("../src/app/api/internal/gallery/import/route.ts");
 const image=await sharp({create:{width:700,height:400,channels:3,background:"#a4b8c1"}}).png().toBuffer();
 const headers=token=>token?{Authorization:"Bearer "+token}:{};
 const req=(token,body)=>new Request("https://test.invalid/api/internal/gallery",{method:body?"POST":"GET",headers:{...headers(token),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const upload=(token,bytes=image,extra={})=>{const form=new FormData();form.append("file",new Blob([bytes],{type:"image/png"}),"test.png");for(const [k,v] of Object.entries({title:"test",category_slug:"editorial",source:"own",license:"works",tags:"test,test",...extra}))form.append(k,v);return new Request("https://test.invalid/api/gallery/import",{method:"POST",headers:headers(token),body:form})};
 assert.equal((await catalog.GET(req())).status,401);
 assert.equal((await catalog.GET(req("ordinary"))).status,403);
 assert.equal((await external.POST(upload("ordinary"))).status,401);
 const response=await catalog.POST(req("admin",{action:"create-key",label:"Test"}));
 assert.equal(response.status,201);
 const {token,key}=await response.json();assert.match(token,/^parari_gallery_/);assert(!JSON.stringify(tables.parari_gallery_import_keys).includes(token));
 assert.equal((await catalog.GET(req(token))).status,401);
 assert.equal((await internal.POST(upload(token))).status,401);
 assert.equal((await catalog.POST(req(token,{action:"set-status"}))).status,401);
 assert.equal((await external.POST(upload(token,Buffer.from("<svg/>")))).status,400);
 assert.equal((await external.POST(upload(token,Buffer.alloc(4*1024*1024+1)))).status,413);
 assert.equal((await external.POST(upload(token,image,{category_slug:"missing"}))).status,400);
 const result=await external.POST(upload(token,image,{status:"published",created_by:"forged"}));assert.equal(result.status,201);
 const {id}=await result.json(),asset=tables.parari_gallery_assets[0];
 assert.equal(asset.status,"draft");assert.equal(asset.created_by,"external:"+key.id);assert.deepEqual(asset.tags,["test"]);
 assert.equal(objects.size,2);assert(![...objects.keys()].some(k=>k.startsWith("parari-gallery-public")));
 const thumb=await sharp(objects.get("parari-gallery-drafts/"+id+"/thumb.webp")).metadata();assert.equal(thumb.width,480);
 const duplicate=await external.POST(upload(token));assert.deepEqual(await duplicate.json(),{duplicate:true});assert.equal(objects.size,2);
 const list=await(await catalog.GET(req("admin"))).json();
 assert(!JSON.stringify(list).includes("token_hash"));assert.match(list.assets[0].thumbnail_url,/signed/);
 assert.equal((await catalog.POST(req("admin",{action:"set-status",id,status:"published"}))).status,200);
 const published=Buffer.from(objects.get("parari-gallery-public/"+id+"/image.webp"));
 assert.equal(asset.status,"published");assert.equal(objects.size,4);
 assert.equal((await catalog.POST(req("admin",{action:"set-status",id,status:"hidden"}))).status,200);
 assert.equal(asset.status,"hidden");assert.deepEqual(objects.get("parari-gallery-public/"+id+"/image.webp"),published);
 assert.equal((await catalog.POST(req("admin",{action:"set-status",id,status:"published"}))).status,200);
 assert.deepEqual(objects.get("parari-gallery-public/"+id+"/image.webp"),published);
 assert.equal((await catalog.POST(req("admin",{action:"revoke-key",id:key.id}))).status,200);
 assert.equal((await external.POST(upload(token))).status,401);
 console.log("PASS: real route authorization, write-only key, validation/codec, deduplication, draft isolation, public approval, hidden/restored immutable image, revocation.");
})().catch(e=>{console.error(e);process.exitCode=1});
