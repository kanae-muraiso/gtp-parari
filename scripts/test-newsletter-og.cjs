const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  Module = require("node:module");
const resolve = Module._resolveFilename,
  load = Module._load;
const book = "11111111-1111-4111-8111-111111111111",
  id = "22222222-2222-4222-8222-222222222222",
  old = "33333333-3333-4333-8333-333333333333";
let data;
Module._resolveFilename = function (name, ...args) {
  return resolve.call(
    this,
    name.startsWith("@/")
      ? path.join(process.cwd(), "src", name.slice(2))
      : name,
    ...args,
  );
};
Module._load = function (name, ...args) {
  if (name === "@/lib/billing/supabaseAdmin")
    return {
      supabaseAdmin: {
        rpc: async (name, q) => {
          assert.equal(name, "newsletter_action");
          assert.equal(q.p_actor, null);
          assert.equal(q.p_action, "read");
          return { data };
        },
      },
    };
  if (name === "server-only") return {};
  if (name === "./Read") return () => null;
  return load.call(this, name, ...args);
};
for (const ext of [".ts", ".tsx"])
  require.extensions[ext] = (m, f) =>
    m._compile(
      ts.transpileModule(fs.readFileSync(f, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText,
      f,
    );
const { GET } = require("../src/app/api/og/newsletter/[book]/route.ts");
const { generateMetadata } = require("../src/app/letters/[book]/page.tsx");
const {
  issueData,
  coverIds,
  tocStyles,
  projectRead,
  unpack,
  retro,
} = require("../src/lib/parari/newsletter/edition");
const {
  galleries,
  galleryOf,
  sampleCover,
} = require("../src/components/parari/newsletter/coverArt");
const {
  skeleton,
  applyCover,
} = require("../src/components/parari/newsletter/paper");
const params = Promise.resolve({ book });
const metadata = (issue) =>
  generateMetadata({ params, searchParams: Promise.resolve({ issue }) });
const get = (q = "") =>
  GET(new Request("https://example.org/?" + q), { params });
async function test() {
  const { readBookPurpose } = require("../src/lib/parari/book/mode");
  const { setNewsletterMode } = require("../src/lib/parari/newsletter/manual");
  const { newBook } = require("../src/lib/parari/newsletter/edition");
  const { readDiaryMode,makeDiaryTemplate } = require("../src/lib/parari/templates/diaryTemplates");
  const purpose = source => readBookPurpose("[BOOK]\n"+source);
  assert.equal(purpose("workType: book").mode,"book");
  assert.equal(purpose("newsletterMode: general").mode,"book");
  assert.equal(purpose("title: 普通\n\n[T]\nmode: newsletter").mode,"book");
  assert.equal(purpose("newsletter: true").newsletterMode,"general");
  assert.equal(purpose("newsletter: true\naudience: customer").newsletterMode,"customer");
  assert.equal(purpose("mode: newsletter\nnewsletter: true\nnewsletterMode:").newsletterMode,"");
  assert.equal(purpose("mode: newsletter\nnewsletterMode: invalid").newsletterMode,"");
  assert.equal(purpose("mode: diary\nnewsletter: true\ndiaryMode: personal").mode,"diary");
  assert.equal(readDiaryMode("[BOOK]\nmode: newsletter\ndiaryMode: exchange"),null);
  assert.equal(readDiaryMode("[BOOK]\ndiaryMode: personal"),"personal");
  for(const type of ["personal","exchange"]){
    const s=makeDiaryTemplate(type,"日記").ssot;
    assert.ok(s.includes("mode: diary\ndiaryMode: "+type)&&!s.includes("workType: book"));
  }
  const pending=setNewsletterMode("[BOOK]\ntitle: 誌名\n\n[PAGE_REF id="+id+"]","");
  assert.ok(pending.startsWith("[BOOK]\nmode: newsletter\nnewsletterMode:\n"));
  assert.equal(readBookPurpose(pending).newsletterMode,"");
  for(const audience of ["general","customer"]){
    const changed=setNewsletterMode(pending,audience);
    assert.equal(readBookPurpose(changed).newsletterMode,audience);
    assert.equal(readBookPurpose(setNewsletterMode(changed,null)).mode,"book");
    assert.ok(changed.endsWith("[PAGE_REF id="+id+"]"));
    const made=newBook({title:"test",publisher:"test",intro:"",open:false,design:0},audience).source;
    assert.ok(!made.includes("workType: book"));
    assert.equal(readBookPurpose(made).newsletterMode,audience);
  }
  const {field,patch,nextDate,issueDraft}=require("../src/lib/parari/newsletter/manual")
  const raw="[PAGE] 朝\ntitle: 朝\nvisibility: private\n\n[T]\n本文\npublishMode: manual"
  const weekly=patch("[BOOK] 週報\ntitle: 週報\n\n[PAGE_REF id="+id+"]",{newsletter:"true",frequency:"weekly",publishTime:"08:00",publishDay:"monday"})
  assert.ok(weekly.endsWith("[PAGE_REF id="+id+"]"))
  const monday=Date.parse("2026-12-14T08:00:00+09:00")
  assert.equal(nextDate(weekly,raw,monday),"2026-12-20T23:00:00.000Z")
  const special=patch(raw,{publishMode:"scheduled",publishAt:"2026-12-16T09:00:00+09:00"})
  assert.equal(nextDate(weekly,special,monday),"2026-12-16T00:00:00.000Z")
  assert.throws(()=>nextDate(weekly,special,monday+7*86400000))
  assert.equal(nextDate(weekly,patch(special,{publishMode:"manual"}),monday),null)
  assert.equal(field(special,"visibility"),"private")
  assert.ok(special.endsWith("[T]\n本文\npublishMode: manual"))
  const manualSource=issueData(issueDraft(special),0,true).source
  assert.equal(unpack(manualSource).panels[0].children[0].ssot,"[T]\n本文\npublishMode: manual")
  assert.ok(!manualSource.includes("publishAt"))
  assert.throws(()=>issueData(issueDraft(raw+"\n[ARTICLE]\n秘密"),0,true))
  const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks")
  assert.equal(field(parseBlocks(special)[0].raw,"publishMode"),"scheduled")
  assert.equal(field(parseBlocks(weekly)[0].raw,"newsletter"),"true")
  const {
    samples,
    genres,
  } = require("../src/components/parari/newsletter/sampleIssues");
  const { editionView } = require("../src/lib/parari/newsletter/edition");
  assert.equal(new Set(samples.map((s) => s.title)).size, 24);
  for (const g of genres)
    assert.equal(samples.filter((s) => s.genre === g).length, 3);
  for (const { draft: issue } of samples) {
    assert.ok(fs.existsSync("public" + issue.cover), issue.cover);
    const restoredIssue = unpack(issueData(issue, 0, true).source);
    assert.deepEqual(restoredIssue.panels, issue.panels);
    assert.deepEqual(restoredIssue.design, issue.design);
    for (const [tier, visible] of [
      ["sample", [0]],
      ["free", [0, 1, 3]],
      ["paid", [0, 1, 2, 3]],
    ]) {
      const result = editionView(restoredIssue.panels, tier, false, true);
      assert.deepEqual(
        result.blocks.map((b) => b.title),
        visible.map((i) => issue.panels[i].title),
      );
      assert.equal(result.toc.length, 3);
    }
  }
  data = {
    book: {
      id: book,
      title: "湖畔の教室だより",
      publisher: "湖畔英語教室",
      design: 0,
      customer: false,
      last_number: 0,
    },
    issue: null,
  };
  assert.match((await metadata()).title, /創刊準備中/);
  assert.equal((await get()).status, 200);
  data.book.last_number = 2;
  data.issue = {
    id,
    number: 2,
    published_at: "2026-12-12T16:00:00Z",
    title: "冬の朝、英語で話す時間",
  };
  const draft = skeleton(1);
  const {
    makeSection,
    sectionOf,
    insertSection,
  } = require("../src/components/parari/newsletter/sections");
  const mixed = [
    "profile",
    "afterword",
    "promotion",
    "article",
    "opening",
  ].reduce(
    (list, role) =>
      insertSection(
        list,
        makeSection(role === "promotion" ? "募集案内" : "見本", role, "編集室"),
      ),
    [],
  );
  const {
    compileBlocks,
  } = require("../src/lib/parari/reader/compileReaderView");
  const page = (ssot) => ({ kind: "page", ssot });
  const article = {
    ...mixed[1],
    title: "夏の特集",
    children: [
      page("[LIST]\n- 夏の旅行"),
      { kind: "text", text: "写真のこと" },
      page("[CAROUSEL]\n[CARD]\n[T]\n旅の記録\n[/CARD]\n[/CAROUSEL]"),
      page("[YOUTUBE] https://www.youtube.com/watch?v=abcdefghijk"),
      page("[TABLE]\nA | B"),
      page("[FORM]"),
      page("[BUTTON] ボタン | javascript:alert(1)"),
      { kind: "button", url: "https://example.com", label: "詳細" },
    ],
  };
  const full = {
    ...draft,
    title: "誌名",
    panels: [
      article,
      {
        ...article,
        target: "customer",
        title: "非公開",
        children: [page("[NOTICE]\n会員だけの特典")],
      },
    ],
  };
  const snapshot = issueData(full, 0, false).source;
  {
    const {field,patch}=require("../src/lib/parari/newsletter/manual");
    const {bookSource,issuePage,structuredIssue,readIssue,nextIssue}=require("../src/lib/parari/newsletter/workDraft");
    const book=bookSource({title:"京都",audience:"general",org:"",fee:"free",intro:"紹介",publisher:"編集室",frequency:"weekly"});
    assert.equal(field(book,"visibility"),"private");
    assert.equal(field(book,"mode"),"newsletter");
    assert.equal(field(book,"publishTime"),"08:00");
    const src=patch(issuePage({...full,ack:true},"parent"),{publishMode:"manual"});
    assert(structuredIssue(src));
    const {issueParent,issueContext,writingHref}=require("../src/lib/parari/newsletter/issueNavigation");
    assert.equal(issueParent(src),"parent");
    assert.equal(issueParent("[PAGE]\noriginBookId: parent\n[T]\n本文"),"");
    assert.equal(writingHref("page-two"),"/writing/page-two");
    const parent={id:"parent",title:"誌名",content:book+"\n[PAGE_REF id=one]\n[BOOK_CHAPTER id=c] 章\n[PAGE_REF id=two]"};
    assert.deepEqual(issueContext(parent,"two"),{pageId:"two",title:"京都",publisher:"編集室",number:2,manage:"/editor/book/parent?page=two"});
    assert.equal(issueContext(parent,"other"),null);
    assert.equal(issueContext({...parent,content:"[BOOK]\n[PAGE_REF id=two]"},"two"),null);
    assert(!structuredIssue("[PAGE]\n[T]\nnewsletterPanels: headlines"));
    const restored=readIssue(src);
    const edited=issuePage({...restored,title:"冬の街歩き",panels:restored.panels.map((p,i)=>i?p:{...p,editions:["paid"],title:"冬の朝"})},"parent",src);
    const reopened=readIssue(edited);
    assert.equal(reopened.title,"冬の街歩き");
    assert.equal(reopened.panels[0].title,"冬の朝");
    assert.deepEqual(reopened.panels[0].editions,["paid"]);
    assert.deepEqual(reopened.panels[0].children,full.panels[0].children);
    assert.deepEqual(reopened.panels[1],full.panels[1]);
    assert.equal(field(edited,"originBookId"),"parent");
    assert.equal(field(edited,"publishMode"),"manual");
    assert.deepEqual(restored.panels,full.panels);
    assert.equal(restored.ack,true);
    assert.equal(field(issuePage(restored,"parent",src),"publishMode"),"manual");
    assert(!issueData(restored,0,true).source.includes("会員だけの特典"));
    const next=nextIssue(src,"parent");
    assert(!next.includes("会員だけの特典"));
    assert.equal(readIssue(next).panels[1].target,"customer");
    assert.deepEqual(readIssue(next).design,restored.design);
  }
  assert.deepEqual(unpack(snapshot).panels, full.panels);
  const released = issueData(full, 0, true).source;
  assert(!released.includes("会員だけの特典"));
  const access = { source: snapshot, book: { customer: false }, allowed: true };
  const viewed = projectRead(access, compileBlocks);
  assert.equal(viewed.blocks.length, 1);
  const children = viewed.blocks[0].children;
  assert.deepEqual(
    children.filter((c) => c.kind === "page").map((c) => c.display[0].kind),
    ["legacyUi", "carousel", "panel", "table", "panel", "button"],
  );
  assert(
    !/ssot|\[CAROUSEL\]|javascript:|会員だけの特典/i.test(
      JSON.stringify(viewed),
    ),
  );
  assert(!projectRead({ ...access, allowed: false }, compileBlocks).blocks);
  assert.throws(() => projectRead(access));
  for (const raw of [
    "[PAGE]",
    "[VIDEO_MIXER]",
    "[ARTICLE]",
    "[/ARTICLE]",
    "[BOOK]",
  ]) {
    assert.throws(() =>
      issueData(
        { ...draft, panels: [{ ...article, children: [page(raw)] }] },
        0,
        false,
      ),
    );
  }
  const mixedDraft = {
    ...draft,
    design: { ...draft.design, coverTheme: 4 },
    panels: mixed.map((p) => ({ ...p, title: "変更した見出し" })),
  };
  const restored = unpack(issueData(mixedDraft, 0, false).source);
  assert.deepEqual(restored.panels.map(sectionOf), [
    "opening",
    "article",
    "promotion",
    "afterword",
    "profile",
  ]);
  assert.equal(restored.design.coverTheme, 4);
  assert.equal(restored.design.theme, draft.design.theme);
  assert.throws(() =>
    issueData({ ...draft, panels: [{ ...mixed[0], role: "bad" }] }, 0, false),
  );
  assert.equal(draft.cover, retro(0));
  assert.equal(tocStyles.length, 6);
  for (const tocStyle of tocStyles) {
    const design = { ...draft.design, tocStyle, tocTitle: "今月の読みもの" };
    const { source } = issueData({ ...draft, design }, 0, false);
    assert.deepEqual(unpack(source).design, design);
    const guest = projectRead({ source, allowed: false });
    assert.deepEqual(guest.design, design);
    assert.equal(guest.blocks, undefined);
    assert.ok(guest.toc.every((row) => !Object.hasOwn(row, "src")));
  }
  for (const invalid of [
    { preset: "08" },
    { preset: "11" },
    { frame: "circle" },
    { tocStyle: "unknown" },
    { tocTitle: "a".repeat(61) },
    { tocTitle: "改行\n不可" },
  ]) {
    assert.throws(() =>
      issueData(
        { ...draft, design: { ...draft.design, ...invalid } },
        0,
        false,
      ),
    );
  }
  const assets = new Set();
  for (let i = 0; i < 20; i++) {
    for (const [style, gallery] of galleries.entries()) {
      if (i >= gallery.titles.length) continue;
      const cover = gallery.src(i);
      assets.add(cover);
      assert.equal(galleryOf(cover), style);
      if (i < 8) assert.ok(fs.existsSync("public" + sampleCover(style, i)));
      assert.ok(fs.existsSync("public" + cover));
      assert.equal(
        unpack(issueData({ ...draft, cover }, 0, false).source).cover,
        cover,
      );
    }
  }
  assert.equal(assets.size, 68);
  for (const cover of [
    "/newsletter/travel/20.webp",
    "/newsletter/travel/01.webp",
    "/newsletter/sketch/8.webp",
    retro(8),
    "/newsletter/pop/8.webp",
    "/newsletter/editorial/../0.webp",
    "/newsletter/retro/../0.webp",
    "https://example.org/0.webp",
  ])
    assert.throws(() => issueData({ ...draft, cover }, 0, false));
  draft.panels[0].children[0].text = "PRIVATE BODY";
  data.source = issueData(draft, 0, false).source;
  const original = data.source;
  assert.equal(draft.design.preset, "01");
  assert.equal(draft.design.frame, "wide");
  assert.deepEqual(coverIds, [
    "01",
    "02",
    "03",
    "04",
    "05",
    "06",
    "07",
    "09",
    "10",
    "12",
  ]);
  for (const preset of coverIds) {
    const design = applyCover(
      { ...draft.design, article: "plain", tocStyle: "gray" },
      preset,
    );
    assert.equal(design.article, "plain");
    assert.equal(design.tocStyle, "gray");
    data.source = issueData({ ...draft, design }, 0, false).source;
    assert.deepEqual(unpack(data.source).design, design);
    assert.equal((await get("issue=" + id)).status, 200);
  }
  data.source = original;
  const latest = await metadata();
  assert.ok(!JSON.stringify(latest).includes("PRIVATE BODY"));
  assert.ok(latest.openGraph.images[0].url.endsWith("issue=" + id));
  assert.match(latest.title, /2026年12月13日/);
  assert.equal((await get("issue=" + old)).status, 404);
  for (const [format, w, h] of [
    ["og", 1200, 630],
    ["square", 1080, 1080],
    ["portrait", 1080, 1350],
  ]) {
    const r = await get("format=" + format + "&issue=" + id);
    assert.equal(r.status, 200);
    const png = Buffer.from(await r.arrayBuffer());
    assert.equal(png.readUInt32BE(16), w);
    assert.equal(png.readUInt32BE(20), h);
  }
  for (const g of galleries) {
    data.source = issueData({ ...draft, cover: g.src(7) }, 0, false).source;
    assert.equal((await get("issue=" + id)).status, 200);
  }
  data.issue = { ...data.issue, id: old, number: 1 };
  assert.ok((await metadata(old)).twitter.images[0].endsWith("issue=" + old));
  data.book.customer = true;
  assert.equal((await metadata()).openGraph, undefined);
  assert.equal((await get()).status, 404);
  assert.equal((await get("issue=" + old)).status, 404);
  console.log(
    "PASS newsletter metadata, public cover PNGs, issue isolation and invite-only exclusions",
  );
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
