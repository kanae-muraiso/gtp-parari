// Actual read status API, reader BUTTON rendering and buy-return page with synthetic DB/session/DOM.
// No provider requests, real payments or database writes.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),React=require("react"),{JSDOM}=require("jsdom"),{createRoot}=require("react-dom/client"),{renderToStaticMarkup}=require("react-dom/server");
const repo=path.resolve(__dirname,"..");
function load(file,imports={},windowOverride){
 const {outputText}=ts.transpileModule(fs.readFileSync(path.join(repo,file),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});
 const m={exports:{}};
 new Function("require","module","exports","window",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:require(name),m,m.exports,windowOverride??global.window);return m.exports;
}
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),A=id(1),R=id(2),S=id(3),P=id(4),PD=id(5),M=id(6),OTHER=id(7);
const locale=load("src/lib/parari/i18n/locale.ts"),auth=load("src/lib/parari/auth/returnTo.ts");
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":auth,"@/lib/parari/i18n/locale":locale});
const copies=load("src/lib/parari/workAccess/buttonCopy.ts");
const base={"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/i18n/locale":locale,"@/lib/parari/workAccess/buttonCopy":copies};
const helpers=load("src/lib/parari/workAccess/buttonReadLink.ts",base);
base["@/lib/parari/workAccess/buttonReadLink"]=helpers;
const work=(id,extra={})=>({id,owner:A,content:"[PAGE] secret SSOT",visibility:"private",is_public:false,is_deleted:false,expires_at:null,application_enabled:false,...extra});
const tables={parari_books:[work(S),work(P)],commerce_products:[{id:PD,work_id:P,owner_user_id:A,product_type:"work",billing_interval:"one_time",active:false},{id:M,work_id:P,owner_user_id:A,product_type:"work",billing_interval:"monthly"}]};
let policy={mode:"subscriber_only",enabled:true,author_id:A},active=false,paid=false,dbError=false,protectedPaid=false;
const admin={from(table){return {select(){return this},eq(k,v){this.key=k;this.value=v;return this},async maybeSingle(){if(dbError)return {error:Error("offline")};return {data:tables[table].find(r=>r[this.key]===this.value)??null,error:null}}}},rpc(){throw Error("no writes")}};
const policyStore={workSubscriptionPolicy:async id=>id===S?policy:null,protectedSubscriptionWorkIds:async ids=>new Set(protectedPaid?ids:[])};
const actor=token=>token==="reader"?{id:R}:token==="owner"?{id:A}:null;
const server=load("src/lib/parari/workAccess/buttonReadServer.ts",{...base,
"@/lib/billing/supabaseAdmin":{supabaseAdmin:admin},"@/lib/parari/workSubscriptions/offerServer":{subscriptionActor:async token=>actor(token)},
 "@/lib/parari/workSubscriptions/policyStore":policyStore,"@/lib/parari/workSubscriptions/enrollmentPolicy":load("src/lib/parari/workSubscriptions/enrollmentPolicy.ts"),
 "@/lib/parari/workSubscriptions/accessServer":{subscriptionReaderDecision:async(w,user)=>user===w.owner?"owner":active&&user===R?"subscriber":"locked"},
 "@/lib/parari/sales/server":{saleWorkIsAvailable:w=>!w.is_deleted&&(!w.expires_at||Date.parse(w.expires_at)>Date.now()),canReadPurchasedWork:async(w,token)=>actor(token)?.id===w.owner||paid&&token==="reader"}});
