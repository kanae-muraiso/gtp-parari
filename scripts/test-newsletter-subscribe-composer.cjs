// Standard PAGE SUBSCRIBE insertion, editing and reopening in a DOM.
// Vercel sets NODE_ENV=production; React act is intentionally a test-only API.
process.env.NODE_ENV="test";
const path=require("node:path"),fs=require("node:fs"),Module=require("node:module"),assert=require("node:assert/strict");
const root=process.cwd(),req=Module.createRequire(root+"/package.json");
const {JSDOM}=req("jsdom"),ts=req("typescript");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://editor.test/writing/test?lang=ja",pretendToBeVisual:true});
for(const key of ["window","document","Node","Text","HTMLElement","Element","Event","MouseEvent","KeyboardEvent","MutationObserver","NodeFilter","DOMParser","Range","InputEvent"])global[key]=dom.window[key];
global.self=window;Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});global.getComputedStyle=window.getComputedStyle;global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window);global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
global.ResizeObserver=class{observe(){}disconnect(){}};window.ResizeObserver=global.ResizeObserver;window.scrollTo=()=>{};
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});Range.prototype.getBoundingClientRect=rect;Range.prototype.getClientRects=()=>[rect()];HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:v=>v};window.Highlight=class{};
const user={id:"test",user_metadata:{}},client={auth:{getSession:async()=>({data:{session:{user,access_token:"test"}},error:null}),getUser:async()=>({data:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null})};return q;}};
const resolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const load=Module._load;Module._load=function(name,...args){if(name==="@/lib/supabaseClient")return{supabase:client};if(name==="server-only")return {};return load.call(this,name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=req("react"),{createRoot}=req("react-dom/client"),{act}=React;
const {PagePanelComposer}=req("./src/components/parari/mvp/PagePanelComposer.tsx");
const {parseBlocks}=req("./src/lib/parari/ssot-v2/parseBlocks.ts");
const {parseSubscribePanel}=req("./src/lib/parari/newsletter/subscribeSsot.ts");
const {compileReaderView}=req("./src/lib/parari/reader/compileReaderView.ts");
const bookId="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
global.fetch=async url=>new Response(JSON.stringify({books:[{id:bookId,title:"Newsletter test",owner:"test"}]}),{headers:{"Content-Type":"application/json"}});
let persisted="[PAGE] Test\ntitle: Test\n\n[T]\nOutside text";
function Page(){const [source,setSource]=React.useState(persisted);return React.createElement(PagePanelComposer,{value:source,focusWriting:true,onChange:raw=>{persisted=raw;setSource(raw);}})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function click(e){assert.ok(e,"missing button");await act(async()=>{e.dispatchEvent(new MouseEvent("click",{bubbles:true}));await wait(50);});}
function button(text,scope=document){return [...scope.querySelectorAll("button")].find(x=>x.textContent.trim()===text)}
(async()=>{
 let reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
 await click([...document.querySelectorAll("[data-focus-insert-boundary] button")].at(-1));
 const menu=document.querySelector("#quiet-insert-menu-active");
 assert.ok(menu);
 await click([...menu.querySelectorAll("button")].find(b=>b.textContent.trim().startsWith("パネル")));
 await click(button("SUBSCRIBE",document.querySelector("#quiet-insert-menu-active")));
 await act(async()=>await wait(200));
 assert.match(persisted,/\[SUBSCRIBE\]/);
 await click(document.querySelector('[data-focus-panel-mode="edit"]'));
 await act(async()=>await wait(200));
 const select=document.querySelector('select[aria-label="購読対象のBOOK"]')??document.querySelector('select:has(option[value="'+bookId+'"])');
 assert.ok(select,"BOOK select");
 await act(async()=>{select.value=bookId;select.dispatchEvent(new Event("change",{bubbles:true}));await wait(200)});
 assert.equal(parseSubscribePanel(parseBlocks(persisted).find(b=>b.tag==="SUBSCRIBE").raw).bookId,bookId);
 assert.match(persisted,/Outside text/);
 await act(async()=>reactRoot.unmount());
 reactRoot=createRoot(document.querySelector("#root"));
 await act(async()=>{reactRoot.render(React.createElement(Page));await wait(100)});
 assert.ok(document.querySelector("[data-subscribe-panel]"));
 assert.equal(document.querySelector('select:has(option[value="'+bookId+'"])'),null);
 const projection=compileReaderView(persisted,"test").blocksBySheetId["reader-page-1"];
 assert.equal(projection.find(b=>b.tag==="SUBSCRIBE").data.bookId,bookId);
 await act(async()=>reactRoot.unmount());dom.window.close();
 console.log("PASS: standard PAGE insert menu, design BOOK selection, saved SSOT with TEXT, reopen WYSIWYG, reader projection (mock auth and DOM).");
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close()});
