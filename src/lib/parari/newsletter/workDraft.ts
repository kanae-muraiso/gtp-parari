// 2026-12-15 JST | Preserve the existing edition grammar inside a private PAGE.
import { issueData, unpack, type Draft } from "./edition";
import { field, patch, split } from "./manual";
import type { Setup } from "@/components/parari/newsletter/localDraft";

export function structuredIssue(source: string) {
  return (
    split(source).tag === "PAGE" &&
    /^newsletterPanels: (headlines|text)$/m.test(
      source.split(/\r?\n\[T\]\r?\n/, 1)[0],
    )
  );
}
export function readIssue(source: string) {
  const draft = unpack(
    source.replace(/\r\n/g, "\n"),
    field(source, "readConfirmation") === "button",
  );
  if (!draft.panels) throw Error("記事の構成を読み込めません。");
  return draft;
}
export function issuePage(draft: Draft, parent: string, original = "") {
  const source = issueData(draft, 0, false).source;
  const extra = split(original)
    .head.split(/\r?\n/)
    .filter(
      (line) =>
        line &&
        !/^\s*(title|author|mainImage|workType|originBookId|visibility|readConfirmation|newsletterPanels)\s*:/i.test(
          line,
        ),
    );
  return patch(source, {
    workType: "page",
    originBookId: parent,
    readConfirmation: draft.ack ? "button" : "open",
  }).replace("[PAGE]\n", ["[PAGE]", ...extra, ""].join("\n"));
}
export function bookSource(v: Setup) {
  const title = v.title.trim() || "新しいNEWSLETTER";
  const values = {
    mode: "newsletter",
    newsletterMode: v.audience === "both" ? "" : v.audience,
    title,
    author: v.publisher,
    publisher: v.publisher,
    organizationId: v.org,
    subtitle: v.intro,
    visibility: "private",
    cover: "false",
    titlePage: "false",
    toc: "true",
    subscription: v.fee === "later" ? "" : v.fee,
    latestCover: "true",
    frequency: v.frequency || "manual",
    ...(v.frequency === "weekly"
      ? {
          publishDay: v.publishDay || "sunday",
          publishTime: v.publishTime || "08:00",
          timezone: "Asia/Tokyo",
        }
      : {}),
  };
  return patch("[BOOK]\n", values);
}
export function nextIssue(source: string, parent: string) {
  const prev = readIssue(source);
  const panels = prev.panels!.flatMap((p) => {
    if (p.kind !== "article") return [];
    if (p.role === "profile") return [p];
    return [
      {
        ...p,
        title: (p.role ? p.role !== "article" : ["巻頭言", "編集後記"].includes(p.title)) ? p.title : "",
        subtitle: "",
        lead: "",
        children: [{ kind: "text" as const, text: "" }],
      },
    ];
  });
  return issuePage({ ...prev, title: "", panels }, parent);
}
