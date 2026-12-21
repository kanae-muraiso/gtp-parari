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
const {NOTICE_SIZES,NOTICE_ALIGNS,NOTICE_ICONS,readNoticeDesign,normalizeNoticeDesign,serializeNoticeDesign}=require("../src/components/parari/panels/notice/noticeDesign.ts");
const {noticeDesignCopy}=require("../src/components/parari/panels/notice/noticeDesignCopy.ts");
const {NoticePanelEditor}=require("../src/components/parari/panels/notice/NoticePanelEditor.tsx");
const {serializeNoticePanel}=require("../src/components/parari/panels/notice/serializeNoticePanel.ts");
const {parseSsotBlocks}=require("../src/lib/parari/parseSsotBlocks.ts");
const {SsotBlockRenderer}=require("../src/components/parari/reader/SsotBlockRenderer.tsx");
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
const fullDesign={titleSize:"150",textSize:"120",align:"center",icon:"tip",divider:true};
const designed=applyPanelVisualStyleToRaw(serializeNoticePanel({...notice(normal),design:fullDesign}),applyNoticePreset(original,"tip"));
assert.deepEqual(notice(designed).design,fullDesign);
assert.deepEqual(parseSsotBlocks(designed)[0].noticeDesign,fullDesign);
assert.equal(notice(designed).title,notice(normal).title);
assert.equal(notice(designed).body,notice(normal).body);
assert.equal(readNoticeDesign("noticetitle=150 noticetitle=80 noticetext=evil noticealign=justify noticeicon=<script> noticedivider=false"),undefined);
assert.equal(normalizeNoticeDesign({titleSize:"100",textSize:"100",align:"left",icon:"",divider:false}),undefined);
assert.equal(serializeNoticeDesign({titleSize:"9999",icon:"bad",divider:"true"}),"");
assert.equal(parseSsotBlocks("[LIST noticeicon=tip] Note\nBody")[0].noticeDesign,undefined);
assert.equal(notice(normal).design,undefined);
for(const icon of NOTICE_ICONS){
 const raw=serializeNoticePanel({...notice(normal),design:{icon}});
 assert.equal(notice(raw).design.icon,icon);
 const d=doc(renderToStaticMarkup(React.createElement(SsotBlockRenderer,{text:raw})));
 assert.ok(d.querySelector('[data-notice-icon="'+icon+'"]'));
}
for(const v of NOTICE_SIZES){
 const raw=serializeNoticePanel({...notice(normal),design:{titleSize:v,textSize:v}});
 assert.equal(notice(raw).design?.titleSize,v==="100"?undefined:v);
 assert.equal(notice(raw).design?.textSize,v==="100"?undefined:v);
}
for(const align of NOTICE_ALIGNS){
 const raw=serializeNoticePanel({...notice(normal),design:{align}});
 assert.equal(notice(raw).design?.align,align==="left"?undefined:align);
}
for(const empty of [{title:""},{body:""}]){
 const raw=serializeNoticePanel({...notice(normal),...empty,design:fullDesign});
 const d=doc(renderToStaticMarkup(React.createElement(SsotBlockRenderer,{text:raw})));
 assert.equal(d.querySelector("[data-notice-divider]"),null);
}
const assertDesigned=d=>{
 const title=[...d.querySelectorAll("div")].find(e=>e.textContent==="Travel note" && e.style.fontSize==="24px");
 assert.ok(title);assert.equal(title.style.textAlign,"center");
 assert.ok(title.querySelector('[data-notice-icon="tip"][aria-hidden="true"]'));
 assert.ok(d.querySelector("[data-notice-divider]"));
 const body=d.querySelector('div[style*="font-size:19.8px"]');assert.ok(body);
 assert.equal(body.querySelector("strong").textContent,"Passport");
 assert.equal(body.querySelector("em").textContent,"ticket");
 assert.equal(body.querySelector('a[href^="https://example.com"]').textContent,"Details");
};
assertDesigned(doc(renderToStaticMarkup(React.createElement(SsotBlockRenderer,{text:designed}))));
for(const source of [page(designed),book(designed)]){
 const blocks=Object.values(compileReaderView(source,"notice-design-fixture").blocksBySheetId).find(b=>b.some(x=>x.kind==="legacyUi"&&x.tag==="NOTICE"));
 const projected=blocks.find(b=>b.kind==="legacyUi"&&b.tag==="NOTICE").blocks[0];
 assert.deepEqual(projected.noticeDesign,fullDesign);
 assert.doesNotMatch(JSON.stringify(projected),/noticetitle=|noticeicon=|\[NOTICE|pstyle\./);
 assertDesigned(doc(renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks}))));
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
  const editor=createRoot(document.getElementById("root"));
  await React.act(async()=>editor.render(React.createElement(NoticePanelEditor,{data:notice(designed),onChangeRaw:()=>{}})));
  const labels=noticeDesignCopy[locale];
  for (const [i,expected] of [[1,NOTICE_SIZES],[2,NOTICE_SIZES],[3,NOTICE_ALIGNS],[7,["",...NOTICE_ICONS]],[15,["off","on"]]]){
   const select=document.querySelector('select[aria-label="'+labels[i]+'"]');
   assert.ok(select,locale+" "+labels[i]);assert.deepEqual([...select.options].map(o=>o.value),expected);
  }
  assert.deepEqual([...document.querySelector('select[aria-label="'+labels[7]+'"]').options].map(o=>o.textContent),labels.slice(8,15));
  assert.equal(document.querySelector('select[aria-label="'+labels[1]+'"]').value,"150");
  assert.equal(document.querySelector('select[aria-label="'+labels[2]+'"]').value,"120");
  assert.equal(document.querySelector('select[aria-label="'+labels[3]+'"]').value,"center");
  assert.equal(document.querySelector('select[aria-label="'+labels[7]+'"]').value,"tip");
  assert.equal(document.querySelector('select[aria-label="'+labels[15]+'"]').value,"on");
  await React.act(async()=>editor.unmount());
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
 const change=async(label,value)=>{
  const el=document.querySelector('select[aria-label="'+label+'"]');assert.ok(el,label);
  await React.act(async()=>{el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}));});
 };
 await change("タイトルの文字サイズ","150");await change("本文の文字サイズ","120");
 await change("タイトルの揃え","center");await change("アイコン","tip");await change("区切り線","on");
 assert.deepEqual(notice(saved).design,fullDesign);assert.equal(notice(saved).title,"Updated note");
 assert.equal(notice(saved).body,originalBody);
 assert.equal(matchingNoticePreset(style(saved)),"tip");assert.equal(style(saved).width,"75");
 assert.equal(titleInput.style.fontSize,"24px");assert.equal(titleInput.style.textAlign,"center");
 const editable=titleInput.closest("div").parentElement.querySelector('[contenteditable="true"]');assert.equal(editable.style.fontSize,"16.8px");
 assert.ok(document.querySelector('[data-notice-divider]'));
 const {getNearestEditorFromDOMNode,$getRoot,$createTextNode}=require("lexical");
 const editor=getNearestEditorFromDOMNode(editable);assert.ok(editor);
 await React.act(async()=>editor.update(()=>$getRoot().getFirstChild().append($createTextNode(" added"))));
 assert.match(notice(saved).body,/added/);assert.deepEqual(notice(saved).design,fullDesign);
 assert.match(notice(saved).body,/\*\*Passport\*\*/);
 const designDot=[...document.querySelectorAll("[data-focus-panel-dot]")].find(b=>b.getAttribute("aria-label").includes("NOTICE"));
 await React.act(async()=>designDot.click());
 const designStyle=[...document.querySelectorAll("[data-focus-panel-menu] button")].find(b=>b.textContent.includes("スタイル"));
 await React.act(async()=>designStyle.click());
 await click("reference");
 assert.equal(notice(saved).title,"Updated note");assert.equal(matchingNoticePreset(style(saved)),"reference");
 assert.deepEqual(notice(saved).design,fullDesign);
 await click("tip");
 assert.deepEqual(notice(saved).design,fullDesign);
 const beforeReset=notice(saved).body;
 await React.act(async()=>designDot.click()); // close the style menu
 const reset=[...document.querySelectorAll("button")].find(b=>b.textContent===noticeDesignCopy.ja[18]);assert.ok(reset);
 await React.act(async()=>reset.click());
 assert.equal(notice(saved).design,undefined);assert.equal(notice(saved).body,beforeReset);
 assert.equal(matchingNoticePreset(style(saved)),"tip");
 assert.equal(titleInput.style.fontSize,"");assert.equal(document.querySelector("[data-notice-divider]"),null);
 await React.act(async()=>v.unmount());
 // Reload saved SSOT and confirm that preset selection is derived rather than stored.
 const reloaded=createRoot(document.getElementById("root"));
 await React.act(async()=>reloaded.render(React.createElement(NoticePresetControls,{value:style(saved),onChange:()=>{}})));
 assert.equal(document.querySelector('[data-notice-preset="tip"]').getAttribute("aria-pressed"),"true");
 await React.act(async()=>reloaded.unmount());
 async function archive(source){
  const model=buildEpubModel(source);
  const result=await buildEpub(model),zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
  const name=Object.keys(zip.files).find(n=>/^EPUB\/text\/\d+\.xhtml$/.test(n));assert.ok(name);
  const html=await zip.file(name).async("string"),d=new JSDOM(html,{contentType:"application/xhtml+xml"}).window.document;
  const css=await zip.file("EPUB/styles/book.css").async("string");
  assert.doesNotMatch(html,/pstyle\.|\[NOTICE|noticetitle=|noticeicon=|<svg|<script/);
  assert.equal(d.querySelector("aside strong")?.textContent,"Passport");
  assert.equal(d.querySelector("aside em")?.textContent,"ticket");
  assert.equal(d.querySelector('aside a[href^="https://example.com"]')?.textContent,"Details");
  return {model,html,d,css,aside:d.querySelector("aside.panel-aside")};
 }
 // Unconfigured legacy NOTICE and ACCORDION retain the original box HTML exactly.
 for(const tag of ["NOTICE:info","ACCORDION"]){
  const raw=normal.replace("NOTICE:info",tag);
  const {aside,model}=await archive(book(raw));
  assert.equal(aside.getAttribute("class"),"panel-aside");
  assert.equal(aside.querySelector("h3").textContent,"Travel note");
  const data=model.items.flatMap(i=>i.blocks).find(b=>b.type==="aside");
  assert.equal(data.noticeDesign,undefined);assert.equal(data.noticeFrame,undefined);
  assert.equal(aside.querySelector(".notice-body"),null);
 }
 const backgroundPalette={gray:"#f5f5f5",blue:"#eff6ff",green:"#f0fdf4",yellow:"#fefce8",red:"#fef2f2",purple:"#faf5ff"};
 for(const preset of NOTICE_PRESETS){
  const raw=styled(preset),color=NOTICE_PRESET_COLORS[preset];
  for(const source of [page(raw),book(raw)]){
   const {model,aside,css}=await archive(source);
   const data=model.items.flatMap(i=>i.blocks).find(b=>b.type==="aside");
   assert.equal(data.title,"Travel note");assert.deepEqual(data.noticeFrame,style(raw));
   assert.equal(aside.querySelector("h3").textContent,"Travel note");
   for(const cls of ["notice-bg-"+color,"notice-border-"+color,"notice-radius-l","notice-padding-m","notice-gap-l","notice-line-1500","notice-paragraph-750"])assert.ok(aside.classList.contains(cls),cls);
   assert.ok(css.includes(".notice-bg-"+color+" { background-color: "+backgroundPalette[color]));
   assert.ok(css.includes(".notice-border-"+color+" { border: 1px solid "));
   assert.match(css, /@media \(monochrome\) \{/);
   const mono=css.split("@media (monochrome) {")[1];
   assert.ok(mono.includes(".notice-bg-"+color+" { background-color: "));
   assert.ok(mono.includes(".notice-border-"+color+" { border-color: #555; }"));
   assert.match(css,/\.notice-paragraph-750 \.notice-body p \{ margin-bottom: 0.75em; \}/);
   assert.match(css,/\.notice-line-1500 \.notice-body p \{ line-height: 1.5; \}/);
   assert.doesNotMatch(aside.getAttribute("class"),/width/);
  }
 }
 for(const source of [page(designed),book(designed)]){
  const {model,aside}=await archive(source);
  const data=model.items.flatMap(i=>i.blocks).find(b=>b.type==="aside");
  assert.deepEqual(data.noticeDesign,fullDesign);
  assert.equal(aside.querySelector(".notice-title-text").textContent,"Travel note");
  assert.equal(aside.querySelector("h3").getAttribute("style"),"font-size:1.755em;text-align:center");
  assert.equal(aside.querySelector(".notice-body").getAttribute("style"),"font-size:1.2em");
  assert.equal(aside.querySelector(".notice-icon").getAttribute("aria-hidden"),"true");
  assert.ok(aside.querySelector(".notice-divider"));
  assert.ok(aside.classList.contains("notice-bg-green"));
 }
 const {noticeEpubFrameClasses,noticeEpubIcon}=require("../src/lib/parari/epub/noticeEpubDesign.ts");
 for(const icon of NOTICE_ICONS){
  const {aside}=await archive(book(serializeNoticePanel({...notice(normal),design:{icon}})));
  assert.equal(aside.querySelector(".notice-icon").textContent,noticeEpubIcon(icon));
  assert.equal(aside.querySelector(".notice-title-text").textContent,"Travel note");
  assert.equal(aside.getAttribute("class"),"panel-aside"); // STEP 2 without new frame preserves legacy box.
 }
 const custom=applyPanelVisualStyleToRaw(normal,{...original,border:"none",backgroundColor:"black",radius:"none",padding:"s",gap:"zero",lineHeight:"1.25",paragraphGap:"2"});
 const {aside:customAside,css:customCss}=await archive(book(custom));
 for(const cls of ["notice-border-none","notice-bg-black","notice-radius-none","notice-padding-s","notice-gap-zero","notice-line-1250","notice-paragraph-2500"])assert.ok(customAside.classList.contains(cls));
 assert.match(customCss,/\.notice-bg-black \{ background-color: #e4e4e7; color: #222;/);
 assert.match(customCss,/\.notice-border-none \{ border: none; \}/);
 assert.doesNotMatch(noticeEpubFrameClasses({backgroundColor:"evil",border:"thin",borderColor:"constructor",radius:"evil",padding:"evil",gap:"evil",lineHeight:"evil",paragraphGap:"evil"}),/evil|constructor/);
 const invalid=normal.replace(":info]",":info noticeicon=bad noticetitle=999 noticetext=120 noticetext=80 noticealign=bad noticedivider=off]");
 assert.equal((await archive(book(invalid))).aside.getAttribute("class"),"panel-aside");
 // EPUB uses existing semantic inline rendering (including ruby, notes and safe links).
 const rich=serializeNoticePanel({...notice(normal),title:"Notice & <book>",body:notice(normal).body+"\n\n[[旅|たび]] [[note]]{Explanation}",design:fullDesign});
 const richOut=await archive(book(rich));
 assert.equal(richOut.aside.querySelector(".notice-title-text").textContent,"Notice & <book>");
 assert.equal(richOut.aside.querySelector("ruby rt").textContent,"たび");
 assert.equal(richOut.aside.querySelector(".noteref").getAttribute("href"),"#note-1");
 assert.ok(richOut.d.querySelector("aside#note-1").textContent.includes("Explanation"));
 // No divider without both author title and body.
 for(const patch of [{title:""},{body:""}]){
  const model=buildEpubModel(book(serializeNoticePanel({...notice(normal),...patch,design:fullDesign})));
  const result=await buildEpub(model),zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
  const name=Object.keys(zip.files).find(n=>/^EPUB\/text\/\d+\.xhtml$/.test(n));
  assert.doesNotMatch(await zip.file(name).async("string"),/class="notice-divider"/);
 }
 console.log("NOTICE: six presets, five optional title/body design settings, legacy pstyle, ten locales, focus editor, rich editing, reset, PAGE/BOOK projection, EPUB3 preset and design CSS, monochrome fallback, rich content and legacy aside passed.");
}
main().then(()=>{dom.window.close();process.exit(0);}).catch(e=>{console.error(e);process.exit(1);});
