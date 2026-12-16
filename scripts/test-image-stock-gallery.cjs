// Shared standard PAGE image and COVER gallery regression in a DOM.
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
const {parseImagePanel}=req("./src/components/parari/panels/image/parseImagePanel.ts");
const {parseCoverPanel,createCoverPanel}=req("./src/components/parari/panels/cover/coverSsot.ts");
const {PARARI_STOCK_GALLERY}=req("./src/components/parari/panels/image/stockImageGallery.ts");
const {compileReaderView}=req("./src/lib/parari/reader/compileReaderView.ts");
const start="[PAGE] Gallery test\ntitle: Gallery test\n\n[T]\nOriginal body\n\n[IMAGE]\nurl: \ncaption: Original caption\n\n"+createCoverPanel();
let persisted=start;
function Page(){const [source,setSource]=React.useState(persisted);return React.createElement(PagePanelComposer,{value:source,focusWriting:true,onChange:raw=>{persisted=raw;setSource(raw);}})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function click(e){assert.ok(e,"missing button");await act(async()=>{e.dispatchEvent(new MouseEvent("click",{bubbles:true}));await wait(30);});}
function button(text,scope=document){return [...scope.querySelectorAll("button")].find(x=>x.textContent.trim()===text)}
function card(name){const label=[...document.querySelectorAll("[data-focus-panel-name]")].find(e=>e.textContent===name);assert.ok(label,name);return label.closest("[data-design-panel-boundary]")}
async function chooseImage(scope,category,index){
 const open=[...scope.querySelectorAll("button")].find(b=>["＋ 画像を選ぶ","画像を変更"].includes(b.textContent.trim()));
 await click(open);
 const dialog=document.querySelector('[role="dialog"]');
 assert.ok(dialog);
 assert.match(dialog.textContent,/新しくアップロード/);
 assert.match(dialog.textContent,/マイ画像から選ぶ/);
 await click([...dialog.querySelectorAll("button")].find(b=>b.textContent.includes("ギャラリーから選ぶ")));
 const group=dialog.querySelector('[aria-label="ギャラリーの分類"]');
 assert.equal(group.querySelectorAll("button").length,5);
 await click(button(category.name,group));
 const grid=dialog.querySelector("[data-stock-gallery-grid]");
 assert.equal(grid.querySelectorAll("button").length,category.images.length);
 await click(grid.querySelectorAll("button")[index]);
 await act(async()=>await wait(150));
 assert.equal(document.querySelector('[role="dialog"]'),null);
 return category.images[index].src;
}
(async()=>{
 let rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>{rootReact.render(React.createElement(Page));await wait(50)});
 await click(document.querySelector('[data-focus-panel-mode="edit"]'));
 const image=await chooseImage(card("IMAGE"),PARARI_STOCK_GALLERY[4],2);
 let blocks=parseBlocks(persisted),imageBlock=blocks.find(b=>b.tag==="IMAGE");
 assert.equal(parseImagePanel(imageBlock.raw,imageBlock).url,image);
 assert.equal(parseImagePanel(imageBlock.raw,imageBlock).caption,"Original caption");
 const coverCard=card("COVER");
 const details=[...coverCard.querySelectorAll("details")].find(d=>d.querySelector("summary")?.textContent==="表紙画像");
 assert.ok(details);
 details.open=true;
 const cover=await chooseImage(details,PARARI_STOCK_GALLERY[1],1);
 blocks=parseBlocks(persisted);
 assert.equal(parseCoverPanel(blocks.find(b=>b.tag==="COVER").raw).coverImage,cover);
 assert.match(persisted,/Original body/);
 assert.equal(parseImagePanel(blocks.find(b=>b.tag==="IMAGE").raw,blocks.find(b=>b.tag==="IMAGE")).url,image);
 await act(async()=>rootReact.unmount());
 rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>{rootReact.render(React.createElement(Page));await wait(50)});
 assert.ok(document.querySelector('img[src="'+image+'"]'),"IMAGE after reopening");
 assert.ok(document.querySelector('img[src="'+cover+'"]'),"COVER after reopening");
 const reader=compileReaderView(persisted,"test");
 assert.ok(reader);
 const projection=reader.blocksBySheetId["reader-page-1"];
 assert.equal(projection.find(b=>b.kind==="image").src,image);
 assert.equal(projection.find(b=>b.tag==="COVER").data.coverImage,cover);
 await act(async()=>rootReact.unmount());dom.window.close();
 console.log("PASS: ordinary PAGE IMAGE and COVER picker, all categories, saved SSOT, caption, reopen and reader projection (mock auth, DOM).");
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close()});
