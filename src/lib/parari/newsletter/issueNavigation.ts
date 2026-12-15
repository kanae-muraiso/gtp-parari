// 2026-12-15 JST | Keep writing a PAGE separate from managing its BOOK.
import { readBookPurpose } from "../book/mode";
import { parseBookPageRefs } from "../book/pageRefs";
import { field } from "./manual";
import { structuredIssue } from "./issueHeader";

export function writingHref(pageId: string) {
  return "/writing/" + encodeURIComponent(pageId);
}

export function issueParent(source: string) {
  return structuredIssue(source) ? field(source, "originBookId") : "";
}

export function issueContext(book: {id: string; title: string | null; content: string | null}, pageId: string) {
  const source = book.content ?? "";
  if (readBookPurpose(source).mode !== "newsletter") return null;
  const index = parseBookPageRefs(source).findIndex(page => page.id === pageId);
  if (index < 0) return null;
  return {
    pageId,
    title: field(source,"title") || book.title || "",
    publisher: field(source,"publisher") || field(source,"author"),
    number: index + 1,
    manage: "/editor/book/" + encodeURIComponent(book.id) + "?page=" + encodeURIComponent(pageId),
  };
}
