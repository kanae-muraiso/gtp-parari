// Regression: work title is derived from the BOOK header, not an embedded PAGE.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
let ts;
try { ts = require("typescript"); } catch (error) {
  if (error.code !== "MODULE_NOT_FOUND" || !Module.registerHooks || !Module.stripTypeScriptTypes) throw error;
}
const compile = source => ts
  ? ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  : Module.stripTypeScriptTypes(source);
if (ts) {
  const resolve = Module._resolveFilename;
  Module._resolveFilename = function (name, ...args) {
    return resolve.call(this, name.startsWith("@/") ? path.join(root, "src", name.slice(2)) : name, ...args);
  };
  require.extensions[".ts"] = (mod, filename) => mod._compile(compile(fs.readFileSync(filename, "utf8")), filename);
} else {
  // Node's native TS loader allows the focused test to run without npm install.
  const { fileURLToPath, pathToFileURL } = require("node:url");
  Module.registerHooks({ resolve(specifier, context, nextResolve) {
    const target = specifier.startsWith("@/") ? path.join(root, "src", specifier.slice(2))
      : specifier.startsWith(".") && context.parentURL?.startsWith("file:")
        ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (target && fs.existsSync(target + ".ts")) return nextResolve(pathToFileURL(target + ".ts").href, context);
    return nextResolve(specifier, context);
  } });
}
const { readBookWorkTitle, isWritingPageWithBookInfo } = require(path.join(root, "src/lib/parari/book/pageRefs.ts"));
const detailed = "[BOOK pstyle.width=100]\ntitle: Research report\nsubtitle: Details\n\n[PAGE pstyle.width=100]\ntitle: Preface\n\n[T]\nText";
const summary = "[BOOK]\ntitle: Research report (summary)\n\n[PAGE]\ntitle: Introduction";
const reference = "[BOOK]\ntitle: Reference book\n\n[BOOK_CHAPTER id=chapter] Chapter\n[PAGE_REF id=page]";
const page = "[PAGE]\ntitle: Standalone page\n\n[T]\nText";
const pageWithInfo = "[BOOKINFO]\nworkType: page\ntitle: Parent info\n\n[PAGE]\ntitle: Standalone page";
const oldPageWithInfo = "[BOOK]\ntitle:\nsubtitle:\nauthor:\n\n[PAGE]\ntitle: Standalone page";
const titleless = "[BOOK]\nsubtitle: Legacy\n\n[PAGE pstyle.width=100]\ntitle: Do not inherit";
for (const [source, expected] of [
  [detailed, "Research report"], [summary, "Research report (summary)"],
  [reference, "Reference book"], ["[BOOKINFO]\r\ntitle: Legacy report\r\n[PAGE]\r\ntitle: First page", "Legacy report"],
  ["[BOOK] Inline title\n[PAGE]\ntitle: First page", "Inline title"],
  ["[BOOK]\ntitle: Header title\n[T]\ntitle: Body title", "Header title"],
  ["[BOOK]\ntitle:\n[PAGE]\ntitle: Do not inherit", ""],
  [titleless, ""], [page, undefined], [pageWithInfo, undefined],
  [oldPageWithInfo, undefined], ["[WEB]\ntitle: Website", undefined], [null, undefined],
]) assert.equal(readBookWorkTitle(source), expected, source);

function functionBetween(source, start, end) {
  const left = source.indexOf(start), right = source.indexOf(end, left + start.length);
  assert.ok(left >= 0 && right > left, start);
  return source.slice(left, right);
}
const list = read("src/components/parari/works/MyWorksList.tsx");
const resolveWorkTitle = new Function("readBookWorkTitle", "isWritingPageWithBookInfo",
  compile(functionBetween(list, "function resolveWorkTitle(", "function resolveWorkKind(")) + "\nreturn resolveWorkTitle;"
)(readBookWorkTitle, isWritingPageWithBookInfo);
assert.equal(resolveWorkTitle({ content: detailed, title: "Preface" }), "Research report");
assert.equal(resolveWorkTitle({ content: summary, title: "Research report (summary)" }), "Research report (summary)");
assert.equal(resolveWorkTitle({ content: reference, title: "Wrong" }), "Reference book");
assert.equal(resolveWorkTitle({ content: page, title: "Standalone page" }), "Standalone page");
assert.equal(resolveWorkTitle({ content: pageWithInfo, title: "Parent info" }), "Standalone page");
assert.equal(resolveWorkTitle({ content: oldPageWithInfo, title: "Parent info" }), "Standalone page");
assert.equal(resolveWorkTitle({ content: titleless, title: "Legacy stored title" }), "Legacy stored title");
assert.equal(resolveWorkTitle({ content: titleless, title: "Untitled" }), "無題の作品");

const writing = read("src/app/writing/[id]/page.tsx");
const runWritingSave = new Function("readBookWorkTitle", "nextSsot", "oldTitle", compile(
  "function exerciseSave() {\n" +
  functionBetween(writing, "function parsePageMeta(", "function updatePageMeta(") +
  functionBetween(writing, "function scheduleSave(", "function changeOpeningLanguage(") +
  "\nconst ssotRef={current:''},titleRef={current:oldTitle},saveTimerRef={current:null};" +
  "\nconst setSsot=()=>{},setTitle=()=>{},setShowTitle=()=>{},setState=()=>{},setTimeout=()=>0;" +
  "\nscheduleSave(nextSsot);return {title:titleRef.current,content:ssotRef.current};\n}"
) + "\nreturn exerciseSave();");

for (const [source, oldTitle, expected] of [
  [detailed, "Preface", "Research report"], [summary, "Research report (summary)", "Research report (summary)"],
  [page, "Old title", "Standalone page"], [pageWithInfo, "Old title", "Standalone page"],
  [titleless, "Legacy stored title", "Legacy stored title"],
]) assert.deepEqual(runWritingSave(readBookWorkTitle, source, oldTitle), { title: expected, content: source });

// Execute the real API title projection expressions with the actual normalizer.
for (const [route, variable, bodyKey] of [
  ["create", "initialTitle", "template"], ["update", "title", null],
]) {
  const source = read("src/app/api/works/" + route + "/route.ts");
  const normalize = functionBetween(source, "function normalizeTitle(", "\nfunction ");
  const declaration = source.split("\n").find(line => line.trimStart().startsWith("const " + variable + " = normalizeTitle("));
  assert.ok(declaration);
  const project = new Function("readBookWorkTitle", "ssot", "content", "body",
    compile("function projectTitle() {\n" + normalize + "\n" + declaration + "\nreturn " + variable + ";\n}") + "\nreturn projectTitle();");
  for (const [fixture, submitted, expected] of [
    [detailed, "Preface", "Research report"], [summary, "Research report (summary)", "Research report (summary)"],
    [reference, "Wrong", "Reference book"], [page, "Standalone page", "Standalone page"],
    [pageWithInfo, "Standalone page", "Standalone page"], [titleless, "Legacy stored title", "Legacy stored title"],
  ]) {
    const body = bodyKey ? { template: { initialTitle: submitted } } : { title: submitted };
    assert.equal(project(readBookWorkTitle, fixture, fixture, body), expected);
  }
}
console.log("PASS: BOOK SSOT title projection, PAGE/BOOKINFO compatibility, legacy BOOKs, WRITING save, API create/update and works list.");
