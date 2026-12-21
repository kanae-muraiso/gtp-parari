// Real EMAIL renderer and API route; database/provider are isolated mocks.
// React.act is development-only; this isolated test also runs in production builds.
process.env.NODE_ENV = "development";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const root = path.resolve(__dirname,"..");
function loader(mocks={}) {
  const cache = new Map();
  function load(filename) {
    filename=path.resolve(filename);
    if(cache.has(filename)) return cache.get(filename).exports;
    const mod=new Module(filename,module);
    cache.set(filename,mod);
    mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
    const original=mod.require.bind(mod);
    mod.require=name=>{
      if(Object.hasOwn(mocks,name))return mocks[name];
      if(name.startsWith("@/")||name.startsWith(".")){
        const base=name.startsWith("@/")?path.join(root,"src",name.slice(2)):path.resolve(path.dirname(filename),name);
        const target=[base,base+".ts",base+".tsx",path.join(base,"index.ts")].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
        if(target&&/\.tsx?$/.test(target))return load(target);
      }
      return original(name);
    };
    mod._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
    return mod.exports;
  }
  return relative=>load(path.join(root,relative));
}

const load=loader();
const {makeNewsletterTemplate,makeNewsletterBookTemplate}=load("src/lib/parari/templates/newsletterTemplate.ts");
const {newsletterCopy,newsletterBookCopy,newsletterIntroCopy}=load("src/lib/parari/extensions/newsletterCopy.ts");
const {UI_LOCALES}=load("src/lib/parari/i18n/locale.ts");
const {extensionSetup,isExtensionId,extensionStartHref,extensionCreationHref}=load("src/lib/parari/extensions/setup.ts");
const {extensionCatalog}=load("src/lib/parari/extensions/catalog.ts");
const {extensionGroupLabels}=load("src/lib/parari/extensions/groupLabels.ts");
const {translate}=load("src/lib/parari/i18n/messages.ts");
const {readPanelSet,writePanelSet,panelInSet}=load("src/lib/parari/authoring/panelSets.ts");
const {isNewsletterBook,makeNewsletterDraft,isNewsletterDraft,nextNewsletterIssueNumber}=load("src/lib/parari/newsletter/issues.ts");
const {isReferenceBookSsot,parseBookSettings,parseBookPageRefs}=load("src/lib/parari/book/pageRefs.ts");
const {parseBlocks}=load("src/lib/parari/ssot-v2/parseBlocks.ts");
const {renderEmailPage}=load("src/lib/parari/email/renderEmailPage.ts");
const url="https://www.parari.app/p/12345678-1234-4234-9234-123456789abc";
assert.equal(extensionSetup.newsletter.paid,false);
assert.equal(extensionSetup.newsletter.key,"parari_extension_newsletter");
assert.equal(isExtensionId("newsletter"),true);
assert.equal(extensionCreationHref("newsletter"),"/editor/new?extension=newsletter#extensions");
assert.equal(extensionCatalog.find(t=>t.id==="newsletter").languages.length,10);
for(const {code} of UI_LOCALES) {
 assert.equal(extensionGroupLabels[code].length,5);assert.ok(extensionGroupLabels[code].every(v=>v.trim()));
 const c=newsletterCopy[code], template=makeNewsletterTemplate(code);
 assert.equal(c.length,9);assert.ok(c.every(x=>x.trim()));
 const bookCopy=newsletterBookCopy[code],book=makeNewsletterBookTemplate(code);
 assert.equal(bookCopy.length,3);assert.ok(bookCopy.every(x=>x.trim()));
 const intro=newsletterIntroCopy[code];assert.ok(intro.start.trim()&&intro.heading.trim());assert.equal(intro.steps.length,3);assert.ok(intro.steps.every(x=>x.trim()));
 assert.equal(translate(code,"extensions.newsletter.description"),bookCopy[0]);
 assert.equal(book.kind,"book");assert.equal(book.id,"newsletter-book");assert.equal(book.initialTitle,c[2]);
 assert.ok(isReferenceBookSsot(book.ssot));assert.ok(isNewsletterBook(book.ssot));
 assert.match(book.ssot,/visibility: private/);assert.ok(book.ssot.includes("sourceLocale: "+code));
 const settings=parseBookSettings(book.ssot);
 assert.equal(settings.cover,false);assert.equal(settings.titlePage,false);assert.equal(settings.toc,true);
 assert.match(book.ssot,/^publisher: *$/m);assert.match(book.ssot,/^latestCover: true$/m);assert.match(book.ssot,/^frequency: weekly$/m);for(const line of ["newsletterMode: general","subscription: free","subscriptionAccess: everyone","archiveAccess: all","notification: all","readConfirmation: open","reminder: manual"])assert.ok(book.ssot.split("\n").includes(line));assert.match(book.ssot,/^publishDay: sunday$/m);assert.match(book.ssot,/^publishTime: 08:00$/m);assert.match(book.ssot,/^timezone: Asia\/Tokyo$/m);
 assert.deepEqual(parseBookPageRefs(book.ssot),[]);
 const first=makeNewsletterDraft("[PAGE]\ntitle: First\n\n[T]\n", "new-book",nextNewsletterIssueNumber([]));
 assert.ok(isNewsletterDraft({id:"issue-1",content:first,visibility:"private"},"new-book",new Set()));
 assert.match(first,/\[COVER:01\]/);assert.match(first,/issue: 第1号/);
 assert.equal(template.kind,"page");
 assert.equal(readPanelSet(template.ssot),"newsletter");
 assert.match(template.ssot,/visibility: private/);
 assert.ok(template.ssot.includes("sourceLocale: "+code));
 const blocks=parseBlocks(template.ssot).filter(b=>b.raw.trim());
 assert.deepEqual(blocks.map(b=>b.kind==="panel"?b.tag:"TEXT"),["PAGE","IMAGE","TEXT","LIST","BUTTON"]);
 assert.ok(blocks.every(b=>panelInSet(b.kind==="panel"?b.tag:"TEXT","newsletter")));
 const ready=template.ssot.replace("url:\n","url: https://example.com/photo.jpg\n").replace(c[6]+" |",c[6]+" | https://example.com/read");
 const email=renderEmailPage(ready,"",url);
 const doc=new JSDOM(email.html).window.document;
 assert.equal(doc.documentElement.lang,code);
 assert.equal(doc.querySelector("h1").textContent,c[2]);
 assert.equal(doc.querySelector("img").src,"https://example.com/photo.jpg");
 assert.ok(doc.body.textContent.includes(c[3]));
 assert.ok(doc.body.textContent.includes(c[5]));
 assert.ok([...doc.querySelectorAll("a")].some(a=>a.href==="https://example.com/read"));
 assert.equal(readPanelSet(writePanelSet(template.ssot,"standard")),"standard");
}
assert.equal(panelInSet("VIDEO","newsletter"),false);
assert.equal(panelInSet("TABLE","newsletter"),false);
assert.equal(panelInSet("FORTUNE","newsletter"),false);
assert.equal(panelInSet("APPLICATION","newsletter"),false);
assert.equal(panelInSet("VIDEO","standard"),true);
assert.equal(readPanelSet("[BOOK]\nauthoringSet: newsletter\n"),"standard");
assert.equal(readPanelSet("[PAGEINFO]\nauthoringSet: newsletter\n"),"newsletter");
const mixed="[PAGE]\ntitle: A\n\n[T]\ntext\n[VIDEO] https://example.com/video";
assert.equal(writePanelSet(mixed,"newsletter").replace("authoringSet: newsletter\n",""),mixed);
const create=fs.readFileSync(path.join(root,"src/app/editor/new/page.tsx"),"utf8");
assert.match(create,/\(template.id==="newsletter"\|\|template.id==="newsletter-book"\)\?\{privateWork:true\}/);
assert.match(create,/!newsletter.loading&&newsletter.enabled/);
assert.match(create,/makeNewsletterBookTemplate\(locale\)/);
 assert.doesNotMatch(create,/makeNewsletterTemplate\(locale\)/);
 assert.doesNotMatch(create,/newsletterBookCopy\[locale\]\[2\]/);
 assert.match(create,/template.kind === "book"\s*\? `\/editor\/book\/\$\{result.id\}`/);
 const bookEditor=fs.readFileSync(path.join(root,"src/app/editor/book/[id]/page.tsx"),"utf8");
 assert.match(bookEditor,/newsletterMode\|\|\(!newsletterExtension.loading&&newsletterExtension.enabled\)/);
 assert.match(bookEditor,/newsletterMode\s*\? void createNewsletterIssue\(\)/);
