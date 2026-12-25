// src/lib/parari/book/pageRefs.ts
// 2026-10-30 JST
// PART: Keep authoring preferences with reference BOOK settings.
import { readPanelSet, writePanelSet, type PanelSet } from "@/lib/parari/authoring/panelSets";

export type BookPageRef = {
  id: string;
};

export type BookChapterRef = {
  id: string;
  title: string;
};

export type BookOutlineEntry =
  | { kind: "page"; id: string }
  | { kind: "chapter"; id: string; title: string };

export type BookSettings = {
  authoringSet?: PanelSet;
  subtitle: string;
  author: string;
  coverImage: string;
  cover: boolean;
  titlePage: boolean;
  toc: boolean;
  readingMode: "paged" | "scroll";
};

export const DEFAULT_BOOK_SETTINGS: BookSettings = {
  subtitle: "",
  author: "",
  coverImage: "",
  cover: true,
  titlePage: true,
  toc: true,
  readingMode: "paged",
};

const PAGE_REF_RE =
  /^\s*\[PAGE_REF\s+id=([^\]\s]+)\]\s*$/i;

const CHAPTER_REF_RE =
  /^\s*\[BOOK_CHAPTER\s+id=([^\]\s]+)\]\s*(.*)$/i;

export function parseBookPageRefs(ssot: string): BookPageRef[] {
  return parseBookOutline(ssot)
    .filter(
      (
        entry,
      ): entry is Extract<
        BookOutlineEntry,
        { kind: "page" }
      > => entry.kind === "page",
    )
    .map((entry) => ({ id: entry.id }));
}

export function parseBookOutline(
  ssot: string,
): BookOutlineEntry[] {
  const entries: BookOutlineEntry[] = [];

  for (
    const line of String(ssot ?? "")
      .replace(/\r\n/g, "\n")
      .split("\n")
  ) {
    const pageMatch = line.match(PAGE_REF_RE);

    if (pageMatch) {
      const id = String(
        pageMatch[1] ?? "",
      ).trim();

      if (id) {
        entries.push({
          kind: "page",
          id,
        });
      }

      continue;
    }

    const chapterMatch =
      line.match(CHAPTER_REF_RE);

    if (chapterMatch) {
      const id = String(
        chapterMatch[1] ?? "",
      ).trim();
      const title =
        String(
          chapterMatch[2] ?? "",
        ).trim() || "新しい章";

      if (id) {
        entries.push({
          kind: "chapter",
          id,
          title,
        });
      }
    }
  }

  return entries;
}

export function parseBookSettings(
  ssot: string,
): BookSettings {
  const source = String(ssot ?? "")
    .replace(/\r\n/g, "\n");

  return {
    authoringSet: readPanelSet(ssot),
    subtitle: getBookMeta(
      source,
      "subtitle",
      "",
    ),
    author: getBookMeta(
      source,
      "author",
      "",
    ),
    coverImage: getBookMeta(
      source,
      "coverImage",
      "",
    ),
    cover: getBookMetaBoolean(
      source,
      "cover",
      true,
    ),
    titlePage: getBookMetaBoolean(
      source,
      "titlePage",
      true,
    ),
    toc: getBookMetaBoolean(
      source,
      "toc",
      true,
    ),
    readingMode:
      getBookMeta(
        source,
        "defaultReadingMode",
        "paged",
      )
        .trim()
        .toLowerCase() === "scroll"
        ? "scroll"
        : "paged",
  };
}

export function hasBookPageRefs(
  ssot: string,
): boolean {
  return parseBookPageRefs(ssot).length > 0;
}

export function hasEmbeddedBookPages(
  ssot: string,
): boolean {
  return String(ssot ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .some((line) =>
      /^\s*\[(PAGE|PAGEINFO)(?::[^\]]+)?(?:\s+[^\]]+)?\]/i.test(
        line,
      ),
    );
}

