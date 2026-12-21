// Exercise the actual reader compiler, not hand-built mock panel shapes.
const assert=require("node:assert/strict");
const Module=require("node:module");
require("./test-unified-viewer.cjs");
const load=Module._load;
Module._load=function(name,...args){if(name==="server-only")return {};return load.call(this,name,...args);};
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {getRegisteredPanelTags}=require("../src/components/parari/panels/registry.ts");
const {collectPageTranslationFields,PAGE_TRANSLATION_PANEL_POLICY}=require("../src/lib/parari/i18n/pageTranslationFields.ts");
assert.deepEqual(Object.keys(PAGE_TRANSLATION_PANEL_POLICY).sort(),[...getRegisteredPanelTags(),"T"].sort());
const ssot=[
 "[PAGE]","title: 日本語タイトル","subtitle: 副題","mainImage: https://example.com/cover.jpg","privateEditorMetadata: NEVER_SEND",
 "",
 "[T]","## 見出し","","本文です。","","[[参照先]](https://example.com/protected)","","**未完了の装飾","",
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
assert.ok(richWork.ok&&richWork.deferred.length===0);
assert.ok(richWork.manifest.fields.some(f=>f.text==="参照"));
const route=require("node:fs").readFileSync("src/app/api/works/page-translations/route.ts","utf8");
assert.match(route,/auth\.getUser\(token\)/);
assert.match(route,/\.eq\("id",pageId\)\.eq\("owner",userId\)/);
assert.match(route,/\.eq\("revision",access\.page\.revision\)/);
assert.match(route,/putPageEdition\(state,edition,expected\)/);
assert.doesNotMatch(route,/parari_page_translations/);
assert.match(route,/deferred\.length \|\| !manifest\.fields\.length/);
assert.match(route,/private, no-store/);
console.log("PASS: saved source manifests, opt-in, source revision, and draft API wiring.");


// Full round trip through the real compiler and existing renderer.
const {applyPageTranslation,validatePageTranslatedText}=require("../src/lib/parari/i18n/pageTranslationFields.ts");
const {UI_LOCALES}=require("../src/lib/parari/i18n/locale.ts");
const {ParariViewer}=require("../src/components/parari/viewer-v2/ParariViewer.tsx");
const React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
const {JSDOM}=require("jsdom");
const source=[
 "[PAGE]","title: 元タイトル","subtitle: 副題","multilingual: true","sourceLocale: ja","mainImage: https://example.com/cover.jpg","",
 "[T pstyle.width=75]","## 見出し","","本文です。","",
 "[BUTTON:red:right pstyle.width=50] 詳しくはこちら | https://example.com/button","",
 "[IMAGE] https://example.com/image.jpg","[CAPTION] 写真説明","",
 "[TABLE]","caption: 表の説明","header: true","widths: 3000,7000","alignments: center,left;left,right","cellStyles: bold+bg:blue,-;-,fg:red+underline+bg:yellow","borders: 2,purple","|名前|数量|","|りんご|123|","[/TABLE]","",
 "[NOTICE:danger] 注意","**重要**","",
 "[LINKS:danger] 公式 | https://example.com/official","",
 "[T]","最後の文章"
].join("\n");
const base=compileReaderView(source,work.id);
const ready=buildSavedPageTranslationManifest({...work,content:source});
assert.ok(base&&ready.ok);
assert.deepEqual(ready.deferred,[]);
const baseSnapshot=JSON.stringify(base);
const languageSamples={en:"Translated",ko:"번역된 문장","zh-CN":"翻译文本","zh-TW":"翻譯文字",es:"Traducción", "pt-BR":"Tradução",de:"Übersetzung",fr:"Traduction",it:"Traduzione"};
const originalBlocks=base.blocksBySheetId[base.document.book.sheets[0].id];
for(const {code} of UI_LOCALES.filter(l=>l.code!=="ja")){
  const values=Object.fromEntries(ready.manifest.fields.map((f,i)=>[f.id,languageSamples[code]+" "+i]));
  const edition={version:1,pageId:work.id,grammarVersion:ready.manifest.grammarVersion,sourceRevision:ready.manifest.sourceRevision,locale:code,status:"draft",values};
  const view=applyPageTranslation(base,ready.manifest,edition);
  assert.ok(view,code);
  assert.equal(JSON.stringify(base),baseSnapshot,"do not mutate original reader");
  const blocks=view.blocksBySheetId[view.document.book.sheets[0].id];
  assert.deepEqual(blocks.map(b=>b.kind),originalBlocks.map(b=>b.kind));
  assert.deepEqual(blocks.map(b=>b.style),originalBlocks.map(b=>b.style));
  const button=blocks.find(b=>b.kind==="button");
  assert.equal(button.url,"https://example.com/button");
  assert.equal(button.align,"right");
  const image=blocks.find(b=>b.kind==="image");
  assert.equal(image.src,"https://example.com/image.jpg");
  const table=blocks.find(b=>b.kind==="table");
  assert.equal(table.rows[1][1],"123");
  assert.deepEqual(table.rows.map(row=>row.length),[2,2]);
  assert.deepEqual(table.columnWidths,[3000,7000]);
  assert.deepEqual(table.cellAlignments,[["center","left"],["left","right"]]);
  assert.deepEqual(table.cellStyles,[[{weight:"bold",background:"blue"},{}],[{},{underline:true,color:"red",background:"yellow"}]]);
  assert.deepEqual(table.borders,{width:2,color:"purple"});
  assert.doesNotMatch(JSON.stringify(ready.manifest.fields),/3000|7000|center,left|left,right/);
  const title=blocks.find(b=>b.kind==="pageInfo").data.title;
  assert.equal(view.document.book.title,title);
  assert.equal(view.document.book.sheets[0].title,title);
  assert.match(blocks.find(b=>b.kind==="text").text,/^## /);
  const doc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",workId:work.id,compiledReader:view}))).window.document;
  assert.ok(doc.body.textContent.includes(languageSamples[code]));
  assert.ok(doc.querySelector('a[href="https://example.com/button"]'));
  assert.ok(doc.querySelector('img[src="https://example.com/image.jpg"]'));
  assert.equal(doc.querySelector('table col').style.width,'30%');
  assert.equal(doc.querySelector('table th').style.textAlign,'center');
  assert.equal(doc.querySelectorAll('table td')[1].style.textAlign,'right');
  assert.equal(doc.querySelector('table th').style.backgroundColor,'rgb(209, 233, 251)');
  assert.equal(doc.querySelectorAll('table td')[1].style.color,'rgb(220, 38, 38)');
  assert.equal(doc.querySelectorAll('table td')[1].style.textDecoration,'underline');
  assert.equal(doc.querySelectorAll('table td')[1].style.borderWidth,'2px');
  assert.equal(doc.querySelectorAll('table td')[1].style.borderColor,'rgb(147, 51, 234)');
  assert.doesNotMatch(JSON.stringify(ready.manifest.fields),/bg:blue|fg:red|borders:|cellStyles:/);
  assert.ok([...doc.querySelectorAll("strong")].some(el=>el.textContent.includes(languageSamples[code])));
  const first=ready.manifest.fields[0].id;
  assert.equal(applyPageTranslation(base,ready.manifest,{...edition,values:{...values,[first]:"[[bad]](https://evil.example)"}}),null);
  assert.equal(applyPageTranslation(base,ready.manifest,{...edition,values:{...values,[first]:"a\nb"}}),null);
  assert.equal(applyPageTranslation(base,ready.manifest,{...edition,sourceRevision:"b".repeat(64)}),null);
  assert.equal(applyPageTranslation(base,ready.manifest,{...edition,values:{...values,extra:"bad"}}),null);
}
assert.equal(validatePageTranslatedText("原文","**追加装飾**"),false);
assert.equal(validatePageTranslatedText("原文","example.com"),false);
assert.equal(validatePageTranslatedText("原文","Translated text."),true);
assert.match(route,/applyPageTranslation\(reader,manifest,input\.edition\)/);
assert.match(route,/get\("preview"\)==="1"/);
console.log("PASS: nine translated reader projections, title synchronization, layout/URL preservation and unsafe translation rejection.");


// TEXT inline grammar: keep every delimiter and URL from the source.
const inlineSource=work.content+"\n\n⟦a:center⟧⟦s:150+bold+underline|拡大⟧\n\n⟦bg:green+s:120+bold+blue|着色⟧\n\n⟦st|削除⟧ ⟦bg:yellow+strike|訂正⟧\n\n**重要** *斜体* !!blue+bold|青色!! [[参照]](https://example.com/path) [[注釈]]{補足説明} [[漢字|かんじ]] [[https://example.com/left|左リンク]] [[右リンク|/local]]";
const inlineReady=buildSavedPageTranslationManifest({...work,content:inlineSource});
assert.ok(inlineReady.ok);
assert.deepEqual(inlineReady.deferred,[]);
const labels={"削除":"Removed","訂正":"Corrected","着色":"Highlight","拡大":"Large","日本語":"Title","本文です。":"Body","重要":"Important","斜体":"Italic","青色":"Blue","参照":"Reference","注釈":"Note","補足説明":"Explanation","漢字":"Kanji","かんじ":"kanji","左リンク":"Left","右リンク":"Right"};
const inlineFields=inlineReady.manifest.fields;
assert.ok(inlineFields.some(f=>f.id.endsWith(".ruby.reading")&&f.text==="かんじ"));
assert.ok(inlineFields.some(f=>f.id.endsWith(".note.body")&&f.text==="補足説明"));
assert.doesNotMatch(JSON.stringify(inlineFields),/https:|\/local|blue\+bold/);
const inlineValues=Object.fromEntries(inlineFields.map(f=>[f.id,labels[f.text.trim()]??f.text]));
const inlineEdition={version:1,pageId:work.id,grammarVersion:inlineReady.manifest.grammarVersion,sourceRevision:inlineReady.manifest.sourceRevision,locale:"en",status:"draft",values:inlineValues};
const inlineReader=compileReaderView(inlineSource,work.id);
const inlineResult=applyPageTranslation(inlineReader,inlineReady.manifest,inlineEdition);
assert.ok(inlineResult);
const inlineText=inlineResult.blocksBySheetId[inlineResult.document.book.sheets[0].id].find(b=>b.kind==="text").text;
assert.ok(inlineText.includes("⟦a:center⟧⟦s:150+bold+underline|Large⟧"));
assert.ok(inlineText.includes("⟦bg:green+s:120+bold+blue|Highlight⟧"));
assert.ok(inlineText.includes("**Important** *Italic* !!blue+bold|Blue!! [[Reference]](https://example.com/path) [[Note]]{Explanation} [[Kanji|kanji]] [[https://example.com/left|Left]] [[Right|/local]]"));
const inlineDoc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",workId:work.id,compiledReader:inlineResult}))).window.document;
assert.ok([...inlineDoc.querySelectorAll("strong")].some(e=>e.textContent==="Important"));
assert.ok([...inlineDoc.querySelectorAll("em")].some(e=>e.textContent==="Italic"));
assert.ok(inlineDoc.querySelector('a[href="https://example.com/path"]'));
assert.ok(inlineDoc.querySelector('a[href="https://example.com/left"]'));
assert.ok(inlineDoc.querySelector('a[href="/local"]'));
assert.ok(inlineText.includes("⟦st|Removed⟧ ⟦bg:yellow+strike|Corrected⟧"));
assert.ok([...inlineDoc.querySelectorAll("s")].some(e=>e.textContent==="Removed"));
assert.ok(inlineFields.some(f=>f.id.endsWith(".strike")&&f.text==="削除"));
const linkField=inlineFields.find(f=>f.id.endsWith(".link.label"));
for(const bad of ["https://evil.example","/evil","example.xyz","[[bad]]","**bad**","bad\nline"]) {
  assert.equal(applyPageTranslation(inlineReader,inlineReady.manifest,{...inlineEdition,values:{...inlineValues,[linkField.id]:bad}}),null);
}
assert.equal(applyPageTranslation(inlineReader,inlineReady.manifest,{...inlineEdition,grammarVersion:"page-i18n-v1"}),null);
console.log("PASS: shared TEXT inline grammar, protected links, emphasis, color, note and ruby fields.");


// Canonical SSOT is the sole source of both original and language editions.
const {splitPageTranslationSsot,joinPageTranslationSsot,putPageEdition,currentPageEdition,storedPageEdition}=require("../src/lib/parari/i18n/pageTranslationSsot.ts");
const {resolvePageTranslationSource,reconcilePageTranslationSource}=require("../src/lib/parari/i18n/pageTranslationSource.ts");
const canonicalSource=work.content;
const initial=resolvePageTranslationSource(canonicalSource);
const initialManifest=buildSavedPageTranslationManifest(work).manifest;
const draftEdition={version:1,pageId:work.id,grammarVersion:initialManifest.grammarVersion,sourceRevision:initialManifest.sourceRevision,
 locale:"en",status:"draft",values:Object.fromEntries(initialManifest.fields.map(f=>[f.id,"Translated "+f.id.replace(/\./g," ")]))};
const withDraft=putPageEdition(initial.state,draftEdition,null);
assert.ok(withDraft);
assert.equal(putPageEdition(withDraft,draftEdition,null),null);
const withPublished=putPageEdition(withDraft,{...draftEdition,status:"published"},null);
const canonical=joinPageTranslationSsot(canonicalSource,withPublished);
const unpacked=splitPageTranslationSsot(canonical);
assert.equal(unpacked.source,canonicalSource);
assert.deepEqual(unpacked.state,withPublished);
assert.equal(resolvePageTranslationSource(canonical).sourceRevision,initialManifest.sourceRevision);
assert.deepEqual(buildSavedPageTranslationManifest({...work,content:canonical}).manifest,initialManifest);
assert.deepEqual(compileReaderView(canonical,work.id),compileReaderView(canonicalSource,work.id));
assert.doesNotMatch(JSON.stringify(compileReaderView(canonical,work.id)),/pageTranslationState|Translated block/);
assert.ok(currentPageEdition(withPublished,storedPageEdition(withPublished,"en","published"),work.id,initialManifest.grammarVersion,initialManifest.sourceRevision));
const changed=reconcilePageTranslationSource(canonical,canonicalSource.replace("本文です。","変更後です。"),work.created_at);
const changedState=resolvePageTranslationSource(changed);
assert.equal(changedState.state.sourceVersion,2);
assert.equal(changedState.state.editions.length,2,"retain stale translations for review");
assert.equal(currentPageEdition(changedState.state,storedPageEdition(changedState.state,"en","published"),work.id,initialManifest.grammarVersion,changedState.sourceRevision),null);
const restored=reconcilePageTranslationSource(changed,canonicalSource,work.created_at);
const restoredState=resolvePageTranslationSource(restored);
assert.equal(restoredState.state.sourceVersion,3);
assert.notEqual(restoredState.sourceRevision,initialManifest.sourceRevision,"A to B to A must not resurrect stale published translations");
assert.equal(currentPageEdition(restoredState.state,storedPageEdition(restoredState.state,"en","published"),work.id,initialManifest.grammarVersion,restoredState.sourceRevision),null);
assert.equal(reconcilePageTranslationSource(canonical,canonicalSource,work.created_at),canonical,"no-op edit keeps state");
const injected=joinPageTranslationSsot(canonicalSource,{...withPublished,editions:[]});
assert.equal(reconcilePageTranslationSource(canonical,injected,work.created_at),canonical,"editor cannot override stored translations");
const disabled=reconcilePageTranslationSource(canonical,canonicalSource.replace("multilingual: true","multilingual: false"),work.created_at);
assert.equal(buildSavedPageTranslationManifest({...work,content:disabled}).ok,false);
assert.equal(splitPageTranslationSsot(disabled).state.editions.length,2);
assert.equal(reconcilePageTranslationSource(canonicalSource,canonicalSource,"2026-12-07T00:00:00+09:00"),canonicalSource);
const broken=canonical.replace(/pageTranslationState: [^\n]+/,"pageTranslationState: broken");
assert.equal(splitPageTranslationSsot(broken).invalid,true);
assert.equal(splitPageTranslationSsot(broken).source,canonicalSource);
assert.throws(()=>reconcilePageTranslationSource(broken,canonicalSource,work.created_at));
assert.throws(()=>reconcilePageTranslationSource(canonical,"[BOOK]\ntitle: changed type",work.created_at));
console.log("PASS: canonical PAGE SSOT round trip, source version, stale publication, restored source, metadata isolation, editor tamper protection and OFF preservation.");


// Publication UI must use explicit approval and the saved current revision.
const publicationUi=require("node:fs").readFileSync("src/app/writing/[id]/translations/page.tsx","utf8");
assert.match(publicationUi,/window\.confirm\(p\[6\]\)/);
assert.match(publicationUi,/action:"publish",locale:target,sourceRevision:state\.manifest\.sourceRevision,expectedRowVersion:state\.rowVersion/);
assert.match(publicationUi,/disabled=\{!canPublish\}/);
assert.match(publicationUi,/const canPublish=.*!state\.stale.*!dirty/);
assert.doesNotMatch(publicationUi,/const canPublish=.*\bpreview\b/);
assert.match(publicationUi,/const canPublish=.*state\.hasDraft.*state\.rowVersion!==null/);
assert.match(publicationUi,/state\.publicationStale/);
assert.match(route,/input\.sourceRevision!==manifest\.sourceRevision/);
assert.match(route,/data\?\.rowVersion!==version/);
assert.match(route,/draftMatchesPublished/);
assert.match(route,/publicationStale/);
const revisedDraft={...draftEdition,values:Object.fromEntries(initialManifest.fields.map(f=>[f.id,"New translation"]))};
const editedDraft=putPageEdition(withPublished,revisedDraft,1);
assert.ok(editedDraft);
assert.deepEqual(storedPageEdition(editedDraft,"en","published").values,draftEdition.values);
assert.deepEqual(storedPageEdition(editedDraft,"en","draft").values,revisedDraft.values);
assert.equal(putPageEdition(editedDraft,revisedDraft,1),null);
console.log("PASS: explicit publication with optional preview, revision guard and independent published/draft editions.");


// Keep the content language control on the existing reader toolbar line.
const languageControl=React.createElement("select",{"aria-label":"Content language",defaultValue:"en"},React.createElement("option",{value:"en"},"English"),React.createElement("option",{value:"ja"},"日本語"));
const toolbarDoc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",workId:work.id,compiledReader:base,contentLanguageControl:languageControl}))).window.document;
const languageSelect=toolbarDoc.querySelector('select[aria-label="Content language"]');
assert.ok(languageSelect&&languageSelect.closest("header"),"language control belongs to the existing reader header");
assert.ok(languageSelect.parentElement.className.includes("items-center"));
assert.ok(languageSelect.parentElement.querySelector("button"),"settings button shares language control row");
const normalDoc=new JSDOM(renderToStaticMarkup(React.createElement(ParariViewer,{content:"",workId:work.id,compiledReader:base}))).window.document;
assert.equal(normalDoc.querySelector('select[aria-label="Content language"]'),null);
console.log("PASS: optional content language control shares existing reader toolbar row.");


// PAGEINFO default width matches TEXT; explicit author-selected widths survive.
const {SafeReaderBody}=require("../src/components/parari/viewer-v2/SafeReaderBody.tsx");
const titleFixture=compileReaderView("[PAGE]\ntitle: Alignment test\n\n[T]\nBody alignment",work.id);
const titleBlocks=titleFixture.blocksBySheetId[titleFixture.document.book.sheets[0].id];
function titleFrameClass(blocks) {
  const rendered=new JSDOM(renderToStaticMarkup(React.createElement(SafeReaderBody,{blocks}))).window.document;
  const header=rendered.querySelector("header");
  assert.ok(header);
  return header.parentElement.className;
}
assert.match(titleFrameClass(titleBlocks),/\bw-full\b/);
assert.doesNotMatch(titleFrameClass(titleBlocks),/sm:w-\[90%\]/);
const explicit=titleBlocks.map(b=>b.kind==="pageInfo"?{...b,style:{...b.style,width:"75"}}:b);
assert.match(titleFrameClass(explicit),/sm:w-\[75%\]/);
const writingSource=require("node:fs").readFileSync("src/app/writing/[id]/page.tsx","utf8");
assert.match(writingSource,/aria-label=\{t\("studio.removeImage"\)\}/);
assert.match(writingSource,/<span aria-hidden="true">×<\/span>/);
assert.doesNotMatch(writingSource,/\n\s*\{t\("studio.removeImage"\)\}\s*\n/);
console.log("PASS: PAGE title default alignment, explicit width and icon-only Writing image removal.");


// Indexed footer supports legacy reads, byte-exact source and lazy selected values.
const {readPageTranslationFooter,pageTranslationSourceOnly}=require("../src/lib/parari/i18n/pageTranslationSsot.ts");
assert.ok(canonical.startsWith(canonicalSource+"\npageTranslationData:\n"));
const footer=readPageTranslationFooter(canonical);
assert.ok(footer&&!footer.invalid);
assert.equal(footer.source,canonicalSource);
assert.deepEqual(footer.readEdition(0),withPublished.editions[0]);
assert.deepEqual(footer.readEdition(1),withPublished.editions[1]);
const oldInline=canonicalSource.replace("\n","\npageTranslationState: "+JSON.stringify(withPublished)+"\n");
assert.deepEqual(splitPageTranslationSsot(oldInline),{source:canonicalSource,state:withPublished,invalid:false});
assert.equal(pageTranslationSourceOnly(oldInline),canonicalSource);
assert.equal(pageTranslationSourceOnly(canonical),canonicalSource);
const corruptValues=canonical.slice(0,canonical.lastIndexOf("\n")+1)+"not JSON";
const lazy=readPageTranslationFooter(corruptValues);
assert.ok(lazy&&!lazy.invalid);
assert.deepEqual(lazy.readEdition(0),withPublished.editions[0]);
assert.equal(lazy.readEdition(1),null);
assert.equal(splitPageTranslationSsot(corruptValues).invalid,true);
assert.equal(pageTranslationSourceOnly(corruptValues),canonicalSource);
for(const edgeSource of [canonicalSource+"\n",canonicalSource.replace(/\n/g,"\r\n"),canonicalSource+"\n絵文字😀"]){
  const encoded=joinPageTranslationSsot(edgeSource,withPublished);
  assert.equal(splitPageTranslationSsot(encoded).source,edgeSource);
  assert.equal(pageTranslationSourceOnly(encoded),edgeSource);
}
console.log("PASS: indexed footer, selective lazy decoding, legacy migration and exact source boundaries.");


// One SSOT input; full saved translations may be copied only on demand.
const inspectorSource=require("node:fs").readFileSync("src/components/parari/writing/CanonicalSsotInspector.tsx","utf8");
assert.equal((inspectorSource.match(/<textarea\b/g)||[]).length,1);
assert.match(inspectorSource,/value=\{source\} readOnly=\{readOnly\} onChange=\{e=>\{if\(!readOnly\)onChangeSource\(e\.target\.value\);\}\}/);
assert.match(inspectorSource,/async function copyCanonical\(\)/);
assert.match(inspectorSource,/if\(!allowCanonicalCopy\|\|busy\)return/);
assert.match(inspectorSource,/user\.id!==ownerId/);
assert.match(inspectorSource,/\.select\("content,revision"\)/);
assert.match(inspectorSource,/\.eq\("owner",ownerId\)/);
assert.match(inspectorSource,/navigator\.clipboard\.writeText\(data\.content\)/);
assert.match(inspectorSource,/onClick=\{\(\)=>void copyCanonical\(\)\}/);
assert.doesNotMatch(inspectorSource,/canonicalOpen|value=\{snapshot\.content\}/);
assert.match(writingSource,/showInternalSsotUi && work \?/);
assert.match(writingSource,/<CanonicalSsotInspector workId=\{work\.id\}/);
assert.match(writingSource,/source=\{ssot\} onChangeSource=\{scheduleSave\}/);
assert.match(writingSource,/loadedSsot = pageTranslationSourceOnly/);
console.log("PASS: single SSOT editor and owner-checked explicit full translation copy.");


// A publication policy is not an original-text edit. Preserve all editions,
// source digest, source revision and the original bytes through every save.
for(const policy of ["original","visitor","it"]){
 const next=reconcilePageTranslationSource(canonical,canonicalSource,work.created_at,policy);
 const resolved=resolvePageTranslationSource(next);
 assert.equal(resolved.source,canonicalSource);
 assert.equal(resolved.sourceRevision,initialManifest.sourceRevision);
 assert.deepEqual(resolved.state.editions,withPublished.editions);
 assert.equal(resolved.state.sourceVersion,withPublished.sourceVersion);
 assert.equal(readPageTranslationFooter(next).index.openingLanguage,policy);
 assert.equal(reconcilePageTranslationSource(next,canonicalSource,work.created_at),next);
 const edited=reconcilePageTranslationSource(next,canonicalSource+"\\n追加",work.created_at);
 assert.equal(resolvePageTranslationSource(edited).state.openingLanguage,policy);
 assert.equal(resolvePageTranslationSource(edited).state.sourceVersion,withPublished.sourceVersion+1);
}
assert.throws(()=>reconcilePageTranslationSource(canonical,canonicalSource,work.created_at,"invalid"));
assert.throws(()=>reconcilePageTranslationSource(canonicalSource,canonicalSource,"2026-12-07T00:00:00+09:00","it"));
console.log("PASS: publication-only language policy preserves original bytes, revision and published editions.");


// Batch draft construction must preserve the existing published edition and
// the original revision. This uses the same real projection and save helpers.
const {batchTargetLocales,batchTranslationRequest,decodeBatchTranslation}=require("../src/lib/parari/i18n/batchPageTranslation.ts");
const batchRequest=JSON.parse(batchTranslationRequest(initialManifest));
const batchResponse={...batchRequest.response,translations:Object.fromEntries(batchTargetLocales(initialManifest).map(l=>[l,Object.fromEntries(initialManifest.fields.map(f=>[f.id,"Translated text"]))]))};
const batchEditions=decodeBatchTranslation(initialManifest,batchResponse);
assert.equal(batchEditions.length,9);
let batchState=withPublished;
const batchReader=compileReaderView(canonicalSource,work.id);
for(const edition of batchEditions){
 assert.ok(applyPageTranslation(batchReader,initialManifest,edition));
 batchState=putPageEdition(batchState,edition,storedPageEdition(batchState,edition.locale,"draft")?.rowVersion??null);
 assert.ok(batchState);
}
assert.equal(batchState.editions.filter(e=>e.status==="draft").length,9);
assert.deepEqual(batchState.editions.filter(e=>e.status==="published"),withPublished.editions.filter(e=>e.status==="published"));
const batchCanonical=joinPageTranslationSsot(canonicalSource,batchState);
assert.equal(resolvePageTranslationSource(batchCanonical).sourceRevision,initialManifest.sourceRevision);
assert.equal(splitPageTranslationSsot(batchCanonical).source,canonicalSource);
console.log("PASS: nine draft batch preserves all existing publications, original source and revision.");


// Bulk publication is explicit and atomic, and never needs a prior preview.
const {pendingPagePublicationLocales,prepareBatchPublication}=require("../src/lib/parari/i18n/batchPageTranslation.ts");
const pending=pendingPagePublicationLocales(initialManifest,batchState);
assert.equal(pending.length,9);
const validate=edition=>Boolean(applyPageTranslation(batchReader,initialManifest,edition));
assert.equal(prepareBatchPublication(initialManifest,batchState,pending.slice(1),validate),null);
assert.equal(prepareBatchPublication(initialManifest,batchState,[...pending].reverse(),validate),null);
assert.equal(prepareBatchPublication(initialManifest,batchState,pending,e=>e.locale!==pending[4]),null);
assert.deepEqual(batchState.editions.filter(e=>e.status==="published"),withPublished.editions.filter(e=>e.status==="published"));
const bulkPublished=prepareBatchPublication(initialManifest,batchState,pending,validate);
assert.ok(bulkPublished);
assert.equal(bulkPublished.state.editions.filter(e=>e.status==="published").length,9);
assert.deepEqual(bulkPublished.state.editions.filter(e=>e.status==="draft"),batchState.editions.filter(e=>e.status==="draft"));
assert.deepEqual(pendingPagePublicationLocales(initialManifest,bulkPublished.state),[]);
assert.equal(prepareBatchPublication(initialManifest,bulkPublished.state,pending,validate),null);
const editedBatchSource=reconcilePageTranslationSource(joinPageTranslationSsot(canonicalSource,bulkPublished.state),canonicalSource+"\nNew text",work.created_at);
const newBatchManifest=buildSavedPageTranslationManifest({...work,content:editedBatchSource}).manifest;
assert.deepEqual(pendingPagePublicationLocales(newBatchManifest,resolvePageTranslationSource(editedBatchSource).state),[]);
assert.equal(resolvePageTranslationSource(joinPageTranslationSsot(canonicalSource,bulkPublished.state)).sourceRevision,initialManifest.sourceRevision);
console.log("PASS: optional preview, atomic publication of all pending drafts, no-op and stale rejection, existing source and drafts preserved.");
