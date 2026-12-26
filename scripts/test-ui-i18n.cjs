const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
const original=require.extensions[".ts"];
require.extensions[".ts"]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
try{
 const {UI_LOCALES,normalizeUiLocale,resolveUiLocale,legacyUiLanguage,supportedPageLocale,localizedHref}=require("../src/lib/parari/i18n/locale.ts");
 const {dictionaries,translate}=require("../src/lib/parari/i18n/messages.ts");
 const {extensionCatalog}=require("../src/lib/parari/extensions/catalog.ts");
 const {videoCurrencyForLanguage,videoPriceAmount}=require("../src/lib/billing/videoMixerPricing.ts");
 assert.equal(UI_LOCALES.length,10);assert.equal(new Set(UI_LOCALES.map(x=>x.code)).size,10);
 for(const [input,expected] of [["zh-Hant-HK","zh-TW"],["zh-SG","zh-CN"],["zh-Hans","zh-CN"],["pt-PT","pt-BR"],["es-MX","es"],["ko-KR","ko"],["ja-JP","ja"],["de-AT","de"],["fr-CA","fr"],["it-CH","it"]])assert.equal(normalizeUiLocale(input),expected);
 assert.equal(resolveUiLocale("ko","ja","en"),"ko");assert.equal(resolveUiLocale("xx","zh-TW","en"),"zh-TW");assert.equal(resolveUiLocale(null,null,"fr;q=1,es;q=0.8,ko;q=0.9"),"fr");assert.equal(resolveUiLocale(null,null,"ja;q=0,ru"),"en");assert.equal(resolveUiLocale(null,null,["ru","pt-PT"]),"pt-BR");
 for(const {code} of UI_LOCALES){assert.deepEqual(Object.keys(dictionaries[code]).sort(),Object.keys(dictionaries.en).sort());for(const key of Object.keys(dictionaries.en)){assert.ok(translate(code,key).trim());const placeholders=(s)=>[...s.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(m=>m[1]).sort();assert.deepEqual(placeholders(translate(code,key)),placeholders(dictionaries.en[key]),code+" "+key);}for(const tool of extensionCatalog){assert.ok(translate(code,tool.descriptionKey));assert.equal(supportedPageLocale(code,tool.languages),code);}assert.equal(legacyUiLanguage(code),code==="ja"?"ja":"en");const currency=videoCurrencyForLanguage(legacyUiLanguage(code));assert.equal(currency,code==="ja"?"jpy":"usd");assert.equal(videoPriceAmount(currency,"month"),code==="ja"?500:300);assert.equal(videoPriceAmount(currency,"year"),code==="ja"?5000:3000);}
 const old=dictionaries.ko["common.save"];delete dictionaries.ko["common.save"];assert.equal(translate("ko","common.save"),"Save");dictionaries.ko["common.save"]=old;
 assert.equal(localizedHref("/extension?x=1#top","zh-TW"),"/extension?x=1&lang=zh-TW#top");assert.throws(()=>localizedHref("//evil.example","ja"));
 assert.match(fs.readFileSync("src/components/parari/settings/UiLanguage.tsx","utf8"),/t:\(ja:string,en:string\)=>language==="en"\?en:ja/);
 assert.match(fs.readFileSync("src/components/parari/settings/UiLanguage.tsx","utf8"),/legacyUiLanguage\(getPreferredUiLocale\(\)\)/);
 for(const path of ["src/app/video-mixer/page.tsx","src/app/lecture-extractor/LectureMembership.tsx","src/app/packages/page.tsx"])assert.match(fs.readFileSync(path,"utf8"),/legacyUiLanguage\(locale\)/);
 assert.match(fs.readFileSync("src/components/parari/billing/VideoMembership.tsx","utf8"),/JSON\.stringify\(\{plan:"plus",currency,source,language,interval,uiLocale:locale,\.\.\.\(selectedExtension\?\{extensionId:selectedExtension\}:\{\}\)\}\)/);
 const login=fs.readFileSync("src/app/login/page.tsx","utf8");assert.match(login,/lang=\$\{encodeURIComponent\(locale\)\}/);assert.match(login,/localizedHref\(raw,locale\)/);assert.match(login,/TURNSTILE_SITE_KEY && !captchaToken/);
 const callback=fs.readFileSync("src/app/auth/callback/page.tsx","utf8");assert.match(callback,/setPreferredUiLocale\(lang\)/);assert.match(callback,/exchangeCodeForSession\(code\)/);
 const checkout=fs.readFileSync("src/app/api/billing/checkout/route.ts","utf8");assert.match(checkout,/isUiLocale\(body\?\.uiLocale\)&&legacyUiLanguage\(body.uiLocale\)===videoLanguage/);
 const lecture=fs.readFileSync("src/app/lecture-extractor/LectureWorkspace.tsx","utf8");assert.match(lecture,/usePreferredUiLocale\("ja"\)/);assert.doesNotMatch(lecture,/navigator\.language|setLang\(/);assert.match(lecture,/writeLocal\(ownerId,projectKey/);
 const lectureView=fs.readFileSync("src/components/parari/panels/lecture/PersonalLectureViewer.tsx","utf8");assert.match(lectureView,/user\?\.id!==ownerId/);assert.match(lectureView,/findLecture\(ownerId,projectId\)/);
 const mixer=fs.readFileSync("src/components/parari/panels/videoMixer/VideoMixerPanel.tsx","utf8");assert.match(mixer,/usePreferredUiLocale\("ja"\)/);assert.match(mixer,/mixer\.status\.detachConfirm/);assert.match(mixer,/mixer\.status\.restoreSourcesConfirm/);assert.match(mixer,/saveLocalAsset\(scope,role,file/);assert.match(mixer,/restoreLocalAssets\(scope,files/);
 const list=fs.readFileSync("src/components/parari/works/MyWorksList.tsx","utf8");assert.match(list,/msg\("works.localDescription"\)/);assert.match(list,/isLocalToolPage\(w.content\)/);
 const toolbar=fs.readFileSync("src/components/parari/viewer-v2/ReaderToolbar.tsx","utf8");assert.match(toolbar,/reader\.pageTurn/);assert.match(toolbar,/PublicLocaleSelect locale=\{locale\} inPlace/);assert.match(toolbar,/onChangeDisplayMode\("page-turn"\)/);
 const shelf=fs.readFileSync("src/app/my/bookshelf/Bookshelf.tsx","utf8");assert.match(shelf,/t\("shelf\.reading"\)/);assert.match(shelf,/value="to_read"/);assert.match(shelf,/user_shelf_items/);
 // HOME and bookshelf inherit the single locale selector in their shared header.
 const home=fs.readFileSync("src/app/mypage/page.tsx","utf8");
 const workspace=fs.readFileSync("src/components/parari/navigation/WorkspaceLinks.tsx","utf8");
 const header=fs.readFileSync("src/components/parari/navigation/MyAreaHeader.tsx","utf8");
 for(const page of [home,shelf]){assert.match(page,/<MyAreaHeader/);assert.doesNotMatch(page,/<PublicLocaleSelect/);}
 assert.match(header,/<WorkspaceLinks/);assert.equal((workspace.match(/<PublicLocaleSelect/g)||[]).length,1);
 // Run the actual STUDIO tabs component, mocking only hook values and the common tab renderer.
 const React=require("react"),{renderToStaticMarkup}=require("react-dom/server");
 const tabsSource=fs.readFileSync("src/components/parari/navigation/ManagementTabs.tsx","utf8");
 let videoPref={loading:false,enabled:false},lecturePref={loading:false,enabled:false};
 const mocks={
  "@/components/parari/hooks/useParariExperience":{__esModule:true,default:()=>({studioEnabled:true})},
  "@/components/parari/settings/PreferredUiLocale":{usePreferredUiLocale:()=>({t:key=>translate("ja",key)})},
  "@/components/parari/settings/LectureExtensionOption":{useVideoMixerExtension:()=>videoPref,useLectureExtension:()=>lecturePref},
  "@/components/parari/navigation/ParariTabs":{__esModule:true,default:({items})=>React.createElement("nav",null,items.map(item=>React.createElement("a",{key:item.key,href:item.href},item.label)))}
 };
 const tabsModule={exports:{}};
 new Function("require","module","exports",ts.transpileModule(tabsSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),tabsModule,tabsModule.exports);
 const renderTabs=(active="works")=>renderToStaticMarkup(React.createElement(tabsModule.exports.default,{active}));
 const hasLocal=html=>html.includes('href="/my/video-mixer"');
 assert.equal(hasLocal(renderTabs()),false);
 assert.match(renderTabs(),/href="\/my\/studio"/);
 videoPref={loading:true,enabled:true};lecturePref={loading:true,enabled:true};assert.equal(hasLocal(renderTabs()),false);
 videoPref={loading:false,enabled:true};lecturePref={loading:false,enabled:false};assert.equal(hasLocal(renderTabs()),true);
 videoPref={loading:false,enabled:false};lecturePref={loading:false,enabled:true};assert.equal(hasLocal(renderTabs()),true);
 lecturePref={loading:false,enabled:false};assert.equal(hasLocal(renderTabs()),false);
 assert.equal(hasLocal(renderTabs("video")),true);
 console.log("PASS: one language selector on HOME/bookshelf; LOCAL tab only with opt-in or explicit LOCAL access");
 const panels=require("../src/lib/parari/i18n/panelLabels.ts");assert.equal(panels.translatePanelLabel("ko","文章"),"글");assert.equal(panels.translatePanelLabel("es","VIDEO MIXER"),"VIDEO MIXER");assert.equal(panels.translatePanelLabel("en","constructor"),"constructor");
 const editor=fs.readFileSync("src/app/writing/[id]/page.tsx","utf8");assert.match(editor,/legacyRecovery&&!fromVideo&&!focusActive/);const reader=fs.readFileSync("src/components/parari/PublicViewerShell.tsx","utf8");assert.match(reader,/href=\{editHref\}>\{t\("works\.edit"\)\}/);assert.doesNotMatch(reader,/>\s*(Writing|Editing)\s*</);assert.equal(translate("ja","works.edit"),"編集");assert.match(editor,/flushSave/);
 const surface=fs.readFileSync("src/components/parari/writing/WritingSsotSurface.tsx","utf8");assert.match(surface,/parseBlocks\(value\)/);assert.match(surface,/onChange\(before \+ body \+ boundary \+ after\.replace/);
 const {settingsCopy,settingsText}=require("../src/lib/parari/i18n/settingsCopy.ts");
 const {bookInfoCopy,bookInfoText}=require("../src/lib/parari/i18n/bookInfoCopy.ts");
 for(const {code} of UI_LOCALES){for(const [key,row] of Object.entries(settingsCopy)){assert.equal(row.length,10,key);assert.ok(settingsText(code,key).trim());}for(const [key,row] of Object.entries(bookInfoCopy)){assert.equal(row.length,10,key);assert.ok(bookInfoText(code,key).trim());}}
 const settingsHome=fs.readFileSync("src/app/my/settings/page.tsx","utf8");
 assert.match(settingsHome,/<PublicLocaleSelect locale=\{locale\} inPlace\/>/);assert.doesNotMatch(settingsHome,/useUiLanguage|UiLanguageSwitch/);
 const bookInfoEditor=fs.readFileSync("src/components/parari/panels/bookinfo/BookInfoPanelEditor.tsx","utf8");
 assert.match(bookInfoEditor,/bookInfoText\(locale,key\)/);assert.match(bookInfoEditor,/copy\("title"\)/);assert.match(bookInfoEditor,/copy\("readingMode"\)/);
 assert.match(fs.readFileSync("src/components/parari/settings/UiLanguage.tsx","utf8"),/UiLanguageSwitch\(\)\{const \{locale\}=usePreferredUiLocale\("ja"\);return <PublicLocaleSelect/);
 console.log("PASS: settings and BOOKINFO ten-language copy, shared language selector and document language.");
 console.log("PASS: ten UI locales, negotiation, complete starter dictionaries, English fallback, legacy adapter and safe localized links.");
}finally{if(original)require.extensions[".ts"]=original;else delete require.extensions[".ts"];}