export function isBookSsot(
  ssot: string,
): boolean {
  return /^\s*\[(BOOK|BOOKINFO)\b/i.test(
    String(ssot ?? ""),
  );
}

/**
 * PAGE編集画面で追加したBOOKINFOがPAGEより前にある作品を判定する。
 * 初期挿入形と、今後の明示マーカーを認識して旧BOOK編集画面への
 * 誤振り分けを防ぐ。
 */
export function isWritingPageWithBookInfo(ssot: string): boolean {
  const lines = String(ssot ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  if (!/^\s*\[(BOOK|BOOKINFO)\b/i.test(lines[0] ?? "")) {
    return false;
  }

  const pageIndex = lines.findIndex((line, index) =>
    index > 0 && /^\s*\[(PAGE|PAGEINFO)\b/i.test(line),
  );
  if (pageIndex < 0) {
    return false;
  }

  const headerLines = lines
    .slice(1, pageIndex)
    .map((line) => line.trim())
    .filter(Boolean);

  if (headerLines.some((line) => /^workType\s*:\s*page\s*$/i.test(line))) {
    return true;
  }

  const fields = headerLines.map((line) => {
    const match = line.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    return match
      ? { key: match[1].toLowerCase(), value: match[2].trim() }
      : null;
  });

  return (
    fields.length === 3 &&
    fields.every(Boolean) &&
    fields[0]?.key === "title" &&
    fields[1]?.key === "subtitle" &&
    fields[2]?.key === "author" &&
    fields.every((field) => field?.value === "")
  );
}

/**
 * Canonical work title for a BOOK, scoped to its opening metadata only.
 * undefined means this is not a BOOK (including PAGE with BOOKINFO).
 * An empty string means a legacy BOOK has no explicit title.
 */
export function readBookWorkTitle(ssot: string | null | undefined): string | undefined {
  const source = String(ssot ?? "").trimStart();
  if (!isBookSsot(source) || isWritingPageWithBookInfo(source)) {
    return undefined;
  }

  const [header, ...lines] = source.split(/\r?\n/);
  const headerTitle = header.match(/^\[(?:BOOK|BOOKINFO)(?:[^\]]*)\][ \t]*(.*)$/i)?.[1]?.trim() ?? "";

  for (const line of lines) {
    // Stop at the next panel, including styled PAGEs and reference entries.
    if (/^\s*\[[A-Za-z][A-Za-z0-9_]*\b[^\]]*\]/.test(line)) break;
    const title = line.match(/^[ \t]*title[ \t]*:[ \t]*(.*)$/i)?.[1]?.trim();
    if (title) return title;
  }

  return headerTitle;
}

export function isReferenceBookSsot(
  ssot: string,
): boolean {
  if (!isBookSsot(ssot) || hasEmbeddedBookPages(ssot)) {
    return false;
  }

  // 2026-11-09 JST — PART: Keep inline legacy manuscripts in the panel editor.
  // A reference BOOK contains only header fields and outline entries, even when empty.
  const [, ...lines] = ssot.trimStart().split(/\r?\n/);
  return lines.every(
    (line) =>
      !line.trim() ||
      PAGE_REF_RE.test(line) ||
      CHAPTER_REF_RE.test(line) ||
      /^\s*[A-Za-z][A-Za-z0-9_]*\s*:/.test(line),
  );
}

export function isLegacyBookSsot(ssot: string): boolean {
  return (
    isBookSsot(ssot) &&
    !isReferenceBookSsot(ssot) &&
    !isWritingPageWithBookInfo(ssot)
  );
}

export function replaceBookPageRefs(
  ssot: string,
  pageIds: string[],
): string {
  const existingChapters =
    parseBookOutline(ssot).filter(
      (
        entry,
      ): entry is Extract<
        BookOutlineEntry,
        { kind: "chapter" }
      > => entry.kind === "chapter",
    );

  return replaceBookOutline(ssot, [
    ...existingChapters,
    ...pageIds
      .map((id) =>
        String(id ?? "").trim(),
      )
      .filter(Boolean)
      .map((id) => ({
        kind: "page" as const,
        id,
      })),
  ]);
}

export function replaceBookOutline(
  ssot: string,
  outline: BookOutlineEntry[],
): string {
  const normalized = String(
    ssot ?? "",
  ).replace(/\r\n/g, "\n");

  const lines = normalized
    .split("\n")
    .filter(
      (line) =>
        !PAGE_REF_RE.test(line) &&
        !CHAPTER_REF_RE.test(line),
    );

  while (
    lines.length > 0 &&
    lines[lines.length - 1].trim() === ""
  ) {
    lines.pop();
  }

  const outlineLines =
    outline.flatMap((entry) => {
      if (entry.kind === "page") {
        const id = String(
          entry.id ?? "",
        ).trim();

        return id
          ? [`[PAGE_REF id=${id}]`]
          : [];
      }

      const id = String(
        entry.id ?? "",
      ).trim();
      const title =
        String(
          entry.title ?? "",
        )
          .replace(/\r?\n/g, " ")
          .trim() || "新しい章";

      return id
        ? [
            `[BOOK_CHAPTER id=${id}] ${title}`,
          ]
        : [];
    });

  return outlineLines.length > 0
    ? [
        ...lines,
        "",
        ...outlineLines,
        "",
      ].join("\n")
    : [...lines, ""].join("\n");
}

export function resolveBookPageRefs(
  ssot: string,
  pageContentById: Map<
    string,
    string
  >,
  options: { forInspection?: boolean } = {},
): string {
  const normalized = String(
    ssot ?? "",
  ).replace(/\r\n/g, "\n");

  const output: string[] = [];

  for (
    const line of normalized.split("\n")
  ) {
    const chapterMatch =
      line.match(CHAPTER_REF_RE);

    if (chapterMatch) {
      const id = String(
        chapterMatch[1] ?? "",
      ).trim();
      const title =
        String(
          chapterMatch[2] ?? "",
        ).trim() || "新しい章";

      output.push("");
      output.push("[CHAPTER]");
      output.push(`id: ${id}`);
      output.push(
        `title: ${title}`,
      );
      output.push(
        "showInToc: true",
      );
      output.push("");
      continue;
    }

    const pageMatch =
      line.match(PAGE_REF_RE);

    if (!pageMatch) {
      output.push(line);
      continue;
    }

    const id = String(
      pageMatch[1] ?? "",
    ).trim();

    const pageContent =
      pageContentById.get(id);

    if (options.forInspection) {
      output.push("", pageContent ?? `【参照先PAGEが見つかりません: ${id}】`, "");
      continue;
    }

    if (!pageContent) {
      continue;
    }

    output.push("");
    output.push(
      pageContent.trim(),
    );
    output.push("");
  }

  if (options.forInspection) {
    return output.join("\n");
  }

  return (
    output
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd() + "\n"
  );
}

export function updateBookTitle(
  ssot: string,
  title: string,
): string {
  const safeTitle = String(
    title ?? "",
  )
    .replace(/\r?\n/g, " ")
    .trim();

  return setBookMeta(
    ssot,
    "title",
    safeTitle,
  );
}

export function updateBookSettings(
  ssot: string,
  settings: BookSettings,
): string {
  let next = String(ssot ?? "");

  next = setBookMeta(
    next,
    "subtitle",
    settings.subtitle,
  );
  next = setBookMeta(
    next,
    "author",
    settings.author,
  );
  next = setBookMeta(
    next,
    "coverImage",
    settings.coverImage,
  );
  next = setBookMeta(
    next,
    "cover",
    settings.cover
      ? "true"
      : "false",
  );
  next = setBookMeta(
    next,
    "titlePage",
    settings.titlePage
      ? "true"
      : "false",
  );
  next = setBookMeta(
    next,
    "toc",
    settings.toc
      ? "true"
      : "false",
  );
  next = setBookMeta(
    next,
    "defaultReadingMode",
    settings.readingMode,
  );
  next = setBookMeta(
    next,
    "renderMode",
    settings.readingMode === "scroll"
      ? "scroll"
      : "page",
  );
  next = setBookMeta(
    next,
    "physicalPagination",
    settings.readingMode === "paged"
      ? "true"
      : "false",
  );

  return settings.authoringSet ? writePanelSet(next, settings.authoringSet) : next;
}

function getBookMeta(
  ssot: string,
  key: string,
  fallback: string,
): string {
  const match = String(
    ssot ?? "",
  ).match(
    new RegExp(
      `^\\s*${escapeRegExp(
        key,
      )}\\s*:\\s*(.*?)\\s*$`,
      "im",
    ),
  );

  return (
    match?.[1]?.trim() ??
    fallback
  );
}

function getBookMetaBoolean(
  ssot: string,
  key: string,
  fallback: boolean,
): boolean {
  const value = getBookMeta(
    ssot,
    key,
    "",
  );

  if (!value) {
    return fallback;
  }

  const normalized =
    value.trim().toLowerCase();

  if (
    ["true", "1", "yes", "on"].includes(
      normalized,
    )
  ) {
    return true;
  }

  if (
    ["false", "0", "no", "off"].includes(
      normalized,
    )
  ) {
    return false;
  }

  return fallback;
}

function setBookMeta(
  ssot: string,
  key: string,
  value: string,
): string {
  const safeValue = String(
    value ?? "",
  )
    .replace(/\r?\n/g, " ")
    .trim();

  const pattern = new RegExp(
    `^(\\s*)${escapeRegExp(
      key,
    )}\\s*:\\s*.*$`,
    "im",
  );

  if (pattern.test(ssot)) {
    return ssot.replace(
      pattern,
      (
        _,
        indent: string,
      ) =>
        `${indent}${key}: ${safeValue}`,
    );
  }

  const lines = String(
    ssot ?? "",
  )
    .replace(/\r\n/g, "\n")
    .split("\n");

  const bookIndex =
    lines.findIndex((line) =>
      /^\s*\[(BOOK|BOOKINFO)\b/i.test(
        line,
      ),
    );

  if (bookIndex >= 0) {
    lines.splice(
      bookIndex + 1,
      0,
      `${key}: ${safeValue}`,
    );

    return lines.join("\n");
  }

  return ssot;
}

function escapeRegExp(
  value: string,
): string {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
}
