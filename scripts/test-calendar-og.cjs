const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const root=path.resolve(__dirname,"..");
const original=Module._resolveFilename,load=Module._load;
let rows=[],sales=[],failSales=false;
const admin={from(table){
 let selected=[...(table==="parari_books"?rows:sales)];
 const q={select(){return q},eq(k,v){selected=selected.filter(r=>r[k]===v);return q},in(k,v){selected=selected.filter(r=>v.includes(r[k]));return q},
 or(v){const terms=v.split(",").map(term=>term.split(".eq."));selected=selected.filter(r=>terms.some(([k,val])=>r[k]===val));return q},
 limit(n){selected=selected.slice(0,n);return q},maybeSingle:async()=>({data:selected[0]??null,error:table==="commerce_products"&&failSales?new Error("sale failure"):null}),then(resolve,reject){return Promise.resolve({data:selected,error:null}).then(resolve,reject)}};
 return q;
}};
Module._resolveFilename=function(name,...args){return original.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
Module._load=function(name,...args){
 if(name==="server-only")return {};
 if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:admin};
 if(name==="@/lib/parari/sales/server")return {protectedSaleWorkIds:async ids=>new Set(sales.filter(s=>ids.includes(s.work_id)).map(s=>s.work_id))};
 return load.call(this,name,...args);
};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {deriveCalendarOg,isOgVisible,calendarOgUrl}=require("../src/lib/parari/metadata/calendarOg.ts");
const {buildPublicWorkMetadata,DEFAULT_OG_IMAGE}=require("../src/lib/parari/metadata/publicWorkMetadata.ts");
const {fetchOgWorkByIdentifier,getCalendarOgData}=require("../src/lib/parari/metadata/calendarOgServer.ts");
const {GET}=require("../src/app/api/og/calendar/[id]/route.tsx");
const id="11111111-1111-4111-8111-111111111111",bookId="22222222-2222-4222-8222-222222222222",other="33333333-3333-4333-8333-333333333333";
const stamp={date:"2026-12-08",time:"11:47"};
const page="[PAGE] 2026-12-08 11:47\ntitle: 2026-12-08 11:47\ncalendarDate: 2026-12-08\ncalendarTime: 11:47\n\n[T]\nSECRET BODY";
const book="[BOOK]\ntitle: My diary\ncoverImage:\n\n[PAGE_REF id="+id+"]";
const brandImages={avatar_url:"https://example.com/author.png"};
const calendarImage=calendarOgUrl(id),url="https://www.parari.app/p/"+id;
function image(content,calendar=calendarImage,brand=brandImages){
 return buildPublicWorkMetadata({content,url,calendarImage:calendar,brandImages:brand}).openGraph.images[0].url;
}
assert.deepEqual(deriveCalendarOg(page,"fallback"),{kind:"page",title:"2026-12-08 11:47",stamp});
assert.equal(deriveCalendarOg("[PAGE] normal\n\n[T]\ncalendarDate: 2026-12-08",null),null);
assert.equal(deriveCalendarOg("[CALENDAR id: class]",null),null);
assert.deepEqual(deriveCalendarOg(book,"fallback",true),{kind:"book",title:"My diary"});
assert.equal(deriveCalendarOg(book,"fallback"),null);
assert.deepEqual(deriveCalendarOg("[BOOK]\ntitle: Embedded diary\n\n"+page,null),{kind:"book",title:"Embedded diary"});
assert.equal(image(page),calendarImage);
assert.equal(image(page.replace("calendarDate:","mainImage: https://example.com/main.png\ncalendarDate:")),"https://example.com/main.png");
assert.equal(image(book.replace("coverImage:","coverImage: https://example.com/cover.png")),"https://example.com/cover.png");
assert.equal(image(page+"\n[IMAGE] https://example.com/body.png"),calendarImage);
assert.equal(image("[PAGE] Normal\n\n[T]\nText",null),brandImages.avatar_url);
assert.equal(image("[PAGE] Normal",null,null),DEFAULT_OG_IMAGE);
assert.ok(!isOgVisible({visibility:"private",is_public:true}));
assert.ok(!isOgVisible({visibility:"public",is_deleted:true}));
assert.ok(!isOgVisible({visibility:"public",expires_at:"2020-01-01"}));
assert.ok(!isOgVisible({visibility:"public",expires_at:"bad"}));
const fixture=(id,content,more={})=>({id,owner:"owner",title:"title",content,visibility:"public",is_public:true,is_deleted:false,expires_at:null,...more});
async function main(){
 rows=[fixture(id,page),fixture(bookId,book)];
 assert.ok(await fetchOgWorkByIdentifier(id));
 assert.deepEqual(await getCalendarOgData(rows[1]),{kind:"book",title:"My diary"});
 rows[0].visibility="private";assert.equal(await fetchOgWorkByIdentifier(id),null);
 assert.deepEqual(await getCalendarOgData(rows[1]),{kind:"book",title:"My diary"}); // parent exposes its own references
 rows[0].owner="another";assert.equal(await getCalendarOgData(rows[1]),null);
 rows[0].owner="owner";rows[0].is_deleted=true;assert.equal(await getCalendarOgData(rows[1]),null);
 rows[0].is_deleted=false;rows[0].expires_at="2020-01-01";assert.equal(await getCalendarOgData(rows[1]),null);
 rows[0].expires_at=null;sales=[{id:"sale",work_id:id,product_type:"work",active:true}];assert.equal(await getCalendarOgData(rows[1]),null);
 rows[0].visibility="unlisted";assert.equal(await fetchOgWorkByIdentifier(id),null);
 sales=[];failSales=true;assert.equal(await fetchOgWorkByIdentifier(id),null);failSales=false;
 rows.push(fixture(other,page,{stable_slug:"ambiguous"}));rows[0].stable_slug="ambiguous";assert.equal(await fetchOgWorkByIdentifier("ambiguous"),null);
 assert.equal(await fetchOgWorkByIdentifier("evil),id.neq.x"),null);
 const request=new Request("https://example.com/api/og/calendar/"+id);
 const render=async value=>GET(request,{params:Promise.resolve({id:value})});
 for(const state of [{visibility:"private"},{visibility:"public",is_deleted:true},{visibility:"public",expires_at:"2020-01-01"}]){
  rows[0]=fixture(id,page,state);
  const r=await render(id);assert.equal(r.status,404);assert.match(r.headers.get("cache-control"),/no-store/);
 }
 rows[0]=fixture(id,page);sales=[{id:"sale",work_id:id,product_type:"work",active:true}];assert.equal((await render(id)).status,404);sales=[];
 assert.equal((await render("not-id")).status,404);
 // Actual PNG generation from public fixture, with no network or real user data.
 for(const key of [id,bookId]){
  const r=await render(key);assert.equal(r.status,200);assert.match(r.headers.get("content-type"),/image\/png/);assert.match(r.headers.get("cache-control"),/no-store/);
  const png=Buffer.from(await r.arrayBuffer());assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
 }
 console.log("PASS: calendar OGP image priorities, authorized BOOK references, private/paid/expired blocking and actual PNG rendering.");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
