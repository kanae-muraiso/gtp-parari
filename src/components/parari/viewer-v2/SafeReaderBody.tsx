// src/components/parari/viewer-v2/SafeReaderBody.tsx
// 2026-11-24 JST
// PART: Render compiled public reading blocks without SSOT payload

"use client";

import React from "react";
import { ViewerTextBlock } from "./ViewerTextBlock";
import { PanelFrame } from "@/components/parari/panels/shared/PanelFrame";
import { PageInfoDisplayView } from "@/components/parari/panels/pageinfo/PageInfoPanelRenderer";
// 2026-12-01 JST — Restore original display components with projected fields only.
import { ImagePanelRenderer } from "@/components/parari/panels/image/ImagePanelRenderer";
import { ButtonPanelRenderer } from "@/components/parari/panels/button/ButtonPanelRenderer";
import { TablePanelRenderer } from "@/components/parari/panels/table/TablePanelRenderer";
import { QaPanelRenderer } from "@/components/parari/panels/qa/QaPanelRenderer";
import { getPanelDefinition } from "@/components/parari/panels/registry";
import { PageTocPanel, type PageTocEntry } from "@/components/parari/reader/PageTocPanel";
import type { SafeReaderBlock } from "@/lib/parari/reader/compileReaderView";
import type { ReaderDictionaryMode, ReaderRubyMode } from "./viewerTextStyles";

type Props = {
  blocks: SafeReaderBlock[];
  className?: string;
  dictionaryMode?: ReaderDictionaryMode;
  rubyMode?: ReaderRubyMode;
};

export function SafeReaderBody({
  blocks,
  className = "",
  dictionaryMode = "off",
  rubyMode = "click",
}: Props) {
  const localId = React.useId();
  const headingIdPrefix = "parari-page-heading-" + localId;
  const headings: PageTocEntry[] = [];
  const starts: number[] = [];
  for (const block of blocks) {
    starts.push(headings.length);
    if (block.kind !== "text") continue;
    for (const paragraph of block.text.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
      const line = paragraph.trim();
      const level: 2 | 3 | null = line.startsWith("### ") ? 3 : line.startsWith("## ") ? 2 : null;
      if (level && !line.includes("\n")) {
        headings.push({id: headingIdPrefix + "-" + headings.length, level,
          title: line.slice(level === 3 ? 4 : 3).replace(/\*\*([^*]+)\*\*/g,"$1").trim()});
      }
    }
  }
  return <div className={blocks.every(block => ["pageInfo", "text", "image", "button", "table"].includes(block.kind)) ? undefined : "space-y-5"}>{blocks.map((block, index) => {
    switch (block.kind) {
      case "text":
        return <PanelFrame key={index} style={block.style} defaultWidth="text">
          <ViewerTextBlock text={block.text} className={className}
            dictionaryMode={dictionaryMode} rubyMode={rubyMode}
            headingStartIndex={starts[index]} headingIdPrefix={headingIdPrefix} />
        </PanelFrame>;
      case "pageInfo":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <PageInfoDisplayView data={block.data} />
        </PanelFrame>;
      case "notice":
        return <aside key={index} className="rounded-xl border-l-4 border-blue-400 bg-blue-50 px-4 py-3">
          {block.title && <strong className="block mb-2">{block.title}</strong>}
          <SafeReaderBody blocks={block.body} className={className} dictionaryMode={dictionaryMode} rubyMode={rubyMode}/>
        </aside>;
      case "accordion":
        return <details key={index} className="rounded-xl border border-neutral-200 px-4 py-3">
          <summary className="cursor-pointer font-semibold">{block.title || "続きを読む"}</summary>
          <div className="mt-3"><SafeReaderBody blocks={block.body} className={className} dictionaryMode={dictionaryMode} rubyMode={rubyMode}/></div>
        </details>;
      case "list":
        return <section key={index} className="px-2">
          {block.title && <h2 className="mb-2 font-bold">{block.title}</h2>}
          <ul className="list-disc space-y-2 pl-6">{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </section>;
      case "table":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <TablePanelRenderer block={{id:"reader-table-"+index,kind:"panel",tag:"TABLE",raw:"",start:0,end:0,implemented:true}}
            data={{caption:block.caption,header:block.header,rows:block.rows}} />
        </PanelFrame>;
      case "qa":
        return <QaPanelRenderer key={index}
          block={{ id: "public-question-" + index, kind: "panel", tag: "QA", raw: "", start: 0, end: 0, implemented: true }}
          data={{
            type: block.type, attrs: "", question: block.question,
            options: block.options, answer: block.answer, guide: block.guide,
            textAnswerPlaceholder: block.placeholder, meta: "", raw: "",
          }}
        />;
      case "image":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="full">
          <ImagePanelRenderer block={{id:"reader-image-"+index,kind:"panel",tag:"IMAGE",raw:"",start:0,end:0,implemented:true}}
            data={{url:block.src,caption:block.caption,linkUrl:block.link,imageWidth:block.imageWidth,panelGap:block.gap,extraLines:[],raw:""}} />
        </PanelFrame>;
      case "links":
        return <nav key={index} className="flex flex-col gap-2">{block.items.map((item, i) =>
          item.url ? <a key={i} href={item.url} className="text-blue-700 underline">{item.label || item.url}</a>
          : <span key={i}>{item.label}</span>)}</nav>;
      case "button":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <ButtonPanelRenderer block={{id:"reader-button-"+index,kind:"panel",tag:"BUTTON",raw:"",start:0,end:0,implemented:true}}
            data={{label:block.label,url:block.url,variant:block.variant,align:block.align,raw:""}} />
        </PanelFrame>;
      case "toc":
        return <PageTocPanel key={index} entries={headings} />;
      case "carousel":
        return <div key={index} className="w-full overflow-hidden">
          <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
            {block.cards.map((card) => <article key={card.id}
              className="w-[82vw] max-w-[320px] shrink-0 snap-start overflow-hidden rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm md:w-[320px]">
              <SafeReaderBody blocks={card.blocks} className={className}
                dictionaryMode={dictionaryMode} rubyMode={rubyMode}/>
            </article>)}
          </div>
        </div>;
      case "panel": {
        const Renderer = getPanelDefinition(block.tag).Renderer;
        return Renderer ? <Renderer key={index}
          block={{id:"reader-panel-"+index,kind:"panel",tag:block.tag,raw:"",start:0,end:0,implemented:true}}
          data={block.data} /> : null;
      }
      case "unknown":
        return <div key={index} className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
          [{block.tag}] は表示用Rendererがまだありません。
        </div>;
    }
  })}</div>;
}
