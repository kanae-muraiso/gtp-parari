"use client";
import { type ReaderBlock, validLink } from "@/lib/parari/newsletter/edition";
import { ButtonPanelRenderer } from "@/components/parari/panels/button/ButtonPanelRenderer";
import { ViewerTextBlock } from "@/components/parari/viewer-v2/ViewerTextBlock";
import { extractTextBlockHeadings } from "@/lib/parari/reader/readerToc";
export function EditionBody({
  text,
  blocks,
  toc = extractTextBlockHeadings(text ?? ""),
}: {
  text?: string;
  blocks?: ReaderBlock[];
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
              href={text || blocks ? "#issue-heading-" + index : "#subscribe"}
            >
              {h.title}
            </a>
          ))}
        </nav>
      )}
      {blocks?.map((p, i) => (
        <div key={i} className="my-4 min-w-0 break-words">
          {p.kind === "headline" ? (
            <div
              className="scroll-mt-20"
              id={
                p.anchor === undefined ? undefined : "issue-heading-" + p.anchor
              }
            >
              {p.title && (
                <h2 className="mt-8 font-serif text-2xl font-bold">
                  {p.title}
                </h2>
              )}
              {p.author && (
                <p className="text-right text-sm text-slate-500">{p.author}</p>
              )}
            </div>
          ) : p.kind === "text" ? (
            <ViewerTextBlock
              text={p.text}
              headingIdPrefix="issue-heading"
              headingStartIndex={p.start}
              className="whitespace-pre-wrap break-words leading-8"
            />
          ) : p.kind === "image" ? (
            p.src && (
              <img src={p.src} alt={p.alt} className="w-full rounded-lg" />
            )
          ) : (
            validLink(p.url) && (
              <ButtonPanelRenderer
                block={{
                  id: String(i),
                  kind: "panel",
                  tag: "BUTTON",
                  raw: "",
                  start: 0,
                  end: 0,
                  implemented: true,
                }}
                data={{
                  label: p.label,
                  url: p.url,
                  align: "center",
                  variant: "primary",
                  raw: "",
                }}
              />
            )
          )}
        </div>
      ))}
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
