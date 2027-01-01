// Real bookshelf + subscription session/load hook. No production account or DB writes.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),React=require("react"),{JSDOM}=require("jsdom"),{createRoot}=require("react-dom/client");
const dom=new JSDOM("<div id='root'></div>",{url:"https://preview.parari.app/my/bookshelf?tab=subscriptions",pretendToBeVisual:true});
global.window=dom.window;global.document=dom.window.document;global.location=dom.window.location;global.IS_REACT_ACT_ENVIRONMENT=true;
const act=React.act,root=createRoot(document.getElementById("root")),base=path.resolve(__dirname,"..");
function load(file,imports={}){const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(base,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);return m.exports;}
const locale=load("src/lib/parari/i18n/locale.ts"),config=load("src/lib/parari/workSubscriptions/managementConfig.ts"),mgmt=load("src/lib/parari/workSubscriptions/managementCopy.ts",{"./managementConfig":config}),copy=load("src/lib/parari/workSubscriptions/readerListCopy.ts"),news=load("src/lib/parari/newsletter/subscribeCopy.ts"),contact=load("src/lib/parari/customerContacts/newsletterContactCopy.ts"),reading=load("src/lib/parari/newsletter/readingStatus.ts");
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":load("src/lib/parari/auth/returnTo.ts"),"@/lib/parari/i18n/locale":locale});
const newsletterLinks=load("src/lib/parari/customerContacts/newsletterContactLinks.ts",{"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/i18n/locale":locale});
let session={access_token:"reader",user:{id:"reader"}},callbacks=new Set();
let fixtureActive=false;
const emptyQuery=(table)=>{const q={then(resolve){
 const data=fixtureActive&&session?.user.id==="reader"?(
  table==="user_bookshelf"?[{book_id:id(300),type:"viewed",created_at:date},{book_id:id(301),type:"viewed",created_at:date},{book_id:id(302),type:"read_later",created_at:date}]:
  table==="user_shelves"?[{id:id(350),name:"Personal QA Shelf",sort_order:0}]:
  table==="user_shelf_items"?[{shelf_id:id(350),book_id:id(304),sort_order:0}]:[]):[];
 return Promise.resolve({data,error:null}).then(resolve)}};for(const method of ["select","eq","in","order","range","limit","or"])q[method]=()=>q;return q;};
