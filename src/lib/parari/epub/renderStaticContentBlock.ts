// Shared static export renderer: EPUB and browser PDF use the same SSOT-derived
// content, escaped text and fixed style mappings. Image paths are format-specific.
import { normalizeNoticeDesign, noticeFontSize } from "@/components/parari/panels/notice/noticeDesign";
import { accordionEpubColorClass } from "./accordionEpubDesign";
import { normalizeLinksDesign } from "@/components/parari/panels/links/linksDesign";
import { noticeEpubFrameClasses, noticeEpubIcon } from "./noticeEpubDesign";
import { listEpubGapClass, listFontSize, normalizeListDesign } from "@/components/parari/panels/list/listDesign";
import { buildListTree, type ListTreeNode } from "@/components/parari/panels/list/listHierarchy";
import { columnPercentages } from "@/components/parari/panels/table/tableLayout";
import { tableCellEpubCss } from "@/components/parari/panels/table/tableCellStyles";
import { renderEpubText, safeEpubLink, type EpubTextContext } from "./renderEpubText";

import type { EpubContentBlock } from "./buildEpubModel";

export function escapeXml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderStaticContentBlock(
  block: EpubContentBlock,
  resolveImage: (url: string) => string | undefined,
  context: EpubTextContext,
): string {
  if (block.type === "text") {
    return renderEpubText(block.text, context);
  }

  if (block.type === "aside") {
    const design = normalizeNoticeDesign(block.noticeDesign);
    const frame = noticeEpubFrameClasses(block.noticeFrame);
    const headerColor=accordionEpubColorClass(block.accordionColors?.header);
    const bodyColor=accordionEpubColorClass(block.accordionColors?.body);
    if (!frame && !design && !headerColor && !bodyColor) return `<aside class="panel-aside">${block.title ? `<h3>${escapeXml(block.title)}</h3>` : ""}${renderEpubText(block.text, context)}</aside>`;
    const titleSize = noticeFontSize(design?.titleSize, 1.17, "em");
    const bodySize = noticeFontSize(design?.textSize, 1, "em");
    const titleCss = [titleSize && "font-size:" + titleSize, design?.align && "text-align:" + design.align].filter(Boolean).join(";");
    const icon = noticeEpubIcon(design?.icon);
    const title = block.title ? `<h3${headerColor ? ` class="accordion-heading ${headerColor}"` : ""}${titleCss ? ` style="${titleCss}"` : ""}>${icon ? `<span class="notice-icon" aria-hidden="true">${escapeXml(icon)}</span>` : ""}<span class="notice-title-text">${escapeXml(block.title)}</span></h3>` : "";
    const body = renderEpubText(block.text, context);
    const divider = design?.divider && title && body ? '<hr class="notice-divider"/>' : "";
    return `<aside class="panel-aside${frame ? " " + frame : ""}">${title}${divider}${body ? `<div class="notice-body${bodyColor ? " accordion-body " + bodyColor : ""}"${bodySize ? ` style="font-size:${bodySize}"` : ""}>${body}</div>` : ""}</aside>`;
  }
  if (block.type === "list") {
    const tag = block.marker === "number" ? "ol" : "ul";
    const noDefaultMarker = block.marker === "check" || block.marker === "none";
    const design = normalizeListDesign(block.design);
    const gapClass = listEpubGapClass(design?.spacing);
    const titleSize = listFontSize(design?.titleSize, 1.17, "em");
    const textSize = listFontSize(design?.textSize, 1, "em");
    const renderList = (nodes: ListTreeNode<string>[], depth = 0): string => {
      const items = nodes.map(node => {
        const html = renderEpubText(node.text, context);
        const check = '<span aria-hidden="true">✓ </span>';
        const content = block.marker === "check"
          ? (/^<p(?: [^>]*)?>/.test(html) ? html.replace(/^<p(?: [^>]*)?>/, match => match + check) : check + html)
          : html;
        return `<li>${content}${node.children.length ? renderList(node.children,depth+1) : ""}</li>`;
      }).join("");
      const css = [noDefaultMarker ? "list-style-type:none;padding-left:" + (depth > 0 ? "1.5em" : "0") : "",
        depth === 0 && textSize ? "font-size:" + textSize : ""].filter(Boolean).join(";");
      const attrs = (gapClass ? ` class="${gapClass}"` : "") + (css ? ` style="${css}"` : "");
      return `<${tag}${attrs}>${items}</${tag}>`;
    };
    return `<section>${block.title ? `<h3${titleSize ? ` style="font-size:${titleSize}"` : ""}>${escapeXml(block.title)}</h3>` : ""}${renderList(buildListTree(block.items,block.levels))}</section>`;
  }
  if (block.type === "link") {
    const design=normalizeLinksDesign(block.linkDesign);
    const css=[design?.size ? "font-size:"+(design.size==="small"?"0.8em":"1.2em") : "", design?.align ? "text-align:"+design.align : ""].filter(Boolean).join(";");
    const url = safeEpubLink(block.url);
    const label = escapeXml(block.label);
    return `<p${css ? ` style="${css}"` : ""}>${url ? `<a href="${escapeXml(url)}">${label}</a>` : label}</p>`;
  }

  if (block.type === "table") {
    const cellText = (value: string) => escapeXml(value).replace(/\r\n?|\n/g, "<br/>");
    const widths = columnPercentages(block.columnWidths, block.rows[0]?.length ?? 1);
    const colgroup = widths ? `<colgroup>${widths.map(w => `<col style="width:${w}%"/>`).join("")}</colgroup>` : "";
    const rowHtml = (row: string[], r: number, heading = false) => `<tr>${row.map((cell, c) => {
      const css = tableCellEpubCss(block, r, c);
      const style = css ? ` style="${escapeXml(css)}"` : "";
      return heading ? `<th scope="col"${style}>${cellText(cell)}</th>` : `<td${style}>${cellText(cell)}</td>`;
    }).join("")}</tr>`;
    const start = block.header ? 1 : 0;
    return `<table>${block.caption ? `<caption>${cellText(block.caption)}</caption>` : ""}${colgroup}${block.header ? `<thead>${rowHtml(block.rows[0], 0, true)}</thead>` : ""}<tbody>${block.rows.slice(start).map((row, i) => rowHtml(row, i + start)).join("")}</tbody></table>`;
  }

  const image = resolveImage(block.url);

  if (!image) {
    return "";
  }

  return `<figure>
  <img src="${escapeXml(image)}" alt="${escapeXml(
    block.caption ?? "",
  )}"/>
  ${
    block.caption
      ? `<figcaption>${escapeXml(block.caption)}</figcaption>`
      : ""
  }
</figure>`;
}
