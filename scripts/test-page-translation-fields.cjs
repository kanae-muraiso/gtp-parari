// Exercise the actual reader compiler, not hand-built mock panel shapes.
const assert=require("node:assert/strict");
const Module=require("node:module");
require("./test-unified-viewer.cjs");
const load=Module._load;
Module._load=function(name,...args){if(name==="server-only")return {};return load.call(this,name,...args);};
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {getRegisteredPanelTags}=require("../src/components/parari/panels/registry.ts");
const {collectPageTranslationFields,PAGE_TRANSLATION_PANEL_POLICY}=require("../src/lib/parari/i18n/pageTranslationFields.ts");
assert.deepEqual(Object.keys(PAGE_TRANSLATION_PANEL_POLICY).sort(),[...getRegisteredPanelTags(),"T","TOC"].sort());
const ssot=[
 "[PAGE]","title: 日本語タイトル","subtitle: 副題","mainImage: https://example.com/cover.jpg","privateEditorMetadata: NEVER_SEND",
 "",
 "[T]","## 見出し","","本文です。","","[[参照先]](https://example.com/protected)","",
 "[BUTTON:red:right pstyle.width=50] 詳しくはこちら | https://example.com/button","",
 "[IMAGE] https://example.com/image.jpg","[CAPTION] 写真説明","",
 "[TABLE]","caption: 表の説明","header: true","|名前|数量|","|りんご|123|","[/TABLE]","",
 "[NOTICE:danger] 注意","**重要**","",
 "[LINKS:danger] 公式 | https://example.com/official","",
 "[QA:select]","[Q] 質問","[A]","*正答","誤答","[ANS] 正答","",
 "[FORM id=\"12345678-1234-4234-8234-123456789abc\"]","",
 "[FORTUNE]",'config: {"id":"fixture-fortune","method":"astrology","title":"今日の運勢","style":"gentle","periods":["day","week","month"]}',"[/FORTUNE]","",
 "[T]","最後の文章"
].join("\n");
const reader=compileReaderView(ssot,"test");
assert.ok(reader);
const before=JSON.stringify(reader);
const result=collectPageTranslationFields(reader);
assert.ok(result);
const texts=result.fields.map(f=>f.text);
for(const value of ["日本語タイトル","副題","見出し","本文です。","詳しくはこちら","写真説明","表の説明","名前","数量","りんご","注意","重要","公式","今日の運勢","最後の文章"])assert.ok(texts.includes(value),"missing "+value);
assert.doesNotMatch(JSON.stringify(result),/https:|NEVER_SEND|fixture-fortune|astrology|pstyle|12345678|正答|誤答|123/);
assert.ok(result.deferred.some(f=>f.reason==="inline-grammar"));
assert.ok(result.deferred.some(f=>f.reason==="special-panel"));
assert.ok(result.deferred.some(f=>f.reason==="external-reference"));
assert.equal(new Set(result.fields.map(f=>f.id)).size,result.fields.length);
assert.equal(JSON.stringify(reader),before,"extraction must not mutate original");
assert.deepEqual(collectPageTranslationFields(reader),result);
assert.equal(collectPageTranslationFields(compileReaderView("[BOOK]\ntitle: Book\n\n[PAGE] Test\n\n[T]\nText","book")),null);
console.log("PASS: real SSOT compilation, explicit language fields, registry coverage, no protected fields and deferred panel report.");
