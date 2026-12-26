// Actual API handlers, no database access, email, or payment.
// A local Node 24 fallback strips types if npm dependencies are not installed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
let ts;
try { ts = require("typescript"); } catch {}
function load(file, imports = {}) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  let output;
  if (ts) {
    const result = ts.transpileModule(source, { fileName: file, reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    assert.equal(result.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, file);
    output = result.outputText;
  } else {
    output = require("node:module").stripTypeScriptTypes(source, { mode: "transform" });
    const names = [...output.matchAll(/export (?:async )?(?:function|const) (\w+)/g)].map(m => m[1]);
    output = output.replace(/import\s+(\{[\s\S]*?\})\s+from\s+["']([^"']+)["'];?/g, (_, names, name) => `const ${names.replace(/\bas\b/g, ":")} = require(${JSON.stringify(name)});`)
      .replace(/export (?=(?:async )?(?:function|const) )/g, "");
    output += "\nObject.assign(exports, {" + names.join(",") + "});\n";
  }
  const module = { exports: {} };
  new Function("require", "module", "exports", output)(name => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw Error("Unmocked import: " + name + " in " + file);
  }, module, module.exports);
  return module.exports;
}
const policyPath = "@/features/application/domain/registrationPolicy";
const policy = load("src/features/application/domain/registrationPolicy.ts");
const authReturn = load("src/lib/parari/auth/returnTo.ts");
const email = "fixture@example.invalid";
const verified = { id: "member", email, email_confirmed_at: "2026-12-26", is_anonymous: false };
assert.equal(policy.NEW_GUEST_APPLICATIONS_ENABLED, false);
for (const user of [null, {}, { ...verified, email: "" }, { ...verified, email_confirmed_at: null }, { ...verified, is_anonymous: true }]) assert.equal(policy.isVerifiedParariMember(user), false);
assert.equal(policy.verifiedMemberEmail({ ...verified, email: "  FIXTURE@example.invalid " }), email);
const target = "/p/fixture?contentLang=ja#application-fixture-apply";
assert.equal(authReturn.authReturnTo(new URLSearchParams({returnTo: target})), target);
assert.equal(authReturn.safeAuthReturnTo("//untrusted.example/"), "/");

