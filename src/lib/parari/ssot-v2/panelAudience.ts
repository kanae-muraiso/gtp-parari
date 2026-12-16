// Common body-panel audience attribute. It is part of SSOT, never a second source.
// Only the server may assign a reader level. "owner" is an editing/preview privilege.
import type { SsotBlock } from "./panelTypes";
export type PanelAudience = "public" | "subscriber" | "paid";
export type ReaderAudience = PanelAudience | "owner";
export function readPanelAudience(attrs?: string): PanelAudience | "invalid" {
  const matches = (attrs ?? "").match(/(?:^|[ \t])audience[ \t]*=[ \t]*[^ \t]*/gi) ?? [];
  if (!matches.length) return "public";
  if (matches.length !== 1) return "invalid";
  const value = matches[0].trim().split("=")[1]?.trim();
  return value === "subscriber" || value === "paid" || value === "public" ? value : "invalid";
}
export function withPanelAudience(attrs: string | undefined, audience: PanelAudience): string {
  const rest = (attrs ?? "").replace(/(?:^|[ \t])audience[ \t]*=[ \t]*[^ \t]*/gi, "").trim();
  return [rest, audience === "public" ? "" : "audience=" + audience].filter(Boolean).join(" ");
}
export function stripPanelAudienceAttrs(attrs?: string): string {
  return withPanelAudience(attrs, "public");
}
export function applyPanelAudienceToRaw(raw: string, audience: PanelAudience): string {
  return raw.replace(/^(\s*\[[A-Za-z][A-Za-z0-9_]*(?::[^\]\s]+)?)(?:[ \t]+([^\]\r\n]+))?\]([^\r\n]*)/, (_, prefix, attrs, tail) => {
    if(audience==="public"&&!/\baudience[ \t]*=/i.test(attrs??"")) return _;
    const next = withPanelAudience(attrs, audience);
    return prefix + (next ? " " + next : "") + "]" + tail;
  });
}
export function hasPanelAudience(source: string): boolean {
  return /^[ \t]*\[[A-Za-z][^\]\r\n]*[ \t]audience[ \t]*=/im.test(source);
}
export function canReadPanel(audience: ReturnType<typeof readPanelAudience>, reader: ReaderAudience): boolean {
  return audience === "public" || (audience === "subscriber" && reader !== "public") ||
    (audience === "paid" && (reader === "paid" || reader === "owner"));
}
export function supportsPanelAudience(block: SsotBlock): boolean {
  return block.kind === "text" || !["BOOK","BOOKINFO","PAGE","PAGEINFO","CHAPTER","CHAPTERINFO","PAGE_REF","WEB","WEBINFO","WEBPAGE","LECTURE","VIDEO_MIXER"].includes(block.tag);
}
export function inheritPanelAudience(block: SsotBlock, audience: PanelAudience): SsotBlock {
  const current = readPanelAudience(block.attrs);
  const chosen = current === "invalid" || current === "paid" || audience === "paid" ? "paid" :
    current === "subscriber" || audience === "subscriber" ? "subscriber" : "public";
  return block.kind === "text" ? {...block, attrs: withPanelAudience(block.attrs, chosen)} :
    {...block, attrs:withPanelAudience(block.attrs, chosen),raw:applyPanelAudienceToRaw(block.raw, chosen)};
}
