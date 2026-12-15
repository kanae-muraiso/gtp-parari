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
    const canvas=doc.querySelector("[data-parari-viewer]");
    assert.ok(canvas?.classList.contains("bg-white")&&!canvas.classList.contains("bg-neutral-50"),"PAGE reading canvas defaults to white");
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

const richSource = [
  "[PAGE] Rich UI test", "",
  "[NOTICE:danger pstyle.width=75 pstyle.border=thin pstyle.borderColor=red] 注意",
  "**重要**な説明と [参照](https://example.com/ref)", "",
  "[LIST:success pstyle.padding=m] 持ち物",
  "[ITEM]", "**水筒**", "[ITEM]", "帽子", "",
  "[ACCORDION:success/warning pstyle.radius=l] 詳細を読む",
  "**開いた説明**", "",
  "[LINKS:danger pstyle.width=50] 公式 | https://example.com/official",
  "補足 | https://example.com/extra", "",
  "[T]", "後続の本文"
].join("\n");
const richCompiled = compileReaderView(richSource, "rich-ui");
assert.ok(richCompiled);
const richBlocks = richCompiled.blocksBySheetId["reader-page-1"].filter(b=>b.kind==="legacyUi");
assert.deepEqual(richBlocks.map(b=>b.tag),["NOTICE","LIST","ACCORDION","LINKS"]);
assert.equal(richBlocks[0].style.width,"75");
assert.equal(richBlocks[1].blocks[0].items.length,2);
assert.equal(richBlocks[2].blocks[0].headerVariant,"success");
assert.equal(richBlocks[2].blocks[0].bodyVariant,"warning");
assert.equal(richBlocks[3].blocks[0].variant,"danger");
assert.doesNotMatch(JSON.stringify(richCompiled), /\[(NOTICE|LIST|ACCORDION|LINKS|ITEM|PAGE|T)[\s:\]]|pstyle\./);
const oldRich = new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:richSource,workId:"rich-ui"}))).window.document;
const newRich = new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:richCompiled,workId:"rich-ui"}))).window.document;
for(const doc of [oldRich,newRich]){
  assert.ok([...doc.querySelectorAll("strong")].some(el=>el.textContent==="重要"));
  assert.ok([...doc.querySelectorAll("strong")].some(el=>el.textContent==="水筒"));
  assert.ok(doc.querySelector('a[href="https://example.com/official"]').className.includes("border-red-300"));
  const btn=[...doc.querySelectorAll("button")].find(el=>el.textContent.includes("詳細を読む"));
  assert.ok(btn && btn.className.includes("bg-green-50"));
  assert.ok(!doc.body.textContent.includes("開いた説明"));
  assert.ok(doc.body.textContent.includes("後続の本文"));
}
for(const needle of ["注意","持ち物","詳細を読む","公式"]){
  function frame(doc){
    const el=[...doc.querySelectorAll("div,button,a")].find(e=>e.textContent===needle || (e.tagName==="BUTTON" && e.textContent.startsWith(needle)));
    return el?.closest(".space-y-3")?.parentElement;
  }
  const oldFrame=frame(oldRich),newFrame=frame(newRich);
  assert.ok(oldFrame && newFrame,needle);
  assert.equal(newFrame.outerHTML,oldFrame.outerHTML,needle+" original renderer/frame");
}
const itemSyntax = compileReaderView("[PAGE] Test\n\n[LIST] Items\n{ITEM} first\n[ITEM] second\n\n[T]\nbody","items");
const listDoc=itemSyntax.blocksBySheetId["reader-page-1"].find(b=>b.kind==="legacyUi").blocks[0];
assert.equal(listDoc.items.length,2);
assert.doesNotMatch(JSON.stringify(listDoc), /\[ITEM\]|\{ITEM\}/);
const badLinks=compileReaderView("[PAGE] Test\n\n[LINKS] unsafe | javascript:alert(1)\n\n[T]\nbody","bad-links");
assert.equal(badLinks.blocksBySheetId["reader-page-1"].find(b=>b.kind==="legacyUi").blocks[0].items[0].url,"");
console.log("PASS: NOTICE/LIST/ACCORDION/LINKS shared rich rendering, variants, list markers and safe links");

