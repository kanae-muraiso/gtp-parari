const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
for(const ext of [".ts",".tsx"]) require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {extensionCatalog}=require("../src/lib/parari/extensions/catalog.ts");
const {dictionaries}=require("../src/lib/parari/i18n/messages.ts");
const tool=extensionCatalog.find(tool=>tool.id==="collaboration");
assert.equal(tool.path,"/collaboration");assert.equal(tool.languages.length,10);
for(const locale of tool.languages)assert.ok(dictionaries[locale][tool.descriptionKey]);
const settings=fs.readFileSync("src/components/parari/settings/LectureExtensionOption.tsx","utf8");
const {extensionSetup,isExtensionId,extensionStartHref,extensionUpgradeHref,extensionCreationHref,extensionCheckoutReturn}=require("../src/lib/parari/extensions/setup.ts");
assert.equal(extensionSetup.collaboration.key,"parari_extension_collaboration");assert.match(settings,/useCollaborationExtension/);
const header=fs.readFileSync("src/components/parari/navigation/WorkspaceLinks.tsx","utf8");
assert.match(header,/href=\{localizedHref\("\/extension",locale\)\}/);
const settingsPage=fs.readFileSync("src/app/my/settings/page.tsx","utf8");
assert.equal((settingsPage.match(/<LectureExtensionOption\s*\/>/g)||[]).length,1);
assert.ok(settingsPage.indexOf("<LectureExtensionOption />")<settingsPage.indexOf("<SettingsGroup\n            title="),"Extension settings near the top level");
assert.match(settings,/href=\{localizedHref\("\/extension",locale\)\}/);
const list=fs.readFileSync("src/components/parari/works/MyWorksList.tsx","utf8");
assert.match(list,/\(canUseCollaboration && collaborationExtension\.enabled\) \|\| isContributionBook\(work\.content\) \|\| workCollaborators\.length > 0/);
assert.match(list,/if \(!canUseCollaboration \|\| \(!collaborationExtension\.enabled && !works\.some/);
assert.match(list,/status === "ready" && sharedWorks\.length > 0/);
assert.match(list,/getPlanEntitlements\(plan, profile\.data\?\.is_monitor === true\)\.canCollaborate/);
assert.match(list,/!isReferenceBookSsot\(work\.content \?\? ""\) && <Link/);
assert.match(list,/collaboration\.referenceBookPending/);
const {makeDiaryTemplate,readDiaryMode,availableDiaryModes}=require("../src/lib/parari/templates/diaryTemplates.ts");
assert.deepEqual(availableDiaryModes(false,false),[]);
assert.deepEqual(availableDiaryModes(true,false),["personal"]);
assert.deepEqual(availableDiaryModes(false,true),["exchange"]);
assert.deepEqual(availableDiaryModes(true,true),["personal","exchange"]);
for(const mode of ["personal","exchange"]){
 const template=makeDiaryTemplate(mode,"Diary\n[PAGE_REF id=bad]");
 assert.equal(template.kind,"book");
 assert.equal(readDiaryMode(template.ssot),mode);
 assert.match(template.ssot,/visibility: private/);
 assert.doesNotMatch(template.ssot,/\n\[PAGE_REF/);
}
assert.equal(readDiaryMode("[BOOK]\ntitle: A\n\n[T]\ndiaryMode: personal"),null);
assert.equal(extensionSetup["exchange-diary"].key,"parari_extension_exchange_diary");
assert.equal(extensionSetup["calendar-panel"].key,"parari_extension_calendar_page");
const create=fs.readFileSync("src/app/editor/new/page.tsx","utf8");
assert.match(create,/availableDiaryModes\(!diary\.loading&&diary\.enabled,!exchange\.loading&&exchange\.enabled\)/);
assert.match(create,/!videoOnly&&<section id="extensions"/);
assert.match(create,/action:"activate",bookId:result\.id/);
const {localizeTemplate,createErrorKey}=require("../src/lib/parari/templates/localizeTemplate.ts");
const {defaultParariTemplates}=require("../src/lib/parari/templates/defaultTemplates.ts");
const {translate}=require("../src/lib/parari/i18n/messages.ts");
assert.doesNotMatch(create,/useUiLanguage|UiLanguageSwitch|template\.description/);
assert.match(create,/<PublicLocaleSelect locale=\{locale\} inPlace/);
assert.match(create,/localizeTemplate\(template,locale\)/);
for(const locale of tool.languages){
 for(const key of ["create.pageTitle","create.bookTitle","create.pageDescription","create.bookDescription","create.pdfTitle","create.pdfDescription","create.sessionFailed","create.createFailed","create.webSlugHelp","create.limitReached","create.createAction"])assert.ok(dictionaries[locale][key],locale+" "+key);
 for(const [id,key] of [["page-basic","create.newPage"],["book-basic","create.newBook"],["video-composition","create.newVideo"],["lecture","create.newLecture"],["collaboration-book","create.newCollaboration"]]){
  const original=defaultParariTemplates.find(t=>t.id===id),copy=localizeTemplate(original,locale);
  assert.equal(copy.initialTitle,translate(locale,key));assert.ok(copy.ssot.includes("title: "+copy.initialTitle));assert.equal(copy.kind,original.kind);
  if(id==="page-basic")assert.ok(copy.ssot.includes(translate(locale,"create.bodyPrompt")));
 }
}
assert.equal(createErrorKey("BOOK_LIMIT_REACHED"),"create.limitReached");
assert.equal(createErrorKey("COLLABORATION_REQUIRES_PLUS"),"diary.plusRequired");
assert.equal(createErrorKey("VIDEO_LIMIT_REACHED"),"create.freeLimit");
const bookEditor=fs.readFileSync("src/app/editor/book/[id]/page.tsx","utf8");
assert.match(bookEditor,/calendarExtension\.enabled\|\|diaryMode==="personal"/);
assert.match(bookEditor,/createPageWork\(\{title,ssot,privateWork:true\}\)/);
assert.match(bookEditor,/BookWritingHint/);
const exchangeEditor=fs.readFileSync("src/app/collaboration/book/[id]/page.tsx","utf8");
assert.match(exchangeEditor,/BookWritingHint mode="exchange"/);
assert.match(exchangeEditor,/\/api\/collaboration\/add/);
for(const locale of tool.languages) for(const key of ["diary.name","diary.exchangeName","diary.bookHint","diary.personalHint","diary.exchangeHint"]) assert.ok(dictionaries[locale][key]);
const image=require("../src/app/collaboration/opengraph-image.tsx").default;
const exchangeImage=require("../src/app/exchange-diary/opengraph-image.tsx").default;
assert.equal(extensionCatalog.find(t=>t.id==="calendar-panel").name,"CALENDAR PANEL");
assert.deepEqual(extensionCatalog.map(t=>t.id),["video-mixer","lecture","calendar-panel","collaboration","exchange-diary","fortune"]);
assert.equal(isExtensionId("__proto__"),false);assert.equal(isExtensionId("https://other.example"),false);
for(const id of Object.keys(extensionSetup)){assert.ok(isExtensionId(id));assert.match(extensionStartHref(id,"ja"),/^\/extension\/start\?extension=/);assert.match(extensionCreationHref(id),/^\/editor\/new\?extension=.*#extensions$/);const urls=extensionCheckoutReturn("https://www.parari.app",id,"ja");assert.equal(new URL(urls.success).origin,"https://www.parari.app");assert.equal(new URL(urls.success).searchParams.get("extension"),id);assert.equal(new URL(urls.cancel).searchParams.get("extension"),id);}
assert.equal(extensionSetup.collaboration.paid,true);assert.equal(extensionSetup["exchange-diary"].paid,true);
assert.match(create,/video\.enabled/);
assert.ok(create.indexOf("{diaryModes.map")<create.indexOf('filter(template=>template.id==="lecture"&&!lecture.loading&&lecture.enabled)')&&create.indexOf('filter(template=>template.id==="lecture"&&!lecture.loading&&lecture.enabled)')<create.indexOf('filter(template=>template.id==="video-composition"&&!video.loading&&video.enabled)'),"LECTURE and VIDEO MIXER are the final two common extension cards");assert.match(create,/lecture\.enabled/);assert.match(create,/collaboration\.enabled/);
const start=fs.readFileSync("src/app/extension/start/page.tsx","utf8");assert.match(start,/getPlanEntitlements/);assert.match(start,/extensionSetup\[id\]\.key/);assert.match(start,/api\/billing\/sync/);assert.match(start,/activateStudioForCurrentUser/);
assert.equal(extensionCatalog.find(t=>t.id==="exchange-diary").path,"/exchange-diary");
(async()=>{
 const response=image();const bytes=Buffer.from(await response.arrayBuffer());
 assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert.equal(bytes.readUInt32BE(16),1200);assert.equal(bytes.readUInt32BE(20),630);
 const exchangeBytes=Buffer.from(await exchangeImage().arrayBuffer());
 assert.equal(exchangeBytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert.equal(exchangeBytes.readUInt32BE(16),1200);assert.equal(exchangeBytes.readUInt32BE(20),630);
 console.log("PASS: COLLABORATION optional UI, preserved shared access, ten-language catalog and PNG OGP.");
})().catch(e=>{console.error(e);process.exitCode=1;});
