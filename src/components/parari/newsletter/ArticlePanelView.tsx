"use client";
import { ViewerTextBlock } from "../viewer-v2/ViewerTextBlock";
import { SafeReaderBody } from "../viewer-v2/SafeReaderBody";
import { ReaderBodyPanelRenderer } from "../reader/ReaderBodyPanelRenderer";
import type { PageContent } from "@/lib/parari/newsletter/edition";
export function ArticlePanelView({ panel }: { panel: PageContent }) {
  return panel.display ? (
    <SafeReaderBody blocks={panel.display} />
  ) : (
    <ReaderBodyPanelRenderer
      bodySsot={panel.ssot}
      renderTextBlock={({ text }) => <ViewerTextBlock text={text} />}
    />
  );
}