const route=load("src/app/api/works/access-link-read/route.ts",{...base,"@/lib/parari/workAccess/buttonReadServer":server,"next/server":{NextResponse:{json:(data,options)=>({data,status:options.status??200,...options})}}});
const request=(kind,id,token)=>({nextUrl:new URL("https://test.invalid/?"+new URLSearchParams({kind,id})),headers:new Headers(token?{Authorization:"Bearer "+token}:{})});
const check=async(kind,id,token,expected)=>{const r=await route.GET(request(kind,id,token));assert.equal(r.status,200);assert.equal(r.headers["Cache-Control"],"private, no-store");assert.deepEqual(r.data,{ok:true,workId:expected});return r};
(async()=>{
 assert.equal((await route.GET(request("subscription",S,null))).status,401);
 assert.equal((await route.GET(request("subscription",S,"invalid"))).status,401);
 assert.equal((await route.GET(request("unknown",S,"reader"))).status,400);
 await check("subscription",S,"reader",null);active=true;await check("subscription",S,"reader",S);
 active=false;await check("subscription",S,"reader",null);await check("subscription",S,"owner",S);
 policy.enabled=false;await check("subscription",S,"reader",null);policy.enabled=true;
 policy.mode="public_opt_in";await check("subscription",S,"reader",null);policy.mode="subscriber_only";
 tables.parari_books[0].visibility="public";await check("subscription",S,"reader",null);tables.parari_books[0].visibility="private";
 await check("purchase",PD,"reader",null);paid=true;await check("purchase",PD,"reader",P); // stopped listing retains valid purchases
 paid=false;await check("purchase",PD,"reader",null);paid=true;
 await check("purchase",M,"reader",null);protectedPaid=true;await check("purchase",PD,"reader",null);protectedPaid=false;
 tables.parari_books[1].expires_at="2020-01-01";await check("purchase",PD,"reader",null);tables.parari_books[1].expires_at=null;
 tables.commerce_products[0].owner_user_id=OTHER;await check("purchase",PD,"reader",null);tables.commerce_products[0].owner_user_id=A;
 dbError=true;assert.equal((await route.GET(request("purchase",PD,"reader"))).status,503);dbError=false;
 assert.equal(helpers.accessButtonTarget("https://evil.invalid/buy/"+PD),null);assert.equal(helpers.accessButtonReadHref("//evil.invalid"),null);
 const dom=new JSDOM("<div id='root'></div>",{url:"https://preview.parari.app/p/intro?contentLang=fr#section"});
 global.window=dom.window;global.document=dom.window.document;global.location=dom.window.location;global.IS_REACT_ACT_ENVIRONMENT=true;
 const root=createRoot(document.getElementById("root")),act=React.act??require("react-dom/test-utils").act;
 let session=null,localeValue="ja",hold=null;const listeners=new Set(),calls=[];
 const sessionClient={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{listeners.add(cb);return {data:{subscription:{unsubscribe:()=>listeners.delete(cb)}}}}}};
 const switchUser=token=>{session=token?{access_token:token,user:{id:token}}:null;listeners.forEach(cb=>cb("SIGNED_IN",session))};
 const ui={...base,"@/lib/supabaseClient":{supabase:sessionClient},"@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:localeValue})}};
 const hook=load("src/components/parari/workSubscriptions/useSubscriptionSession.ts",ui);
 ui["./useSubscriptionSession"]=hook;ui["@/components/parari/workSubscriptions/useSubscriptionSession"]=hook;
 const {AccessButtonLink}=load("src/components/parari/workSubscriptions/AccessButtonLink.tsx",ui);
 const button=(href,label)=>React.createElement(AccessButtonLink,{href,label,target:"_self",className:"design"},text=>React.createElement("span",null,text));
 global.fetch=async(url,opts)=>{calls.push({url,token:opts.headers.Authorization});if(hold&&opts.headers.Authorization==="Bearer reader")return hold;const u=new URL(url,"https://test.invalid"),r=await route.GET(request(u.searchParams.get("kind"),u.searchParams.get("id"),opts.headers.Authorization.slice(7)));return {ok:r.status===200,status:r.status,json:async()=>r.data}};
 const sub=links.registrationHref("subscribe",S),buy="/buy/"+PD;
 assert.match(renderToStaticMarkup(button(sub,"購読登録")),/購読登録/);
 assert.equal(calls.length,0);
 await act(async()=>root.render(button(sub,"購読登録")));assert.equal(document.querySelector("a").textContent,"購読登録");assert.equal(calls.length,0);
 await act(async()=>switchUser("reader"));assert.equal(document.querySelector("a").textContent,"購読登録");
 active=true;await act(async()=>dom.window.dispatchEvent(new dom.window.Event("pageshow")));
 assert.equal(document.querySelector("a").textContent,"作品を読む");assert.equal(document.querySelector("a").getAttribute("href"),"/p/"+S+"?contentLang=fr&lang=ja");assert.equal(document.querySelector("a").className,"design");
 active=false;await act(async()=>dom.window.dispatchEvent(new dom.window.Event("focus")));assert.equal(document.querySelector("a").textContent,"購読登録");
 paid=true;await act(async()=>root.render(button(buy,"購入する")));assert.equal(document.querySelector("a").textContent,"作品を読む");
 assert.equal(document.querySelector("a").getAttribute("href"),"/p/"+P+"?lang=ja");
 let resolve;hold=new Promise(r=>resolve=r);
 await act(async()=>dom.window.dispatchEvent(new dom.window.Event("focus")));
 await act(async()=>switchUser("other"));assert.equal(document.querySelector("a").textContent,"購入する");
 await act(async()=>resolve({ok:true,json:async()=>({ok:true,workId:P})})); // only the previous account's response is delayed
 assert.equal(document.querySelector("a").textContent,"購入する");
 // A cancelled previous session response cannot survive a sign-out.
 await act(async()=>switchUser(null));assert.equal(document.querySelector("a").textContent,"購入する");
 hold=null;await act(async()=>switchUser("reader"));localeValue="en";await act(async()=>root.render(button(buy,"Buy")));assert.equal(document.querySelector("a").textContent,"Read work");
 paid=false;await act(async()=>dom.window.dispatchEvent(new dom.window.Event("focus")));assert.equal(document.querySelector("a").textContent,"Buy");
 await act(async()=>root.render(null));
 // Real buy page: no navigation from the return flag alone, and only the
 // current server-confirmed ordinary work grant can trigger a redirect.
 let listingCanRead=false,interval="one_time",returned=true,redirects=[];
 const nav={location:{replace:href=>redirects.push(href),assign:href=>redirects.push(href)}};
 const {default:Buy}=load("src/app/buy/[productId]/page.tsx",{...ui,"next/link":{default:({href,children,...rest})=>React.createElement("a",{href,...rest},children),__esModule:true},"next/navigation":{useParams:()=>({productId:PD}),useSearchParams:()=>new URLSearchParams(returned?"purchase=return":"")},
 "@/components/parari/WorkSample":{__esModule:true,default:()=>null},"@/lib/parari/customerContacts/newsletterContactLinks":{newsletterContactHref:()=>"/contacts"},"@/lib/parari/customerContacts/newsletterContactCopy":{newsletterContactCopy:()=>({purpose:"purpose",settings:"settings"})}},nav);
 global.fetch=async(url,opts)=>{
  assert.notEqual(opts.method,"POST");
  if(url.includes("/listing/"))return {ok:true,json:async()=>({product:{id:PD,name:"Paid work",description:null,amount:100,currency:"JPY",billing_interval:interval,work_id:P},preview:null,canRead:listingCanRead})};
  const u=new URL(url,"https://test.invalid"),r=await route.GET(request(u.searchParams.get("kind"),u.searchParams.get("id"),opts.headers.Authorization.slice(7)));return {ok:r.status===200,json:async()=>r.data};
 };
 await act(async()=>root.render(React.createElement(Buy,{key:"pending"})));assert.deepEqual(redirects,[]);
 listingCanRead=true;paid=false;await act(async()=>root.render(React.createElement(Buy,{key:"no-grant"})));assert.deepEqual(redirects,[]);
 paid=true;await act(async()=>root.render(React.createElement(Buy,{key:"confirmed"})));assert.deepEqual(redirects,["/p/"+P+"?lang=en"]);
 interval="monthly";await act(async()=>root.render(React.createElement(Buy,{key:"monthly"})));assert.equal(redirects.length,1);
 interval="one_time";returned=false;await act(async()=>root.render(React.createElement(Buy,{key:"not-return"})));assert.equal(redirects.length,1);
 await act(async()=>root.unmount());dom.window.close();
 console.log("Reader access BUTTON: current authorization, private subscription, revoked/expired purchase, stopped listing, legacy/monthly exclusions, SSR, focus refresh, stale session, localized read link, confirmed payment-return only passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
