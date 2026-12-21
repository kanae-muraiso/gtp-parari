// Browser PDF print uses the same static rendering as the EPUB export.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.resolve(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, ...args) {
  return originalResolve.call(this, name.startsWith("@/") ? path.join(root, "src", name.slice(2)) : name, ...args);
};
for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, filename);
}


const { JSDOM } = require("jsdom");
const { buildEpubModel } = require("../src/lib/parari/epub/buildEpubModel.ts");
const { PdfPrintDocument, pdfPrintCss } = require("../src/components/parari/pdf/PdfPrintDocument.tsx");
const { RICH_TEXT_COLOR_HEX } = require("../src/lib/parari/richText/textColors.ts");

const source = `[BOOK]
title: PDF出力の確認
cover: false
titlePage: false
toc: false

[PAGE] 第一のPAGE
[T]
## 大見出しの確認

通常の本文です。**太字**、*斜体*、***太字と斜体***、⟦u|下線⟧、⟦st|取り消し線⟧、!!red|赤色!!、⟦bg:yellow+s:150+blue|背景色と文字サイズ⟧。

### ⟦a:right⟧小見出しの確認

⟦a:center⟧中央揃えの本文

⟦hr⟧

#旧見出し#

[[漢字|かんじ]]と[[PARARI]](https://www.parari.app/)と[[注釈]]{最初の注釈です。}

> 引用の一行目です。
> **引用内の太字**

[LIST listmarker=number listgap=compact] 番号付きリスト
[ITEM]
**第一項**
[ITEM level=1]
*入れ子*

[NOTICE:info noticeicon=warning noticedivider=on pstyle.border=thin pstyle.backgroundColor=yellow] 注意
**注意本文**と!!green|緑色!!。

[TABLE]
caption: 表の確認
header: true
|項目|内容|
|記号|**リテラル**|
[/TABLE]

[IMAGE]
url: https://example.com/photo.png
caption: 画像の説明

[BUTTON]ボタン | https://example.com/button

[LINKS linksalign=right linkssize=large]
外部リンク | https://example.com/links

[ACCORDION:success/warning accordionopen=off] 詳細
*展開される本文*。

[PAGE] 第二のPAGE
[T]
[[別の注釈]]{第二PAGEの注釈です。}

<sCrIpT>alert(1)</sCrIpT> と <img src=x onerror=alert(1)>
`;
const model = buildEpubModel(source);
assert.deepEqual((model.issues ?? []).filter(issue => issue.blocking), []);
const before = JSON.stringify(model);
const markup = renderToStaticMarkup(React.createElement(PdfPrintDocument, { model }));
assert.equal(JSON.stringify(model), before);
const doc = new JSDOM(markup).window.document;
const content = doc.querySelector(".pdf-content");
const find = (selector, label) => [...doc.querySelectorAll(selector)].find(el => el.textContent.trim() === label);
assert.ok(find("h2", "大見出しの確認"));
assert.equal(find("h3", "小見出しの確認").style.textAlign, "right");
assert.ok(find("h2", "旧見出し"));
assert.equal(find("p", "中央揃えの本文").style.textAlign, "center");
assert.ok(find("strong", "太字"));
assert.ok(find("em", "斜体"));
assert.ok(find("strong em", "太字と斜体"));
assert.ok(find("u", "下線"));
assert.ok(find("s", "取り消し線"));
assert.equal(find("span", "赤色").getAttribute("style"), "color:" + RICH_TEXT_COLOR_HEX.red + ";");
assert.equal(find("span", "赤色").querySelector("strong"), null);
const highlighted = find("span", "背景色と文字サイズ");
assert.equal(highlighted.style.fontSize, "150%");
assert.ok(highlighted.style.backgroundColor);
assert.equal(content.querySelectorAll("hr").length, 2);
assert.equal(content.querySelector("ruby rt").textContent, "かんじ");
assert.ok(find("blockquote strong", "引用内の太字"));
assert.equal(find("a", "PARARI").getAttribute("href"), "https://www.parari.app/");
assert.ok(find("ol > li strong", "第一項"));
assert.ok(find("ol ol li em", "入れ子"));
assert.ok(find(".panel-aside strong", "注意本文"));
assert.ok(find(".accordion-body em", "展開される本文"));
assert.ok(find("caption", "表の確認"));
assert.ok(find("td", "**リテラル**"), "TABLE data remains literal; TABLE styling is structured");
assert.equal(content.querySelector("figure img").getAttribute("src"), "https://example.com/photo.png");
assert.ok(find("figcaption", "画像の説明"));
assert.equal(find("a", "ボタン").getAttribute("href"), "https://example.com/button");
assert.equal(find("a", "外部リンク").parentElement.style.textAlign, "right");
assert.equal(doc.querySelectorAll(".noteref").length, 2);
assert.equal(new Set([...doc.querySelectorAll("[id]")].map(el => el.id)).size, doc.querySelectorAll("[id]").length);
for (const link of doc.querySelectorAll("a[href^='#']")) assert.ok(doc.getElementById(link.hash.slice(1)), "all note backlinks resolve");
assert.doesNotMatch(content.textContent, /## 大見出し|### 小見出し|⟦|!!red|\*\*太字|\[\[漢字/);
assert.equal(doc.querySelector("script,[onerror]"), null);
assert.match(doc.body.textContent, /<sCrIpT>alert\(1\)<\/sCrIpT>/);
assert.match(pdfPrintCss, /print-color-adjust:exact/);
assert.match(pdfPrintCss, /list-style-type:decimal/);

// Invalid raw HTML, links and images must not become active content even
// if a malformed response reaches the print component.
const badModel = structuredClone(model);
badModel.items[0].blocks = [
  { type: "text", text: "[Danger](javascript:alert(1)) <svg onload=alert(1)>" },
  { type: "link", label: "Unsafe", url: "javascript:alert(1)" },
  { type: "image", url: "javascript:alert(1)", caption: "bad" },
  { type: "image", url: "/\\evil.example/photo", caption: "bad" },
  { type: "image", url: "/ok.png", caption: '<img onerror="alert(1)">' },
];
const bad = new JSDOM(renderToStaticMarkup(React.createElement(PdfPrintDocument, {model:badModel}))).window.document;
assert.equal(bad.querySelector("svg,script,[onload],[onerror],a[href^='javascript:']"), null);
assert.equal(bad.querySelectorAll("img").length, 1);
assert.equal(bad.querySelector("img").getAttribute("src"), "/ok.png");

// Optional fixture for local Chromium print QA (never writes in the default build).
if (process.env.PDF_PRINT_TEST_HTML) {
  const local = markup.replace("https://example.com/photo.png", "./sample.svg");
  fs.writeFileSync(process.env.PDF_PRINT_TEST_HTML, '<!doctype html><html lang="ja"><meta charset="utf-8"><style>' + pdfPrintCss + '</style><main class="pdf-print-root">' + local + '</main></html>');
}
console.log("PASS: PDF print rich TEXT, all eight supported panels, legacy headings, footnote anchors, color, nested lists, literal tables, escaped text, safe images/links, read-only SSOT.");
