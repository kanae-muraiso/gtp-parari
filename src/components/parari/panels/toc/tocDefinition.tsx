// The existing reader TOC has no authored body. The ordinary PANEL editor
// owns style, deletion, modes and saves. Entries are derived from PAGE SSOT.
"use client";

import { PageTocPanel } from "@/components/parari/reader/PageTocPanel";
import { resolveTocVariant, TOC_VARIANTS, withTocVariant } from "@/lib/parari/reader/tocVariant";
import type { PanelDefinition, PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";

function TocPreview({ block, pageTocEntries = [] }: PanelRendererProps<string>) {
  return <PageTocPanel entries={pageTocEntries} variant={block.variant} authoringPreview />;
}

function TocEditor({ block, data, pageTocEntries = [], onChangeRaw }: PanelEditorProps<string>) {
  const variant = resolveTocVariant(block.variant);
  return <div>
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
      <label htmlFor={`toc-design-${block.id}`}>目次のデザイン</label>
      <select
        id={`toc-design-${block.id}`}
        value={variant}
        onChange={(event) => {
          const next = resolveTocVariant(event.target.value);
          onChangeRaw?.(withTocVariant(data, next));
        }}
        className="rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs"
      >
        {TOC_VARIANTS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </div>
    <PageTocPanel entries={pageTocEntries} variant={variant} authoringPreview />
  </div>;
}

export const tocDefinition: PanelDefinition<string> = {
  tag: "TOC",
  label: "TOC",
  parse: (raw) => raw,
  serialize: (raw) => raw,
  Editor: TocEditor,
  Renderer: TocPreview,
};
