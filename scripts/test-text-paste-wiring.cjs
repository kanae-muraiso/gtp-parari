const assert=require("node:assert/strict");
const fs=require("node:fs");
const rich=fs.readFileSync("src/components/parari/panels/richText/RichTextField.tsx","utf8");
const writing=fs.readFileSync("src/components/parari/writing/WritingSsotSurface.tsx","utf8");
const editing=fs.readFileSync("src/components/parari/panels/richText/RichTextPanelEditor.tsx","utf8");
const composer=fs.readFileSync("src/components/parari/mvp/PagePanelComposer.tsx","utf8");
const panel=fs.readFileSync("src/components/parari/panels/markdown/MarkdownPanelEditor.tsx","utf8");
assert.doesNotMatch(rich,/SafeMarkdownPastePlugin|onSafeMarkdownInsert|identifyPasteEnvelope|insertMarkdownBetweenText|htmlToSafeMarkdown/);
assert.doesNotMatch(writing,/onSafeMarkdownInsert/);
assert.doesNotMatch(editing,/onSafeMarkdownInsert/);
assert.match(composer,/codeInsertEnabled/);
const focusToolbar=fs.readFileSync("src/components/parari/mvp/FocusEditorToolbar.tsx","utf8");
assert.match(focusToolbar,/getItem\("parari:code-insert-enabled"\)/);
assert.match(composer,/item.tag==="MARKDOWN"&&!codeInsertEnabled/);
assert.match(composer,/\{ tag: "MARKDOWN", label: "コード挿入" \}/);
assert.match(panel,/<option value="markdown">Markdown<\/option>/);
assert.match(panel,/<option value="html">HTML<\/option>/);
assert.match(panel,/onReplaceWithSsot/);
console.log("Code insertion opt-in and ordinary TEXT editor isolation tests passed");

// Actual parser + editor deletion regression: separators must not become a second TEXT.
const ts = require("typescript");
const Module = require("node:module");
const previousTsLoader = Module._extensions[".ts"];
Module._extensions[".ts"] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
const { parseBlocks } = require("../src/lib/parari/ssot-v2/parseBlocks.ts");
const { serializeBlocks } = require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const { isImplicitEmptyTextPanel, deleteEditorPanelSource, editorRenderBlocks, insertEditorBlocks, insertFocusPanelAtMarker } = require("../src/lib/parari/ssot-v2/editorTextPanels.ts");
const visible = source => parseBlocks(source).filter(block => !isImplicitEmptyTextPanel(source, block));
const prefix = "[PAGE]\ntitle: Fixture\n\n[T]\n残す文章";
for (const prior of [
  prefix,
  prefix + "\n\n[BUTTON] Open | https://example.com",
  prefix + "\n\n[IMAGE] https://example.com/a.jpg",
  prefix + "\n\n[NOTICE]\nお知らせ",
]) {
  for (const suffix of ["\n\n[T]\n\u200b", "\n\n[T]", "\n\n[T pstyle.width=90]\n"]) {
    const source = prior + suffix;
    const target = visible(source).at(-1);
    assert.equal(target.kind, "text");
    assert.equal(target.raw.replace(/\u200b/g, "").trim(), "");
    const deleted = deleteEditorPanelSource(source, target);
    assert.equal(deleted, prior);
    assert.equal(visible(deleted).length, visible(prior).length);
    assert.ok(deleted.includes("残す文章"));
  }
}
const separatorFixture = "[BUTTON] Go | https://example.com\n\n[T]\n\u200b";
assert.equal(parseBlocks(separatorFixture).filter(b=>b.kind==="text").length,2);
assert.equal(visible(separatorFixture).filter(b=>b.kind==="text").length,1);
assert.equal(visible("[T]\n\n[T]\n").filter(b=>b.kind==="text").length,2);
assert.equal(visible("旧本文").length,1);
const middle = prefix + "\n\n[T]\n消す文章\n\n[T]\n後ろの文章";
assert.equal(deleteEditorPanelSource(middle, visible(middle)[2]), prefix + "\n\n[T]\n後ろの文章");
if (previousTsLoader) Module._extensions[".ts"] = previousTsLoader;
else delete Module._extensions[".ts"];
console.log("PASS: explicit TEXT removal and implicit separator filtering");

