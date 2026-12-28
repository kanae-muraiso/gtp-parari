// Real BOOK edit route and shared PAGE editor; isolated Auth and DB HTTP adapter.
process.env.NODE_ENV="development";
const path=require("node:path"),fs=require("node:fs"),Module=require("node:module"),assert=require("node:assert/strict");
const root=process.cwd(),req=Module.createRequire(root+"/package.json");
const {JSDOM}=req("jsdom"),ts=req("typescript");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://editor.test/editor/book/book?lang=ja",pretendToBeVisual:true});
for(const key of ["window","document","Node","Text","HTMLElement","HTMLAnchorElement","Element","Event","MouseEvent","KeyboardEvent","MutationObserver","NodeFilter","DOMParser","Range","InputEvent"])global[key]=dom.window[key];
global.self=window;Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});global.getComputedStyle=window.getComputedStyle;global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window);global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
global.ResizeObserver=class{observe(){}disconnect(){}};window.ResizeObserver=global.ResizeObserver;window.scrollTo=()=>{};
window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};window.HTMLDialogElement.prototype.close=function(){this.open=false;};
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});Range.prototype.getBoundingClientRect=rect;Range.prototype.getClientRects=()=>[rect()];HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:v=>v};window.Highlight=class{};
const rows=new Map(), writes=[]; let activeBook="book";
const user={id:"test",user_metadata:{parari_extension_newsletter:true}},client={auth:{getSession:async()=>({data:{session:{user,access_token:"test"}},error:null}),getUser:async()=>({data:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(table){
 const filters={}; const q={select:()=>q,eq:(k,v)=>(filters[k]=v,q),or:()=>q,order:()=>q,
 maybeSingle:async()=>({data:table==="parari_books"?rows.get(filters.id)??null:null,error:null}),
 then:(yes,no)=>Promise.resolve({data:table==="parari_books"?[...rows.values()].filter(r=>!filters.owner||r.owner===filters.owner):[],error:null}).then(yes,no)};
 return q;}};
const resolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const load=Module._load;Module._load=function(name,...args){if(name==="@/lib/supabaseClient")return{supabase:client};if(name==="server-only")return {};
 if(name==="next/navigation")return {useParams:()=>({id:activeBook}),useRouter:()=>({push(){},replace(){},prefetch(){}}),usePathname:()=>"/editor/book/"+activeBook,useSearchParams:()=>new URLSearchParams()};
 if(name==="next/dynamic")return {__esModule:true,default:()=>function DynamicDesk(props){return req("react").createElement(req("./src/components/parari/book/BookPaperDesk.tsx").BookPaperDesk,props)}};
 if(name.endsWith("navigation/ParticipationProvider")||name==="./ParticipationProvider")return {useParticipations:()=>({origin:null}),useParticipationLeaveGuard:()=>{}};
 if(name==="@/components/parari/notifications/NotificationBell")return {__esModule:true,default:()=>null};
 if(name==="@/components/parari/newsletter/NewsletterAnalytics")return {NewsletterAnalytics:()=>null};
 if(name==="@/components/parari/newsletter/NewsletterIssueOperations")return {NewsletterIssueOperations:()=>null};
 return load.call(this,name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=req("react"),{createRoot}=req("react-dom/client"),{act}=React;
const BookEditor=req("./src/app/editor/book/[id]/page.tsx").default;
const InlineBookEditor=req("./src/app/editor-v2/[id]/page.tsx").default;
const {PagePanelComposer}=req("./src/components/parari/mvp/PagePanelComposer.tsx");
const {parseBlocks}=req("./src/lib/parari/ssot-v2/parseBlocks.ts");
const {parseArticlePanel}=req("./src/components/parari/panels/article/articleSsot.ts");
const {makeNewsletterBookTemplate}=req("./src/lib/parari/templates/newsletterTemplate.ts");
const {replaceBookOutline,parseBookOutline}=req("./src/lib/parari/book/pageRefs.ts");
const {getPlanEntitlements}=req("./src/lib/billing/plan.ts");
const {$getRoot,$createParagraphNode,$createTextNode}=req("lexical");
const pageSource="[PAGE]\ntitle: First page\nvisibility: private\n\n[T]\nOriginal text";
const bookSource="[BOOK]\ntitle: Normal book\ncover: false\ntitlePage: false\ntoc: true\n\n[PAGE_REF id=page1]\n[PAGE_REF id=page2]";
const put=(id,title,content)=>rows.set(id,{id,owner:user.id,title,content,revision:1,visibility:"private"});
put("book","Normal book",bookSource);
put("page1","First page",pageSource);
put("page2","Second page","[PAGE]\ntitle: Second page\n\n[T]\nSecond text");
const newsletterSource=replaceBookOutline(makeNewsletterBookTemplate("ja").ssot,[{kind:"page",id:"issue1"}]);
put("newsletter","Newsletter",newsletterSource);
put("issue1","Issue one","[PAGE]\ntitle: Issue one\nvisibility: private\n\n[T]\nIssue text");
global.fetch=async(url,init)=>{
 if(url==="/api/newsletter/subscriptions?author=1")return Response.json({books:[]});
 if(url==="/api/works/update"){
  const data=JSON.parse(init.body),row=rows.get(data.workId);
  assert.ok(row);assert.equal(data.expectedRevision,row.revision);
  assert.equal(init.headers.Authorization,"Bearer test");
  writes.push(data);
  rows.set(row.id,{...row,content:data.content,title:data.title,revision:row.revision+1});
  return Response.json({ok:true,revision:row.revision+1});
 }
 if(url==="/api/collaboration/lock/claim")return Response.json({ok:true,acquired:true,lockRequired:false});
 if(url==="/api/internal/admin-status")return Response.json({isAdmin:false});
 if(url==="/api/english/authoring")return Response.json({allowed:false,enabled:false});
 if(url==="/api/works/limits")return Response.json({ok:true,limits:getPlanEntitlements("free")});
 return Response.json({ok:false},{status:404});
};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label){for(let i=0;i<80;i++){if(predicate())return;await act(async()=>await wait(25));}assert.ok(predicate(),label);}
async function click(el){assert.ok(el,"click target missing");await act(async()=>{el.click();await wait(40);});}
const button=(label,scope=document)=>[...scope.querySelectorAll("button")].find(b=>b.textContent.trim()===label);
const pageScope=id=>document.getElementById("calendar-page-"+id);
const mode=(scope,v)=>scope.querySelector(`[data-focus-panel-mode="${v}"]`);
const quietMenu=scope=>scope.querySelector("[data-book-quiet-menu]");
async function openQuietMenu(scope){const menu=quietMenu(scope);assert.ok(menu);if(!menu.open)await click(menu.querySelector("summary"));assert.equal(menu.open,true);assert.match(menu.querySelector("[data-book-menu-popover]").className,/absolute/);return menu;}
const bookToolbar=()=>document.querySelector("[data-book-outline-toolbar]");
async function insert(scope,tag,category="パネル"){
 await click([...scope.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 const menu=()=>document.getElementById("quiet-insert-menu-active");
 await until(menu,"insert menu");
 await click([...menu().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith(category)));
 if(tag==="SUBSCRIBE"){
  assert.equal(button(tag,menu()),undefined,"SUBSCRIBE is no longer an independent panel insertion");
  await click([...menu().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("購読・購入ボタン")));
  await click(button("NEWSLETTER・STEPBOOK・参照型BOOK",menu()));
  await click(button("この作品",menu()));
 }else await click(button(tag,menu()));
}
async function changeText(scope,value){const editor=scope.querySelector("[contenteditable=true]").__lexicalEditor;assert.ok(editor);await act(async()=>{editor.update(()=>{$getRoot().clear().append($createParagraphNode().append($createTextNode(value)));},{discrete:true});await wait(70);});}
(async()=>{
 let rootReact;
 async function mount(id){activeBook=id;rootReact=createRoot(document.querySelector("#root"));await act(async()=>{rootReact.render(React.createElement(BookEditor));await wait(100);});}
 async function unmount(){await act(async()=>rootReact.unmount());}
 await mount("book");
 let scope=pageScope("page1");
 assert.ok(scope);
 assert.ok(bookToolbar().querySelector('button[aria-label="＋ 新しいPAGE"]'),"small accessible new PAGE action");
 const menu=await openQuietMenu(bookToolbar());
 const importerSummary=menu.querySelector("[data-book-menu-popover] details summary");
 assert.equal(importerSummary.textContent.trim(),"既存のPAGEを取り込む");
 await click(importerSummary);
 assert.ok(importerSummary.parentElement.open,"existing PAGE import expands within the floating menu");
 assert.equal(writes.length,0,"opening BOOK menus does not save manuscript");
 await click(button("編集",scope));
 assert.equal(menu.open,false,"outside click dismisses the BOOK popover");
 assert.ok(scope.querySelector('[data-book-menu-popover] a[href="/writing/page1?mode=editing"]'),"single PAGE entry moved into the action menu");
 assert.equal(document.querySelectorAll("[data-focus-panel-controls]").length,1,"BOOK has a single shared PANEL menu");
 assert.equal(scope.querySelectorAll("[data-focus-panel-controls]").length,0);
 assert.ok(document.querySelector("[data-focus-owner-topbar]"));
 assert.ok(document.querySelector("[data-work-palette-picker]"));
 assert.ok(button("▸ BOOK"));assert.ok(button("▸ SSOT"));assert.ok(button("▸ memo"));
 assert.ok(!scope.textContent.includes("page1"),"referenced PAGE IDs are not displayed in the manuscript list");
 await click(button("▸ BOOK"));
 assert.ok([...document.querySelectorAll("input")].some(input=>input.value==="Normal book"));
 await click(button("▾ BOOK"));
 assert.match(scope.textContent,/Original text/);
 assert.equal(scope.querySelectorAll("[data-focus-panel-name]").length,0);
 await changeText(scope,"Edited from BOOK");
 await until(()=>rows.get("page1").content.includes("Edited from BOOK"),"actual BOOK page autosave request");
 const top=document.querySelector("[data-focus-toolbar]");
 assert.ok(top.firstElementChild.matches("[data-focus-panel-controls]"));
 assert.ok(!top.textContent.includes("▸ BOOK"),"BOOK settings have their own outline row");
 assert.ok(bookToolbar().textContent.includes("▸ BOOK"));
 assert.equal(scope.querySelectorAll("[data-focus-page-row]").length,1,"one PAGE header row");
 const textDot=scope.querySelector('[data-focus-panel-dot][aria-label$="TEXT"]');
 assert.ok(textDot,"TEXT shares the quiet panel dot");
 await click(textDot);
 assert.equal(document.querySelectorAll("[data-focus-panel-menu]").length,1);
 await click([...document.querySelector("[data-focus-panel-menu]").querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("スタイル")));
 const styleMenu=document.querySelector("[data-focus-panel-menu]");
 await click(styleMenu.querySelector('[aria-label="背景色"] button[aria-label="青"]'));
 await until(()=>rows.get("page1").content.includes("pstyle.backgroundColor=blue"),"style edits save to existing SSOT");
 assert.match(rows.get("page1").content,/Edited from BOOK/);
 assert.equal(parseBlocks(rows.get("page1").content).filter(b=>b.tag==="PAGE").length,1);
 const styledText=scope.querySelector(".bg-blue-50 [contenteditable=true]");
 assert.ok(styledText,"style renders through the shared frame around the active editor");
 const assertTransparent=(editor,frame)=>{
  assert.ok(editor.classList.contains("text-inherit"),"TEXT inherits the readable frame foreground");
  for(let el=editor;el!==frame;el=el.parentElement){
   assert.ok(el,"editor is inside the styled frame");
   assert.ok(!el.classList.contains("bg-white"),"no opaque white editor shell masks the chosen color");
  }
 };
 assertTransparent(styledText,styledText.closest(".bg-blue-50"));
 await click(styleMenu.querySelector('[aria-label="背景色"] button[aria-label="黒"]'));
 await until(()=>rows.get("page1").content.includes("pstyle.backgroundColor=black"),"dark background saves");
 const darkText=scope.querySelector(".bg-neutral-900.text-white [contenteditable=true]");
 assert.ok(darkText,"dark panel supplies white foreground");
 assertTransparent(darkText,darkText.closest(".bg-neutral-900.text-white"));
 await click(styleMenu.querySelector('[aria-label="背景色"] button[aria-label="青"]'));
 await until(()=>rows.get("page1").content.includes("pstyle.backgroundColor=blue"),"restore blue style");
 await click(top.querySelector("summary"));
 assert.equal(document.querySelector("[data-focus-panel-menu]"),null,"outside click dismisses dot menu");
 const beforePageSettings=writes.length;
 await click(scope.querySelector("[data-focus-page-settings]"));
 assert.ok(scope.querySelector("[data-focus-design-actions]"));
 await click(button("閉じる",scope.querySelector("[data-focus-design-actions]")));
 assert.equal(scope.querySelector("[data-focus-page-settings]").getAttribute("aria-expanded"),"false");
 assert.equal(writes.length,beforePageSettings,"PAGE settings and return to WYSIWYG do not rewrite source");

 for(const tag of ["ARTICLE","TOC","COVER","SUBSCRIBE"]){
  await insert(scope,tag);
  await until(()=>parseBlocks(rows.get("page1").content).some(b=>b.tag===tag),tag+" autosave");
 }
 assert.ok(scope.querySelector("article [contenteditable=true]"),"ARTICLE body is directly editable in WYSIWYG");
 await changeText(scope.querySelector("article"),"Inside article");
 await until(()=>rows.get("page1").content.includes("Inside article"),"nested text autosave");
 const articleDot=scope.querySelector('[data-focus-panel-dot][aria-label$="ARTICLE"]');
 await click(articleDot);
 await click([...document.querySelector("[data-focus-panel-menu]").querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("スタイル")));
 const articleStyle=document.querySelector("[data-focus-panel-menu]");
 const padding=[...articleStyle.querySelectorAll("label")].find(e=>e.textContent.includes("内側余白")).querySelector("select");
 await act(async()=>{padding.value="m";padding.dispatchEvent(new window.Event("change",{bubbles:true}));});
 await until(()=>parseBlocks(rows.get("page1").content).some(b=>b.tag==="ARTICLE"&&b.attrs?.includes("pstyle.padding=m")),"ARTICLE shares the same panel styling");
 assert.match(rows.get("page1").content,/Inside article/);
 await click(articleStyle.querySelector('[aria-label="背景色"] button[aria-label="緑"]'));
 await until(()=>parseBlocks(rows.get("page1").content).some(b=>b.tag==="ARTICLE"&&b.attrs?.includes("pstyle.backgroundColor=green")),"ARTICLE background saves");
 const nestedText=scope.querySelector(".bg-green-50 article [contenteditable=true]");
 assert.ok(nestedText,"ARTICLE background wraps nested editor");
 assertTransparent(nestedText,nestedText.closest(".bg-green-50"));
 await click(top.querySelector("summary"));

 const before=rows.get("page1").content, count=writes.length;
 await click(mode(document,"guides"));assert.ok(scope.querySelector("[data-focus-panel-boundary]"));
 await click(mode(document,"edit"));assert.ok([...scope.querySelectorAll("[data-focus-panel-name]")].some(e=>e.textContent==="ARTICLE"));
 assert.ok(scope.querySelector("[data-panel-audience]"));
 await click(mode(document,"view"));assert.equal(scope.querySelectorAll("[data-focus-panel-name]").length,0);
 await act(async()=>await wait(800));assert.equal(rows.get("page1").content,before);assert.equal(writes.length,count,"modes are not persisted");
 assert.equal(rows.get("book").content,bookSource);
 assert.match(rows.get("page2").content,/Second text/);
 assert.deepEqual(parseBlocks(before).filter(b=>b.kind!=="text"||b.raw.replace(/[\s\u200B\uFEFF]/g,"").length).map(b=>b.kind==="text"?"T":b.tag),["PAGE","T","ARTICLE","TOC","COVER","SUBSCRIBE"]);
 assert.ok(writes.every(w=>w.workId==="page1"));
 await unmount();
 await mount("book");scope=pageScope("page1");await click(button("編集",scope));
 assert.match(scope.textContent,/Edited from BOOK/);assert.match(scope.querySelector("article").textContent,/Inside article/);
 assert.equal(document.querySelectorAll("[data-focus-panel-controls]").length,1);
 await click(mode(document,"edit"));
 await click(button("本文"));
 assert.match(document.querySelector("[data-book-leading-insert]").className,/h-0/,"leading BOOK insertion reserves no separate row");
 assert.ok(document.querySelector("[data-book-leading-insert] [data-focus-insert-boundary]"));
 let second=pageScope("page2");await until(()=>second.querySelector("[data-focus-panel-name]"),"newly mounted PAGE inherits BOOK design mode");
 assert.equal(document.querySelectorAll("[data-focus-panel-controls]").length,1);
 assert.ok(pageScope("page1").querySelector("[data-focus-panel-name]"));
 await click(mode(document,"view"));
 assert.equal(document.querySelectorAll("[data-focus-panel-name]").length,0);
 await click(mode(document,"guides"));
 assert.ok(pageScope("page1").querySelector("[data-focus-panel-boundary]"));
 assert.ok(second.querySelector("[data-focus-panel-boundary]"));
 await click(mode(document,"view"));
 assert.equal(document.querySelectorAll("[data-focus-panel-boundary]").length,0);
 const panelMenu=document.querySelector("[data-focus-panel-controls]");
 assert.equal(panelMenu.querySelector("[data-focus-panel-mode=closed]"),null,"fold mode removed from the standard editor");
 assert.ok(panelMenu.querySelector("[data-focus-panel-options]"),"authoring options retained");
 assert.equal(document.querySelectorAll("[data-folded-panel-trigger]").length,0);
 assert.ok(second.querySelector("[contenteditable=true]"));
 assert.equal(second.querySelectorAll("[data-focus-page-row]").length,1);
 await openQuietMenu(bookToolbar());
 await click(button("原稿の机",bookToolbar()));
 let desk=document.querySelector('dialog[aria-label="原稿の机"]');
 assert.ok(desk?.open);
 await click([...desk.querySelectorAll("button")].find(b=>b.textContent.includes("Second page")));
 await until(()=>desk.querySelector("[data-focus-panel-controls]"),"Paper Desk shared editor");
 await click([...desk.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 await until(()=>desk.querySelector("#quiet-insert-menu-active"),"quiet insert menu stays inside the modal dialog");
 assert.equal(document.getElementById("quiet-insert-menu-active").closest("dialog"),desk);
 await click([...desk.querySelectorAll("#quiet-insert-menu-active button")].find(b=>b.textContent.includes("閉じる")));
 await click(desk.querySelector("[data-focus-panel-dot]"));
 assert.equal(document.querySelector("[data-focus-panel-menu]").closest("dialog"),desk);
 await click(desk.querySelector("[data-focus-panel-dot]"));
 await changeText(desk,"Edited at Paper Desk");
 await until(()=>rows.get("page2").content.includes("Edited at Paper Desk"),"Paper Desk PAGE autosave");
 assert.equal(rows.get("book").content,bookSource);
 await click([...desk.querySelectorAll("button")].find(b=>b.textContent.trim()==="閉じる"));
 await click(button("▸ SSOT"));
 await click(button("BOOKのSSOT"));
 const inspector=document.querySelector('textarea[aria-label="BOOKのSSOT"]');
 assert.ok(inspector.readOnly);assert.equal(inspector.value,bookSource);
 await click(button("展開した全文"));
 assert.match(document.querySelector('textarea[aria-label="展開した全文"]').value,/Edited from BOOK/);
 await click(button("▾ SSOT"));
 const page1Saved=rows.get("page1").content,page2Saved=rows.get("page2").content;
 await click(button("MODERN",document.querySelector("[data-work-palette-picker]")));
 await until(()=>rows.get("book").content.includes("workPalette: modern"),"palette uses existing BOOK SSOT save");
 assert.deepEqual(parseBlocks(rows.get("book").content).filter(b=>b.tag==="PAGE_REF").map(b=>b.raw.trim()),parseBlocks(bookSource).filter(b=>b.tag==="PAGE_REF").map(b=>b.raw.trim()));
 assert.equal(rows.get("page1").content,page1Saved);assert.equal(rows.get("page2").content,page2Saved);
 await click(button("一覧"));
 const importer=[...document.querySelectorAll("summary")].find(element=>element.textContent.trim()==="既存のPAGEを取り込む");
 assert.ok(importer.compareDocumentPosition(pageScope("page1"))&Node.DOCUMENT_POSITION_FOLLOWING,"import is available before the manuscript");
 await openQuietMenu(pageScope("page2"));
 await click(pageScope("page2").querySelector('button[aria-label="上へ移動"]'));
 await until(()=>parseBookOutline(rows.get("book").content).filter(e=>e.kind==="page")[0]?.id==="page2","ordinary outline reorder saved");
 await openQuietMenu(pageScope("page1"));
 await click(button("前に章扉",pageScope("page1")));
 await until(()=>parseBookOutline(rows.get("book").content).some(e=>e.kind==="chapter"),"chapter saved");
 await click(button("本文"));
 assert.ok(document.querySelector("[data-book-chapter] [data-focus-insert-boundary]"),"chapter insertion has a zero-height boundary");
 await click(button("一覧"));
 await openQuietMenu(pageScope("page1"));
 await click(button("外す",pageScope("page1")));
 await until(()=>!parseBookOutline(rows.get("book").content).some(e=>e.kind==="page"&&e.id==="page1"),"remove reference saved");
 assert.equal(rows.get("page1").content,page1Saved);assert.equal(rows.get("page2").content,page2Saved);
 await unmount();
 console.log("PASS: existing outline reordering, chapter addition and removal preserve independent PAGEs.");
 console.log("PASS: actual reference BOOK list/expanded editors and Paper Desk, four panel additions, nested WYSIWYG, global guide/design, lazy PAGE inheritance, autosave/reopen, isolated palette/BOOK/PAGE changes and read-only SSOT.");
 window.localStorage.removeItem("parari:book-page-display-mode");
 await mount("newsletter");scope=pageScope("issue1");
 assert.ok(bookToolbar().querySelector('button[aria-label="＋ 新しい号"]'));
 assert.ok(scope.querySelector('button[aria-label="この号から次号を作る：Issue one"]'));
 assert.ok(!button("原稿の机",bookToolbar()),"newsletter cannot enter ordinary BOOK-only management");
 await click(button("編集",scope));
 assert.equal(document.querySelectorAll("[data-focus-panel-controls]").length,1);
 assert.match(bookToolbar().textContent,/▸ BOOK.*1 号発行済み/);
 assert.match(scope.querySelector("[data-focus-page-row]").textContent,/第1号・発行済み/);
 assert.ok(scope.querySelector("[data-focus-page-row] button[aria-label*=この号から次号を作る]"));
 await insert(scope,"ARTICLE");
 await until(()=>rows.get("issue1").content.includes("[/ARTICLE]"),"newsletter issue autosave");
 assert.equal(rows.get("newsletter").content,newsletterSource);
 assert.equal(parseBlocks(rows.get("issue1").content).filter(b=>b.tag==="PAGE").length,1);
 assert.equal(parseBlocks(rows.get("issue1").content).some(b=>b.tag==="CHAPTER"||b.tag==="BOOK"),false);
 await unmount();
 console.log("PASS: existing NEWSLETTER BOOK route uses the same shared PAGE composer without modifying issue order or publishing.");
 const legacy="[BOOK] Legacy title\nunknownMeta: keep\ncover: false\n\n[PAGE] Legacy first\nOrdinary legacy body\n[IMAGE] https://example.com/old.jpg\n\n[PAGE] Legacy second\nSecond legacy body";
 let current=legacy, changes=[];
 function InlineBook(){
  const [value,setValue]=React.useState(legacy);
  return React.createElement(PagePanelComposer,{focusWriting:true,inlineBookToolbar:true,value,onChange:next=>{current=next;changes.push(next);setValue(next)}});
 }
 rootReact=createRoot(document.querySelector("#root"));await act(async()=>{rootReact.render(React.createElement(InlineBook));await wait(150)});
 assert.equal(document.querySelector("h1").textContent,"Legacy title");
 assert.equal(document.querySelectorAll("[data-focus-panel-controls]").length,1);
 assert.ok(button("▸ BOOK"));
 await click(mode(document,"edit"));
 assert.ok([...document.querySelectorAll("[data-focus-panel-name]")].some(e=>e.textContent==="PAGE"));
 assert.ok(![...document.querySelectorAll("[data-focus-panel-name]")].some(e=>e.textContent==="BOOK"));
 await click(mode(document,"view"));
 await click(button("▸ BOOK"));
 assert.ok([...document.querySelectorAll("input")].some(input=>input.value==="Legacy title"));
 assert.equal(changes.length,0,"display and BOOK settings opening never rewrite legacy SSOT");
 const coverCheckbox=[...document.querySelectorAll("label")].find(label=>label.textContent.trim()==="表紙").querySelector("input[type=checkbox]");
 await click(coverCheckbox);
 await until(()=>current.includes("cover: true"),"existing BOOK setting updates same inline source");
 assert.match(current,/unknownMeta: keep/);
 assert.match(current,/Ordinary legacy body/);
 assert.match(current,/https:\/\/example.com\/old.jpg/);
 assert.match(current,/Second legacy body/);
 assert.equal(parseBlocks(current).filter(b=>b.tag==="PAGE").length,2);
 assert.equal(parseBlocks(current).some(b=>b.tag==="PAGE_REF"),false);
 await unmount();
 console.log("PASS: inline legacy BOOK settings entry, shared toolbar, original inline PAGEs, old image, body and unknown metadata preserved.");
 // Exercise the actual old inline BOOK entrypoint, including the explicit
 // recovery URL and the return action. Auth/lock and saves use the adapter above.
 put("legacy-inline","Legacy title",legacy);
 const writesBeforeRecovery=writes.length;
 async function mountInline(id,query){
  activeBook=id;
  window.history.replaceState(null,"","/editor-v2/"+id+query);
  rootReact=createRoot(document.querySelector("#root"));
  await act(async()=>{rootReact.render(React.createElement(InlineBookEditor));await wait(150)});
  await until(()=>document.querySelector("main")&&!document.body.textContent.includes("BOOK作品を読み込んでいます"),"inline BOOK route loaded");
 }
 await mountInline("legacy-inline","?lang=ja");
 await until(()=>document.querySelector("[data-focus-toolbar]"),"ordinary legacy BOOK uses standard editor");
 assert.ok(button("▸ BOOK"));
 assert.ok(!button("標準エディタ")); // already in standard mode
 assert.doesNotMatch(document.body.textContent,/従来の編集表示|Classic editor/);
 await unmount();
 await mountInline("legacy-inline","?mode=legacy&lang=ja");
 await until(()=>button("標準エディタ"),"explicit recovery opens retained classic editor");
 assert.equal(document.querySelectorAll("[data-focus-toolbar]").length,0);
 assert.doesNotMatch(document.body.textContent,/従来の編集表示|Classic editor/);
 await click(button("標準エディタ"));
 await until(()=>document.querySelector("[data-focus-toolbar]"),"return to standard editor");
 assert.equal(new URL(window.location.href).searchParams.get("mode"),null);
 assert.equal(new URL(window.location.href).searchParams.get("lang"),"ja");
 assert.ok(button("▸ BOOK"));
 assert.doesNotMatch(document.body.textContent,/従来の編集表示|Classic editor/);
 assert.match(document.body.textContent,/Ordinary legacy body/);
 assert.match(document.body.textContent,/Second legacy body/);
 await act(async()=>await wait(1000));
 assert.equal(writes.length,writesBeforeRecovery,"opening recovery and returning must not save");
 assert.equal(rows.get("legacy-inline").content,legacy);
 await unmount();
 await mountInline("legacy-inline","?lang=ja");
 await until(()=>document.querySelector("[data-focus-toolbar]"),"normal reload remains in standard editor");
 assert.ok(!button("標準エディタ"));
 await unmount();
 put("legacy-denied","Private legacy",legacy);
 rows.get("legacy-denied").owner="other-user";
 await mountInline("legacy-denied","?mode=legacy");
 await until(()=>document.body.textContent.includes("この作品を編集する権限がありません"),"recovery retains existing permission check");
 assert.ok(!button("標準エディタ"));
 assert.equal(writes.length,writesBeforeRecovery);
 await unmount();
 console.log("PASS: actual inline BOOK entry defaults to standard; explicit legacy recovery, standard return, URL preservation, unchanged SSOT and permission denial.");
 // Instagram: real PAGE insertion and paste in the book's shared Writing surface.
 const {normalizeInstagramUrl}=req("./src/components/parari/panels/instagram/instagramUrl.ts");
 const {compileReaderView}=req("./src/lib/parari/reader/compileReaderView.ts");
 assert.equal(normalizeInstagramUrl("https://www.instagram.com/reel/Ab_C-1/?igsh=tracking"),"https://www.instagram.com/reel/Ab_C-1/");
 for(const url of ["https://instagram.com/p/","https://instagram.com/profile/","https://instagram.com.evil.test/p/ABC/","https://instagram.com/p/ABC/comments/","ftp://instagram.com/p/ABC/"])assert.equal(normalizeInstagramUrl(url),"");
 put("instagram-book","Instagram test","[BOOK] Instagram test\ncover: false\ntitlePage: false\ntoc: false\n\n[PAGE_REF id=instagram-page]");
 put("instagram-page","Instagram page","[PAGE] Instagram page\nvisibility: private\n\n[T]\nBefore Instagram");
 // Simulate the real Instagram DOM observed in production, including the
 // registered loading payload that remains until the player resizes.
 const instagramCss=document.createElement("style");
 instagramCss.textContent=fs.readFileSync(path.join(root,"src/app/globals.css"),"utf8").match(/\[data-parari-instagram-embed\][^{]*\{[^}]+\}/g).join("\n");
 document.head.appendChild(instagramCss);
 window.instgrm={Embeds:{process(){
   for(const block of document.querySelectorAll("blockquote.instagram-media")){
     const frame=document.createElement("iframe");
     frame.src=block.dataset.instgrmPermalink+"embed/";
     frame.setAttribute("height","0");
     frame.style.position="absolute";
     block.className="instagram-media-registered";
     block.before(frame);
   }
 }}};
 window.history.replaceState(null,"","/editor/book/instagram-book?lang=ja");
 await mount("instagram-book");scope=pageScope("instagram-page");
 await click(button("編集",scope));
 await insert(scope,"Instagram","メディア");
 await until(()=>scope.querySelector('input[aria-label="Instagram URL"]'),"Instagram URL input immediately visible in WYSIWYG");
 const paste=async(input,value)=>{
   const event=new Event("paste",{bubbles:true,cancelable:true});
   Object.defineProperty(event,"clipboardData",{value:{getData:()=>value}});
   await act(async()=>input.dispatchEvent(event));
 };
 const firstUrl="https://www.instagram.com/reel/Ab_C-1/";
 await paste(scope.querySelector('input[aria-label="Instagram URL"]'),firstUrl+"?igsh=tracking");
 await until(()=>parseBlocks(rows.get("instagram-page").content).some(b=>b.tag==="INSTAGRAM"&&b.raw.split("\n")[0].endsWith(firstUrl)),"Instagram permalink autosaves from paste alone");
 await until(()=>scope.querySelector('iframe[src="'+firstUrl+'embed/"]'),"Instagram preview initialized");
 assert.equal(scope.querySelector('input[aria-label="Instagram URL"]'),null,"URL field disappears after paste");
 const instagramFrame=scope.querySelector('iframe[src="'+firstUrl+'embed/"]');
 assert.ok(instagramFrame.closest("[data-parari-instagram-embed]"),"official iframe is covered by the zero-height layout guard");
 const registeredPayload=instagramFrame.nextElementSibling;
 assert.equal(getComputedStyle(instagramFrame).minHeight,"560px","the full native error or player card remains visible");
 assert.equal(getComputedStyle(registeredPayload).visibility,"hidden","loading payload is not displayed alongside the iframe");
 assert.equal(getComputedStyle(registeredPayload).position,"absolute","loading payload adds no layout height");
 assert.equal(scope.querySelector('a[href="'+firstUrl+'"]:not([hidden])'),null,"no redundant external link beside the Instagram player");
 await act(async()=>instagramFrame.setAttribute("height","650"));
 assert.notEqual(getComputedStyle(instagramFrame).minHeight,"560px","a successfully resized player uses its own height");
 assert.equal(getComputedStyle(registeredPayload).visibility,"hidden","no additional loading display after resizing");
 assert.doesNotMatch(scope.textContent,/Instagramで開く/);
 assert.match(rows.get("instagram-page").content,/Before Instagram/);
 await click(mode(document,"edit"));
 const secondUrl="https://www.instagram.com/p/Next_2/";
 await paste(scope.querySelector('input[aria-label="Instagram URL"]'),secondUrl);
 await until(()=>parseBlocks(rows.get("instagram-page").content).some(b=>b.tag==="INSTAGRAM"&&b.raw.split("\n")[0].endsWith(secondUrl)),"URL replacement saves");
 await click(mode(document,"view"));
 await until(()=>scope.querySelector('iframe[src="'+secondUrl+'embed/"]'),"replace and switch modes without stale iframe");
 await unmount();
 await mount("instagram-book");scope=pageScope("instagram-page");await click(button("編集",scope));
 await until(()=>scope.querySelector('iframe[src="'+secondUrl+'embed/"]'),"reopened saved Instagram");
 assert.equal(scope.querySelector('a[href="'+secondUrl+'"]:not([hidden])'),null,"no redundant external link after reopening");
 const compiled=compileReaderView(rows.get("instagram-page").content,"instagram-page");
 assert.ok(compiled);
 assert.match(JSON.stringify(compiled),/https:\/\/www.instagram.com\/p\/Next_2\//);
 await unmount();
 // A legacy placeholder and existing metadata remain recoverable via paste.
 const legacyInstagram="[PAGE] Instagram page\n\n[INSTAGRAM pstyle.backgroundColor=blue] https://www.instagram.com/p/\n[TITLE] Keep title\n[ASPECT] 4:5\n[INSTAGRAM_WIDTH] 75\n[CAPTION] Keep caption";
 let instagramSource=legacyInstagram;
 function InstagramLegacy(){
  const [value,setValue]=React.useState(legacyInstagram);
  return React.createElement(PagePanelComposer,{focusWriting:true,value,onChange:next=>{instagramSource=next;setValue(next)}});
 }
 rootReact=createRoot(document.querySelector("#root"));await act(async()=>rootReact.render(React.createElement(InstagramLegacy)));
 await paste(document.querySelector('input[aria-label="Instagram URL"]'),firstUrl);
 assert.match(instagramSource,/pstyle.backgroundColor=blue/);
 for(const field of ["[TITLE] Keep title","[ASPECT] 4:5","[INSTAGRAM_WIDTH] 75","[CAPTION] Keep caption"])assert.ok(instagramSource.includes(field),field);
 await unmount();
 // Test the notification deadline without waiting real seconds. A missing
 // iframe and two independently sized embeds reproduce the public PAGE cases.
 const {InstagramEmbed}=req("./src/components/parari/panels/instagram/InstagramEmbed.tsx");
 const {parseInstagramPanel}=req("./src/components/parari/panels/instagram/parseInstagramPanel.ts");
 const savedTimeout=window.setTimeout,savedClearTimeout=window.clearTimeout;
 const deadlines=new Map();let deadlineId=100000;
 window.setTimeout=(callback,delay,...args)=>{
  if(delay!==12000)return savedTimeout.call(window,callback,delay,...args);
  const id=++deadlineId;deadlines.set(id,()=>callback(...args));return id;
 };
 window.clearTimeout=id=>{
  if(id>100000){deadlines.delete(id);return;}
  savedClearTimeout.call(window,id);
 };
 const fireDeadlines=()=>{for(const [id,fire] of deadlines){deadlines.delete(id);fire();}};
 const originalProcess=window.instgrm.Embeds.process;
 const noFrameUrl="https://www.instagram.com/reel/NoFrame/";
 window.instgrm.Embeds.process=()=>{
  // Keep this block unregistered to simulate a script that never creates a frame.
  document.querySelectorAll('blockquote[data-instgrm-permalink="'+noFrameUrl+'"]').forEach(b=>b.classList.remove("instagram-media"));
  originalProcess();
 };
 const embed=(url,key)=>React.createElement("section",{key,id:key},React.createElement(InstagramEmbed,{data:parseInstagramPanel("[INSTAGRAM] "+url)}));
 const renderEmbeds=(badUrl)=>React.createElement(React.Fragment,null,embed(badUrl,"bad"),embed(secondUrl,"good"),embed(noFrameUrl,"missing"));
 const findFrame=key=>document.querySelector("#"+key+" iframe");
 const findNotice=key=>document.querySelector("#"+key+" [data-instagram-embed-unavailable]");
 rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>rootReact.render(renderEmbeds(firstUrl)));
 await until(()=>findFrame("bad")&&findFrame("good"),"independent iframe initialization");
 assert.equal(findFrame("missing"),null);
 for(const key of ["bad","good","missing"])assert.equal(findNotice(key),null,"no premature error: "+key);
 assert.equal(deadlines.size,3);
 await act(async()=>findFrame("good").setAttribute("height","881"));
 await act(async()=>fireDeadlines());
 assert.match(findNotice("bad").textContent,/埋め込みが許可されていないか/);
 assert.equal(findNotice("good"),null,"successful embed shows no notice");
 assert.ok(findNotice("missing"),"missing iframe also gets a notice");
 assert.equal(document.querySelector("#missing blockquote [role=status]").style.display,"none","loading message suppressed when notice is shown");
 assert.ok(findFrame("bad"),"native Instagram error/player remains visible");
 assert.equal(document.querySelector('#bad a:not([hidden])'),null,"no duplicate external link");
 await act(async()=>findFrame("bad").setAttribute("height","650"));
 await until(()=>!findNotice("bad"),"late resize clears the notice");
 const replacementUrl="https://www.instagram.com/reel/Replacement/";
 await act(async()=>rootReact.render(renderEmbeds(replacementUrl)));
 await until(()=>findFrame("bad")?.src===replacementUrl+"embed/","URL changes initialize a fresh iframe");
 assert.equal(findNotice("bad"),null,"replacement URL does not inherit notice");
 assert.equal(deadlines.size,1);
 await act(async()=>fireDeadlines());
 assert.ok(findNotice("bad"),"new URL gets its own deadline");
 await act(async()=>rootReact.render(renderEmbeds(firstUrl)));
 assert.equal(deadlines.size,1);
 await unmount();
 assert.equal(deadlines.size,0,"unmount cancels pending deadlines");
 window.setTimeout=savedTimeout;window.clearTimeout=savedClearTimeout;
 window.instgrm.Embeds.process=originalProcess;
 instagramCss.remove();
 console.log("PASS: Instagram per-panel unavailable notice, successful and delayed resize, missing frame, URL change and timeout cleanup.");
 console.log("PASS: Instagram Writing insertion, one-paste autosave, URL replacement, reader compilation, script DOM replacement, no duplicate link, reopening and legacy metadata preservation.");
 // YouTube uses the same one-paste Writing workflow and the existing reader.
 const {validateYoutubePanelUrl,extractYoutubeVideoId}=req("./src/lib/parari/youtubeUrl.ts");
 const videoId="abcDEF12345",nextId="Next_123456";
 const youtubeLinks=[
   "https://www.youtube.com/watch?v="+videoId,
   "https://youtu.be/"+videoId+"?si=share",
   "https://www.youtube.com/shorts/"+videoId,
   "https://www.youtube.com/live/"+videoId,
   "https://www.youtube.com/embed/"+videoId
 ];
 for(const url of youtubeLinks){assert.ok(validateYoutubePanelUrl(url),url);assert.equal(extractYoutubeVideoId(url),videoId)}
 for(const url of ["https://www.youtube.com/", "https://youtube.com.evil.test/watch?v="+videoId,"https://youtube.com/watch?v=incomplete","ftp://youtube.com/watch?v="+videoId,"https://youtube.com/watch?v="+videoId+"%2Fbad"])assert.equal(validateYoutubePanelUrl(url),false,url);
 put("youtube-book","YouTube test","[BOOK] YouTube test\ncover: false\ntitlePage: false\ntoc: false\n\n[PAGE_REF id=youtube-page]");
 put("youtube-page","YouTube page","[PAGE] YouTube page\nvisibility: private\n\n[T]\nBefore YouTube");
 window.history.replaceState(null,"","/editor/book/youtube-book?lang=ja");
 await mount("youtube-book");scope=pageScope("youtube-page");
 await click(button("編集",scope));
 await insert(scope,"YouTube","メディア");
 const youtubeField=()=>scope.querySelector('input[aria-label="YouTube URL"]');
 await until(youtubeField,"YouTube URL input immediately visible in WYSIWYG");
 await paste(youtubeField(),youtubeLinks[1]);
 await until(()=>parseBlocks(rows.get("youtube-page").content).some(b=>b.tag==="YOUTUBE"&&b.raw.split("\n")[0].endsWith(youtubeLinks[1])),"YouTube URL autosaves from paste alone");
 await until(()=>scope.querySelector('iframe[src="https://www.youtube.com/embed/'+videoId+'"]'),"YouTube preview iframe from shortened URL");
 assert.equal(youtubeField(),null,"URL field disappears after paste");
 assert.match(rows.get("youtube-page").content,/Before YouTube/);
 await click(mode(document,"edit"));
 await paste(youtubeField(),"https://www.youtube.com/shorts/"+nextId);
 await until(()=>parseBlocks(rows.get("youtube-page").content).some(b=>b.tag==="YOUTUBE"&&b.raw.split("\n")[0].endsWith(nextId)),"YouTube URL replacement saves");
 await click(mode(document,"view"));
 await until(()=>scope.querySelector('iframe[src="https://www.youtube.com/embed/'+nextId+'"]'),"new iframe in WYSIWYG");
 await unmount();
 await mount("youtube-book");scope=pageScope("youtube-page");await click(button("編集",scope));
 await until(()=>scope.querySelector('iframe[src="https://www.youtube.com/embed/'+nextId+'"]'),"reopened saved YouTube");
 const youtubeCompiled=compileReaderView(rows.get("youtube-page").content,"youtube-page");
 assert.ok(youtubeCompiled);assert.ok(JSON.stringify(youtubeCompiled).includes("https://www.youtube.com/shorts/"+nextId));
 await unmount();
 const legacyYoutube="[PAGE] YouTube page\n\n[YOUTUBE:wide pstyle.backgroundColor=blue]\n[TITLE] Keep title\n[ASPECT] 4:5\n[YOUTUBE_WIDTH] 75\n[CAPTION] Keep caption";
 let youtubeSource=legacyYoutube;
 function YoutubeLegacy(){
   const [value,setValue]=React.useState(legacyYoutube);
   return React.createElement(PagePanelComposer,{focusWriting:true,value,onChange:next=>{youtubeSource=next;setValue(next)}});
 }
 rootReact=createRoot(document.querySelector("#root"));await act(async()=>rootReact.render(React.createElement(YoutubeLegacy)));
 await paste(document.querySelector('input[aria-label="YouTube URL"]'),youtubeLinks[0]);
 assert.match(youtubeSource,/\[YOUTUBE:wide /);
 assert.match(youtubeSource,/pstyle.backgroundColor=blue/);
 for(const field of ["[TITLE] Keep title","[ASPECT] 4:5","[YOUTUBE_WIDTH] 75","[CAPTION] Keep caption"])assert.ok(youtubeSource.includes(field),field);
 await unmount();
 console.log("PASS: YouTube Writing insertion, five supported URL forms, one-paste autosave, URL replacement, reader compilation, reopening and legacy metadata preservation.");
 {
 // PAGE header crop uses the existing image crop UI and the real BOOK save path.
 const original="https://images.example.test/original.jpg";
 const cropped="https://images.example.test/cropped.jpg";
 const cropPage="[PAGE pstyle.width=default pstyle.border=none pstyle.borderColor=gray pstyle.backgroundColor=blue pstyle.radius=none pstyle.padding=none pstyle.gap=default pstyle.lineHeight=2 pstyle.paragraphGap=1] Crop page\ntitle: Crop page\nsubtitle: Keep subtitle\nmainImage: "+original+"\nmainImageWidth: 75\nmainImageOrder: imageFirst\nvisibility: private\nunknownMeta: keep\n\n[T]\nKeep manuscript";
 const uploads=[], drawings=[];
 let uploadFailure=false, releaseUpload=null, pauseUpload=false;
 client.storage={from(bucket){
   assert.equal(bucket,"parari-images");
   return {
     async upload(path,blob,options){
       uploads.push({path,blob,options});
       if(pauseUpload)await new Promise(resolve=>{releaseUpload=resolve});
       return {error:uploadFailure?{message:"Storage failure"}:null};
     },
     getPublicUrl(){return {data:{publicUrl:cropped}};}
   };
 }};
 global.Image=class {
   naturalWidth=1200;naturalHeight=800;
   set src(value){this.url=value;queueMicrotask(()=>this.onload?.());}
 };
 window.HTMLCanvasElement.prototype.getContext=function(){return {fillRect(){},drawImage(...args){drawings.push(args);}};};
 window.HTMLCanvasElement.prototype.toBlob=function(callback,type){callback(new Blob(["cropped"],{type}));};
 put("crop-book","Crop test","[BOOK] Crop test\ncover: false\ntitlePage: false\ntoc: false\n\n[PAGE_REF id=crop-page]");
 put("crop-page","Crop page",cropPage);
 window.history.replaceState(null,"","/editor/book/crop-book?lang=ja");
 await mount("crop-book");scope=pageScope("crop-page");await click(button("編集",scope));
 assert.equal(button("トリミング",scope),undefined,"PAGE crop is not an intrusive WYSIWYG control");
 await click(scope.querySelector("[data-focus-page-settings]"));
 const dialog=()=>document.querySelector('[role="dialog"][aria-label="画像のトリミング"]');
 const openCrop=async(scope=document)=>{await click(button("トリミング",scope));await until(()=>dialog()?.querySelector("canvas"),"PAGE crop preview ready");};
 const saveCrop=()=>click(button("切り抜いて保存",dialog()));
 const beforeCrop=writes.length;
 await openCrop(scope);
 await click(button("キャンセル",dialog()));
 assert.equal(uploads.length,0,"cancel does not upload");
 assert.equal(writes.length,beforeCrop,"cancel does not save SSOT");
 await openCrop(scope);
 uploadFailure=true;
 await saveCrop();
 await until(()=>dialog()?.querySelector('[role="alert"]'),"upload failure reported in crop dialog");
 assert.equal(writes.length,beforeCrop,"failed upload leaves SSOT unchanged");
 await click(button("キャンセル",dialog()));
 uploadFailure=false;
 await openCrop(scope);
 await click(button("16:9",dialog()));
 await saveCrop();
 await until(()=>rows.get("crop-page").content.includes(cropped),"actual PAGE crop autosave");
 assert.equal(uploads.length,2);
 assert.match(uploads[1].path,/^test\/inline\/.*\.jpg$/);
 assert.equal(uploads[1].blob.type,"image/jpeg");
 assert.deepEqual(uploads[1].options,{contentType:"image/jpeg",upsert:false});
 assert.deepEqual(drawings.at(-1).slice(-2),[1200,675],"selected aspect is rendered into the saved JPEG");
 assert.equal(rows.get("crop-page").content,cropPage.replace(original,cropped),"only PAGE image URL changes");
 await unmount();
 await mount("crop-book");scope=pageScope("crop-page");await click(button("編集",scope));
 await click(scope.querySelector("[data-focus-page-settings]"));
 await until(()=>scope.querySelector('img[src="'+cropped+'"]'),"cropped PAGE image shown on reopen");
 const cropCompiled=compileReaderView(rows.get("crop-page").content,"crop-page");
 assert.ok(JSON.stringify(cropCompiled).includes(cropped),"reader receives cropped image");
 assert.ok(!JSON.stringify(cropCompiled).includes(original),"reader no longer uses the original image");
 await unmount();

 // Exercise legacy metadata and prevent an outstanding crop from overwriting
 // a newly selected image or another page's contents.
 const {PageInfoPanelEditor}=req("./src/components/parari/panels/pageinfo/PageInfoPanelEditor.tsx");
 for(const metadata of ["main_image: "+original,"{main_image}\n"+original]){
   let value="[PAGE] Legacy\nunknown: preserve\n"+metadata;
   const expected=value.replace(original,cropped);
   function LegacyCrop(){
     const [raw,setRaw]=React.useState(value);
     return React.createElement(PageInfoPanelEditor,{data:{raw},onChangeRaw:next=>{value=next;setRaw(next)},focusDesign:true});
   }
   rootReact=createRoot(document.querySelector("#root"));
   await act(async()=>rootReact.render(React.createElement(LegacyCrop)));
   await openCrop();await saveCrop();
   await until(()=>value===expected,"legacy image key preserved");
   await unmount();
 }
 let current="[PAGE] Concurrent\nmainImage: "+original;
 let changePageImage;
 function ConcurrentCrop(){
   const [raw,setRaw]=React.useState(current);
   changePageImage=next=>{current=next;setRaw(next)};
   return React.createElement(PageInfoPanelEditor,{data:{raw},onChangeRaw:changePageImage,focusDesign:true});
 }
 rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>rootReact.render(React.createElement(ConcurrentCrop)));
 await openCrop();pauseUpload=true;await saveCrop();
 await until(()=>releaseUpload,"crop upload pending");
 const replacement=current.replace(original,"https://images.example.test/new.jpg");
 await act(async()=>changePageImage(replacement));
 await act(async()=>releaseUpload());
 await until(()=>dialog()?.querySelector('[role="alert"]'),"stale crop reports image change");
 assert.equal(current,replacement);
 await click(button("キャンセル",dialog()));
 await unmount();
 console.log("PASS: PAGE image crop preview, cancel, upload failure, 16:9 JPEG, non-destructive save, exact SSOT URL replacement, reopening, reader, legacy metadata and concurrent image replacement.");
 // Direct crop frame: test the real shared component with scaled display
 // geometry, mouse/touch events, ratio lock and the exact original pixels saved.
 const {ImageCropDialog}=req("./src/components/parari/panels/image/ImageCropDialog.tsx");
 const geometry=req("./src/components/parari/panels/image/imageCropGeometry.ts");
 const sizes=[{width:1200,height:800},{width:450,height:1000},{width:41,height:17}];
 const sliderSize={width:1200,height:800};
 const centered=geometry.fitCrop(sliderSize,16/9);
 const zoomed=geometry.zoomCrop(sliderSize,centered,2);
 assert.equal(zoomed.sw,600);
 assert.equal(zoomed.sh,337.5);
 assert.equal(geometry.cropZoom(sliderSize,zoomed).value,2);
 assert.deepEqual(geometry.cropPosition(sliderSize,zoomed),{x:50,y:50});
 assert.deepEqual(geometry.positionCrop(sliderSize,zoomed,100,0),{...zoomed,sx:600,sy:0});
 assert.deepEqual(geometry.zoomCrop(sliderSize,zoomed,1),centered);

 for(const size of sizes)for(const ratio of ["free","original","1:1","4:3","16:9","3:4","4:5","9:16"]){
   const aspect=geometry.cropAspect(size,ratio);
   const initial=geometry.fitCrop(size,aspect??undefined);
   for(const corner of ["nw","ne","sw","se"])for(const [dx,dy] of [[10000,10000],[-10000,-10000],[100,-50],[-50,100]]){
     const frame=geometry.resizeCrop(size,initial,corner,dx,dy,aspect);
     assert.ok(frame.sw>0&&frame.sh>0,"crop cannot become empty");
     assert.ok(frame.sx>=-1e-8&&frame.sy>=-1e-8&&frame.sx+frame.sw<=size.width+1e-8&&frame.sy+frame.sh<=size.height+1e-8,"resize clamps to image");
     if(aspect!==null)assert.ok(Math.abs(frame.sw/frame.sh-aspect)<1e-8,"corner resize keeps aspect");
     const west=corner.endsWith("w"),north=corner.startsWith("n");
     assert.ok(Math.abs((west?frame.sx+frame.sw:frame.sx)-(west?initial.sx+initial.sw:initial.sx))<1e-8,"opposite x remains fixed");
     assert.ok(Math.abs((north?frame.sy+frame.sh:frame.sy)-(north?initial.sy+initial.sh:initial.sy))<1e-8,"opposite y remains fixed");
   }
 }
 let directSave=null;
 rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>rootReact.render(React.createElement(ImageCropDialog,{sourceUrl:original,onClose:()=>{},onSave:async(blob,url)=>{directSave={blob,url}}})));
 const frame=()=>dialog()?.querySelector("[data-image-crop-frame]");
 const handle=corner=>frame()?.querySelector('[data-image-crop-handle="'+corner+'"]');
 await until(frame,"shared crop frame");
 assert.equal(button("自由",dialog()).getAttribute("aria-pressed"),"true");
 assert.equal(frame().style.width,"100%");
 assert.equal(frame().style.height,"100%");
 dialog().querySelector("[data-image-crop-stage]").getBoundingClientRect=()=>({left:0,top:0,width:600,height:400,right:600,bottom:400,x:0,y:0});
 const pointer=async(el,type,x,y,pointerType="mouse")=>{
   const ev=new window.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0});
   for(const [key,value] of Object.entries({pointerId:7,isPrimary:true,pointerType}))Object.defineProperty(ev,key,{value});
   await act(async()=>el.dispatchEvent(ev));
 };
 const dragBy=async(el,dx,dy,pointerType="mouse")=>{
   await pointer(el,"pointerdown",300,200,pointerType);
   await pointer(el,"pointermove",300+dx,200+dy,pointerType);
   await pointer(el,"pointerup",300+dx,200+dy,pointerType);
 };
 await dragBy(handle("se"),-200,-100);
 assert.ok(Math.abs(parseFloat(frame().style.width)-800/12)<1e-8);
 assert.equal(frame().style.height,"75%");
 await dragBy(frame(),100,50,"touch");
 assert.ok(Math.abs(parseFloat(frame().style.left)-200/12)<1e-8);
 assert.equal(frame().style.top,"12.5%");
 await dragBy(handle("nw"),50,25,"touch");
 assert.equal(parseFloat(frame().style.left),25);
 assert.equal(parseFloat(frame().style.top),18.75);
 await pointer(frame(),"pointerdown",100,100,"touch");
 await pointer(frame(),"pointercancel",100,100,"touch");
 await pointer(frame(),"pointermove",300,300,"touch");
 assert.equal(parseFloat(frame().style.left),25,"canceled gesture does not move the crop");
 await saveCrop();
 assert.equal(directSave.url,original);
 assert.equal(directSave.blob.type,"image/jpeg");
 assert.deepEqual(drawings.at(-1).slice(1),[300,150,700,550,0,0,700,550],"JPEG pixels exactly match the visible crop after mouse and touch operations");
 await click(button("16:9",dialog()));
 await dragBy(handle("se"),-150,-84.375);
 assert.ok(Math.abs(parseFloat(frame().style.width)-75)<1e-8);
 assert.ok(Math.abs(parseFloat(frame().style.height)-506.25/8)<1e-8);
 await act(async()=>frame().dispatchEvent(new window.KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true,cancelable:true})));
 assert.equal(parseFloat(frame().style.left),1,"keyboard frame movement");
 await saveCrop();
 assert.deepEqual(drawings.at(-1).slice(1),[12,62.5,900,506.25,0,0,900,506],"locked aspect and keyboard adjustment reach the JPEG");
 await click(button("自由",dialog()));
 assert.ok(Math.abs(parseFloat(frame().style.width)-75)<1e-8,"switching to free preserves the current selection");
 await unmount();
 global.Image=class { set src(value){queueMicrotask(()=>this.onerror?.());} };
 rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>rootReact.render(React.createElement(ImageCropDialog,{sourceUrl:original,onClose:()=>{},onSave:async()=>assert.fail("unreadable source must not save")})));
 await until(()=>dialog()?.querySelector('[role="alert"]'),"unreadable image notice");
 assert.equal(button("切り抜いて保存",dialog()).disabled,true);
 assert.equal(frame(),null,"unreadable source has no interactive crop frame");
 await unmount();
 console.log("PASS: direct crop frame, free and fixed ratios, four anchored corners, bounds, mouse/touch drag, cancellation, keyboard movement, fine-tuning geometry, matching JPEG pixels and source-load failure.");

 }
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1;});
