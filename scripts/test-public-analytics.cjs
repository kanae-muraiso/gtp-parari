// Run with Node only; no network or real Google Analytics requests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const { URL } = require("node:url");
const root = path.resolve(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const code = read("public/parari-analytics-frame.js");

function harness({ host = "www.parari.app", direct = false, search = "" } = {}) {
  const scripts = [], listeners = {}, mockEvents = [];
  const parent = { postMessage: (data) => mockEvents.push(data) };
  const origin = "https://" + host;
  const window = { parent, addEventListener(name, fn) { listeners[name] = fn; } };
  if (direct) window.parent = window;
  const document = { createElement() { return {}; }, head: { appendChild(el) { scripts.push(el); } } };
  vm.runInNewContext(code, { window, location: { hostname: host, origin, search }, document, URL });
  return {
    scripts, mockEvents,
    send(data, overrides = {}) { listeners.message?.({ origin, source: parent, data, ...overrides }); },
    events() { return Array.from(window.dataLayer || [], a => Array.from(a)); },
  };
}
const message = (path, referrer = "") => ({ type: "parari.analytics.page", location: "https://www.parari.app" + path, referrer });
const eventCount = (h, name) => h.events().filter(e => e[0] === "event" && e[1] === name).length;

const h = harness();
assert.equal(h.scripts.length, 0, "no GA before public page message");
h.send({ type: "parari.analytics.download" });
assert.equal(h.events().length, 0, "no pre-init event");
for (const path of ["/editor-v2/private", "/my/works", "/p/private", "/access/secret", "/auth/callback", "/unknown", "/public-work/not-a-uuid"]) {
  h.send(message(path));
}
h.send(message("/packages"), { origin: "https://evil.example" });
h.send(message("/packages"), { source: {} });
assert.equal(h.scripts.length, 0, "private and foreign messages ignored");
h.send(message("/packages?utm_source=facebook&utm_medium=social&utm_campaign=whitepaper_2026&utm_content=day1&email=a%40b.com&token=secret#private", "https://facebook.com/messages/secret?token=secret"));
assert.equal(h.scripts.length, 1);
assert.match(h.scripts[0].src, /gtag\/js\?id=G-4VMKNHZ094$/);
assert.equal(h.scripts[0].referrerPolicy, "no-referrer");
assert.equal(eventCount(h, "page_view"), 1);
const pv = h.events().find(e => e[0] === "event" && e[1] === "page_view")[2];
assert.equal(pv.page_location, "https://www.parari.app/packages?utm_source=facebook&utm_medium=social&utm_campaign=whitepaper_2026&utm_content=day1");
assert.equal(pv.page_referrer, "https://facebook.com/");
assert.equal(h.events().find(e => e[0] === "config")[2].send_page_view, false);
const commands = h.events();
const globalConfig = commands.find(e => e[0] === "set");
assert.ok(globalConfig, "global config must be queued");
assert.equal(globalConfig[1].send_page_view, false);
assert.equal(globalConfig[1].page_location, pv.page_location);
assert.equal(globalConfig[1].page_referrer, pv.page_referrer);
assert.equal(globalConfig[1].page_title, "PARARI");
assert.ok(commands.indexOf(globalConfig) < commands.findIndex(e => e[0] === "js"), "global defaults before tag initialization");
assert.equal(h.events().find(e => e[0] === "consent")[2].ad_storage, "denied");
h.send(message("/packages"));
assert.equal(eventCount(h, "page_view"), 1, "duplicate init ignored");
h.send({ type: "parari.analytics.download" });
h.send({ type: "parari.analytics.newsletter" });
assert.equal(eventCount(h, "file_download"), 1);
assert.equal(eventCount(h, "newsletter_subscribe"), 1);
const work = harness();
work.send(message("/public-work/12345678-1234-1234-1234-123456789abc/chapter?utm_source=unknown&auth=secret"));
assert.equal(eventCount(work, "page_view"), 1);
assert.equal(work.events().find(e => e[0] === "event")[2].page_location, "https://www.parari.app/public-work/12345678-1234-1234-1234-123456789abc/chapter");
for (const host of ["preview.parari.app","author.parari.app","localhost","gtp-parari.vercel.app"]) {
  const p = harness({ host });
  p.send({ type: "parari.analytics.page", location: "https://" + host + "/packages" });
  assert.equal(p.scripts.length, 0, host + " excluded");
}
const d = harness({ direct: true });
d.send(message("/packages"));
assert.equal(d.scripts.length, 0, "direct frame access excluded");
const previewHost = "gtp-parari-test-kanae-muraisos-projects.vercel.app";
const dryRun = harness({host: previewHost, search: "?mode=test"});
const previewPage = {type:"parari.analytics.page",location:"https://"+previewHost+"/packages",referrer:""};
dryRun.send(previewPage);
dryRun.send(previewPage);
assert.equal(dryRun.scripts.length, 0);
assert.equal(dryRun.events().length, 0);
assert.equal(dryRun.mockEvents.length, 1);
assert.equal(dryRun.mockEvents[0].name, "page_view");
const normalPreview = harness({host: previewHost});
normalPreview.send(previewPage);
assert.equal(normalPreview.mockEvents.length, 0);
assert.equal(normalPreview.scripts.length, 0);
const productionTest = harness({search:"?mode=test"});
productionTest.send(message("/packages"));
assert.equal(productionTest.scripts.length, 0);
const component = read("src/components/parari/analytics/PublicAnalytics.tsx");
assert.ok(component.includes('NEXT_PUBLIC_PARARI_ANALYTICS_ENABLED === "true"'));
assert.ok(component.includes('consent === "granted" && <iframe'));
assert.ok(component.includes('HOSTS.has(window.location.hostname)'));
for (const file of ["src/app/[username]/[workSlug]/page.tsx","src/app/[username]/[workSlug]/[pageSlug]/page.tsx"]) {
  const s = read(file);
  assert.ok(s.includes('{indexable && <PublicAnalytics'));
  assert.ok(s.includes('work.visibility !== "public"'));
}
console.log("GA4 frame and integration guard regression tests passed (mock transport only).");
