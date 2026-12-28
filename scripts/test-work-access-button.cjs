// Combined author-only selection: real route + server projections, fake DB/Auth.
// No writes, external requests, checkout or real customer information.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.resolve(__dirname,"..");
function load(file,imports={}){
 const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}});
 assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
 const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:require(name),m,m.exports);return m.exports;
}
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const A=id(1),B=id(2),S=id(3),P=id(4),PUB=id(5),LEG=id(6),STOP=id(7),DEAD=id(8),OTHER=id(9),M=id(10),DRAFT=id(11),LOCK=id(12),BADOWNER=id(13),X=id(14),REF=id(15),PAST=id(16),NULL=id(17),SERVICE=id(18),NEWBOOK=id(19),WEB=id(20),STEP=id(21),UNLISTED=id(22),INCONSISTENT=id(23),LOCAL=id(24),APP=id(25);
const work=(workId,title,extra={})=>({id:workId,owner:A,title,content:"[PAGE] "+title,is_deleted:false,visibility:"private",is_public:false,expires_at:null,application_enabled:false,...extra});
const product=(workId,n,extra={})=>({id:id(n),work_id:workId,owner_user_id:A,product_type:"work",billing_interval:"one_time",active:true,listing_visibility:"unlisted",...extra});
const policy=(work_id,extra={})=>({work_id,author_id:A,mode:"subscriber_only",enabled:true,...extra});
const tables={
 parari_books:[work(S,"Free PAGE"),work(P,"Paid BOOK",{content:"[BOOK] book"}),work(PUB,"Public",{visibility:"public",is_public:true}),work(LEG,"Legacy",{visibility:"unlisted"}),work(STOP,"Disabled"),work(DEAD,"Deleted",{is_deleted:true}),work(OTHER,"Other author",{owner:B}),work(M,"Monthly"),work(DRAFT,"Inactive"),work(LOCK,"Conflict"),work(BADOWNER,"Mismatched owner",{owner:B}),work(X,"Normal"),work(REF,"Reference BOOK",{content:"[BOOK]\n[PAGE_REF id="+S+"]"}),work(PAST,"Expired",{expires_at:"2020-01-01"}),work(NULL,"Legacy no listing"),work(SERVICE,"Service"),work(NEWBOOK,"New BOOK",{content:"[BOOK]\ntitle: New\n\n[PAGE] One\nHello"}),work(WEB,"Website",{content:"[WEB] Website"}),work(STEP,"Course",{content:"[BOOK]\nmode: stepbook\n\n[PAGE_REF] "+S}),work(UNLISTED,"Unlisted",{visibility:"unlisted"}),work(INCONSISTENT,"Inconsistent",{is_public:true}),work(LOCAL,"Local tool",{content:"[PAGE] Video\n\n[VIDEO_MIXER]"}),work(APP,"Application",{application_enabled:true})],
 parari_work_subscription_policies:[policy(S),policy(PUB),policy(LEG,{mode:"public_opt_in"}),policy(STOP,{enabled:false}),policy(DEAD),policy(BADOWNER),policy(LOCK),policy(PAST)],
 commerce_products:[product(P,100),product(REF,101,{listing_visibility:"public"}),product(M,102,{product_type:"recurring",billing_interval:"monthly"}),product(DRAFT,103,{active:false}),product(LOCK,104),product(BADOWNER,105),product(OTHER,106,{owner_user_id:B}),product(DEAD,107),product(PUB,108),product(PAST,109),product(NULL,110,{listing_visibility:null}),product(SERVICE,111,{product_type:"service"})],
 profiles:[{user_id:A,display_name:"Author A"}],
};
let errorTable=null;const reads=[];
class Query{
 constructor(table){this.table=table;this.filters=[];this.sort=[];this.from=0;this.to=Infinity;}
 select(fields){this.fields=fields.split(",");return this;}
 eq(k,v){this.filters.push(r=>r[k]===v);return this;}
 in(k,v){this.filters.push(r=>v.includes(r[k]));return this;}
 or(expr){this.filters.push(expr==="is_deleted.is.null,is_deleted.eq.false"?r=>r.is_deleted==null||r.is_deleted===false:r=>r.active===true||r.listing_visibility!=null);return this;}
 order(k){this.sort.push(k);return this;}
 range(a,b){this.from=a;this.to=b;return this;}
 result(single=false){
  reads.push({table:this.table,fields:this.fields,from:this.from,to:this.to});
  if(this.table===errorTable)return {data:null,error:Error("read error")};
  const rows=tables[this.table].filter(r=>this.filters.every(f=>f(r))).sort((a,b)=>{for(const k of this.sort){if(a[k]!==b[k])return String(a[k]).localeCompare(String(b[k]));}return 0;}).slice(this.from,this.to+1).map(r=>Object.fromEntries(this.fields.map(f=>[f,r[f]])));
  return {data:single?rows[0]??null:rows,error:null};
 }
 maybeSingle(){return Promise.resolve(this.result(true));}
 then(resolve,reject){return Promise.resolve(this.result()).then(resolve,reject);}
}
const admin={from:table=>new Query(table),auth:{getUser:async token=>({data:{user:token==="author"?{id:A}:token==="other"?{id:B}:token==="guest"?{id:A,is_anonymous:true}:null},error:null})},rpc(){throw Error("no mutation permitted")}};
const locale=load("src/lib/parari/i18n/locale.ts"),auth=load("src/lib/parari/auth/returnTo.ts");
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":auth,"@/lib/parari/i18n/locale":locale});
const choices=load("src/lib/parari/workAccess/buttonChoices.ts",{"@/lib/parari/workSubscriptions/links":links});
const copies=load("src/lib/parari/workAccess/buttonCopy.ts").accessButtonCopy;
const common={"@/lib/billing/supabaseAdmin":{supabaseAdmin:admin}};
const fakeSales={saleWorkIsAvailable:w=>!w.is_deleted&&(!w.expires_at||Date.parse(w.expires_at)>Date.now()),protectedSaleWorkIds:async ids=>new Set(tables.commerce_products.filter(p=>p.product_type==="work"&&ids.includes(p.work_id)&&(p.active||p.listing_visibility!==null)).map(p=>p.work_id))};
const enrollment=load("src/lib/parari/workSubscriptions/enrollmentPolicy.ts");
// Load the real SSOT eligibility/format helpers used by the picker.
const Module=require("node:module"),originalLoad=Module._load,originalResolve=Module._resolveFilename;
Module._load=function(name,...args){
 if(name==="server-only")return {};
 if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:admin};
 if(name==="@/lib/parari/sales/server")return fakeSales;
 return originalLoad.call(this,name,...args);
};
Module._resolveFilename=function(name,...args){return originalResolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args);};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const realOffer=require("../src/lib/parari/workSubscriptions/offerServer.ts");
const server=load("src/lib/parari/workAccess/buttonChoicesServer.ts",{...common,"@/lib/parari/sales/server":fakeSales,"@/lib/parari/workSubscriptions/offerServer":realOffer,
 "@/lib/parari/workSubscriptions/enrollmentPolicy":enrollment,
 "@/lib/parari/workSubscriptions/links":links,
 "./buttonChoices":choices});
