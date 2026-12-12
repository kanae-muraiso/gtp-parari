const { PGlite } = require("@electric-sql/pglite");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const lib = {};
new Function(
  "exports",
  ts.transpile(fs.readFileSync("src/lib/parari/organizations.ts", "utf8"), {
    module: ts.ModuleKind.CommonJS,
  }),
)(lib);
const parent = {
  id: "p",
  fields: {
    address: [{ label: "A", value: "1" }],
    phone: [{ label: "B", value: "2" }],
  },
};
const child = {
  parent_id: "p",
  fields: { phone: null, web: [{ label: "link", value: "3" }] },
};
const snapshot = lib.publicationFields(child, parent, ["address"]);
parent.fields.address[0].value = "4";
assert.equal(snapshot.address[0].value, "1");
assert.equal(snapshot.web, undefined);
assert.deepEqual(lib.resolveFields(child, parent), {
  address: parent.fields.address,
  web: child.fields.web,
});
assert.throws(() => lib.resolveFields(child, { id: "other" }));
(async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001",
    b = a.slice(0, -1) + "2";
  await db.exec(`create role authenticated;create role anon;create schema auth;
 create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');
 create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
 grant usage on schema auth to authenticated;`);
  await db.exec(
    fs.readFileSync(
      "supabase/migrations/20261212152000_my_organizations.sql",
      "utf8",
    ),
  );
  await db.exec(`set role authenticated; set test.uid='${a}'`);
  const add = async (id) =>
    (
      await db.query(
        `insert into parari_organizations (name,kind,parent_id) values ('test',$1,$2) returning id`,
        [id ? "business" : "sole", id || null],
      )
    ).rows[0].id;
  const root = await add(),
    sub = await add(root);
  await assert.rejects(add(sub), { code: "23503" });
  const archive = (id) =>
    db.query("update parari_organizations set archived=true where id=$1", [id]);
  await assert.rejects(archive(root), { code: "23503" });
  await db.exec(`set test.uid='${b}'`);
  assert.equal(
    (await db.query("select * from parari_organizations")).rows.length,
    0,
  );
  await assert.rejects(add(root), { code: "23503" });
  assert.equal(
    (await db.query("delete from parari_organizations")).affectedRows,
    0,
  );
  await db.exec(`set test.uid='${a}'`);
  await archive(sub);
  await archive(root);
  await assert.rejects(add(root), { code: "23503" });
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from parari_organizations"), {
    code: "42501",
  });
  await db.close();
  console.log("Organizations: OK");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
