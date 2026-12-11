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

const {fortuneCopy}=require("../src/components/parari/panels/fortune/fortuneCopy.ts");
const {UI_LOCALES}=require("../src/lib/parari/i18n/locale.ts");
const {extensionSetup}=require("../src/lib/parari/extensions/setup.ts");
const {extensionCatalog}=require("../src/lib/parari/extensions/catalog.ts");
const {translate}=require("../src/lib/parari/i18n/messages.ts");
assert.equal(extensionSetup.fortune.paid,false);
assert.equal(extensionCatalog.find(t=>t.id==="fortune").languages.length,10);
for(const {code} of UI_LOCALES){
 const c=fortuneCopy(code);assert.equal(c.methods.length,9);assert.equal(c.signs.length,12);assert.equal(c.labels.length,9);assert.equal(c.advice.length,6);
 for(let theme=0;theme<6;theme++)for(let variant=0;variant<4;variant++)assert.ok(fortuneText(a,{theme,variant},code));
 assert.ok(translate(code,"extensions.fortune.description"));
 if(code!=="en")assert.notEqual(c.disclaimer,fortuneCopy("en").disclaimer);
}
const og=require("../src/app/fortune/opengraph-image.tsx").default;
(async()=>{const bytes=Buffer.from(await og().arrayBuffer());assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");assert.equal(bytes.readUInt32BE(16),1200);assert.equal(bytes.readUInt32BE(20),630);console.log("FORTUNE: ten locales, extension catalog and PNG OGP passed.");})().catch(e=>{console.error(e);process.exitCode=1;});

const {FORTUNE_METHODS}=require("../src/components/parari/panels/fortune/fortuneSsot.ts");
const {tarotReading,compatibilityReading,hexagramNumber,hexagramNames,castIChing,readIChing}=require("../src/components/parari/panels/fortune/fortunePhase2Engine.ts");
const {phase2Copy}=require("../src/components/parari/panels/fortune/fortunePhase2Copy.ts");
assert.equal(FORTUNE_METHODS.length,9);
for(const method of FORTUNE_METHODS){
 const config={...a,method};assert.deepEqual(parseFortunePanel(serializeFortunePanel(config)),config);
 const reader=compileReaderView("[PAGE] Test\n\n"+serializeFortunePanel(config),"phase2");
 assert.equal(Object.values(reader.blocksBySheetId).flat().find(b=>b.tag==="FORTUNE").data.method,method);
}
for(let i=0;i<100;i++){
 const seed="tarot-"+i,cards=[0,1,2].map(j=>tarotReading(seed,j).card);
 assert.equal(new Set(cards).size,3);assert.ok(cards.every(c=>c>=0&&c<22));
 assert.deepEqual(tarotReading(seed,1),tarotReading(seed,1));
 const r=castIChing(seed);assert.equal(r.lines.length,6);assert.ok(r.lines.every(n=>n>=6&&n<=9));assert.deepEqual(r,castIChing(seed));
}
const all=new Set(Array.from({length:64},(_,i)=>hexagramNumber(Array.from({length:6},(_,j)=>i&(1<<j)?7:8))));
assert.equal(all.size,64);assert.equal(hexagramNames.length,64);
assert.equal(hexagramNumber([7,7,7,7,7,7]),1);assert.equal(hexagramNumber([8,8,8,8,8,8]),2);
assert.equal(hexagramNumber([7,9,8,7,6,8]),54);
assert.equal(readIChing([9,9,9,9,9,9],"x").relating,2);
const partner=parseBirth("1990-08-01"),match=compatibilityReading(birth,partner,today,a.id),reverse=compatibilityReading(partner,birth,today,a.id);
assert.equal(match.relation,0);assert.equal(match.relation,reverse.relation);assert.equal(match.variant,reverse.variant);
assert.equal(compatibilityReading(birth,parseBirth("2099-01-01"),today,a.id),null);
for(const {code} of UI_LOCALES){const c=phase2Copy(code);assert.equal(c.cards.length,22);assert.equal(c.keywords.length,22);assert.equal(c.labels.length,13);assert.equal(c.relations.length,3);}
console.log("FORTUNE phase 2: all nine SSOT methods, 22 cards, 64 hexagrams, symmetric compatibility and ten locales passed.");

const {fortuneParagraphs}=require("../src/components/parari/panels/fortune/fortuneCopy.ts");
const {richCopy,tarotImage}=require("../src/components/parari/panels/fortune/fortuneRichCopy.ts");
for(const {code} of UI_LOCALES){for(let theme=0;theme<6;theme++){const p=fortuneParagraphs(a,{theme,variant:0,start:""},code);assert.equal(p.length,3);assert.ok(p.every(s=>s.length>10));}assert.equal(richCopy(code).labels.length,4);}
const fs=require("node:fs");for(let i=0;i<22;i++){const buf=fs.readFileSync("public"+tarotImage(i));assert.equal(buf.subarray(0,2).toString("hex"),"ffd8");}for(const {code} of UI_LOCALES){assert.equal(richCopy(code).cards.length,22);assert.ok(richCopy(code).cards.every(note=>note.length>10));}
console.log("FORTUNE: detailed ten-language readings and 22 local tarot images passed.");

const {periodReading}=require("../src/components/parari/panels/fortune/fortuneCopy.ts");
for(const {code} of UI_LOCALES)for(const method of ["astrology","numerology"]){
 const config={...a,method};
 const periods=["day","week","month"];
 const readings=periods.map(period=>periodReading(config,calculate(config,birth,today,period),code,period));
 for(let i=0;i<3;i++){assert.equal(readings[i].length,3);assert.ok(readings[i].every(s=>s.label&&s.text.length>12));}
 for(let section=0;section<3;section++)assert.equal(new Set(readings.map(r=>r[section].text)).size,3,code+" "+method+" "+section);
}
assert.notEqual(calculate(a,birth,today,"day").theme,calculate(a,birth,parseBirth("2026-12-09"),"day").theme);
assert.deepEqual(calculate(a,birth,today,"week"),calculate(a,birth,parseBirth("2026-12-09"),"week"));
assert.deepEqual(calculate(a,birth,today,"month"),calculate(a,birth,parseBirth("2026-12-09"),"month"));
console.log("FORTUNE: all three reading sections differ across day, week, month in ten locales; period stability passed.");

const {nineStar,nineStarReading,fourPillars,fiveGrids,strokeElement}=require("../src/components/parari/panels/fortune/fortuneEasternEngine.ts");
const {easternCopy}=require("../src/components/parari/panels/fortune/fortuneEasternCopy.ts");
const {nameStrokes}=require("../src/components/parari/panels/fortune/fortuneNameStrokes.ts");
assert.equal(nineStar(parseBirth("2026-03-01")).star,1);
assert.equal(nineStar(parseBirth("2026-01-01")).star,2);
assert.equal(nineStar(parseBirth("2025-03-01")).star,2);
const fp=fourPillars(parseBirth("2000-01-07"),720,540);
assert.deepEqual(fp.pillars.map(p=>p.text),["己卯","丁丑","甲子","庚午"]);
assert.deepEqual(fourPillars(parseBirth("1990-01-15"),720,540).pillars.map(p=>p.text),["己巳","丁丑","庚辰","壬午"]);
assert.equal(fourPillars(parseBirth("2026-02-03"),null,540).pillars[0].text,"乙巳");
assert.equal(fourPillars(parseBirth("2026-02-05"),null,540).pillars[0].text,"丙午");
assert.equal(fourPillars(parseBirth("2000-01-07"),null,540).pillars[3],null);
assert.equal(fourPillars(parseBirth("2000-01-07"),1440,540),null);
assert.deepEqual(fiveGrids([3,5],[4,9]),[8,9,13,12,21]);
assert.deepEqual(fiveGrids([3],[4]),[4,7,5,2,7]);
assert.equal(fiveGrids([0],[4]),null);assert.equal(fiveGrids([3],[]),null);
assert.equal(strokeElement(10),4);assert.equal(strokeElement(11),0);
assert.ok(Object.keys(nameStrokes).length>=2100);assert.equal(nameStrokes["山"],3);assert.equal(nameStrokes["田"],5);
for(const {code} of UI_LOCALES){const p=easternCopy(code);assert.equal(p.methods.length,3);assert.equal(p.labels.length,24);assert.equal(p.stars.length,9);assert.equal(p.notes.length,5);const readings=["day","week","month"].map(period=>periodReading({...a,method:"nine-star"},nineStarReading(birth,today,period,a.id),code,period));assert.equal(new Set(readings.map(r=>r[0].text)).size,3);}
console.log("FORTUNE phase 3: nine-star calendar, four pillars, editable five grids, stroke data and ten languages passed.");