const styledMedia = [
  "[PAGE] Media test", "",
  "[VIDEO pstyle.width=75 pstyle.radius=l] https://example.com/clip.mp4",
  "[TITLE] 動画", "[POSTER] https://example.com/poster.jpg", "[VIDEO_WIDTH] 80",
  "[ASPECT] 4:3", "[LOOP] true", "[MUTED] true", "[CAPTION] 動画説明", "[PANEL_GAP] zero", "",
  "[AUDIO pstyle.width=90 pstyle.gap=s] https://example.com/sound.mp3",
  "[TITLE] 音声", "[AUDIO_WIDTH] 70", "[CAPTION] 音声説明", "",
  "[YOUTUBE pstyle.width=50] https://www.youtube.com/watch?v=abcDEF12345",
  "[TITLE] 埋め込み動画", "[YOUTUBE_WIDTH] 60", "[ASPECT] 16:9", "[CAPTION] YouTube説明", "",
  "[INSTAGRAM pstyle.width=75] https://www.instagram.com/p/Example123/",
  "[TITLE] Instagram", "[INSTAGRAM_MODE] thumbnail", "[INSTAGRAM_WIDTH] 80",
  "[THUMBNAIL] https://example.com/insta.jpg", "[CAPTION] 投稿説明", "",
  "[MENU:white:full pstyle.width=90 pstyle.gap=zero] メニュー | /test",
  "", "[T]", "後続の文章"
].join("\n");
const mediaCompiled=compileReaderView(styledMedia,"media");
assert.ok(mediaCompiled);
const mediaBlocks=mediaCompiled.blocksBySheetId["reader-page-1"].filter(b=>b.kind==="panel");
assert.deepEqual(mediaBlocks.map(b=>b.tag),["VIDEO","AUDIO","YOUTUBE","INSTAGRAM","MENU"]);
assert.equal(mediaBlocks[0].data.url,"https://example.com/clip.mp4");
assert.equal(mediaBlocks[0].data.videoWidth,"80");
assert.equal(mediaBlocks[0].data.aspect,"4:3");
assert.equal(mediaBlocks[0].data.loop,true);
assert.equal(mediaBlocks[0].data.muted,true);
assert.equal(mediaBlocks[0].gap,"zero");
assert.equal(mediaBlocks[1].data.audioWidth,"70");
assert.equal(mediaBlocks[2].data.youtubeWidth,"60");
assert.equal(mediaBlocks[3].data.displayMode,"thumbnail");
assert.equal(mediaBlocks[3].data.instagramWidth,"80");
assert.equal(mediaBlocks[4].data.variant,"white");
assert.equal(mediaBlocks[4].data.width,"full");
assert.equal(mediaBlocks[4].data.items[0].label,"メニュー");
assert.doesNotMatch(JSON.stringify(mediaCompiled), /\[(PAGE|VIDEO|AUDIO|YOUTUBE|INSTAGRAM|MENU|TITLE|CAPTION|PANEL_GAP)[\s:\]]|pstyle\./);
const oldMedia=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:styledMedia,workId:"media"}))).window.document;
const newMedia=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:mediaCompiled,workId:"media"}))).window.document;
for(const selector of ['video[src="https://example.com/clip.mp4"]','audio[src="https://example.com/sound.mp3"]','iframe[src="https://www.youtube.com/embed/abcDEF12345"]','img[src="https://example.com/insta.jpg"]','nav:has(a[href="/test"])']){
  const before=oldMedia.querySelector(selector),after=newMedia.querySelector(selector);
  assert.ok(before&&after,selector);
  assert.equal(after.outerHTML,before.outerHTML,selector+" content");
  const beforeFrame=before.closest('[style*="--parari-line-height"]'),afterFrame=after.closest('[style*="--parari-line-height"]');
  assert.ok(beforeFrame&&afterFrame,selector+" frame");
  assert.equal(afterFrame.className,beforeFrame.className,selector+" frame classes");
  assert.equal(afterFrame.getAttribute("style"),beforeFrame.getAttribute("style"),selector+" frame CSS");
}
assert.ok(newMedia.body.textContent.includes("後続の文章"));
const testId="12345678-1234-1234-1234-123456789abc";
const featureSource=[
 "[PAGE] Feature parser", "",
 "[APPLICATION id: "+testId+" pstyle.width=75]",
 "[CALENDAR id: "+testId+" pstyle.width=90]",
 '[FORM id="'+testId+'" pstyle.width=50]',
 '[MEMBERSHIP id="'+testId+'" pstyle.gap=s]',
 "", "[T]", "本文"
].join("\n");
const feature=compileReaderView(featureSource,"features");
assert.ok(feature);
const featureBlocks=feature.blocksBySheetId["reader-page-1"].filter(b=>b.kind==="panel");
assert.deepEqual(featureBlocks.map(b=>b.tag),["APPLICATION","CALENDAR","FORM","MEMBERSHIP"]);
assert.equal(featureBlocks[0].data.applicationId,testId);
assert.equal(featureBlocks[1].data.calendarItemId,testId);
assert.equal(featureBlocks[2].data.formId,testId);
assert.equal(featureBlocks[3].data.recruitmentId,testId);
assert.equal(featureBlocks[0].style.width,"75");
assert.equal(featureBlocks[3].style.gap,"s");
assert.doesNotMatch(JSON.stringify(feature),/\[(APPLICATION|CALENDAR|FORM|MEMBERSHIP)[\s:\]]|pstyle\./);
const carSource=["[PAGE] Cards","","[CAROUSEL pstyle.width=90 pstyle.gap=zero]","[CARD]","[T]","カード1","[/CARD]","[CARD]","[T]","カード2","[/CARD]","[/CAROUSEL]","","[T]","後続の本文"].join("\n");
const carCompiled=compileReaderView(carSource,"carousel");
const carBlock=carCompiled.blocksBySheetId["reader-page-1"].find(b=>b.kind==="carousel");
assert.equal(carBlock.cards.length,2);
assert.equal(carBlock.style.width,"90");
assert.doesNotMatch(JSON.stringify(carCompiled),/\[(CAROUSEL|CARD|T)[\s:\]]|pstyle\./);
const oldCar=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:carSource,workId:"carousel"}))).window.document;
const newCar=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:carCompiled,workId:"carousel"}))).window.document;
assert.deepEqual([...newCar.querySelectorAll("article")].map(x=>x.textContent),[...oldCar.querySelectorAll("article")].map(x=>x.textContent));
assert.equal(newCar.querySelector(".snap-x").closest('[style*="--parari-line-height"]').className,oldCar.querySelector(".snap-x").closest('[style*="--parari-line-height"]').className);
console.log("PASS: styled VIDEO/AUDIO/YOUTUBE/INSTAGRAM/MENU, feature IDs and shared CAROUSEL display/frame");

