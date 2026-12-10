// First EMAIL renderer. Never return the source SSOT or execute authored HTML.
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { stripPanelVisualStyleFromRaw } from "@/lib/parari/ssot-v2/panelStyle";
import { parseMetaFields, getMetaValue } from "@/components/parari/panels/shared/metaFields";
import { parseImagePanel } from "@/components/parari/panels/image/parseImagePanel";
import { parseListPanel } from "@/components/parari/panels/list/parseListPanel";
import { parseButtonPanel } from "@/components/parari/panels/button/parseButtonPanel";
import { renderEpubText, renderEpubInlines, renderEpubFootnotes, safeEpubLink, type EpubTextContext } from "@/lib/parari/epub/renderEpubText";

export class EmailExportError extends Error {
  constructor(message: string) { super(message); this.name = "EmailExportError"; }
}
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] ?? c));
const allowed = new Set(["PAGE", "PAGEINFO", "IMAGE", "LIST", "BUTTON"]);
const safeLink = (value: string) => {
  const link = safeEpubLink(value);
  if (!link) return null;
  try {
    const u = new URL(link);
    if (u.username || u.password) return null;
    return u.href;
  } catch { return null; }
};
function imageUrl(value: string) {
  if (!/^https:\/\//i.test(value.trim())) return null;
  const safe = safeLink(value);
  if (!safe) return null;
  const u = new URL(safe);
  // Email clients cannot load local objects, authenticated/private storage, or SVG reliably.
  if (u.pathname.includes("/storage/v1/object/sign/") || u.pathname.includes("/storage/v1/object/authenticated/") || /\.svg$/i.test(u.pathname)) return null;
  return safe;
}
function styledText(html: string) {
  return html.replace(/<p>/g, '<p style="margin:0 0 16px;line-height:1.75;">')
    .replace(/<h2>/g, '<h2 style="font-size:22px;line-height:1.4;margin:24px 0 12px;">')
    .replace(/<h3>/g, '<h3 style="font-size:18px;line-height:1.4;margin:20px 0 10px;">')
    .replace(/<blockquote>/g, '<blockquote style="margin:12px 0;padding-left:12px;border-left:3px solid #cccccc;">')
    .replace(/<a href=/g, '<a style="color:#164d7a;text-decoration:underline;" href=');
}
function plain(html: string) {
  return html.replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, url, label) => label + " (" + url + ")")
    .replace(/<br\s*\/?>|<\/(?:p|h[1-6]|li|div|tr|blockquote|aside|section)>/gi, "\n")
    .replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|quot|apos|#39);/g, (_m, entity) =>
      ({"amp":"&","lt":"<","gt":">","quot":'"',"apos":"'","#39":"'"}[entity as string] ?? _m));
}
export function renderEmailPage(source: string, fallbackTitle: string, browserUrl: string) {
  if (source.length > 250000) throw new EmailExportError("メール用PAGEが長すぎます。");
  const blocks = parseBlocks(source).filter(b => b.raw.trim());
  const first = blocks[0];
  if (first?.kind !== "panel" || !["PAGE","PAGEINFO"].includes(first.tag) ||
      blocks.filter(b => b.kind === "panel" && ["PAGE","PAGEINFO"].includes(b.tag)).length !== 1)
    throw new EmailExportError("現在は独立したPAGEのみHTMLメールにできます。");
  const unsupported = [...new Set(blocks.flatMap(b => b.kind === "panel" && !allowed.has(b.tag) ? [b.tag] : []))];
  if (unsupported.length) throw new EmailExportError("メールに未対応のPANEL: " + unsupported.join(", "));
  const meta = parseMetaFields(first.raw);
  const title = getMetaValue(meta, ["title","name"], fallbackTitle || "PARARI").trim();
  const subtitle = getMetaValue(meta, ["subtitle","description"]);
  const author = getMetaValue(meta, ["author","creator"]);
  const date = getMetaValue(meta, ["date","publishedAt","publicationDate"]);
  const language = getMetaValue(meta, ["sourceLocale"], "ja");
  const lang = /^(ja|en|ko|zh-CN|zh-TW|es|pt-BR|de|fr|it)$/.test(language) ? language : "ja";
  const browser = safeLink(browserUrl);
  if (!browser || !browser.startsWith("https://")) throw new EmailExportError("閲覧URLを設定できません。");
  const ctx: EpubTextContext = { notes: [], warnings: [] };
  const fragments: string[] = [];
  const textParts: string[] = [title, subtitle, author, date].filter(Boolean);
  function add(html: string, text?: string) { fragments.push(html); textParts.push(text ?? plain(html)); }
  function image(value: string, caption: string, link: string, width: number) {
    if (!value.trim()) throw new EmailExportError("画像が選択されていないIMAGEがあります。");
    const url = imageUrl(value);
    if (!url) throw new EmailExportError("メールには公開HTTPS画像（JPEG・PNG等）を使用してください。");
    const href = link ? safeLink(link) : null;
    if (link && !href) throw new EmailExportError("IMAGEのリンク先URLが正しくありません。");
    const alt = caption || (lang === "ja" ? "画像" : "Image");
    const img = '<img src="' + escape(url) + '" alt="' + escape(alt) + '" width="' + width + '" style="display:block;width:100%;max-width:' + width + 'px;height:auto;border:0;margin:0 auto;" />';
    add('<div style="margin:0 0 20px;text-align:center;">' + (href ? '<a href="' + escape(href) + '">' + img + '</a>' : img) + (caption ? '<p style="font-size:13px;color:#555555;margin:8px 0 0;">' + escape(caption) + '</p>' : "") + '</div>', "[" + alt + "] " + (href || url));
  }
  const mainImage = getMetaValue(meta, ["mainImage","main_image","image"]);
  if (mainImage) image(mainImage, "", "", 552);
  for (const block of blocks.slice(1)) {
    if (block.kind === "text") {
      add(styledText(renderEpubText(block.raw, ctx)));
      continue;
    }
    const raw = stripPanelVisualStyleFromRaw(block.raw).split("\n").filter(line => !/^\s*\[(PANEL_GAP|FIGURE_GAP)\]/i.test(line)).join("\n");
    if (block.tag === "IMAGE") {
      const data = parseImagePanel(raw, block);
      // Avoid a duplicate PAGE header image directly followed by the same IMAGE.
      if (block === blocks[1] && mainImage && data.url === mainImage && !data.caption && !data.linkUrl) continue;
      const width = data.imageWidth === "normal" ? 414 : data.imageWidth === "90" ? 497 : 552;
      image(data.url, data.caption, data.linkUrl, width);
    } else if (block.tag === "LIST") {
      const data = parseListPanel(raw);
      const listTag = /^(number|ordered|ol)$/i.test(data.variant) ? "ol" : "ul";
      add((data.title ? '<h3 style="font-size:18px;margin:16px 0 8px;">' + escape(data.title) + '</h3>' : "") +
        '<' + listTag + ' style="margin:0 0 18px;padding-left:24px;">' +
        data.items.map(item => '<li style="margin:0 0 6px;">' + styledText(renderEpubInlines(item, ctx)).replace(/\n/g, "<br/>") + '</li>').join("") +
        '</' + listTag + '>');
    } else if (block.tag === "BUTTON") {
      const data = parseButtonPanel(raw, block);
      const href = safeLink(data.url);
      if (!href) throw new EmailExportError("BUTTONのリンク先URLが正しくありません。");
      add('<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="' + data.align + '" style="margin-bottom:20px;"><tr><td bgcolor="#222222" style="border-radius:6px;padding:12px 20px;"><a href="' + escape(href) + '" style="color:#ffffff;font-weight:bold;text-decoration:none;display:inline-block;">' + escape(data.label || href) + '</a></td></tr></table>', (data.label || href) + " (" + href + ")");
    }
  }
  if (ctx.notes.length) add(styledText(renderEpubFootnotes(ctx)));
  const viewLabel = lang === "ja" ? "ブラウザで表示" : "View in browser";
  const header = '<h1 style="font-size:28px;line-height:1.35;margin:0 0 12px;">' + escape(title) + '</h1>' +
    (subtitle ? '<p style="font-size:18px;margin:0 0 12px;">' + escape(subtitle) + '</p>' : "") +
    (author || date ? '<p style="font-size:13px;color:#555555;margin:0 0 24px;">' + escape([author,date].filter(Boolean).join(" · ")) + '</p>' : "");
  const html = '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escape(title) + '</title></head>' +
    '<body style="margin:0;padding:0;background:#f3f3f3;color:#202020;font-family:Arial,Hiragino Kaku Gothic ProN,Meiryo,sans-serif;font-size:16px;line-height:1.75;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f3f3f3"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;"><tr><td align="center" style="padding:12px;font-size:12px;"><a href="' + escape(browser) + '" style="color:#555555;">' + viewLabel + '</a></td></tr>' +
    '<tr><td bgcolor="#ffffff" style="padding:24px;overflow-wrap:break-word;">' + header + fragments.join("\n") + '</td></tr>' +
    '<tr><td align="center" style="padding:24px;font-size:12px;color:#555555;">Powered by <a href="https://www.parari.app/" style="color:#555555;">PARARI</a></td></tr></table></td></tr></table></body></html>';
  if (new TextEncoder().encode(html).length > 90000) throw new EmailExportError("メールHTMLが90KBを超えています。文章やPANELを減らしてください。");
  return { title, html, text: textParts.filter(Boolean).join("\n\n") + "\n\n" + viewLabel + ": " + browser + "\n\nPowered by PARARI", warnings: ctx.warnings, browserUrl: browser };
}
