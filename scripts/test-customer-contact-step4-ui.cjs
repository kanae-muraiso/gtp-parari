// Real reader consent page, author projection and shared SUBSCRIBE CTA in DOM.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),React=require("react"),{JSDOM,VirtualConsole}=require("jsdom"),{createRoot}=require("react-dom/client");
const act=React.act??require("react-dom/test-utils").act,rootDir=path.resolve(__dirname,".."),W="00000000-0000-4000-8000-000000000003",A="00000000-0000-4000-8000-000000000001";
const virtualConsole=new VirtualConsole(),dom=new JSDOM("<div id='root'></div>",{url:"https://preview.parari.app/join/newsletter/"+W+"?mode=manage&returnTo=%2Fmy%2Fbookshelf%3Ftab%3Dsubscriptions",virtualConsole});
global.window=dom.window;global.document=dom.window.document;global.location=dom.window.location;global.IS_REACT_ACT_ENVIRONMENT=true;window.confirm=()=>true;
function load(file,imports={}){const {outputText,diagnostics}=ts.transpileModule(fs.readFileSync(path.join(rootDir,file),"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});assert.equal(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);return m.exports;}
const locale=load("src/lib/parari/i18n/locale.ts"),config=load("src/lib/parari/workSubscriptions/managementConfig.ts"),copy=load("src/lib/parari/workSubscriptions/copy.ts"),mgmt=load("src/lib/parari/workSubscriptions/managementCopy.ts",{"./managementConfig":config}),news=load("src/lib/parari/newsletter/subscribeCopy.ts"),contact=load("src/lib/parari/customerContacts/newsletterContactCopy.ts"),types=load("src/lib/parari/customerContacts/relationshipTypes.ts"),authReturn=load("src/lib/parari/auth/returnTo.ts");
const links=load("src/lib/parari/workSubscriptions/links.ts",{"@/lib/parari/auth/returnTo":authReturn,"@/lib/parari/i18n/locale":locale});
const newsletterLinks=load("src/lib/parari/customerContacts/newsletterContactLinks.ts",{"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/i18n/locale":locale});
for(const {code} of locale.UI_LOCALES){
 assert.ok(Object.values(contact.newsletterContactCopy(code)).every(Boolean));
 const href=new URL(newsletterLinks.newsletterContactHref(W,"join","/p/"+W+"?contentLang=en#p2",code),"https://fixture.invalid");
 assert.equal(href.searchParams.get("returnTo"),"/p/"+W+"?contentLang=en#p2");assert.equal(href.searchParams.get("lang"),code);
 assert.equal(new URL(newsletterLinks.newsletterContactHref(W,"join","//evil.invalid",code),"https://fixture.invalid").searchParams.get("returnTo"),"/p/"+W);
}
let session={access_token:"reader",user:{id:"reader"}},callback=null,posts=[],postPaths=[],shared=false,subscribed=true,marketingGranted=true,failJoin=false,ignoreMarketing=false,offers=0;
const supabase={auth:{getSession:async()=>({data:{session}}),onAuthStateChange:cb=>{callback=cb;return {data:{subscription:{unsubscribe(){if(callback===cb)callback=null;}}}}}}};
const hook=load("src/components/parari/workSubscriptions/useSubscriptionSession.ts",{"@/lib/supabaseClient":{supabase}});
const common={"next/navigation":{useParams:()=>({id:W})},"@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:"ja"})},"@/components/parari/workSubscriptions/useSubscriptionSession":hook,"@/lib/parari/workSubscriptions/managementCopy":mgmt,"@/lib/parari/workSubscriptions/copy":copy,"@/lib/parari/newsletter/subscribeCopy":news,"@/lib/parari/customerContacts/newsletterContactCopy":contact,"@/lib/parari/customerContacts/relationshipTypes":types,"@/lib/parari/workSubscriptions/links":links,"@/lib/parari/i18n/locale":locale};
common["@/components/parari/workSubscriptions/SubscriptionContactControls"]=load("src/components/parari/workSubscriptions/SubscriptionContactControls.tsx",common);
const {default:Reader}=load("src/app/join/newsletter/[id]/page.tsx",common),{default:Author}=load("src/app/my/newsletter-contacts/[id]/page.tsx",common);
global.fetch=async(url,opts)=>{
 if(url.includes("relationships")){
  if(opts.headers.Authorization!=="Bearer author")return {status:404,ok:false,json:async()=>({ok:false})};
  return {status:200,ok:true,json:async()=>({ok:true,kind:"newsletter",source:{id:W,title:"QA newsletter"},offset:0,pageSize:25,candidateTotal:1,rows:[{kind:"newsletter",readerId:"reader",email:"visible@example.invalid",registeredAt:"2026-12-26",tier:"free",marketing:"not_allowed"}]})};
 }
 if(opts.method==="DELETE"){
  assert.equal(url,"/api/newsletter/subscriptions");const body=JSON.parse(opts.body);posts.push(body);postPaths.push(url);subscribed=false;return {status:200,ok:true,json:async()=>({ok:true,subscribed:false})};
 }
 if(opts.method==="POST"){
  const body=JSON.parse(opts.body);posts.push(body);postPaths.push(url);
  if(body.action==="revoke_marketing"){
   assert.equal(url,"/api/works/subscription-preferences");assert.equal(opts.headers.Authorization,"Bearer reader");
   if(!ignoreMarketing)marketingGranted=false;
   return {status:200,ok:true,json:async()=>({ok:true})};
  }
  if(failJoin)return {status:409,ok:false,json:async()=>({ok:false,code:"limit"})};
  if(body.action==="revoke")shared=false;else if(body.action==="grant")shared=true;
  if(body.marketingOptIn)marketingGranted=true;
  return {status:200,ok:true,json:async()=>({ok:true,result:body.action==="revoke"?"revoked":"saved"})};
 }
 offers++;
 const isReader=opts.headers.Authorization==="Bearer reader";
 return {status:200,ok:true,json:async()=>({ok:true,offer:isReader?{available:true,title:"QA newsletter",authorName:"QA author",authorId:A,email:"reader@example.invalid",shareNoticeVersion:"newsletter-email-share-v1",marketingNoticeVersion:"work-subscription-v1",subscribed,paid:false,share:shared,marketingGranted,canJoin:!subscribed,canGrant:subscribed,canRevoke:shared}:{available:false,subscribed:false,paid:false,canRevoke:false,share:false,canJoin:false,canGrant:false}})};
};
const root=createRoot(document.getElementById("root")),button=label=>[...document.querySelectorAll("button")].find(x=>x.textContent===label),screen=()=>document.getElementById("root").textContent,checks=()=>[...document.querySelectorAll("input[type=checkbox]")],click=async el=>{assert.ok(el);await act(async()=>el.click())};
let ctaRequests=[],gateCalls=[];
const {SubscribeReaderGate}=load("src/components/parari/panels/subscribe/SubscribePanel.tsx",{
 ...common,"@/lib/parari/newsletter/subscribeSsot":{},"@/lib/parari/stepbook/client":{stepbookRequest:async()=>({response:{ok:true},data:{}})},
 "@/lib/parari/newsletter/subscriptionsClient":{newsletterRequest:async(q,m,b)=>{ctaRequests.push([q,m,b]);return {response:{ok:true},data:{available:true,subscribed:false,free:true,consentRequired:true,paidProduct:null},session}}},
 "@/lib/parari/customerContacts/newsletterContactLinks":{newsletterContactHref:(...args)=>{gateCalls.push(args);return newsletterLinks.newsletterContactHref(...args)}},
});
(async()=>{
 await act(async()=>root.render(React.createElement(Reader)));
 // Existing subscriber without a verified receipt can reconfirm without losing access.
 assert.ok(screen().includes("reader@example.invalid"));assert.equal(checks().length,0,"author grant is not an unchecked checkbox");assert.equal(posts.length,0);assert.ok(!button("保存する").disabled);
 assert.ok(screen().includes(contact.newsletterContactCopy("ja").purpose));
 await click(button("保存する"));assert.deepEqual(posts[0],{action:"grant",bookId:W,confirmed:true,expectedAuthorId:A,expectedEmail:"reader@example.invalid",shareEmail:true,shareNoticeVersion:"newsletter-email-share-v1",marketingOptIn:false,marketingNoticeVersion:"work-subscription-v1"});
 assert.ok(screen().includes("購読登録済み"));assert.ok(screen().includes("販促メールの受信に同意しています"));assert.ok(!button("保存する"));
 await click(button("販促メールを停止"));assert.equal(posts.length,1);
 await click(button("キャンセル"));assert.equal(posts.length,1);assert.ok(marketingGranted);
 // Even a 200 return is not proof of withdrawal; require the fresh GET.
 ignoreMarketing=true;await click(button("販促メールを停止"));await click(button("停止する"));
 assert.ok(marketingGranted);assert.ok(!screen().includes("販促メールを停止しました"));assert.ok(document.querySelector('[role="alert"]'));
 ignoreMarketing=false;const priorOffers=offers;await click(button("停止する"));
 assert.deepEqual(posts.at(-1),{action:"revoke_marketing",authorId:A,confirmed:true});assert.equal(postPaths.at(-1),"/api/works/subscription-preferences");
 assert.ok(offers>priorOffers);assert.equal(marketingGranted,false);assert.equal(shared,true);assert.equal(subscribed,true);
 assert.ok(screen().includes("販促メールを停止しました"));assert.ok(screen().includes("購読登録済み"));assert.ok(!button("販促メールを停止"));assert.equal(checks().length,0);
 assert.ok(!button("メール共有を取り消す"),"no standalone sharing withdrawal in the new UI");
 await click(button("作者からのお知らせ・プロモーションメールも受け取る（任意）"));assert.equal(posts.at(-1).action,"grant");assert.equal(posts.at(-1).marketingOptIn,true);assert.ok(marketingGranted&&shared&&subscribed);
 // Same management from both entry routes; stopping never enrolls or cancels.
 await act(async()=>root.render(null));marketingGranted=true;shared=true;
 dom.reconfigure({url:"https://preview.parari.app/join/newsletter/"+W+"?mode=join&returnTo="+encodeURIComponent("/p/"+W)});
 const entry=dom.window.location.href;
 await act(async()=>root.render(React.createElement(Reader)));assert.ok(!button("保存する"));assert.ok(button("購読取消"));
 await click(button("販促メールを停止"));await click(button("停止する"));
 assert.equal(dom.window.location.href,entry);assert.ok(screen().includes("販促メールを停止しました"));assert.equal(shared,true);assert.equal(marketingGranted,false);assert.equal(subscribed,true);
 // Subscription cancellation is a different operation.
 await click(button("購読取消"));assert.deepEqual(posts.at(-1),{bookId:W});assert.equal(postPaths.at(-1),"/api/newsletter/subscriptions");assert.equal(subscribed,false);
 // New join: one clearly disclosed subscription action; optional marketing remains unchecked.
 await act(async()=>root.render(null));failJoin=true;shared=false;subscribed=false;
 dom.reconfigure({url:"https://preview.parari.app/join/newsletter/"+W+"?mode=join&returnTo="+encodeURIComponent("/p/"+W+"?contentLang=en#chapter")});
 await act(async()=>root.render(React.createElement(Reader)));assert.equal(checks().length,1);assert.ok(!checks()[0].checked);assert.ok(!button("購読登録").disabled);assert.ok(screen().includes(contact.newsletterContactCopy("ja").purpose));
 await click(button("購読登録"));assert.equal(posts.at(-1).action,"join");assert.equal(posts.at(-1).shareEmail,true);assert.equal(posts.at(-1).marketingOptIn,false);assert.equal(posts.at(-1).expectedEmail,"reader@example.invalid");assert.ok(screen().includes("上限"));
 session={access_token:"other",user:{id:"other"}};await act(async()=>callback("SIGNED_IN",session));assert.ok(!screen().includes("reader@example.invalid"));
 await act(async()=>root.render(null));session={access_token:"author",user:{id:"author"}};
 dom.reconfigure({url:"https://preview.parari.app/my/newsletter-contacts/"+W});
 await act(async()=>root.render(React.createElement(Author)));assert.ok(screen().includes("visible@example.invalid"));assert.ok(screen().includes("同意なし"));
 session={access_token:"other",user:{id:"other"}};await act(async()=>callback("SIGNED_IN",session));assert.ok(!screen().includes("visible@example.invalid"));
 await act(async()=>root.render(null));session={access_token:"reader",user:{id:"reader"}};dom.reconfigure({url:"https://preview.parari.app/p/"+W+"?contentLang=en#p2"});
 await act(async()=>root.render(React.createElement(SubscribeReaderGate,{bookId:W,buttonLabel:"購読する",children:b=>b})));
 await click(button("購読する"));assert.equal(gateCalls.length,1);assert.deepEqual(gateCalls[0],[W,"join","/p/"+W+"?contentLang=en#p2","ja"]);assert.equal(ctaRequests.filter(r=>r[1]==="POST").length,0);
 await act(async()=>root.unmount());
 console.log("PASS: ten locales, safe return links, real newsletter CTA, one disclosed join with unchecked promotion, direct author-wide marketing stop from both entry modes, fresh confirmation, separate subscription cancellation, author visibility and account-switch privacy (simulated auth and DOM).");
})().catch(e=>{console.error(e);process.exitCode=1});