// Existing BOOK copies sometimes had originPageId after the PAGE separator.
const {withDerivedPageOrigin}=require("../src/lib/parari/page/lineage.ts");
const lineageId="11111111-1111-4111-8111-111111111111";
const originBook="22222222-2222-4222-8222-222222222222";
const textId="33333333-3333-4333-8333-333333333333";
const legacyDerived=["[PAGE] Derived", "title: Derived", "", "originPageId: "+lineageId, "originBookId: "+originBook, "", "[TOC]", "", "[ARTICLE] Article", "", "[T]", "originPageId: "+textId, "", "[/ARTICLE]", "", "[T]", "## Visible heading", "", "originPageId: written as ordinary TEXT"].join("\n");
const bookHeader=["[BOOK] Book","cover: false","titlePage: false","toc: false","physicalPagination: false","defaultReadingMode: scroll",""].join("\n");
const legacyBookSource=bookHeader+"\n"+legacyDerived;
const bookProjection=compileReaderView(legacyBookSource,"legacy-origin-book");
assert.ok(bookProjection);
assert.doesNotMatch(JSON.stringify(bookProjection),new RegExp(lineageId+"|"+originBook),"legacy lineage must not enter the public payload");
for(const props of [{content:legacyBookSource},{content:"",compiledReader:bookProjection}]) {
  const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{...props,workId:"legacy-origin-book"}))).window.document;
  assert.doesNotMatch(doc.body.textContent,new RegExp(lineageId+"|"+originBook));
  assert.ok(doc.body.textContent.includes(textId)&&doc.body.textContent.includes("written as ordinary TEXT"));
  assert.deepEqual([...doc.querySelectorAll('nav[aria-label="ページ内目次"] a')].map(a=>a.textContent),["Article","Visible heading"]);
}
const copied=withDerivedPageOrigin(legacyDerived,"44444444-4444-4444-8444-444444444444");
assert.match(copied,/title: Derived\noriginBookId: 22222222-2222-4222-8222-222222222222\noriginPageId: 44444444-4444-4444-8444-444444444444\n\n\[TOC\]/);
assert.doesNotMatch(copied,new RegExp(lineageId));
assert.match(copied,new RegExp(textId));
assert.equal(withDerivedPageOrigin("[T]\nBody",lineageId),null,"caller retains fallback for a missing PAGE header");
const plainLegacy=withDerivedPageOrigin("[PAGE] Legacy\n\nOrdinary legacy text\n\n[IMAGE] https://example.com/photo.jpg",lineageId);
assert.match(plainLegacy,/originPageId: 11111111-1111-4111-8111-111111111111\n\nOrdinary legacy text/);
assert.ok(compileReaderView(bookHeader+"\n"+plainLegacy,"legacy-plain"));
console.log("PASS: legacy BOOK lineage hidden from projection and reader, explicit TEXT retained, new copies write metadata before body");

