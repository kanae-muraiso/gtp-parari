// 2026-12-21 JST — BUTTON Step 1: SSOT, viewer and real React control regression.
process.env.NODE_ENV = "development";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-only";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const {renderToStaticMarkup} = require("react-dom/server");
const {JSDOM} = require("jsdom");
const root = path.resolve(__dirname,"..");
const resolve = Module._resolveFilename;
Module._resolveFilename = function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args);};
const load = Module._load;
Module._load = function(name,...args){if(name==="server-only")return {};return load.call(this,name,...args);};
for (const extension of [".ts",".tsx"]) require.extensions[extension]=(mod,filename)=>mod._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {parseButtonPanel}=require("../src/components/parari/panels/button/parseButtonPanel.ts");
const {serializeButtonPanel}=require("../src/components/parari/panels/button/serializeButtonPanel.ts");
const {ButtonPanelRenderer}=require("../src/components/parari/panels/button/ButtonPanelRenderer.tsx");
const {ButtonPanelEditor}=require("../src/components/parari/panels/button/ButtonPanelEditor.tsx");
const {buttonDesignStyle,buttonDesignClasses,BUTTON_COLORS,BUTTON_COLOR_HEX,automaticButtonForeground}=require("../src/components/parari/panels/button/buttonDesign.ts");
const {buttonDesignCopy,buttonColorLabel}=require("../src/components/parari/panels/button/buttonDesignCopy.ts");
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {SafeReaderBody}=require("../src/components/parari/viewer-v2/SafeReaderBody.tsx");
const getBlock=raw=>parseBlocks(raw).find(b=>b.tag==="BUTTON");
const parse=raw=>{const block=getBlock(raw);assert.ok(block);return parseButtonPanel(block.raw,block);};
const normal="[BUTTON:primary:w50:center]Go | https://example.com/go";
const minimal="[BUTTON]Go";
assert.equal(serializeButtonPanel(parse(normal)),normal);
assert.equal(serializeButtonPanel(parse(minimal)),minimal);
assert.equal(parse(normal).design,undefined);
assert.equal(buttonDesignStyle(undefined),undefined);
const design={shape:"square",height:"large",textSize:"small",background:"light-blue",foreground:"purple",borderColor:"red"};
const raw=serializeButtonPanel({...parse(normal),design});
assert.equal(raw,"[BUTTON:primary:w50:bshape-square:bheight-large:btext-small:bbg-light-blue:bfg-purple:bborder-red:center]Go | https://example.com/go");
assert.deepEqual(parse(raw).design,design);
assert.equal(serializeButtonPanel(parse(raw)),raw);
assert.equal(serializeButtonPanel({...parse(normal),design:{shape:"pill",height:"medium",textSize:"medium"}}),normal);
assert.equal(serializeButtonPanel({...parse(raw),design:undefined}),normal);
assert.equal(parse(raw).variant,"primary");
assert.equal(parse(raw).width,"50");
assert.equal(parse(raw).align,"center");
assert.equal(parse(raw).url,"https://example.com/go");
const invalid="[BUTTON:primary:bshape-evil:bheight-huge:btext-url(evil):bbg-url(evil):bfg-evil:bborder-evil:center]Go | https://example.com/go";
assert.equal(parse(invalid).design,undefined);
assert.equal(parse(invalid).variant,"primary");
for(const color of BUTTON_COLORS){
 assert.match(BUTTON_COLOR_HEX[color],/^#[0-9a-f]{6}$/);
 const d=parse(serializeButtonPanel({...parse(normal),design:{background:color,foreground:color,borderColor:color}})).design;
 assert.deepEqual(d,{background:color,foreground:color,borderColor:color});
 assert.ok(["#000000","#ffffff"].includes(automaticButtonForeground(color)));
}
assert.equal(automaticButtonForeground("black"),"#ffffff");
assert.equal(automaticButtonForeground("white"),"#000000");
const block=getBlock(raw);
const markup=renderToStaticMarkup(React.createElement(ButtonPanelRenderer,{data:parse(raw),block}));
let doc=new JSDOM(markup).window.document;
let body=doc.querySelector("a span");
assert.equal(body.style.backgroundColor,"rgb(209, 233, 251)");
assert.equal(body.style.color,"rgb(147, 51, 234)");
assert.equal(body.style.borderColor,"rgb(220, 38, 38)");
for(const token of ["rounded-none","py-4","text-xs"]) assert.ok(body.classList.contains(token));
assert.equal(doc.querySelector("a").target,"_blank");
assert.ok(doc.querySelector("a").classList.contains("w-1/2"));
assert.ok(doc.querySelector("a").parentElement.classList.contains("justify-center"));
const old=renderToStaticMarkup(React.createElement(ButtonPanelRenderer,{data:parse(normal),block:getBlock(normal)}));
doc=new JSDOM(old).window.document; body=doc.querySelector("a span");
for(const token of ["rounded-full","px-5","py-2.5","text-sm","leading-5","bg-blue-600"]) assert.ok(body.classList.contains(token));
assert.equal(body.hasAttribute("style"),false);
const withAttrs=raw.replace("]Go"," pstyle.width=75 pstyle.radius=m]Go");
const source="[PAGE] Title\n\n[T]\nBefore\n\n"+withAttrs+"\n\n[T]\nAfter";
const compiled=compileReaderView(source,"button-fixture");
const projected=compiled.blocksBySheetId["reader-page-1"].find(b=>b.kind==="button");
assert.deepEqual(projected.design,design);
assert.equal(projected.style.width,"75");
assert.equal(projected.url,"https://example.com/go");
assert.doesNotMatch(JSON.stringify(compiled),/\[BUTTON|bshape-|bbg-/);
const legacyBook="[BOOK]\ntitle: Book\ncover: false\ntitlePage: false\ntoc: false\n\n"+source;
assert.deepEqual(parse(serializeBlocks(parseBlocks(legacyBook))).design,design);
const bookCompiled=compileReaderView(legacyBook,"button-book");
assert.ok(Object.values(bookCompiled.blocksBySheetId).flat().some(b=>b.kind==="button"&&b.design?.shape==="square"));
const renderedReader=renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks:compiled.blocksBySheetId["reader-page-1"]}));
assert.equal(new JSDOM(renderedReader).window.document.querySelector('a[href="https://example.com/go"] span').style.backgroundColor,"rgb(209, 233, 251)");
for(const [locale,copy] of Object.entries(buttonDesignCopy)){
 assert.equal(Object.keys(copy).length,Object.keys(buttonDesignCopy.ja).length,locale);
 for(const color of BUTTON_COLORS) assert.ok(buttonColorLabel(copy,color)&&buttonColorLabel(copy,color)!==color,locale+" "+color);
}
assert.equal(Object.keys(buttonDesignCopy).length,10);

