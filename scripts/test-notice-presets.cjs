// NOTICE preset controls, existing pstyle, reader and EPUB compatibility.
process.env.NODE_ENV="development";
process.env.NEXT_PUBLIC_SUPABASE_URL="https://example.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY="test-only";
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), Module=require("node:module"), ts=require("typescript");
const {JSDOM}=require("jsdom"), JSZip=require("jszip");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://notice.test/?lang=ja",pretendToBeVisual:true});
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
const {NOTICE_PRESETS,NOTICE_PRESET_COLORS,applyNoticePreset,matchingNoticePreset}=require("../src/components/parari/panels/notice/noticePresets.ts");
const {noticePresetCopy}=require("../src/components/parari/panels/notice/noticePresetCopy.ts");
const {NoticePresetControls}=require("../src/components/parari/panels/notice/NoticePresetControls.tsx");
const {parseNoticePanel}=require("../src/components/parari/panels/notice/parseNoticePanel.ts");
const {resolvePanelVisualStyle,applyPanelVisualStyleToRaw,stripPanelVisualStyleFromRaw}=require("../src/lib/parari/ssot-v2/panelStyle.ts");
const {resolveBackgroundColorClass,resolveBorderColorClass}=require("../src/components/parari/panels/shared/PanelFrame.tsx");
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {SafeReaderBody}=require("../src/components/parari/viewer-v2/SafeReaderBody.tsx");
const {buildEpubModel}=require("../src/lib/parari/epub/buildEpubModel.ts");
const {buildEpub}=require("../src/lib/parari/epub/buildEpub.ts");
const {PagePanelComposer}=require("../src/components/parari/mvp/PagePanelComposer.tsx");
const normal="[NOTICE:info] Travel note\n**Passport** and *ticket*\n\nSee [Details](https://example.com)";
const page=raw=>"[PAGE] Fixture\n\n[T]\nBefore\n\n"+raw+"\n\n[T]\nAfter";
const book=raw=>"[BOOK]\ntitle: Test\ncover: false\ntitlePage: false\ntoc: false\n\n"+page(raw);
const block=src=>parseBlocks(src).find(b=>b.tag==="NOTICE");
const style=src=>{const b=block(src);return resolvePanelVisualStyle(b.tag,b.attrs,b.variant);};
const notice=src=>{const b=block(src);return parseNoticePanel(b.raw,b);};
const doc=html=>new JSDOM(html).window.document;
assert.equal(style(normal).backgroundColor,"blue");
assert.equal(style(normal.replace(":info","")).backgroundColor,"yellow");
assert.equal(matchingNoticePreset(style(normal)),"info");
const original={...style(normal),width:"75",gap:"l",lineHeight:"1.5",paragraphGap:"0.5",radius:"none"};
assert.equal(matchingNoticePreset(original),undefined);
assert.equal(applyNoticePreset(original,"bad"),original);
const styled=preset=>applyPanelVisualStyleToRaw(normal,applyNoticePreset(original,preset));
for(const preset of NOTICE_PRESETS){
 const raw=styled(preset), expected=applyNoticePreset(original,preset);
 assert.deepEqual(style(raw),expected);
 assert.equal(matchingNoticePreset(expected),preset);
 assert.equal(stripPanelVisualStyleFromRaw(raw),normal);
 assert.equal(notice(raw).title,"Travel note");
 assert.equal(notice(raw).body,notice(normal).body);
 assert.equal(notice(raw).variant,"info");
 assert.deepEqual(style(serializeBlocks(parseBlocks(page(raw)))),expected);
 for(const src of [page(raw),book(raw)]){
  const blocks=Object.values(compileReaderView(src,"notice-fixture").blocksBySheetId).find(b=>b.some(x=>x.kind==="legacyUi"&&x.tag==="NOTICE"));
  assert.ok(blocks);
  const html=renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks}));
  const d=doc(html);
  const bg=resolveBackgroundColorClass(NOTICE_PRESET_COLORS[preset]).split(" ")[0];
  const border=resolveBorderColorClass(NOTICE_PRESET_COLORS[preset]).split(" ")[0];
  assert.ok(d.querySelector("."+bg+"."+border),preset);
  assert.equal(d.querySelector("strong").textContent,"Passport");
  assert.equal(d.querySelector("em").textContent,"ticket");
  assert.equal(d.querySelector('a[href^="https://example.com"]').textContent,"Details");
  assert.doesNotMatch(html,/pstyle\.|\[NOTICE/);
 }
}
async function main(){
 for(const [locale,copy] of Object.entries(noticePresetCopy)){
  dom.reconfigure({url:"https://notice.test/?lang="+locale});
  const v=createRoot(document.getElementById("root"));
  let selected=original;
  function Harness(){const [value,setValue]=React.useState(original);return React.createElement(NoticePresetControls,{value,onChange:next=>{selected=next;setValue(next);}});}
  await React.act(async()=>v.render(React.createElement(Harness)));
  const group=document.querySelector('[role="group"][aria-label="'+copy[0]+'"]');assert.ok(group,locale);
  assert.deepEqual([...group.querySelectorAll("button")].map(b=>b.textContent),copy.slice(1));
  for(const preset of NOTICE_PRESETS){
   const button=group.querySelector('[data-notice-preset="'+preset+'"]');
   await React.act(async()=>button.click());
   assert.equal(button.getAttribute("aria-pressed"),"true");assert.equal(matchingNoticePreset(selected),preset);
   assert.equal(group.querySelectorAll('[aria-pressed="true"]').length,1);
  }
  await React.act(async()=>v.unmount());
 }
 dom.reconfigure({url:"https://notice.test/?lang=ja"});
 let saved=page(applyPanelVisualStyleToRaw(normal,original));
 const originalBody=notice(saved).body;
 const v=createRoot(document.getElementById("root"));
 function Composer(){const [value,setValue]=React.useState(saved);return React.createElement(PagePanelComposer,{focusWriting:true,value,onChange:raw=>{saved=raw;setValue(raw);}});}
 await React.act(async()=>v.render(React.createElement(Composer)));
 const dot=[...document.querySelectorAll("[data-focus-panel-dot]")].find(b=>b.getAttribute("aria-label").includes("NOTICE"));assert.ok(dot);
 await React.act(async()=>dot.click());
 const openStyle=[...document.querySelectorAll("[data-focus-panel-menu] button")].find(b=>b.textContent.includes("スタイル"));assert.ok(openStyle);
 await React.act(async()=>openStyle.click());
 const click=async(preset)=>{const b=document.querySelector('[data-notice-preset="'+preset+'"]');assert.ok(b);await React.act(async()=>b.click());};
 for(const preset of NOTICE_PRESETS){
  await click(preset);
  assert.equal(matchingNoticePreset(style(saved)),preset);
  assert.equal(style(saved).width,"75");assert.equal(style(saved).lineHeight,"1.5");assert.equal(style(saved).paragraphGap,"0.5");assert.equal(style(saved).gap,"l");
  assert.equal(notice(saved).title,"Travel note");assert.equal(notice(saved).body,originalBody);
  assert.match(saved,/Before/);assert.match(saved,/After/);
 }
 const orange=document.querySelector('[role="group"][aria-label="背景色"] button[aria-label="オレンジ"]');assert.ok(orange);
 await React.act(async()=>orange.click());
 assert.equal(style(saved).backgroundColor,"orange");
 assert.equal(document.querySelectorAll('[data-notice-preset][aria-pressed="true"]').length,0);
 await click("tip");
 assert.equal(style(saved).backgroundColor,"green");
 // Presets are available from design mode too; editing the title must preserve the selected style.
 const designButton=[...document.querySelectorAll("[data-focus-panel-menu] button")].find(b=>b.textContent==="設計");
 assert.ok(designButton);await React.act(async()=>designButton.click());
 const titleInput=document.querySelector('input[placeholder="タイトル"]');
 assert.ok(titleInput);
 await React.act(async()=>{
  titleInput.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(titleInput,"Updated note");
  titleInput.dispatchEvent(new Event("input",{bubbles:true}));
  titleInput.blur();
 });
 assert.equal(notice(saved).title,"Updated note");assert.equal(matchingNoticePreset(style(saved)),"tip");
 const designDot=[...document.querySelectorAll("[data-focus-panel-dot]")].find(b=>b.getAttribute("aria-label").includes("NOTICE"));
 await React.act(async()=>designDot.click());
 const designStyle=[...document.querySelectorAll("[data-focus-panel-menu] button")].find(b=>b.textContent.includes("スタイル"));
 await React.act(async()=>designStyle.click());
 await click("reference");
 assert.equal(notice(saved).title,"Updated note");assert.equal(matchingNoticePreset(style(saved)),"reference");
 await click("tip");
 await React.act(async()=>v.unmount());
 // Reload saved SSOT and confirm that preset selection is derived rather than stored.
 const reloaded=createRoot(document.getElementById("root"));
 await React.act(async()=>reloaded.render(React.createElement(NoticePresetControls,{value:style(saved),onChange:()=>{}})));
 assert.equal(document.querySelector('[data-notice-preset="tip"]').getAttribute("aria-pressed"),"true");
 await React.act(async()=>reloaded.unmount());
 for(const preset of NOTICE_PRESETS){
  const model=buildEpubModel(book(styled(preset)));
  const aside=model.items.flatMap(i=>i.blocks).find(b=>b.type==="aside");
  assert.equal(aside.title,"Travel note");
  const result=await buildEpub(model),zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
  const name=Object.keys(zip.files).find(n=>/^EPUB\/text\/\d+\.xhtml$/.test(n));
  const html=await zip.file(name).async("string"),d=new JSDOM(html,{contentType:"application/xhtml+xml"}).window.document;
  assert.equal(d.querySelector("aside.panel-aside h3").textContent,"Travel note");
  assert.equal(d.querySelector("aside strong").textContent,"Passport");
  assert.equal(d.querySelector("aside em").textContent,"ticket");
  assert.doesNotMatch(html,/pstyle\.|\[NOTICE/);
 }
 console.log("NOTICE: 6 presets, legacy pstyle, 10 locales, actual focus editor, custom style, persisted selection, PAGE/BOOK, EPUB compatibility passed.");
}
main().then(()=>{dom.window.close();process.exit(0);}).catch(e=>{console.error(e);process.exit(1);});