const tocSource=["[PAGE] TOC legacy","","[TOC]","","## **見出し一**","","本文一","","### [[漢字|かんじ]] 見出し二","","本文二"].join("\n");
const tocCompiled=compileReaderView(tocSource,"toc-legacy");
assert.ok(tocCompiled);
const tocDoc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:tocCompiled,workId:"toc-legacy"}))).window.document;
const tocLinks=[...tocDoc.querySelectorAll('nav[aria-label="ページ内目次"] a')];
assert.deepEqual(tocLinks.map(a=>a.textContent),["見出し一","漢字 見出し二"]);
for(const link of tocLinks)assert.ok(tocDoc.getElementById(link.getAttribute("href").slice(1)));
assert.ok(tocDoc.body.textContent.includes("本文一")&&tocDoc.body.textContent.includes("本文二"));
// Ordinary PAGE: ARTICLE participates in the existing TOC sequence without
// changing the SSOT, rendering the titles twice, or collecting nested headings.
const articleTocSource=[
  "[PAGE] Article TOC", "", "[TOC]", "", "[T]", "## Before", "",
  "[ARTICLE pstyle.width=75] 同じタイトル", "", "[T]", "### Nested, not page TOC", "", "First article", "", "[/ARTICLE]", "",
  "[T]", "### Between", "",
  "[ARTICLE]", "title: 同じタイトル", "", "[T]", "Second article", "", "[/ARTICLE]", "",
  "[ARTICLE]", "", "[T]", "Untitled article", "", "[/ARTICLE]", "",
  "[T]", "## After"
].join("\n");
const articleTocExpected=["Before","同じタイトル","Between","同じタイトル","After"];
function assertArticleToc(source,expected) {
  const compiled=compileReaderView(source,"article-toc");
  assert.ok(compiled);
  assert.doesNotMatch(JSON.stringify(compiled),/\[\/?ARTICLE|\[TOC\]/);
  for(const props of [{content:source},{content:"",compiledReader:compiled}]) {
    const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{...props,workId:"article-toc"}))).window.document;
    const links=[...doc.querySelectorAll('nav[aria-label="ページ内目次"] a')];
    assert.deepEqual(links.map(a=>a.textContent),expected);
    const ids=links.map(a=>a.getAttribute("href").slice(1));
    assert.equal(new Set(ids).size,ids.length,"duplicate titles have distinct anchors");
    for(const [i,id] of ids.entries()) {
      const target=doc.getElementById(id);
      assert.ok(target,"TOC target exists for "+expected[i]);
      assert.equal(target.textContent,expected[i]);
      assert.equal(target.tagName,expected[i]==="Between"?"H3":"H2");
      if(expected[i]==="同じタイトル"||expected[i]==="変更後") assert.ok(target.closest("article"));
    }
    assert.ok(doc.body.textContent.includes("Untitled article"));
  }
}
assertArticleToc(articleTocSource,articleTocExpected);
assertArticleToc(articleTocSource.replace("title: 同じタイトル","title: 変更後"),["Before","同じタイトル","Between","変更後","After"]);
assertArticleToc(articleTocSource.replace(/\[ARTICLE pstyle.width=75\][\s\S]*?\[\/ARTICLE\]\n\n/,""),["Before","Between","同じタイトル","After"]);
console.log("PASS: existing TOC includes ARTICLE titles in PAGE order; links, duplicate/empty titles, edits and deletions");
// Six existing design choices are ordinary [TOC:variant] tags. The same
// reader renderer is used by each design and thumbnails use safe ARTICLE images.
const {TOC_VARIANTS,resolveTocVariant,withTocVariant}=require("../src/lib/parari/reader/tocVariant.ts");
const {parseBlocks:parseTocBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {createPageTocState:tocState}=require("../src/lib/parari/reader/readerToc.ts");
const designFixture=["[PAGE] TOC designs","","[TOC pstyle.width=75]","","[T]","## Ordinary heading","","[ARTICLE] Has image","","[T]","Body","","[IMAGE] javascript:alert(1)","","[IMAGE] https://example.com/first.jpg","","[IMAGE] https://example.com/second.jpg","","[/ARTICLE]","","[ARTICLE] No image","","[T]","Body","","[/ARTICLE]"].join("\n");
assert.equal(resolveTocVariant(undefined),"gray");
assert.equal(resolveTocVariant("unknown"),"gray");
for(const {value} of TOC_VARIANTS) {
  const marker=withTocVariant("[TOC pstyle.width=75]",value);
  assert.equal(marker,"[TOC:"+value+" pstyle.width=75]");
  assert.equal(withTocVariant(marker,"gray"),"[TOC:gray pstyle.width=75]");
  const source=designFixture.replace("[TOC pstyle.width=75]",marker);
  const compiled=compileReaderView(source,"toc-design");
  assert.ok(compiled);
  const toc=compiled.blocksBySheetId["reader-page-1"].find(b=>b.kind==="toc");
  assert.equal(toc.variant,value);
  assert.equal(toc.style.width,"75");
  assert.doesNotMatch(JSON.stringify(compiled),/\[TOC|javascript:alert/);
  const authorEntries=tocState(parseTocBlocks(source),"author").entries;
  assert.equal(authorEntries[1].thumbnail,value==="thumbnail"?"https://example.com/first.jpg":undefined);
  for(const props of [{content:source},{content:"",compiledReader:compiled}]) {
    const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{...props,workId:"toc-design"}))).window.document;
    const nav=doc.querySelector('nav[aria-label="ページ内目次"]');
    assert.equal(nav.getAttribute("data-toc-variant"),value);
    const title=nav.firstElementChild;
    assert.equal(title.textContent.trim(),"目次");
    assert.ok(title.classList.contains("text-sm") && title.classList.contains("font-bold"));
    assert.ok(!title.classList.contains("text-xs") && !title.classList.contains("text-neutral-400") && !title.classList.contains("opacity-70"));
    assert.ok(title.classList.contains(value==="number"?"pl-[52px]":value==="thumbnail"?"pl-[88px]":"pl-1"),"match the top-level item title column");
    const links=[...nav.querySelectorAll("a")];
    assert.equal(links.length,3);
    for(const [i,link] of links.entries()) {
      const target=doc.getElementById(link.getAttribute("href").slice(1));
      assert.equal(target.textContent,["Ordinary heading","Has image","No image"][i]);
    }
    const photos=[...nav.querySelectorAll("img")].map(img=>img.getAttribute("src"));
    assert.deepEqual(photos,value==="thumbnail"?["https://example.com/first.jpg"]:[]);
    if(value==="number") assert.equal(nav.querySelectorAll('[aria-hidden="true"]').length,3);
    if(value==="thumbnail") assert.equal(nav.querySelectorAll('[aria-hidden="true"]').length,2);
  }
}
console.log("PASS: all six TOC variant selections render in both paths, safe first ARTICLE image and link targets");
// COVER is one ordinary closed panel. Layout is reader display data only.
const {COVER_KEYS,COVER_PRESETS,createCoverPanel,parseCoverPanel,serializeCoverPanel,applyCoverPreset}=require("../src/components/parari/panels/cover/coverSsot.ts");
const coverInitial={...parseCoverPanel(createCoverPanel()),title:"Cover title",date:"2026-12-16",issue:"No. 8",feature:"Special issue",publisher:"Publisher",coverImage:"https://example.com/cover.jpg"};
assert.equal(COVER_PRESETS.length,10);
for(const preset of COVER_PRESETS){
  const data=applyCoverPreset(coverInitial,preset);
  data.lettering.title={size:48,font:"sans",position:"above",align:"right"};
  data.lettering.publisher.position="hidden";
  const raw=serializeCoverPanel(data);
  assert.deepEqual(parseCoverPanel(raw),data);
  const source=["[PAGE] Cover fixture","",raw,"","[TOC]","","[ARTICLE] Article title","","[T]","Inside","","[/ARTICLE]","","[T]","Outside"].join("\n");
  const compiled=compileReaderView(source,"cover-fixture");
  assert.ok(compiled);
  const blocks=compiled.blocksBySheetId["reader-page-1"];
  assert.deepEqual(blocks.map(b=>b.kind),["pageInfo","panel","toc","article","text"]);
  assert.equal(blocks[1].tag,"COVER");
  assert.deepEqual(blocks[1].data,{...data,publisher:""});
  assert.doesNotMatch(JSON.stringify(compiled),/Publisher/);
  assert.deepEqual(tocState(parseTocBlocks(source),"editor").entries.map(e=>e.title),["Article title"]);
  assert.doesNotMatch(JSON.stringify(compiled),/\[\/?COVER/);
  for(const props of [{content:source},{content:"",compiledReader:compiled}]){
    const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{...props,workId:"cover-fixture"}))).window.document;
    const cover=doc.querySelector("[data-cover-preset]");
    assert.equal(cover.getAttribute("data-cover-preset"),preset);
    for(const key of COVER_KEYS){
      const field=cover.querySelector('[data-cover-field="'+key+'"]');
      if(key==="publisher"){assert.equal(field,null);continue;}
      assert.equal(field.textContent,data[key]);
      assert.equal(field.parentElement.getAttribute("data-cover-zone"),data.lettering[key].position);
    }
    const title=cover.querySelector('[data-cover-field="title"]');
    assert.equal(title.style.fontFamily,"sans-serif");
    assert.equal(title.style.textAlign,"right");
    assert.match(title.getAttribute("style"),/10cqw/);
    assert.equal(cover.querySelector("img").getAttribute("src"),data.coverImage);
  }
  const reset=applyCoverPreset(data,"03");
  for(const key of COVER_KEYS)assert.equal(reset[key],data[key]);
  assert.equal(reset.coverImage,data.coverImage);
  assert.notEqual(reset.lettering.title.size,48);
}
assert.equal(parseCoverPanel("[COVER:01]\ntitle: Title").valid,false);
assert.equal(parseCoverPanel("[COVER:01]\ntitle: Title\nprivate: SECRET\n[/COVER]").valid,false);
const malformed=compileReaderView("[PAGE] Test\n\n[COVER:01]\nprivate: SECRET\n[/COVER]\n\n[T]\nOutside","malformed-cover");
assert.doesNotMatch(JSON.stringify(malformed),/SECRET/);
const coverUnsafe=compileReaderView("[PAGE] Test\n\n[COVER:01]\ncoverImage: javascript:alert(1)\n[/COVER]","unsafe-cover");
assert.equal(coverUnsafe.blocksBySheetId["reader-page-1"][1].data.coverImage,"");
console.log("PASS: ten COVER layouts, independent typography/placement, safe projection, shared render and SSOT boundaries");
const learningSource=["[PAGE] Learning","","[ETTEXT pstyle.width=75]","audio: https://example.com/lesson.mp3","","---TEXT---","Hello world","---/TEXT---","","---SYNC---",JSON.stringify([{id:"s1",charStart:0,charEnd:5,audioStart:0,audioEnd:1,selectedText:"Hello"}]),"---/SYNC---","","[MARKDOWN pstyle.width=90]","# Markdown heading","","**Bold words**","- item one","- item two","","[Safe link](https://example.com/guide)","[Bad link](javascript:alert)","[/MARKDOWN]","","[T]","After markdown"].join("\n");
const learning=compileReaderView(learningSource,"learning");
assert.ok(learning);
const learningBlocks=learning.blocksBySheetId["reader-page-1"].filter(b=>b.kind==="panel");
assert.deepEqual(learningBlocks.map(b=>b.tag),["ETTEXT","MARKDOWN"]);
assert.equal(learningBlocks[0].data.audioUrl,"https://example.com/lesson.mp3");
assert.equal(learningBlocks[0].data.segments.length,1);
assert.equal(learningBlocks[0].style.width,"75");
assert.equal(learningBlocks[1].style.width,"90");
const learningDoc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:learning,workId:"learning"}))).window.document;
assert.ok(learningDoc.querySelector('audio[src="https://example.com/lesson.mp3"]'));
assert.ok(learningDoc.querySelector('[role="heading"][aria-level="1"]'));
assert.ok(learningDoc.querySelector('a[href="https://example.com/guide"]'));
assert.equal(learningDoc.querySelector('a[href^="javascript:"]'),null);
assert.ok(learningDoc.body.textContent.includes("After markdown"));
console.log("PASS: legacy TOC heading links, ETTEXT synchronization data and Markdown rendering/security");
const {extractProjectedPageContent,paginateBookPageSheet}=require("../src/components/parari/viewer-v2/book/paginateBookSheet.ts");
const paginationSource=["[BOOK]","title: Split test","cover: false","titlePage: false","toc: false","physicalPagination: true","","[PAGE] First","[IMAGE] https://example.com/opening.jpg","", "[T]",...Array.from({length:20},(_,i)=>"Paragraph "+(i+1)+" retained through physical pagination.\n"),"[PAGE] Styled","","[T pstyle.lineHeight=1.5]","Styled text","","[PAGE] Image caption","","[IMAGE] https://example.com/caption.jpg","[CAPTION] Keep this caption"].join("\n");
const pagination=compileReaderView(paginationSource,"split");
assert.ok(pagination.document.book.physicalPagination);
const sheets=pagination.document.book.pageSheets;
assert.equal(sheets.length,3);
const projected=extractProjectedPageContent(sheets[0],pagination.blocksBySheetId[sheets[0].id]);
assert.ok(projected&&projected.bodyText.includes("Paragraph 20")&&projected.imageUrl==="https://example.com/opening.jpg");
assert.equal(extractProjectedPageContent(sheets[1],pagination.blocksBySheetId[sheets[1].id]).styledBlocks[0].style.lineHeight,"1.5");
assert.equal(extractProjectedPageContent(sheets[2],pagination.blocksBySheetId[sheets[2].id]),null);
const measured=new JSDOM("<div></div>").window.document.querySelector("div");
Object.defineProperty(measured,"clientWidth",{get(){return 318;}});
Object.defineProperty(measured,"scrollHeight",{get(){return Math.ceil((this.textContent.length||1)/35)*32+this.querySelectorAll("p").length*16;}});
const parts=paginateBookPageSheet({sheet:sheets[0],projectedContent:projected,measureBox:measured,maxHeight:450,fontSize:"standard",fontFamily:"standard",imageAspectRatio:1.5});
assert.ok(parts.length>1);
assert.equal(parts.filter(x=>x.showImage).length,1);
const joined=parts.map(x=>x.bodyText).join(" ");
for(let i=1;i<=20;i++)assert.equal(joined.split("Paragraph "+i+" retained").length-1,1);
console.log("PASS: physical pagination uses display projection and preserves styled/complex pages intact");