async function main(){
 const dom=new JSDOM('<div id="root"></div>',{url:"https://button.test/?lang=ja"});
 for(const key of ["window","document","HTMLElement","Event","KeyboardEvent","MouseEvent","HTMLInputElement","HTMLSelectElement"])global[key]=dom.window[key];
 global.IS_REACT_ACT_ENVIRONMENT=true;
 const {createRoot}=require("react-dom/client");
 let saved=normal;
 function Harness(){
  const [value,setValue]=React.useState(saved);
  return React.createElement(ButtonPanelEditor,{block:getBlock(value),data:parse(value),onChangeRaw:next=>{saved=next;setValue(next);}});
 }
 const view=createRoot(document.getElementById("root"));
 await React.act(async()=>view.render(React.createElement(Harness)));
 const click=async(label)=>{const el=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===label||b.getAttribute("aria-label")===label);assert.ok(el,label);await React.act(async()=>el.click());};
 const change=async(label,value)=>{const el=[...document.querySelectorAll("select")].find(s=>s.getAttribute("aria-label")===label||s.closest("label")?.querySelector("span")?.textContent===label);assert.ok(el,label);await React.act(async()=>{el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}));});};
 assert.equal(document.querySelectorAll("select").length,0);
 await click("デザイン ▾");
 await change("形状","square");await change("高さ","large");await change("文字サイズ","small");
 await change("背景色","light-blue");await change("文字色","purple");await change("枠線色","red");
 assert.deepEqual(parse(saved).design,design);
 const visual=document.querySelector('input[aria-label="ボタン文字"]').parentElement;
 assert.equal(visual.style.backgroundColor,"rgb(209, 233, 251)");
 assert.equal(visual.style.color,"rgb(147, 51, 234)");
 assert.equal(visual.style.borderColor,"rgb(220, 38, 38)");
 for(const token of ["rounded-none","py-4","text-xs"])assert.ok(visual.classList.contains(token));
 await click("リンク ▾");assert.ok(document.querySelector('input[placeholder="https://..."]'));
 assert.equal(document.querySelectorAll("select").length,0);
 const input=document.querySelector('input[placeholder="https://..."]');
 await React.act(async()=>input.focus());
 await React.act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"https://example.com/new");input.dispatchEvent(new Event("input",{bubbles:true}));});
 await React.act(async()=>input.blur());
 assert.equal(parse(saved).url,"https://example.com/new");assert.deepEqual(parse(saved).design,design);
 await click("デザイン ▾");
 await click("青");
 assert.deepEqual(parse(saved).design,{shape:"square",height:"large",textSize:"small"});
 await click("追加設定を初期化");assert.equal(parse(saved).design,undefined);
 assert.equal(parse(saved).align,"center");assert.equal(parse(saved).width,"50");
 await React.act(async()=>view.unmount());
 for(const [locale,copy] of Object.entries(buttonDesignCopy)){
  dom.reconfigure({url:"https://button.test/?lang="+locale});
  const r=createRoot(document.getElementById("root"));
  await React.act(async()=>r.render(React.createElement(Harness)));
  await click(copy.design+" ▾");
  for(const label of [copy.background,copy.foreground,copy.border])assert.ok([...document.querySelectorAll("select")].some(s=>s.getAttribute("aria-label")===label));
  await React.act(async()=>r.unmount());
 }
 dom.reconfigure({url:"https://button.test/?lang=ja"});
 const {PagePanelComposer}=require("../src/components/parari/mvp/PagePanelComposer.tsx");
 const composer=createRoot(document.getElementById("root"));
 saved=source;
 function Composer(){
  const [value,setValue]=React.useState(saved);
  return React.createElement(PagePanelComposer,{value,onChange:next=>{saved=next;setValue(next);}});
 }
 await React.act(async()=>composer.render(React.createElement(Composer)));
 const editorText=document.querySelector('input[aria-label="ボタン文字"]');
 if(!editorText){
  const link=document.querySelector('a[href="https://example.com/go"]');
  assert.ok(link,"BUTTON reader in the edit composer");
  const edit=link.closest('[role="button"]');
  assert.ok(edit,"BUTTON edit entry");
  await React.act(async()=>edit.click());
 }
 await click("デザイン ▾");
 await change("形状","rounded");await change("背景色","light-green");
 assert.equal(parse(saved).design.shape,"rounded");
 assert.equal(parse(saved).design.background,"light-green");
 assert.match(saved,/pstyle.width=75/);
 assert.match(saved,/pstyle.radius=m/);
 assert.match(saved,/Before/);assert.match(saved,/After/);
 assert.equal(parse(saved).url,"https://example.com/go");
 await React.act(async()=>composer.unmount());
 console.log("BUTTON design: old SSOT, validated new choices, common panel styles, PAGE/BOOK reader projection, actual controls, URL preservation, reset and ten locales passed.");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
