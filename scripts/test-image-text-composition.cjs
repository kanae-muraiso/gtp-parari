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

const load=loader(), dir="src/components/parari/panels/image/";
const {defaultOverlay,readImageText,writeImageText,clearImageText,validOverlay}=load(dir+"imageTextComposition.ts");
const {parseImagePanel}=load(dir+"parseImagePanel.ts");
const {serializeImagePanel}=load(dir+"serializeImagePanel.ts");
const {parseBlocks}=load("src/lib/parari/ssot-v2/parseBlocks.ts");
const {renderEmailPage}=load("src/lib/parari/email/renderEmailPage.ts");
const sourceUrl="https://example.com/storage/v1/object/public/parari-images/owner/inline/original.jpg";
const renderedUrl="https://example.com/storage/v1/object/public/parari-images/owner/inline/rendered.jpg";
const settings=defaultOverlay();
settings.layers[0].text="Holiday";
settings.layers[1].text="GIFT CARD BONUS";
settings.layers[2].text="説明\n[T]\n<script>text</script>\u2028次の行";
const composition={version:1,sourceUrl,renderedUrl,settings};
assert.ok(validOverlay(settings));
const lines=writeImageText(["custom: retain"],composition);
assert.equal(lines.length,2);
assert.ok(!lines[1].includes("\n"));
assert.ok(!lines[1].includes("\u2028"));
assert.deepEqual(readImageText(lines,renderedUrl),composition);
assert.equal(readImageText(lines,sourceUrl),null);
assert.equal(readImageText([...lines,lines[1]],renderedUrl),null);
assert.equal(readImageText(writeImageText([], {...composition,sourceUrl:"javascript:alert(1)"}),renderedUrl),null);
assert.equal(validOverlay({...settings,shade:100}),false);
assert.deepEqual(clearImageText(lines),["custom: retain"]);
const raw=serializeImagePanel({url:renderedUrl,caption:"A photo",imageWidth:"100",panelGap:"default",linkUrl:"",extraLines:lines,raw:""});
const blocks=parseBlocks(raw);
assert.equal(blocks.length,1);
assert.equal(blocks[0].tag,"IMAGE");
const data=parseImagePanel(raw,blocks[0]);
assert.deepEqual(readImageText(data.extraLines,data.url),composition);
const email=renderEmailPage("[PAGE]\ntitle: Test\n\n"+raw,"","https://www.parari.app/p/12345678-1234-4234-9234-123456789abc");
const doc=new JSDOM(email.html).window.document;
assert.equal(doc.querySelector("img").getAttribute("src"),renderedUrl);
assert.ok(!email.html.includes(sourceUrl));
assert.ok(!email.html.includes("imageTextComposition"));
assert.ok(!email.html.includes("GIFT CARD BONUS"));
console.log("IMAGE text composition metadata roundtrip and EMAIL integration: passed");
