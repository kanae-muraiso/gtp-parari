// apps/tools/parari/src/components/parari/reader/SsotBlockRenderer.tsx
// 2026-06-21 15:35 JST
// SSOTブロック表示レンダラー v0.1
// parseSsotBlocks の結果を、リッチUIまたは通常表示で描画する

"use client";

import { useId, useState } from "react";
import {
  parseSsotBlocks,
  type SsotBlock,
  type SsotVariant,
} from "@/lib/parari/parseSsotBlocks";
import RichTextRenderer from "@/components/parari/richText/RichTextRenderer";
import { projectLegacyUiBlock, type LegacyUiDisplayBlock } from "@/lib/parari/reader/legacyUiDisplay";
import type { RichDocument, RichTextTheme } from "@/lib/parari/richText/types";
import { buildListTree, type ListTreeNode } from "@/components/parari/panels/list/listHierarchy";
import { listFontSize, listSpacingClass, normalizeListDesign, type ListDesign } from "@/components/parari/panels/list/listDesign";
import { normalizeNoticeDesign, noticeFontSize, noticeTitleStyle } from "@/components/parari/panels/notice/noticeDesign";
import { accordionTitleStyle, normalizeAccordionDesign } from "@/components/parari/panels/accordion/accordionDesign";
import { linkItemClass, linksGroupClass, linksItemStyle, normalizeLinksDesign, safeLinksUrl } from "@/components/parari/panels/links/linksDesign";
import { NoticeIcon } from "@/components/parari/panels/notice/NoticeIcon";
import type { ListMarker } from "@/components/parari/panels/list/listMarker";

type SsotBlockRendererProps = {
  text: string;

  /**
   * true ならリッチUI表示。
   * false なら無料作者向けの展開済み通常表示。
   */
  rich?: boolean;
};

export const variantClasses: Record<
  SsotVariant,
  {
    border: string;
    bg: string;
    text: string;
    softBg: string;
    button: string;
    buttonOutline: string;
  }
> = {
  primary: {
    border: "border-blue-200 parari-tone-border-blue-200",
    bg: "bg-blue-50 parari-tone-bg-blue-50",
    text: "text-blue-800 parari-tone-text-blue-800",
    softBg: "bg-blue-50 parari-tone-bg-blue-50",
    button: "bg-blue-600 parari-tone-bg-blue-600 text-white hover:bg-blue-700 parari-tone-hover-bg-blue-700",
    buttonOutline:
      "border border-blue-300 parari-tone-border-blue-300 bg-white text-blue-700 parari-tone-text-blue-700 hover:bg-blue-50 parari-tone-hover-bg-blue-50",
  },
  secondary: {
    border: "border-neutral-200 parari-tone-border-neutral-200",
    bg: "bg-neutral-50 parari-tone-bg-neutral-50",
    text: "text-neutral-700",
    softBg: "bg-neutral-50 parari-tone-bg-neutral-50",
    button: "bg-neutral-600 parari-tone-bg-neutral-600 text-white hover:bg-neutral-700 parari-tone-hover-bg-neutral-700",
    buttonOutline:
      "border border-neutral-300 parari-tone-border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 parari-tone-hover-bg-neutral-50",
  },
  success: {
    border: "border-green-200 parari-tone-border-green-200",
    bg: "bg-green-50 parari-tone-bg-green-50",
    text: "text-green-800 parari-tone-text-green-800",
    softBg: "bg-green-50 parari-tone-bg-green-50",
    button: "bg-green-600 parari-tone-bg-green-600 text-white hover:bg-green-700 parari-tone-hover-bg-green-700",
    buttonOutline:
      "border border-green-300 parari-tone-border-green-300 bg-white text-green-700 parari-tone-text-green-700 hover:bg-green-50 parari-tone-hover-bg-green-50",
  },
  danger: {
    border: "border-red-200 parari-tone-border-red-200",
    bg: "bg-red-50 parari-tone-bg-red-50",
    text: "text-red-800 parari-tone-text-red-800",
    softBg: "bg-red-50 parari-tone-bg-red-50",
    button: "bg-red-600 parari-tone-bg-red-600 text-white hover:bg-red-700 parari-tone-hover-bg-red-700",
    buttonOutline:
      "border border-red-300 parari-tone-border-red-300 bg-white text-red-700 parari-tone-text-red-700 hover:bg-red-50 parari-tone-hover-bg-red-50",
  },
  warning: {
    border: "border-yellow-200 parari-tone-border-yellow-200",
    bg: "bg-yellow-50 parari-tone-bg-yellow-50",
    text: "text-yellow-900 parari-tone-text-yellow-900",
    softBg: "bg-yellow-50 parari-tone-bg-yellow-50",
    button: "bg-yellow-400 parari-tone-bg-yellow-400 text-yellow-950 parari-tone-text-yellow-950 hover:bg-yellow-500 parari-tone-hover-bg-yellow-500",
    buttonOutline:
      "border border-yellow-300 parari-tone-border-yellow-300 bg-white text-yellow-800 parari-tone-text-yellow-800 hover:bg-yellow-50 parari-tone-hover-bg-yellow-50",
  },
  info: {
    border: "border-cyan-200 parari-tone-border-cyan-200",
    bg: "bg-cyan-50 parari-tone-bg-cyan-50",
    text: "text-cyan-800 parari-tone-text-cyan-800",
    softBg: "bg-cyan-50 parari-tone-bg-cyan-50",
    button: "bg-cyan-500 parari-tone-bg-cyan-500 text-white hover:bg-cyan-600 parari-tone-hover-bg-cyan-600",
    buttonOutline:
      "border border-cyan-300 parari-tone-border-cyan-300 bg-white text-cyan-700 parari-tone-text-cyan-700 hover:bg-cyan-50 parari-tone-hover-bg-cyan-50",
  },
  light: {
    border: "border-neutral-200 parari-tone-border-neutral-200",
    bg: "bg-white",
    text: "text-neutral-700",
    softBg: "bg-white",
    button: "bg-neutral-100 parari-tone-bg-neutral-100 text-neutral-800 hover:bg-neutral-200 parari-tone-hover-bg-neutral-200",
    buttonOutline:
      "border border-neutral-200 parari-tone-border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 parari-tone-hover-bg-neutral-50",
  },
  dark: {
    border: "border-neutral-300 parari-tone-border-neutral-300",
    bg: "bg-neutral-100 parari-tone-bg-neutral-100",
    text: "text-neutral-900",
    softBg: "bg-neutral-100 parari-tone-bg-neutral-100",
    button: "bg-neutral-900 parari-tone-bg-neutral-900 text-white hover:bg-black",
    buttonOutline:
      "border border-neutral-500 parari-tone-border-neutral-500 bg-white text-neutral-900 hover:bg-neutral-100 parari-tone-hover-bg-neutral-100",
  },
};

