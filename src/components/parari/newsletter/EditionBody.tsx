"use client";
import {
  type CoverDesign,
  type Article,
  type ReaderBlock,
  validLink,
} from "@/lib/parari/newsletter/edition";
import { ButtonPanelRenderer } from "@/components/parari/panels/button/ButtonPanelRenderer";
import { ViewerTextBlock } from "@/components/parari/viewer-v2/ViewerTextBlock";
import { extractTextBlockHeadings } from "@/lib/parari/reader/readerToc";
export function isOpening(panel?: {
  kind: string;
  title?: string;
  toc?: boolean;
}) {
  return panel?.kind === "article" && !panel.toc && panel.title === "巻頭言";
}
export function EditionBody({
  style = "after",
  text,
  blocks,
  toc = extractTextBlockHeadings(text ?? ""),
}: {
  style?: CoverDesign["article"];
  text?: string;
  blocks?: ReaderBlock[];
  toc?: { title: string; level: number }[];
}) {
  const first = blocks?.[0];
  const opening = isOpening(first) && first?.kind === "article" ? first : null;
  return (
    <>
      {opening && <ArticleBody article={opening} style={style} />}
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
      {(opening ? blocks.slice(1) : blocks)?.map((p, i) => (
        <div key={i} className="my-4 min-w-0 break-words">
          {p.kind === "article" ? (
            <section
              className="scroll-mt-20"
              id={
                p.anchor === undefined ? undefined : "issue-heading-" + p.anchor
              }
            >
              <ArticleBody article={p} style={style} />
            </section>
          ) : p.kind === "headline" ? (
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

export function ArticleBody({
  article: p,
  style,
  editTitle,
  editBody,
}: {
  editTitle?: React.ReactNode;
  editBody?: React.ReactNode;
  article: Article;
  style: CoverDesign["article"];
}) {
  const first = p.children[0];
  const hero =
    style !== "plain" && first?.kind === "image" && first.src ? first : null;
  const image = hero ? (
    <img src={hero.src} alt={hero.alt} className="w-full" />
  ) : null;
  const heading = p.visible ? (
    <div className="space-y-1">
      {p.category && <p className="text-sm font-semibold">{p.category}</p>}
      <h2 className="font-serif text-2xl font-bold">{editTitle ?? p.title}</h2>
      {p.subtitle && <p className="text-lg">{p.subtitle}</p>}
      {p.author && <p className="text-sm">{p.author}</p>}
    </div>
  ) : null;
  return (
    <div className="my-7 space-y-4 border-t pt-6 [overflow-wrap:anywhere]">
      {style === "over" && image && heading ? (
        <div className="relative isolate overflow-hidden bg-slate-800 p-6 text-white">
          <img
            className="absolute inset-0 -z-10 size-full object-cover opacity-50"
            src={hero.src}
            alt={hero.alt}
          />
          {heading}
        </div>
      ) : (
        <>
          {style === "before" && image}
          {heading}
          {(style === "after" || style === "over") && image}
        </>
      )}
      {p.lead && <p className="font-semibold leading-7">{p.lead}</p>}
      {style === "lead" && image}
      {editBody ?? (
        <EditionBody
          toc={[]}
          blocks={p.children
            .slice(hero ? 1 : 0)
            .map((c) => (c.kind === "text" ? { ...c, start: undefined } : c))}
        />
      )}
    </div>
  );
}
