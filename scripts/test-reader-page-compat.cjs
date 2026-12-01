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