const styledSource=["[BOOK]","title: Styled book","cover: false","titlePage: false","toc: false","","[PAGE] Styled","[T pstyle.width=75 pstyle.backgroundColor=yellow pstyle.lineHeight=1.5]",...Array.from({length:12},(_,i)=>"**Paragraph "+(i+1)+"** [[漢字|かんじ]] original.\n"),"[T pstyle.padding=m pstyle.border=thin]","**Final paragraph**"].join("\n");
const styled=compileReaderView(styledSource,"styled-book");
const styledSheet=styled.document.book.pageSheets[0];
const styledContent=extractProjectedPageContent(styledSheet,styled.blocksBySheetId[styledSheet.id]);
const styledParts=paginateBookPageSheet({sheet:styledSheet,projectedContent:styledContent,measureBox:measured,maxHeight:100,fontSize:"standard",fontFamily:"standard",measureStyled:p=>p.textBlocks.reduce((n,b)=>n+b.text.length,0)});
assert.ok(styledParts.length>1);
assert.equal(styledParts.filter(p=>p.showHeader).length,1);
const styledJoined=styledParts.flatMap(p=>p.textBlocks).map(b=>b.text).join("\n");
for(let i=1;i<=12;i++)assert.equal(styledJoined.split("**Paragraph "+i+"**").length-1,1);
assert.equal(styledJoined.split("[[漢字|かんじ]]").length-1,12);
for(const b of styledParts.flatMap(p=>p.textBlocks).filter(b=>b.text.includes("Paragraph")))assert.equal(b.style.backgroundColor,"yellow");
assert.equal(styledParts.at(-1).textBlocks.at(-1).style.padding,"m");
console.log("PASS: styled TEXT physical page fragments preserve style and inline markup without duplication");

