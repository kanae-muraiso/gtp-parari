// Real BOOK edit route and shared PAGE editor; isolated Auth and DB HTTP adapter.
process.env.NODE_ENV="development";
const path=require("node:path"),fs=require("node:fs"),Module=require("node:module"),assert=require("node:assert/strict");
const root=process.cwd(),req=Module.createRequire(root+"/package.json");
const {JSDOM}=req("jsdom"),ts=req("typescript");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://editor.test/editor/book/book?lang=ja",pretendToBeVisual:true});
for(const key of ["window","document","Node","Text","HTMLElement","Element","Event","MouseEvent","KeyboardEvent","MutationObserver","NodeFilter","DOMParser","Range","InputEvent"])global[key]=dom.window[key];
global.self=window;Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});global.getComputedStyle=window.getComputedStyle;global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window);global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
global.ResizeObserver=class{observe(){}disconnect(){}};window.ResizeObserver=global.ResizeObserver;window.scrollTo=()=>{};
window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};window.HTMLDialogElement.prototype.close=function(){this.open=false;};
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});Range.prototype.getBoundingClientRect=rect;Range.prototype.getClientRects=()=>[rect()];HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:v=>v};window.Highlight=class{};
const rows=new Map(), writes=[]; let activeBook="book";
const user={id:"test",user_metadata:{}},client={auth:{getSession:async()=>({data:{session:{user,access_token:"test"}},error:null}),getUser:async()=>({data:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(table){
 const filters={}; const q={select:()=>q,eq:(k,v)=>(filters[k]=v,q),or:()=>q,order:()=>q,
 maybeSingle:async()=>({data:table==="parari_books"?rows.get(filters.id)??null:null,error:null}),
 then:(yes,no)=>Promise.resolve({data:table==="parari_books"?[...rows.values()].filter(r=>!filters.owner||r.owner===filters.owner):[],error:null}).then(yes,no)};
 return q;}};
const resolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const load=Module._load;Module._load=function(name,...args){if(name==="@/lib/supabaseClient")return{supabase:client};if(name==="server-only")return {};
 if(name==="next/navigation")return {useParams:()=>({id:activeBook}),useRouter:()=>({push(){},replace(){},prefetch(){}}),usePathname:()=>"/editor/book/"+activeBook,useSearchParams:()=>new URLSearchParams()};
 if(name==="next/dynamic")return {__esModule:true,default:()=>function DynamicDesk(props){return req("react").createElement(req("./src/components/parari/book/BookPaperDesk.tsx").BookPaperDesk,props)}};
 if(name.endsWith("navigation/ParticipationProvider")||name==="./ParticipationProvider")return {useParticipations:()=>({origin:null})};
 if(name==="@/components/parari/notifications/NotificationBell")return {__esModule:true,default:()=>null};
 if(name==="@/components/parari/newsletter/NewsletterAnalytics")return {NewsletterAnalytics:()=>null};
 if(name==="@/components/parari/newsletter/NewsletterIssueOperations")return {NewsletterIssueOperations:()=>null};
 return load.call(this,name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=req("react"),{createRoot}=req("react-dom/client"),{act}=React;
const BookEditor=req("./src/app/editor/book/[id]/page.tsx").default;
const {parseBlocks}=req("./src/lib/parari/ssot-v2/parseBlocks.ts");
const {parseArticlePanel}=req("./src/components/parari/panels/article/articleSsot.ts");
const {makeNewsletterBookTemplate}=req("./src/lib/parari/templates/newsletterTemplate.ts");
const {replaceBookOutline}=req("./src/lib/parari/book/pageRefs.ts");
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
 if(url==="/api/works/update"){
  const data=JSON.parse(init.body),row=rows.get(data.workId);
  assert.ok(row);assert.equal(data.expectedRevision,row.revision);
  assert.equal(init.headers.Authorization,"Bearer test");
  writes.push(data);
  rows.set(row.id,{...row,content:data.content,title:data.title,revision:row.revision+1});
  return Response.json({ok:true,revision:row.revision+1});
 }
 if(url==="/api/works/limits")return Response.json({ok:true,limits:getPlanEntitlements("free")});
 return Response.json({ok:false},{status:404});
};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label){for(let i=0;i<80;i++){if(predicate())return;await act(async()=>await wait(25));}assert.ok(predicate(),label);}
async function click(el){assert.ok(el,"click target missing");await act(async()=>{el.click();await wait(40);});}
const button=(label,scope=document)=>[...scope.querySelectorAll("button")].find(b=>b.textContent.trim()===label);
const pageScope=id=>document.getElementById("calendar-page-"+id);
const mode=(scope,v)=>scope.querySelector(`[data-focus-panel-mode="${v}"]`);
async function insert(scope,tag){
 await click([...scope.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 const menu=()=>document.getElementById("quiet-insert-menu-active");
 await until(menu,"insert menu");
 await click([...menu().querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("パネル")));
 await click(button(tag,menu()));
}
async function changeText(scope,value){const editor=scope.querySelector("[contenteditable=true]").__lexicalEditor;assert.ok(editor);await act(async()=>{editor.update(()=>{$getRoot().clear().append($createParagraphNode().append($createTextNode(value)));},{discrete:true});await wait(70);});}
(async()=>{
 let rootReact;
 async function mount(id){activeBook=id;rootReact=createRoot(document.querySelector("#root"));await act(async()=>{rootReact.render(React.createElement(BookEditor));await wait(100);});}
 async function unmount(){await act(async()=>rootReact.unmount());}
 await mount("book");
 let scope=pageScope("page1");
 assert.ok(scope);await click(button("編集",scope));
 assert.ok(scope.querySelector("[data-focus-panel-controls]"),"BOOK inline PAGE uses real shared controls");
 assert.match(scope.textContent,/Original text/);
 assert.equal(scope.querySelectorAll("[data-focus-panel-name]").length,0);
 await changeText(scope,"Edited from BOOK");
 await until(()=>rows.get("page1").content.includes("Edited from BOOK"),"actual BOOK page autosave request");
 for(const tag of ["ARTICLE","TOC","COVER","SUBSCRIBE"]){
  await insert(scope,tag);
  await until(()=>parseBlocks(rows.get("page1").content).some(b=>b.tag===tag),tag+" autosave");
 }
 assert.ok(scope.querySelector("article [contenteditable=true]"),"ARTICLE body is directly editable in WYSIWYG");
 await changeText(scope.querySelector("article"),"Inside article");
 await until(()=>rows.get("page1").content.includes("Inside article"),"nested text autosave");
 const before=rows.get("page1").content, count=writes.length;
 await click(mode(scope,"view"));assert.ok(scope.querySelector("[data-focus-panel-boundary]"));
 await click(mode(scope,"edit"));assert.ok([...scope.querySelectorAll("[data-focus-panel-name]")].some(e=>e.textContent==="ARTICLE"));
 assert.ok(scope.querySelector("[data-panel-audience]"));
 await click(mode(scope,"view"));assert.equal(scope.querySelectorAll("[data-focus-panel-name]").length,0);
 await act(async()=>await wait(800));assert.equal(rows.get("page1").content,before);assert.equal(writes.length,count,"modes are not persisted");
 assert.equal(rows.get("book").content,bookSource);
 assert.match(rows.get("page2").content,/Second text/);
 assert.deepEqual(parseBlocks(before).filter(b=>b.kind!=="text"||b.raw.replace(/[\s\u200B\uFEFF]/g,"").length).map(b=>b.kind==="text"?"T":b.tag),["PAGE","T","ARTICLE","TOC","COVER","SUBSCRIBE"]);
 assert.ok(writes.every(w=>w.workId==="page1"));
 await unmount();
 await mount("book");scope=pageScope("page1");await click(button("編集",scope));
 assert.match(scope.textContent,/Edited from BOOK/);assert.match(scope.querySelector("article").textContent,/Inside article/);
 assert.equal(scope.querySelectorAll("[data-focus-panel-controls]").length,1);
 await click(button("全PAGEを展開"));
 let second=pageScope("page2");await until(()=>second.querySelector("[data-focus-panel-controls]"),"expanded second page");
 assert.ok(pageScope("page1").querySelector("[data-focus-panel-controls]"));
 await click(mode(second,"edit"));assert.equal(pageScope("page1").querySelectorAll("[data-focus-panel-name]").length,0,"PAGE modes independent");
 assert.ok(second.querySelector("[data-focus-panel-name]"));
 await click(button("原稿の机"));
 let desk=document.querySelector('dialog[aria-label="原稿の机"]');
 assert.ok(desk?.open);
 await click([...desk.querySelectorAll("button")].find(b=>b.textContent.includes("Second page")));
 await until(()=>desk.querySelector("[data-focus-panel-controls]"),"Paper Desk shared editor");
 await click([...desk.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 await until(()=>desk.querySelector("#quiet-insert-menu-active"),"quiet insert menu stays inside the modal dialog");
 assert.equal(document.getElementById("quiet-insert-menu-active").closest("dialog"),desk);
 await click([...desk.querySelectorAll("#quiet-insert-menu-active button")].find(b=>b.textContent.includes("閉じる")));
 await changeText(desk,"Edited at Paper Desk");
 await until(()=>rows.get("page2").content.includes("Edited at Paper Desk"),"Paper Desk PAGE autosave");
 assert.equal(rows.get("book").content,bookSource);
 await unmount();
 console.log("PASS: actual reference BOOK list/expanded editors and Paper Desk, four panel additions, nested WYSIWYG, shared guide/design, autosave/reopen, isolated PAGE changes and no BOOK SSOT changes.");
 window.localStorage.removeItem("parari:book-page-display-mode");
 await mount("newsletter");scope=pageScope("issue1");await click(button("編集",scope));
 assert.ok(scope.querySelector("[data-focus-panel-controls]"));
 await insert(scope,"ARTICLE");
 await until(()=>rows.get("issue1").content.includes("[/ARTICLE]"),"newsletter issue autosave");
 assert.equal(rows.get("newsletter").content,newsletterSource);
 assert.equal(parseBlocks(rows.get("issue1").content).filter(b=>b.tag==="PAGE").length,1);
 assert.equal(parseBlocks(rows.get("issue1").content).some(b=>b.tag==="CHAPTER"||b.tag==="BOOK"),false);
 await unmount();
 console.log("PASS: existing NEWSLETTER BOOK route uses the same shared PAGE composer without modifying issue order or publishing.");
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1;});
