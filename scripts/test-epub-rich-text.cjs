// 2026-10-07 20:15 JST
// PART: Compatibility, shared rendering and reading-progress regression checks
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


// scripts/test-epub-rich-text.cjs
// 2026-10-30 JST
// PART: Real EPUB package, rich notation, footnote targets and source preservation.
const {JSDOM} = require('jsdom');
const JSZip = require('jszip');
const {buildEpubModel} = require('../src/lib/parari/epub/buildEpubModel.ts');
const {buildEpub} = require('../src/lib/parari/epub/buildEpub.ts');
const {renderEpubInlines, renderEpubText} = require('../src/lib/parari/epub/renderEpubText.ts');
const {RICH_TEXT_COLOR_NAMES,RICH_TEXT_COLOR_HEX} = require('../src/lib/parari/richText/textColors.ts');
const source = `[BOOK]
title: PARARI 本文表現の確認
subtitle: 見出し・ルビ・リンク・引用・脚注
author: PARARI 検証用
cover: false
titlePage: true
toc: true

[PAGE] 第一のPAGE
[T]
## 見出しの確認

通常の本文です。**太字**、*斜体*、***太字と斜体***、!!red|赤色の強調!!、!!blue+italic|青色と斜体!!を確認します。
一度の改行は、段落内の改行です。

!!green+bold|緑の太字!!、⟦u+purple|紫の下線⟧、⟦u+orange+bold+italic|橙色の太字斜体下線⟧、⟦bg:yellow+s:150+red|赤色と背景色と文字サイズ⟧、！！以前の赤色強調！！。

### 小見出しの確認

[[漢字|かんじ]]と[[東京|とうきょう]]のルビを確認します。

[[PARARI]](https://www.parari.app/)へのリンクと、[[この語句]]{本文の語句に付けた注釈です。脚注から本文へ戻れます。}を確認します。

> これは引用の一行目です。
> 引用の二行目です。**引用内の太字**も確認します。
引用の後に続く通常本文です。

[TABLE]
caption: 表も引き続き出力できます
header: true
|項目|内容|
|確認|表の本文|
[/TABLE]

[T]
別のTEXTパネルの[[注釈]]{二つ目の注釈です。番号は同じPAGE内で続きます。}

[PAGE] 第二のPAGE
[T]
ここから次のPAGEです。改ページを確認します。

[[このPAGEの注釈]]{このPAGEでは注番号が1から始まります。}
`;
const context = () => ({notes:[], warnings:[]});
async function main() {
  const before = source;
  const result = await buildEpub(buildEpubModel(source));
  assert.equal(source, before);
  assert.deepEqual(result.warnings, []);
  const bytes = Buffer.from(await result.blob.arrayBuffer());
  const zip = await JSZip.loadAsync(bytes);
  const docs = new Map();
  for (const name of Object.keys(zip.files).filter(n=>n.endsWith('.xhtml'))) {
    docs.set(name, new JSDOM(await zip.file(name).async('string'), {contentType:'application/xhtml+xml'}).window.document);
  }
  const first = docs.get('EPUB/text/0001.xhtml');
  assert.equal(first.querySelector('h2 + h2')?.textContent, '見出しの確認');
  assert.equal(first.querySelector('h3').textContent, '小見出しの確認');
  assert.equal(first.querySelectorAll('ruby').length, 2);
  assert.equal(first.querySelector('ruby rt').textContent, 'かんじ');
  const exact=(selector,body)=>[...first.querySelectorAll(selector)].find(e=>e.textContent===body);
  const plainRed=exact('span','赤色の強調');
  assert.equal(plainRed.getAttribute('style'),'color:#dc2626;');
  assert.equal(plainRed.closest('strong'),null);
  assert.equal(plainRed.querySelector('strong'),null);
  const italicBlue=exact('span','青色と斜体');
  assert.equal(italicBlue.getAttribute('style'),'color:#2563eb;');
  assert.ok(italicBlue.querySelector('em'));
  assert.equal(italicBlue.querySelector('strong'),null);
  assert.ok(exact('span','緑の太字').querySelector('strong'));
  assert.equal(exact('span','緑の太字').getAttribute('style'),'color:#16a34a;');
  const purpleUnderline=exact('u','紫の下線');
  assert.equal(purpleUnderline.getAttribute('style'),'color:#9333ea;');
  assert.equal(purpleUnderline.querySelector('strong'),null);
  assert.ok(exact('u','橙色の太字斜体下線').querySelector('strong em'));
  assert.equal(exact('u','橙色の太字斜体下線').getAttribute('style'),'color:#ea580c;');
  const styled=exact('span','赤色と背景色と文字サイズ');
  assert.match(styled.getAttribute('style'),/color:#dc2626;/);
  assert.match(styled.getAttribute('style'),/background-color:#fff1a0;/);
  assert.match(styled.getAttribute('style'),/font-size:150%;/);
  const legacyRed=exact('span','以前の赤色強調');
  assert.equal(legacyRed.getAttribute('style'),'color:#dc2626;');
  assert.ok(legacyRed.querySelector('strong'));
  assert.ok([...first.querySelectorAll('strong em')].some(e=>e.textContent==='太字と斜体'));
  assert.ok(first.querySelector('blockquote strong'));
  assert.ok(!first.querySelector('blockquote').textContent.includes('引用の後'));
  assert.equal(first.querySelectorAll('aside').length, 2);
  assert.equal(first.querySelectorAll('table').length, 1);
  assert.equal(docs.get('EPUB/text/0002.xhtml').querySelectorAll('aside').length, 1);
  for (const [name, doc] of docs) {
    const ids = [...doc.querySelectorAll('[id]')].map(n=>n.id);
    assert.equal(ids.length,new Set(ids).size, `duplicate ID in ${name}`);
    for(const anchor of doc.querySelectorAll('a[href]')) {
      const href=anchor.getAttribute('href');
      if(/^https?:|mailto:/.test(href)) continue;
      const [file,fragment]=href.split('#');
      const target=path.posix.normalize(path.posix.join(path.posix.dirname(name),file||path.posix.basename(name)));
      assert.ok(zip.file(target), `missing file ${target}`);
      if(fragment) assert.ok(docs.get(target)?.getElementById(fragment), `missing ${href}`);
    }
    for(const note of doc.querySelectorAll('aside')) {
      assert.equal(note.getAttributeNS('http://www.idpf.org/2007/ops','type'),'footnote');
      assert.ok(doc.querySelector(`a[href="#${note.id}"]`));
    }
  }
  const css=await zip.file('EPUB/styles/book.css').async('string');
  assert.match(css,/page-break-before: always/);
  const c=context();
  const evil=renderEpubInlines('<script>alert(1)</script> [[危険]](javascript:alert) [[危険2|data:text/html,x]]',c);
  const safeDoc=new JSDOM(`<div>${evil}</div>`).window.document;
  assert.equal(safeDoc.querySelector('script,a'),null);
  assert.equal(c.warnings.length,1);
  assert.ok(safeDoc.body.textContent.includes('<script>'));
  // All eight palette colors preserve the chosen weight in both normal and
  // underlined runs. Legacy full-width tokens also accept named colors.
  for(const name of RICH_TEXT_COLOR_NAMES){
    for(const flags of ['', '+bold', '+italic', '+bold+italic']){
      for(const [token,tag] of [[`!!${name}${flags}|本文!!`,'span'],[`！！${name}${flags}|本文！！`,'span'],[`⟦u+${name}${flags}|本文⟧`,'u']]){
        const d=new JSDOM(`<div>${renderEpubInlines(token,context())}</div>`).window.document;
        const element=d.querySelector(tag);
        assert.equal(element.getAttribute('style'),`color:${RICH_TEXT_COLOR_HEX[name]};`,token);
        assert.equal(element.textContent,'本文',token);
        assert.equal(!!element.querySelector('strong'),flags.includes('bold'),token);
        assert.equal(!!element.querySelector('em'),flags.includes('italic'),token);
      }
    }
  }
  const hostile=new JSDOM(`<div>${renderEpubInlines('!!unknown|<script>alert(1)</script>!!',context())}</div>`).window.document;
  assert.equal(hostile.querySelector('script'),null);
  assert.equal(hostile.querySelector('span').getAttribute('style'),'color:#dc2626;');
  assert.equal(hostile.querySelector('span').textContent,'unknown|<script>alert(1)</script>');
  for(const token of ['[[表示]](https://example.com/?a=1&b=2)','[[https://example.com|表示]]','[[表示|https://example.com]]','⟦lk:https://example.com|表示⟧','[表示](https://example.com)','[[メール]](mailto:someone@example.com)','[[サイト内]](/my/works)']) {
    const doc=new JSDOM(`<div>${renderEpubInlines(token,context())}</div>`).window.document;
    assert.ok(doc.querySelector('a'), token);
    assert.ok(!doc.querySelector('ruby'), token);
  }
  assert.equal(renderEpubInlines('未完の **記号と[[記号',context()),'未完の **記号と[[記号');
  assert.match(renderEpubText('#旧見出し#\n\n##旧小見出し##',context()),/<h2>旧見出し<\/h2>\n<h3>旧小見出し<\/h3>/);
  assert.match(renderEpubText('左\n右\n\n次',context()),/<p>左<br\/>右<\/p>\n<p>次<\/p>/);
  const sample=process.argv.indexOf('--sample');
  if(sample>=0) fs.writeFileSync(process.argv[sample+1],bytes);
  console.log('PASS: rich EPUB headings, ruby, all eight foreground colors and explicit formatting, legacy colors, quotes, safe links, notes/backlinks across panels and PAGEs, table regression and page breaks.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