function TextBlock({ document }: { document: RichDocument }) {
  return (
    <div className="text-neutral-800">
      <RichTextRenderer document={document} />
    </div>
  );
}

function PlainBlock({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="my-4">
      {title ? (
        <div className="mb-2 text-sm font-semibold text-neutral-800">
          {title}
        </div>
      ) : null}

      {body ? (
        <div className="whitespace-pre-wrap text-sm leading-7 text-neutral-700">
          {body}
        </div>
      ) : null}
    </div>
  );
}

const sizedListTheme: RichTextTheme = {
  paragraphClassName: "leading-[1.9] text-neutral-900 whitespace-pre-wrap",
  chapterClassName: "pt-3 text-[1.455em] leading-[1.45] font-semibold text-neutral-900",
  subheadingClassName: "pt-3 text-[1.15em] leading-[1.55] font-semibold text-neutral-900",
};

function NestedRichList({ nodes, marker, depth = 0, design }: {
  nodes: ListTreeNode<RichDocument>[]; marker?: ListMarker; depth?: number; design?: ListDesign;
}) {
  const Tag = marker === "number" ? "ol" : "ul";
  const theme = design?.textSize ? sizedListTheme : undefined;
  const spacing = listSpacingClass(design?.spacing);
  const nestedGap = depth > 0 && design?.spacing ? (design.spacing === "compact" ? "mt-0.5" : "mt-4") : "";
  return <Tag role={marker === "number" ? undefined : "list"}
    style={depth === 0 && design?.textSize ? {fontSize: listFontSize(design.textSize, 16.5)} : undefined}
    className={[spacing, marker === "number" ? "list-decimal pl-6" : "list-none", depth > 0 && marker !== "number" ? "pl-5" : "", nestedGap].filter(Boolean).join(" ")}>
    {nodes.map((node, i) => <li key={i} className={marker === "number" ? "pl-1" : undefined}>
      {marker === "number" || marker === "none"
        ? <RichTextRenderer document={node.text} theme={theme}/>
        : <div className="flex items-start gap-2">
          <span aria-hidden="true" className={"mt-[0.55em] shrink-0 " + (theme ? "text-[0.75em]" : "text-xs")}>{marker === "check" ? "✓" : "•"}</span>
          <div className="min-w-0 flex-1"><RichTextRenderer document={node.text} theme={theme}/></div>
        </div>}
      {node.children.length > 0 && <NestedRichList nodes={node.children} marker={marker} depth={depth + 1} design={design}/>}
    </li>)}
  </Tag>;
}

