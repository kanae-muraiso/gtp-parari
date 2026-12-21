// A4 print preview of the same static content as EPUB; SSOT is read-only.
import type { EpubBookModel } from "@/lib/parari/epub/buildEpubModel";
import { renderStaticContentBlock } from "@/lib/parari/epub/renderStaticContentBlock";
import { renderEpubFootnotes, type EpubTextContext } from "@/lib/parari/epub/renderEpubText";
import { noticeEpubCss } from "@/lib/parari/epub/noticeEpubDesign";
import { accordionEpubCss } from "@/lib/parari/epub/accordionEpubDesign";

function safeImageUrl(url: string): string | undefined {
  if (/[\u0000-\u0020\u007f\\]/.test(url)) return undefined;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return ["https:", "http:"].includes(parsed.protocol) ? parsed.href : undefined;
  } catch { return undefined; }
}

export function PdfPrintDocument({ model }: { model: EpubBookModel }) {
  return <article className="pdf-document">
    <header className="pdf-cover">
      <h1>{model.title}</h1>
      {model.subtitle ? <p>{model.subtitle}</p> : null}
      {model.author ? <p className="pdf-author">{model.author}</p> : null}
    </header>
    {model.items.map((item, index) => {
      // EPUB restarts notes on each XHTML page; this HTML document needs
      // unique anchors while retaining the same per-PAGE numbering.
      const context: EpubTextContext = { notes: [], warnings: [], noteIdPrefix: `pdf-${index + 1}-` };
      const html = item.blocks.map(block => renderStaticContentBlock(block, safeImageUrl, context)).join("\n")
        + renderEpubFootnotes(context);
      return <section key={item.id} className={item.kind === "chapter" ? "pdf-chapter" : "pdf-page"}>
        {item.showTitle && item.title ? item.kind === "chapter" ? <h2>{item.title}</h2> : <h3>{item.title}</h3> : null}
        {item.subtitle ? <p className="pdf-subtitle">{item.subtitle}</p> : null}
        {/* Only the shared, escaped and validated static renderer supplies HTML. */}
        <div className="pdf-content" dangerouslySetInnerHTML={{ __html: html }} />
      </section>;
    })}
  </article>;
}

export const pdfPrintCss = `
  @page { size: A4 portrait; margin: 17mm 16mm; }
  .pdf-print-root { color: #171717; background: #eee; min-height: 100vh; }
  .pdf-toolbar { display:flex; flex-wrap:wrap; gap:12px; align-items:center; padding:16px; background:white; border-bottom:1px solid #ddd; }
  .pdf-document { box-sizing:border-box; max-width:210mm; padding:17mm 16mm; margin:20px auto; background:white; box-shadow:0 2px 16px #0002; font: 11pt/1.75 "Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif; overflow-wrap:anywhere; }
  .pdf-cover { margin-bottom:25mm; text-align:center; padding-top:20mm; }
  .pdf-cover h1 { font-size:22pt; line-height:1.4; font-weight:700; }
  .pdf-author { margin-top:20mm; }
  .pdf-chapter { break-before:page; }
  .pdf-document :where(h2, h3) { line-height:1.4; font-weight:700; break-after:avoid; }
  .pdf-document h2 { font-size:17pt; margin:2em 0 .6em; }
  .pdf-document h3 { font-size:13pt; margin:1.4em 0 .6em; }
  .pdf-document :where(.pdf-content p) { margin:0 0 1em; white-space:pre-wrap; }
  .pdf-document :where(strong, b) { font-weight:700; }
  .pdf-document :where(em, i) { font-style:italic; }
  .pdf-document :where(u) { text-decoration:underline; }
  .pdf-document :where(s) { text-decoration:line-through; }
  .pdf-document :where(hr) { border:0; border-top:1px solid #888; margin:1em 0; }
  .pdf-document :where(blockquote) { margin:1em 0 1em 1em; padding-left:1em; border-left:2px solid #888; }
  .pdf-document :where(ul, ol) { margin:0 0 1em; padding-left:1.5em; }
  .pdf-document :where(ul) { list-style-type:disc; }
  .pdf-document :where(ol) { list-style-type:decimal; }
  .pdf-document :where(li) { display:list-item; }
  .parari-list-gap-compact > li > p, .parari-list-gap-wide > li > p { margin:0; }
  .parari-list-gap-compact > li { margin-bottom:0.25em; }
  .parari-list-gap-wide > li { margin-bottom:1.6em; }
  .parari-list-gap-compact > li > :is(ol,ul) { margin-top:0.25em; margin-bottom:0; }
  .parari-list-gap-wide > li > :is(ol,ul) { margin-top:1.6em; margin-bottom:0; }
  .parari-list-gap-compact > li:last-child, .parari-list-gap-wide > li:last-child { margin-bottom:0; }
  .pdf-document :where(.panel-aside) { border:1px solid #888; padding:0.8em; margin:1em 0; }
  .pdf-document .panel-aside > h3 { margin-top:0; }
  ${noticeEpubCss()}
  ${accordionEpubCss()}
  .pdf-document :where(figure) { text-align:center; margin:1.4em 0; break-inside:avoid; }
  .pdf-document :where(figure img) { display:block; max-width:100%; max-height:180mm; object-fit:contain; margin:0 auto; }
  .pdf-document :where(figcaption) { font-size:9pt; }
  .pdf-document :where(table) { border-collapse:collapse; table-layout:fixed; width:100%; font-size:9pt; margin:1em 0; }
  .pdf-document :where(td,th) { border:1px solid #aaa; padding:.35em; text-align:left; vertical-align:top; white-space:pre-wrap; overflow-wrap:anywhere; }
  .pdf-document :where(th) { background:#eee; font-weight:700; }
  .pdf-document :where(caption) { text-align:left; font-weight:700; margin-bottom:0.5em; }
  .pdf-document :where(tr) { break-inside:avoid; }
  .pdf-document :where(a) { color:inherit; text-decoration:underline; }
  .pdf-document :where(rt) { font-size:0.5em; }
  .pdf-document :where(.noteref) { vertical-align:super; font-size:smaller; line-height:normal; }
  .pdf-document :where(.footnotes) { margin-top:2em; border-top:1px solid #888; padding-top:0.5em; font-size:0.9em; }
  @media print {
    .pdf-print-root { background:white; min-height:0; }
    .pdf-toolbar { display:none!important; }
    .pdf-document { max-width:none; margin:0; padding:0; box-shadow:none; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
    .pdf-chapter:first-of-type { break-before:auto; }
  }
`;