const route=load("src/app/api/works/access-link-choices/route.ts",{"next/server":{NextResponse:{json:(data,opts)=>({data,...opts})}},"@/lib/parari/workAccess/buttonChoicesServer":server,"@/lib/parari/workAccess/buttonChoices":choices});
const request=(token,offset=0)=>({headers:new Headers(token?{Authorization:"Bearer "+token}:{}),nextUrl:new URL("https://test.invalid/?offset="+offset)});
(async()=>{
 assert.equal((await route.GET(request(null))).status,401);
 assert.equal((await route.GET(request("invalid"))).status,401);
 assert.equal((await route.GET(request("guest"))).status,401);
 assert.equal(reads.length,0,"unauthenticated reads");
 for(const invalid of [-1,0.5,NaN,3,10025])assert.equal((await route.GET(request("author",invalid))).status,400);
 const result=await route.GET(request("author"));
 assert.equal(result.status,200);assert.equal(result.headers["Cache-Control"],"private, no-store");
 assert.deepEqual(result.data.choices.map(c=>c.workId),[S,P,REF]);
 assert.deepEqual(result.data.choices.map(c=>c.kind),["subscription","purchase","purchase"]);
 assert.equal(result.data.more,false);
 const setup=new Map(result.data.setup.map(w=>[w.workId,w]));
 assert.deepEqual(setup.get(X),{workId:X,title:"Normal",subscription:true,purchase:true});
 assert.deepEqual(setup.get(NEWBOOK),{workId:NEWBOOK,title:"New BOOK",subscription:true,purchase:true});
 assert.deepEqual(setup.get(STOP),{workId:STOP,title:"Disabled",subscription:true,purchase:false});
 assert.deepEqual(setup.get(DRAFT),{workId:DRAFT,title:"Inactive",subscription:false,purchase:true});
 assert.deepEqual(setup.get(APP),{workId:APP,title:"Application",subscription:false,purchase:true});
 for(const denied of [PUB,LEG,DEAD,OTHER,LOCK,BADOWNER,PAST,WEB,STEP,UNLISTED,INCONSISTENT,LOCAL])assert.equal(setup.has(denied),false,denied);
 // Existing private work can become ready without changing its SSOT or title.
 tables.parari_work_subscription_policies.push(policy(X));
 const configured=await route.GET(request("author"));
 assert.ok(configured.data.choices.some(c=>c.workId===X&&c.kind==="subscription"));
 assert.ok(!configured.data.setup.some(c=>c.workId===X));
 tables.parari_work_subscription_policies.pop();
 assert.equal(choices.parseAccessButtonSetup({workId:"//evil",title:"bad",subscription:true,purchase:false}),null);
 assert.ok(!JSON.stringify(result).includes("[PAGE]")&&!JSON.stringify(result).includes("owner_user_id"));
 assert.equal(choices.accessButtonHref(result.data.choices[0]),links.registrationHref("subscribe",S));
 assert.equal(choices.accessButtonHref(result.data.choices[0],true),links.registrationHref("continue",S));
 assert.equal(choices.accessButtonHref(result.data.choices[1]),"/buy/"+id(100));
 assert.equal(choices.accessButtonHref(result.data.choices[1],true),null);
 assert.equal(choices.parseAccessButtonChoice({kind:"purchase",workId:S,title:"bad",productId:"//external.test"}),null);
 const other=await route.GET(request("other"));assert.deepEqual(other.data.choices.map(c=>c.workId),[OTHER]);assert.equal(other.data.setup.length,0);
 errorTable="commerce_products";assert.equal((await route.GET(request("author"))).status,503);errorTable=null;
 for(let n=200;n<251;n++){const w=id(n);tables.parari_books.push(work(w,"Sale "+n));tables.commerce_products.push(product(w,n+1000));}
 const page1=await route.GET(request("author",0)),page2=await route.GET(request("author",25)),page3=await route.GET(request("author",50));
 assert.ok(page1.data.more);assert.ok(page2.data.more);assert.equal(page3.data.more,false);
 const all=[...page1.data.choices,...page2.data.choices,...page3.data.choices];assert.equal(all.length,54);
 assert.equal(new Set(all.map(c=>c.workId)).size,54);
 assert.ok(reads.some(r=>r.table==="parari_books"&&r.from===25&&r.to===49));
 const allSetup=[...page1.data.setup,...page2.data.setup,...page3.data.setup];
 assert.equal(new Set(allSetup.map(c=>c.workId)).size,allSetup.length);
 assert.equal(new Set([...all,...allSetup].map(c=>c.workId)).size,all.length+allSetup.length);
 for(const {code} of locale.UI_LOCALES){assert.equal(Object.keys(copies[code]).length,9);assert.ok(Object.values(copies[code]).every(s=>s.trim()));}
 console.log("Unified BUTTON candidate API: owner auth, 10 locales, current private-only subscriptions, active one-time PAGE/BOOK listings, reference BOOK, rejected legacy/private conflicts and wrong owners, private PAGE/BOOK discovery before settings, direct setup navigation, bounded work-first pagination, safe URL derivation, no writes or SSOT projection passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