// The standard author/reader frame shares the full text column at every breakpoint.
const {PanelFrame}=require("../src/components/parari/panels/shared/PanelFrame.tsx");
const {DEFAULT_PANEL_VISUAL_STYLE}=require("../src/lib/parari/ssot-v2/panelStyle.ts");
for(const defaultWidth of ["text","panel","full",undefined]){
  for(const width of ["default","100","90","75","50"]){
    const doc=new JSDOM(renderToStaticMarkup(React.createElement(PanelFrame,{defaultWidth,style:{...DEFAULT_PANEL_VISUAL_STYLE,width}},"Width check"))).window.document;
    const classes=doc.body.firstElementChild.classList;
    assert.ok(classes.contains("w-full"));
    for(const narrow of ["90","75","50"]){
      assert.equal(classes.contains("sm:w-["+narrow+"%]"),width===narrow,"only explicit width may narrow a panel");
    }
  }
}
console.log("PASS: all standard panel frames align to the text column; explicit responsive widths preserved.");

// A guide overlays the actual panel frame, and is never present by default in the reader.
for(const gap of ["default","zero","s","m","l"]){
 const style={...DEFAULT_PANEL_VISUAL_STYLE,gap};
 const plain=new JSDOM(renderToStaticMarkup(React.createElement(PanelFrame,{style},"test"))).window.document.body.firstElementChild;
 const guided=new JSDOM(renderToStaticMarkup(React.createElement(PanelFrame,{style,editorBoundary:true,suppressGap:true},"test"))).window.document.body.firstElementChild;
 assert.equal(plain.hasAttribute("data-focus-panel-boundary"),false);
 assert.equal(guided.hasAttribute("data-focus-panel-boundary"),true);
 assert.ok(guided.classList.contains("after:rounded-lg"));
 assert.ok(guided.classList.contains("after:border-[#e6e6e6]"));
 assert.ok(guided.classList.contains("after:pointer-events-none"));
 assert.equal(guided.classList.contains("mb-6"),false);
 assert.ok(plain.classList.contains(({default:"mb-6",zero:"mb-0",s:"mb-2",m:"mb-4",l:"mb-8"})[gap]));
}
const {resolveGapClass}=require("../src/components/parari/panels/shared/PanelFrame.tsx");
assert.equal(resolveGapClass("zero","default"),"mb-0");
assert.equal(resolveGapClass("default","zero"),"mb-0");
console.log("PASS: guides do not change reading layout; explicit and legacy zero gaps remain zero.");

