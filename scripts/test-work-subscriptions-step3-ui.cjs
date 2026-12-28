// UI regression using actual React components and simulated authentication.
process.env.NODE_ENV = "development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),React=require("react"),{JSDOM}=require("jsdom"),{createRoot}=require("react-dom/client");
const dom=new JSDOM("<div id='root'></div>",{url:"https://preview.parari.app/p/other?contentLang=fr#chapter"});
global.window=dom.window;global.document=dom.window.document;global.location=dom.window.location;global.IS_REACT_ACT_ENVIRONMENT=true;const act=React.act??require("react-dom/test-utils").act;
const repo=path.resolve(__dirname,"..");
function load(file,imports={}){const {outputText}=ts.transpileModule(fs.readFileSync(path.join(repo,file),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);return m.exports}
const locale=load("src/lib/parari/i18n/locale.ts"),auth=load("src/lib/parari/auth/returnTo.ts"),links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":auth,"@/lib/parari/i18n/locale":locale}),copy=load("src/lib/parari/workSubscriptions/copy.ts");
const id="00000000-0000-4000-8000-000000000024",author="00000000-0000-4000-8000-000000000021";
const session={access_token:"test",user:{id:"reader"}};
let current=session;
const authClient={auth:{getSession:async()=>({data:{session:current}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
const base={"@/lib/supabaseClient":{supabase:authClient},"@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:"ja"}),getPreferredUiLocale:()=>"ja"},"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/workSubscriptions/copy":copy,"next/navigation":{useParams:()=>({id})}};
const config=load("src/lib/parari/workSubscriptions/managementConfig.ts"),m=load("src/lib/parari/workSubscriptions/managementCopy.ts",{"./managementConfig":config}),n=load("src/lib/parari/customerContacts/newsletterContactCopy.ts");
Object.assign(base,{"@/lib/parari/workSubscriptions/managementCopy":m,"@/lib/parari/customerContacts/newsletterContactCopy":n});
base["@/components/parari/workSubscriptions/useSubscriptionSession"]=load("src/components/parari/workSubscriptions/useSubscriptionSession.ts",base);
base["@/components/parari/workSubscriptions/SubscriptionContactControls"]=load("src/components/parari/workSubscriptions/SubscriptionContactControls.tsx",base);
const {RegistrationLinkControls}=load("src/components/parari/workSubscriptions/RegistrationLinkControls.tsx",base),{JoinButtonLink}=load("src/components/parari/workSubscriptions/JoinButtonLink.tsx",base),{default:WorkJoinPage}=load("src/app/join/work/[id]/page.tsx",base);
const {default:SubscriptionSettingsPage}=load("src/app/my/works/[id]/subscription/page.tsx",base);
const root=createRoot(document.getElementById("root"));
const choose=[],posts=[];let active=false,marketingGranted=false,ignoreStop=false,settings={id,title:"Legacy settings",visibility:"public",mode:"public_opt_in",enabled:true,eligible:true,privateWork:false};
global.fetch=async(url,opts)=>{if(opts.method==="POST"){const body=JSON.parse(opts.body);posts.push(body);if(body.action==="revoke_marketing"){assert.equal(url,"/api/works/subscription-preferences");if(!ignoreStop)marketingGranted=false;}else if(body.action==="register"){active=true;marketingGranted=body.marketingOptIn;}return {ok:true,status:200,json:async()=>({ok:true})}}if(url.includes("subscription-policy")&&!url.includes("choices=1"))return {ok:true,json:async()=>({ok:true,settings})};if(url.includes("subscription-policy"))return {ok:true,json:async()=>({ok:true,choices:[{id,title:"Synthetic target",mode:"subscriber_only"},{id:author,title:"Legacy public target",mode:"public_opt_in"}],more:false})};return {ok:true,json:async()=>({offer:{workId:id,title:"Synthetic target",authorId:author,authorName:"Synthetic author",mode:"subscriber_only",acceptsNew:true,noticeVersion:"work-subscription-v1",authenticated:true,own:false,active,alreadySubscribed:active,marketingGranted,email:"reader@example.invalid"}})}};
const button=s=>[...document.querySelectorAll("button")].find(x=>x.textContent.includes(s));
const click=async(x)=>{assert.ok(x);await act(async()=>x.click());};
(async()=>{
 await act(async()=>root.render(React.createElement(RegistrationLinkControls,{locale:"ja",onChoose:(...a)=>choose.push(a)})));
 await click(button("PARARI登録"));assert.deepEqual(choose[0],[links.registrationHref("register"),copy.workSubscriptionCopy("ja").register]);
 await click(button("購読登録"));assert.equal(button("Legacy public target"),undefined);await click(button("Synthetic target"));assert.equal(choose[1][0],links.registrationHref("subscribe",id));
 await click(button("登録して続きを読む"));await click(button("Synthetic target"));assert.equal(choose[2][0],links.registrationHref("continue",id));
 await act(async()=>root.render(React.createElement(JoinButtonLink,{href:links.registrationHref("register"),className:"test"},"Account")));assert.equal(document.querySelector("a"),null);
 current=null;await act(async()=>root.render(React.createElement(JoinButtonLink,{key:"guest",href:links.registrationHref("register"),className:"test"},"Account")));
 assert.equal(new URL(document.querySelector("a").href).searchParams.get("returnTo"),"/p/other?contentLang=fr#chapter");
 current=session;dom.reconfigure({url:"https://preview.parari.app/join/work/"+id+"?action=subscribe&returnTo=%2Fp%2Fother"});
 await act(async()=>root.render(React.createElement(WorkJoinPage)));
 assert.equal(posts.length,0);const checkboxes=document.querySelectorAll("input[type=checkbox]");assert.equal(checkboxes.length,1);assert.equal(checkboxes[0].checked,false);assert.equal(button("購読登録").disabled,false);
 assert.ok(document.body.textContent.includes(n.newsletterContactCopy("ja").purpose));
 await click(button("購読登録"));assert.equal(posts.length,1);assert.equal(posts[0].shareEmail,true);assert.equal(posts[0].expectedEmail,"reader@example.invalid");assert.equal(posts[0].marketingOptIn,false);assert.ok(document.body.textContent.includes(copy.workSubscriptionCopy("ja").success));
 // Existing author permission is independent of this work's subscription.
 await act(async()=>root.render(null));marketingGranted=true;
 await act(async()=>root.render(React.createElement(WorkJoinPage)));
 assert.ok(document.body.textContent.includes("購読登録済み"));assert.equal(document.querySelectorAll("input[type=checkbox]").length,0);
 await click(button("販促メールを停止"));await click(button("キャンセル"));assert.equal(posts.length,1);
 ignoreStop=true;await click(button("販促メールを停止"));await click(button("停止する"));
 assert.ok(!document.body.textContent.includes("販促メールを停止しました"));assert.ok(document.querySelector('[role="alert"]'));
 ignoreStop=false;await click(button("停止する"));assert.deepEqual(posts.at(-1),{action:"revoke_marketing",authorId:author,confirmed:true});assert.ok(active);
 assert.ok(document.body.textContent.includes("販促メールを停止しました"));assert.ok(document.body.textContent.includes("購読登録済み"));assert.ok(button("購読取消"));
 await click(button("作者からのお知らせ・プロモーションメールも受け取る"));assert.equal(posts.at(-1).action,"register");assert.equal(posts.at(-1).marketingOptIn,true);assert.ok(active&&marketingGranted);assert.ok(button("販促メールを停止"));
 // Author UI no longer offers the legacy mode or generates links for it.
 await act(async()=>root.render(null));
 await act(async()=>root.render(React.createElement(SubscriptionSettingsPage)));
 assert.equal(document.querySelectorAll('input[type="radio"]').length,2);
 assert.ok(document.body.textContent.includes(copy.workSubscriptionCopy("ja").legacyMode));
 assert.equal(document.querySelectorAll('input[readonly]').length,0);
 assert.equal(button("保存する").disabled,true);
 const radios=document.querySelectorAll('input[type="radio"]');
 await click(radios[1]);await click(document.querySelector('input[type="checkbox"]'));
 assert.ok(document.body.textContent.includes(copy.workSubscriptionCopy("ja").privateFirst));
 assert.equal(button("保存する").disabled,true);
 await click(radios[0]);await click(document.querySelector('input[type="checkbox"]'));
 assert.equal(button("保存する").disabled,false);
 // Existing private settings still generate original three links.
 await act(async()=>root.render(null));settings={...settings,mode:"subscriber_only",visibility:"private",privateWork:true};
 await act(async()=>root.render(React.createElement(SubscriptionSettingsPage)));
 assert.equal(document.querySelectorAll('input[readonly]').length,3);
 await act(async()=>root.unmount());console.log("STEP 3 UI simulated session: all three buttons, signed-in registration hidden, preserved return path, one-click disclosed subscription, default-off marketing, verified independent withdrawal passed.");
})().catch(e=>{console.error(e);process.exitCode=1});