const supabase={from:emptyQuery,auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{callbacks.add(cb);return {data:{subscription:{unsubscribe(){callbacks.delete(cb);}}}};}}};
const auth=load("src/components/parari/workSubscriptions/useSubscriptionSession.ts",{"@/lib/supabaseClient":{supabase}});
const hook=load("src/components/parari/workSubscriptions/useSubscribedWorks.ts",{"./useSubscriptionSession":auth,"@/lib/parari/workSubscriptions/managementConfig":config});
const common={"@/lib/supabaseClient":{supabase},"@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:"ja",t:key=>key})}};
const nil=()=>null;
const {default:Shelf}=load("src/app/my/bookshelf/Bookshelf.tsx",{
 ...common,"next/link":({children,...props})=>React.createElement("a",props,children),
 "@/components/parari/settings/PublicLocaleSelect":nil,"@/components/parari/navigation/MyAreaHeader":nil,"@/components/parari/navigation/LibraryV2Menu":nil,
 "@/components/parari/hooks/useParariExperience":()=>({studioEnabled:true,loading:false}),"@/components/parari/navigation/workspacePalette":{WORKSPACE_PALETTE:{library:{tabActive:"active"}}},
 "@/lib/parariParse":{parseParari:()=>{throw Error("ordinary subscriber SSOT must not be parsed by the shelf")}},
 "@/components/parari/stepbook/StepbookControls":{StepbookShelf:nil},"@/components/parari/announcements/BookshelfAnnouncements":nil,
 "@/components/parari/newsletter/NewsletterReadingControls":load("src/components/parari/newsletter/NewsletterReadingControls.tsx",{...common,"@/lib/parari/newsletter/readingStatus":reading}),
 "@/lib/parari/newsletter/subscriptionsClient":load("src/lib/parari/newsletter/subscriptionsClient.ts",common),"@/lib/parari/customerContacts/newsletterContactLinks":newsletterLinks,
 "@/lib/parari/customerContacts/newsletterContactCopy":contact,"@/lib/parari/newsletter/subscribeCopy":news,"@/components/parari/workSubscriptions/useSubscribedWorks":hook,
 "@/lib/parari/workSubscriptions/managementCopy":mgmt,"@/lib/parari/workSubscriptions/readerListCopy":copy,"@/lib/parari/i18n/locale":locale,
});
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),date="2026-12-28T00:00:00Z";
const ordinary=(n,title)=>({workId:id(n),authorId:id(991),title,authorName:"QA author",registeredAt:date,shareValid:false});
let rows=[ordinary(1,"Ordinary PAGE"),ordinary(2,"Ordinary BOOK"),ordinary(3,null),...Array.from({length:48},(_,i)=>ordinary(i+4,"Additional "+i))];
let newsletterRows=[{id:id(100),title:"Free newsletter",owner:id(991),cover_image:"https://fixture.invalid/free.jpg",subscriptionTier:"free",readingStatus:"unopened"},{id:id(101),title:"Paid newsletter",owner:id(991),cover_image:null,subscriptionTier:"paid",monthlyBilling:{amount:100,currency:"JPY"},readingStatus:"opened"},{id:id(102),title:"Unavailable newsletter",owner:id(991),available:false}];
let failWorks=false,failNewsletter=false,failCovers=false,requests=[],hold=null;
const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>structuredClone(body)});
global.fetch=async(url,opts={})=>{
 requests.push({url,method:opts.method??"GET",auth:opts.headers?.Authorization});
 if(url.startsWith("/api/works/subscription-preferences")){
  assert.equal(opts.method??"GET","GET");assert.equal(opts.cache,"no-store");
  const params=new URL(url,"https://fixture.invalid").searchParams;assert.equal(params.get("scope"),"works");const offset=Number(params.get("offset"));
  if(failWorks)return response({ok:false},503);
  const selected=opts.headers.Authorization==="Bearer reader"?rows:opts.headers.Authorization==="Bearer other"?[ordinary(98,"Other account BOOK")]:[];
  const result=response({ok:true,scope:"works",offset,total:selected.length,rows:selected.slice(offset,offset+config.SUBSCRIBER_PAGE_SIZE)});
  if(hold&&opts.headers.Authorization==="Bearer reader"){const pending=hold;hold=null;await pending;}
  return result;
 }
 if(url==="/api/newsletter/subscriptions"){
  if(opts.method==="DELETE"){newsletterRows=newsletterRows.filter(x=>x.id!==JSON.parse(opts.body).bookId);return response({ok:true});}
  return failNewsletter?response({ok:false},503):response({books:newsletterRows});
 }
 if(url==="/api/newsletter/issues")return response({tests:[{id:id(200),title:"Test issue",issueTitle:"Test",sentAt:date}]});
 if(url==="/api/library-v2")return response({follows:[],stars:fixtureActive?[{work_id:id(303),created_at:date}]:[],reading:[],categories:[],categoryItems:[]});
 if(url==="/api/library-v2/cards"){
  assert.equal(opts.method,"POST");assert.equal(opts.cache,"no-store");
  const body=JSON.parse(opts.body);
  if(body.scope==="subscriptions"){
   assert.ok(body.workIds.length<=config.SUBSCRIBER_PAGE_SIZE);
   const selected=opts.headers.Authorization==="Bearer reader"?rows:opts.headers.Authorization==="Bearer other"?[ordinary(98,"Other account BOOK")]:[];
   assert.ok(body.workIds.every(id=>selected.some(row=>row.workId===id&&row.title!==null)));
   if(failCovers)return response({ok:false},503);
   const cards=selected.filter(row=>body.workIds.includes(row.workId)).map(row=>({id:row.workId,owner:row.authorId,title:row.title,cover_image:row.workId===id(4)?null:"https://fixture.invalid/"+row.workId+".jpg"}));
   return response({ok:true,cards});
  }
  assert.equal(opts.headers.Authorization,"Bearer reader");
  const cards=[["Unlisted brief",300],["Subscriber full",301],["Later only",302],["Favorite only",303],["Personal only",304]].map(([title,n])=>({id:id(n),title,owner:id(991),cover_image:"https://example.com/"+n+".jpg"}));
  const requested=JSON.parse(opts.body).workIds;assert.equal(new Set(requested).size,5);
  return response({ok:true,cards:cards.filter(card=>requested.includes(card.id))});
 }
 throw Error("unexpected fetch: "+url);
};
const screen=()=>document.getElementById("root").textContent,section=title=>[...document.querySelectorAll("section")].find(s=>s.querySelector(":scope > div > h2, :scope > h2")?.textContent===title),link=(el,title)=>[...el.querySelectorAll("a")].find(a=>a.textContent.includes(title));
const click=async el=>{assert.ok(el);await act(async()=>el.click());};
const refresh=()=>act(async()=>window.dispatchEvent(new window.Event("focus")));
(async()=>{
 for(const {code} of locale.UI_LOCALES){assert.ok(mgmt.workSubscriberCopy(code).empty);assert.ok(copy.readerListCopy(code).title);assert.ok(news.subscribeCopy(code).shelf);}
 await act(async()=>root.render(React.createElement(Shelf)));
 let ordinarySection=section("PAGE / BOOK"),newsletterSection=section("NEWSLETTER");assert.ok(ordinarySection&&newsletterSection);
 assert.equal(link(ordinarySection,"Ordinary PAGE").getAttribute("href"),"/p/"+id(1));assert.equal(link(ordinarySection,"Ordinary BOOK").getAttribute("href"),"/p/"+id(2));
 assert.equal(link(ordinarySection,"Ordinary PAGE").querySelector("img")?.getAttribute("src"),"https://fixture.invalid/"+id(1)+".jpg");
 assert.equal(link(ordinarySection,"Ordinary BOOK").querySelector("img")?.getAttribute("src"),"https://fixture.invalid/"+id(2)+".jpg");
 assert.ok(!link(ordinarySection,"Additional 0").querySelector("img"));
 assert.equal(link(newsletterSection,"Free newsletter").querySelector("img")?.getAttribute("src"),"https://fixture.invalid/free.jpg");
 assert.ok(screen().includes("QA author"));assert.ok(!document.querySelector(`a[href='/p/${id(3)}']`));assert.ok(screen().includes(mgmt.workSubscriberCopy("ja").unknownWork));
 assert.ok([...document.querySelectorAll("a")].some(a=>a.getAttribute("href").startsWith("/my/work-subscriptions")));
 assert.deepEqual(requests.filter(r=>r.url.startsWith("/api/works/subscription-preferences")).map(r=>new URL(r.url,"https://fixture.invalid").searchParams.get("offset")),["0","50"]);
 await click(ordinarySection.querySelector("button"));assert.ok(link(section("PAGE / BOOK"),"Additional 47"));
 assert.ok(section("NEWSLETTER").querySelector('.bg-red-500'));assert.ok(section("NEWSLETTER").querySelector('.bg-yellow-400'));assert.ok(screen().includes("有料購読中"));assert.ok(screen().includes("無料購読中"));assert.ok(screen().includes("100"));assert.ok(screen().includes("Test issue"));
 assert.ok(link(newsletterSection,"購読管理").getAttribute("href").includes("/join/newsletter/"));
 // Cards are optional, lists remain available, and a later refresh recovers them.
 failCovers=true;await refresh();assert.ok(link(section("PAGE / BOOK"),"Ordinary BOOK"));assert.ok(!link(section("PAGE / BOOK"),"Ordinary BOOK").querySelector("img"));assert.ok(link(section("NEWSLETTER"),"Free newsletter").querySelector("img"));
 failCovers=false;await refresh();assert.equal(link(section("PAGE / BOOK"),"Ordinary BOOK").querySelector("img")?.getAttribute("src"),"https://fixture.invalid/"+id(2)+".jpg");
 // A management-side cancellation changes the canonical read result on focus.
 rows=rows.filter(r=>r.workId!==id(1));await refresh();assert.ok(!link(section("PAGE / BOOK"),"Ordinary PAGE"));assert.ok(link(section("PAGE / BOOK"),"Ordinary BOOK"));
 // Failure is independent: no fake empty state or loss of the newsletter UI.
 failWorks=true;await refresh();assert.ok(section("PAGE / BOOK").textContent.includes(mgmt.workSubscriberCopy("ja").unavailable));assert.ok(link(section("NEWSLETTER"),"Paid newsletter"));
 failWorks=false;failNewsletter=true;await refresh();assert.ok(link(section("PAGE / BOOK"),"Ordinary BOOK"));failNewsletter=false;
 // Both whitepaper-like works appear in history, without raw SSOT. Each
 // other saved-record source resolves through the same card projection.
 fixtureActive=true;
 const tab=name=>[...document.querySelectorAll('[role="tab"]')].find(b=>b.textContent===name);
 await click(tab("shelf.history"));
 assert.ok(link(section("shelf.recent"),"Unlisted brief"));assert.ok(link(section("shelf.recent"),"Subscriber full"));
 assert.ok(link(section("library.later"),"Later only"));assert.ok(link(section("library.favorite"),"Favorite only"));
 assert.ok(section("shelf.recent").querySelector("img[src='https://example.com/300.jpg']"));
 await click(tab("shelf.shelves"));assert.ok(link(section("Personal QA Shelf"),"Personal only"));
 fixtureActive=false;
 await click([...document.querySelectorAll('[role="tab"]')].find(b=>b.textContent===news.subscribeCopy("ja").shelf));
 // Race: an old in-flight request must not repopulate the new account's shelf.
 let release;hold=new Promise(resolve=>{release=resolve;});await refresh();
 session={access_token:"other",user:{id:"other"}};await act(async()=>[...callbacks].forEach(cb=>cb("SIGNED_IN",session)));
 assert.equal(link(section("PAGE / BOOK"),"Other account BOOK").querySelector("img")?.getAttribute("src"),"https://fixture.invalid/"+id(98)+".jpg");assert.ok(!screen().includes("Ordinary BOOK"));assert.ok(!document.querySelector("img[src='https://fixture.invalid/"+id(2)+".jpg']"));await act(async()=>release());assert.ok(!screen().includes("Ordinary BOOK"));
 session=null;await act(async()=>[...callbacks].forEach(cb=>cb("SIGNED_OUT",null)));assert.ok(!screen().includes("Other account BOOK"));
 assert.ok(requests.filter(r=>r.url.startsWith("/api/works/subscription-preferences")).every(r=>r.method==="GET"));
 await act(async()=>root.unmount());console.log("PASS: ordinary PAGE/BOOK covers and fallback, existing NEWSLETTER shelf, pagination, safe links, null title, 10 locales, cancellation refresh, independent failure and account-switch race (real React DOM, simulated API/Auth).");
})().catch(e=>{console.error(e);process.exitCode=1});
