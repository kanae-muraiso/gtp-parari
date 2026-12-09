// src/components/parari/reader/ReaderBodyPanelRenderer.tsx
// 2026-07-02 JST
// PART: Reader body panel renderer via ssot-v2 blocks + [TOC]

"use client";

import React from "react";
import { getPanelDefinition } from "@/components/parari/panels/registry";
import { PanelFrame } from "@/components/parari/panels/shared/PanelFrame";
import { resolvePanelGap } from "@/components/parari/panels/shared/panelGap";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { normalizeReaderTocTags, extractTextBlockHeadings } from "@/lib/parari/reader/readerToc";
import {
  resolvePanelVisualStyle,
  stripPanelStyleAttrs,
  stripPanelVisualStyleFromRaw,
} from "@/lib/parari/ssot-v2/panelStyle";
import type {
  PanelBlock,
  SsotBlock,
  TextBlock,
} from "@/lib/parari/ssot-v2/panelTypes";
import { PageTocPanel } from "./PageTocPanel";
import type { PageTocEntry } from "./PageTocPanel";

export type ReaderTextBlockRenderer = (args: {
  block: TextBlock;
  text: string;
  index: number;
  tocHeadingStartIndex: number;
  tocHeadingIdPrefix: string;
}) => React.ReactNode;

type ReaderBodyPanelRendererProps = {
  bodySsot: string;
  renderTextBlock: ReaderTextBlockRenderer;
  emptyFallback?: React.ReactNode;
};

type PageTocState = {
  entries: PageTocEntry[];
  headingStartIndexByBlockId: Record<string, number>;
};

export function ReaderBodyPanelRenderer({
  bodySsot,
  renderTextBlock,
  emptyFallback = null,
}: ReaderBodyPanelRendererProps) {
  const instanceId = React.useId();
  const tocHeadingIdPrefix = `parari-page-heading-${instanceId}`;
  const blocks = React.useMemo(() => {
    return parseBlocks(normalizeReaderTocTags(bodySsot));
  }, [bodySsot]);

  const meaningfulBlocks = React.useMemo(() => {
    return blocks.filter((block) => {
      if (block.kind === "panel") {
        return true;
      }

      return String(block.raw ?? "").trim().length > 0;
    });
  }, [blocks]);

  const tocState = React.useMemo(() => {
    return createPageTocState(meaningfulBlocks, tocHeadingIdPrefix);
  }, [meaningfulBlocks, tocHeadingIdPrefix]);

  if (meaningfulBlocks.length === 0) {
    return emptyFallback ? <>{emptyFallback}</> : null;
  }

  return (
    <div>
      {meaningfulBlocks.map((block, index) => (
        <BlockView
          key={block.id}
          block={block}
          index={index}
          renderTextBlock={renderTextBlock}
          tocEntries={tocState.entries}
          headingStartIndexByBlockId={tocState.headingStartIndexByBlockId}
          tocHeadingIdPrefix={tocHeadingIdPrefix}
        />
      ))}
    </div>
  );
}

function BlockView({
  block,
  index,
  renderTextBlock,
  tocEntries,
  headingStartIndexByBlockId,
  tocHeadingIdPrefix,
}: {
  block: SsotBlock;
  index: number;
  renderTextBlock: ReaderTextBlockRenderer;
  tocEntries: PageTocEntry[];
  headingStartIndexByBlockId: Record<string, number>;
  tocHeadingIdPrefix: string;
}) {
  if (block.kind === "text") {
    return (
      <TextBlockView
        block={block}
        index={index}
        renderTextBlock={renderTextBlock}
        tocHeadingStartIndex={headingStartIndexByBlockId[block.id] ?? 0}
        tocHeadingIdPrefix={tocHeadingIdPrefix}
      />
    );
  }

  return (
    <PanelBlockView
      block={block}
      tocEntries={tocEntries}
      renderTextBlock={renderTextBlock}
    />
  );
}

function TextBlockView({
  block,
  index,
  renderTextBlock,
  tocHeadingStartIndex,
  tocHeadingIdPrefix,
}: {
  block: TextBlock;
  index: number;
  renderTextBlock: ReaderTextBlockRenderer;
  tocHeadingStartIndex: number;
  tocHeadingIdPrefix: string;
}) {
  const text = String(block.raw ?? "");

  if (text.trim().length === 0) {
    return null;
  }

  const panelStyle = resolvePanelVisualStyle("TEXT", block.attrs);

  return (
    <PanelFrame style={panelStyle} defaultWidth="text">
      {renderTextBlock({
        block,
        text,
        index,
        tocHeadingStartIndex,
        tocHeadingIdPrefix,
      })}
    </PanelFrame>
  );
}

function PanelBlockView({
  block,
  tocEntries,
  renderTextBlock,
}: {
  block: PanelBlock;
  tocEntries: PageTocEntry[];
  renderTextBlock: ReaderTextBlockRenderer;
}) {
  const gap = resolvePanelGap(block);
  const panelStyle = resolvePanelVisualStyle(block.tag, block.attrs, block.variant);
  const defaultWidth = panelFrameDefaultWidthForBlock(block);
  const contentRaw = stripPanelVisualStyleFromRaw(block.raw);
  const contentBlock: PanelBlock = {
    ...block,
    raw: contentRaw,
    attrs: stripPanelStyleAttrs(block.attrs),
  };

  if (isTocBlock(block)) {
    if (tocEntries.length === 0) {
      return null;
    }

    return (
      <PanelFrame gap={gap} style={panelStyle} defaultWidth="panel">
        <PageTocPanel entries={tocEntries} />
      </PanelFrame>
    );
  }

  const definition = getPanelDefinition(block.tag);
  const Renderer = definition.Renderer;

  if (!Renderer) {
    return (
      <PanelFrame gap={gap} style={panelStyle} defaultWidth={defaultWidth}>
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-500">
          [{block.tag}] は表示用Rendererがまだありません。
        </div>
      </PanelFrame>
    );
  }

  const data = definition.parse(contentRaw, contentBlock);

  return (
    <PanelFrame gap={gap} style={panelStyle} defaultWidth={defaultWidth}>
      <Renderer
        block={block}
        data={data}
        renderNestedPanelViewer={(nestedSsot) => (
          <ReaderBodyPanelRenderer
            bodySsot={nestedSsot}
            renderTextBlock={renderTextBlock}
            emptyFallback={null}
          />
        )}
      />
    </PanelFrame>
  );
}

function panelFrameDefaultWidthForBlock(
  block: PanelBlock,
): "text" | "panel" | "full" {
  const tag = String(block.tag ?? "").trim().toUpperCase();

  if (tag === "NOTICE" || tag === "PAGE" || tag === "PAGEINFO") {
    return "text";
  }

  if (tag === "IMAGE" || tag === "CAROUSEL") {
    return "full";
  }

  return "panel";
}

function isTocBlock(block: PanelBlock): boolean {
  return String(block.tag ?? "").trim().toUpperCase() === "TOC";
}

function createPageTocState(blocks: SsotBlock[], headingIdPrefix: string): PageTocState {
  const entries: PageTocEntry[] = [];
  const headingStartIndexByBlockId: Record<string, number> = {};

  blocks.forEach((block) => {
    if (block.kind !== "text") {
      return;
    }

    headingStartIndexByBlockId[block.id] = entries.length;

    const headings = extractTextBlockHeadings(String(block.raw ?? ""));

    headings.forEach((heading) => {
      entries.push({
        id: `${headingIdPrefix}-${entries.length}`,
        level: heading.level,
        title: heading.title,
      });
    });
  });

  return {
    entries,
    headingStartIndexByBlockId,
  };
}

