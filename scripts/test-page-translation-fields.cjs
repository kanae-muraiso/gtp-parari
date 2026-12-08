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

const {buildSavedPageTranslationManifest}=require("../src/lib/parari/i18n/buildSavedPageTranslationManifest.ts");
const work={id:"test",created_at:"2026-12-08T00:00:00+09:00",is_deleted:false,content:"[PAGE]\ntitle: 日本語\nmultilingual: true\nsourceLocale: ja\n\n[T]\n本文です。"};
const manifestResult=buildSavedPageTranslationManifest(work);
assert.equal(manifestResult.ok,true);
assert.equal(manifestResult.manifest.sourceLocale,"ja");
assert.match(manifestResult.manifest.sourceRevision,/^[a-f0-9]{64}$/);
assert.equal(manifestResult.deferred.length,0);
assert.ok(manifestResult.manifest.fields.some(f=>f.text==="本文です。"));
assert.doesNotMatch(JSON.stringify(manifestResult.manifest.fields),/multilingual|sourceLocale|\[PAGE\]/);
assert.deepEqual(buildSavedPageTranslationManifest(work),manifestResult);
const edited=buildSavedPageTranslationManifest({...work,content:work.content.replace("本文です。","変更しました。")});
assert.ok(edited.ok);
assert.notEqual(edited.manifest.sourceRevision,manifestResult.manifest.sourceRevision);
for(const bad of [
 {...work,created_at:"2026-12-07T00:00:00+09:00"},
 {...work,is_deleted:true},
 {...work,content:work.content.replace("multilingual: true","multilingual: false")},
 {...work,content:work.content.replace("sourceLocale: ja","sourceLocale: xx")},
 {...work,content:work.content+"\n\n[PAGE] second\n\n[T]\nbody"},
 {...work,content:"[BOOK]\ntitle: Book\n\n"+work.content}
]) assert.equal(buildSavedPageTranslationManifest(bad).ok,false);
const richWork=buildSavedPageTranslationManifest({...work,content:work.content+"\n\n[[参照]](https://example.com/protected)"});
assert.ok(richWork.ok&&richWork.deferred.length>0);
const route=require("node:fs").readFileSync("src/app/api/works/page-translations/route.ts","utf8");
assert.match(route,/auth\.getUser\(token\)/);
assert.match(route,/\.eq\("id",pageId\)\.eq\("owner",userId\)/);
assert.match(route,/\.eq\("status","draft"\)\.eq\("row_version",expected\)/);
assert.match(route,/current\.built\.manifest\.sourceRevision!==manifest\.sourceRevision/);
assert.match(route,/deferred\.length \|\| !manifest\.fields\.length/);
assert.match(route,/private, no-store/);
console.log("PASS: saved source manifests, opt-in, source revision, and draft API wiring.");
