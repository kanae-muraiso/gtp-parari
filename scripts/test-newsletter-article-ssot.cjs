const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const previous = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  module._compile(result.outputText, filename);
};

try {
  const { parseBlocks } = require("../src/lib/parari/ssot-v2/parseBlocks.ts");
  const { serializeBlocks } = require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
  const {
    articleHeader, readArticleHeader, parseArticleSections,
    canReadArticle, selectReadableSections,
  } = require("../src/lib/parari/newsletter/articleSsot.ts");

  const issue = [
    "[PAGE]\ntitle: 第1号",
    "[IMAGE] https://example.test/cover.jpg",
    "[TOC]",
    "[ARTICLE:public] ご挨拶",
    "[T]\nPublic article",
    "[IMAGE] https://example.test/public.jpg",
    "[/ARTICLE]",
    "[T]\nFree offer",
    "[SUBSCRIBE]",
    "[ARTICLE:member] 購読者限定",
    "[T]\nMEMBER_SECRET",
    "[IMAGE] https://example.test/MEMBER_SECRET.jpg",
    "[/ARTICLE]",
    "[ARTICLE:paid toc: off] 有料記事",
    "[VIDEO] https://example.test/PAID_SECRET.mp4",
    "[T]\nPAID_SECRET",
    "[/ARTICLE]",
    "[APPLICATION id: 11111111-1111-4111-8111-111111111111]",
  ].join("\n\n");

  const sections = parseArticleSections(issue);
  const articles = sections.filter(s => s.kind === "article");
  const contentTags = blocks => blocks.filter(b => b.raw.trim()).map(b => b.kind === "text" ? "TEXT" : b.tag);
  assert.deepEqual(sections.map(s => s.kind), ["panels", "article", "panels", "article", "panels", "article", "panels"]);
  assert.deepEqual(articles.map(a => [a.title, a.access, a.includeInToc]), [
    ["ご挨拶", "public", true], ["購読者限定", "member", true], ["有料記事", "paid", false],
  ]);
  assert.deepEqual(contentTags(articles[0].blocks), ["TEXT", "IMAGE"]);
  assert.deepEqual(contentTags(articles[1].blocks), ["TEXT", "IMAGE"]);
  assert.deepEqual(contentTags(articles[2].blocks), ["VIDEO", "TEXT"]);
  assert.deepEqual(contentTags(sections[2].blocks), ["TEXT", "SUBSCRIBE"]);
  assert.deepEqual(contentTags(sections.at(-1).blocks), ["APPLICATION"]);
  for (const article of articles) {
    assert.equal(issue.slice(article.start.start, article.start.end), article.start.raw);
    assert.equal(issue.slice(article.end.start, article.end.end), article.end.raw);
    const info = { title: article.title, access: article.access, includeInToc: article.includeInToc };
    assert.deepEqual(readArticleHeader(articleHeader(info)), info);
  }
  assert.equal(readArticleHeader("[ARTICLE:MEMBER toc: on] 日本語").access, "member");
  assert.throws(() => articleHeader({ title: "bad\n[T]", access: "public", includeInToc: true }));
  assert.throws(() => articleHeader({ title: "bad", access: "other", includeInToc: true }));
  assert.throws(() => articleHeader({ title: "", access: "public", includeInToc: true }));

  // Verify normalization by the existing serializer and a subsequent parse.
  const normalized = serializeBlocks(parseBlocks(issue, { articleBoundaries: true }));
  assert.equal(serializeBlocks(parseBlocks(normalized, { articleBoundaries: true })), normalized);
  const normalizedSections = parseArticleSections(normalized);
  assert.deepEqual(normalizedSections.filter(s => s.kind === "article").map(a => [a.title, a.access, contentTags(a.blocks)]),
    articles.map(a => [a.title, a.access, contentTags(a.blocks)]));
  assert.equal(parseArticleSections(issue.replaceAll("\n", "\r\n")).filter(s => s.kind === "article").length, 3);

  // All three viewing tiers; restricted ARTICLEs hide all of their raw panels.
  const publicSections = selectReadableSections(issue, "public");
  const memberSections = selectReadableSections(issue, "member");
  const paidSections = selectReadableSections(issue, "paid");
  assert.equal(publicSections.filter(s => s.kind === "locked").length, 2);
  assert.equal(memberSections.filter(s => s.kind === "locked").length, 1);
  assert.equal(paidSections.filter(s => s.kind === "locked").length, 0);
  const publicJson = JSON.stringify(publicSections), memberJson = JSON.stringify(memberSections);
  for (const secret of ["MEMBER_SECRET", "PAID_SECRET", "購読者限定", "有料記事"]) assert.ok(!publicJson.includes(secret));
  assert.ok(memberJson.includes("MEMBER_SECRET"));
  assert.ok(!memberJson.includes("PAID_SECRET"));
  assert.ok(JSON.stringify(paidSections).includes("PAID_SECRET"));
  for (const section of publicSections.filter(s => s.kind === "locked")) {
    assert.deepEqual(Object.keys(section).sort(), ["access", "kind"]);
  }
  assert.ok(publicJson.includes("Free offer"));
  assert.ok(publicJson.includes("APPLICATION"));
  for (const [i, required] of ["public", "member", "paid"].entries()) {
    for (const [j, reader] of ["public", "member", "paid"].entries()) assert.equal(canReadArticle(required, reader), j >= i);
  }
  assert.equal(canReadArticle("unknown", "paid"), false);
  assert.equal(canReadArticle("public", undefined), false);
  assert.throws(() => selectReadableSections(issue, undefined));

  const malformed = [
    "[ARTICLE:member] Missing end\n[T]\nSECRET",
    "[/ARTICLE]\n[T]\nSECRET",
    "[ARTICLE:paid] Outer\n[ARTICLE:public] Inner\n[T]\nSECRET\n[/ARTICLE]\n[/ARTICLE]",
    "[ARTICLE:members] Invalid\n[T]\nSECRET\n[/ARTICLE]",
    "[ARTICLE:paid] Invalid\n[T]\nSECRET\n[/ARTICLE bad]",
    "[ARTICLE:paid\n[T]\nSECRET\n[/ARTICLE]",
    "[ARTICLE:paid]\n[T]\nSECRET\n[/ARTICLE]",
    "[ARTICLE] SECRET\n[/ARTICLE]",
    "[ARTICLE:paid unexpected] Hidden\n[T]\nSECRET\n[/ARTICLE]",
    "[ARTICLE:paid] Hidden\n[PAGE] Second\n[T]\nSECRET\n[/ARTICLE]",
    "[PAGE] First\n[T]\ntext\n[PAGE] Second",
    "[BOOK]\n[PAGE] First",
    "[ARTICLE:paid] Hidden\n[MARKDOWN]\n[/ARTICLE]\n[/MARKDOWN]\n[T]\nSECRET",
  ];
  for (const invalid of malformed) {
    assert.throws(() => parseArticleSections(invalid), invalid);
    assert.throws(() => selectReadableSections(invalid, "public"), invalid);
  }

  // Marker-shaped examples inside explicitly protected Markdown are literal data.
  const literal = "[ARTICLE:member] Example\n[MARKDOWN]\n[ARTICLE:paid] sample\n[/ARTICLE]\n[/MARKDOWN]\n[T]\ninside\n[/ARTICLE]\n[T]\noutside";
  const literalSections = parseArticleSections(literal);
  assert.deepEqual(literalSections.map(s => s.kind), ["article", "panels"]);
  assert.deepEqual(contentTags(literalSections[0].blocks), ["MARKDOWN", "TEXT"]);
  assert.ok(literalSections[0].blocks[0].raw.includes("[ARTICLE:paid]"));
  assert.ok(!JSON.stringify(selectReadableSections(literal, "public")).includes("inside"));

  // The ordinary SSOT path and its legacy semantics remain unchanged.
  const legacyFixtures = [
    "[BOOK]\ntitle: Book\n[PAGE] Legacy\n[IMAGE] https://example.test/legacy.jpg\nLegacy body",
    "[PAGE]\ntitle: Page\n[T]\nNormal text\n[GAME]\n[/GAME]",
    "[T]\n[/ARTICLE]\nThis is ordinary text",
    "[MARKDOWN]\n[ARTICLE:paid] Example\n[/ARTICLE]\n[/MARKDOWN]",
  ];
  assert.deepEqual(parseBlocks(legacyFixtures[0]).map(b => b.kind === "text" ? "TEXT" : b.tag), ["BOOK", "PAGE", "IMAGE", "TEXT"]);
  assert.deepEqual(parseBlocks(legacyFixtures[2]).map(b => b.kind), ["text"]);
  assert.ok(parseBlocks(legacyFixtures[2])[0].raw.includes("[/ARTICLE]"));
  for (const legacy of legacyFixtures) assert.deepEqual(parseBlocks(legacy), parseBlocks(legacy, { articleBoundaries: false }));
  console.log("PASS: NEWSLETTER flat ARTICLE ranges, normal panel round-trip, public/member/paid selection, malformed ranges and legacy parser opt-in isolation.");
} finally {
  if (previous) require.extensions[".ts"] = previous;
  else delete require.extensions[".ts"];
}
