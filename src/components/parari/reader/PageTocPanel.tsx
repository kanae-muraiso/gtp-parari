// src/components/parari/reader/PageTocPanel.tsx
// 2026-12-16 JST — PAGE table of contents, shared by editor and reader.
"use client";

import type { PageTocEntry } from "@/lib/parari/reader/readerToc";
import { resolveTocVariant, type TocVariant } from "@/lib/parari/reader/tocVariant";
export type { PageTocEntry } from "@/lib/parari/reader/readerToc";

type PageTocPanelProps = {
  entries: PageTocEntry[];
  variant?: string;
  /** Editing uses the same visual TOC, without links into editable TEXT. */
  authoringPreview?: boolean;
};

const frameClasses: Record<TocVariant, string> = {
  gray: "rounded-3xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700",
  simple: "text-sm",
  ruled: "text-sm",
  number: "text-sm",
  color: "rounded-2xl bg-neutral-900 parari-tone-bg-neutral-900 p-4 text-sm text-white",
  thumbnail: "text-sm",
};

export function PageTocPanel({ entries, variant, authoringPreview = false }: PageTocPanelProps) {
  if (!entries.length && !authoringPreview) return null;
  const design = resolveTocVariant(variant);
  const visualRow = design === "number" || design === "thumbnail" || design === "ruled";
  const itemClass = visualRow
    ? "flex w-full min-w-0 items-center gap-3 rounded-lg px-1 py-1.5"
    : "inline-flex rounded-lg px-1 py-0.5";
  // Align the heading with the first-level title column, including the
  // number (36px + 12px gap) and thumbnail (72px + 12px gap) designs.
  const headingInset = design === "number" ? "pl-[52px]" : design === "thumbnail" ? "pl-[88px]" : "pl-1";
  return (
    <nav aria-label="ページ内目次" data-toc-variant={design} className={frameClasses[design]}>
      <div className={`mb-3 text-sm font-bold ${headingInset}`}>
        目次
      </div>
      <ol className={design === "ruled" ? "divide-y divide-neutral-300 border-y border-neutral-300" : "space-y-1.5"}>
        {entries.map((entry, index) => {
          const no = String(index + 1).padStart(2, "0");
          const content = <>
            {design === "number" && <span aria-hidden="true" className="min-w-9 shrink-0 font-serif text-2xl italic opacity-70">{no}</span>}
            {design === "thumbnail" && (entry.thumbnail
              ? <img src={entry.thumbnail} alt="" loading="lazy" className="h-12 w-[72px] shrink-0 rounded object-cover" />
              : <span aria-hidden="true" className="grid h-12 w-[72px] shrink-0 place-items-center rounded bg-neutral-100 font-serif text-lg italic text-neutral-500">{no}</span>)}
            <span className="min-w-0 break-words">{entry.title}</span>
          </>;
          return <li key={entry.id} className={entry.level === 3 ? "ml-4 text-[13px]" : "text-sm"}>
            {authoringPreview ? <span className={itemClass}>{content}</span> : <a
              href={`#${entry.id}`}
              className={itemClass + " underline decoration-transparent underline-offset-4 transition hover:decoration-current"}
            >{content}</a>}
          </li>;
        })}
      </ol>
    </nav>
  );
}
