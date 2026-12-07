const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
const original=require.extensions[".ts"];
require.extensions[".ts"]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
try{
 const {UI_LOCALES,normalizeUiLocale,resolveUiLocale,legacyUiLanguage,supportedPageLocale,localizedHref}=require("../src/lib/parari/i18n/locale.ts");
 const {dictionaries,translate}=require("../src/lib/parari/i18n/messages.ts");
 const {extensionCatalog}=require("../src/lib/parari/extensions/catalog.ts");
 assert.equal(UI_LOCALES.length,7);assert.equal(new Set(UI_LOCALES.map(x=>x.code)).size,7);
 for(const [input,expected] of [["zh-Hant-HK","zh-TW"],["zh-SG","zh-CN"],["zh-Hans","zh-CN"],["pt-PT","pt-BR"],["es-MX","es"],["ko-KR","ko"],["ja-JP","ja"]])assert.equal(normalizeUiLocale(input),expected);
 assert.equal(resolveUiLocale("ko","ja","en"),"ko");assert.equal(resolveUiLocale("xx","zh-TW","en"),"zh-TW");assert.equal(resolveUiLocale(null,null,"fr;q=1,es;q=0.8,ko;q=0.9"),"ko");assert.equal(resolveUiLocale(null,null,"ja;q=0,fr"),"en");assert.equal(resolveUiLocale(null,null,["fr","pt-PT"]),"pt-BR");
 for(const {code} of UI_LOCALES){assert.deepEqual(Object.keys(dictionaries[code]).sort(),Object.keys(dictionaries.en).sort());for(const key of Object.keys(dictionaries.en))assert.ok(translate(code,key).trim());for(const tool of extensionCatalog){assert.ok(translate(code,tool.descriptionKey));assert.equal(supportedPageLocale(code,tool.languages),code==="ja"?"ja":"en");}assert.equal(legacyUiLanguage(code),code==="ja"?"ja":"en");}
 const old=dictionaries.ko["common.save"];delete dictionaries.ko["common.save"];assert.equal(translate("ko","common.save"),"Save");dictionaries.ko["common.save"]=old;
 assert.equal(localizedHref("/extension?x=1#top","zh-TW"),"/extension?x=1&lang=zh-TW#top");assert.throws(()=>localizedHref("//evil.example","ja"));
 assert.match(fs.readFileSync("src/components/parari/settings/UiLanguage.tsx","utf8"),/t:\(ja:string,en:string\)=>language==="en"\?en:ja/);
 console.log("PASS: seven UI locales, negotiation, complete starter dictionaries, English fallback, legacy adapter and safe localized links.");
}finally{if(original)require.extensions[".ts"]=original;else delete require.extensions[".ts"];}
