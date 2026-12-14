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
    load(
      p.startsWith("@/")
        ? "src/" + p.slice(2)
        : require("node:path").resolve(require("node:path").dirname(path), p),
    ),
  );
  return exp;
}
const { manuscript, issueData, newBook, unpack, projectRead, standard } = load(
  "src/lib/parari/newsletter/edition",
);
const { skeleton } = load("src/components/parari/newsletter/paper");
const { encodeSetup, decodeSetup } = load(
  "src/components/parari/newsletter/localDraft",
);
for (let sample = 0; sample < 24; sample++) {
  const draft = skeleton(sample % 3, sample);
  const saved = encodeSetup({ draft, step: 9, sample }, "one");
  const restored = decodeSetup(saved).setup;
  assert.equal(restored.draft.panels.length, [1, 3, 6][sample % 3]);
  assert.equal(restored.draft.design.theme, Math.floor(sample / 3));
  assert.equal(encodeSetup(restored, "two").source, saved.source);
  assert.throws(() =>
    issueData({ ...draft, design: { ...draft.design, theme: 8 } }, 0, false),
  );
}
const migration = fs
  .readdirSync("supabase/migrations")
  .find((n) => n.endsWith("_newsletter_library.sql"));
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
async function fixture() {
  const db = new PGlite();
  await db.exec(`create role authenticated;create role anon;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now());
 create function auth.uid() returns uuid language sql as $$select null::uuid$$;
 insert into auth.users(id,email) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'user'||n||'@example.test' from generate_series(1,105) n;`);
  await db.exec(fs.readFileSync("supabase/migrations/" + migration, "utf8"));
  await db.exec(
    fs.readFileSync(
      "supabase/migrations/20261212110000_newsletter_keep_draft.sql",
      "utf8",
    ),
  );
  for (const file of [
    "20261212070344_my_organizations",
    "20261212114828_newsletter_pair",
  ])
    await db.exec(
      fs.readFileSync("supabase/migrations/" + file + ".sql", "utf8"),
    );
  await db.exec(
    fs
      .readFileSync(
        "supabase/migrations/20261212120106_newsletter_dispatch.sql",
        "utf8",
      )
      .split("-- Scheduler")[0],
  );
  await db.exec('create table profiles(user_id uuid,is_monitor boolean); create table user_billing(user_id uuid,plan text,billing_status text)');
  await db.exec(fs.readFileSync("supabase/migrations/20261213050100_free_newsletter_issue_limit.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/migrations/20261214070043_newsletter_article_access.sql","utf8"));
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
  {
    const owner = id(95);
    const { id: journal } = await call(owner, "create", null, null, params);
    const entry = (name, editions, toc = true) => ({
      ...headline, kind:"article",title:name, category:"", subtitle:"",lead:"",toc, editions,
      children:[{kind:"text",text:name+"専用本文"}]
    });
    const mixed = {...draft,body:"",panels:[
        entry("お試し",["sample"]),entry("限定",["paid"]),
        entry("告知",["free"]),entry("通常",["free","paid"]),
        entry("非掲載",["paid"],false)
    ]};
    assert.throws(()=>issueData({...mixed,panels:[entry("誤り",[])]},0,false));
    assert.throws(()=>issueData({...mixed,panels:[entry("誤り",["other"])]},0,false));
    const op=(a,action,p={})=>call(a,action,journal,null,p);
    const read=async(a,i=null)=>projectRead(await call(a,"readEdition",journal,i));
    const titles=v=>(v.blocks||[]).map(b=>b.title);
    let first;
    for(let n=0;n<3;n++){
      const release=await op(owner,"publish",issueData(mixed,n,true));
      if(!n) first=release.id;
    }
    assert.deepEqual(titles(await read(null,first)),[]);
    assert.deepEqual(titles(await read(owner)),mixed.panels.map(a=>a.title));
    const sample=await read(null);
    assert.deepEqual(titles(sample),["お試し"]);
    assert(!/限定専用本文|非掲載|通常専用本文/.test(JSON.stringify(sample)));
    assert.equal(sample.toc[1].lockedFor,"paid");
    assert.equal((await op(null,"read")).allowed,false);
    await assert.rejects(op(reader,"upgrade"),/missing/);
    await op(reader,"subscribe");
    await op(reader,"upgrade");
    await assert.rejects(op(other,"upgrades"),/missing/);
    const request=(await op(owner,"upgrades")).rows[0];
    await assert.rejects(op(reader,"approveUpgrade",request),/missing/);
    const free=await read(reader);
    assert.equal(free.upgrade,"pending");
    assert.deepEqual(titles(free),["告知","通常"]);
    assert.equal(free.blocks[0].anchor,1);
    assert.equal(free.toc[0].lockedFor,"paid");
    assert(!JSON.stringify(free).includes("限定専用本文"));
    await op(owner,"approveUpgrade",request);
    const paid=await read(reader);
    assert.deepEqual(titles(paid),["限定","通常","非掲載"]);
    assert.equal(paid.firstPaid,2);
    assert.deepEqual(titles(await read(reader,first)),["告知","通常"]);
    await op(owner,"removeUpgrade",request);
    assert.deepEqual(titles(await read(reader)),["告知","通常"]);
    await op(reader,"upgrade");
    await op(reader,"cancelUpgrade");
    await op(reader,"upgrade");
    await op(owner,"approveUpgrade",(await op(owner,"upgrades")).rows[0]);
    await op(reader,"unsubscribe");
    await op(reader,"subscribe");
    assert.deepEqual(titles(await read(reader)),["告知","通常"]);
    await op(reader,"unsubscribe");
    console.log("PASS article editions, public titles, access, approval, archives, cancellation and revocation");
  }
  // A real round trip through the same database functions used for release.
  {
    const editor = id(103);
    const { id: journal } = await call(editor, "create", null, null, params);
    const article = {
      ...headline,
      kind: "article",
      category: "連載",
      subtitle: "朝",
      lead: "リード",
      children: [
        { kind: "text", text: "本文\n\n次の段落\n" },
        { kind: "button", label: "応募", url: "https://example.org" },
      ],
    };
    const secret = {
      ...article,
      title: "会員限定",
      target: "customer",
      children: [
        {
          kind: "image",
          src: "data:image/jpeg;base64,/9j/aaaa",
          alt: "限定写真",
        },
        { kind: "text", text: "限定の宿題" },
      ],
    };
    const input = {
      ...draft,
      body: "",
      design: { ...standard, title: "above", article: "over" },
      panels: [article, secret, { kind: "text", text: "共通の後記" }],
    };
    const saved = issueData(input, 0, false);
    assert(!saved.source.includes("[/PAGE]"));
    assert.match(saved.source, /\[COVER\][\s\S]*\[\/COVER\]/);
    assert.equal(saved.source.match(/\[ARTICLE\]/g).length, 2);
    await call(editor, "save", journal, null, saved);
    assert.deepEqual(
      unpack((await call(editor, "studio", journal)).book.draft, true),
      input,
    );
    const result = issueData(input, 1, true);
    assert(!/会員限定|宿題|aaaa/.test(result.source));
    assert.match(result.remaining, /限定の宿題/);
    await call(editor, "publish", journal, null, result);
    const source = (await call(null, "cover", journal)).source;
    assert.deepEqual(unpack(source).design, input.design);
    const full = await call(null, "read", journal);
    const guest = projectRead({ ...full, allowed: false });
    assert(
      !guest.blocks &&
        !guest.source &&
        !JSON.stringify(guest).includes("リード"),
    );
    assert.deepEqual(
      guest.toc.map((h) => h.title),
      ["共通"],
    );
    const member = projectRead(full);
    assert.equal(member.blocks[0].children[1].url, "https://example.org");
    assert.equal(member.blocks[1].text, "共通の後記");
    const paired = manuscript(input, 0, true, "both", id(104), "一般", "顧客");
    assert(!paired.source.includes("会員限定"));
    assert(paired.customer.source.includes("会員限定"));
    for (const children of [
      [article],
      [{ kind: "text", text: "本文\n[/ARTICLE]" }],
      Array(7).fill(secret.children[0]),
      Array(100).fill(article.children[0]),
    ]) {
      assert.throws(() =>
        issueData({ ...input, panels: [{ ...article, children }] }, 0, false),
      );
    }
    assert.throws(() =>
      issueData({ ...input, design: { ...standard, title: "bad" } }, 0, false),
    );
    assert.throws(() => unpack(saved.source.replace("[/ARTICLE]", "")));
    console.log(
      "PASS COVER and ARTICLE roundtrip, audience, caps, scope and archive",
    );
  }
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
  const org = id(500),
    writer = id(104);
  await db.exec("reset role");
  await db.query(
    "insert into parari_organizations(id,owner_id,name,kind) values($1,$2,'青空','group')",
    [org, writer],
  );
  await db.exec("set role service_role");
  const orgParams = {
    ...newBook({
      title: "一般",
      publisher: "青空",
      intro: "",
      open: true,
      design: 2,
    }),
    org,
  };
  await assert.rejects(call(other, "create", null, null, orgParams), /stale/);
  const root = (await call(writer, "create", null, null, orgParams)).id;
  const pair = {
    ...newBook({
      title: "生徒",
      publisher: "青空",
      intro: "",
      open: false,
      design: 3,
    }),
    org,
    revision: 0,
  };
  await assert.rejects(call(writer, "pair", root, null, pair), /plan/);
  const cust = (
    await call(writer, "pair", root, null, { ...pair, eligible: true })
  ).id;
  const studio = () => call(writer, "studio");
  assert.equal((await studio()).partner.book.id, cust);
  const invite = { emails: ["user2@example.test"] };
  await assert.rejects(call(other, "invite", cust, null, invite), /missing/);
  await call(writer, "invite", cust, null, invite);
  await assert.rejects(call(other, "subscribe", cust), /invitation/);
  assert.equal((await studio()).partner.subscribers, 0);
  await call(reader, "subscribe", cust);
  await call(other, "subscribe", root);
  const doc = {
    ...d,
    customerTitle: "生徒用",
    customerCover: "/newsletter/lake/3.webp",
  };
  function build(rev, dest, pub = true) {
    return manuscript(doc, rev, pub, dest, cust, "青空", "青空");
  }
  await call(writer, "save", root, null, build(1, "general", false));
  assert.deepEqual(unpack((await studio()).book.draft, true), doc);
  const issue = await call(writer, "publish", root, null, build(2, "both"));
  await assert.rejects(
    call(writer, "publish", root, null, build(2, "both")),
    /stale/,
  );
  assert.equal((await studio()).partner.issues[0].total, 1);
  assert.equal((await studio()).issues[0].total, 1);
  assert.equal((await studio()).book.draft, null);
  const pubRead = await call(null, "read", root);
  assert(
    !/生徒用|内部|宿題|教室|priv.example|customerCover|lake\/3/.test(
      pubRead.source,
    ),
  );
  const privateRead = await call(reader, "read", cust);
  assert(
    privateRead.source.includes("宿題") && !privateRead.source.includes("申込"),
  );
  assert(JSON.stringify(projectRead(privateRead)).includes("宿題"));
  assert(
    !JSON.stringify(projectRead(await call(other, "read", cust))).includes(
      "宿題",
    ),
  );
  await call(writer, "publish", root, null, build(3, "customer"));
  assert.equal((await studio()).book.last_number, 1);
  assert.equal((await studio()).partner.book.last_number, 2);
  assert(!(await studio()).book.draft.includes("宿題"));
  await call(writer, "publish", root, null, build(4, "general"));
  assert.equal((await studio()).partner.book.last_number, 2);
  assert((await studio()).book.draft.includes("宿題"));
  await call(writer, "revoke", cust, null, { email: invite.emails[0] });
  assert(!(await call(reader, "read", cust)).allowed);
  await assert.rejects(call(reader, "subscribe", cust), /invitation/);
  await db.exec(
    "reset role; update parari_organizations set name='新名称';set role service_role",
  );
  await assert.rejects(
    call(writer, "publish", root, null, build(5, "both")),
    /stale/,
  );
  assert.equal((await studio()).book.publisher, "新名称");
  assert.equal((await studio()).book.last_number, 2);
  const renamed = { ...build(5, "general"), publisher: "新名称" };
  await call(writer, "publish", root, null, renamed);
  assert.equal(
    projectRead(await call(writer, "read", root, pubRead.issue.id)).book
      .publisher,
    "青空",
  );
  assert.equal(
    projectRead(await call(writer, "read", root)).book.publisher,
    "新名称",
  );
  console.log(
    "PASS organization snapshots, two independent journals, dual publishing, invite acceptance and revocation",
  );
  // Dispatch regressions
  const staff = id(105),
    key = (await call(staff, "create", null, null, params)).id;
  const execute = (action, fields = {}, test = null) =>
    call(staff, action, key, test, fields);
  const future = new Date(Date.now() + 3600000).toISOString();
  const prepare = (revision) => ({
    draft: issueData(d, revision, false),
    release: issueData(d, revision, true),
    emails: ["user2@example.test"],
    destination: "general",
    due: future,
  });
  const notices = async (user) => (await call(user, "notices")).items;
  const firstTest = await execute("test", prepare(0));
  assert.equal((await call(reader, "shelf")).tests[0].id, firstTest.test);
  await assert.rejects(call(other, "proof", key, firstTest.test), /missing/);
  assert(
    !(await call(reader, "proof", key, firstTest.test)).source.includes("宿題"),
  );
  await call(reader, "ackTest", key, firstTest.test);
  assert.equal((await execute("studio")).test.confirmed, 1);
  assert.equal((await execute("studio")).issues.length, 0);
  assert(
    (await notices(reader)).some(
      (n) => n.kind === "test" && n.id === firstTest.test,
    ),
  );
  await call(reader, "dismiss", null, firstTest.test);
  assert(!(await notices(reader)).some((n) => n.id === firstTest.test));
  const repeat = await execute("test", prepare(1));
  await assert.rejects(call(reader, "proof", key, firstTest.test), /missing/);
  await assert.rejects(
    execute("schedule", { ...prepare(2), due: "2020-01-01T00:00:00Z" }),
    /past/,
  );
  await execute("schedule", prepare(2));
  await assert.rejects(execute("publish", prepare(3).release), /reserved/);
  await execute("reschedule", { revision: 3, due: future });
  await assert.rejects(execute("cancel", { revision: 3 }), /stale/);
  await execute("cancel", { revision: 4 });
  assert((await execute("studio")).book.draft);
  await execute("schedule", prepare(5));
  await call(other, "subscribe", key);
  await assert.rejects(db.query("select public.newsletter_dispatch_due()"), {
    code: "42501",
  });
  await db.exec("reset role");
  const tick = async () =>
    (await db.query("select public.newsletter_dispatch_due() as n")).rows[0].n;
  assert.equal(await tick(), 0);
  await db.exec("update newsletter_queue set due=now()-interval '1 minute'");
  assert.equal(await tick(), 1);
  assert.equal(await tick(), 0);
  await db.exec("set role service_role");
  assert.equal((await execute("studio")).issues[0].total, 1);
  await assert.rejects(call(reader, "proof", key, repeat.test), /missing/);
  assert.deepEqual((await call(reader, "shelf")).tests, []);
  await assert.rejects(execute("publish", prepare(6).release), /stale/);
  assert.deepEqual((await execute("studio")).emails, ["user2@example.test"]);
  await execute("schedule", prepare(7));
  await db.exec(
    "reset role;update newsletter_queue set due=now(),payload=jsonb_set(payload,'{revision}','0')",
  );
  assert.equal(await tick(), 0);
  await db.exec("set role service_role");
  assert((await execute("studio")).schedule.failed);
  assert(
    (await notices(staff)).some((n) => n.kind === "failed" && n.id === key),
  );
  assert.equal(
    (await notices(other)).filter((n) => n.kind === "issue" && n.book === key)
      .length,
    1,
  );
  assert(
    !(await notices(reader)).some((n) => n.kind === "test" && n.book === key),
  );
  await execute("cancel", { revision: 8 });
  assert.equal((await execute("studio")).issues.length, 1);
  console.log(
    "PASS test delivery, access, supersession, reschedule, locking, due-time audience, idempotency, expiry and failure recovery",
  );
  for (let n=1; n<10; n++) {
    const rev=(await execute("studio")).book.revision;
    await execute("publish", prepare(rev).release);
  }
  const rev=(await execute("studio")).book.revision;
  await assert.rejects(execute("schedule",prepare(rev)), /issue_limit/);
  await assert.rejects(execute("publish",prepare(rev).release), /issue_limit/);
  await execute("test",prepare(rev));
  assert.equal((await execute("studio")).issues.length,10);
  await db.exec("reset role");
  await db.query("insert into user_billing values($1,'plus','active')",[staff]);
  await db.exec("set role service_role");
  // A change of plan between reservation and dispatch must not release issue 11.
  await execute("schedule",prepare(rev+1));
  await db.exec("reset role; update newsletter_queue set due=now()");
  await db.query("delete from user_billing where user_id=$1",[staff]);
  assert.equal(await tick(),0);
  await db.exec("set role service_role");
  assert.equal((await execute("studio")).issues.length,10);
  await execute("cancel",{revision:rev+2});
  await db.exec("reset role");
  await db.query("insert into user_billing values($1,'plus','active')",[staff]);
  await db.exec("set role service_role");
  await execute("publish",prepare(rev+3).release);
  assert.equal((await execute("studio")).issues.length,11);
  console.log("PASS Free 10 issues, reservation limit, tests excluded, Plus upgrade");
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
