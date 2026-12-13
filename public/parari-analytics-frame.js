// A separate document prevents GA history/DOM listeners from running in the editor.
// No Google script is loaded until the consenting public parent sends a valid page event.
(() => {
  "use strict";
  const id = "G-4VMKNHZ094";
  const hosts = new Set(["parari.app", "www.parari.app"]);
  const paths = new Set(["/","/packages","/extension","/newsletter","/video-mixer","/lecture","/lecture-extractor","/calendar-panel","/collaboration","/exchange-diary","/fortune","/game","/multilingual","/research/2026"]);
  const mock = /^gtp-parari-[a-z0-9-]+-kanae-muraisos-projects\.vercel\.app$/.test(location.hostname) && location.search === "?mode=test";
  if (window.parent === window || (!mock && !hosts.has(location.hostname))) return;
  // Test mode is deliberately incapable of loading the Google tag.
  if (hosts.has(location.hostname) && location.search === "?mode=test") return;
  let page = null;
  function send(name, fields) {
    if (!page) return;
    if (mock) { window.parent.postMessage({ type: "parari.analytics.test-event", name }, location.origin); return; }
    window.gtag("event", name, { send_to: id, page_location: page.location, page_referrer: page.referrer, page_title: "PARARI", ...fields });
  }
  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.source !== window.parent || !event.data || typeof event.data !== "object") return;
    const data = event.data;
    if (data.type === "parari.analytics.page" && !page) {
      try {
        const url = new URL(data.location);
        if (url.origin !== location.origin || !(paths.has(url.pathname) || /^\/public-work\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/chapter)?$/i.test(url.pathname))) return;
        url.hash = "";
        const allowed = {
          utm_source: /^(facebook|instagram|note|x|twitter|cpp|parari|newsletter|press|qr|line|linkedin)$/,
          utm_medium: /^(social|organic|email|referral|qr|newsletter|press)$/,
          utm_campaign: /^(whitepaper_2026|parari_letter_2026)$/,
          utm_content: /^(day[1-7]|launch|cover|pdf|book|issue01)$/
        };
        for (const key of [...url.searchParams.keys()]) if (!Object.hasOwn(allowed, key) || !allowed[key].test(url.searchParams.get(key))) url.searchParams.delete(key);
        let referrer = "";
        try { const ref = new URL(data.referrer); if (["https:","http:"].includes(ref.protocol)) referrer = ref.origin + "/"; } catch {}
        page = { location: url.href, referrer };
        if (mock) { send("page_view", {}); return; }
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
        // Set these globally before initialization: connected Google tags and
        // automatic events must also use the sanitized parent context.
        window.gtag("set", { send_page_view: false, page_location: page.location, page_referrer: page.referrer, page_title: "PARARI", allow_google_signals: false, allow_ad_personalization_signals: false });
        window.gtag("js", new Date());
        window.gtag("config", id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: page.location, page_referrer: page.referrer, page_title: "PARARI" });
        send("page_view", {});
        const tag = document.createElement("script");
        tag.async = true;
        tag.referrerPolicy = "no-referrer";
        tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
        document.head.appendChild(tag);
      } catch {}
    } else if (data.type === "parari.analytics.download") {
      send("file_download", { file_name: "whitepaper.pdf", file_extension: "pdf", link_url: location.origin + "/research/2026/whitepaper.pdf" });
    } else if (data.type === "parari.analytics.newsletter") {
      send("newsletter_subscribe", {});
    }
  });
})();
