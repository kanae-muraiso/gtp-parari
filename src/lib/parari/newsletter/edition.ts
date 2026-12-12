import { extractTextBlockHeadings } from "../reader/readerToc";
import { parseBlocks } from "../ssot-v2/parseBlocks";

export type Draft = {
  title: string;
  author: string;
  cover: string;
  body: string;
  ack: boolean;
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
export function newBook(input: any) {
  const title = line(input.title, 100, true),
    publisher = line(input.publisher, 100, true),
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
      "workType: book",
      "visibility: private",
      "toc: true",
    ].join("\n"),
  };
}
export function issueData(d: Draft, revision: number, publish: boolean) {
  const title = line(d.title, 120, publish),
    author = line(d.author, 100),
    cover = line(d.cover, 240000);
  if (
    !/^\/newsletter\/lake\/[0-7]\.webp$/.test(cover) &&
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
  if (publish && !body.trim()) throw new Invalid();
  const source = [
    "[PAGE]",
    "title: " + title,
    "author: " + author,
    "mainImage: " + cover,
    "visibility: private",
    "[T]",
    body,
  ].join("\n");
  // The simple editor accepts only one TEXT body. Reject pasted structural panels.
  const blocks = parseBlocks(source);
  if (
    blocks.length > 2 ||
    blocks[0]?.kind !== "panel" ||
    blocks[0].tag !== "PAGE" ||
    blocks.slice(1).some((b) => b.kind !== "text") ||
    /^\s*\[(?:T|PAGE|BOOK|TOC)\b/im.test(body)
  )
    throw new Invalid();
  return { title, source, ack: d.ack, revision };
}
export function unpack(source: string, ack = false): Draft {
  const start = source.indexOf("\n[T]\n"),
    header = source.slice(0, start).split("\n");
  const field = (name: string) =>
    header.find((s) => s.startsWith(name + ": "))?.slice(name.length + 2) || "";
  return {
    title: field("title"),
    author: field("author"),
    cover: field("mainImage"),
    body: start < 0 ? "" : source.slice(start + 5),
    ack,
  };
}
export function projectRead(data: any) {
  const { source, ...view } = data;
  if (!source) return { ...view, issue: null, toc: [] };
  const draft = unpack(source);
  const toc = extractTextBlockHeadings(draft.body);
  return {
    ...view,
    toc,
    ...(data.allowed === true
      ? { body: draft.body, author: draft.author }
      : {}),
  };
}
