import { extractTextBlockHeadings } from "../reader/readerToc";
import { parseBlocks } from "../ssot-v2/parseBlocks";

// 2026-12-13 JST — NEWSLETTER only. PAGE and legacy editions keep their grammar.
export const zones = [
  "above",
  "top",
  "middle",
  "bottom",
  "below",
  "hidden",
] as const;
type Zone = (typeof zones)[number];
export const placements = ["title", "issue", "feature", "publisher"] as const;
export const articleStyles = [
  "plain",
  "after",
  "before",
  "over",
  "lead",
] as const;
export type CoverKey = (typeof placements)[number];
export type LetterStyle = {
  align: "left" | "center" | "right";
  size: number;
  serif: boolean;
  bold: boolean;
  shadow: boolean;
  ink: string;
  paper: string;
  opacity: number;
};
export const tocStyles = [
  "simple",
  "gray",
  "ruled",
  "number",
  "color",
  "thumbnail",
] as const;
export type TocStyle = (typeof tocStyles)[number];
export const coverIds = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "09",
  "10",
  "12",
] as const;
export const frames = ["wide", "inset", "square", "arch"] as const;
export type CoverId = (typeof coverIds)[number];
export type Frame = (typeof frames)[number];
export type CoverDesign = Record<(typeof placements)[number], Zone> & {
  preset?: CoverId;
  frame?: Frame;
  tocStyle?: TocStyle;
  tocTitle?: string;
  coverTheme?: number;
  theme?: number;
  article: (typeof articleStyles)[number];
  order?: CoverKey[];
  lettering?: Partial<Record<CoverKey, LetterStyle>>;
};
export const standard: CoverDesign = {
  title: "top",
  issue: "top",
  feature: "below",
  publisher: "below",
  article: "after",
};
function designOf(value: CoverDesign): CoverDesign {
  if (
    !value ||
    !articleStyles.includes(value.article) ||
    placements.some((k) => !zones.includes(value[k]))
  )
    throw new Invalid();
  const { title, issue, feature, publisher, article } = value;
  const design: CoverDesign = { title, issue, feature, publisher, article };
  if (value.preset !== undefined) {
    if (!coverIds.includes(value.preset) || !frames.includes(value.frame))
      throw new Invalid();
    design.preset = value.preset;
    design.frame = value.frame;
  } else if (value.frame !== undefined) throw new Invalid();
  if (value.tocStyle !== undefined) {
    if (!tocStyles.includes(value.tocStyle)) throw new Invalid();
    design.tocStyle = value.tocStyle;
  }
  if (value.tocTitle !== undefined) {
    if (
      typeof value.tocTitle !== "string" ||
      value.tocTitle.length > 60 ||
      /[\r\n]/.test(value.tocTitle)
    )
      throw new Invalid();
    design.tocTitle = value.tocTitle;
  }
  if (value.coverTheme !== undefined) {
    if (
      !Number.isInteger(value.coverTheme) ||
      value.coverTheme < 0 ||
      value.coverTheme > 7
    )
      throw new Invalid();
    design.coverTheme = value.coverTheme;
  }
  if (value.theme !== undefined) {
    if (!Number.isInteger(value.theme) || value.theme < 0 || value.theme > 7)
      throw new Invalid();
    design.theme = value.theme;
  }
  if (value.order !== undefined) {
    if (
      !Array.isArray(value.order) ||
      value.order.length !== placements.length ||
      !placements.every((k) => value.order.includes(k))
    )
      throw new Invalid();
    design.order = value.order;
  }
  if (value.lettering !== undefined) {
    if (
      !value.lettering ||
      typeof value.lettering !== "object" ||
      Array.isArray(value.lettering)
    )
      throw new Invalid();
    design.lettering = {};
    for (const k of placements) {
      const font = value.lettering[k];
      if (!font) continue;
      const { align, size, serif, bold, shadow, ink, paper, opacity } = font;
      if (
        !["left", "center", "right"].includes(align) ||
        !Number.isInteger(size) ||
        size < 12 ||
        size > 48 ||
        !Number.isInteger(opacity) ||
        opacity < 0 ||
        opacity > 100 ||
        ![ink, paper].every(
          (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c),
        ) ||
        ![serif, bold, shadow].every((b) => typeof b === "boolean")
      )
        throw new Invalid();
      design.lettering[k] = {
        align,
        size,
        serif,
        bold,
        shadow,
        ink,
        paper,
        opacity,
      };
    }
  }
  return design;
}
export type Draft = {
  title: string;
  author: string;
  cover: string;
  body: string;
  ack: boolean;
  panels?: Panel[];
  design?: CoverDesign;
  customerTitle?: string;
  customerCover?: string;
};
export const themes = [
  "BASIC",
  "LETTER",
  "MAGAZINE",
  "PHOTO",
  "REPORT",
  "INFORMATION",
  "SCHEDULE",
  "SIMPLE",
];
export const retro = (n: number) => "/newsletter/retro/" + n + ".webp";
export const isStockCover = (src: string) =>
  /^\/newsletter\/(?:(?:lake|retro|editorial|pop|classic|sketch)\/[0-7]|travel\/(?:[0-9]|1[0-9]))\.webp$/.test(
    src,
  );
