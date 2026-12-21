// src/lib/parari/epub/renderEpubText.ts
// 2026-10-30 JST
// PART: Read saved inline notation into safe, semantic EPUB XHTML.
// Notes are local to each content document. No SSOT is modified.
import { isTextDivider, parseUnderline, UNDERLINE_TOKEN_SOURCE, STYLED_TEXT_TOKEN_SOURCE, parseStyledText, readTextAlignment, TEXT_HIGHLIGHT_HEX } from "@/lib/parari/richText/textDecorations";
import { isRichTextColorName, RICH_TEXT_COLOR_HEX } from "@/lib/parari/richText/textColors";

export type EpubTextContext = { notes: string[]; warnings: string[]; noteIdPrefix?: string };

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function looksLikeUrl(value: string): boolean {
  return /^(?:[a-z][a-z\d+.-]*:|\/|[a-z\d.-]+\.[a-z]{2,}(?:[/:?#]|$))/i.test(value.trim());
}

export function safeEpubLink(value: string): string | null {
  const text = value.trim().replace(/^https\/\//i, "https://").replace(/^http\/\//i, "http://");
  if (/[\u0000-\u0020\u007f]/.test(text)) return null;
  try {
    const url = new URL(text.startsWith("/") && !text.startsWith("//") ? `https://www.parari.app${text}` : /^[a-z\d.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(text) ? `https://${text}` : text);
    return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

export function renderEpubInlines(text: string, context: EpubTextContext, depth = 0): string {
  if (depth > 12) return escape(text);
  // Current editor notation plus legacy link/color notation; malformed tokens remain text.
  const legacyPattern = /\[\[([^\]]+)\]\]\(([^)]+)\)|\[\[([^\]]+)\]\]\{([^}]+)\}|\[\[([^\]|｜]+)[|｜]([^\]]+)\]\]|⟦lk:([^|⟧]+)\|([^⟧]+)⟧|\[([^\]]+)\]\(([^)]+)\)|!!([^!]+)!!|！！([^！]+)！！|\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  const pattern = new RegExp(legacyPattern.source+"|("+UNDERLINE_TOKEN_SOURCE+")|("+STYLED_TEXT_TOKEN_SOURCE+")", "g");
  const inline = (value: string) => renderEpubInlines(value, context, depth + 1);
  const link = (label: string, value: string) => {
    const url = safeEpubLink(value);
    if (!url) {
      const warning = "EPUBで使用できないリンクは表示文字だけを残しました。";
      if (!context.warnings.includes(warning)) context.warnings.push(warning);
      return escape(label);
    }
    return `<a href="${escape(url)}">${escape(label)}</a>`;
  };
  let output = "";
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    output += escape(text.slice(offset, match.index));
    if (match[1] !== undefined) output += link(match[1], match[2]);
    else if (match[3] !== undefined) {
      const number = context.notes.push(match[4]);
      const prefix = escape(context.noteIdPrefix ?? "");
      output += `${escape(match[3])}<a id="${prefix}note-ref-${number}" href="#${prefix}note-${number}" epub:type="noteref" role="doc-noteref" class="noteref" aria-label="注${number}">${number}</a>`;
    } else if (match[5] !== undefined) {
      if (looksLikeUrl(match[5])) output += link(match[6], match[5]);
      else if (looksLikeUrl(match[6])) output += link(match[5], match[6]);
      else output += `<ruby>${escape(match[5])}<rp>（</rp><rt>${escape(match[6])}</rt><rp>）</rp></ruby>`;
    } else if (match[7] !== undefined) output += link(match[8], match[7]);
    else if (match[9] !== undefined) output += link(match[9], match[10]);
    else if (match[11] !== undefined || match[12] !== undefined) {
      const inner = match[11] ?? match[12];
      const color = inner.match(/^([a-z]+(?:\+[a-z]+)*)\|([\s\S]*)$/i);
      const modifiers = color?.[1].toLowerCase().split("+") ?? [];
      const candidate = modifiers[0] ?? "";
      const namedColor = isRichTextColorName(candidate) ? candidate : null;
      // Named colors are independent of weight. Unnamed legacy red emphasis
      // retains its existing weight, while also preserving its red color.
      let body = inline(namedColor && color ? color[2] : inner);
      if (namedColor && modifiers.includes("italic")) body = `<em>${body}</em>`;
      if (!namedColor || modifiers.includes("bold")) body = `<strong>${body}</strong>`;
      output += `<span style="color:${RICH_TEXT_COLOR_HEX[namedColor ?? "red"]};">${body}</span>`;
    } else if (match[13] !== undefined) output += `<strong><em>${inline(match[13])}</em></strong>`;
    else if (match[14] !== undefined) output += `<strong>${inline(match[14])}</strong>`;
    else if (match[16] !== undefined) {
      const run = parseUnderline(match[16]);
      if (run) {
        let body = escape(run.text);
        if (run.italic) body = `<em>${body}</em>`;
        if (run.bold) body = `<strong>${body}</strong>`;
        output += `<u${run.color ? ` style="color:${RICH_TEXT_COLOR_HEX[run.color]};"` : ""}>${body}</u>`;
      } else output += escape(match[16]);
    } else if (match[17] !== undefined) {
      const run = parseStyledText(match[17]);
      if (run) {
        let body = escape(run.text);
        if (run.italic) body = `<em>${body}</em>`;
        if (run.bold) body = `<strong>${body}</strong>`;
        if (run.underline) body = `<u>${body}</u>`;
        if (run.strike) body = `<s>${body}</s>`;
        output += `<span style="${run.size !== 100 ? "font-size:"+run.size+"%;" : ""}${run.background ? "background-color:"+TEXT_HIGHLIGHT_HEX[run.background]+";" : ""}${run.size >= 150 ? "line-height:1.35;" : ""}${run.color ? "color:"+RICH_TEXT_COLOR_HEX[run.color]+";" : ""}">${body}</span>`;
      } else output += escape(match[17]);
    } else output += `<em>${inline(match[15])}</em>`;
    offset = match.index! + match[0].length;
  }
  return output + escape(text.slice(offset));
}