function RichCard({
  title,
  hasBody,
  document,
  items,
  variant,
  role,
  marker,
  levels,
  design: rawDesign,
  noticeDesign: rawNoticeDesign,
}: Extract<LegacyUiDisplayBlock, {kind:"card"}>) {
  void variant;
  const design = role === "list" ? normalizeListDesign(rawDesign) : undefined;
  const noticeDesign = role === "notice" ? normalizeNoticeDesign(rawNoticeDesign) : undefined;

  return (
    <div>
      {title ? (
        <div className="mb-2 text-base font-semibold text-neutral-900" style={noticeDesign ? noticeTitleStyle(noticeDesign) : design?.titleSize ? {fontSize: listFontSize(design.titleSize, 16)} : undefined}>
          {noticeDesign?.icon && <span className="mr-1.5"><NoticeIcon name={noticeDesign.icon}/></span>}{title}
        </div>
      ) : null}

      {noticeDesign?.divider && title && hasBody && <hr data-notice-divider className="mb-2 border-current opacity-25"/>}
      {hasBody ? (
        role === "list" ? (levels?.some(Boolean) || design?.spacing || design?.textSize) ? (
          <NestedRichList nodes={buildListTree(items,levels)} marker={marker} design={design}/>
        ) : marker === "number" ? (
          <ol className="list-decimal space-y-2 pl-6">
            {items.map((item,index) => <li key={`list-item-${index}`} className="pl-1"><RichTextRenderer document={item} /></li>)}
          </ol>
        ) : marker === "none" ? (
          <ul role="list" className="list-none space-y-2">
            {items.map((item,index) => <li key={`list-item-${index}`}><RichTextRenderer document={item} /></li>)}
          </ul>
        ) : (
          <ul className="space-y-2">
            {items.map((item, index) => (
              <li key={`list-item-${index}`} className="flex items-start gap-2">
                <span className="mt-[0.55em] shrink-0 text-xs">{marker === "check" ? "✓" : "•"}</span>
                <div className="min-w-0 flex-1">
                  <RichTextRenderer document={item} />
                </div>
              </li>
            ))}
          </ul>
        ) : noticeDesign?.textSize ? (
          <div style={{fontSize: noticeFontSize(noticeDesign.textSize, 16.5)}}><RichTextRenderer document={document} theme={sizedListTheme}/></div>
        ) : (
          <RichTextRenderer document={document} />
        )
      ) : null}
    </div>
  );
}

function RichAccordion({
  title,
  document,
  headerVariant,
  bodyVariant,
  design: rawDesign,
}: Extract<LegacyUiDisplayBlock, {kind:"accordion"}>) {
  const design = normalizeAccordionDesign(rawDesign);
  const [open, setOpen] = useState(Boolean(design?.open));
  const bodyId = useId();

  const headerClasses = variantClasses[headerVariant];
  const bodyClasses = variantClasses[bodyVariant];

  return (
    <div className="shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? bodyId : undefined}
        onClick={() => setOpen((value) => !value)}
          className={[
            "flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold",
            headerClasses.bg,
            headerClasses.text,
          ].join(" ")}
      >
        <span className="min-w-0 flex-1 break-words" style={accordionTitleStyle(design)}>{title}</span>
        <span aria-hidden="true" className="shrink-0 text-xs">
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open ? (
        <div id={bodyId}
          className={[
            "border-t px-4 py-3 text-neutral-700",
            bodyClasses.softBg,
            bodyClasses.border,
          ].join(" ")}
        >
          {design?.textSize ? <div style={{fontSize:noticeFontSize(design.textSize,16.5)}}><RichTextRenderer document={document} theme={sizedListTheme}/></div> : <RichTextRenderer document={document} />}
        </div>
      ) : null}
    </div>
  );
}

function RichButton({
  label,
  url,
  variant,
}: {
  label: string;
  url: string;
  variant: SsotVariant;
}) {
  const classes = variantClasses[variant];

  return (
    <div className="my-4">
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className={[
          "inline-flex items-center justify-center rounded-full px-5 py-2 text-sm font-semibold shadow-sm transition",
          classes.button,
        ].join(" ")}
      >
        {label}
      </a>
    </div>
  );
}

