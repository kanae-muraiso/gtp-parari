const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const original = require.extensions[".ts"];
require.extensions[".ts"] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"), {
  compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText, f);
try {
  const {UI_LOCALES} = require("../src/lib/parari/i18n/locale.ts");
  const {isPageTranslationManifest,isCompletePageEdition,selectPageContentLocale,isPageLocalizationEligible,isPageLocalizationEnabled,PAGE_TRANSLATION_GRAMMAR} =
    require("../src/lib/parari/i18n/pageContentLocale.ts");
  const manifest = {version:1,pageId:"page-1",createdAt:"2026-12-08T00:00:00+09:00",multilingual:true,grammarVersion:PAGE_TRANSLATION_GRAMMAR,sourceRevision:"a".repeat(64),sourceLocale:"ja",
    fields:[{id:"title",text:"題名"},{id:"block.1.text",text:"本文"}]};
  const en = {version:1,pageId:manifest.pageId,grammarVersion:manifest.grammarVersion,sourceRevision:manifest.sourceRevision,locale:"en",
    status:"published",values:{title:"Title","block.1.text":"Body"}};
  assert.ok(isPageLocalizationEligible("2026-12-08T00:00:00+09:00"));
  assert.ok(isPageLocalizationEligible("2026-12-07T15:00:00Z"));
  assert.equal(isPageLocalizationEligible("2026-12-07T14:59:59.999Z"),false);
  for(const bad of [null,undefined,"2026-12-08","invalid","2026-12-08T00:00:00"])assert.equal(isPageLocalizationEligible(bad),false);
  assert.equal(isPageTranslationManifest({...manifest,createdAt:"2026-12-07T14:59:59Z"}),false);
  assert.equal(isPageTranslationManifest({...manifest,grammarVersion:"future"}),false);
  assert.equal(isPageTranslationManifest({...manifest,grammarVersion:undefined}),false);
  assert.equal(isCompletePageEdition(manifest,{...en,grammarVersion:"future"}),false);
  assert.ok(isPageLocalizationEnabled(manifest.createdAt,true));
  assert.equal(isPageLocalizationEnabled("2026-12-07T14:59:59Z",true),false);
  for(const flag of [false,undefined,null,"true",1]) {
    assert.equal(isPageLocalizationEnabled(manifest.createdAt,flag),false);
    const disabled={...manifest,multilingual:flag};
    assert.equal(isPageTranslationManifest(disabled),false);
    assert.equal(isCompletePageEdition(disabled,en),false);
    assert.deepEqual(selectPageContentLocale(disabled,[en],"en").availableLocales,[]);
    assert.equal(selectPageContentLocale(disabled,[en],"en").mode,"original");
  }
  assert.ok(isPageTranslationManifest(manifest));
  assert.ok(isCompletePageEdition(manifest,en));
  assert.equal(selectPageContentLocale(manifest,[en],"en-US").edition,en);
  assert.equal(selectPageContentLocale(manifest,[en],"ja").mode,"original");
  assert.deepEqual(selectPageContentLocale(manifest,[en],"de").availableLocales,["ja","en"]);
  assert.equal(selectPageContentLocale(manifest,[en],"de").displayedLocale,"ja");
  assert.equal(selectPageContentLocale(manifest,[en],"de").mode,"fallback");
  for (const invalid of [
    {...en,sourceRevision:"b".repeat(64)}, {...en,pageId:"other"}, {...en,locale:"ja"},
    {...en,locale:"ru"}, {...en,values:{title:"Title"}}, {...en,values:{...en.values,extra:"No"}},
    {...en,values:{title:" ","block.1.text":"Body"}}, {...en,values:{title:42,"block.1.text":"Body"}},
    {...en,values:Object.assign(Object.create({title:"Inherited"}),{"block.1.text":"Body"})}
  ]) {
    assert.equal(isCompletePageEdition(manifest,invalid),false);
    assert.equal(selectPageContentLocale(manifest,[invalid],"en").edition,null);
  }
  assert.equal(selectPageContentLocale(manifest,[{...en,status:"draft"}],"en").edition,null);
  assert.equal(selectPageContentLocale(manifest,[en,en],"en").edition,null);
  assert.equal(isPageTranslationManifest({...manifest,fields:[...manifest.fields,manifest.fields[0]]}),false);
  assert.equal(isPageTranslationManifest({...manifest,fields:[{id:"__proto__",text:"bad"}]}),false);
  assert.equal(isPageTranslationManifest({...manifest,sourceRevision:"timestamp"}),false);
  const legacy = {...manifest,sourceLocale:null};
  assert.equal(isCompletePageEdition(legacy,en),false);
  assert.equal(selectPageContentLocale(legacy,[en],"en").displayedLocale,null);
  assert.deepEqual(selectPageContentLocale(legacy,[en],"en").availableLocales,[]);
  for (const {code} of UI_LOCALES) {
    const origin = {...manifest,sourceLocale:code};
    assert.equal(selectPageContentLocale(origin,[],code).displayedLocale,code);
    const editions = UI_LOCALES.filter(l=>l.code!==code).map(l=>({...en,locale:l.code}));
    assert.equal(selectPageContentLocale(origin,editions,code).availableLocales.length,10);
    for (const edition of editions) {
      assert.equal(selectPageContentLocale(origin,editions,edition.locale).edition,edition);
    }
  }
  const writing = fs.readFileSync("src/app/writing/[id]/page.tsx","utf8");
  const composer = fs.readFileSync("src/components/parari/mvp/PagePanelComposer.tsx","utf8");
  const card = fs.readFileSync("src/components/parari/editor-v2/PanelBlockCard.tsx","utf8");
  const editor = fs.readFileSync("src/components/parari/panels/pageinfo/PageInfoPanelEditor.tsx","utf8");
  assert.ok(writing.includes('id,owner,title,content,revision,visibility,created_at'));
  assert.ok(writing.includes('isPageLocalizationEligible(work.created_at)'));
  assert.match(writing,/pageLocalizationEligible=\{!isInstantNew&&!multilingualExtension.loading && multilingualExtension.enabled/);
  const readRoute=fs.readFileSync("src/app/api/works/share-read/route.ts","utf8");
  assert.doesNotMatch(readRoute,/parari_extension_multilingual|useMultilingualExtension/);
  assert.ok(composer.includes('pageLocalizationEligible = false'));
  assert.ok(composer.includes('!bookPage && !hasBookInfo && mode === "page"'));
  assert.ok(card.includes('pageLocalizationEligible={pageLocalizationEligible}'));
  assert.ok(editor.includes('pageLocalizationEligible = false'));
  assert.ok(editor.includes('getMetaValue(fields, ["multilingual"], "") === "true"'));
  assert.ok(editor.includes('updateMeta("multilingual",String(event.currentTarget.checked))'));
  assert.ok(editor.includes('updateMeta("sourceLocale",event.currentTarget.value)'));
  assert.ok(editor.includes('UI_LOCALES.map'));
  const {preparePageTranslationDraft,decodePageTranslationRow,PAGE_TRANSLATION_MAX_BYTES} = require("../src/lib/parari/i18n/pageTranslationStorage.ts");
  assert.equal(preparePageTranslationDraft(manifest,en),null,"cannot save a client-supplied published edition");
  const draft={...en,status:"draft"};
  const storage=preparePageTranslationDraft(manifest,draft);
  assert.ok(storage);
  assert.deepEqual(decodePageTranslationRow(manifest,storage),draft);
  assert.deepEqual(decodePageTranslationRow(manifest,{...storage,status:"published"}),en);
  for(const bad of [
    {...storage,source_locale:"ko"}, {...storage,source_revision:"b".repeat(64)},
    {...storage,page_id:"other"}, {...storage,grammar_version:"future"}, {...storage,status:"invalid"},
    {...storage,translated_values:{title:"missing field"}}
  ]) assert.equal(decodePageTranslationRow(manifest,bad),null);
  assert.equal(preparePageTranslationDraft({...manifest,multilingual:false},draft),null);
  assert.equal(preparePageTranslationDraft(manifest,{...draft,values:{...draft.values,title:"漢".repeat(PAGE_TRANSLATION_MAX_BYTES)}}),null);
  assert.equal(decodePageTranslationRow(manifest,{...storage,translated_values:{...storage.translated_values,title:"漢".repeat(PAGE_TRANSLATION_MAX_BYTES)}}),null);
  const migration=fs.readFileSync("supabase/migrations/20261208114415_page_content_translation_storage.sql","utf8");
  assert.match(migration,/enable row level security/);
  assert.match(migration,/revoke all on table public.parari_page_translations from public, anon, authenticated/);
  assert.match(migration,/primary key \(page_id, locale, status\)/);
  const manager = fs.readFileSync("src/app/writing/[id]/translations/page.tsx","utf8");
  assert.ok(writing.includes('await flushSave()) router.push'));
  assert.ok(editor.includes('onClick={onOpenPageTranslations}'));
  assert.ok(manager.includes('manifest.fields'));
  assert.ok(manager.includes('expectedRowVersion:state.rowVersion'));
  assert.ok(manager.includes('edition.status!=="draft"'));
  assert.ok(manager.includes('&preview=1'));
  assert.ok(manager.includes('Authorization:"Bearer "+session.access_token'));
  assert.ok(manager.includes('input!==savedInput'));
  assert.ok(manager.includes('navigator.clipboard.writeText(translationRequest())'));
  assert.ok(!manager.includes('api.openai.com'));
  const {explicitContentLanguage,contentLanguageOptions,resolveOpeningLanguage,isPageOpeningLanguage}=require("../src/lib/parari/i18n/pageViewerLanguage.ts");
  for(const query of ["","?lang=ja","?lang=en","?contentLang=bad","?contentLang="])assert.equal(explicitContentLanguage(query),null);
  for(const {code} of UI_LOCALES)assert.equal(explicitContentLanguage("?lang=ja&contentLang="+encodeURIComponent(code)),code);
  const englishOrigin={...manifest,sourceLocale:"en"};
  const japanese={...en,locale:"ja"};
  assert.equal(selectPageContentLocale(englishOrigin,[japanese],explicitContentLanguage("?lang=ja")).displayedLocale,"en");
  assert.equal(selectPageContentLocale(englishOrigin,[japanese],explicitContentLanguage("?contentLang=ja")).displayedLocale,"ja");
  assert.equal(selectPageContentLocale(englishOrigin,[japanese],explicitContentLanguage("?contentLang=ko")).displayedLocale,"en");
  for(const {code} of UI_LOCALES){
    for(const ui of UI_LOCALES){
      const options=contentLanguageOptions(code,UI_LOCALES.map(l=>l.code),ui.code);
      assert.equal(options[0].code,code);
      assert.match(options[0].label,/\(.+\)$/);
      assert.equal(options.length,10);
      assert.equal(new Set(options.map(l=>l.code)).size,10);
      assert.equal(contentLanguageOptions(code,[code],ui.code).length,1);
    }
  }
  assert.equal(contentLanguageOptions("en",["ja","en"],"ja")[0].label,"English (原文)");
  const publicPage=fs.readFileSync("src/app/p/[id]/page.tsx","utf8");
  assert.match(publicPage,/visitorSuffix="&visitorLang="\+encodeURIComponent\(getPreferredUiLocale\(\)\)/);
  assert.equal(resolveOpeningLanguage("en","original",null,"ja"),"en");
  assert.equal(resolveOpeningLanguage("en","visitor",null,"ja"),"ja");
  assert.equal(resolveOpeningLanguage("en","it",null,"ja"),"it");
  assert.equal(resolveOpeningLanguage("en","it","ko","ja"),"ko");
  assert.equal(resolveOpeningLanguage("en","visitor",null,"bad"),"en");
  assert.equal(resolveOpeningLanguage("en",undefined,null,"ja"),"en");
  assert.equal(isPageOpeningLanguage("fixed"),false);
  assert.equal(selectPageContentLocale(englishOrigin,[japanese],resolveOpeningLanguage("en","it",null,"ja")).displayedLocale,"en");
  assert.match(publicPage,/requested=contentLang\?\?explicitContentLanguage\(window\.location\.search\)/);
  assert.match(publicPage,/requestedSuffix=requested\?/);
  assert.match(publicPage,/<PublicPageReader key=\{id\} id=\{id\}/);
  assert.match(publicPage,/contentLanguageOptions\(localization\.sourceLocale,localization\.availableLocales,uiLocale\)/);
  const {emptyManualDraft,readManualDraft,updateManualDraft,manualDraftProgress}=require("../src/lib/parari/i18n/manualPageTranslation.ts");
  for(const {code} of UI_LOCALES.filter(l=>l.code!==manifest.sourceLocale)){
    const blank=emptyManualDraft(manifest,code);
    assert.deepEqual(manualDraftProgress(manifest,blank),{filled:0,total:2,complete:false});
    assert.deepEqual(readManualDraft(JSON.stringify(blank),manifest,code),blank);
    const partial=updateManualDraft(blank,"title","Translated title");
    assert.deepEqual(manualDraftProgress(manifest,partial),{filled:1,total:2,complete:false});
    assert.equal(blank.values.title,"");
    assert.equal(updateManualDraft(partial,"__proto__","bad"),partial);
    const full=updateManualDraft(partial,"block.1.text","Translated body");
    assert.deepEqual(manualDraftProgress(manifest,full),{filled:2,total:2,complete:true});
    assert.ok(preparePageTranslationDraft(manifest,full));
    assert.equal(readManualDraft(JSON.stringify({...full,sourceRevision:"b".repeat(64)}),manifest,code),null);
    assert.equal(readManualDraft(JSON.stringify({...full,status:"published"}),manifest,code),null);
    assert.equal(readManualDraft(JSON.stringify({...full,values:{...full.values,extra:"bad"}}),manifest,code),null);
    assert.equal(readManualDraft(JSON.stringify({...full,values:{title:"incomplete"}}),manifest,code),null);
    assert.equal(readManualDraft("invalid JSON",manifest,code),null);
    const imported=readManualDraft(JSON.stringify(full,null,2),manifest,code);
    assert.deepEqual(imported,full);
    assert.equal(updateManualDraft(imported,"title","Revised title").values["block.1.text"],"Translated body");
  }
  assert.match(manager,/useState<"manual"\|"ai">\("manual"\)/);
  assert.match(manager,/value=\{manualDraft.values\[field.id\]\?\?""\}/);
  assert.match(manager,/setInput\(JSON.stringify\(updateManualDraft/);
  assert.match(manager,/disabled=\{busy\|\|!state.canSaveDraft\|\|!complete\}/);
  console.log("PASS: manual and AI translation drafts share revision, field validation and publication contract.");
  const {batchTargetLocales,batchTranslationRequest,decodeBatchTranslation}=require("../src/lib/parari/i18n/batchPageTranslation.ts");
  for(const {code} of UI_LOCALES){
    const source={...manifest,sourceLocale:code};
    const targets=batchTargetLocales(source);
    assert.equal(targets.length,9);
    assert.ok(!targets.includes(code));
    const request=JSON.parse(batchTranslationRequest(source));
    assert.deepEqual(request.targetLanguages,targets);
    assert.deepEqual(request.fields,source.fields);
    assert.deepEqual(Object.keys(request.response.translations),targets);
    const response={...request.response,translations:Object.fromEntries(targets.map(l=>[l,{title:"Translated title","block.1.text":"Translated text"}]))};
    const editions=decodeBatchTranslation(source,response);
    assert.equal(editions.length,9);
    for(const edition of editions)assert.ok(preparePageTranslationDraft(source,edition));
    const missing={...response.translations};delete missing[targets[0]];
    assert.equal(decodeBatchTranslation(source,{...response,translations:missing}),null);
    assert.equal(decodeBatchTranslation(source,{...response,sourceRevision:"b".repeat(64)}),null);
    assert.equal(decodeBatchTranslation(source,{...response,translations:{...response.translations,[targets[0]]:{title:""}}}),null);
    assert.equal(decodeBatchTranslation(source,{...response,translations:{...response.translations,[code]:{title:"Bad"}}}),null);
    assert.equal(decodeBatchTranslation(source,{...response,translations:{...response.translations,[targets[0]]:{...response.translations[targets[0]],extra:"bad"}}}),null);
  }
  const batchRoute=fs.readFileSync("src/app/api/works/page-translations/route.ts","utf8");
  assert.match(batchRoute,/input.expectedWorkRevision!==access.page.revision/);
  assert.match(batchRoute,/for\(const edition of editions\)/);
  assert.match(batchRoute,/const saved=await persist\(access,next\)/);
  assert.match(batchRoute,/input.action==="publish_batch"/);
  assert.match(batchRoute,/input.expectedWorkRevision!==access.page.revision\|\|input.sourceRevision!==manifest.sourceRevision/);
  assert.match(batchRoute,/edition=>Boolean\(applyPageTranslation\(reader,manifest,edition\)\)/);
  assert.match(batchRoute,/persist\(access,prepared.state\)/);
  assert.match(manager,/action:"publish_batch",locales,sourceRevision:state.manifest.sourceRevision,expectedWorkRevision:state.workRevision/);
  assert.match(manager,/window.confirm\(q\[1\]/);
  assert.match(manager,/navigator.clipboard.writeText\(batchTranslationRequest\(state.manifest\)\)/);
  assert.match(manager,/action:"save_batch",batch,expectedWorkRevision:state.workRevision/);
  assert.match(manager,/window.confirm\(b\[4\]\)/);
  console.log("PASS: nine-language batch request for all source locales, complete bundle validation, atomic save wiring and draft-only confirmation.");
  console.log("PASS: original-first opening, explicit language URL, fallback, work isolation, ten localized original labels.");
  console.log("PASS: PAGE localization contract, ten source locales, complete editions, stale/draft/malformed rejection and legacy fallback.");
} finally {
  if(original) require.extensions[".ts"]=original; else delete require.extensions[".ts"];
}