export function renderEpubText(text: string, context: EpubTextContext): string {
  return text.replace(/\r\n?/g, "\n").trim().split(/\n{2,}/).filter(Boolean).map(chunk => {
    if (isTextDivider(chunk)) return "<hr/>";
    const heading = chunk.match(/^(#{2,3})\s+([^\n]+)$/);
    const legacyHeading = chunk.match(/^(#{1,2})([^#\n].*?)\1$/);
    if (heading || legacyHeading) {
      const level = heading ? heading[1].length : legacyHeading![1].length + 1;
      const layout = readTextAlignment((heading ?? legacyHeading)![2]);
      return `<h${level}${layout.alignment ? ` style="text-align:${layout.alignment};"` : ""}>${renderEpubInlines(layout.text, context)}</h${level}>`;
    }
    // Preserve mixed quoted/plain lines in order, grouping adjacent quote lines.
    const groups: Array<{ quote: boolean; lines: string[] }> = [];
    const layout = readTextAlignment(chunk);
    for (const line of layout.text.split("\n")) {
      const quoted = line.match(/^> ?(.*)$/);
      const quote = Boolean(quoted);
      const last = groups.at(-1);
      if (last && last.quote === quote) last.lines.push(quoted ? quoted[1] : line);
      else groups.push({ quote, lines: [quoted ? quoted[1] : line] });
    }
    return groups.map(group => {
      const paragraph = `<p${layout.alignment ? ` style="text-align:${layout.alignment};"` : ""}>${group.lines.map(line => renderEpubInlines(line, context)).join("<br/>")}</p>`;
      return group.quote ? `<blockquote>${paragraph}</blockquote>` : paragraph;
    }).join("\n");
  }).join("\n");
}

export function renderEpubFootnotes(context: EpubTextContext): string {
  if (!context.notes.length) return "";
  return `<section class="footnotes" aria-label="注釈">${context.notes.map((note, index) => {
    const number = index + 1;
    const prefix = escape(context.noteIdPrefix ?? "");
    // Note bodies are plain text, as stored by the current note editor.
    return `<aside id="${prefix}note-${number}" epub:type="footnote" role="doc-footnote"><p>${number}. ${escape(note).replace(/\r\n?|\n/g, "<br/>")} <a href="#${prefix}note-ref-${number}" aria-label="本文の注${number}へ戻る">↩</a></p></aside>`;
  }).join("\n")}</section>`;
}
