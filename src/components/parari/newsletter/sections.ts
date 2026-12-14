import type { Panel, Role, Article } from "@/lib/parari/newsletter/edition";
import { article } from "./paper";
export const tabs = ["表紙", "目次", "記事", "営業", "編集後記", "発行者情報"];
export const sectionTab = {
  opening: 2,
  article: 2,
  promotion: 3,
  afterword: 4,
  profile: 5,
};
export const panelName = {
  opening: "巻頭言",
  article: "ARTICLE",
  promotion: "PROMOTION",
  afterword: "AFTERWORD",
  profile: "PROFILE",
};
export function sectionOf(p: Panel): Role {
  if (p.kind !== "article") return "article";
  if (p.role) return p.role;
  if (p.title === "巻頭言" && !p.toc) return "opening";
  if (p.title === "編集後記") return "afterword";
  if (p.title === "募集のご案内" && p.children.some((c) => c.kind === "button"))
    return "promotion";
  return "article";
}
export const templates = [
  ["巻頭言", "opening"],
  ["本文のみ", "article"],
  ["画像つき", "article"],
  ["募集案内", "promotion"],
  ["購入案内", "promotion"],
  ["編集後記", "afterword"],
  ["発行者情報", "profile"],
] as const;
export function makeSection(label: string, role: Role, publisher: string) {
  const a: Article = {
    ...article(
      role === "article" ? "" : label,
      role === "profile" ? publisher : "",
      role === "article",
    ),
    role,
  };
  if (label === "画像つき")
    a.children.unshift({ kind: "image", src: "", alt: "" });
  if (role === "promotion")
    a.children.push({
      kind: "button",
      label: label === "購入案内" ? "購入する" : "申し込む",
      url: "",
    });
  return a;
}
export function insertSection(list: Panel[], a: Article) {
  const role = sectionOf(a);
  const at =
    role === "opening"
      ? 0
      : list.findIndex((p) => sectionTab[sectionOf(p)] > sectionTab[role]);
  const next = list.slice();
  next.splice(at < 0 ? list.length : at, 0, a);
  return next;
}
