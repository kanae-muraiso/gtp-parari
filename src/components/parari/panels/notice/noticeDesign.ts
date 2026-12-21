// 2026-12-22 JST — optional NOTICE presentation settings, validated at both boundaries.
export const NOTICE_SIZES = ["80", "100", "120", "150"] as const;
export const NOTICE_ALIGNS = ["left", "center", "right"] as const;
export const NOTICE_ICONS = ["info", "tip", "warning", "important", "reference", "check"] as const;
export type NoticeSize = Exclude<typeof NOTICE_SIZES[number], "100">;
export type NoticeAlign = Exclude<typeof NOTICE_ALIGNS[number], "left">;
export type NoticeIconName = typeof NOTICE_ICONS[number];
export type NoticeDesign = { titleSize?: NoticeSize; textSize?: NoticeSize; align?: NoticeAlign; icon?: NoticeIconName; divider?: true };

function size(value: unknown): NoticeSize | undefined {
  return value === "80" || value === "120" || value === "150" ? value : undefined;
}
export function normalizeNoticeIcon(value: unknown): NoticeIconName | undefined {
  return typeof value === "string" && (NOTICE_ICONS as readonly string[]).includes(value) ? value as NoticeIconName : undefined;
}
export function normalizeNoticeDesign(value?: NoticeDesign): NoticeDesign | undefined {
  const titleSize = size(value?.titleSize), textSize = size(value?.textSize);
  const align = value?.align === "center" || value?.align === "right" ? value.align : undefined;
  const icon = normalizeNoticeIcon(value?.icon), divider = value?.divider === true ? true : undefined;
  return titleSize || textSize || align || icon || divider
    ? { ...(titleSize ? {titleSize} : {}), ...(textSize ? {textSize} : {}), ...(align ? {align} : {}),
        ...(icon ? {icon} : {}), ...(divider ? {divider} : {}) }
    : undefined;
}
function attr(attrs: string | undefined, name: string): string | undefined {
  const matches = (attrs ?? "").split(/\s+/).filter(token => token.startsWith(name + "="));
  return matches.length === 1 ? matches[0].slice(name.length + 1) : undefined;
}
export function readNoticeDesign(attrs?: string): NoticeDesign | undefined {
  return normalizeNoticeDesign({
    titleSize: attr(attrs, "noticetitle") as NoticeSize,
    textSize: attr(attrs, "noticetext") as NoticeSize,
    align: attr(attrs, "noticealign") as NoticeAlign,
    icon: attr(attrs, "noticeicon") as NoticeIconName,
    divider: attr(attrs, "noticedivider") === "on" ? true : undefined,
  });
}
export function serializeNoticeDesign(input?: NoticeDesign): string {
  const d = normalizeNoticeDesign(input);
  return [d?.titleSize && "noticetitle=" + d.titleSize, d?.textSize && "noticetext=" + d.textSize,
    d?.align && "noticealign=" + d.align, d?.icon && "noticeicon=" + d.icon, d?.divider && "noticedivider=on"]
    .filter(Boolean).map(token => " " + token).join("");
}
export function noticeFontSize(value: unknown, base: number, unit: "px" | "em" = "px"): string | undefined {
  const valid = size(value);
  return valid ? Number((base * Number(valid) / 100).toFixed(3)) + unit : undefined;
}
export function noticeTitleStyle(design?: NoticeDesign) {
  return {
    ...(design?.titleSize ? {fontSize: noticeFontSize(design.titleSize, 16)} : {}),
    ...(design?.align ? {textAlign: design.align} : {}),
  };
}
