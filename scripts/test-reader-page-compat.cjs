// 2026-12-01 JST — Real compiler + shared PAGE/TEXT renderers; no live DB.
const assert = require("node:assert/strict");
const Module = require("node:module");
const React = require("react");
const {renderToStaticMarkup} = require("react-dom/server");
const {JSDOM} = require("jsdom");
require("./test-unified-viewer.cjs");
const load = Module._load;
Module._load = function(name, ...args) {
  if (name === "server-only") return {};
  return load.call(this, name, ...args);
};
const {compileReaderView} = require("../src/lib/parari/reader/compileReaderView.ts");
const {ParariViewer} = require("../src/components/parari/viewer-v2/ParariViewer.tsx");
const fixture = (extra = "") => [
  "[PAGE pstyle.width=75 pstyle.border=thin pstyle.borderColor=blue pstyle.backgroundColor=yellow pstyle.radius=m pstyle.padding=s pstyle.gap=l pstyle.lineHeight=2 pstyle.paragraphGap=1] 遠足",
  "title: 遠足", "subtitle: テスト副題",
  "mainImage: https://example.com/fixture.jpg", "titleAlign: right",
  "mainImageWidth: 50", "mainImageOrder: imageFirst", "visibility: unlisted", "workType: page",
  extra, "privateEditorMetadata: NEVER_SEND_THIS_FIELD",
  "", "[T pstyle.width=90 pstyle.lineHeight=1.5 pstyle.paragraphGap=0.5 pstyle.gap=zero]",
  "テスト本文です。", "", "次の段落。"
].filter((line,index)=>line!=="" || index>10).join("\n");
for (const source of [fixture(), fixture("showTitle: false")]) {
  const compiled = compileReaderView(source, "synthetic-page");
  assert.ok(compiled, "real compiler must succeed");
  const blocks = compiled.blocksBySheetId["reader-page-1"];
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].kind, "pageInfo");
  assert.equal(blocks[0].data.title, "遠足");
  assert.equal(blocks[0].data.mainImage, "https://example.com/fixture.jpg");
  assert.equal(blocks[0].data.mainImageOrder, "imageFirst");
  assert.equal(blocks[0].data.titleAlign, "right");
  assert.equal(blocks[0].style.width, "75");
  assert.equal(blocks[1].kind, "text");
  assert.equal(blocks[1].style.lineHeight, "1.5");
  assert.equal(blocks[1].style.paragraphGap, "0.5");
  const serialized = JSON.stringify(compiled);
  assert.doesNotMatch(serialized, /\[PAGE|\[T|pstyle\.|NEVER_SEND_THIS_FIELD|privateEditorMetadata/);
  assert.ok(compiled.document.book.sheets.every(sheet => sheet.bodySsot === ""));
  const old = new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:source,workId:"synthetic-page"}))).window.document;
  const current = new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:compiled,workId:"synthetic-page"}))).window.document;
  for (const doc of [old,current]) {
    assert.equal(doc.querySelector("h2.text-2xl")?.textContent,source.includes("showTitle: false")?undefined:"遠足");
    assert.ok(doc.querySelector('img[src="https://example.com/fixture.jpg"]'));
    assert.ok(doc.body.textContent.includes("テスト本文です。"));
    assert.ok(doc.body.textContent.includes("次の段落。"));
  }
  const oldImage = old.querySelector('img[src="https://example.com/fixture.jpg"]');
  const image = current.querySelector('img[src="https://example.com/fixture.jpg"]');
  assert.equal(image.closest("header").outerHTML,oldImage.closest("header").outerHTML);
  assert.equal(image.closest("header").parentElement.className,oldImage.closest("header").parentElement.className);
  const text = current.querySelector("[data-parari-text-block]");
  const oldText = old.querySelector("[data-parari-text-block]");
  assert.equal(text.parentElement.className,oldText.parentElement.className);
  assert.equal(text.parentElement.getAttribute("style"),oldText.parentElement.getAttribute("style"));
}
const legacy = compileReaderView("[PAGE] 旧タイトル\n\n[T]\n旧本文", "legacy");
assert.equal(legacy.blocksBySheetId["reader-page-1"][0].data.title, "旧タイトル");
const unsafe = compileReaderView("[PAGE]\ntitle: 安全\nmainImage: javascript:alert(1)\n\n[T]\n本文", "unsafe");
assert.equal(unsafe.blocksBySheetId["reader-page-1"][0].data.mainImage, "");
console.log("PASS: real PAGE/TEXT compiler, shared renderer, visual attributes and no raw SSOT");