const widthSource="[PAGE]\ntitle: Width\n\n[BUTTON:primary:w50:center] Go | https://example.com/width-test\n\n[IMAGE pstyle.radius=m] https://example.com/round.png";
const widthCompiled=compileReaderView(widthSource,"width-fixture");
const widthButton=widthCompiled.blocksBySheetId["reader-page-1"].find(b=>b.kind==="button");
assert.equal(widthButton.width,"50");assert.equal(widthButton.align,"center");assert.equal(widthButton.variant,"primary");
const widthDoc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",compiledReader:widthCompiled,workId:"width-fixture"}))).window.document;
assert.equal(widthButton.url,"https://example.com/width-test");
assert.ok(widthDoc.querySelector('a[href="https://example.com/width-test"]')?.classList.contains("w-1/2"));
assert.ok(widthDoc.querySelector('img[src="https://example.com/round.png"]').getAttribute("style").includes("var(--parari-panel-radius"));
console.log("PASS: BUTTON width and actual image radius reach compiled public renderer.");

// BOOK uses the same white canvas without changing its authored panel styles.
const whiteBookSource="[BOOK]\ntitle: White canvas\ncover: false\ntitlePage: false\ntoc: false\n\n[PAGE] First\n\n[T]\nBody";
const whiteBookCompiled=compileReaderView(whiteBookSource,"white-book");
assert.ok(whiteBookCompiled);
for(const props of [{content:whiteBookSource},{content:"",compiledReader:whiteBookCompiled}]){
 const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{...props,workId:"white-book"}))).window.document;
 const canvas=doc.querySelector("[data-parari-viewer]");
 assert.ok(canvas?.classList.contains("bg-white")&&!canvas.classList.contains("bg-neutral-50"),"BOOK reading canvas defaults to white");
}

 // Cover image letterboxing is white, while image containment is unchanged.
 const coverWhiteUrl="https://example.com/cover-white.jpg";
 const coverWhiteSource="[BOOK]\ntitle: Cover background\ncover: true\ncoverImage: "+coverWhiteUrl+"\ncoverTitleOverlay: false\ntitlePage: false\ntoc: false\n\n[PAGE] First\n\n[T]\nBody";
 const coverWhiteCompiled=compileReaderView(coverWhiteSource,"cover-white");
 assert.ok(coverWhiteCompiled);
 for(const props of [{content:coverWhiteSource},{content:"",compiledReader:coverWhiteCompiled}]){
  const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{...props,workId:"cover-white"}))).window.document;
  const cover=doc.querySelector('img[src="'+coverWhiteUrl+'"]');
  assert.ok(cover?.classList.contains("object-contain"),"Cover image retains its original aspect ratio");
  assert.ok(cover.parentElement.classList.contains("bg-white")&&!cover.parentElement.classList.contains("bg-neutral-50"),"Cover image letterbox defaults to white");
 }
 console.log("PASS: white BOOK cover image letterboxing in both reader paths.");
