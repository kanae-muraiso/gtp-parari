// Reader regression gate: all registered panel kinds and every currently accepted
// common pstyle value (including legacy aliases). Synthetic fixtures only.
const assert=require("node:assert/strict");
const Module=require("node:module");
require("./test-unified-viewer.cjs");
const oldLoad=Module._load;
Module._load=function(name,...args){if(name==="server-only")return {};return oldLoad.call(this,name,...args);};
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {getRegisteredPanelTags}=require("../src/components/parari/panels/registry.ts");
const {buildViewerDocument}=require("../src/components/parari/viewer-v2/buildViewerDocument.ts");
const {DEFAULT_PANEL_VISUAL_STYLE}=require("../src/lib/parari/ssot-v2/panelStyle.ts");
const uuid="12345678-1234-1234-1234-123456789abc";
const fixtures={
 PAGE:["[PAGE] Audit title","title: Audit title","subtitle: Subtitle","mainImage: https://example.com/cover.png","titleAlign: left",""],
 T:["[T]","Visible text"],
 NOTICE:["[NOTICE:warning] Notice","Notice body"],
 LIST:["[LIST] List","[ITEM]","Item"],
 ACCORDION:["[ACCORDION:success/warning] Accordion","Accordion body"],
 BUTTON:["[BUTTON:red:right] Button | https://example.com/button"],
 LINKS:["[LINKS:danger] Link | https://example.com/link"],
 MENU:["[MENU:white:full] Menu | /home"],
 SIMULATOR:require("../src/lib/parari/simulator/ssot.ts").serializeSimulatorPanel(require("../src/lib/parari/simulator/templates.ts").simulatorTemplate("blank")).split("\n"),
 GAME:["[GAME]",'config: {"version":1,"id":"fixture-game","game":"tic-tac-toe","title":"Game fixture","mode":"local","difficulty":"hard"}',"[/GAME]"],
 FORTUNE:["[FORTUNE]",'config: {"id":"fixture-fortune","method":"astrology","title":"Test fortune","style":"gentle","periods":["day","week","month"]}',"[/FORTUNE]"],
 TABLE:["[TABLE]","caption: Table","header: true","|H|","|Cell|","[/TABLE]"],
 MARKDOWN:["[MARKDOWN]","# Heading","**Markdown body**","[/MARKDOWN]"],
 TEST:["[TEST]","id: 12345678-1234-4234-8234-123456789abc","title: Test","[QA:select]","[Q] Question","[A]","*Correct","Wrong","[/TEST]"],
 QA:["[QA:select]","[Q] Question","[A]","*Correct","Wrong","[ANS] Correct"],
 IMAGE:["[IMAGE] https://example.com/image.png","[CAPTION] Caption"],
 VIDEO:["[VIDEO] https://example.com/video.mp4","[TITLE] Video"],
 VIDEO_MIXER:["[VIDEO_MIXER]"],
 LECTURE:["[LECTURE]"],
 AUDIO:["[AUDIO] https://example.com/audio.mp3","[TITLE] Audio"],
 YOUTUBE:["[YOUTUBE] https://www.youtube.com/watch?v=abcDEF12345","[TITLE] YouTube"],
 INSTAGRAM:["[INSTAGRAM] https://www.instagram.com/p/Example123/","[TITLE] Instagram"],
 FORM:['[FORM id="'+uuid+'"]'],
 APPLICATION:["[APPLICATION id: "+uuid+"]"],
 CALENDAR:["[CALENDAR id: "+uuid+"]"],
 MEMBERSHIP:['[MEMBERSHIP id="'+uuid+'"]'],
 SUBSCRIBE:['[SUBSCRIBE]\nbookId: 12345678-1234-4234-8234-123456789abc'+'\ndescription: Subscribe here'],
 ETTEXT:["[ETTEXT]","audio: https://example.com/audio.mp3","","---TEXT---","Hello world","---/TEXT---","","---SYNC---","[]","---/SYNC---"],
 COVER:["[COVER:01]","title: Cover","coverImage: https://example.com/cover.jpg","[/COVER]"],
 ARTICLE:["[ARTICLE] Article title","[T]","Article body","[/ARTICLE]"],
 CAROUSEL:["[CAROUSEL]","[CARD]","[T]","Card body","[/CARD]","[/CAROUSEL]"],
 TOC:["[TOC]","[T]","## Heading","","Body"]
};
const structural=["BOOK","WEB","CHAPTER"];
assert.deepEqual([...getRegisteredPanelTags()].sort(),[...Object.keys(fixtures).filter(t=>t!=="T"),...structural].sort(),"new registry tag requires a reader regression fixture");
const allowed={
 width:["default","100","90","75","50"],border:["none","thin"],
 borderColor:["gray","black","red","orange","yellow","green","blue","purple"],
 backgroundColor:["none","gray","black","red","orange","yellow","green","blue","purple"],
 radius:["none","s","m","l"],padding:["none","s","m","l"],gap:["default","zero","s","m","l"],
 lineHeight:["1","1.25","1.5","1.75","2","default","tight","wide","extra"],
 paragraphGap:["0","0.5","1","1.5","2","default","none","s","l"]
};
const aliases={lineHeight:{default:"2",tight:"1.5",wide:"2",extra:"2"},paragraphGap:{default:"1",none:"0",s:"0.5",l:"2"}};
const kind={PAGE:"pageInfo",T:"text",NOTICE:"legacyUi",LIST:"legacyUi",ACCORDION:"legacyUi",LINKS:"legacyUi",BUTTON:"button",TABLE:"table",QA:"qa",TEST:"test",IMAGE:"image",CAROUSEL:"carousel",ARTICLE:"article",TOC:"toc"};
function reader(ssot,id="matrix",options={}){
 const compiled=compileReaderView(ssot,id,options);
 assert.ok(compiled,"compile failed: "+ssot.slice(0,150));
 for(const sheet of [...compiled.document.book.sheets,...compiled.document.book.pageSheets,...compiled.document.book.chapterSheets])assert.equal(sheet.bodySsot,"");
 if(compiled.document.web){
  assert.equal(compiled.document.web.parsed.webInfo.raw,"");
  for(const p of compiled.document.web.parsed.pages){assert.equal(p.raw,"");assert.equal(p.containerRaw,"");}
  if(compiled.document.web.selectedPage){assert.equal(compiled.document.web.selectedPage.raw,"");assert.equal(compiled.document.web.selectedPage.containerRaw,"");}
 }
 return compiled;
}
// ARTICLE uses the same closed container grammar and ordinary PANEL serializer.
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const {serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {parseArticlePanel,serializeArticlePanel,createArticlePanel}=require("../src/components/parari/panels/article/articleSsot.ts");
const articleSource=["[PAGE]","title: Ordinary PAGE","","[T]","OUTSIDE_BEFORE","",
 "[ARTICLE] Article heading","","[T]","INSIDE_TEXT","","[IMAGE] https://example.com/a.jpg",
 "","[BUTTON] Read more | https://example.com/read","","[/ARTICLE]","","[T]","OUTSIDE_AFTER"].join("\n");
const articleBlocks=parseBlocks(articleSource);
assert.deepEqual(articleBlocks.map(b=>b.kind==="text"?"T":b.tag),["PAGE","T","ARTICLE","T"]);
const articleData=parseArticlePanel(articleBlocks[2].raw);
assert.equal(articleData.valid,true);
assert.deepEqual(parseBlocks(articleData.bodySsot).filter(b=>b.kind==="panel"||b.raw.trim()).map(b=>b.kind==="text"?"T":b.tag),["T","IMAGE","BUTTON"]);
assert.match(serializeBlocks(articleBlocks),/\[\/ARTICLE\]\n\n\[T\]\nOUTSIDE_AFTER$/);
assert.deepEqual(parseArticlePanel(serializeArticlePanel(articleData)),articleData);
assert.equal(parseArticlePanel(createArticlePanel()).valid,true);
assert.equal(parseArticlePanel("[ARTICLE] Test\n[T]\nUnclosed").valid,false);
assert.equal(parseArticlePanel("[ARTICLE] Test\n"+fixtures.GAME.join("\n")+"\n[/ARTICLE]").valid,true);
for(const marker of ["PAGE","ARTICLE","SUBSCRIBE","VIDEO_MIXER","LECTURE","BOOK"]){
 assert.equal(parseArticlePanel("[ARTICLE] Test\n["+marker+"]\n[/ARTICLE]").valid,false,marker);
}
const projectedArticle=reader(articleSource).blocksBySheetId["reader-page-1"];
assert.deepEqual(projectedArticle.map(b=>b.kind),["pageInfo","text","article","text"]);
assert.equal(projectedArticle[2].title,"Article heading");
assert.deepEqual(projectedArticle[2].blocks.map(b=>b.kind),["text","image","button"]);
assert.doesNotMatch(JSON.stringify(projectedArticle),/\[\/?ARTICLE\]|\[T\]/);
// Every supported nested body tag can be compiled in either container, with
// real panel-specific display data, no raw structure or unregistered placeholders.
const {canNestNewsletterPanel}=require("../src/components/parari/panels/article/articleSsot.ts");
const {parseSubscribePanel,serializeSubscribePanel}=require("../src/lib/parari/newsletter/subscribeSsot.ts");
for(const tag of Object.keys(fixtures).filter(canNestNewsletterPanel)){
 const body=fixtures[tag].join("\n");
 const article=serializeArticlePanel({title:"Wide article",bodySsot:body,valid:true});
 assert.equal(parseArticlePanel(article).valid,true,tag);
 const ap=reader("[PAGE] Wide\n\n"+article).blocksBySheetId["reader-page-1"].find(b=>b.kind==="article");
 assert.ok(ap&&ap.blocks.length&&ap.blocks.every(b=>b.kind!=="unknown"),"article "+tag);
 const sub=serializeSubscribePanel({bookId:"12345678-1234-4234-8234-123456789abc",description:"",buttonLabel:"Join",bodySsot:body,valid:true,closed:true});
 assert.equal(parseSubscribePanel(sub).valid,true,tag);
 const sp=reader("[PAGE] Wide\n\n"+sub).blocksBySheetId["reader-page-1"].find(b=>b.tag==="SUBSCRIBE");
 assert.ok(sp&&sp.data.blocks.length&&sp.data.blocks.every(b=>b.kind!=="unknown"),"subscribe "+tag);
}
const {serializeMarkdownPanel,parseMarkdownPanel}=require("../src/components/parari/panels/markdown/markdownSsot.ts");
const literalCode="Example\n[/ARTICLE]\n[PAGE]\n[SUBSCRIBE]\n[/SUBSCRIBE]";
const encoded=serializeMarkdownPanel({source:literalCode,format:"markdown"});
assert.match(encoded,/^\[MARKDOWN:json\]/);
assert.equal(parseMarkdownPanel(encoded).source,literalCode);
assert.equal(parseArticlePanel("[ARTICLE] Test\n"+encoded+"\n[/ARTICLE]").valid,true);
console.log("PASS: all compatible nested panels compile inside ARTICLE and SUBSCRIBE; unsafe container markers remain excluded.");
// Bundled stock gallery URLs remain ordinary coverImage values, using the exact
// original static asset paths. No gallery identifier or separate saved state.
const {PARARI_STOCK_GALLERY}=require("../src/components/parari/panels/image/stockImageGallery.ts");
const fsGallery=require("node:fs"), pathGallery=require("node:path");
const publicGallery=pathGallery.resolve(__dirname,"../public");
assert.deepEqual(PARARI_STOCK_GALLERY.map(g=>g.images.length),[16,16,8,8,20]);
const stockUrls=PARARI_STOCK_GALLERY.flatMap(g=>g.images.map(image=>image.src));
assert.equal(new Set(stockUrls).size,68);
const actualStockFiles=fsGallery.readdirSync(pathGallery.join(publicGallery,"newsletter")).flatMap(folder=>
  fsGallery.readdirSync(pathGallery.join(publicGallery,"newsletter",folder)).map(file=>"/newsletter/"+folder+"/"+file));
assert.deepEqual(stockUrls.slice().sort(),actualStockFiles.sort());
for(const src of stockUrls){
  const bytes=fsGallery.readFileSync(pathGallery.join(publicGallery,src));
  assert.equal(bytes.toString("ascii",0,4),"RIFF");
  assert.equal(bytes.toString("ascii",8,12),"WEBP");
  const content="[PAGE] Gallery fixture\n\n[COVER:01]\ntitle: Gallery\ncoverImage: "+src+"\n[/COVER]\n\n[T]\nBody";
  const blocks=reader(content).blocksBySheetId["reader-page-1"];
  assert.equal(blocks[1].tag,"COVER");
  assert.equal(blocks[1].data.coverImage,src);
  assert.equal(blocks[2].text,"Body");
  const imageBlocks=reader("[PAGE] Gallery IMAGE fixture\n\n[IMAGE]\nurl: "+src+"\ncaption: Gallery\n\n[T]\nBody").blocksBySheetId["reader-page-1"];
  assert.equal(imageBlocks[1].kind,"image");
  assert.equal(imageBlocks[1].src,src);
  assert.equal(imageBlocks[1].caption,"Gallery");
  assert.equal(imageBlocks[2].text,"Body");
}
console.log("PASS: all 68 restored gallery files and ordinary IMAGE/COVER URL projection");

// The existing one-line TOC marker is now selectable in the shared authoring
// registry. Preserve the legacy implicit body and keep generated entries out of SSOT.
const tocEditorSource="[PAGE] Ordinary PAGE\n\n[TOC pstyle.width=75]\n\n## Legacy heading\n\nBody\n\n[ARTICLE] Article title\n\n[T]\nNested body\n\n[/ARTICLE]\n\n[T]\nOutside";
const {createPageTocState}=require("../src/lib/parari/reader/readerToc.ts");
const tocEditorBlocks=parseBlocks(tocEditorSource).filter(b=>b.kind==="panel"||b.raw.trim());
const tocBlock=tocEditorBlocks[1];
assert.equal(tocBlock.tag,"TOC");
assert.equal(tocBlock.implemented,true);
assert.equal(tocBlock.raw.trim(),"[TOC pstyle.width=75]");
assert.deepEqual(createPageTocState(tocEditorBlocks,"editor").entries.map(e=>e.title),["Legacy heading","Article title"]);
const tocSaved=serializeBlocks(tocEditorBlocks);
assert.match(tocSaved,/\[TOC pstyle.width=75\]\n\n\[T\]\n## Legacy heading/);
assert.equal((tocSaved.match(/Article title/g)||[]).length,1);
assert.equal((tocSaved.match(/Legacy heading/g)||[]).length,1);
assert.deepEqual(createPageTocState(parseBlocks(tocSaved),"editor").entries.map(e=>e.title),["Legacy heading","Article title"]);
console.log("PASS: TOC registration, authoring heading derivation and legacy/ordinary SSOT round-trip");
function makeFixture(tag,attr){
 const lines=[...fixtures[tag]];
 if(attr)lines[0]=lines[0].replace("]"," "+attr+"]");
 const ssot=[...(tag==="PAGE"?[]:["[PAGE]","title: Matrix",""]),...lines,"","[T]","END_MARKER_VISIBLE"].join("\n");
 const blocks=reader(ssot).blocksBySheetId["reader-page-1"];
 const actual=blocks.find(b=>b.kind===(kind[tag]||"panel")&&(!b.tag||b.tag===tag));
 assert.ok(actual,tag+" disappeared");
 assert.notEqual(actual.kind,"unknown");
 assert.ok(blocks.some(b=>b.kind==="text"&&b.text.includes("END_MARKER_VISIBLE")),tag+" swallowed subsequent text");
 return actual;
}
let cases=0;
for(const tag of Object.keys(fixtures)){
 for(const [key,values] of Object.entries(allowed)){
  for(const value of values){
   const block=makeFixture(tag,"pstyle."+key+"="+value);
   assert.deepEqual(block.style,{...DEFAULT_PANEL_VISUAL_STYLE,[key]:aliases[key]?.[value]??value},tag+" "+key+"="+value);
   cases++;
  }
 }
}
console.log("PASS: "+Object.keys(fixtures).length+" body panel kinds x "+Object.values(allowed).flat().length+" common style values = "+cases+" projection cases; registry completeness");
const book=["[BOOK]","title: Book","subtitle: Subtitle","author: Author","coverImage: https://example.com/cover.jpg","cover: true","titlePage: true","toc: true","physicalPagination: false","","[CHAPTER] Chapter","number: 1","title: Chapter","","[PAGE] First","title: First","subtitle: First subtitle","mainImage: https://example.com/page.jpg","showTitle: false","tocMode: section","","[T]","First body","","[PAGE] Second","tocMode: hidden","","[T]","Second body"].join("\n");
const cb=reader(book,"book-matrix");
const original=buildViewerDocument({content:book,workId:"book-matrix"});
for(const k of ["sheets","pageSheets","chapterSheets"]){assert.deepEqual(cb.document.book[k],original.book[k].map(s=>({...s,bodySsot:""})));}
assert.equal(cb.document.book.physicalPagination,false);
assert.equal(cb.document.book.coverImage,"https://example.com/cover.jpg");
assert.ok(cb.document.book.sheets.some(s=>s.kind==="cover"));
assert.ok(cb.document.book.sheets.some(s=>s.kind==="chapter"));
assert.ok(cb.document.book.sheets.some(s=>s.kind==="toc"));
const web=["[WEB]","title: Web","homePageSlug: home","topBrandName: Brand","","[WEBPAGE]","title: Home","slug: home","pageType: top","isHome: true","","[T]","HOME_ONLY","","[BUTTON] About | page:about","[/WEBPAGE]","","[WEBPAGE]","title: About","slug: about","pageType: fixed","","[T]","ABOUT_ONLY","[/WEBPAGE]"].join("\n");
const home=reader(web,"web-matrix",{publicBasePath:"/author/site"});
const about=reader(web,"web-matrix",{publicBasePath:"/author/site",pageSlug:"about"});
assert.equal(home.document.web.selectedPage.slug,"home");assert.equal(about.document.web.selectedPage.slug,"about");
assert.match(JSON.stringify(home.blocksBySheetId),/HOME_ONLY/);assert.doesNotMatch(JSON.stringify(home),/ABOUT_ONLY/);
assert.match(JSON.stringify(about.blocksBySheetId),/ABOUT_ONLY/);assert.doesNotMatch(JSON.stringify(about),/HOME_ONLY/);
assert.equal(home.blocksBySheetId["reader-page-1"].find(b=>b.kind==="button").url,"/author/site/about");
assert.equal(reader(web,"web-matrix",{pageSlug:"missing"}).document.web.selectedPage,null);
const links=["[PAGE] Audit","","[BUTTON] Mail | mailto:reader@example.com","[BUTTON] Call | tel:+81-123-456-789","[BUTTON] Bad | javascript:alert(1)","[BUTTON] Bad path | /\\evil.example","[IMAGE] https://example.com/image.jpg","[LINK] example.com/path","","[LINKS] Anchor | #anchor","","[T]","End"].join("\n");
const lb=reader(links).blocksBySheetId["reader-page-1"];
assert.deepEqual(lb.filter(b=>b.kind==="button").map(b=>b.url),["mailto:reader@example.com","tel:+81-123-456-789","",""]);
assert.equal(lb.find(b=>b.kind==="image").link,"https://example.com/path");
assert.equal(lb.find(b=>b.kind==="legacyUi").blocks[0].items[0].url,"#anchor");
const literal=["[PAGE] Audit","","[MARKDOWN]","[TOC]","[/MARKDOWN]","","[TOC pstyle.width=75]","","## Actual heading","","Body"].join("\n");
const lc=reader(literal).blocksBySheetId["reader-page-1"];
assert.equal(lc.find(b=>b.kind==="panel"&&b.tag==="MARKDOWN").data.source,"[TOC]");
assert.equal(lc.find(b=>b.kind==="toc").style.width,"75");
assert.ok(lc.some(b=>b.kind==="text"&&b.text.includes("Actual heading")));
console.log("PASS: structural BOOK/WEB, selected body isolation, old link formats, unsafe URLs, literal/styled TOC");

const lectureId="12345678-1234-4abc-8abc-123456789abc",lectureOwner="owner-fixture";
const lectureSource='[PAGE] My lecture\n\n[LECTURE] {"version":1,"projectId":"'+lectureId+'"}';
const publicLecture=reader(lectureSource,"lecture-public");
assert.doesNotMatch(JSON.stringify(publicLecture),new RegExp(lectureId));
const ownLecture=reader(lectureSource,"lecture-owner",{privateLectureOwnerId:lectureOwner});
assert.deepEqual(ownLecture.blocksBySheetId["reader-page-1"].find(b=>b.kind==="panel"&&b.tag==="LECTURE").data,{version:1,projectId:lectureId,privateOwnerId:lectureOwner});
const invalidLecture=reader('[PAGE] My lecture\n\n[LECTURE] {"version":1,"projectId":"'+lectureId+'","notes":"NEVER_LEAK"}',"lecture-invalid",{privateLectureOwnerId:lectureOwner});
assert.doesNotMatch(JSON.stringify(invalidLecture),/NEVER_LEAK/);
assert.doesNotMatch(JSON.stringify(invalidLecture),new RegExp(lectureId));
console.log("PASS: LECTURE owner-only PAGE projection and public reference redaction.");
