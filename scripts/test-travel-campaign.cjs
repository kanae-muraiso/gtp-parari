// 2027-01-01 JST — Travel routes must remain a read-only wrapper around existing work creation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = path => fs.readFileSync(path,"utf8");
const shared = read("src/app/travel/shared.tsx");
const landing = read("src/app/travel/page.tsx");
const guide = read("src/app/travel/guide/page.tsx");
const start = read("src/app/travel/start/TravelStart.tsx");
const startRoute = read("src/app/travel/start/page.tsx");
assert.match(shared,/PHOTO_MAX_COUNT, PHOTO_MAX_BYTES/);
assert.match(shared,/travelPhotoPath = "\/my\/photo-diary"/);
assert.match(shared,/travelLoginPath = "\/login\?returnTo=" \+ encodeURIComponent\(travelStartPath\)/);
assert.match(shared,/process\.env\.VERCEL_ENV === "production" && photoDiaryEnabled\(\)/);
assert.match(shared,/if \(!photoDiaryEnabled\(\)\)/);
assert.match(startRoute,/index:false,follow:false/);
assert.match(startRoute,/photoDiaryEnabled\(\)\?<TravelStart\//);
assert.match(start,/if\(!studioEnabled\)await activateStudioForCurrentUser\(\)/);
assert.equal((start.match(/activateStudioForCurrentUser\(\)/g)||[]).length,1);
assert.match(start,/onClick=\{\(\)=>void start\(\)\}/);
assert.match(start,/router\.push\(travelPhotoPath\)/);
assert.match(landing,/完成イメージ（イラスト）/);
assert.match(guide,/画面イメージ（操作説明用）/);
for(const id of ["first","daily","past","book","share","private","export","faq"]){
  assert(guide.includes('id="'+id+'"'),"Guide anchor missing: "+id);
}
for(const name of ["waikiki-campaign.webp","book-campaign.webp","train-campaign.webp"]){
  assert(fs.existsSync("public/travel/"+name),name+" missing");
}
assert.match(read("src/app/my/profile/page.tsx"),/"travel",/);
assert.match(read("src/app/sitemap.ts"),/travelPublic \? \["\/travel", "\/travel\/guide"\] : \[\]/);
console.log("PASS: travel routes reuse existing photo diary + safe login continuation, explicit STUDIO activation, gated SEO, guide anchors and assets.");