// The two obsolete shortcuts are absent, but normal creation and image editing remain.
const quick=fs.readFileSync("src/app/editor/quick/page.tsx","utf8");
const writingPage=fs.readFileSync("src/app/writing/[id]/page.tsx","utf8");
const workspaceLinks=fs.readFileSync("src/components/parari/navigation/WorkspaceLinks.tsx","utf8");
const worksPage=fs.readFileSync("src/components/parari/works/MyWorksList.tsx","utf8");
const worksRoute=fs.readFileSync("src/app/my/works/page.tsx","utf8");
const videoRoute=fs.readFileSync("src/app/my/video-mixer/page.tsx","utf8");
assert.match(worksRoute,/<MyWorksList\s*\/>/);
assert.match(videoRoute,/<MyWorksList videoOnly\s*\/>/);
for(const page of [quick,writingPage]){
  assert.doesNotMatch(page,/<footer className="fixed bottom-5/);
  assert.match(page,/<PagePanelComposer/);
}
assert.doesNotMatch(workspaceLinks,/href="\/editor\/quick"/);
const studioCreateEntry=fs.readFileSync("src/components/parari/navigation/StudioCreateEntry.tsx","utf8");
assert.match(studioCreateEntry,/works: "\/writing\/new"/);
assert.match(studioCreateEntry,/class: "\/my\/class-onboarding"/);
assert.doesNotMatch(studioCreateEntry,/\/editor\/quick/);
assert.match(studioCreateEntry,/await activateStudioForCurrentUser\(\);[\s\S]*await reload\(\);[\s\S]*router.push\(destinations\[goal\]\)/);
assert.match(writingPage,/const isInstantNew = workId === "new"/);
assert.match(workspaceLinks,/<LogoutButton\s*\/>/);
assert.match(worksPage,/href=\{videoOnly\?"\/my\/video-mixer\/new":"\/editor\/new"\}/);
assert.match(composer,/\{ tag: "IMAGE", label: "画像" \}/);
console.log("PASS: redundant shortcuts removed, creation and image panel entry preserved");

// Experimental focus editor is a presentation choice, not a new SSOT grammar.
const focusCard=fs.readFileSync("src/components/parari/editor-v2/PanelBlockCard.tsx","utf8");
const focusSlot=fs.readFileSync("src/components/parari/mvp/PanelInsertSlot.tsx","utf8");
assert.match(writingPage,/setFocusWriting\(usesStandardPageEditor\(loadedSsot,requestedMode,fromVideo\)\)/);
assert.match(writingPage,/focusWriting=\{focusActive\}/);
assert.doesNotMatch(composer,/focusWriting&&block.kind==="panel"&&block!==toolbarBook&&!focusState/);
assert.match(composer,/flex flex-wrap items-start gap-x-1/);
assert.match(composer,/editorRenderBlocks\(meaningfulBlocks, createEmptyTextBlock\)/);
assert.doesNotMatch(composer,/\.\.\.meaningfulBlocks,createEmptyTextBlock\(\)/);
assert.match(composer,/quiet=\{focusWriting\}/);
assert.match(focusCard,/mode === "view" && focusMode/);
assert.match(focusCard,/PanelFrame style=\{panelStyle\}/);
assert.match(editing,/if\(focusWriting\)/);
assert.match(editing,/RichTextField quiet quietToolbar/);
assert.match(focusSlot,/aria-expanded=\{open\}/);
assert.match(focusSlot,/group-hover:inline/);
console.log("PASS: standard writing surface, quiet insertion, existing renderer and editor, no new SSOT grammar.");

// Quiet authoring metadata and chrome remain optional; the SSOT inspector keeps its owner guard.
const quietMemo=fs.readFileSync("src/components/parari/WorkLimitsNotice.tsx","utf8");
const quietInspector=fs.readFileSync("src/components/parari/writing/CanonicalSsotInspector.tsx","utf8");
const quietMenu=fs.readFileSync("src/components/parari/panels/richText/RichTextInlineInsertMenu.tsx","utf8");
const quietTop=fs.readFileSync("src/components/parari/ParariTopBars.tsx","utf8");
assert.match(writingPage,/focusPrefix=\{focusActive/);
assert.match(writingPage,/showInternalSsotUi&&<CanonicalSsotInspector compact/);
assert.match(quietMemo,/expanded=open\?\?hasIssues/);
assert.match(quietInspector,/user.id!==ownerId/);
assert.match(quietInspector,/▸ SSOT/);
assert.match(composer,/focusWriting&&focusPrefix/);
assert.match(focusCard,/data-focus-page-settings/);
assert.match(quietMenu,/quiet\?"sticky top-\[calc\(var\(--parari-focus-topbar-height,20px\)\+28px\)\].*border-y border-neutral-200 bg-white/);
assert.match(quietTop,/quiet \? "border-y border-neutral-200 bg-white/);
console.log("PASS: compact memo and authorized SSOT; quiet header and editor menu; warnings remain visible.");

// Expanded focus panels have no permanent panel header, and title editing only patches title bytes.
const focusTitleCode=ts.transpileModule(fs.readFileSync("src/lib/parari/ssot-v2/focusPageTitle.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const focusTitleModule={exports:{}};
new Function("exports",focusTitleCode)(focusTitleModule.exports);
const {focusPageTitle,replaceFocusPageTitle}=focusTitleModule.exports;
const titleFixture="[PAGE]\ntitle: Before\nmainImage: https://example.com/image.jpg\nmultilingual: true\nsourceLocale: ja\n\n";
assert.equal(focusPageTitle(titleFixture),"Before");
assert.equal(replaceFocusPageTitle(titleFixture,"Before"),titleFixture);
assert.equal(replaceFocusPageTitle(titleFixture,"After"),titleFixture.replace("title: Before","title: After"));
assert.equal(replaceFocusPageTitle("[PAGE] Old\r\nvisibility: private\r\n","New"),"[PAGE] New\r\ntitle: New\r\nvisibility: private\r\n");
assert.equal(replaceFocusPageTitle("[PAGE]\ntitle: Old\n","New\n[IMAGE]"),"[PAGE]\ntitle: New [IMAGE]\n");
assert.equal(focusPageTitle("[PAGE]\ntitle:\nsubtitle: Keep"),"");
// Run the actual Writing metadata projection: an empty key must never consume the following key.
const writingAst=ts.createSourceFile("writing.tsx",writingPage,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const parsePageMetaNode=writingAst.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==="parsePageMeta");
assert.ok(parsePageMetaNode);
const parsePageMeta=new Function(ts.transpileModule(parsePageMetaNode.getText(writingAst),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText+"\nreturn parsePageMeta;")();
const blankMeta="[PAGE]\ntitle:\nsubtitle: Keep\nmainImage:\ntitleAlign: left\n\n[T]\nBody";
assert.deepEqual(parsePageMeta(blankMeta),{title:"",mainImageUrl:""});
assert.deepEqual(parsePageMeta(blankMeta.replaceAll("\n","\r\n")),{title:"",mainImageUrl:""});
assert.deepEqual(parsePageMeta(blankMeta.replace("title:\n","title: My title\n").replace("mainImage:\n","mainImage: https://example.com/image.jpg\n")),{title:"My title",mainImageUrl:"https://example.com/image.jpg"});
assert.deepEqual(parsePageMeta("[PAGE] Legacy title\nsubtitle: Keep\n\n[T]\nBody"),{title:"Legacy title",mainImageUrl:""});
assert.deepEqual(parsePageMeta("[PAGE]\ntitle: \t\n\n[T]\ntitle: Body text"),{title:"",mainImageUrl:""});
console.log("PASS: empty Writing metadata stays empty, valid values and legacy header titles preserved");
assert.doesNotMatch(composer,/data-folded-panel-trigger/);
assert.doesNotMatch(composer,/\(folded\|\|focusState==="edit"\)/);
assert.match(composer,/onFocusTitleRawChange=/);
assert.match(focusCard,/onDoubleClick=/);
assert.match(focusCard,/onCompositionEnd=/);
assert.match(focusCard,/focusDesign=\{focusMode==="edit"\}/);
console.log("PASS: title-only source patch, PAGE headers and no collapsed labels, double-click and IME wiring.");

// Design action buttons live inside the PAGE title row, never above it in the composer.
const pageDesign=fs.readFileSync("src/components/parari/panels/pageinfo/PageInfoPanelEditor.tsx","utf8");
assert.match(composer,/onFocusClose=\{focusWriting\?\(\)=>setFocusState\(stableKey,"view"\)/);
assert.match(focusCard,/data-focus-design-actions/);
assert.match(focusCard,/focusDesignActions=\{isPageInfoPanel\(block.tag\)\?focusActions:undefined\}/);
assert.match(pageDesign,/flex items-start justify-between gap-3/);
assert.match(pageDesign,/\{focusDesign&&focusDesignActions\}/);
assert.match(focusCard,/focusMode==="edit"&&!isPageInfoPanel\(block.tag\)&&<div[^>]*><span data-focus-panel-name/);
assert.match(composer,/designBoundary&&<div[^>]*><span data-focus-panel-name>TEXT/);
assert.match(pageDesign,/focusDesign&&<span data-focus-panel-name/);
console.log("PASS: panel names in design mode, in-panel right-aligned design actions and standard editor isolation.");

// Quiet TEXT menu uses the same deletion path and retains the virtual continuation rule.
const focusMenu=fs.readFileSync("src/components/parari/mvp/FocusPanelMenu.tsx","utf8");
assert.match(composer,/focusWriting&&block.id!==EMPTY_TEXT_BLOCK_ID&&textPanelStyle&&<FocusPanelMenu tag="TEXT"/);
assert.match(composer,/onDelete=\{renderBlocks.length>1\?\(\)=>deleteBlock\(block.id\):undefined\}/);
assert.match(composer,/!window.confirm\("このパネルを削除します。よろしいですか？"\)/);
const deletionFixture="[PAGE]\ntitle: Keep\nmultilingual: true\nsourceLocale: ja\n\n[T]\nDelete this\n\n[IMAGE] https://example.com/a.jpg\n\n[T]\nKeep this";
const deletionExpected="[PAGE]\ntitle: Keep\nmultilingual: true\nsourceLocale: ja\n\n[IMAGE] https://example.com/a.jpg\n\n[T]\nKeep this";
assert.equal(deleteEditorPanelSource(deletionFixture,visible(deletionFixture)[1]),deletionExpected);
const focusDeleteAt=composer.indexOf('<FocusPanelMenu tag="TEXT"');
const focusTextAt=composer.lastIndexOf('className={focusWriting?"relative w-full":"w-full"}',focusDeleteAt);
assert.ok(focusTextAt>=0&&focusDeleteAt>focusTextAt);
assert.match(focusMenu,/absolute right-0 top-0/);
assert.match(focusMenu,/bg-\[#9bbfdc\]/);
assert.ok(composer.indexOf("<RichTextPanelEditor",focusDeleteAt)>focusDeleteAt);
assert.ok(composer.indexOf("<PanelInsertSlot",focusDeleteAt)>composer.indexOf("<RichTextPanelEditor",focusDeleteAt));
console.log("PASS: common quiet TEXT menu stays inside its panel and preserves confirmed deletion and other panels.");

// Regression: deleting the last TEXT must remove the visible editor, too.
const fallback={kind:"text",id:"virtual",start:0,end:0,raw:"\u200b"};
const focusRender=source=>editorRenderBlocks(visible(source),()=>fallback);
for(const before of ["[PAGE]\ntitle: Keep","[PAGE]\ntitle: Keep\n\n[IMAGE] https://example.com/a.jpg","[PAGE]\ntitle: Keep\n\n[T]\nEarlier text\n\n[BUTTON] Open | https://example.com"]){
 for(const suffix of ["\n\n[T]\nLast text","\n\n[T]\n\u200b","\n\n[T]","\n\n[T pstyle.width=90]\n"]){
  const source=before+suffix;
  const last=focusRender(source).at(-1);
  assert.equal(last.kind,"text");
  const next=deleteEditorPanelSource(source,last);
  assert.equal(next,before);
  const rendered=focusRender(next);
  assert.equal(rendered.length,visible(before).length);
  assert.equal(rendered.at(-1).kind,"panel");
  assert.ok(!rendered.some(b=>b.id==="virtual"));
  assert.equal(focusRender(next+"\n\n[T]\nNew text").at(-1).kind,"text");
 }
}
assert.equal(focusRender("")[0],fallback);
console.log("PASS: deleting the last TEXT removes the saved block and rendered editor; explicit insertion restores TEXT.");

// VIDEO MIXER privacy conversion is an explicit insert action, never an ambient editor notice.
assert.doesNotMatch(writingPage,/\{work\.visibility!=="private"[^\n]*<div[^\n]*studio\.privateRequired/);
assert.match(writingPage,/mixerCreationEnabled=mixerAllowed&&!videoMixerExtension.loading&&videoMixerExtension.enabled/);
assert.match(writingPage,/allowVideoMixer=\{mixerCreationEnabled&&work.visibility==="private"\}/);
assert.match(writingPage,/onRequestVideoMixerPrivate=\{mixerCreationEnabled&&work.visibility!=="private"&&!hasPageBodyContent\(ssot\)\?makePrivateForMixer:undefined\}/);
assert.match(writingPage,/window.confirm\(t\("studio.privateRequired"\)/);
assert.match(composer,/if\(item.tag==="VIDEO_MIXER"\)return canSelectMixer&&panelInSet/);
assert.match(composer,/if\(tag==="VIDEO_MIXER"\)\{\s*if\(!canSelectMixer\)return;\s*if\(!canInsertMixer\)\{await onRequestVideoMixerPrivate\?\.\(\);return;\}/);
console.log("PASS: VIDEO MIXER privacy request only on explicit selection, gated by authoring preference and permission.");

// Inserting a panel at the end must not create an implicit continuation in focus mode.
assert.match(composer,/!focusWriting && shouldAppendWritingContinuation\(tag\) \? createWritingContinuationBlock : undefined/);
assert.match(editing,/if \(focusWriting\) \{\s*const replacementSsot = insertFocusPanelAtMarker/);
for(const raw of ["[IMAGE]\nurl:\ncaption:","[BUTTON] Open | https://example.com","[LIST]\n- Item","[YOUTUBE]\n[TITLE] Video","[NOTICE]\nNote"]){
 const base=visible("[PAGE]\ntitle: Keep");
 const added=visible(raw);
 const end=insertEditorBlocks(base,base.length,added);
 const stored=serializeBlocks(end);
 assert.equal(focusRender(stored).at(-1).kind,"panel");
 assert.equal(focusRender(stored).length,base.length+added.length);
 assert.equal(insertEditorBlocks(base,base.length,added,()=>fallback).at(-1),fallback);
 const middle=insertEditorBlocks([...base,...visible("[T]\nKeep text")],base.length,added);
 assert.equal(middle.at(-1).raw,"Keep text");
 for(const [marked,expected] of [["Before@@M@@",["text","panel"]],["@@M@@",["panel"]],["Before@@M@@After",["text","panel","text"]],["@@M@@After",["panel","text"]]]){
  const inline=insertFocusPanelAtMarker(marked,"@@M@@",raw);
  assert.deepEqual(visible(inline).map(b=>b.kind),expected);
 }
}
assert.equal(insertFocusPanelAtMarker("No marker","@@M@@","[IMAGE]"),null);
assert.equal(insertEditorBlocks(visible("[PAGE]\ntitle: Keep"),1,visible("[T]\n\u200b")).at(-1).kind,"text");
console.log("PASS: explicit focus insertion adds only the requested panel, including cursor insertion; legacy continuation preserved.");

// Bulk panel presentation changes remain independent of SSOT and TEXT editing.
const modesCode=ts.transpileModule(fs.readFileSync("src/lib/parari/ssot-v2/focusPanelModes.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const modesModule={exports:{}};
new Function("exports",modesCode)(modesModule.exports);
const {allFocusPanelModes,focusPanelMode,overrideFocusPanelMode}=modesModule.exports;
const a="0-panel-0",b="0-panel-2";
let modes=allFocusPanelModes("view");
assert.equal(focusPanelMode(modes,a),"view");
assert.equal(focusPanelMode(modes,b),"view");
modes=overrideFocusPanelMode(modes,a,"edit");
assert.equal(focusPanelMode(modes,a),"edit");
assert.equal(focusPanelMode(modes,b),"view");
modes=overrideFocusPanelMode(modes,a,"view");
assert.equal(focusPanelMode(modes,a),"view");
modes=allFocusPanelModes("edit");
assert.equal(focusPanelMode(modes,a),"edit");
assert.equal(focusPanelMode(modes,b),"edit");
assert.equal(focusPanelMode(modes,"1-panel-3"),"edit");
modes=overrideFocusPanelMode(modes,b,"view");
assert.equal(focusPanelMode(modes,b),"view");
modes=allFocusPanelModes("view");
assert.equal(focusPanelMode(modes,a),"view");
assert.equal(focusPanelMode(modes,b),"view");
assert.match(composer,/focusWriting&&!inheritedFocus&&<FocusEditorToolbar>/);
assert.match(focusToolbar,/<div[^>]*data-focus-toolbar/);
assert.match(composer,/focusPanelMode\(focusStates,stableKey\)/);
assert.match(composer,/block.kind==="panel"&&block!==toolbarBook\?\[focusPanelMode/);
assert.match(writingPage,/focusToolbar=\{focusActive/);
const bulkControls=fs.readFileSync("src/components/parari/mvp/FocusPanelControls.tsx","utf8");
assert.doesNotMatch(bulkControls,/折りたたみ|Close all/);
assert.match(bulkControls,/mode:"view",guides:true/);
assert.match(bulkControls,/onClick=\{\(\)=>onChange\(mode,guides\)\}/);
assert.doesNotMatch(bulkControls,/onChangeRaw|serializeBlocks|scheduleSave/);
const colorControl=fs.readFileSync("src/components/parari/panels/shared/WorkPalettePicker.tsx","utf8");
assert.match(colorControl,/<span>color<\/span>/);
assert.match(colorControl,/group-open\/color/);
console.log("PASS: all panel modes, individual overrides, new panel defaults, compact color and editor-only wiring.");

// WYSWYG guides and insertion targets are editor-only, not real padding or SSOT changes.
assert.match(composer,/editorBoundary=\{wysiwygText&&focusStates.showBoundaries\}/);
assert.match(focusCard,/defaultWidth=\{defaultWidthForPanelTag\(block.tag\)\} suppressGap editorBoundary=\{focusShowBoundary\}/);
assert.match(composer,/resolveGapClass\(block.kind==="text"/);
assert.match(composer,/boundary=\{boundarySlot\}/);
assert.match(focusSlot,/data-focus-insert-boundary className=\{"absolute inset-x-0 bottom-0 h-0/);
assert.match(focusSlot,/group-hover:opacity-100 group-focus-visible:opacity-100 \[@media\(pointer:coarse\)\]:opacity-100/);
assert.match(composer,/compactFocus=\{wysiwygText\}/);
assert.match(editing,/minHeightClassName="min-h-\[1lh\]" writingRunway/);
assert.match(composer,/<FocusEditorToolbar><FocusPanelControls.*?\/>\{focusToolbar\}\{focusWriting&&focusPrefix\}/);
assert.match(quietMemo,/compact\?"contents"/);
assert.match(quietInspector,/if\(compact\)return <>/);
console.log("PASS: editor-only panel guides, overlay insertion, shared gaps, compact TEXT and unified control row.");

const joinModule={exports:require("../src/lib/parari/ssot-v2/editorTextPanels.ts")};
const {joinAdjacentEditorTextPanels}=joinModule.exports;
for(const [left,right,expected] of [["前半","後半","前半後半"],["**太字**","!!red|赤!!","**太字**!!red|赤!!"],["## 見出し","本文","## 見出し\n\n本文"],["一行目\n二行目","次","一行目\n二行目次"]]){
 const source="[PAGE]\ntitle: Test\n\n[T pstyle.width=75]\n"+left+"\n\n[T pstyle.width=75]\n"+right+"\n\n[IMAGE] https://example.com/a.png";
 const list=visible(source);const joined=joinAdjacentEditorTextPanels(source,list[1],list[2]);
 assert.ok(joined);
 assert.equal(joined.caretOffset,left.length);
 assert.equal(visible(joined.source).filter(b=>b.kind==="text").length,1);
 assert.equal(visible(joined.source)[1].raw.trimEnd(),expected);
 assert.equal(visible(joined.source)[1].attrs,"pstyle.width=75");
 assert.ok(joined.source.endsWith("[IMAGE] https://example.com/a.png"));
}
const noJoin="[T]\nA\n\n[IMAGE] https://example.com/a.png\n\n[T]\nB";
assert.equal(joinAdjacentEditorTextPanels(noJoin,visible(noJoin)[0],visible(noJoin)[2]),null);
assert.match(rich,/registerCommand\(KEY_BACKSPACE_COMMAND/);
assert.match(rich,/selection\.anchor\.offset!==0/);
assert.match(rich,/node\.getPreviousSibling\(\)/);
assert.match(composer,/onBackspaceAtStart=\{focusWriting&&renderBlocks\[index-1\]\?\.kind==="text"/);
assert.match(focusSlot,/structureItems=\{structureItems\}/);
assert.match(focusSlot,/groups\.map\(group/);
for(const tag of ["VIDEO","MENU","ETTEXT"])assert.ok(composer.includes('case "'+tag+'":'));
console.log("PASS: adjacent TEXT join, retained formatting/attrs, boundary-only Backspace, compact inactive text and hierarchical insert menu.");

const {selectAllFocusPanelMode}=modesModule.exports;
let guideState=allFocusPanelModes("edit");
guideState=selectAllFocusPanelMode(guideState,"view",[a,b]);
assert.equal(guideState.showBoundaries,false);
assert.equal(focusPanelMode(guideState,a),"view");
const viewOverrides=guideState.overrides;
guideState=selectAllFocusPanelMode(guideState,"view",[a,b]);
assert.equal(guideState.showBoundaries,true);
assert.equal(guideState.overrides,viewOverrides);
guideState=selectAllFocusPanelMode(guideState,"view",[a,b]);
assert.equal(guideState.showBoundaries,false);
guideState=selectAllFocusPanelMode(guideState,"view",[a,b]);
guideState=overrideFocusPanelMode(guideState,b,"edit");
guideState=selectAllFocusPanelMode(guideState,"view",[a,b]);
assert.equal(guideState.showBoundaries,false);
assert.equal(focusPanelMode(guideState,b),"view");
guideState=selectAllFocusPanelMode(guideState,"view",[a,b]);
guideState=selectAllFocusPanelMode(guideState,"edit",[a,b]);
assert.equal(guideState.showBoundaries,false);
guideState=selectAllFocusPanelMode(guideState,"view",[]);
assert.equal(guideState.showBoundaries,false);
guideState=selectAllFocusPanelMode(guideState,"view",[]);
assert.equal(guideState.showBoundaries,true);
assert.equal(selectAllFocusPanelMode(guideState,null,[]).showBoundaries,false);
assert.match(composer,/focusShowBoundary=\{focusStates.showBoundaries\}/);
assert.match(composer,/compactFocus=\{wysiwygText\}/);
assert.match(bulkControls,/data-focus-guides/);
console.log("PASS: WYSWYG enters without guides, repeats toggle guides only, and other modes reset them.");

assert.match(focusToolbar,/sticky top-\[var\(--parari-focus-topbar-height,54px\)\]/);
assert.match(focusToolbar,/observer.observe\(header\)/);
assert.match(quietTop,/data-focus-owner-topbar/);
assert.match(quietMemo,/min-h-7/);
assert.match(quietInspector,/min-h-7/);
assert.match(bulkControls,/min-h-7/);
console.log("PASS: compact sticky editor menu aligned to measured owner header.");

// Standard PAGE editor and an active-only four-line writing runway.
assert.equal(joinModule.exports.focusTextPresentation("A\nB\n\n"),"A\nB");
assert.equal(joinModule.exports.focusTextPresentation("A\r\n\r\nB\r\n\r\n"),"A\r\n\r\nB");
assert.equal(joinModule.exports.focusTextPresentation("\u200B\n"),"");
assert.match(editing,/value=\{focusTextPresentation\(ssotText\)\}/);
assert.match(rich,/writingRunway&&richTextActive\?\{paddingBottom:"calc\(4 \* var\(--parari-line-height, 2\) \* 1em\)"\}:undefined/);
assert.match(rich,/setRichTextActive\(false\)/);
const modeCode=ts.transpileModule(fs.readFileSync("src/lib/parari/authoring/pageEditorMode.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const modeModule={exports:{}};
new Function("exports","require",modeCode)(modeModule.exports,id=>id==="../ssot-v2/parseBlocks"?{parseBlocks}:id==="../book/pageRefs"?{isWritingPageWithBookInfo:source=>/^\s*\[BOOK(?:INFO)?\]/i.test(source)&&/^workType:\s*page\s*$/im.test(source)}:require(id));
const {usesStandardPageEditor}=modeModule.exports;
for(const mode of [null,"focus","editing","writing"])assert.equal(usesStandardPageEditor("[PAGE]\ntitle: Test\n\n[T]\nText",mode,false),true);
assert.equal(usesStandardPageEditor("[PAGE]\ntitle: Test","legacy",false),false);
assert.equal(usesStandardPageEditor("[PAGE]\ntitle: Test",null,true),false);
assert.equal(usesStandardPageEditor("[BOOK]\ntitle: Test\n\n[PAGE]\ntitle: P",null,false),false);
assert.equal(usesStandardPageEditor("[WEB]\ntitle: Test",null,false),false);
assert.equal(usesStandardPageEditor("[PAGE]\ntitle: Test\n\n[VIDEO_MIXER]",null,false),false);
assert.doesNotMatch(writingPage,/新エディタ（試作）|Focus \(lab\)/);
assert.match(composer,/settings=\{<>/);
assert.match(bulkControls,/\{settings&&<details/);
console.log("PASS: no structural trailing blank lines in focus TEXT, active-only writing runway, default PAGE editor, legacy escape hatch and retained authoring options.");

assert.equal(usesStandardPageEditor("[BOOK]\nworkType: page\n\n[PAGE]\ntitle: P",null,false),true);
const publicShell=fs.readFileSync("src/components/parari/PublicViewerShell.tsx","utf8");
assert.equal((publicShell.match(/href=\{editHref\}/g)||[]).length,1);
assert.match(publicShell,/t\("works.edit"\)/);
assert.doesNotMatch(publicShell,/>\s*(Writing|Editing)\s*</);
assert.match(writingPage,/legacyRecovery&&!fromVideo&&!focusActive/);
const olderEditor=fs.readFileSync("src/app/editor-v2/[id]/page.tsx","utf8");
assert.match(olderEditor,/isOwner&&usesStandardPageEditor\(data.content\?\?"",requestedMode,false\)/);
const styleControl=fs.readFileSync("src/components/parari/panels/shared/PanelStyleControls.tsx","utf8");
assert.match(styleControl,/text-xs font-normal text-neutral-500 hover:text-neutral-800/);
console.log("PASS: a single localized edit entry, ordinary PAGE owner redirects, explicit recovery only and quiet style controls.");


// Inline BOOKs keep the same editor, single SSOT and quiet autosave UI.
assert.match(olderEditor,/const isInlineBook=isLegacyBookSsot\(content\)&&!isWebLikeSsot\(content\)/);
assert.match(olderEditor,/setInlineBook\(isInlineBook\)/);
assert.match(olderEditor,/setClassicBookUi\(isInlineBook&&requestedMode==="legacy"\)/);
assert.match(olderEditor,/const modernBookUi=inlineBook&&!classicBookUi/);
assert.match(olderEditor,/focusWriting=\{modernBookUi\}/);
assert.match(olderEditor,/quiet=\{modernBookUi\}/);
assert.match(olderEditor,/const canInspectSsot=!!row&&\(showInternalSsotUi\|\|\(inlineBook&&accessRole==="owner"\)\)/);
assert.match(olderEditor,/source=\{showInternalSsotUi\?ssot:row\.content\?\?""\} onChangeSource=\{handleSsotChange\}/);
assert.match(olderEditor,/readOnly=\{!showInternalSsotUi\|\|!canEdit\|\|leaving/);
assert.match(olderEditor,/allowCanonicalCopy=\{false\} autoSave=\{inlineBook\}/);
assert.equal((olderEditor.match(/<CanonicalSsotInspector\b/g)||[]).length,1);
assert.doesNotMatch(olderEditor,/<BookSsotInspector\b/);
assert.match(olderEditor,/\{!inlineBook&&<EditorSaveButton/);
assert.match(olderEditor,/window\.setTimeout\(\(\)=>void flushBookAutoSave\(\),900\)/);
assert.match(olderEditor,/onChange=\{handleSsotChange\}/);
assert.doesNotMatch(olderEditor,/従来の編集表示|Classic editor|setClassicBookUi\(true\)/);
assert.match(olderEditor,/inlineBook&&classicBookUi&&<button/);
assert.match(olderEditor,/url.searchParams.delete\("mode"\)/);
assert.match(olderEditor,/window.history.replaceState\(window.history.state,"",url\)/);
assert.match(olderEditor,/setClassicBookUi\(false\)/);
const autoCode=olderEditor.slice(olderEditor.indexOf("const flushBookAutoSave="),olderEditor.indexOf("  useParticipationLeaveGuard("));
const saveCode=autoCode.slice(0,autoCode.indexOf("  useEffect("));
const finishCode=autoCode.slice(autoCode.indexOf("async function finishBookEditing"));
assert.match(saveCode,/autoSavePromiseRef\.current/);
assert.match(saveCode,/expectedRevision:current\.revision/);
assert.match(saveCode,/savedRowRef\.current=saved/);
assert.match(saveCode,/while\(true\)/);
assert.match(saveCode,/latestSsotRef\.current===content/);
assert.match(saveCode,/editLockStateRef\.current="lost"/);
assert.doesNotMatch(saveCode,/\/api\/collaboration\/lock\/release|\.blur\(\)/);
assert.match(finishCode,/if\(!await flushBookAutoSave\(\)\|\|savedRowRef\.current\?\.content!==latestSsotRef\.current\)return false/);
assert.ok(finishCode.indexOf("await flushBookAutoSave()")<finishCode.indexOf("/api/collaboration/lock/release"));
assert.match(autoCode,/beforeunload/);
assert.match(olderEditor,/source=\{inlineBook&&autoSaveFailed\?ssot:""\}/);
console.log("PASS: inline BOOK shares quiet editor and single SSOT; debounced revision-aware autosave retains edit lock until departure.");


// Exercise the actual autosave closure with controlled requests, not just its wiring.
async function checkInlineBookAutosave(){
 const source=n=>"[BOOK]\ntitle: Test\n\n[PAGE]\ntitle: "+n;
 const savedRowRef={current:{id:"book",title:"Test",content:source("0"),revision:1,updated_at:null,updated_by:null}};
 const latestSsotRef={current:source("1")};
 const autoSavePromiseRef={current:null};
 const editLockStateRef={current:"held"};
 const calls=[],statuses=[],warnings=[];
 let failed=false,respond;
 const gate=new Promise(resolve=>{respond=resolve;});
 const fetch=async(url,opts)=>{
  const body=JSON.parse(opts.body);calls.push({url,body});
  if(calls.length===1)await gate;
  return {ok:true,status:200,json:async()=>({ok:true,revision:body.expectedRevision+1})};
 };
 const names=["useCallback","savedRowRef","latestSsotRef","autoSavePromiseRef","editLockStateRef","workId","supabase","setAutoSaveFailed","setStatus","isLegacyBookSsot","isWebLikeSsot","extractWorkTitle","fetch","setEditLockState","setRow","setInitialSsot","setLimitMessage"];
 const args=[fn=>fn,savedRowRef,latestSsotRef,autoSavePromiseRef,editLockStateRef,"book",{auth:{getSession:async()=>({data:{session:{access_token:"test"}}})}},value=>{failed=value;},s=>statuses.push(s),s=>s.startsWith("[BOOK]"),()=>false,()=>"Test",fetch,state=>{editLockStateRef.current=state;},()=>{},()=>{},msg=>warnings.push(msg)];
 const js=ts.transpileModule(saveCode,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const flush=new Function(...names,js+"\nreturn flushBookAutoSave;")(...args);
 const first=flush();
 const joined=flush();
 await Promise.resolve();
 await Promise.resolve();
 assert.equal(calls.length,1);
 latestSsotRef.current=source("2");
 respond();
 assert.equal(await first,true);
 assert.equal(await joined,true);
 assert.deepEqual(calls.map(c=>c.body.expectedRevision),[1,2]);
 assert.deepEqual(calls.map(c=>c.body.content),[source("1"),source("2")]);
 assert.ok(calls.every(c=>c.url==="/api/works/update"));
 assert.equal(savedRowRef.current.revision,3);
 assert.equal(editLockStateRef.current,"held");
 assert.equal(autoSavePromiseRef.current,null);
 latestSsotRef.current="";
 assert.equal(await flush(),false);
 assert.equal(calls.length,2);
 assert.equal(failed,true);
 assert.equal(savedRowRef.current.content,source("2"));
 latestSsotRef.current=source("3");
 const conflict=async()=>({ok:false,status:409,json:async()=>({ok:false,code:"REVISION_CONFLICT"})});
 const conflictArgs=args.slice();conflictArgs[names.indexOf("fetch")]=conflict;
 const flushConflict=new Function(...names,js+"\nreturn flushBookAutoSave;")(...conflictArgs);
 assert.equal(await flushConflict(),false);
 assert.equal(editLockStateRef.current,"lost");
 assert.equal(savedRowRef.current.revision,3);
 assert.equal(latestSsotRef.current,source("3"));
 console.log("PASS: actual inline BOOK save closure serializes concurrent changes, retains lock, rejects invalid SSOT, and protects conflicting drafts.");
}
checkInlineBookAutosave().catch(error=>{console.error(error);process.exitCode=1;});


// The three presentation modes are WYSWYG, guide, and design; default to WYSWYG.
assert.match(composer,/useState\(\(\)=>inheritedFocus\s*\?\s*\{\.\.\.allFocusPanelModes\(inheritedFocus.mode\),showBoundaries:inheritedFocus.showBoundaries\}\s*:\s*allFocusPanelModes\("view"\)\)/);
assert.match(bulkControls,/ja:\["WYSWYG表示","設計表示","領域表示"\]/);
const initialExpanded=allFocusPanelModes("view");
assert.equal(initialExpanded.showBoundaries,false);
assert.equal(focusPanelMode(initialExpanded,a),"view");
assert.equal(focusPanelMode(selectAllFocusPanelMode(initialExpanded,"edit",[a,b]),a),"edit");
assert.equal(selectAllFocusPanelMode(initialExpanded,"view",[a,b],true).showBoundaries,true);
assert.equal(selectAllFocusPanelMode(initialExpanded,"view",[a,b],false).showBoundaries,false);
console.log("PASS: WYSWYG default with design and boundary choices.");


// Completed outside clicks dismiss each toolbar menu, including split
// trigger/body controls, without consuming the click or changing the source.
const {listenForOutsideClick}=require("../src/components/parari/hooks/useOutsideClick.ts");
const clickDom=new (require("jsdom").JSDOM)('<details open id="palette"><summary>color</summary><button id="swatch">blue</button></details><button id="memo">memo</button><div id="memo-body"><textarea id="draft">draft</textarea></div><button id="outside">write</button>');
const clickDoc=clickDom.window.document;
const el=id=>clickDoc.getElementById(id);
const click=id=>el(id).dispatchEvent(new clickDom.window.MouseEvent("click",{bubbles:true,cancelable:true}));
let closed=0,clicked=0;
el("outside").addEventListener("click",()=>clicked++);
const unlisten=listenForOutsideClick(clickDoc,()=>[el("memo"),el("memo-body")],()=>closed++);
click("memo");click("draft");assert.equal(closed,0);
el("outside").dispatchEvent(new clickDom.window.MouseEvent("pointerdown",{bubbles:true}));
assert.equal(closed,0);
click("outside");assert.equal(closed,1);assert.equal(clicked,1);
assert.equal(el("draft").value,"draft");
unlisten();click("outside");assert.equal(closed,1);
const closePalette=listenForOutsideClick(clickDoc,()=>[el("palette")],()=>{el("palette").open=false;});
click("swatch");assert.equal(el("palette").open,true);
click("memo");assert.equal(el("palette").open,false);
closePalette();clickDom.window.close();
for(const ui of [colorControl,bulkControls,quietMemo,quietInspector])assert.match(ui,/useOutsideClick\(/);
assert.match(quietMemo,/useOutsideClick\(triggerRef,\(\)=>setOpen\(false\),bodyRef,compact&&expanded\)/);
assert.match(quietMemo,/hasIssues\?"font-bold text-amber-800"/);
assert.match(quietInspector,/useOutsideClick\(compact\?triggerRef:detailsRef,\(\)=>setOpen\(false\),compact\?bodyRef:undefined,open\)/);
console.log("PASS: outside click dismisses toolbar menus without consuming clicks or discarding input.");


// No collapsed panel labels remain.
assert.doesNotMatch(composer,/data-folded-panel-trigger/);
assert.match(focusCard,/data-focus-page-row/);


// Design-only editor boundaries retain their accent, not SSOT styles.
assert.match(composer,/const designBoundary=focusWriting&&block!==toolbarBook&&\(block.kind==="panel"\?focusState==="edit":focusStates.defaultMode==="edit"\)/);
assert.match(composer,/data-design-panel-boundary=\{designBoundary\?true:undefined\}/);
assert.match(composer,/designBoundary\?" rounded-md border border-\[#cbdceb\] p-2 mb-2":""/);
