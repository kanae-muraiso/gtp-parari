const assert=require("node:assert/strict");
require("./test-unified-viewer.cjs");
const Module=require("node:module");
const oldLoad=Module._load;
Module._load=function(name,...args){if(name==="server-only")return {};return oldLoad.call(this,name,...args);};
const {parseFortunePanel,serializeFortunePanel,createFortunePanel}=require("../src/components/parari/panels/fortune/fortuneSsot.ts");
const {parseBirth,zodiac,lifePath,calculate,periodStart,dayKey}=require("../src/components/parari/panels/fortune/fortuneEngine.ts");
const {fortuneText}=require("../src/components/parari/panels/fortune/fortuneCopy.ts");
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const a=parseFortunePanel(createFortunePanel()), b=parseFortunePanel(createFortunePanel());
assert.ok(a.id&&b.id&&a.id!==b.id);
const cfg={...a,title:"Test\n[PAGE] Test",periods:["day","week"]};
assert.deepEqual(parseFortunePanel(serializeFortunePanel(cfg)),cfg);
const raw="[PAGE] Test\n\n"+serializeFortunePanel(cfg)+"\n[T]\nEnd marker";
assert.equal(parseBlocks(raw).filter(b=>b.tag==="FORTUNE").length,1);
const view=compileReaderView(raw,"fortune-test");
assert.ok(view);
const {resolvePanelVisualStyle}=require("../src/lib/parari/ssot-v2/panelStyle.ts");
assert.equal(resolvePanelVisualStyle("FORTUNE").backgroundColor,"purple");
assert.equal(resolvePanelVisualStyle("FORTUNE","pstyle.backgroundColor=none").backgroundColor,"none");
assert.equal(resolvePanelVisualStyle("FORTUNE","pstyle.backgroundColor=blue").backgroundColor,"blue");
assert.equal(Object.values(view.blocksBySheetId).flat().find(b=>b.kind==="panel"&&b.tag==="FORTUNE").style.backgroundColor,"purple");
const blocks=Object.values(view.blocksBySheetId).flat();
assert.deepEqual(blocks.find(b=>b.kind==="panel"&&b.tag==="FORTUNE").data,cfg);
assert.ok(blocks.some(b=>b.kind==="text"&&b.text.includes("End marker")));
const birth=parseBirth("1990-03-21"), today=parseBirth("2026-12-08");
assert.equal(zodiac(birth),0);assert.equal(zodiac(parseBirth("1990-01-01")),9);assert.equal(lifePath(birth),7);
assert.equal(parseBirth("2025-02-29"),null);
assert.equal(dayKey(periodStart(today,"week")),"2026-12-07");
assert.equal(dayKey(periodStart(today,"month")),"2026-12-01");
for(const method of ["astrology","numerology","omikuji"]){
 const config={...a,method};
 for(const period of ["day","week","month"]){
  const r=calculate(config,birth,today,period,"test-seed");
  assert.ok(r);assert.deepEqual(r,calculate(config,birth,today,period,"test-seed"));
  assert.ok(fortuneText(config,r,"ja"));assert.ok(fortuneText(config,r,"en"));
 }
}
assert.equal(calculate(a,parseBirth("2099-01-01"),today,"day"),null);
assert.ok(calculate({...a,method:"omikuji"},null,today,"day","test"));
console.log("FORTUNE: codec, compiled reader, calendar, zodiac, numerology and deterministic output passed.");
