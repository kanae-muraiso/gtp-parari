// src/components/parari/viewer-v2/SafeReaderBody.tsx
// 2026-11-24 JST
// PART: Render compiled public reading blocks without SSOT payload

"use client";

import React from "react";
import { ViewerTextBlock } from "./ViewerTextBlock";
import { extractArticleHeading, extractTextBlockHeadings } from "@/lib/parari/reader/readerToc";
import { PanelFrame } from "@/components/parari/panels/shared/PanelFrame";
import { PageInfoDisplayView } from "@/components/parari/panels/pageinfo/PageInfoPanelRenderer";
import { LegacyUiDisplay } from "@/components/parari/reader/SsotBlockRenderer";
import { SubscribeDisplay, SubscribeReaderGate } from "@/components/parari/panels/subscribe/SubscribePanel";
import { ArticleContent } from "@/components/parari/panels/article/ArticlePanel";
import { CarouselDisplay } from "@/components/parari/panels/carousel/CarouselPanelRenderer";
// 2026-12-01 JST — Restore original display components with projected fields only.
import { ImagePanelRenderer } from "@/components/parari/panels/image/ImagePanelRenderer";
import { ButtonPanelRenderer } from "@/components/parari/panels/button/ButtonPanelRenderer";
import { TablePanelRenderer } from "@/components/parari/panels/table/TablePanelRenderer";
import {TestReader} from "@/components/parari/panels/test/TestReader";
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
  const includeThumbnails = blocks.some(block => block.kind === "toc" && block.variant === "thumbnail");
  for (const block of blocks) {
    starts.push(headings.length);
    const blockHeadings = block.kind === "text" ? extractTextBlockHeadings(block.text)
      : block.kind === "article" ? extractArticleHeading(block.title, includeThumbnails ? block.blocks.flatMap(child => child.kind === "image" && child.src ? [child.src] : [])[0] : undefined) : [];
    for (const heading of blockHeadings) {
      headings.push({id: headingIdPrefix + "-" + headings.length, ...heading});
    }
  }
  if (!blocks.length) return null;
  // Every panel uses its own frame gap; a global space-y rule overrides that contract.
  return <div>{blocks.map((block, index) => {
    switch (block.kind) {
      case "text":
        return <PanelFrame key={index} style={block.style} defaultWidth="text">
          <ViewerTextBlock text={block.text} className={className}
            dictionaryMode={dictionaryMode} rubyMode={rubyMode}
            headingStartIndex={starts[index]} headingIdPrefix={headingIdPrefix} />
        </PanelFrame>;
      case "pageInfo":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="text">
          <PageInfoDisplayView data={block.data} />
        </PanelFrame>;
      case "legacyUi":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth={block.tag === "NOTICE" ? "text" : "panel"}>
          <LegacyUiDisplay blocks={block.blocks} />
        </PanelFrame>;
      case "table":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <TablePanelRenderer block={{id:"reader-table-"+index,kind:"panel",tag:"TABLE",raw:"",start:0,end:0,implemented:true}}
            data={{caption:block.caption,header:block.header,rows:block.rows,columnWidths:block.columnWidths,cellAlignments:block.cellAlignments,cellStyles:block.cellStyles,borders:block.borders}} />
        </PanelFrame>;
      case "test":
        return <PanelFrame key={block.data.id} style={block.style} gap={block.gap} defaultWidth="panel"><TestReader data={block.data}/></PanelFrame>;
      case "qa":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <QaPanelRenderer
            block={{ id: "public-question-" + index, kind: "panel", tag: "QA", raw: "", start: 0, end: 0, implemented: true }}
            data={{
              type: block.type, attrs: "", question: block.question,
              options: block.options, answer: block.answer, guide: block.guide,
              textAnswerPlaceholder: block.placeholder, meta: "", raw: "",
            }}
          />
        </PanelFrame>;
      case "image":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="full">
          <ImagePanelRenderer block={{id:"reader-image-"+index,kind:"panel",tag:"IMAGE",raw:"",start:0,end:0,implemented:true}}
            data={{url:block.src,caption:block.caption,linkUrl:block.link,imageWidth:block.imageWidth,panelGap:block.gap,extraLines:[],raw:""}} />
        </PanelFrame>;
      case "button":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <ButtonPanelRenderer interactiveReader block={{id:"reader-button-"+index,kind:"panel",tag:"BUTTON",raw:"",start:0,end:0,implemented:true}}
            data={{label:block.label,url:block.url,variant:block.variant,align:block.align,width:block.width,design:block.design,target:block.target,icon:block.icon,iconPosition:block.iconPosition,raw:""}} />
        </PanelFrame>;
      case "toc":
        return headings.length ? <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <PageTocPanel entries={headings} variant={block.variant} />
        </PanelFrame> : null;
      case "article":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <ArticleContent title={block.title} headingId={block.title.trim() ? headingIdPrefix + "-" + starts[index] : undefined}>
            <SafeReaderBody blocks={block.blocks} className={className} dictionaryMode={dictionaryMode} rubyMode={rubyMode}/>
          </ArticleContent>
        </PanelFrame>;
      case "carousel":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="full">
          <CarouselDisplay cards={block.cards} renderCard={card=><SafeReaderBody blocks={card.blocks} className={className}
            dictionaryMode={dictionaryMode} rubyMode={rubyMode}/>} />
        </PanelFrame>;
      case "panel": {
        if(block.tag==="SUBSCRIBE"){
          const data=block.data as {bookId:string;description:string;buttonLabel:string;blocks:SafeReaderBlock[]};
          return <SubscribeReaderGate key={index+"-"+data.bookId} bookId={data.bookId} buttonLabel={data.buttonLabel}>
            {button=><PanelFrame style={block.style} gap={block.gap} defaultWidth="panel">
              <SubscribeDisplay description={data.description} body={<SafeReaderBody blocks={data.blocks} className={className} dictionaryMode={dictionaryMode} rubyMode={rubyMode}/>}>{button}</SubscribeDisplay>
            </PanelFrame>}
          </SubscribeReaderGate>;
        }
        const Renderer = getPanelDefinition(block.tag).Renderer;
        return Renderer ? <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <Renderer
            block={{id:"reader-panel-"+index,kind:"panel",tag:block.tag,raw:"",start:0,end:0,implemented:true}}
            data={block.data} interactiveReader />
        </PanelFrame> : null;
      }
      case "unknown":
        return <PanelFrame key={index} style={block.style} gap={block.gap} defaultWidth="panel">
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
            [{block.tag}] は表示用Rendererがまだありません。
          </div>
        </PanelFrame>;
    }
  })}</div>;
}
