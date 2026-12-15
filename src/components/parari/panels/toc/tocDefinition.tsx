// The existing reader TOC has no authored body. The ordinary PANEL editor
// owns style, deletion and modes; the TOC entries are derived from PAGE SSOT.
import { PageTocPanel } from "@/components/parari/reader/PageTocPanel";
import type { PanelDefinition, PanelRendererProps } from "../panelDefinitionTypes";

function TocPreview({ pageTocEntries = [] }: Pick<PanelRendererProps, "pageTocEntries">) {
  return <PageTocPanel entries={pageTocEntries} authoringPreview />;
}

export const tocDefinition: PanelDefinition<string> = {
  tag: "TOC",
  label: "TOC",
  parse: (raw) => raw,
  serialize: (raw) => raw,
  Editor: TocPreview,
  Renderer: TocPreview,
};
