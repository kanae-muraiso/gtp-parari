"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const CONSENT_KEY = "parari.analytics.consent.v1";
const PREVIEW_HOST = /^gtp-parari-[a-z0-9-]+-kanae-muraisos-projects\.vercel\.app$/;
const HOSTS = new Set(["parari.app", "www.parari.app"]);
const STATIC_PATHS = new Set(["/packages", "/extension", "/newsletter", "/video-mixer", "/lecture", "/lecture-extractor", "/calendar-panel", "/collaboration", "/exchange-diary", "/fortune", "/game", "/multilingual", "/research/2026"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOURCES = new Set(["facebook","instagram","note","x","twitter","cpp","parari","newsletter","press","qr","line","linkedin"]);
const MEDIA = new Set(["social","organic","email","referral","qr","newsletter","press"]);
const CAMPAIGNS = new Set(["whitepaper_2026","parari_letter_2026"]);

function safeLocation(path: string) {
  const url = new URL(path, window.location.origin);
  const query = new URLSearchParams(window.location.search);
  for (const [key, allowed] of [["utm_source", SOURCES], ["utm_medium", MEDIA], ["utm_campaign", CAMPAIGNS]] as const) {
    const value = query.get(key);
    if (value && allowed.has(value)) url.searchParams.set(key, value);
  }
  const content = query.get("utm_content");
  if (content && /^(day[1-7]|launch|cover|pdf|book|issue01)$/.test(content)) url.searchParams.set("utm_content", content);
  return url.href;
}

function safeReferrer() {
  try {
    const ref = new URL(document.referrer);
    if (ref.protocol === "https:" || ref.protocol === "http:") {
      // Never pass referring paths, credentials, query strings or fragments.
      return ref.origin + "/";
    }
  } catch {}
  return "";
}

type Props = { expectedPath?: string; workId?: string; chapter?: boolean };

// The caller must render this only after checking public visibility on the server.
// Static public landing pages use an exact allowlist, not a prefix match.
// The GA tag lives in a route-scoped frame, never in the main editor document.
export default function PublicAnalytics({ expectedPath, workId, chapter }: Props) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<"pending" | "granted" | "denied">("pending");
  const [ready, setReady] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [testMode, setTestMode] = useState(false);
  const [testCount, setTestCount] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const enabled = process.env.NEXT_PUBLIC_PARARI_ANALYTICS_ENABLED === "true";
  const eligible = expectedPath
    ? pathname === expectedPath && (!workId || UUID.test(workId))
    : STATIC_PATHS.has(pathname ?? "");
  const pagePath = workId ? "/public-work/" + workId + (chapter ? "/chapter" : "") : pathname ?? "/";
  useEffect(() => {
    const mock = PREVIEW_HOST.test(window.location.hostname) && new URLSearchParams(window.location.search).get("analytics_test") === "1";
    if (!mock && (!enabled || !HOSTS.has(window.location.hostname))) return;
    setTestMode(mock);
    const key = mock ? CONSENT_KEY + ".test" : CONSENT_KEY;
    const sync = () => {
      try {
        const value = localStorage.getItem(key);
        setConsent(value === "granted" || value === "denied" ? value : "pending");
      } catch { setConsent("denied"); }
    };
    sync(); setReady(true);
    window.addEventListener("storage", sync);
    window.addEventListener("parari-analytics-consent", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("parari-analytics-consent", sync); };
  }, [enabled]);
  const choose = (value: "granted" | "denied") => {
    try { localStorage.setItem(testMode ? CONSENT_KEY + ".test" : CONSENT_KEY, value); setConsent(value); window.dispatchEvent(new Event("parari-analytics-consent")); }
    catch { setConsent("denied"); }
    setShowSettings(false);
    if (value === "denied") setTestCount(0);
  };
  useEffect(() => {
    if (!ready || !eligible || consent !== "granted") return;
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[data-parari-analytics='whitepaper-download']") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const target = new URL(link.href, window.location.origin);
      if (target.origin !== window.location.origin || target.pathname !== "/research/2026/whitepaper.pdf") return;
      frame.current?.contentWindow?.postMessage({ type: "parari.analytics.download" }, window.location.origin);
    };
    // Future newsletter subscription UI must emit this only on confirmed success.
    const signup = () => frame.current?.contentWindow?.postMessage({ type: "parari.analytics.newsletter" }, window.location.origin);
    document.addEventListener("click", click, true);
    window.addEventListener("parari-newsletter-subscribe-success", signup);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("parari-newsletter-subscribe-success", signup);
    };
  }, [ready, eligible, consent, pathname]);

  useEffect(() => {
    setTestCount(0);
    if (!testMode || !eligible || consent !== "granted") return;
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "parari.analytics.test-event" && event.data?.name === "page_view") setTestCount(n => n + 1);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [testMode, eligible, consent, pathname]);

  if (!ready || !eligible) return null;
  const prompt = consent === "pending" || showSettings;
  return <>
    {consent === "granted" && <iframe
      key={pathname}
      ref={frame}
      title="PARARI analytics"
      src={testMode ? "/parari-analytics-frame.html?mode=test" : "/parari-analytics-frame.html"}
      sandbox="allow-scripts allow-same-origin"
      referrerPolicy="no-referrer"
      aria-hidden="true"
      tabIndex={-1}
      style={{ position: "absolute", width: 0, height: 0, border: 0, pointerEvents: "none" }}
      onLoad={() => frame.current?.contentWindow?.postMessage({
        type: "parari.analytics.page",
        location: safeLocation(pagePath),
        referrer: safeReferrer(),
      }, window.location.origin)}
    />}
    <aside className="fixed bottom-3 right-3 z-40 max-w-[min(24rem,calc(100vw-1.5rem))] rounded-lg border border-neutral-200 bg-white p-3 text-xs text-neutral-700 shadow-sm">
      {testMode && <p className="mb-2 font-semibold" role="status">計測テスト（Googleへ送信しません） / Mock analytics: page_view {testCount}</p>}
      {prompt ? <>
        <p>公開ページの利用状況を把握するため、任意でGoogle Analyticsを利用します。 / Optional Google Analytics for public pages.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" className="rounded border px-2 py-1" onClick={() => choose("granted")}>許可 / Allow</button>
          <button type="button" className="rounded border px-2 py-1" onClick={() => choose("denied")}>拒否 / Decline</button>
          <a className="underline" href="/privacy">Privacy</a>
        </div>
      </> : <button type="button" className="underline" onClick={() => setShowSettings(true)}>計測設定 / Analytics settings</button>}
    </aside>
  </>;
}
