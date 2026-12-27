// Actual CONTACT page, navigation and scoped session with synthetic network/DOM.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),React=require("react"),{JSDOM}=require("jsdom"),{createRoot}=require("react-dom/client");
const act=React.act??require("react-dom/test-utils").act,rootDir=path.resolve(__dirname,"..");
const dom=new JSDOM("<div id='root'></div>",{url:"https://preview.example.invalid/my/contacts"});
global.window=dom.window;global.document=dom.window.document;global.location=dom.window.location;global.IS_REACT_ACT_ENVIRONMENT=true;
window.confirm=()=>true;
function load(file,imports={}){const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(rootDir,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);return m.exports;}
const P="src/lib/parari/customerContacts/",locale=load("src/lib/parari/i18n/locale.ts"),config=load("src/lib/parari/workSubscriptions/managementConfig.ts"),copy=load("src/lib/parari/workSubscriptions/managementCopy.ts",{"./managementConfig":config}),contacts=load(P+"contactsCopy.ts"),types=load(P+"contactsTypes.ts");
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":{safeAuthReturnTo:x=>x},"@/lib/parari/i18n/locale":locale});
for(const {code} of locale.UI_LOCALES){assert.equal(Object.keys(contacts.contactsCopy(code)).length,23);assert.ok(Object.values(contacts.contactsCopy(code)).every(Boolean));}
const A="00000000-0000-4000-8000-000000000001",W="00000000-0000-4000-8000-000000000002",N="00000000-0000-4000-8000-000000000003",stamp="2026-12-26T00:00:00Z";
let session={access_token:"author",user:{id:A}},callback=null,requests=[],downloads=[],pendingCsv=null,blockCsv=false;
const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{callback=cb;return {data:{subscription:{unsubscribe(){if(callback===cb)callback=null;}}}}}}};
const hook=load("src/components/parari/workSubscriptions/useSubscriptionSession.ts",{"@/lib/supabaseClient":{supabase}});
const pref={"@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:"ja",t:x=>x})},"@/lib/parari/customerContacts/contactsCopy":contacts};
const Tabs=load("src/components/parari/navigation/ManagementTabs.tsx",{...pref,"@/components/parari/hooks/useParariExperience":{__esModule:true,default:()=>({studioEnabled:true})},"@/components/parari/navigation/ParariTabs":{__esModule:true,default:({items,active})=>React.createElement("nav",null,items.map(x=>React.createElement("a",{key:x.key,href:x.href,"aria-current":x.key===active?"page":undefined},x.label)))}}).default;
const Page=load("src/app/my/contacts/page.tsx",{...pref,"@/components/parari/workSubscriptions/useSubscriptionSession":hook,"@/components/parari/navigation/MyAreaHeader":{__esModule:true,default:({navigation})=>React.createElement("header",null,navigation)},"@/components/parari/navigation/ManagementTabs":{__esModule:true,default:Tabs},"@/lib/parari/workSubscriptions/managementCopy":copy,"@/lib/parari/i18n/locale":locale,"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/customerContacts/contactsTypes":types}).default;
const rows=[{key:"contact-1",guest:false,email:"allowed@example.invalid",marketing:true,firstAt:stamp,latestAt:stamp,relations:[{kind:"work",sourceId:W,title:"QA work",status:"subscribed",registeredAt:stamp},{kind:"newsletter",sourceId:N,title:"QA newsletter",status:"paid",registeredAt:stamp}]},{key:"guest-12345",guest:true,email:null,marketing:false,firstAt:stamp,latestAt:stamp,relations:[{kind:"application",sourceId:W,title:"Guest form",recordRef:"12abcd34",status:"confirmed",registeredAt:stamp}]}];
const downloadResponse=()=>({ok:true,status:200,headers:new Headers({"content-type":"text/csv; charset=utf-8"}),blob:async()=>new Blob(["email\r\nallowed@example.invalid\r\n"])});
global.fetch=async(url,opts)=>{
 requests.push({url,token:opts.headers.Authorization,body:opts.body?JSON.parse(opts.body):null});
 if(url.includes("format=csv"))return blockCsv?new Promise(r=>{pendingCsv=r}):downloadResponse();
 if(opts.headers.Authorization!=="Bearer author")return {ok:false,status:403,json:async()=>({ok:false,code:"unverified"})};
 const filter=JSON.parse(opts.body).filter;
 const filtered=filter==="guest"?[rows[1]]:rows;
 return {ok:true,status:200,json:async()=>({ok:true,rows:filtered,summary:{registeredCustomers:1,guestRecords:1,marketingCustomers:1,byKind:{work:1,newsletter:1,application:0,purchase:0,contract:0}},total:filtered.length,offset:0,pageSize:25})};
};
const origClick=window.HTMLAnchorElement.prototype.click;
window.HTMLAnchorElement.prototype.click=function(){if(this.download){downloads.push(this.download);return;}return origClick.call(this)};
const root=createRoot(document.getElementById("root")),screen=()=>document.getElementById("root").textContent,button=t=>[...document.querySelectorAll("button")].find(x=>x.textContent===t);
(async()=>{
 await act(async()=>root.render(React.createElement(Page)));
 assert.ok(screen().includes("allowed@example.invalid"));assert.ok(screen().includes("登録顧客（重複なし）"));assert.ok(document.querySelector('a[aria-current="page"][href="/my/contacts"]'));
 assert.ok(document.querySelector('a[href*="/subscription/subscribers"]'));assert.ok(document.querySelector('a[href*="/my/newsletter-contacts/"]'));
 const select=document.querySelector("select");
 await act(async()=>{select.value="guest";select.dispatchEvent(new window.Event("change",{bubbles:true}));});
 assert.equal(requests.at(-1).body.filter,"guest");assert.ok(!screen().includes("allowed@example.invalid"));assert.ok(screen().includes("Guest form"));
 await act(async()=>button("販促許諾者のCSVを出力").click());
 assert.deepEqual(downloads,["parari-marketing-contacts.csv"]);assert.equal(requests.at(-1).url,"/api/customer-contacts?format=csv");assert.equal(requests.at(-1).body,null);
 blockCsv=true;await act(async()=>button("販促許諾者のCSVを出力").click());assert.ok(pendingCsv);
 session={access_token:"other",user:{id:"other"}};
 await act(async()=>callback("SIGNED_IN",session));assert.ok(!screen().includes("Guest form"));assert.ok(!screen().includes("allowed@example.invalid"));
 await act(async()=>pendingCsv(downloadResponse()));assert.equal(downloads.length,1,"old session cannot download after switching");
 await act(async()=>root.unmount());
 console.log("PASS: ten locales, STUDIO CONTACT navigation, current-scope view, source links, filtering, explicit fresh CSV, session switch blocks stale display/download.");
})().catch(e=>{console.error(e);process.exitCode=1});