assert.match(fs.readFileSync(path.join(root,"src/components/parari/settings/LectureExtensionOption.tsx"),"utf8"),/checked=\{newsletter.enabled\}/);
const worksList=fs.readFileSync(path.join(root,"src/components/parari/works/MyWorksList.tsx"),"utf8");
assert.doesNotMatch(worksList,/newsletterCopy\[locale\]\[8\]|my\/email-preview|HTMLメール|HTML email/);
assert.ok(fs.existsSync(path.join(root,"src/app/my/email-preview/page.tsx")));
assert.ok(fs.existsSync(path.join(root,"src/app/api/email/export/route.ts")));
assert.doesNotMatch(fs.readFileSync(path.join(root,"src/app/newsletter/page.tsx"),"utf8"),/newsletterCopy\[locale\]|mail\[0\]/);
console.log("NEWSLETTER package: ten locales, private publication BOOK, first draft, legacy email PAGE/HTML projection and activation wiring passed.");

// Exercise the actual New Work component (not a separate test view), with
// external authentication/storage and navigation isolated.
async function testCreationUI(){
 const React=require("react"),{createRoot}=require("react-dom/client");
 const dom=new JSDOM('<div id="root"></div>',{url:"https://preview.parari.app/editor/new?extension=newsletter#extensions"});
 for(const key of ["window","document","HTMLElement","localStorage","location"])global[key]=dom.window[key];
 global.IS_REACT_ACT_ENVIRONMENT=true;
 const originalFetch=global.fetch,requests=[],destinations=[];let enabled=null,loading=false;
 const hooks={useCalendarPageExtension:"calendar-panel",useExchangeDiaryExtension:"exchange-diary",useLectureExtension:"lecture",useVideoMixerExtension:"video-mixer",useCollaborationExtension:"collaboration",useFortuneExtension:"fortune",useGameExtension:"game",useMultilingualExtension:"multilingual",useNewsletterExtension:"newsletter",useStepbookExtension:"stepbook"};
 const preferenceMocks=Object.fromEntries(Object.entries(hooks).map(([hook,id])=>[hook,()=>({loading,enabled:enabled===id})]));
 const router={push:href=>destinations.push(href),prefetch:()=>{}};
 const uiLoad=loader({
  "next/navigation":{useRouter:()=>router,usePathname:()=>"/editor/new"},
  "@/lib/supabaseClient":{supabase:{auth:{getSession:async()=>({data:{session:{access_token:"mock-token"}}})}}},
  "@/lib/billing/loadVideoAccess":{loadVideoAccess:async()=>({canCreate:false})},
  "@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({locale:"ja",t:key=>translate("ja",key)})},
  "@/components/parari/settings/PublicLocaleSelect":{default:()=>null,__esModule:true},
  "@/components/parari/settings/LectureExtensionOption":preferenceMocks,
  "@/components/parari/navigation/ParticipationNav":{ParticipationReturn:()=>null},
  "@/components/parari/navigation/ParticipationProvider":{useParticipationLeaveGuard:()=>{}},
  "@/components/parari/panels/bookinfo/BookWritingHint":{BookWritingHint:()=>null},
  "@/lib/parari/workspace/videoHome":{rememberVideoHome:async()=>false},
 });
 const EditorNew=uiLoad("src/app/editor/new/page.tsx").default;
 global.fetch=async(url,init)=>{assert.equal(url,"/api/works/create");assert.equal(init.headers.Authorization,"Bearer mock-token");requests.push(JSON.parse(init.body));return new Response(JSON.stringify({ok:true,id:"created-"+requests.length}),{status:200});};
 const button=text=>[...document.querySelectorAll("button")].find(b=>b.textContent.startsWith(text));
 let container=createRoot(document.getElementById("root"));
 try{
  await React.act(async()=>container.render(React.createElement(EditorNew)));
  const toolNames=Object.fromEntries(extensionCatalog.map(tool=>[tool.id,tool.id==="exchange-diary"?translate("ja","diary.exchangeName"):tool.name]));
  const checkCards=expected=>{
   for(const [id,name] of Object.entries(toolNames))assert.equal(Boolean(button(name)),id===expected,`creation card ${id}, expected ${expected}`);
   assert.ok(document.querySelector('a[href="/my/settings#extensions"]'));
   assert.equal(Boolean(document.querySelector('#extensions h2')),Boolean(expected));
  };
  checkCards(null);assert.equal(button("HTMLメール用PAGEを作る"),undefined);
  for(const id of Object.keys(toolNames)){
   enabled=id;
   await React.act(async()=>container.render(React.createElement(EditorNew)));
   checkCards(id);
  }
  enabled="newsletter";loading=true;await React.act(async()=>container.render(React.createElement(EditorNew)));
  checkCards(null);assert.equal(document.querySelector('a[href^="/extension/start?"]'),null);
  loading=false;await React.act(async()=>container.render(React.createElement(EditorNew)));
  checkCards("newsletter");
  assert.ok(button("NEWSLETTER"));assert.equal(button("HTMLメール用PAGEを作る"),undefined);
  await React.act(async()=>button("NEWSLETTER").click());
  assert.equal(requests.length,1);assert.equal(requests[0].template.kind,"book");assert.equal(requests[0].template.privateWork,true);assert.ok(isNewsletterBook(requests[0].template.ssot));assert.deepEqual(destinations,["/editor/book/created-1"]);
  console.log("PASS: actual New Work component, opt-in visibility, private BOOK creation/navigation, legacy HTML-mail creation hidden.");
 }finally{await React.act(async()=>container.unmount());global.fetch=originalFetch;dom.window.close();}
}
// Exercise the real public catalog and NEWSLETTER landing page for each locale.
async function testPublicOnboarding(){
 const {renderToStaticMarkup}=require("react-dom/server");
 const uiLoad=loader({
  "@/lib/parari/i18n/server":{requestUiLocale:async lang=>lang},
  "@/lib/supabaseClient":{supabase:{auth:{getSession:async()=>({data:{session:null}})}}},
  "@/components/parari/settings/PublicLocaleSelect":{default:()=>null,__esModule:true},
 });
 const catalog=uiLoad("src/app/extension/page.tsx").default;
 const landing=uiLoad("src/app/newsletter/page.tsx").default;
 for(const {code} of UI_LOCALES){
  const props={searchParams:Promise.resolve({lang:code})};
  const cards=new JSDOM(renderToStaticMarkup(await catalog(props))).window.document;
  const card=cards.querySelector('a[aria-label="NEWSLETTER"]');
  assert.equal(card.getAttribute("href"),"/newsletter?lang="+encodeURIComponent(code));
  assert.ok(card.textContent.includes(newsletterBookCopy[code][0]));
  const doc=new JSDOM(renderToStaticMarkup(await landing(props))).window.document;
  const intro=newsletterIntroCopy[code];
  const cta=[...doc.querySelectorAll("a")].find(a=>a.textContent.includes(intro.start));
  assert.equal(cta.getAttribute("href"),extensionStartHref("newsletter",code));
  assert.equal(doc.querySelector("h2").textContent,intro.heading);
  assert.deepEqual([...doc.querySelectorAll("ol li")].map(li=>li.textContent),[...intro.steps]);
  assert.ok(!doc.body.textContent.includes(newsletterCopy[code][0]));
  assert.ok(!doc.body.textContent.includes(newsletterCopy[code][8]));
 }
 console.log("PASS: actual EXTENSIONS catalog and NEWSLETTER landing in ten locales, new onboarding copy and shared activation links.");
}
(async()=>{await testPublicOnboarding();await testCreationUI();})().catch(error=>{console.error(error);process.exitCode=1});
