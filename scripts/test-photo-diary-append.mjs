// Node 22.18+ TypeScript stripping; run against the real SSOT parser/serializer.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath,pathToFileURL } from "node:url";
import path from "node:path";
const root=fileURLToPath(new URL("../",import.meta.url));
registerHooks({resolve(specifier,context,next){
  if(specifier.startsWith("@/")){
    const file=path.join(root,"src",specifier.slice(2)+".ts");
    if(existsSync(file))return next(pathToFileURL(file).href,context);
  }
  if(specifier.startsWith(".")&&context.parentURL?.startsWith("file:")&&!path.extname(specifier)){
    const candidate=new URL(specifier+".ts",context.parentURL);
    if(existsSync(candidate))return next(candidate.href,context);
  }
  return next(specifier,context);
}});
const {captureDayFromTitle,suggestDiaryPage,digestUuid,appendRawPanels}=await import("../src/lib/parari/photoDiary/appendPolicy.ts");
const {photoAssetRef}=await import("../src/lib/parari/photoDiary/assets.ts");
const {photoPageSsot,appendDiaryManuscript,diaryPhotoRefs}=await import("../src/lib/parari/photoDiary/manuscript.ts");
const {parseBlocks}=await import("../src/lib/parari/ssot-v2/parseBlocks.ts");
const owner="11111111-1111-4111-8111-111111111111";
const old=photoAssetRef(owner,"22222222-2222-4222-8222-222222222222"),fresh=photoAssetRef(owner,digestUuid("a".repeat(64)));
assert.match(digestUuid("f".repeat(64)),/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
assert.equal(digestUuid("f".repeat(64)),digestUuid("f".repeat(64)));
assert.notEqual(digestUuid("f".repeat(64)),digestUuid("e".repeat(64)));
assert.throws(()=>digestUuid("bad"));
assert.equal(captureDayFromTitle("2026-12-22 Ko Olina"),"2026-12-22");
assert.equal(captureDayFromTitle("2026-02-29"),null);
assert.equal(captureDayFromTitle("2026-12-22x"),null);
const pages=[{id:"first",title:"2026-12-22 Ko Olina",day:"2026-12-22"},{id:"second",title:"2026-12-23",day:"2026-12-23"}];
assert.equal(suggestDiaryPage("2026-12-22",pages),"first");
assert.equal(suggestDiaryPage("2026-12-22",[...pages,{...pages[0],id:"other"}]),"");
assert.equal(suggestDiaryPage(null,pages),"");
assert.equal(suggestDiaryPage("2026-12-24",pages),"");
assert.equal(appendRawPanels("old\n","new"),"old\n\nnew\n");
const source=photoPageSsot("2026-12-22",[{url:old,caption:"既存の説明"}])+"\n[T]\nハワイ旅行の本文。\n**変えません**。\n";
const result=appendDiaryManuscript(source,[{url:old,caption:"重複"},{url:fresh,caption:"新しい画像"},{url:fresh,caption:"重複"}]);
assert.ok(result.startsWith(source));
assert.deepEqual(diaryPhotoRefs(result),[old,fresh]);
assert.equal(parseBlocks(result).length,parseBlocks(source).length+1);
assert.equal(appendDiaryManuscript(result,[{url:fresh,caption:"変更しない"}]),result);
// Existing legacy/plain TEXT source and an empty PAGE body must remain valid.
for(const input of [photoPageSsot("day",[]),photoPageSsot("day",[])+"\n普通の本文\n",photoPageSsot("day",[])+"\n[T]\n"]){
  const added=appendDiaryManuscript(input,[{url:fresh,caption:"photo"}]);
  assert.ok(added.startsWith(input));
  assert.deepEqual(diaryPhotoRefs(added),[fresh]);
}
assert.throws(()=>appendDiaryManuscript(source,[{url:"https://example.org/private.jpg",caption:"bad"}]));
console.log("PASS: actual SSOT append parser/serializer, original body, exact duplicate prevention, capture date suggestions and deterministic photo IDs.");
