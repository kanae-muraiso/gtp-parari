// src/app/api/dev/instagram-embed-check/route.ts
// 2027-01-01 JST
// PART: preview-only Instagram official embed comparison.
// No work lookup, authentication, database writes, tokens, or arbitrary URL input.
import { load } from "cheerio";
import { normalizeInstagramUrl } from "@/components/parari/panels/instagram/instagramUrl";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const cases = [
  { label: "ZIN sample A — external link in current reader", url: "https://www.instagram.com/reel/DhnbURWPsJ1/" },
  { label: "ZIN sample B — inline player in current reader", url: "https://www.instagram.com/reel/DhfsviuxxlP/" },
] as const;

function escape(value: string) {
  return value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));
}

// Only reconstruct the documented official blockquote contract. Never inject
// third-party HTML or return a media URL, even if the endpoint returns one.
async function checkOEmbed(url: string) {
  try {
    const endpoint = new URL("https://graph.facebook.com/v27.0/instagram_oembed");
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("omitscript", "true");
    const res = await fetch(endpoint, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    const status = res.status;
    if (!res.ok) return { status: `HTTP ${status} — no embed response`, version: "" };
    const json: unknown = await res.json();
    if (!json || typeof json !== "object" || !("html" in json) || typeof json.html !== "string") {
      return { status: `HTTP ${status} — missing HTML`, version: "" };
    }
    if (json.html.length > 120000) return { status: `HTTP ${status} — unexpected HTML length`, version: "" };
    const $ = load(json.html);
    const card = $("blockquote.instagram-media").first();
    const permalink = normalizeInstagramUrl(card.attr("data-instgrm-permalink") ?? "");
    const version = card.attr("data-instgrm-version") ?? "";
    if (permalink !== url || !/^\d{1,3}$/.test(version)) {
      return { status: `HTTP ${status} — different embed contract`, version: "" };
    }
    return {status: `HTTP ${status} — official blockquote / version ${version}`, version};
  } catch {
    return {status: "Could not reach official oEmbed endpoint", version: ""};
  }
}

function card(url: string, version: string) {
  return `<blockquote class="instagram-media" data-instgrm-permalink="${escape(url)}" data-instgrm-version="${escape(version)}"><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">Instagramで投稿を見る</a></blockquote>`;
}

export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") return new Response(null, {status: 404});
  const result = await Promise.all(cases.map(async item=>({ ...item, ...(await checkOEmbed(item.url)) })));
  const body = result.map(item=>`<section><h2>${escape(item.label)}</h2><div class="compare"><article><h3>Current contract (embed.js, v14)</h3>${card(item.url, "14")}</article><article><h3>Official oEmbed response</h3><p class="status">${escape(item.status)}</p>${item.version ? card(item.url,item.version) : "<p>比較用カードを生成できませんでした。</p>"}</article></div></section>`).join("");
  return new Response(`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Instagram embed comparison | PARARI preview</title><style>body{margin:0;font-family:system-ui,sans-serif;background:#f8faf9;color:#16241e}main{max-width:1120px;margin:auto;padding:16px}h1{font-size:1.5rem}h2{font-size:1.1rem}h3{font-size:1rem;margin-top:0}.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}article{background:#fff;border:1px solid #ddd;border-radius:12px;padding:10px;min-width:0;overflow:hidden}.instagram-media{background:#fff;border:0;max-width:540px;min-width:0;width:100%;margin:0 auto;min-height:160px;box-sizing:border-box}iframe{width:100%;max-width:100%;min-width:0!important;border:0}section{margin-top:24px}.status{font-size:.875rem;color:#3d5148;overflow-wrap:anywhere}@media(max-width:720px){main{padding:8px}.compare{grid-template-columns:minmax(0,1fr)}article{padding:2px}}</style></head><body><main><h1>Instagram埋め込み比較 — 固定プレビュー専用</h1><p>同じ公開リールで既存契約と公式oEmbedの契約を比較します。動画そのものを取得・保存することはありません。どちらもMeta公式の表示・再生制限に従います。</p>${body}</main><script async src="https://www.instagram.com/embed.js"></script></body></html>`,{
    headers: {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"},
  });
}
