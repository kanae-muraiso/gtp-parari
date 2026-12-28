// Standard PAGE SUBSCRIBE insertion, editing and reopening in a DOM.
// Vercel sets NODE_ENV=production; React act is intentionally a test-only API.
process.env.NODE_ENV="test";
const path=require("node:path"),fs=require("node:fs"),Module=require("node:module"),assert=require("node:assert/strict");
const root=process.cwd(),req=Module.createRequire(root+"/package.json");
const {JSDOM}=req("jsdom"),ts=req("typescript");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://editor.test/writing/test?lang=ja",pretendToBeVisual:true});
for(const key of ["window","document","Node","Text","HTMLElement","Element","Event","MouseEvent","KeyboardEvent","MutationObserver","NodeFilter","DOMParser","Range","InputEvent","HTMLInputElement"])global[key]=dom.window[key];
global.self=window;Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});global.getComputedStyle=window.getComputedStyle;global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window);global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
global.ResizeObserver=class{observe(){}disconnect(){}};window.ResizeObserver=global.ResizeObserver;window.scrollTo=()=>{};
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});Range.prototype.getBoundingClientRect=rect;Range.prototype.getClientRects=()=>[rect()];HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:v=>v};window.Highlight=class{};
const metadataChanges=[];
const user={id:"test",user_metadata:{parari_extension_newsletter:true}},client={auth:{getSession:async()=>({data:{session:{user,access_token:"test"}},error:null}),getUser:async()=>({data:{user}}),updateUser:async({data})=>{metadataChanges.push(data);Object.assign(user.user_metadata,data);return {data:{user},error:null}},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null})};return q;}};
const resolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const load=Module._load;Module._load=function(name,...args){if(name==="@/lib/supabaseClient")return{supabase:client};if(name==="server-only")return {};return load.call(this,name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=req("react"),{createRoot}=req("react-dom/client"),{act}=React;
const {$getRoot,$createParagraphNode,$createTextNode}=req("lexical");
const {PagePanelComposer}=req("./src/components/parari/mvp/PagePanelComposer.tsx");
const {parseBlocks}=req("./src/lib/parari/ssot-v2/parseBlocks.ts");
const {parseSubscribePanel}=req("./src/lib/parari/newsletter/subscribeSsot.ts");
const {compileReaderView}=req("./src/lib/parari/reader/compileReaderView.ts");
const bookId="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const courseId="bbbbbbbb-bbbb-4bbb-abbb-bbbbbbbbbbbb",paidId="cccccccc-cccc-4ccc-accc-cccccccccccc",ordinaryId="dddddddd-dddd-4ddd-addd-dddddddddddd",productId="eeeeeeee-eeee-4eee-aeee-eeeeeeeeeeee";
global.fetch=async url=>new Response(JSON.stringify(String(url).includes("access-link-choices")?{ok:true,choices:[{kind:"subscription",workId:ordinaryId,title:"Private work"},{kind:"purchase",workId:"ffffffff-ffff-4fff-afff-ffffffffffff",title:"For sale",productId}],setup:[],more:false}:{books:[
 {id:bookId,title:"Newsletter test",owner:"test",kind:"newsletter",free:true,paid:false},
 {id:courseId,title:"Course test",owner:"test",kind:"stepbook",free:false,paid:false},
 {id:paidId,title:"Paid test",owner:"test",kind:"newsletter",free:false,paid:true}
]}),{headers:{"Content-Type":"application/json"}});
let persisted="[PAGE] Test\ntitle: Test\n\n[T]\nOutside text";
function Page(){const [source,setSource]=React.useState(persisted);return React.createElement(PagePanelComposer,{value:source,focusWriting:true,onChange:raw=>{persisted=raw;setSource(raw);}})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function click(e){assert.ok(e,"missing button");await act(async()=>{e.dispatchEvent(new MouseEvent("click",{bubbles:true}));await wait(50);});}
function button(text,scope=document){return [...scope.querySelectorAll("button")].find(x=>x.textContent.trim()===text)}
(async()=>{
 let reactRoot=createRoot(document.querySelector("#root"));
 // Actual settings controls: all unset values are OFF. Opt-in changes only
 // the selected key, and a saved opt-in from an existing user is preserved.
 const {LectureExtensionOption}=req("./src/components/parari/settings/LectureExtensionOption.tsx");
 await act(async()=>{reactRoot.render(React.createElement(LectureExtensionOption));await wait(100)});
 assert.equal(document.querySelectorAll('#extensions fieldset').length,5);
 const checks=[...document.querySelectorAll('#extensions input[type="checkbox"]')];
 assert.equal(checks.length,10);
 assert.deepEqual(checks.filter(el=>el.checked).map(el=>el.parentElement.textContent.trim()),["NEWSLETTER"]);
 const gameCheck=checks.find(el=>el.parentElement.textContent.trim()==="GAME PANEL");
 await click(gameCheck);
 assert.equal(gameCheck.checked,true);
 assert.equal(checks.filter(el=>el.checked).length,2);
 await click(gameCheck);
 assert.equal(gameCheck.checked,false);
 assert.deepEqual(metadataChanges,[{parari_extension_game:true},{parari_extension_game:false}]);
 assert.equal(user.user_metadata.parari_extension_newsletter,true);
 await act(async()=>reactRoot.unmount());
 // Existing NEWSLETTER preset remains selectable/editable when disabled;
 // an ordinary PAGE may not newly select it until enabled.
 const {PanelSetControls}=req("./src/components/parari/editor-v2/PanelSetControls.tsx");
 const sample="[PAGE] Test\n\n[T]\nBody";
 reactRoot=createRoot(document.querySelector("#root"));
 const panelSet=(value)=>React.createElement(PanelSetControls,{value,source:sample,onChange:()=>{throw Error("Unexpected manuscript write")}});
 user.user_metadata.parari_extension_newsletter=false;
 await act(async()=>{reactRoot.render(panelSet("standard"));await wait(100)});
 const newsletterOption=()=>document.querySelector('option[value="newsletter"]');
 assert.equal(newsletterOption(),null);
 await act(async()=>reactRoot.render(panelSet("newsletter")));
 assert.ok(newsletterOption());assert.equal(document.querySelector("select").value,"newsletter");
 await act(async()=>reactRoot.render(panelSet("standard")));
 user.user_metadata.parari_extension_newsletter=true;
 await act(async()=>{window.dispatchEvent(new Event("parari-extensions-changed"));await wait(100)});
 assert.ok(newsletterOption());
 await act(async()=>reactRoot.unmount());
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
 await click([...document.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 const menu=document.querySelector("#quiet-insert-menu-active");
 assert.ok(menu);
 await click([...menu.querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("パネル")));
 assert.equal(button("ETTEXT",document.querySelector("#quiet-insert-menu-active")),undefined,"Specialist panel hidden by default");
 const beforeEnglish=persisted;
 user.user_metadata.english_authoring_enabled=true;
 await act(async()=>{window.dispatchEvent(new Event("focus"));await wait(100);});
 assert.ok(button("ETTEXT",document.querySelector("#quiet-insert-menu-active")),"Opt-in exposes specialist panel");
 user.user_metadata.english_authoring_enabled=false;
 await act(async()=>{window.dispatchEvent(new Event("focus"));await wait(100);});
 assert.equal(button("ETTEXT",document.querySelector("#quiet-insert-menu-active")),undefined,"Opt-out removes specialist panel");
 assert.equal(persisted,beforeEnglish,"Opt-in never rewrites the manuscript");
 const palette=()=>document.querySelector("#quiet-insert-menu-active");
 const refresh=async()=>act(async()=>{window.dispatchEvent(new Event("parari-extensions-changed"));await wait(100)});
 process.env.NEXT_PUBLIC_PARARI_GAME_PREVIEW="1";
 for(const [key,label] of [["game","GAME"],["fortune","FORTUNE"],["lecture","LECTURE"]]){
   if(key==="lecture")await click([...palette().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("メディア")));
   assert.equal(button(label,palette()),undefined,label+" hidden when OFF");
   user.user_metadata["parari_extension_"+key]=true;await refresh();
   assert.ok(button(label,palette()),label+" shown when ON");
   user.user_metadata["parari_extension_"+key]=false;await refresh();
   assert.equal(button(label,palette()),undefined,label+" hidden again");
 }
 await click([...palette().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("パネル")));
 delete process.env.NEXT_PUBLIC_PARARI_GAME_PREVIEW;
 user.user_metadata.parari_extension_newsletter=false;await refresh();
 assert.equal(button("ARTICLE",palette()),undefined);assert.equal(button("SUBSCRIBE",palette()),undefined);
 user.user_metadata.parari_extension_stepbook=true;await refresh();
 assert.equal(button("SUBSCRIBE",palette()),undefined);assert.equal(button("ARTICLE",palette()),undefined);
 const openAccess=async()=>click([...palette().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("購読・購入ボタン")));
 const bookCategory="NEWSLETTER・STEPBOOK・参照型BOOK";
 await openAccess();assert.ok(button(bookCategory,palette()));
 await click(button(bookCategory,palette()));
 assert.ok(button("Course test · STEPBOOK · 受講を開始する",palette()));
 assert.ok(button("Paid test · NEWSLETTER · 月額購読する",palette()));
 assert.equal(persisted,beforeEnglish,"Opening target selector never saves a placeholder");
 await click([...palette().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("パネル")));
 user.user_metadata.parari_extension_stepbook=false;
 user.user_metadata.parari_extension_newsletter=true;await refresh();
 assert.ok(button("ARTICLE",palette()));assert.equal(button("SUBSCRIBE",palette()),undefined);
 assert.equal(persisted,beforeEnglish,"Changing extension visibility preserves SSOT");
 await openAccess();
 await click(button("通常のPAGE・BOOK",palette()));
 assert.ok([...palette().querySelectorAll("button")].some(b=>b.textContent.includes("Private work")));
 await click(button(bookCategory,palette()));
 assert.ok(button("Newsletter test · NEWSLETTER · 無料で購読する",palette()));
 // Explicit target choice uses the existing SUBSCRIBE syntax for all BOOK types.
 const resetMenu=async()=>{
  await act(async()=>reactRoot.unmount());
  persisted=beforeEnglish;reactRoot=createRoot(document.querySelector("#root"));
  await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
  await click([...document.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
  await openAccess();
 };
 for(const [choice,id,label] of [
  ["Newsletter test · NEWSLETTER · 無料で購読する",bookId,"無料で購読する"],
  ["Paid test · NEWSLETTER · 月額購読する",paidId,"月額購読する"],
  ["Course test · STEPBOOK · 受講を開始する",courseId,"受講を開始する"]
 ]){
  await click(button(choice,palette()));
  const inserted=parseSubscribePanel(parseBlocks(persisted).find(b=>b.tag==="SUBSCRIBE").raw);
  assert.equal(inserted.bookId,id);assert.equal(inserted.buttonLabel,label);
  await resetMenu();await click(button(bookCategory,palette()));
 }
 // Both ordinary offers continue to use BUTTON, never the BOOK enrollment tag.
 for(const [title,href] of [["Private work","/join/work/"+ordinaryId+"?action=subscribe"],["For sale","/buy/"+productId]]){
  await click(button("通常のPAGE・BOOK",palette()));
  await click([...palette().querySelectorAll("button")].find(b=>b.textContent.startsWith(title)));
  assert.ok(parseBlocks(persisted).some(b=>b.tag==="BUTTON"&&b.raw.includes(href)));
  assert.doesNotMatch(persisted,/\[SUBSCRIBE\]/);
  await resetMenu();
 }
 // Exercise contextual form and existing nested authoring through the same entrance.
 await click(button(bookCategory,palette()));
 await click(button("この作品",palette()));
 await act(async()=>await wait(200));
 assert.match(persisted,/\[SUBSCRIBE\]/);
 assert.match(persisted,/\[\/SUBSCRIBE\]/);
 assert.doesNotMatch(persisted,/bookId:/);
 const content=document.querySelector("[data-subscribe-panel] [contenteditable=true]");
 assert.ok(content,"nested normal TEXT editor in WYSIWYG");
 await act(async()=>{content.__lexicalEditor.update(()=>{$getRoot().clear().append($createParagraphNode().append($createTextNode("Invitation text")));},{discrete:true});await wait(100)});
 assert.match(persisted,/Invitation text/);
 await click(document.querySelector('[data-focus-panel-mode="edit"]'));
 await act(async()=>await wait(200));
 const select=document.querySelector('select[aria-label="購読対象のBOOK"]')??document.querySelector('select:has(option[value="'+bookId+'"])');
 assert.ok(select,"BOOK select");
 const audienceHeader=()=>[...document.querySelectorAll("[data-focus-panel-name]")].find(el=>el.textContent==="SUBSCRIBE").parentElement;
 assert.equal(audienceHeader().querySelector("[data-panel-audience]"),null);
 assert.equal(audienceHeader().querySelector("[data-fixed-panel-audience]").textContent,"閲覧範囲：非購読者のみ");
 const textHeader=body=>[...document.querySelectorAll("[data-focus-panel-name]")].find(el=>el.textContent==="TEXT"&&el.parentElement.parentElement.textContent.includes(body)).parentElement;
 assert.equal(textHeader("Invitation text").querySelector("[data-panel-audience]"),null);
 assert.equal(textHeader("Invitation text").querySelector("[data-fixed-panel-audience]"),null);
 assert.equal(textHeader("Outside text").querySelector("select[data-panel-audience]"),null,"TEXT inherits surrounding audience");
 await click([...document.querySelector("[data-subscribe-editor]").querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 const nestedMenu=document.querySelector("#quiet-insert-menu-active");
 await click([...nestedMenu.querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("パネル")));
 assert.ok(button("表",nestedMenu));
 assert.equal(button("ARTICLE",nestedMenu),undefined);assert.equal(button("SUBSCRIBE",nestedMenu),undefined);
 await click(button("表",nestedMenu));
 assert.ok(parseBlocks(parseSubscribePanel(parseBlocks(persisted).find(b=>b.tag==="SUBSCRIBE").raw).bodySsot).some(b=>b.tag==="TABLE"));
 assert.equal(select.options[0].textContent,"この作品");assert.equal(select.value,"");
 await act(async()=>{select.value=bookId;select.dispatchEvent(new Event("change",{bubbles:true}));await wait(200)});
 assert.equal(parseSubscribePanel(parseBlocks(persisted).find(b=>b.tag==="SUBSCRIBE").raw).bookId,bookId);
 assert.match(persisted,/Outside text/);
 const currentSelect=document.querySelector('select[aria-label="購読対象のBOOK"]');
 await act(async()=>{currentSelect.value="";currentSelect.dispatchEvent(new Event("change",{bubbles:true}));await wait(100)});
 assert.doesNotMatch(persisted,/bookId:/);
 const externalSelect=document.querySelector('select[aria-label="購読対象のBOOK"]');
 await act(async()=>{externalSelect.value=bookId;externalSelect.dispatchEvent(new Event("change",{bubbles:true}));await wait(100)});
 const input=document.querySelector('input[aria-label="ボタンの文言"]');
 assert.ok(input);
 await act(async()=>{input.focus();Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(input,"読者になる");input.dispatchEvent(new Event("input",{bubbles:true}));await wait(50);input.blur();await wait(100)});
 assert.match(persisted,/buttonLabel: 読者になる/);
 await act(async()=>reactRoot.unmount());
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
 assert.ok(document.querySelector("[data-subscribe-panel]"));
 assert.equal(document.querySelector('select:has(option[value="'+bookId+'"])'),null);
 const projection=compileReaderView(persisted,"test").blocksBySheetId["reader-page-1"];
 const sub=projection.find(b=>b.tag==="SUBSCRIBE");
 assert.equal(sub.data.bookId,bookId);
 assert.equal(sub.data.buttonLabel,"読者になる");
 assert.match(JSON.stringify(sub.data.blocks),/Invitation text/);
 assert.doesNotMatch(JSON.stringify(sub),/bodySsot|\[SUBSCRIBE\]|\[T\]/);
 await act(async()=>reactRoot.unmount());
 // Do not silently widen the visibility of an older preview's restricted panel.
 persisted=persisted.replace(/\[SUBSCRIBE(?=\s|\])/,"[SUBSCRIBE audience=subscriber");
 const restricted=persisted;
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
 await click(document.querySelector('[data-focus-panel-mode="edit"]'));
 await act(async()=>await wait(100));
 assert.equal(persisted,restricted);
 assert.equal(audienceHeader().querySelector("[data-panel-audience]"),null);
 await click(audienceHeader().querySelector("[data-reset-subscription-audience]"));
 assert.doesNotMatch(persisted,/audience=subscriber/);
 assert.match(persisted,/Invitation text/);
 assert.match(persisted,/Outside text/);
 assert.ok(audienceHeader().querySelector("[data-fixed-panel-audience]"));
 await act(async()=>reactRoot.unmount());
 // SUBSCRIBE children share the parent audience; legacy restriction remains safe.
 const unrestricted=persisted;
 persisted=persisted.replace(/(\[T)(\]\nInvitation text)/,"$1 audience=paid$2").replace("[/SUBSCRIBE]","[IMAGE] https://example.test/invitation.png\n\n[BUTTON] Details | https://example.test/info\n\n[/SUBSCRIBE]");
 const restrictedChildren=persisted;
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
 await click(document.querySelector('[data-focus-panel-mode="edit"]'));
 await act(async()=>await wait(100));
 assert.equal(persisted,restrictedChildren);
 for(const tag of ["IMAGE","BUTTON"]){
   const header=[...document.querySelectorAll("[data-focus-panel-name]")].find(el=>el.textContent===tag).parentElement;
   assert.equal(header.querySelector("[data-panel-audience]"),null);
   assert.equal(header.querySelector("[data-fixed-panel-audience]"),null);
 }
 assert.equal(textHeader("Invitation text").querySelector("[data-panel-audience]"),null);
 assert.ok(textHeader("Invitation text").querySelector("[data-legacy-panel-audience=paid]"));
 assert.equal(textHeader("Invitation text").querySelector("[data-reset-subscription-audience]"),null);
 assert.match(persisted,/audience=paid/);
 assert.match(persisted,/Invitation text/);
 assert.match(persisted,/Outside text/);
 assert.equal(textHeader("Outside text").querySelector("[data-panel-audience]"),null);
 await act(async()=>reactRoot.unmount());
 persisted=unrestricted;
 // The same compiled reader is used on a public slug. Verify the live
 // status lookup controls the entire frame, not just the button.
 const {SafeReaderBody}=req("./src/components/parari/viewer-v2/SafeReaderBody.tsx");
 let subscribed=false;
 global.fetch=async url=>new Response(JSON.stringify({available:true,subscribed,book:{id:bookId,title:"Newsletter test"}}),{headers:{"Content-Type":"application/json"}});
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(SafeReaderBody,{blocks:projection}));await wait(100)});
 assert.ok(document.querySelector("[data-subscribe-panel]"));
 assert.match(document.body.textContent,/Invitation text/);
 assert.ok(button("読者になる"));
 await act(async()=>reactRoot.unmount());
 subscribed=true;
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(SafeReaderBody,{blocks:projection}));await wait(100)});
 assert.equal(document.querySelector("[data-subscribe-panel]"),null);
 assert.doesNotMatch(document.body.textContent,/Invitation text|読者になる/);
 assert.match(document.body.textContent,/Outside text/);
 await act(async()=>reactRoot.unmount());dom.window.close();
 console.log("PASS: standard PAGE insert menu, contextual/explicit target, nested TEXT, saved custom label, reopen WYSIWYG, safe reader projection, entire CTA hidden for subscriber (mock auth and DOM).");
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close()});