const basic = [
  fixture(),
  "",
  "[IMAGE pstyle.width=75 pstyle.border=thin] https://example.com/extra.jpg",
  "[IMAGE_WIDTH] 90", "[CAPTION] キャプション", "[LINK] https://example.com/target",
  "[PANEL_GAP] zero", "",
  "[BUTTON:red:right pstyle.width=50 pstyle.gap=zero] 開く | https://example.com/go",
  "",
  "[TABLE pstyle.width=100 pstyle.radius=m]",
  "caption: 表の説明","header: true","|列A|列B|","|セルA|セルB|","[/TABLE]"
].join("\n");
const basicCompiled = compileReaderView(basic, "basic");
assert.ok(basicCompiled);
const basicBlocks = basicCompiled.blocksBySheetId["reader-page-1"];
const imageBlock = basicBlocks.find(b=>b.kind==="image");
assert.equal(imageBlock.src,"https://example.com/extra.jpg");
assert.equal(imageBlock.imageWidth,"90");
assert.equal(imageBlock.link,"https://example.com/target");
assert.equal(imageBlock.gap,"zero");
const buttonBlock = basicBlocks.find(b=>b.kind==="button");
assert.equal(buttonBlock.variant,"red");
assert.equal(buttonBlock.align,"right");
assert.equal(buttonBlock.style.width,"50");
const tableBlock = basicBlocks.find(b=>b.kind==="table");
assert.deepEqual(tableBlock.rows,[["列A","列B"],["セルA","セルB"]]);
assert.equal(tableBlock.style.radius,"m");
assert.doesNotMatch(JSON.stringify(basicCompiled), /\[(PAGE|T|IMAGE|BUTTON|TABLE)|pstyle\.|NEVER_SEND_THIS_FIELD/);
const beforeBasic = new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:basic,workId:"basic"}))).window.document;
const afterBasic = new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:basicCompiled,workId:"basic"}))).window.document;
for(const selector of ['figure:has(img[src="https://example.com/extra.jpg"])','div.my-4:has(a[href="https://example.com/go"])','[role="region"]:has(table)']){
  const before=beforeBasic.querySelector(selector),after=afterBasic.querySelector(selector);
  assert.ok(before && after,selector);
  assert.equal(after.outerHTML,before.outerHTML,selector+" uses original Renderer");
  assert.equal(after.parentElement.className,before.parentElement.className,selector+" frame classes");
  assert.equal(after.parentElement.getAttribute("style"),before.parentElement.getAttribute("style"),selector+" frame CSS variables");
}
const unsafeBasic = compileReaderView("[PAGE] Test\n\n[IMAGE]\nurl: javascript:alert(1)\nlink: javascript:alert(2)\n\n[BUTTON] Go | javascript:alert(3)", "unsafe-basic");
assert.ok(unsafeBasic);
assert.equal(unsafeBasic.blocksBySheetId["reader-page-1"].find(b=>b.kind==="image").src,"");
assert.equal(unsafeBasic.blocksBySheetId["reader-page-1"].find(b=>b.kind==="image").link,"");
assert.equal(unsafeBasic.blocksBySheetId["reader-page-1"].find(b=>b.kind==="button").url,"");
console.log("PASS: original IMAGE/BUTTON/TABLE components, projected layout fields and unsafe URL rejection");
