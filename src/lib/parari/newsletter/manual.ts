// Manual issues use only the leading BOOK/PAGE metadata. Never edit the body.
export const days = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
export function split(source: string) {
  const tag = source.match(
    /^\s*\[(BOOK|PAGE)(?:INFO)?(?::[^\]\n]+)?\][^\n]*(?:\r?\n|$)/i,
  );
  if (!tag) return { tag: "", head: "", body: source };
  const rest = source.slice(tag[0].length);
  const head =
    rest.match(/^(?:[ \t]*[\w.-]+[ \t]*:[^\n]*(?:\n|$))*/)?.[0] ?? "";
  return {
    tag: tag[1].toUpperCase(),
    head,
    body: rest.slice(head.length).trimStart(),
  };
}
export function field(source: string, key: string) {
  return (
    split(source)
      .head.split(/\r?\n/)
      .find(
        (line) =>
          line.split(":", 1)[0].trim().toLowerCase() === key.toLowerCase(),
      )
      ?.split(":")
      .slice(1)
      .join(":")
      .trim() ?? ""
  );
}
export function patch(source: string, settings: Record<string, string>) {
  const { head, tag } = split(source);
  if (!tag) return source;
  const start = source.indexOf("\n") < 0 ? source.length : source.indexOf("\n");
  const rest = source.slice(start).replace(/^[ \t]*\r?\n/, "");
  const keep = head
    .split(/\n/)
    .filter(
      (line) =>
        line &&
        !Object.keys(settings).some(
          (key) =>
            line.split(":", 1)[0].trim().toLowerCase() === key.toLowerCase(),
        ),
    );
  const lines = Object.entries(settings)
    .filter(
      ([k, v]) =>
        v || (k === "newsletterMode" && settings.mode === "newsletter"),
    )
    .map(([k, v]) => (v ? k + ": " + v.replace(/[\r\n]/g, " ") : k + ":"));
  return [
    source.slice(0, start),
    ...lines.filter((line) => /^(mode|newsletterMode):/.test(line)),
    ...keep,
    ...lines.filter((line) => !/^(mode|newsletterMode):/.test(line)),
    rest.slice(head.length),
  ].join("\n");
}
// Only an explicit mode edit replaces old flags. Ordinary saves leave legacy headers intact.
export function setNewsletterMode(
  source: string,
  value: "general" | "customer" | "" | null,
) {
  if (split(source).tag !== "BOOK") return source;
  return patch(source, {
    mode: value === null ? "" : "newsletter",
    newsletterMode: value ?? "",
    newsletter: "",
    audience: "",
    diaryMode: "",
  });
}
const offset = 9 * 3600000;
export function localDate(iso: string) {
  return new Date(Date.parse(iso) + offset).toISOString().slice(0, 16);
}
export function nextDate(
  book: string,
  page: string,
  now = Date.now(),
): string | null {
  const mode = field(page, "publishMode") || "inherit";
  if (mode === "manual") return null;
  if (mode === "scheduled") {
    const when = field(page, "publishAt");
    if (
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:00)?\+09:00$/.test(when) ||
      !Number.isFinite(Date.parse(when)) ||
      localDate(when) !== when.slice(0, 16) ||
      Date.parse(when) <= now
    )
      throw Error("今号の発行日時に未来の日時を指定してください。");
    return new Date(when).toISOString();
  }
  if (mode !== "inherit") throw Error("発行方法を選び直してください。");
  const freq = field(book, "frequency") || "manual";
  if (freq === "manual") return null;
  const day = days.indexOf(field(book, "publishDay") || "monday"),
    time = field(book, "publishTime") || "08:00";
  if (
    freq !== "weekly" ||
    day < 0 ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    !["", "Asia/Tokyo"].includes(field(book, "timezone"))
  )
    throw Error("BOOKの定期発行設定を確認してください。");
  const d = new Date(now + offset);
  d.setUTCDate(d.getUTCDate() + ((day - d.getUTCDay() + 7) % 7));
  d.setUTCHours(+time.slice(0, 2), +time.slice(3), 0, 0);
  if (d.getTime() - offset <= now) d.setUTCDate(d.getUTCDate() + 7);
  return new Date(d.getTime() - offset).toISOString();
}
export function issueDraft(source: string) {
  const { tag, body } = split(source);
  if (
    tag !== "PAGE" ||
    !body.trim() ||
    /^\s*\[\/?(?:PAGE_REF|LECTURE|PANEL|NLINDEX|ISSUEINFO|NEWSLETTERINFO|SUBSCRIPTION|UPGRADE)\b/im.test(
      body,
    ) ||
    field(source, "newsletterPanels")
  )
    throw Error("通常のPAGEの本文を使用してください。");
  const cover = field(source, "newsletterCover") || "0";
  if (!/^[0-7]$/.test(cover)) throw Error("表紙を選び直してください。");
  return {
    title: field(source, "title"),
    author: field(source, "author"),
    body: "",
    cover: "/newsletter/retro/" + cover + ".webp",
    ack: false,
    panels: [
      {
        kind: "article" as const,
        title: "",
        author: "",
        category: "",
        subtitle: "",
        lead: "",
        target: "common" as const,
        visible: false,
        toc: false,
        children: [{ kind: "page" as const, ssot: body }],
      },
    ],
  };
}
