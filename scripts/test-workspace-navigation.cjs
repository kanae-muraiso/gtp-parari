// Workspace navigation regression: render the actual component with controlled experience state.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { JSDOM } = require("jsdom");

const root = path.resolve(__dirname, "..");
function load(file, imports = {}) {
  const { outputText, diagnostics } = ts.transpileModule(
    fs.readFileSync(path.join(root, file), "utf8"),
    { fileName: file, reportDiagnostics: true, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } },
  );
  assert.equal(diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, file);
  const m = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    name => Object.hasOwn(imports, name) ? imports[name] : require(name), m, m.exports,
  );
  return m.exports;
}

let studioEnabled = false;
let isStaff = false;
const component = (tag, attrs) => () => React.createElement(tag, attrs);
const { WORKSPACE_PALETTE } = load("src/components/parari/navigation/workspacePalette.ts");
const WorkspaceLinks = load("src/components/parari/navigation/WorkspaceLinks.tsx", {
  "next/link": ({ children, ...props }) => React.createElement("a", props, children),
  "@/components/parari/settings/PreferredUiLocale": {
    usePreferredUiLocale: () => ({ locale: "ja", t: key => key }),
  },
  "@/components/parari/settings/PublicLocaleSelect": component("select", {"aria-label": "language"}),
  "./LogoutButton": component("button", {"aria-label": "logout"}),
  "@/components/parari/notifications/NotificationBell": component("button", {"aria-label": "notifications"}),
  "@/components/parari/hooks/useParariExperience": () => ({ studioEnabled }),
  "@/components/parari/hooks/useParariStaff": () => ({ isStaff }),
  "@/components/parari/navigation/workspacePalette": { WORKSPACE_PALETTE },
}).default;

function inspect(area, enabled, expectedLogo, expectedHomeLabel, destination) {
  studioEnabled = enabled;
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(WorkspaceLinks, { area })));
  try {
    const doc = dom.window.document;
    const links = [...doc.querySelectorAll("a")];
    const logo = links.find(a => a.textContent === "PARARI");
    assert.ok(logo, area);
    assert.equal(logo.getAttribute("href"), expectedLogo, area);
    assert.equal(logo.getAttribute("title"), expectedHomeLabel, area);
    if (area === "library" || area === "studio") {
      assert.ok(logo.className.includes(WORKSPACE_PALETTE[area].logo), area);
      assert.equal(logo.getAttribute("aria-label"), "PARARI " + expectedHomeLabel);
    }
    const switches = links.filter(a => ["STUDIO", "LIBRARY"].includes(a.textContent.replace("→", "").trim()));
    assert.equal(switches.length, destination ? 1 : 0, area + ": switch count");
    if (destination) {
      assert.equal(switches[0].getAttribute("href"), destination === "studio" ? "/my/studio" : "/mypage");
      assert.ok(switches[0].className.includes(WORKSPACE_PALETTE[destination].quietButton));
      assert.notEqual(switches[0].getAttribute("href"), logo.getAttribute("href"));
    }
    assert.ok(doc.querySelector('a[href="/my/settings"]'));
    assert.ok(doc.querySelector('a[href="/my/settings#extensions"]'));
    assert.ok(doc.querySelector('[aria-label="language"]'));
    assert.ok(doc.querySelector('[aria-label="notifications"]'));
    assert.ok(doc.querySelector('[aria-label="logout"]'));
    assert.equal(Boolean(doc.querySelector('a[href="/my/operations"]')), isStaff && area !== "library");
  } finally {
    dom.window.close();
  }
}
inspect("library", false, "/mypage", "LIBRARY HOME", null);
inspect("library", true, "/mypage", "LIBRARY HOME", "studio");
inspect("studio", true, "/my/studio", "STUDIO HOME", "library");
// A deep link, paused account, or temporary false/loading state must not trap the user in STUDIO.
inspect("studio", false, "/my/studio", "STUDIO HOME", "library");
inspect("settings", false, "/mypage", "studio.toLibrary", null);
inspect("settings", true, "/my/works", "studio.toStudio", null);
isStaff = true;
inspect("operations", true, "/my/works", "studio.toStudio", null);
inspect("library", true, "/mypage", "LIBRARY HOME", "studio");
console.log("PASS: workspace logos, intentional switching, initial-reader and account-menu navigation.");
