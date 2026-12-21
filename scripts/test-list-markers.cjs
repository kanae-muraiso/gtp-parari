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
const {listDesignCopy}=require("../src/components/parari/panels/list/listDesignCopy.ts");
const {LIST_SIZES,LIST_SPACINGS,readListDesign,normalizeListDesign,serializeListDesign,listFontSize}=require("../src/components/parari/panels/list/listDesign.ts");
const {listEditingCopy}=require("../src/components/parari/panels/list/listEditingCopy.ts");
const {normalizeListLevels,buildListTree,moveListSubtree,indentListSubtree,deleteListRow,parseBulkListLines,listSiblingNumbers}=require("../src/components/parari/panels/list/listHierarchy.ts");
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
const nested="[LIST:primary listmarker=number] Travel\n[ITEM]\n**Passport**\n[ITEM level=1]\n*Ticket*\n[ITEM level=2]\n1. User number\n[ITEM level=1]\nHotel\n[ITEM]\nAirport";
const nestedData=parseListPanel(nested);
assert.deepEqual(nestedData.levels,[0,1,2,1,0]);
assert.equal(serializeListPanel(nestedData),nested);
assert.deepEqual(normalizeListLevels([2,2,2,0,2,99],6),[0,1,2,0,1,0]);
assert.equal(parseListPanel("[LIST]\n[ITEM level=bad] First\n{ITEM} Second").levels,undefined);
const tree=buildListTree(nestedData.items,nestedData.levels);
assert.deepEqual(tree.map(n=>n.text),["**Passport**","Airport"]);
assert.equal(tree[0].children[0].children[0].text,"1. User number");
const rows=nestedData.items.map((text,i)=>({text,level:nestedData.levels[i]}));
assert.deepEqual(listSiblingNumbers(rows),[1,1,1,2,2]);
assert.equal(moveListSubtree(rows,0,1,true),rows);
assert.deepEqual(moveListSubtree(rows,0,4,true).map(r=>r.text),["Airport","**Passport**","*Ticket*","1. User number","Hotel"]);
assert.deepEqual(moveListSubtree(rows,0,4,true).map(r=>r.level),[0,0,1,2,1]);
assert.equal(indentListSubtree(rows,0,1),rows);
assert.equal(indentListSubtree(rows,3,1)[3].level,2);
assert.deepEqual(indentListSubtree(rows,1,-1).map(r=>r.level),[0,1,0,1,0]);
assert.deepEqual(deleteListRow(rows,0).map(r=>r.level),[0,1,0,0]);
assert.deepEqual(parseBulkListLines("  Alpha\r\n\r\n- Beta\n• Gamma\n1. Manual"),["Alpha","Beta","Gamma","1. Manual"]);
assert.equal(parseBulkListLines("[ITEM level=1] Bad"),null);
assert.equal(parseBulkListLines("- [ITEM level=1] Bad"),null);
assert.equal(parseBulkListLines("x\n".repeat(501)),null);
assert.equal(parseBulkListLines("a".repeat(50001)),null);
for(const marker of [undefined,...LIST_MARKERS]){
 const raw=serializeListPanel({...nestedData,marker});
 const listTag=marker==="number"?"ol":"ul";
 for(const d of [legacyDoc(raw),readerDoc(getListBlocks(page(raw))),readerDoc(getListBlocks(book(raw)))]){
  assert.ok(d.querySelector(listTag+" > li > "+listTag+" > li > "+listTag),marker);
  assert.equal(d.querySelectorAll("li").length,5);
  assert.equal(d.querySelector("strong").textContent,"Passport");
  assert.doesNotMatch(d.body.textContent,/\[ITEM|listmarker=/);
 }
 const parsed=parseBlocks(page(raw)).filter(b=>b.tag==="LIST");
 assert.equal(parsed.length,1);assert.deepEqual(parseListPanel(parsed[0].raw).levels,nestedData.levels);
 assert.deepEqual(parseListPanel(parseBlocks(serializeBlocks(parseBlocks(page(raw)))).find(b=>b.tag==="LIST").raw).levels,nestedData.levels);
}
// STEP 3: explicit defaults omit metadata; all unsafe/duplicate values fail closed.
assert.equal(readListDesign("listgap=standard listtext=100 listtitle=100"),undefined);
assert.equal(readListDesign("listgap=bad listtext=1000 listtitle=80;color:red"),undefined);
assert.deepEqual(readListDesign("listgap=wide listtext=120 listtext=80 listtitle=150"),{spacing:"wide",titleSize:"150"});
assert.equal(normalizeListDesign({spacing:"bad",textSize:"100",titleSize:"250"}),undefined);
assert.equal(serializeListDesign({spacing:"bad",textSize:"120; color:red"}),"");
assert.equal(listFontSize("150",16),"24px");
assert.equal(listFontSize("200",16),undefined);
assert.equal(parseListPanel(normal).design,undefined);
assert.equal(serializeListPanel(parseListPanel(normal.replace("primary]","primary listgap=standard listtext=100 listtitle=100]"))),normal);
assert.equal(parseSsotBlocks("[NOTICE listgap=wide listtext=150] Note\nBody")[0].design,undefined);
const design={spacing:"wide",textSize:"120",titleSize:"150"};
const designed=serializeListPanel({...nestedData,design});
assert.match(designed,/listgap=wide listtext=120 listtitle=150/);
assert.deepEqual(parseListPanel(designed),{...nestedData,design});
assert.equal(serializeListPanel(parseListPanel(designed)),designed);
const styledRoot=getListBlocks(page(designed)).find(b=>b.kind==="legacyUi"&&b.tag==="LIST").blocks[0];
assert.deepEqual(styledRoot.design,design);
assert.doesNotMatch(JSON.stringify(styledRoot),/listgap=|listtext=|listtitle=|\[ITEM/);
for(const marker of [undefined,...LIST_MARKERS]){
 for(const spacing of ["compact","wide"]){
  const expected={...design,spacing};
  const tag=marker==="number"?"ol":"ul";
  for(const data of [nestedData,parseListPanel(normal)]){
   const raw=serializeListPanel({...data,marker,design:expected});
   assert.deepEqual(parseListPanel(raw).design,expected);
   for(const d of [legacyDoc(raw),readerDoc(getListBlocks(page(raw))),readerDoc(getListBlocks(book(raw)))]){
    const root=d.querySelector(tag);
    assert.equal(root.style.fontSize,"19.8px");
    assert.ok(root.classList.contains(spacing==="wide"?"space-y-4":"space-y-0.5"));
    const title=[...d.querySelectorAll("div")].find(e=>e.textContent==="Travel"&&e.style.fontSize);
    assert.equal(title?.style.fontSize,"24px");
    assert.ok([...root.querySelectorAll("p")].every(p=>!p.classList.contains("text-[16.5px]")));
    assert.equal(root.querySelector("strong").textContent,"Passport");
    assert.equal(root.querySelector("em").textContent,"Ticket");
    assert.doesNotMatch(d.body.textContent,/listgap=|listtext=|listtitle=|\[ITEM/);
    if(data.levels){
     assert.ok(d.querySelector(tag+" > li > "+tag+" > li > "+tag));
     assert.ok([...root.querySelectorAll(tag)].every(node=>!node.style.fontSize)); // do not compound size at nested levels
    }
   }
  }
 }
}
assert.equal(Object.keys(listDesignCopy).length,10);
assert.equal(Object.keys(listMarkerCopy).length,10);
assert.equal(Object.keys(listEditingCopy).length,10);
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
 // Actual keyboard and bulk-entry controls, and a real in-editor drag.
 const rowElements=()=>[...document.querySelectorAll("[data-list-row]")];
 const levelValues=()=>rowElements().map(e=>Number(e.dataset.listLevel));
 const editable=i=>rowElements()[i].querySelector('[contenteditable="true"]');
 await change("リスト形式","number");
 await React.act(async()=>editable(1).dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",bubbles:true,cancelable:true})));
 assert.deepEqual(levelValues(),[0,1,0]);
 assert.deepEqual(parseListPanel(saved).levels,[0,1]);
 assert.deepEqual(markers(),["1.","1.","2."]);
 await React.act(async()=>editable(1).dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",shiftKey:true,bubbles:true,cancelable:true})));
 assert.deepEqual(levelValues(),[0,0,0]);assert.equal(parseListPanel(saved).levels,undefined);
 await click("一括入力");
 const textarea=document.querySelector("textarea");
 const setTextarea=async value=>React.act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,"value").set.call(textarea,value);textarea.dispatchEvent(new Event("input",{bubbles:true}));});
 await setTextarea("[ITEM level=1] invalid");await click("追加");assert.ok(document.querySelector('[role="alert"]'));
 await setTextarea("Hotel\n\n- Airport\n1. Manual");await click("追加");
 assert.deepEqual(parseListPanel(saved).items,["*Ticket*","1. User number","Hotel","Airport","1. Manual"]);
 assert.deepEqual(levelValues(),[0,0,0,0,0,0]);
 assert.equal(document.activeElement,editable(3));
 const {getNearestEditorFromDOMNode,KEY_ENTER_COMMAND,$getRoot,$createTextNode}=require("lexical");
 const editor=getNearestEditorFromDOMNode(editable(3));assert.ok(editor);
 await React.act(async()=>editor.dispatchCommand(KEY_ENTER_COMMAND,new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true})));
 assert.equal(rowElements().length,7);
 assert.equal(document.activeElement,editable(4));
 const newEditor=getNearestEditorFromDOMNode(editable(4));
 await React.act(async()=>newEditor.update(()=>$getRoot().getFirstChild().append($createTextNode("New sibling"))));
 assert.deepEqual(parseListPanel(saved).items,["*Ticket*","1. User number","Hotel","New sibling","Airport","1. Manual"]);
 // Indent first child and reorder its parent including the subtree.
 await React.act(async()=>editable(1).dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",bubbles:true,cancelable:true})));
 assert.deepEqual(levelValues().slice(0,2),[0,1]);
 const transfer={setData(){},effectAllowed:"",dropEffect:""};
 const dragEvent=(type,element,y=30)=>{const e=new MouseEvent(type,{bubbles:true,cancelable:true,clientY:y});Object.defineProperty(e,"dataTransfer",{value:transfer});element.dispatchEvent(e);};
 await React.act(async()=>{dragEvent("dragstart",rowElements()[0].querySelector("[draggable=true]"));dragEvent("dragover",rowElements()[5],5);dragEvent("drop",rowElements()[5],5);});
 assert.deepEqual(parseListPanel(saved).items,["Hotel","New sibling","*Ticket*","1. User number","Airport","1. Manual"]);
 assert.deepEqual(parseListPanel(saved).levels,[0,0,0,1,0,0]);
 // Real design menu changes preserve all Step 1–2 metadata, item content, and editor row identity.
 const savedBeforeDesign=parseListPanel(saved), firstEditor=editable(0);
 await change("項目間の余白","wide");
 await change("本文の文字サイズ","120");
 await change("タイトルの文字サイズ","150");
 assert.deepEqual(parseListPanel(saved),{...savedBeforeDesign,design});
 assert.equal(document.querySelector("[data-list-editor-items]").className,"space-y-4");
 assert.equal(firstEditor,editable(0));assert.equal(firstEditor.style.fontSize,"16.8px");
 assert.equal(document.querySelector('input[placeholder="リストのタイトル（任意）"]').style.fontSize,"24px");
 assert.equal(rowElements()[0].querySelector("[data-list-editor-marker]").style.fontSize,"16.8px");
 await change("項目間の余白","compact");assert.equal(document.querySelector("[data-list-editor-items]").className,"space-y-0");
 await change("本文の文字サイズ","80");assert.equal(editable(0).style.fontSize,"11.2px");
 await change("タイトルの文字サイズ","80");
 await change("背景色","warning");
 assert.equal(parseListPanel(saved).variant,"warning");
 assert.deepEqual(parseListPanel(saved).design,{spacing:"compact",textSize:"80",titleSize:"80"});
 await click("余白・文字サイズを標準に戻す");
 assert.equal(editable(0).style.fontSize,"");
 assert.equal(document.querySelector("[data-list-editor-items]").className,"space-y-1");
 assert.deepEqual(parseListPanel(saved),{...savedBeforeDesign,variant:"warning"});
 assert.doesNotMatch(saved,/listgap=|listtext=|listtitle=/);
 await change("本文の文字サイズ","150");await change("タイトルの文字サイズ","120");await change("項目間の余白","wide");
 await React.act(async()=>r.unmount());
 // Reopen persisted raw while leaving existing marker/levels/variant intact.
 const reopened=createRoot(document.getElementById("root"));await React.act(async()=>reopened.render(React.createElement(Harness)));
 assert.equal(document.querySelector('select[aria-label="本文の文字サイズ"]').value,"150");
 assert.equal(document.querySelector('select[aria-label="タイトルの文字サイズ"]').value,"120");
 assert.equal(document.querySelector('select[aria-label="項目間の余白"]').value,"wide");
 assert.deepEqual(parseListPanel(saved).levels,savedBeforeDesign.levels);
 assert.equal(editable(0).style.fontSize,"21px");
 await React.act(async()=>reopened.unmount());
 for(const [locale,copy] of Object.entries(listMarkerCopy)){
  dom.reconfigure({url:"https://list.test/?lang="+locale});
  const v=createRoot(document.getElementById("root"));await React.act(async()=>v.render(React.createElement(Harness)));
  const select=document.querySelector('select[aria-label="'+copy[1]+'"]');assert.ok(select,locale);
  assert.deepEqual([...select.options].map(o=>o.textContent),copy.slice(2,6));
  assert.ok([...document.querySelectorAll("button")].some(b=>b.textContent===listEditingCopy[locale].bulk),locale);
  assert.ok([...document.querySelectorAll("button")].some(b=>b.getAttribute("aria-label")===listEditingCopy[locale].indent),locale);
  const localized=listDesignCopy[locale];
  const spacing=document.querySelector('select[aria-label="'+localized.spacing+'"]');
  assert.deepEqual([...spacing.options].map(o=>o.textContent),localized.spacings);
  assert.deepEqual([...document.querySelector('select[aria-label="'+copy[6]+'"]').options].map(o=>o.textContent),localized.colors);
  for(const label of [localized.textSize,localized.titleSize]){
   assert.deepEqual([...document.querySelector('select[aria-label="'+label+'"]').options].map(o=>o.value),LIST_SIZES);
  }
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
 // The composer must preserve panel styling and the parent/child levels across rapid changes.
 const composerEditables=[...document.querySelectorAll('[data-list-row] [contenteditable="true"]')];
 await React.act(async()=>{composerEditables[1].dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",bubbles:true,cancelable:true}));});
 assert.deepEqual(parseListPanel(parseBlocks(saved).find(b=>b.tag==="LIST").raw).levels,[0,1,0]);
 assert.match(saved,/pstyle.width=75/);
 await change("項目間の余白","wide");await change("本文の文字サイズ","120");await change("タイトルの文字サイズ","150");
 assert.deepEqual(parseListPanel(parseBlocks(saved).find(b=>b.tag==="LIST").raw).design,design);
 assert.deepEqual(parseListPanel(parseBlocks(saved).find(b=>b.tag==="LIST").raw).levels,[0,1,0]);
 assert.match(saved,/pstyle.width=75/);assert.match(saved,/pstyle.radius=m/);assert.match(saved,/Before/);assert.match(saved,/After/);
 assert.match(saved,/listmarker=number/);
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
 for(const marker of [undefined,...LIST_MARKERS]){
  const model=buildEpubModel(book(serializeListPanel({...nestedData,marker})));
  const block=model.items.flatMap(x=>x.blocks).find(b=>b.type==="list");assert.deepEqual(block.levels,nestedData.levels);
  const result=await buildEpub(model),zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
  const name=Object.keys(zip.files).find(n=>/^EPUB\/text\/\d+\.xhtml$/.test(n));
  const html=await zip.file(name).async("string"), epub=new JSDOM(html,{contentType:"application/xhtml+xml"}).window.document;
  const tag=marker==="number"?"ol":"ul";
  assert.ok(epub.querySelector(tag+" > li > "+tag+" > li > "+tag),marker);
  assert.equal(epub.querySelectorAll("section li").length,5);
  assert.equal(epub.querySelector("strong").textContent,"Passport");
  assert.doesNotMatch(html,/\[ITEM|listmarker=/);
 }
 // Inspect actual EPUB XHTML and stylesheet for all four markers.
 for(const marker of [undefined,...LIST_MARKERS]){
  for(const spacing of ["compact","wide"]){
   const expected={...design,spacing};
   const model=buildEpubModel(book(serializeListPanel({...nestedData,marker,design:expected})));
   const block=model.items.flatMap(x=>x.blocks).find(b=>b.type==="list");
   assert.deepEqual(block.design,expected);
   const result=await buildEpub(model),zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
   const name=Object.keys(zip.files).find(n=>/^EPUB\/text\/\d+\.xhtml$/.test(n));
   const html=await zip.file(name).async("string"), epub=new JSDOM(html,{contentType:"application/xhtml+xml"}).window.document;
   const tag=marker==="number"?"ol":"ul", root=epub.querySelector(tag);
   assert.match(root.getAttribute("style"),/font-size:1.2em/);
   assert.ok(root.classList.contains("parari-list-gap-"+spacing));
   assert.ok([...root.querySelectorAll(tag)].every(n=>!n.getAttribute("style")?.includes("font-size:")));
   assert.match(epub.querySelector("section h3").getAttribute("style"),/font-size:1.755em/);
   assert.ok(root.querySelector("li > "+tag+" > li > "+tag));
   assert.equal(root.querySelector("strong").textContent,"Passport");
   assert.equal(root.querySelector("em").textContent,"Ticket");
   assert.doesNotMatch(html,/listgap=|listtext=|listtitle=|\[ITEM/);
   const css=await zip.file(Object.keys(zip.files).find(n=>n.endsWith(".css"))).async("string");
   assert.ok(css.includes(".parari-list-gap-"+spacing+" > li { margin-bottom: "+(spacing==="wide"?"1.6em":"0.25em")));
  }
 }
 console.log("LIST: four markers, legacy SSOT, PAGE/BOOK web projection, actual controls/reorder/delete/add, panel style and rich text preservation, ten locales, three-level hierarchy, bulk input, Tab/Shift+Tab, Enter/focus, parent-subtree dragging, design settings, localized presets, reset/reopen and EPUB archive passed.");
}
main().then(()=>{dom.window.close();process.exit(0);}).catch(e=>{console.error(e);process.exit(1);});