function PlainButton({
  label,
  url,
}: {
  label: string;
  url: string;
}) {
  return (
    <div className="my-4 text-sm leading-7">
      <div className="font-semibold text-neutral-800">{label}</div>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="break-all text-blue-700 parari-tone-text-blue-700 underline"
      >
        {url}
      </a>
    </div>
  );
}

function RichLinks({items,variant,design:rawDesign}: Extract<LegacyUiDisplayBlock,{kind:"links"}>) {
  const design = normalizeLinksDesign(rawDesign);
  const classes = variantClasses[variant];
  return (
    <div className={"my-4 "+linksGroupClass(design)}>
      {items.map((item,index) => {
        const href=safeLinksUrl(item.url);
        const className=linkItemClass(design)+" "+(design?.layout==="text"?classes.text:classes.buttonOutline);
        const style=linksItemStyle(design);
        return href ? <a key={index} href={href} target={design?.target==="same"?"_self":"_blank"}
          rel="noopener noreferrer" className={className} style={style}><span className="min-w-0 break-words">{item.label}</span></a>
          : <span key={index} className={className} style={style}>{item.label}</span>;
      })}
    </div>
  );
}

function PlainLinks({
  items,
}: {
  items: { label: string; url: string }[];
}) {
  return (
    <div className="my-4 space-y-3 text-sm leading-7">
      {items.map((item, index) => (
        <div key={`${item.label}-${index}`}>
          <div className="font-semibold text-neutral-800">{item.label}</div>
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="break-all text-blue-700 parari-tone-text-blue-700 underline"
          >
            {item.url}
          </a>
        </div>
      ))}
    </div>
  );
}

function MenuPlaceholder({ rich }: { rich: boolean }) {
  if (rich) {
    return (
      <div className="my-4 rounded-2xl border border-blue-200 parari-tone-border-blue-200 bg-blue-50 parari-tone-bg-blue-50 p-4 text-sm text-blue-700 parari-tone-text-blue-700">
        MENUはBOOK表示接続時に、ページ一覧から自動生成します。
      </div>
    );
  }

  return (
    <div className="my-4 whitespace-pre-wrap text-sm leading-7 text-neutral-700">
      目次
    </div>
  );
}

// Both the original SSOT reader and public projection render the same UI.
function LegacyUiBlockView({block}: {block: LegacyUiDisplayBlock}) {
  switch (block.kind) {
    case "text": return <TextBlock document={block.document} />;
    case "card": return <RichCard {...block} />;
    case "accordion": return <RichAccordion {...block} />;
    case "links": return <RichLinks {...block} />;
  }
}

export function LegacyUiDisplay({blocks}: {blocks: LegacyUiDisplayBlock[]}) {
  return <div className="space-y-3">{blocks.map((block,index)=><LegacyUiBlockView key={index} block={block} />)}</div>;
}

function renderBlock(block: SsotBlock, index: number, rich: boolean) {
  if (block.kind === "text" || rich) {
    const projected = projectLegacyUiBlock(block);
    if (projected) return <LegacyUiBlockView key={`ui-${index}`} block={projected} />;
  }

  if (block.kind === "card") {
    return (
      <PlainBlock
        key={`card-plain-${index}`}
        title={block.title}
        body={block.body}
      />
    );
  }

  if (block.kind === "accordion") {
    return (
      <PlainBlock
        key={`accordion-plain-${index}`}
        title={block.title}
        body={block.body}
      />
    );
  }

  if (block.kind === "button") {
    if (rich) {
      return (
        <RichButton
          key={`button-${index}`}
          label={block.label}
          url={block.url}
          variant={block.variant}
        />
      );
    }

    return (
      <PlainButton
        key={`button-plain-${index}`}
        label={block.label}
        url={block.url}
      />
    );
  }

  if (block.kind === "links") {
    return (
      <PlainLinks
        key={`links-plain-${index}`}
        items={block.items}
      />
    );
  }

  if (block.kind === "menu") {
    return <MenuPlaceholder key={`menu-${index}`} rich={rich} />;
  }

  return null;
}

export function SsotBlockRenderer({
  text,
  rich = true,
}: SsotBlockRendererProps) {
  const blocks = parseSsotBlocks(text);

  return (
    <div className="space-y-3">
      {blocks.map((block, index) => renderBlock(block, index, rich))}
    </div>
  );
}
