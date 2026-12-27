// Actual owner and reader React pages, simulated sessions / network.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),React=require("react"),{JSDOM}=require("jsdom"),{createRoot}=require("react-dom/client");
const act=React.act??require("react-dom/test-utils").act;
const rootDir=path.resolve(__dirname,"..");
const dom=new JSDOM("<div id='root'></div>",{url:"https://preview.parari.app/my/works/00000000-0000-4000-8000-000000000003/subscription/subscribers"});
global.window=dom.window;global.document=dom.window.document;global.location=dom.window.location;global.IS_REACT_ACT_ENVIRONMENT=true;
window.confirm=()=>true;
function load(file,imports={}){const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(rootDir,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);return m.exports;}
const W="00000000-0000-4000-8000-000000000003",A="00000000-0000-4000-8000-000000000001",ts0="2026-12-25T12:00:00Z";
const config=load("src/lib/parari/workSubscriptions/managementConfig.ts");
const locale=load("src/lib/parari/i18n/locale.ts"),copy=load("src/lib/parari/workSubscriptions/managementCopy.ts",{"./managementConfig":config});
const authReturn={safeAuthReturnTo:x=>x};
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":authReturn,"@/lib/parari/i18n/locale":locale});
let session={access_token:"author",user:{id:A}},callback=null,posts=[],downloads=[],fetches=[],stopped=false,cancelled=false,newsletterCancelled=false;
const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{callback=cb;return {data:{subscription:{unsubscribe(){if(callback===cb)callback=null;}}}}}}};
const hook=load("src/components/parari/workSubscriptions/useSubscriptionSession.ts",{"@/lib/supabaseClient":{supabase}});
const newsletterCopy=load("src/lib/parari/customerContacts/newsletterContactCopy.ts"),newsletterLinks=load("src/lib/parari/customerContacts/newsletterContactLinks.ts",{"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/i18n/locale":locale});
const common={"@/lib/parari/customerContacts/newsletterContactCopy":newsletterCopy,"@/lib/parari/customerContacts/newsletterContactLinks":newsletterLinks,"next/navigation":{useParams:()=>({id:W})},"@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:"ja"}),getPreferredUiLocale:()=>"ja"},"@/components/parari/workSubscriptions/useSubscriptionSession":hook,"@/lib/parari/workSubscriptions/managementCopy":copy,"@/lib/parari/workSubscriptions/managementConfig":config,"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/i18n/locale":locale};
common["@/lib/parari/workSubscriptions/copy"]=load("src/lib/parari/workSubscriptions/copy.ts");
common["@/components/parari/workSubscriptions/SubscriptionContactControls"]=load("src/components/parari/workSubscriptions/SubscriptionContactControls.tsx",common);
const {default:AuthorPage}=load("src/app/my/works/[id]/subscription/subscribers/page.tsx",common),{default:ReaderPage}=load("src/app/my/work-subscriptions/page.tsx",common);
const originalClick=window.HTMLAnchorElement.prototype.click;
window.HTMLAnchorElement.prototype.click=function(){if(this.download){downloads.push(this.download);return;}return originalClick.call(this);};
global.fetch=async(url,opts)=>{
 fetches.push([url,opts.headers.Authorization]);
 if(url.includes("/subscribers")){
  if(opts.headers.Authorization!=="Bearer author")return {status:404,ok:false,json:async()=>({ok:false})};
  if(url.includes("format=csv"))return {status:200,ok:true,headers:new Headers({"content-type":"text/csv; charset=utf-8"}),blob:async()=>new Blob(["email\nallowed@example.invalid"])};
  return {status:200,ok:true,json:async()=>({ok:true,work:{id:W,title:"Synthetic work",enabled:true},total:3,offset:0,rows:[{email:"allowed@example.invalid",registeredAt:ts0,marketing:"allowed"},{email:"notallowed@example.invalid",registeredAt:ts0,marketing:"not_allowed"},{email:null,registeredAt:ts0,marketing:"recheck"}]})};
 }
 if(opts.method==="DELETE"){assert.equal(url,"/api/newsletter/subscriptions");posts.push(JSON.parse(opts.body));newsletterCancelled=true;return {status:200,ok:true,json:async()=>({ok:true})};}
 if(opts.method==="POST"){const data=JSON.parse(opts.body);posts.push(data);if(data.action==="revoke_marketing")stopped=true;else if(data.action==="cancel_work")cancelled=true;return {status:200,ok:true,json:async()=>({ok:true})};}
 const scope=url.includes("scope=marketing")?"marketing":url.includes("scope=newsletter")?"newsletter":"works";
 const rows=scope==="marketing"?(stopped?[]:[{authorId:A,authorName:"Synthetic author",changedAt:ts0,valid:true}]):scope==="newsletter"?(newsletterCancelled?[]:[{bookId:W,title:"Synthetic newsletter",authorName:"Synthetic author",registeredAt:ts0,shareValid:true,paid:false},{bookId:A,title:"Paid newsletter",authorName:"Synthetic author",registeredAt:ts0,shareValid:true,paid:true}]):(cancelled?[]:[{workId:W,title:"Synthetic work",authorId:A,authorName:"Synthetic author",registeredAt:ts0,shareValid:true}]);
 return {status:200,ok:true,json:async()=>({ok:true,scope,rows,total:rows.length,offset:0})};
};
const root=createRoot(document.getElementById("root")),button=label=>[...document.querySelectorAll("button")].find(x=>x.textContent===label),screen=()=>document.getElementById("root").textContent;
const click=async el=>{assert.ok(el);await act(async()=>el.click());};
(async()=>{
 await act(async()=>root.render(React.createElement(AuthorPage)));
 assert.ok(screen().includes("allowed@example.invalid"));assert.ok(screen().includes("同意なし"));assert.ok(screen().includes("再確認が必要"));assert.ok(screen().includes("有効な購読者"));assert.equal(posts.length,0);
 await click(button("販促許諾者のCSVを出力"));assert.deepEqual(downloads,["parari-marketing-"+W+".csv"]);
 session={access_token:"other",user:{id:"other"}};
 await act(async()=>callback("SIGNED_IN",session));assert.ok(!screen().includes("allowed@example.invalid"),"account switch clears old contact data");
 assert.ok(screen().includes("処理できませんでした"));
 await act(async()=>root.render(null));
 session={access_token:"reader",user:{id:"reader"}};dom.reconfigure({url:"https://preview.parari.app/my/work-subscriptions?scope=marketing"});
 await act(async()=>root.render(React.createElement(ReaderPage)));assert.ok(screen().includes("Synthetic author"));assert.ok(button("販促メールを停止"));
 await click(button("販促メールを停止"));assert.equal(posts.length,0);await click(button("停止する"));assert.deepEqual(posts[0],{action:"revoke_marketing",confirmed:true,authorId:A});assert.ok(screen().includes("該当する登録はありません"));
 await click(button("購読中の作品"));assert.ok(screen().includes("Synthetic work"));assert.ok(screen().includes("Synthetic newsletter"));assert.ok(document.querySelector('a[href*="/join/newsletter/"]'));assert.ok(document.querySelector('a[href*="/join/work/"]'));assert.ok(document.querySelector('a[href*="/my/purchases"]'));assert.ok(!button("NEWSLETTER"));
 await click(button("購読取消"));assert.deepEqual(posts[1],{action:"cancel_work",confirmed:true,workId:W});assert.ok(screen().includes("Synthetic newsletter"));
 await click(button("購読取消"));assert.deepEqual(posts[2],{bookId:W});assert.ok(!screen().includes("Synthetic newsletter"));assert.ok(screen().includes("該当する登録はありません"));assert.equal(posts.length,3);
 await act(async()=>root.unmount());console.log("STEP 4 React UI passed: subscriber status, explicit marketing CSV, account-switch privacy, unified reader subscription view, independent marketing withdrawal and ordinary/newsletter cancellation.");
})().catch(e=>{console.error(e);process.exitCode=1;});
