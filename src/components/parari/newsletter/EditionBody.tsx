"use client";
import { ViewerTextBlock } from "@/components/parari/viewer-v2/ViewerTextBlock";
import { extractTextBlockHeadings } from "@/lib/parari/reader/readerToc";
export function EditionBody({
  text,
  toc = extractTextBlockHeadings(text ?? ""),
}: {
  text?: string;
  toc?: { title: string; level: number }[];
}) {
  return (
    <>
      {toc.length > 0 && (
        <nav aria-label="目次" className="my-7 border-y border-slate-200 py-5">
          <h3 className="mb-3 text-xs font-bold tracking-[.2em] text-blue-900">
            CONTENTS　目次
          </h3>
          {toc.map((h, index) => (
            <a
              key={index}
              className={
                "block break-words py-1 hover:underline " +
                (h.level === 3 ? "ml-6 text-sm" : "font-semibold")
              }
              href={text ? "#issue-heading-" + index : "#subscribe"}
            >
              {h.title}
            </a>
          ))}
        </nav>
      )}
      {text && (
        <ViewerTextBlock
          text={text}
          headingIdPrefix="issue-heading"
          headingStartIndex={0}
          className="whitespace-pre-wrap break-words leading-8"
        />
      )}
    </>
  );
}
