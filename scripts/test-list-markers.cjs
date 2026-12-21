// 2026-12-22 JST — LIST marker SSOT, real editor/reader and generated EPUB3 archive.
process.env.NODE_ENV="development";
process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY="test-only";
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), Module=require("node:module"), ts=require("typescript");
const {JSDOM}=require("jsdom"), JSZip=require("jszip");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://list.test/?lang=ja",pretendToBeVisual:true});
for(const key of ["window","document","Node","Text","HTMLElement","HTMLInputElement","HTMLSelectElement","Element","Event","MouseEvent","KeyboardEvent","MutationObserver","NodeFilter","DOMParser","Range"])global[key]=dom.window[key];
global.self=window;global.getComputedStyle=window.getComputedStyle;global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window); global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});
Range.prototype.getBoundingClientRect=rect;Range.prototype.getClientRects=()=>[rect()];HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:v=>v};window.Highlight=class{constructor(...ranges){this.ranges=ranges;}};
const root=path.resolve(__dirname,".."),resolve=Module._resolveFilename,load=Module._load;
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args);};
Module._load=function(name,...args){if(name==="server-only")return {};return load.call(this,name,...args);};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const React=require("react"),{createRoot}=require("react-dom/client"),{renderToStaticMarkup}=require("react-dom/server");
const {parseListPanel}=require("../src/components/parari/panels/list/parseListPanel.ts");
const {serializeListPanel}=require("../src/components/parari/panels/list/serializeListPanel.ts");
const {LIST_MARKERS,readListMarker,listMarkerText}=require("../src/components/parari/panels/list/listMarker.ts");
const {listMarkerCopy}=require("../src/components/parari/panels/list/listMarkerCopy.ts");
const {ListPanelEditor}=require("../src/components/parari/panels/list/ListPanelEditor.tsx");
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {parseSsotBlocks}=require("../src/lib/parari/parseSsotBlocks.ts");
const {SsotBlockRenderer}=require("../src/components/parari/reader/SsotBlockRenderer.tsx");
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {SafeReaderBody}=require("../src/components/parari/viewer-v2/SafeReaderBody.tsx");
const {buildEpubModel}=require("../src/lib/parari/epub/buildEpubModel.ts");
const {buildEpub}=require("../src/lib/parari/epub/buildEpub.ts");
const normal="[LIST:primary] Travel\n[ITEM]\n**Passport**\n[ITEM]\n*Ticket*\n[ITEM]\n1. User number";
const legacy="[LIST:warning] Legacy\n- one\n* two\n・three";
assert.equal(serializeListPanel(parseListPanel(normal)),normal);
assert.deepEqual(parseListPanel(legacy),{variant:"warning",title:"Legacy",items:["one","two","three"]});
assert.equal(parseListPanel(normal).marker,undefined);
assert.equal(listMarkerText(undefined,8),"•");assert.equal(listMarkerText("number",8),"9.");
assert.equal(readListMarker("listmarker=check pstyle.width=50"),"check");
assert.equal(readListMarker("listmarker=number listmarker=check"),undefined);
assert.equal(readListMarker("listmarker=<script>"),undefined);
assert.equal(serializeListPanel({...parseListPanel(normal),marker:"bad"}),normal);
assert.equal(serializeListPanel(parseListPanel(normal.replace("primary]","primary listmarker=bad]"))),normal);
assert.equal(parseSsotBlocks("[NOTICE listmarker=number] Note\nBody")[0].marker,undefined);
const ssot=marker=>serializeListPanel({...parseListPanel(normal),marker});
const doc=html=>new JSDOM(html).window.document;
const legacyDoc=raw=>doc(renderToStaticMarkup(React.createElement(SsotBlockRenderer,{text:raw})));
const page=raw=>"[PAGE] Fixture\n\n[T]\nBefore\n\n"+raw+"\n\n[T]\nAfter";
const book=raw=>"[BOOK]\ntitle: Test\ncover: false\ntitlePage: false\ntoc: false\n\n"+page(raw);
const readerDoc=blocks=>doc(renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks})));
const getListBlocks=source=>Object.values(compileReaderView(source,"list-fixture").blocksBySheetId).find(b=>b.some(x=>x.kind==="legacyUi"&&x.tag==="LIST"));
function assertList(d,marker){
 const list=d.querySelector(marker==="number"?"ol":"ul");assert.ok(list);
 assert.equal(list.querySelectorAll("li").length,3);
 assert.equal(list.querySelector("strong").textContent,"Passport");
 assert.equal(list.querySelector("em").textContent,"Ticket");
 assert.ok(list.textContent.includes("1. User number"));
 if(marker==="number")assert.ok(list.classList.contains("list-decimal"));
 else if(marker==="check")assert.equal((list.textContent.match(/✓/g)||[]).length,3);
 else if(marker==="none")assert.equal(list.textContent.includes("•"),false);
 else assert.equal((list.textContent.match(/•/g)||[]).length,3);
}
for(const marker of [undefined,...LIST_MARKERS]){
 const raw=ssot(marker);
 assert.deepEqual(parseListPanel(raw),{...parseListPanel(normal),...(marker?{marker}:{})});
 assert.equal(serializeListPanel(parseListPanel(raw)),raw);
 const parsed=parseSsotBlocks(raw)[0];assert.equal(parsed.marker,marker);assert.equal(parsed.variant,"primary");
 assertList(legacyDoc(raw),marker);
 for(const src of [page(raw),book(raw)]){
  const blocks=getListBlocks(src);assert.ok(blocks);
  const projected=blocks.find(b=>b.kind==="legacyUi"&&b.tag==="LIST").blocks[0];
  assert.equal(projected.marker,marker);
  assert.doesNotMatch(JSON.stringify(projected),/\[LIST|listmarker=|\[ITEM\]/);
  assertList(readerDoc(blocks),marker);
  const block=parseBlocks(src).find(b=>b.tag==="LIST");
  assert.equal(parseListPanel(block.raw).marker,marker);
  assert.equal(parseListPanel(parseBlocks(serializeBlocks(parseBlocks(src))).find(b=>b.tag==="LIST").raw).marker,marker);
 }
}
assert.equal(Object.keys(listMarkerCopy).length,10);
async function main(){
 const r=createRoot(document.getElementById("root"));let saved=normal;
 function Harness(){const [value,setValue]=React.useState(saved);return React.createElement(ListPanelEditor,{data:parseListPanel(value),block:parseBlocks(value)[0],onChangeRaw:raw=>{saved=raw;setValue(raw);}});}
 await React.act(async()=>r.render(React.createElement(Harness)));
 const change=async(label,value)=>{const el=[...document.querySelectorAll("select")].find(s=>s.getAttribute("aria-label")===label);assert.ok(el,label);await React.act(async()=>{el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}));});};
 const markers=()=>[...document.querySelectorAll("[data-list-editor-marker]")].map(e=>e.textContent);
 assert.deepEqual(markers(),["•","•","•"]);
 await change("リスト形式","number");assert.equal(parseListPanel(saved).marker,"number");assert.deepEqual(markers(),["1.","2.","3."]);
 const click=async(label,index=0)=>{const el=[...document.querySelectorAll("button")].filter(b=>b.textContent.trim()===label)[index];assert.ok(el,label);await React.act(async()=>el.click());};
 await click("↓");assert.deepEqual(parseListPanel(saved).items,["*Ticket*","**Passport**","1. User number"]);assert.deepEqual(markers(),["1.","2.","3."]);
 await click("×",1);assert.deepEqual(markers(),["1.","2."]);assert.equal(parseListPanel(saved).items.length,2);
 await click("＋ 項目");assert.deepEqual(markers(),["1.","2.","3."]);
 await change("リスト形式","check");assert.equal(parseListPanel(saved).marker,"check");assert.ok(markers().every(m=>m==="✓"));
 await change("背景色","success");assert.equal(parseListPanel(saved).variant,"success");assert.equal(parseListPanel(saved).marker,"check");
 await change("リスト形式","none");assert.equal(markers().length,0);assert.equal(parseListPanel(saved).marker,"none");
 await change("リスト形式","");assert.equal(parseListPanel(saved).marker,undefined);assert.doesNotMatch(saved,/listmarker=/);assert.equal(parseListPanel(saved).variant,"success");
 await React.act(async()=>r.unmount());
 for(const [locale,copy] of Object.entries(listMarkerCopy)){
  dom.reconfigure({url:"https://list.test/?lang="+locale});
  const v=createRoot(document.getElementById("root"));await React.act(async()=>v.render(React.createElement(Harness)));
  const select=document.querySelector('select[aria-label="'+copy[1]+'"]');assert.ok(select,locale);
  assert.deepEqual([...select.options].map(o=>o.textContent),copy.slice(2,6));
  await React.act(async()=>v.unmount());
 }
 dom.reconfigure({url:"https://list.test/?lang=ja"});
 const {PagePanelComposer}=require("../src/components/parari/mvp/PagePanelComposer.tsx");
 const composer=createRoot(document.getElementById("root"));saved=page(normal.replace("primary]","primary pstyle.width=75 pstyle.radius=m]"));
 function Composer(){const [value,setValue]=React.useState(saved);return React.createElement(PagePanelComposer,{value,onChange:raw=>{saved=raw;setValue(raw);}});}
 await React.act(async()=>composer.render(React.createElement(Composer)));
 if(!document.querySelector('select[aria-label="リスト形式"]')){
  const title=[...document.querySelectorAll("div")].find(e=>e.textContent==="Travel"&&e.closest('[role="button"]'));
  assert.ok(title);await React.act(async()=>title.closest('[role="button"]').click());
 }
 await change("リスト形式","number");await React.act(async()=>{await new Promise(resolve=>setTimeout(resolve,80));});assert.match(saved,/listmarker=number/);assert.match(saved,/pstyle.width=75/);assert.match(saved,/pstyle.radius=m/);assert.match(saved,/Before/);assert.match(saved,/After/);
 assert.deepEqual(parseListPanel(parseBlocks(saved).find(b=>b.tag==="LIST").raw).items,parseListPanel(normal).items);
 await React.act(async()=>composer.unmount());
 for(const marker of [undefined,...LIST_MARKERS]){
  const model=buildEpubModel(book(ssot(marker)));
  const block=model.items.flatMap(x=>x.blocks).find(b=>b.type==="list");assert.ok(block);assert.equal(block.marker,marker);
  const result=await buildEpub(model),zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
  const name=Object.keys(zip.files).find(n=>/^EPUB\/text\/\d+\.xhtml$/.test(n));assert.ok(name);
  const html=await zip.file(name).async("string");
  const epub=new JSDOM(html,{contentType:"application/xhtml+xml"}).window.document;
  const section=[...epub.querySelectorAll("section")].find(s=>s.querySelector(":scope > h3")?.textContent==="Travel");assert.ok(section);
  const list=section.querySelector(marker==="number"?"ol":"ul");assert.ok(list);assert.equal(list.querySelectorAll("li").length,3);
  assert.equal(list.querySelector("strong").textContent,"Passport");assert.equal(list.querySelector("em").textContent,"Ticket");
  assert.ok(list.textContent.includes("1. User number"));
  if(marker==="check"||marker==="none")assert.match(list.getAttribute("style"),/list-style-type:none/);
  assert.equal((list.textContent.match(/✓/g)||[]).length,marker==="check"?3:0);
  assert.doesNotMatch(html,/listmarker=|\[ITEM\]/);
 }
 console.log("LIST: four markers, legacy SSOT, PAGE/BOOK web projection, actual controls/reorder/delete/add, panel style and rich text preservation, ten locales and EPUB archive passed.");
}
main().then(()=>{dom.window.close();process.exit(0);}).catch(e=>{console.error(e);process.exit(1);});
