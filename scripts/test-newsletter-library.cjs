// Test the migration itself, including roles, row locks and immutable issue snapshots.
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const { PGlite } = require("@electric-sql/pglite");
const ts = require("typescript");
const cache = {};
function load(path) {
  if (cache[path]) return cache[path];
  const src = fs.readFileSync(path + ".ts", "utf8");
  const exp = (cache[path] = {});
  new Function(
    "exports",
    "require",
    ts.transpile(src, {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    }),
  )(exp, (p) =>
    load(require("node:path").resolve(require("node:path").dirname(path), p)),
  );
  return exp;
}
const { issueData, newBook, unpack, projectRead } = load(
  "src/lib/parari/newsletter/edition",
);
const migration = fs
  .readdirSync("supabase/migrations")
  .find((n) => n.endsWith("_newsletter_library.sql"));
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
async function fixture() {
  const db = new PGlite();
  await db.exec(`create role authenticated;create role anon;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key,email text);
 insert into auth.users select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'user'||n||'@example.test' from generate_series(1,105) n;`);
  await db.exec(fs.readFileSync("supabase/migrations/" + migration, "utf8"));
  await db.exec(
    fs.readFileSync(
      "supabase/migrations/20261212110000_newsletter_keep_draft.sql",
      "utf8",
    ),
  );
  await db.exec("set role service_role");
  const call = async (a, action, b = null, i = null, data = {}) =>
    (
      await db.query("select public.newsletter_action($1,$2,$3,$4,$5) as r", [
        a,
        action,
        b,
        i,
        JSON.stringify(data),
      ])
    ).rows[0].r;
  return { db, call };
}
module.exports = { fixture, id };
async function test() {
  const { db, call } = await fixture();
  const actor = id(1),
    reader = id(2),
    other = id(3);
  const params = newBook({
    title: "月だより",
    intro: "紹介",
    design: 0,
    publisher: "発行者",
    open: true,
  });
  const { id: b } = await call(actor, "create", null, null, params);
  await assert.rejects(call(actor, "create", null, null, params), {
    code: "23505",
  });
  const act = (a, op, i = null, d = {}) => call(a, op, b, i, d);
  const draft = {
    title: "号",
    cover: "/newsletter/lake/1.webp",
    author: "私",
    body: "## 公開見出し\n\n限定本文",
    ack: true,
  };
  assert.throws(() => issueData({ ...draft, body: "[PAGE]\nissue" }, 0, true));
  const data = issueData(draft, 0, true);
  assert.deepEqual(unpack(data.source, true), draft);
  const publisher = id(101);
  const { id: book } = await call(publisher, "create", null, null, params);
  const headline = {
    kind: "headline",
    target: "common",
    title: "共通",
    visible: true,
    toc: true,
    author: "編集部",
  };
  const panels = [
    { kind: "text", text: "まえがき" },
    headline,
    { kind: "text", text: "## 小見出し\n\n読者の皆様" },
    {
      ...headline,
      target: "customer",
      title: "内部見出し",
      visible: false,
      author: "内部著者",
    },
    { kind: "text", text: "### 内部連絡\n\n宿題" },
    { kind: "image", src: "data:image/jpeg;base64,/9j/aaaa", alt: "教室" },
    { kind: "button", label: "内部リンク", url: "https://priv.example.test" },
    { ...headline, target: "general", title: "公開目次", visible: false },
    { kind: "button", label: "申込", url: "https://example.test" },
    { ...headline, title: "非公開目次", toc: false },
    { kind: "text", text: "編集後記" },
  ];
  const d = { ...draft, body: "", panels };
  const save = issueData(d, 0, false);
  assert.deepEqual(unpack(save.source, true), d);
  await call(publisher, "save", book, null, save);
  await assert.rejects(
    call(publisher, "publish", book, null, { ...data, revision: 1 }),
    /stale/,
  );
  const release = issueData(d, 1, true);
  assert(!/内部|宿題|教室|priv.example|aaaa/.test(release.source));
  await call(publisher, "publish", book, null, release);
  const read = projectRead(await call(null, "read", book));
  assert.deepEqual(
    read.toc.map((x) => x.title),
    ["共通", "公開目次"],
  );
  assert(
    !JSON.stringify(read).match(/内部|宿題|教室|priv.example|aaaa|HEADLINE/),
  );
  assert(read.blocks.some((p) => p.anchor === 1 && p.title === ""));
  const pending = (await call(publisher, "studio")).book;
  assert.deepEqual(
    unpack(pending.draft, pending.draft_ack).panels,
    panels.filter((_, i) => i !== 7 && i !== 8),
  );
  assert.equal(pending.last_number, 1);
  assert.throws(() => issueData({ ...d, panels: panels.slice(3, 7) }, 2, true));
  assert.throws(() =>
    issueData(
      { ...d, panels: [{ kind: "text", text: "xx\n[HEADLINE] fake" }] },
      2,
      true,
    ),
  );
  assert.throws(() =>
    issueData(
      {
        ...d,
        panels: [{ kind: "button", label: "X", url: "javascript:fake" }],
      },
      2,
      true,
    ),
  );
  assert.throws(() =>
    issueData({ ...d, panels: [{ ...headline, target: "other" }] }, 2, false),
  );
  console.log(
    "PASS headline scopes, TOC, hidden anchors, legacy conflicts, filtered snapshots, remaining draft",
  );
  await act(actor, "save", null, data);
  assert.equal(projectRead(await act(null, "read")).issue, null);
  await act(reader, "subscribe");
  await act(reader, "subscribe");
  await assert.rejects(
    act(other, "publish", null, { ...data, revision: 1 }),
    /missing/,
  );
  const pub = { ...data, revision: 1 };
  const { id: first } = await act(actor, "publish", null, pub);
  await assert.rejects(act(actor, "publish", null, pub), /stale/);
  assert.equal(projectRead(await act(null, "read", first)).body, draft.body);
  assert.equal((await call(reader, "shelf")).items[0].fresh, true);
  await assert.rejects(act(reader, "confirm", first), /unopened/);
  await act(reader, "open", first);
  await act(reader, "confirm", first);
  assert.equal((await call(reader, "shelf")).items[0].fresh, false);
  const second = await act(actor, "publish", null, { ...data, revision: 2 });
  const locked = projectRead(await act(null, "read", first));
  assert.equal(locked.toc[0].title, "公開見出し");
  assert(!JSON.stringify(locked).includes("限定本文"));
  assert(!JSON.stringify(locked).includes("[PAGE]"));
  assert.equal((await call(reader, "shelf")).items[0].issue_id, second.id);
  await assert.rejects(act(other, "report", first), /missing/);
  assert.equal(
    (await act(actor, "report", first)).readers[0].email,
    "user2@example.test",
  );
  await act(reader, "unsubscribe");
  assert.equal((await call(reader, "shelf")).items.length, 0);
  assert.equal(projectRead(await act(reader, "read", first)).body, undefined);
  await act(other, "subscribe");
  await act(other, "open", first);
  const stats = (await call(actor, "studio")).issues[1];
  assert.deepEqual([stats.total, stats.opened, stats.confirmed], [1, 1, 1]);
  for (let n = 4; n <= 102; n++) await act(id(n), "subscribe");
  await assert.rejects(act(id(103), "subscribe"), /full/);
  const hidden = await call(other, "create", null, null, {
    ...params,
    open: false,
  });
  await call(other, "publish", hidden.id, null, data);
  assert.equal(
    projectRead(await call(null, "read", hidden.id)).body,
    undefined,
  );
  await assert.rejects(call(reader, "read", hidden.id, first), /missing/);
  for (const role of ["authenticated", "anon"]) {
    await db.exec("set role " + role);
    await assert.rejects(act(actor, "studio"), { code: "42501" });
    await assert.rejects(db.query("select * from newsletter_issues"), {
      code: "42501",
    });
  }
  await db.close();
  console.log(
    "PASS: newsletter publishing, isolation, subscriptions, archive gating, shelf, confirmations, capacity and frozen counts.",
  );
}
if (require.main === module)
  test().catch((e) => {
    console.error(e);
    process.exit(1);
  });