let actor, reads, writes, calls, rows, forms;
function reset() {
  actor = verified; reads = 0; writes = []; calls = [];
  rows = [
    { id: "good", user_id: null, applicant_email: email, applicant_email_verified_at: "2025-01-01", status: "confirmed", pass_code: "pass1", cancellation_token: "token1", form_submission_id: "form1" },
    { id: "cancelled", user_id: null, applicant_email: email, applicant_email_verified_at: "2025-01-02", status: "cancelled", pass_code: "pass2", cancellation_token: "token2" },
    { id: "old-unverified", user_id: null, applicant_email: email, applicant_email_verified_at: null },
    { id: "other-email", user_id: null, applicant_email: "other@example.invalid", applicant_email_verified_at: "2025-01-01" },
    { id: "owned", user_id: "other-member", applicant_email: email, applicant_email_verified_at: "2025-01-01" },
    { id: "conflict", user_id: null, applicant_email: email, applicant_email_verified_at: "2025-01-03", status: "confirmed" },
  ];
  forms = [{ id: "form1", user_id: null }];
}
function from(table) {
  reads++;
  const data = table === "application_entries" ? rows : table === "form_submissions" ? forms : null;
  assert.ok(data, table);
  let filter = () => true, update = null;
  function add(fn) { const prev = filter; filter = row => prev(row) && fn(row); }
  const query = {
    select() { return this; },
    is(key, value) { add(row => row[key] === value); return this; },
    eq(key, value) { add(row => row[key] === value); return this; },
    not(key, operator, value) { assert.equal(operator, "is"); add(row => row[key] !== value && row[key] !== undefined); return this; },
    order() { return this; },
    update(value) { update = value; return this; },
    then(resolve, reject) {
      try {
        const matched = data.filter(filter);
        if (update) {
          writes.push({ table, update, ids: matched.map(row => row.id) });
          if (matched.some(row => row.id === "conflict")) return resolve({ data: null, error: { code: "23505" } });
          matched.forEach(row => Object.assign(row, update));
        }
        return resolve({ data: matched.map(row => ({ ...row })), error: null });
      } catch (err) { return reject(err); }
    },
  };
  return query;
}
const admin = { auth: { getUser: async token => { assert.equal(token, "fixture-token"); calls.push("auth"); return { data: { user: actor }, error: actor ? null : {message:"no user"} }; } }, from };
const response = { NextResponse: { json: (body, opts = {}) => ({ status: opts.status ?? 200, body }) } };
const baseImports = { "next/server": response, [policyPath]: policy, "@/lib/billing/supabaseAdmin": { supabaseAdmin: admin } };
const failIfCalled = () => { throw Error("Unexpected mutation or email"); };
const gate = { CHECK_IN_SUBMISSION_CLOSED_MESSAGE: "closed", inspectApplicationCheckInGate: async () => { calls.push("gate"); return { closed: false }; } };
const guest = load("src/app/api/application/guest-submit/route.ts", {
  ...baseImports, "@/lib/classEventAccess": {canRegisterForClassEvent:failIfCalled},
  "@/features/application/server/checkInGate": gate,
  "@/features/application/server/guestEmailVerification": {createGuestApplicationVerificationToken:failIfCalled},
  "@/features/application/server/sendGuestApplicationVerificationEmail": {sendGuestApplicationVerificationEmail:failIfCalled},
  "@/features/application/server/submissionDefinition": {hasMembershipBlock:failIfCalled,isValidGuestEmail:failIfCalled,normalizeGuestEmail:failIfCalled,normalizeGuestName:failIfCalled,UUID_RE:/./},
});
const member = load("src/app/api/application/submit/route.ts", {
  ...baseImports, "@/features/application/server/checkInGate": gate,
  "@/features/application/server/submitApplication": { submitApplication: async input => { calls.push("submit"); assert.deepEqual(input.identity,{kind:"member",userId:"member"});return {ok:true,entry:{id:"confirmed",status:"confirmed"}}; } },
  "@/features/application/server/squareApplicationPayment": {createSquareCheckoutForEntry:failIfCalled},
  "@/lib/classEvents": {classEventScheduleText:failIfCalled,classEventKind:failIfCalled,classEventLabels:{}},
  "@/lib/classAdmissionMail": {classAdmissionMail:failIfCalled},
});
const claim = load("src/app/api/application/claim-guest/route.ts", baseImports);
const request = (body, auth = true) => ({headers: new Headers(auth?{Authorization:"Bearer fixture-token"}:{}), json: async()=>body});
(async () => {
  reset(); const blocked = await guest.POST({json:failIfCalled});
  assert.equal(blocked.status,401);assert.equal(blocked.body.code,"PARARI_REGISTRATION_REQUIRED");assert.equal(reads,0);assert.deepEqual(calls,[]);
  reset();assert.equal((await member.POST(request({},false))).status,401);assert.equal(reads,0);
  for (const user of [null, {...verified,is_anonymous:true}, {...verified,email_confirmed_at:null}]) {
    reset();actor=user;assert.equal((await member.POST(request({applicationId:"fixture"}))).status,user?403:401);assert.deepEqual(calls,["auth"]);assert.equal(reads,0);
    reset();actor=user;assert.equal((await claim.POST(request({confirmed:true}))).status,user?403:401);assert.equal(reads,0);
  }
  reset();assert.equal((await member.POST(request({applicationId:"fixture"}))).status,200);assert.deepEqual(calls,["auth","gate","submit"]);
  for (const body of [null,{}, {confirmed:false}, {confirmed:"true"}]) {
    reset();assert.equal((await claim.POST(request(body))).status,400);assert.equal(reads,0);assert.equal(writes.length,0);
  }
  reset();assert.equal((await claim.POST(request({confirmed:true},false))).status,401);assert.equal(reads,0);
  reset();const before=JSON.parse(JSON.stringify(rows));const result=await claim.POST(request({confirmed:true, email:"other@example.invalid"}));
  assert.equal(result.status,200);assert.equal(result.body.claimed,2);assert.equal(result.body.conflicts,1);
  assert.equal(result.body.formSubmissionsClaimed,1);
  assert.deepEqual(rows, before.map(row => ["good","cancelled"].includes(row.id)?{...row,user_id:"member"}:row));
  assert.deepEqual(forms,[{id:"form1",user_id:"member"}]);
  assert.equal((await claim.POST(request({confirmed:true}))).body.claimed,0);
  const callback = fs.readFileSync(path.join(root,"src/app/auth/callback/page.tsx"),"utf8");
  assert.doesNotMatch(callback,/fetch\s*\(\s*["']\/api\/application\/claim-guest/);
  const classEvent = fs.readFileSync(path.join(root,"src/app/class-event/[id]/page.tsx"),"utf8");
  assert.doesNotMatch(classEvent,/guest-submit/);assert.match(classEvent,/if \(!token \|\| !verifiedMember\) return/);
  console.log("PASS: STEP2 registration policy, anonymous/unverified denial, verified submit, explicit historical claim, legacy timestamp/token/status retention, duplicate conflict, repeat claim, no callback mutation");
})().catch(error=>{console.error(error);process.exitCode=1;});