export const lake = (n: number) => "/newsletter/lake/" + n + ".webp";
export function coverSrc(
  book: string,
  issue: string | undefined,
  design: number,
) {
  return issue
    ? "/api/newsletters?book=" + book + "&issue=" + issue
    : lake(design);
}
export const empty = (design: number): Draft => ({
  title: "",
  author: "",
  cover: lake(design),
  body: "",
  ack: false,
});
export class Invalid extends Error {}
const line = (s: unknown, max: number, required = false) => {
  if (
    typeof s !== "string" ||
    s.length > max ||
    /[\r\n\u0000]/.test(s) ||
    (required && !s.trim())
  )
    throw new Invalid();
  return s.trim();
};
export function newBook(input: any, audience: "general" | "customer" = "general") {
  const title = line(input.title, 100, true),
    publisher = line(input.publisher, 160, true),
    intro = line(input.intro, 300);
  if (
    !Number.isInteger(input.design) ||
    !themes[input.design] ||
    typeof input.open !== "boolean"
  )
    throw new Invalid();
  return {
    title,
    publisher,
    intro,
    design: input.design,
    open: input.open,
    source: [
      "[BOOK]",
      "title: " + title,
      "author: " + publisher,
      "subtitle: " + intro,
      "mode: newsletter",
      "newsletterMode: " + audience,
      "visibility: private",
      "toc: true",
    ].join("\n"),
  };
}
export function issueData(
  d: Draft,
  revision: number,
  publish: boolean,
  audience: "general" | "customer" = "general",
) {
  const title = line(d.title, 120, publish),
    author = line(d.author, 100),
    cover = line(d.cover, 240000);
  if (
    !isStockCover(cover) &&
    !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(cover)
  )
    throw new Invalid();
  if (
    typeof d.body !== "string" ||
    d.body.length > 20000 ||
    d.body.includes("\u0000") ||
    typeof d.ack !== "boolean" ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    throw new Invalid();
  const body = d.body.replace(/\r\n?/g, "\n");
  if (publish && !d.panels && !body.trim()) throw new Invalid();
  const header = [
    "[PAGE]",
    "title: " + title,
    "author: " + author,
    "mainImage: " + cover,
    "visibility: private",
    ...(d.design
      ? ["[COVER]", JSON.stringify(designOf(d.design)), "[/COVER]"]
      : []),
  ].join("\n");
  if (d.panels !== undefined) {
    if (body || !Array.isArray(d.panels) || d.panels.length > 100)
      throw new Invalid();
    const panels = d.panels.map(clean);
    if (panelCount(panels) > 100) throw new Invalid();
    if (panels.some((p) => p.kind === "page")) throw new Invalid();
    const all = panels.flatMap((p): Panel[] =>
      p.kind === "article" ? [p, ...p.children] : [p],
    );
    if (
      all.reduce(
        (n, p) =>
          n +
          (p.kind === "text"
            ? p.text.length
            : p.kind === "page"
              ? p.ssot.length
              : p.kind === "article"
                ? p.lead.length
                : 0),
        0,
      ) > 20000 ||
      all.reduce(
        (n, p) =>
          n +
          (p.kind === "image"
            ? 1
            : p.kind === "page"
              ? parseBlocks(p.ssot).filter(
                  (b) => b.kind === "panel" && b.tag === "IMAGE",
                ).length
              : 0),
        0,
      ) > 6
    )
      throw new Invalid();
    const general = selectPanels(panels, audience);
    if (publish && !publishable(general)) throw new Invalid();
    const custom = panels.some(
      (p) => p.kind === "headline" || p.kind === "article",
    );
    function serialize(list: Panel[]) {
      return [
        header,
        "newsletterPanels: " + (custom ? "headlines" : "text"),
        "[T]",
        ...list.map(encode),
      ].join("\n");
    }
    return {
      title,
      source: serialize(publish ? general : panels),
      ack: d.ack,
      revision,
      version: 2,
      remaining:
        publish &&
        panels.some(
          (p) =>
            (p.kind === "headline" || p.kind === "article") &&
            p.target === "customer",
        )
          ? serialize(selectPanels(panels, "customer"))
          : null,
    };
  }
  checkText(body);
  return { title, source: header + "\n[T]\n" + body, ack: d.ack, revision };
}

export type Target = "common" | "general" | "customer";
// 2026-12-14 JST: retain existing ARTICLE syntax and optional section identity on rename.
export const roles = [
  "opening",
  "article",
  "promotion",
  "afterword",
  "profile",
] as const;
export type Role = (typeof roles)[number];
export const editions = ["sample", "free", "paid"] as const;
export type Edition = (typeof editions)[number];
export type TocEntry = {
  level: number;
  title: string;
  lockedFor?: "free" | "paid";
};
export type Article = {
  editions?: Edition[];
  role?: Role;
  kind: "article";
  title: string;
  subtitle: string;
  author: string;
  category: string;
  lead: string;
  visible: boolean;
  toc: boolean;
  target: Target;
  children: Leaf[];
};
// Article content uses the PAGE editor's SSOT. Only projected data leaves the reader API.
export type PageContent =
  | { kind: "page"; ssot: string; display?: never }
  | {
      kind: "page";
      display: import("../reader/compileReaderView").SafeReaderBlock[];
      ssot?: never;
    };
export type Leaf =
  | PageContent
  | { kind: "text"; text: string }
  | { kind: "image"; src: string; alt: string }
  | { kind: "button"; label: string; url: string };
export function panelCount(panels: Panel[]) {
  return panels.reduce(
    (n, p) =>
      n +
      1 +
      (p?.kind === "article"
        ? Array.isArray(p.children)
          ? p.children.reduce(
              (total, c) =>
                total +
                (c?.kind === "page" && typeof c.ssot === "string"
                  ? Math.max(1, parseBlocks(c.ssot).length)
                  : 1),
              0,
            )
          : 101
        : 0),
    0,
  );
}
export type Panel =
  | Article
  | Leaf
  | {
      kind: "headline";
      title: string;
      author: string;
      visible: boolean;
      toc: boolean;
      target: Target;
    };

function checkText(text: string) {
  const blocks = parseBlocks("[T]\n" + text);
  if (
    blocks.some((b) => b.kind !== "text") ||
    /^\s*\[(?:T|HEADLINE|PAGE|BOOK|TOC|BUTTON|IMAGE)\b/im.test(text) ||
    /^\[PANEL\] "/m.test(text) ||
    /^\s*\[\/?(?:ARTICLE|COVER)\]/im.test(text) ||
    text.includes("\0")
  )
    throw new Invalid();
}
function clean(p: Panel): Panel {
  if (!p || typeof p !== "object") throw new Invalid();
  switch (p.kind) {
    case "article": {
      if (!Array.isArray(p.children) || p.children.length > 100)
        throw new Invalid();
      const children = p.children.map((child) => {
        if (!["image", "text", "button", "page"].includes(child?.kind))
          throw new Invalid();
        return clean(child) as Leaf;
      });
      if (
        p.editions !== undefined &&
        (!Array.isArray(p.editions) ||
          !p.editions.length ||
          p.editions.length > 3 ||
          new Set(p.editions).size !== p.editions.length ||
          !p.editions.every((e) => editions.includes(e)))
      )
        throw new Invalid();
      if (p.role !== undefined && !roles.includes(p.role)) throw new Invalid();
      const meta = clean({ ...p, kind: "headline" });
      if (meta.kind !== "headline") throw new Invalid();
      return {
        ...meta,
        ...(p.editions ? { editions: p.editions } : {}),
        ...(p.role ? { role: p.role } : {}),
        kind: "article",
        subtitle: line(p.subtitle, 160),
        category: line(p.category, 60),
        lead: line(p.lead, 600),
        children,
      };
    }
    case "text": {
      if (typeof p.text !== "string" || p.text.length > 20000)
        throw new Invalid();
      const text = p.text.replace(/\r\n?/g, "\n");
      checkText(text);
      return { kind: p.kind, text };
    }
    case "headline": {
      if (
        typeof p.visible !== "boolean" ||
        typeof p.toc !== "boolean" ||
        !["general", "customer", "common"].includes(p.target)
      )
        throw new Invalid();
      return {
        kind: p.kind,
        title: line(p.title, 120),
        author: line(p.author, 100),
        target: p.target,
        visible: p.visible,
        toc: p.toc,
      };
    }
    case "page": {
      if (
        typeof p.ssot !== "string" ||
        p.ssot.length > 20000 ||
        p.ssot.includes("\0") ||
        /^\s*\[\/?(?:PAGE|BOOK|WEB|CHAPTER|SECTION|ARTICLE|COVER|HEADLINE|VIDEO_MIXER|PAGEREF)(?:INFO)?\b/im.test(
          p.ssot,
        )
      )
        throw new Invalid();
      return { kind: "page", ssot: p.ssot };
    }
    case "button": {
      const url = line(p.url, 1500),
        label = line(p.label, 100);
      if (/[|]/.test(label + url)) throw new Invalid();
      return { kind: p.kind, label, url };
    }
    case "image": {
      const src = line(p.src, 240000);
      if (src && !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(src))
        throw new Invalid();
      return { kind: p.kind, src, alt: line(p.alt, 160) };
    }
    default:
      throw new Invalid();
  }
}
export function validLink(url: string) {
  try {
    return /^https?:\/\//i.test(url) && !!new URL(url).hostname;
  } catch {
    return false;
  }
}
export function publishable(list: Panel[]) {
  return (
    list.some((p) =>
      p.kind === "text"
        ? p.text.trim()
        : p.kind === "page"
          ? !!p.ssot?.replace(/^\[T\]|[\u200B\uFEFF]/gm, "").trim()
          : p.kind === "button" || p.kind === "image" || p.kind === "article",
    ) &&
    list.every((p) =>
      p.kind === "article"
        ? ((!p.visible && !p.toc) || !!p.title.trim()) &&
          publishable(p.children)
        : p.kind === "headline"
          ? (!p.visible && !p.toc) || !!p.title.trim()
          : p.kind === "button"
            ? !!p.label.trim() && validLink(p.url)
            : p.kind === "image"
              ? !!p.src
              : true,
    )
  );
}
export function selectPanels(list: Panel[], target: Exclude<Target, "common">) {
  let active = true;
  return list.filter((p) => {
    if (p.kind === "article")
      return p.target === "common" || p.target === target;
    if (p.kind === "headline")
      active = p.target === "common" || p.target === target;
    return active;
  });
}
function encode(p: Panel): string {
  if (p.kind === "article") {
    const { children, ...meta } = p;
    return [
      "[ARTICLE]",
      JSON.stringify(
        children.some((c) => c.kind === "page")
          ? { ...meta, pagePanels: true }
          : meta,
      ),
      ...children.map(encode),
      "[/ARTICLE]",
    ].join("\n");
  }
  switch (p.kind) {
    case "text":
      return "[T]\n" + p.text;
    case "page":
      // One escaped line keeps nested [T], [IMAGE] and carousel delimiters local.
      return "[PANEL] " + JSON.stringify(p.ssot);
    case "button":
      return "[BUTTON]" + p.label + " | " + p.url;
    case "image":
      return "[IMAGE] " + p.src + "\n[CAPTION] " + p.alt;
    case "headline":
      return "[HEADLINE] " + JSON.stringify(p);
  }
}
function decode(raw: string): Panel[] {
  // A closing marker is structural only inside a new ARTICLE.
  return raw.split(/\n(?=\[ARTICLE\]\n)/).flatMap((part): Panel[] => {
    if (!part.startsWith("[ARTICLE]\n")) return decodeLegacy(part);
    const lines = part.split("\n"),
      end = lines.indexOf("[/ARTICLE]");
    if (end < 2) throw new Invalid();
    const meta = JSON.parse(lines[1]);
    if (meta?.kind !== "article") throw new Invalid();
    const children = !meta.pagePanels
      ? decodeLegacy(lines.slice(2, end).join("\n"))
      : lines
          .slice(2, end)
          .join("\n")
          .split(/\n(?=\[PANEL\] ")/)
          .flatMap((part): Panel[] => {
            if (!part.startsWith('[PANEL] "')) return decodeLegacy(part);
            const [line, ...rest] = part.split("\n");
            return [
              clean({ kind: "page", ssot: JSON.parse(line.slice(8)) }),
              ...decodeLegacy(rest.join("\n")),
            ];
          });
    delete meta.pagePanels;
    if (children.some((c) => c.kind === "headline" || c.kind === "article"))
      throw new Invalid();
    return [
      { ...meta, children },
      ...decodeLegacy(lines.slice(end + 1).join("\n")),
    ];
  });
}
function decodeLegacy(raw: string): Panel[] {
  if (!raw) return [];
  return raw.split(/\n(?=\[(?:T\]|HEADLINE\]|BUTTON\]|IMAGE\]))/).map((x) => {
    if (x.startsWith("[T]\n")) return { kind: "text", text: x.slice(4) };
    if (x.startsWith("[HEADLINE] ")) return JSON.parse(x.slice(11));
    if (x.startsWith("[BUTTON]")) {
      const [label, url] = x.slice(8).split(" | ");
      return { kind: "button", label, url };
    }
    if (x.startsWith("[IMAGE] ")) {
      const [src, alt] = x.slice(8).split("\n[CAPTION] ");
      return { kind: "image", src, alt };
    }
    throw new Invalid();
  });
}
export function layout(
  panels: Panel[],
  custom = panels.some((p) => p.kind === "headline" || p.kind === "article"),
) {
  const toc: { level: number; title: string }[] = [];
  const blocks = panels.map((p) => {
    const start = toc.length;
    if (p.kind === "article") {
      if (p.toc) toc.push({ level: 2, title: p.title });
      return {
        ...p,
        ...(!p.visible
          ? { title: "", subtitle: "", category: "", author: "" }
          : {}),
        anchor: p.toc ? start : undefined,
      };
    }
    if (p.kind === "headline") {
      if (p.toc) toc.push({ level: 2, title: p.title });
      return {
        kind: p.kind,
        title: p.visible ? p.title : "",
        author: p.visible ? p.author : "",
        anchor: p.toc ? start : undefined,
      };
    }
    if (p.kind === "text") {
      if (!custom) toc.push(...extractTextBlockHeadings(p.text));
      return { ...p, start: custom ? undefined : start };
    }
    return p;
  });
  return { toc, blocks };
}
export type ReaderBlock = ReturnType<typeof layout>["blocks"][number];
// Always filter the destination first. The server and the author preview then
// use the same edition policy. Locked entries retain only their public title.
export function editionView(
  panels: Panel[],
  edition: Edition | "editor",
  publicBody: boolean,
  latest: boolean,
  custom?: boolean,
) {
  const full = layout(panels, custom);
  const offer = panels.some(
    (p) =>
      p.kind === "article" &&
      p.editions?.includes("paid") &&
      !p.editions.includes("free"),
  );
  if (edition === "editor") return { ...full, offer };
  const showDefault = edition !== "sample" || publicBody;
  if (!panels.some((p) => p.kind === "article" && p.editions))
    return { ...full, blocks: showDefault ? full.blocks : [], offer };
  const toc: TocEntry[] = [];
  const blocks: ReaderBlock[] = [];
  for (const block of full.blocks) {
    const choices = block.kind === "article" ? block.editions : undefined;
    const visible = choices
      ? choices.includes(edition) && (edition !== "sample" || latest)
      : showDefault;
    const lockedFor = visible
      ? undefined
      : edition === "sample" && (!choices || choices.includes("free"))
        ? "free"
        : edition !== "paid" && choices?.includes("paid")
          ? "paid"
          : undefined;
    if (!visible && !lockedFor) continue;
    if (
      (block.kind === "headline" || block.kind === "article") &&
      block.anchor !== undefined
    ) {
      const item = full.toc[block.anchor];
      block.anchor = toc.length;
      toc.push(lockedFor ? { ...item, lockedFor } : item);
    }
    if (visible) blocks.push(block);
  }
  return { toc, blocks, offer };
}
export function unpack(source: string, ack = false): Draft {
  const start = source.indexOf("\n[T]\n"),
    header = source.slice(0, start).split("\n");
  const field = (name: string) =>
    header.find((s) => s.startsWith(name + ": "))?.slice(name.length + 2) || "";
  const pos = header.indexOf("[COVER]");
  const design =
    pos >= 0 && header[pos + 2] === "[/COVER]"
      ? designOf(JSON.parse(header[pos + 1]))
      : undefined;
  const panels = field("newsletterPanels")
    ? decode(start < 0 ? "" : source.slice(start + 5))
    : undefined;
  return {
    ...(design ? { design } : {}),
    ...(field("customerCover")
      ? {
          customerCover: field("customerCover"),
          customerTitle: field("customerTitle"),
        }
      : {}),
    ...(panels ? { panels } : {}),
    title: field("title"),
    author: field("author"),
    cover: field("mainImage"),
    body: panels || start < 0 ? "" : source.slice(start + 5),
    ack,
  };
}
export function projectRead(
  data: any,
  project?: typeof import("../reader/compileReaderView").compileBlocks,
  proof = false,
) {
  const { source, ...view } = data;
  if (!source) return { ...view, issue: null, toc: [] };
  const draft = unpack(source);
  if (draft.design) view.design = draft.design;
  const publisher = source.split("\n")[1];
  if (publisher?.startsWith("publisherName: "))
    view.book = { ...view.book, publisher: JSON.parse(publisher.slice(15)) };
  if (draft.panels) {
    const editor = data.owner === true || proof;
    const paid =
      data.member === true &&
      data.upgrade === "paid" &&
      data.issue?.number >= data.firstPaid;
    const tier = editor
      ? "editor"
      : paid
        ? "paid"
        : data.member === true
          ? "free"
          : "sample";
    const { toc, blocks, offer } = editionView(
      selectPanels(draft.panels, data.book?.customer ? "customer" : "general"),
      tier,
      data.allowed === true,
      data.issue?.number === data.book?.last_number && !data.book?.customer,
      source.includes("\nnewsletterPanels: headlines\n"),
    );
    if (blocks.length) {
      for (const block of blocks) {
        if (block.kind === "page") throw new Invalid();
        if (block.kind === "article")
          block.children = block.children.map((child) => {
            if (child.kind !== "page") return child;
            const display = project?.(child.ssot);
            if (!display) throw new Invalid();
            return { kind: "page", display };
          });
      }
    }
    return {
      ...view,
      toc,
      ...(offer ? { offer: true } : {}),
      ...(blocks.length ? { blocks } : {}),
      ...(data.allowed === true ? { author: draft.author } : {}),
    };
  }
  const toc = extractTextBlockHeadings(draft.body);
  return {
    ...view,
    toc,
    ...(data.allowed === true
      ? { body: draft.body, author: draft.author }
      : {}),
  };
}

export type Destination = "general" | "customer" | "both";
export function manuscript(
  d: Draft,
  revision: number,
  publish: boolean,
  destination: Destination,
  partner: string | null,
  publisher: string,
  customerPublisher?: string,
) {
  if (
    !["general", "customer", "both"].includes(destination) ||
    (!partner && destination !== "general")
  )
    throw new Invalid();
  if (!partner) return { ...issueData(d, revision, publish), publisher };
  if (!Array.isArray(d.panels)) throw new Invalid();
  const customerTitle = line(d.customerTitle ?? "", 120);
  const customerCover = d.customerCover || d.cover;
  const customerDraft = {
    ...d,
    title: customerTitle || d.title,
    cover: customerCover,
  };
  const general = issueData(d, revision, publish && destination !== "customer");
  const customer = issueData(
    customerDraft,
    revision,
    publish && destination !== "general",
    "customer",
  );
  function master(source: string, pendingTitle = customerTitle) {
    return source.replace(
      "[PAGE]\n",
      () =>
        "[PAGE]\ncustomerTitle: " +
        pendingTitle +
        "\ncustomerCover: " +
        customerCover +
        "\n",
    );
  }
  const base = { revision, version: 3, partner, ack: d.ack, publisher };
  if (!publish) return { ...base, source: master(general.source) };
  const other = destination === "customer" ? "general" : "customer";
  const retain =
    destination !== "both" &&
    (d.panels.some(
      (p) =>
        (p.kind === "headline" || p.kind === "article") && p.target === other,
    ) ||
      (destination === "general" ? !!customerTitle : !!d.title.trim()));
  return {
    ...base,
    ...(destination === "customer"
      ? {}
      : { source: general.source, title: general.title }),
    ...(destination === "general"
      ? {}
      : {
          customer: {
            source: customer.source,
            title: customer.title,
            ack: d.ack,
            publisher: customerPublisher,
          },
        }),
    remaining: retain
      ? master(
          issueData(
            {
              ...d,
              title: destination === "general" ? "" : d.title,
              panels: selectPanels(d.panels, other),
            },
            revision,
            false,
          ).source,
          destination === "general" ? customerTitle || d.title.trim() : "",
        )
      : null,
  };
}
export function inviteList(raw: string) {
  if (typeof raw !== "string" || raw.length > 30000) throw new Invalid();
  const all = raw
    .toLowerCase()
    .split(/[\s,;、]+/)
    .filter(Boolean);
  const emails = [...new Set(all)];
  const invalid = emails.filter(
    (e) => e.length > 254 || !/^([^@\s]+)@([^@\s]+)\.([^@\s]+)$/.test(e),
  );
  return { emails, invalid, duplicates: all.length - emails.length };
}
