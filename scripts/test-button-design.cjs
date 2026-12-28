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
let pickerClient;
const load = Module._load;
Module._load = function(name,...args){if(name==="server-only")return {};if(name==="@/lib/supabaseClient"&&(args[0]?.filename?.endsWith("ButtonWorkPicker.tsx")||args[0]?.filename?.endsWith("useSubscriptionSession.ts")))return {get supabase(){return pickerClient;}};return load.call(this,name,...args);};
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

const {safeButtonUrl,normalizeButtonLinkDraft}=require("../src/components/parari/panels/button/buttonLink.ts");
const {buttonWorkChoice,buttonWorkHref,loadButtonWorkChoices,BUTTON_WORK_PAGE_SIZE}=require("../src/components/parari/panels/button/buttonWorkChoices.ts");
const {buttonLinkCopy}=require("../src/components/parari/panels/button/buttonLinkCopy.ts");
const {safeEpubLink}=require("../src/lib/parari/epub/renderEpubText.ts");
const targetRaw=serializeButtonPanel({...parse(raw),target:"same"});
assert.match(targetRaw,/:btarget-same:center/);
assert.equal(parse(targetRaw).target,"same");
assert.deepEqual(parse(targetRaw).design,design);
assert.equal(serializeButtonPanel({...parse(targetRaw),target:undefined}),raw);
assert.equal(parse(normal).target,undefined);
assert.equal(parse(normal.replace(":center",":btarget-invalid:center")).target,undefined);
assert.equal(new JSDOM(renderToStaticMarkup(React.createElement(ButtonPanelRenderer,{data:parse(targetRaw),block:getBlock(targetRaw)}))).window.document.querySelector("a").target,"_self");
const targetCompiled=compileReaderView("[PAGE] Link\n\n"+targetRaw,"link-test");
assert.equal(targetCompiled.blocksBySheetId["reader-page-1"].find(b=>b.kind==="button").target,"same");
assert.equal(new JSDOM(renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks:targetCompiled.blocksBySheetId["reader-page-1"]}))).window.document.querySelector('a[href="https://example.com/go"]').target,"_self");
for(const unsafe of ["javascript:alert(1)","data:text/html,x","//evil.test","/\\evil.test","https://user:pass@evil.test","tel:bad","#fragment","https://"]){
 assert.equal(safeButtonUrl(unsafe),null,unsafe);
 assert.equal(normalizeButtonLinkDraft(unsafe,"url"),null,unsafe);
}
assert.equal(normalizeButtonLinkDraft("page:about","url"),"page:about");
assert.equal(normalizeButtonLinkDraft("name+tag@example.com","email"),"mailto:name+tag@example.com");
assert.equal(normalizeButtonLinkDraft("not an email","email"),null);
assert.equal(normalizeButtonLinkDraft("+81 90 1234 5678","phone"),"tel:+81 90 1234 5678");
assert.equal(normalizeButtonLinkDraft("wrong","phone"),null);
assert.equal(normalizeButtonLinkDraft("","url"),"");
assert.equal(Object.keys(buttonLinkCopy).length,10);
for(const [locale,copy] of Object.entries(buttonLinkCopy))assert.equal(copy.length,22,locale);
// STEP 3: omitted icons preserve prior SSOT and rendering; only allowlisted glyphs survive.
const {BUTTON_ICONS,normalizeButtonIcon}=require("../src/components/parari/panels/button/buttonIcon.ts");
const {buttonIconCopy}=require("../src/components/parari/panels/button/buttonIconCopy.ts");
assert.equal(BUTTON_ICONS.length,14);
assert.equal(new Set(BUTTON_ICONS).size,14);
assert.equal(Object.keys(buttonIconCopy).length,10);
assert.deepEqual(Object.keys(buttonIconCopy).sort(),Object.keys(buttonDesignCopy).sort());
for(const [locale,copy] of Object.entries(buttonIconCopy)){
 assert.equal(copy[5].length,14,locale);
 assert.ok(copy.flat().every(Boolean),locale);
}
for(const icon of BUTTON_ICONS){
 for(const position of [undefined,"right"]){
  const iconRaw=serializeButtonPanel({...parse(targetRaw),icon,iconPosition:position});
  const parsed=parse(iconRaw);
  assert.equal(parsed.icon,icon);assert.equal(parsed.iconPosition,position);
  assert.equal(serializeButtonPanel(parsed),iconRaw);
  assert.equal(parsed.target,"same");assert.deepEqual(parsed.design,design);
  assert.equal(parsed.url,parse(targetRaw).url);assert.equal(parsed.label,parse(targetRaw).label);
  const iconMarkup=renderToStaticMarkup(React.createElement(ButtonPanelRenderer,{data:parsed,block:getBlock(iconRaw)}));
  const iconDoc=new JSDOM(iconMarkup).window.document;
  const anchor=iconDoc.querySelector("a"), glyph=anchor.querySelector("svg");
  assert.equal(anchor.textContent,"Go");assert.equal(anchor.target,"_self");
  assert.equal(glyph.getAttribute("data-button-icon"),icon);
  assert.equal(glyph.getAttribute("stroke"),"currentColor");
  assert.equal(glyph.getAttribute("aria-hidden"),"true");assert.equal(glyph.getAttribute("focusable"),"false");
  assert.equal(glyph.getAttribute("width"),"1em");assert.equal(glyph.getAttribute("height"),"1em");
  assert.equal(glyph.parentElement[position==="right"?"lastElementChild":"firstElementChild"],glyph);
  assert.ok(glyph.querySelector("path").getAttribute("d"));
 }
}
assert.equal(normalizeButtonIcon("<svg onload=evil>"),undefined);
assert.equal(serializeButtonPanel({...parse(targetRaw),icon:"evil",iconPosition:"right"}),targetRaw);
assert.equal(serializeButtonPanel(parse(targetRaw.replace(":center",":bicon-evil:biconpos-right:center"))),targetRaw);
assert.equal(serializeButtonPanel(parse(targetRaw.replace(":center",":biconpos-right:center"))),targetRaw);
assert.equal(parse(targetRaw.replace(":center",":bicon-download:biconpos-evil:center")).iconPosition,undefined);
assert.equal(new JSDOM(old).window.document.querySelector("svg"),null);
const iconRaw=serializeButtonPanel({...parse(targetRaw),icon:"download",iconPosition:"right"});
assert.match(iconRaw,/:btarget-same:bicon-download:biconpos-right:center/);
const iconSource="[PAGE] Link\n\n"+iconRaw;
for(const input of [iconSource,"[BOOK]\ntitle: Book\ncover: false\ntitlePage: false\ntoc: false\n\n"+iconSource]){
 const reader=compileReaderView(input,"icon-test");
 const blocks=Object.values(reader.blocksBySheetId).find(items=>items.some(b=>b.kind==="button"));
 assert.ok(blocks);
 const button=blocks.find(b=>b.kind==="button");
 assert.equal(button.icon,"download");assert.equal(button.iconPosition,"right");
 assert.deepEqual(button.design,design);assert.equal(button.target,"same");
 const html=renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks}));
 const anchor=new JSDOM(html).window.document.querySelector('a[href="https://example.com/go"]');
 const glyph=anchor.querySelector('svg[data-button-icon="download"]');
 assert.ok(glyph);assert.equal(glyph.parentElement.lastElementChild,glyph);
 assert.equal(anchor.textContent,"Go");assert.equal(anchor.target,"_self");
}
const uid="00000000-0000-4000-8000-000000000001";
const owned={id:"00000000-0000-4000-8000-000000000011",owner:uid,title:"Owned PAGE",content:"[PAGE] Example",visibility:"public",is_deleted:false,expires_at:null};
const ownedBook={...owned,id:"00000000-0000-4000-8000-000000000012",title:"Owned BOOK",content:"[BOOK] Example",visibility:"unlisted"};
const denied=[
 {...owned,id:"00000000-0000-4000-8000-000000000013",title:"PRIVATE",visibility:"private"},
 {...owned,id:"00000000-0000-4000-8000-000000000014",title:"OTHER",owner:"other"},
 {...owned,id:"00000000-0000-4000-8000-000000000015",title:"DELETED",is_deleted:true},
 {...owned,id:"00000000-0000-4000-8000-000000000016",title:"EXPIRED",expires_at:"2000-01-01T00:00:00Z"},
 {...owned,id:"00000000-0000-4000-8000-000000000017",title:"WEB",content:"[WEB] Website"},
 {...owned,id:"invalid",title:"BAD ID"},
];
assert.equal(buttonWorkChoice(owned,uid).kind,"PAGE");
assert.equal(buttonWorkChoice(ownedBook,uid).kind,"BOOK");
for(const row of denied)assert.equal(buttonWorkChoice(row,uid),null,row.title);
assert.equal(buttonWorkHref(ownedBook.id),"/p/"+ownedBook.id);
assert.equal(safeEpubLink(buttonWorkHref(ownedBook.id)),"https://www.parari.app/p/"+ownedBook.id);
assert.equal(buttonWorkHref("//example.com"),null);
const calls=[];
function mockPicker(rows=[owned,ownedBook,...denied],session={access_token:"author-fixture",user:{id:uid}}){
 return {auth:{getSession:async()=>({data:{session},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(table){
  calls.push(["from",table]);const q={};
  for(const method of ["select","eq","in","or","ilike","order"])q[method]=(...args)=>{calls.push([method,...args]);return q;};
  q.range=async(...args)=>{calls.push(["range",...args]);return {data:rows,error:null};};
  return q;
 }};
}
pickerClient=mockPicker();
async function main(){
 const dom=new JSDOM('<div id="root"></div>',{url:"https://button.test/?lang=ja",pretendToBeVisual:true});
 for(const key of ["window","document","HTMLElement","Event","KeyboardEvent","MouseEvent","HTMLInputElement","HTMLSelectElement","Node","Text","Element","MutationObserver","NodeFilter","DOMParser","Range","InputEvent"])global[key]=dom.window[key];
 global.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);global.requestAnimationFrame=dom.window.requestAnimationFrame.bind(dom.window);global.cancelAnimationFrame=dom.window.cancelAnimationFrame.bind(dom.window);global.ResizeObserver=class{observe(){}disconnect(){}};dom.window.ResizeObserver=global.ResizeObserver;dom.window.scrollTo=()=>{};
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
 assert.equal(document.querySelectorAll("select").length,2);
 const input=document.querySelector('input[placeholder="https://..."]');
 await React.act(async()=>input.focus());
 await React.act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"https://example.com/new");input.dispatchEvent(new Event("input",{bubbles:true}));});
 await React.act(async()=>input.blur());
 assert.equal(parse(saved).url,"https://example.com/new");assert.deepEqual(parse(saved).design,design);
 // URL change alone never fetches the catalog.
 assert.equal(calls.length,0);
 await change("開き方","same");
 assert.equal(parse(saved).target,"same");
 assert.deepEqual(parse(saved).design,design);
 const enter=async(value)=>{
  const field=[...document.querySelectorAll("input")].find(e=>["https://...","name@example.com","+81 90 1234 5678"].includes(e.placeholder));assert.ok(field);
  await React.act(async()=>field.focus());
  await React.act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(field,value);field.dispatchEvent(new Event("input",{bubbles:true}));});
  await React.act(async()=>field.blur());
 };
 await enter("javascript:alert(1)");
 assert.equal(parse(saved).url,"https://example.com/new");
 assert.ok(document.querySelector("[role=alert]"));
 await change("リンクの種類","email");
 // Changing the type without input must not clear the saved link.
 const emptyField=document.querySelector('input[placeholder="name@example.com"]');
 await React.act(async()=>emptyField.focus());await React.act(async()=>emptyField.blur());
 assert.equal(parse(saved).url,"https://example.com/new");
 await enter("name@example.com");assert.equal(parse(saved).url,"mailto:name@example.com");
 await change("リンクの種類","phone");await enter("+81 90 1234 5678");
 assert.equal(parse(saved).url,"tel:+81 90 1234 5678");
 assert.equal(parse(saved).target,"same");
 await click("自分の作品から選ぶ ▾");
 assert.ok(calls.some(c=>c[0]==="eq"&&c[1]==="owner"&&c[2]===uid));
 assert.ok(calls.some(c=>c[0]==="in"&&c[1]==="visibility"&&c[2].includes("unlisted")));
 assert.ok(calls.some(c=>c[0]==="range"&&c[1]===0&&c[2]===BUTTON_WORK_PAGE_SIZE-1));
 for(const row of denied)assert.ok(!document.body.textContent.includes(row.title),row.title);
 const ownedOption=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Owned BOOK"));
 assert.ok(ownedOption,"own unlisted BOOK is selectable");
 await React.act(async()=>ownedOption.click());
 assert.equal(parse(saved).url,"/p/"+ownedBook.id);
 assert.equal(parse(saved).target,"same");
 assert.deepEqual(parse(saved).design,design);
 assert.ok(document.querySelector('a[href="/p/'+ownedBook.id+'"]'));
 await change("開き方","new");
 assert.equal(parse(saved).target,undefined);
 // Actual BUTTON editor commits regular URL/label fields with the same design.
 assert.ok(!document.querySelector('section[aria-label="購読・購入ボタン"]'));
 assert.ok([...document.querySelectorAll("button")].some(b=>b.textContent==="PARARI登録"));
 const originalFetch=global.fetch,accessId="00000000-0000-4000-8000-000000000088";
 global.fetch=async(url,options)=>{
  assert.equal(url,"/api/works/access-link-choices?offset=0");assert.equal(options.headers.Authorization,"Bearer author-fixture");
  return {ok:true,json:async()=>({ok:true,choices:[{kind:"subscription",workId:owned.id,title:"Free detail"},{kind:"purchase",workId:ownedBook.id,title:"Paid detail",productId:accessId}],more:false})};
 };
 const beforeAccess=saved;
 await click("購読・購入ボタン ▾");
 assert.equal(document.querySelector('input[placeholder="https://..."]'),null);
 assert.ok(![...document.querySelectorAll("button")].some(b=>b.textContent.includes("自分の作品から選ぶ")));
 assert.equal(saved,beforeAccess);
 await click("Paid detail · 販売中");
 assert.equal(parse(saved).url,"/buy/"+accessId);assert.equal(parse(saved).label,"購入する");assert.equal(parse(saved).target,"same");
 assert.deepEqual(parse(saved).design,design);
 const paidSaved=saved,paidMarkup=renderToStaticMarkup(React.createElement(ButtonPanelRenderer,{data:parse(paidSaved),block:getBlock(paidSaved)}));
 assert.equal(new JSDOM(paidMarkup).window.document.querySelector("a").getAttribute("href"),"/buy/"+accessId);
 assert.equal(serializeButtonPanel(parse(paidSaved)),paidSaved);
 await click("購読・購入ボタン ▾");await click("Free detail · 購読者限定（無料）");
 assert.equal(parse(saved).url,"/join/work/"+owned.id+"?action=subscribe");assert.equal(parse(saved).label,"購読登録");
 await click("購読・購入ボタン ▾");assert.ok(![...document.querySelectorAll("button")].some(b=>b.textContent==="登録して続きを読む"));await click("Free detail · 購読者限定（無料）");assert.equal(parse(saved).url,"/join/work/"+owned.id+"?action=subscribe");
 assert.deepEqual(parse(saved).design,design);
 const freeSaved=saved;assert.equal(serializeButtonPanel(parse(freeSaved)),freeSaved);
 // Ordinary work selection still works on the same panel after either choice.
 await click("リンク ▾");await click("自分の作品から選ぶ ▾");const restoredOption=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("Owned BOOK"));await React.act(async()=>restoredOption.click());
 assert.equal(parse(saved).url,"/p/"+ownedBook.id);
 global.fetch=originalFetch;
 await click("デザイン ▾");
 await change("アイコン","download");
 assert.equal(parse(saved).icon,"download");
 assert.equal(parse(saved).iconPosition,undefined);
 const iconInput=document.querySelector('input[aria-label="ボタン文字"]');
 assert.equal(iconInput.parentElement.firstElementChild.getAttribute("data-button-icon"),"download");
 await change("アイコン位置","right");
 assert.equal(iconInput.parentElement.lastElementChild.getAttribute("data-button-icon"),"download");
 assert.equal(parse(saved).iconPosition,"right");
 assert.deepEqual(parse(saved).design,design);
 await click("青");
 assert.deepEqual(parse(saved).design,{shape:"square",height:"large",textSize:"small"});
 assert.equal(parse(saved).icon,"download");
 await click("追加設定を初期化");assert.equal(parse(saved).design,undefined);
 assert.equal(parse(saved).iconPosition,"right");
 await change("アイコン","");
 assert.equal(parse(saved).icon,undefined);assert.equal(parse(saved).iconPosition,undefined);
 assert.equal(iconInput.parentElement.querySelector("svg"),null);
 assert.equal(parse(saved).url,"/p/"+ownedBook.id);
 assert.equal(parse(saved).align,"center");assert.equal(parse(saved).width,"50");
 await React.act(async()=>view.unmount());
 for(const [locale,copy] of Object.entries(buttonDesignCopy)){
  dom.reconfigure({url:"https://button.test/?lang="+locale});
  const r=createRoot(document.getElementById("root"));
  await React.act(async()=>r.render(React.createElement(Harness)));
  await click(copy.design+" ▾");
  for(const label of [copy.background,copy.foreground,copy.border])assert.ok([...document.querySelectorAll("select")].some(s=>s.getAttribute("aria-label")===label));
  const icons=buttonIconCopy[locale];
  const iconSelect=[...document.querySelectorAll("select")].find(s=>s.closest("label")?.querySelector("span")?.textContent===icons[0]);
  assert.ok(iconSelect,locale);
  assert.equal(iconSelect.options.length,15);
  assert.deepEqual([...iconSelect.options].map(o=>o.textContent),[icons[1],...icons[5]]);
  await click(copy.link+" ▾");
  const links=buttonLinkCopy[locale];
  assert.ok([...document.querySelectorAll("select")].some(s=>s.closest("label")?.querySelector("span")?.textContent===links[4]));
  assert.ok([...document.querySelectorAll("button")].some(b=>b.textContent===links[7]+" ▾"));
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
 await change("アイコン","book");await change("アイコン位置","right");
 assert.equal(parse(saved).icon,"book");assert.equal(parse(saved).iconPosition,"right");
 assert.equal(parse(saved).design.shape,"rounded");
 assert.equal(parse(saved).design.background,"light-green");
 assert.match(saved,/pstyle.width=75/);
 assert.match(saved,/pstyle.radius=m/);
 assert.match(saved,/Before/);assert.match(saved,/After/);
 assert.equal(parse(saved).url,"https://example.com/go");
 await React.act(async()=>composer.unmount());
 // Direct insertion is separate from the ordinary panel menu in both
 // the classic and quiet Writing surfaces. Cancel/setup does not save a stub.
 const {accessButtonCopy}=require("../src/lib/parari/workAccess/buttonCopy.ts");
 const setupId="00000000-0000-4000-8000-000000000089";
 global.fetch=async(url,options)=>{
  if(!url.includes("access-link-choices"))return originalFetch(url,options);
  assert.equal(options.headers.Authorization,"Bearer author-fixture");
  return {ok:true,json:async()=>({ok:true,choices:[{kind:"purchase",workId:ownedBook.id,title:"Paid detail",productId:accessId},{kind:"subscription",workId:owned.id,title:"Free detail"}],setup:[{workId:setupId,title:"Private draft",subscription:true,purchase:true}],more:false})};
 };
 for(const focusWriting of [false,true]){
  saved=source;
  const root=createRoot(document.getElementById("root"));
  function InsertionHarness(){const [value,setValue]=React.useState(saved);return React.createElement(PagePanelComposer,{value,focusWriting,onChange:next=>{saved=next;setValue(next);}});}
  await React.act(async()=>root.render(React.createElement(InsertionHarness)));
  await click("パネルを追加");
  const choose=[...document.querySelectorAll("button")].find(b=>b.textContent.includes(accessButtonCopy.ja.choose)&&b.getAttribute("aria-expanded")!==null);
  assert.ok(choose,"dedicated access button insertion");
  await React.act(async()=>choose.click());
  assert.equal(saved,source,"opening picker must not change SSOT");
  assert.ok(document.querySelector('a[href="/my/works/'+setupId+'/subscription"]'));
  const option=[...document.querySelectorAll("button")].find(b=>b.textContent.includes(focusWriting?"Free detail":"Paid detail"));
  assert.ok(option);
  await React.act(async()=>{option.click();await new Promise(resolve=>setTimeout(resolve,60));});
  const buttons=parseBlocks(saved).filter(b=>b.kind==="panel"&&b.tag==="BUTTON");
  assert.equal(buttons.length,2);
  const added=buttons.map(b=>parseButtonPanel(b.raw,b)).find(b=>b.url===(focusWriting?"/join/work/"+owned.id+"?action=subscribe":"/buy/"+accessId));
  assert.ok(added,"selected access button is saved");
  assert.equal(added.target,"same");
  assert.match(saved,/Before/);assert.match(saved,/After/);
  assert.ok(saved.includes(withAttrs));assert.doesNotMatch(saved,/ACCESS_BUTTON/);
  await React.act(async()=>root.unmount());
 }
 global.fetch=originalFetch;
 const result=await loadButtonWorkChoices(mockPicker(),"a_b%",25);
 assert.equal(result.status,"ready");assert.equal(result.choices.length,2);
 assert.ok(calls.some(c=>c[0]==="ilike"&&c[1]==="title"));
 assert.ok(calls.some(c=>c[0]==="range"&&c[1]===25&&c[2]===49));
 const noSession=await loadButtonWorkChoices(mockPicker([],null),"",0);
 assert.equal(noSession.status,"login");

 console.log("BUTTON design: old SSOT, validated new choices, common panel styles, PAGE/BOOK reader projection, actual controls, URL preservation, reset, link targets, typed validation, lazy owner-scoped works, 14 icons, left/right placement, existing settings preservation and ten locales passed.");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
