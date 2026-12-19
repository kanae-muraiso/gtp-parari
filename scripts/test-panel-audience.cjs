// Actual parser, authoring helpers, and reader projection, synthetic source only.
const assert=require("node:assert/strict");
const Module=require("node:module");
require("./test-unified-viewer.cjs");
const old=Module._load;Module._load=function(name,...args){return name==="server-only"?{}:old.call(this,name,...args);};
const {filterPanelAudience}=require("../src/lib/parari/reader/filterPanelAudience.ts");
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {readPanelAudience,applyPanelAudienceToRaw,inheritPanelAudience,supportsPanelAudience}=require("../src/lib/parari/ssot-v2/panelAudience.ts");
const {joinAdjacentEditorTextPanels}=require("../src/lib/parari/ssot-v2/editorTextPanels.ts");
const {buildPublicWorkMetadata}=require("../src/lib/parari/metadata/publicWorkMetadata.ts");
const {buildPublicReadableText}=require("../src/lib/parari/seo/publicReadableText.ts");
const source=["[PAGE]","title: Normal PAGE","[TOC:thumbnail]","[T]","## PUBLIC_TEXT","[T audience=subscriber]","## SUB_TEXT","[ARTICLE audience=paid] PAID_TITLE","[T]","PAID_BODY","[IMAGE] https://example.test/PAID_IMAGE.jpg","[TABLE]\ncaption: PAID_TABLE\nheader: true\n|H|\n|PAID_CELL|\n[/TABLE]","[VIDEO] https://example.test/PAID_VIDEO.mp4","[/ARTICLE]","[ARTICLE] PUBLIC_TITLE","[T audience=paid]","NESTED_PAID","[IMAGE audience=subscriber] https://example.test/SUB_IMAGE.jpg","[T]","PUBLIC_BODY","[/ARTICLE]","[T]","AFTER"].join("\n\n");
const original=source;
for(const [role,show,hide] of [
 ["public",["PUBLIC_TEXT","PUBLIC_TITLE","PUBLIC_BODY","AFTER"],["SUB_TEXT","PAID_TITLE","PAID_BODY","NESTED_PAID","PAID_IMAGE","SUB_IMAGE","PAID_TABLE","PAID_CELL","PAID_VIDEO"]],
 ["subscriber",["PUBLIC_TEXT","SUB_TEXT","PUBLIC_TITLE","PUBLIC_BODY","SUB_IMAGE","AFTER"],["PAID_TITLE","PAID_BODY","NESTED_PAID","PAID_IMAGE","PAID_TABLE","PAID_CELL","PAID_VIDEO"]],
 ["paid",["PUBLIC_TEXT","SUB_TEXT","PAID_TITLE","PAID_BODY","NESTED_PAID","PAID_IMAGE","SUB_IMAGE","AFTER","PAID_TABLE","PAID_CELL","PAID_VIDEO"],[]],
 ["owner",["PUBLIC_TEXT","SUB_TEXT","PAID_TITLE","PAID_BODY","NESTED_PAID","PAID_IMAGE","SUB_IMAGE","AFTER","PAID_TABLE","PAID_CELL","PAID_VIDEO"],[]],
]){
 const filtered=filterPanelAudience(source,role);
 const reader=compileReaderView(filtered,"test");
 assert.ok(reader,role);
 const payload=JSON.stringify(reader);
 for(const term of show)assert.ok(payload.includes(term),role+" missing "+term+" "+filtered);
 for(const term of hide)assert.ok(!payload.includes(term),role+" disclosed "+term+" "+payload);
 assert.ok(!payload.includes("audience="));assert.equal(source,original);
}
assert.equal(filterPanelAudience("[PAGE]\ntitle: Old\n\n[IMAGE] https://example.test/old.jpg\nOld body"),"[PAGE]\ntitle: Old\n\n[IMAGE] https://example.test/old.jpg\nOld body");
assert.equal(readPanelAudience("pstyle.gap=zero audience=paid"),"paid");
assert.equal(readPanelAudience("audience=paid audience=public"),"invalid");
assert.doesNotMatch(JSON.stringify(compileReaderView("[PAGE]\ntitle: Test\n\n[T audience=unsupported]\nINVALID_SECRET","id")),/INVALID_SECRET/);
assert.doesNotMatch(JSON.stringify(buildPublicWorkMetadata({content:source,url:"https://example.test"})),/PAID_|SUB_/);
assert.doesNotMatch(JSON.stringify(buildPublicReadableText(source,"test")),/PAID_|SUB_/);
const blocks=parseBlocks(source);assert.deepEqual(blocks.filter(supportsPanelAudience).map(b=>b.tag),["ARTICLE","ARTICLE"]);assert.ok(supportsPanelAudience(parseBlocks("[SUBSCRIBE]\n[/SUBSCRIBE]")[0]));assert.match(serializeBlocks(blocks),/\[T audience=subscriber\]/);
assert.equal(joinAdjacentEditorTextPanels(source,blocks.find(b=>b.kind==="text"&&b.raw.includes("PUBLIC_TEXT")),blocks.find(b=>b.kind==="text"&&b.raw.includes("SUB_TEXT"))),null);
assert.equal(applyPanelAudienceToRaw("[BUTTON:red pstyle.gap=zero] Label | https://example.test","paid"),"[BUTTON:red pstyle.gap=zero audience=paid] Label | https://example.test");
assert.match(serializeBlocks([inheritPanelAudience(parseBlocks("[T]\nTEXT")[0],"subscriber")]),/\[T audience=subscriber\]/);
const carousel="[CAROUSEL]\n[CARD]\n[T audience=paid]\nHIDDEN_CARD\n[/CARD]\n[CARD]\n[T]\nVISIBLE_CARD\n[/CARD]\n[/CAROUSEL]";
assert.doesNotMatch(JSON.stringify(compileReaderView(carousel,"test")),/HIDDEN_CARD/);
assert.match(JSON.stringify(compileReaderView(carousel,"test")),/VISIBLE_CARD/);
assert.doesNotMatch(JSON.stringify(compileReaderView("[ARTICLE audience=paid] secret\n[T]\nMALFORMED_SECRET","test")),/MALFORMED_SECRET/);
console.log("Panel audience: parser, text joins, nested ARTICLE/CAROUSEL, reader payload, metadata and SEO PASS");
