// Real EMAIL renderer and API route; database/provider are isolated mocks.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const root = path.resolve(__dirname,"..");
function loader(mocks={}) {
  const cache = new Map();
  function load(filename) {
    filename=path.resolve(filename);
    if(cache.has(filename)) return cache.get(filename).exports;
    const mod=new Module(filename,module);
    cache.set(filename,mod);
    mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
    const original=mod.require.bind(mod);
    mod.require=name=>{
      if(Object.hasOwn(mocks,name))return mocks[name];
      if(name.startsWith("@/")||name.startsWith(".")){
        const base=name.startsWith("@/")?path.join(root,"src",name.slice(2)):path.resolve(path.dirname(filename),name);
        const target=[base,base+".ts",path.join(base,"index.ts")].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
        if(target?.endsWith(".ts"))return load(target);
      }
      return original(name);
    };
    mod._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
    return mod.exports;
  }
  return relative=>load(path.join(root,relative));
}

const load=loader();
const {makeNewsletterTemplate}=load("src/lib/parari/templates/newsletterTemplate.ts");
const {newsletterCopy}=load("src/lib/parari/extensions/newsletterCopy.ts");
const {UI_LOCALES}=load("src/lib/parari/i18n/locale.ts");
const {extensionSetup,isExtensionId,extensionCreationHref}=load("src/lib/parari/extensions/setup.ts");
const {extensionCatalog}=load("src/lib/parari/extensions/catalog.ts");
const {translate}=load("src/lib/parari/i18n/messages.ts");
const {readPanelSet,writePanelSet,panelInSet}=load("src/lib/parari/authoring/panelSets.ts");
const {parseBlocks}=load("src/lib/parari/ssot-v2/parseBlocks.ts");
const {renderEmailPage}=load("src/lib/parari/email/renderEmailPage.ts");
const url="https://www.parari.app/p/12345678-1234-4234-9234-123456789abc";
assert.equal(extensionSetup.newsletter.paid,false);
assert.equal(extensionSetup.newsletter.key,"parari_extension_newsletter");
assert.equal(isExtensionId("newsletter"),true);
assert.equal(extensionCreationHref("newsletter"),"/editor/new?extension=newsletter#extensions");
assert.equal(extensionCatalog.find(t=>t.id==="newsletter").languages.length,10);
for(const {code} of UI_LOCALES) {
 const c=newsletterCopy[code], template=makeNewsletterTemplate(code);
 assert.equal(c.length,9);assert.ok(c.every(x=>x.trim()));
 assert.equal(translate(code,"extensions.newsletter.description"),c[0]);
 assert.equal(template.kind,"page");
 assert.equal(readPanelSet(template.ssot),"newsletter");
 assert.match(template.ssot,/visibility: private/);
 assert.ok(template.ssot.includes("sourceLocale: "+code));
 const blocks=parseBlocks(template.ssot).filter(b=>b.raw.trim());
 assert.deepEqual(blocks.map(b=>b.kind==="panel"?b.tag:"TEXT"),["PAGE","IMAGE","TEXT","LIST","BUTTON"]);
 assert.ok(blocks.every(b=>panelInSet(b.kind==="panel"?b.tag:"TEXT","newsletter")));
 const ready=template.ssot.replace("url:\n","url: https://example.com/photo.jpg\n").replace(c[6]+" |",c[6]+" | https://example.com/read");
 const email=renderEmailPage(ready,"",url);
 const doc=new JSDOM(email.html).window.document;
 assert.equal(doc.documentElement.lang,code);
 assert.equal(doc.querySelector("h1").textContent,c[2]);
 assert.equal(doc.querySelector("img").src,"https://example.com/photo.jpg");
 assert.ok(doc.body.textContent.includes(c[3]));
 assert.ok(doc.body.textContent.includes(c[5]));
 assert.ok([...doc.querySelectorAll("a")].some(a=>a.href==="https://example.com/read"));
 assert.equal(readPanelSet(writePanelSet(template.ssot,"standard")),"standard");
}
assert.equal(panelInSet("VIDEO","newsletter"),false);
assert.equal(panelInSet("TABLE","newsletter"),false);
assert.equal(panelInSet("FORTUNE","newsletter"),false);
assert.equal(panelInSet("APPLICATION","newsletter"),false);
assert.equal(panelInSet("VIDEO","standard"),true);
assert.equal(readPanelSet("[BOOK]\nauthoringSet: newsletter\n"),"standard");
assert.equal(readPanelSet("[PAGEINFO]\nauthoringSet: newsletter\n"),"newsletter");
const mixed="[PAGE]\ntitle: A\n\n[T]\ntext\n[VIDEO] https://example.com/video";
assert.equal(writePanelSet(mixed,"newsletter").replace("authoringSet: newsletter\n",""),mixed);
const create=fs.readFileSync(path.join(root,"src/app/editor/new/page.tsx"),"utf8");
assert.match(create,/template.id==="newsletter"\?\{privateWork:true\}/);
assert.match(create,/!newsletter.loading&&newsletter.enabled/);
assert.match(create,/makeNewsletterTemplate\(locale\)/);
assert.match(fs.readFileSync(path.join(root,"src/components/parari/settings/LectureExtensionOption.tsx"),"utf8"),/checked=\{newsletter.enabled\}/);
assert.match(fs.readFileSync(path.join(root,"src/components/parari/works/MyWorksList.tsx"),"utf8"),/canExportPublishing&&readPanelSet\(work.content\?\?""\)==="newsletter"/);
console.log("NEWSLETTER package: ten locales, private draft, restricted panel set, email projection and activation wiring passed.");
