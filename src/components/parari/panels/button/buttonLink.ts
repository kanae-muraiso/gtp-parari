// 2026-12-21 JST — shared BUTTON link validation and same-tab option.
import { safeParariUrl } from "@/lib/parari/security/safeParariUrl";

export type ButtonLinkMode = "url" | "email" | "phone";
export type ButtonTarget = "same";

export function safeButtonUrl(value: string): string | null {
  const raw=String(value??"").trim();
  if (!raw || /[\u0000-\u001f\u007f\\]/.test(raw) || raw.startsWith("//") || raw.startsWith("#")) return null;
  if (/^tel:\+?[0-9(). -]+(?:;ext=[0-9]+)?$/i.test(raw) && /\d/.test(raw)) return raw;
  return safeParariUrl(raw,"link");
}

const WEB_PAGE_LINK=/^page:[A-Za-z0-9_-]+$/i;
export function buttonLinkMode(url:string):ButtonLinkMode {
  return /^mailto:/i.test(url)?"email":/^tel:/i.test(url)?"phone":"url";
}
export function buttonLinkInput(url:string,mode:ButtonLinkMode):string {
  return mode==="email"?url.replace(/^mailto:/i,""):mode==="phone"?url.replace(/^tel:/i,""):url;
}
// Return null for invalid nonempty drafts and "" when the editor explicitly clears the link.
// WEB's existing page:slug notation is resolved by its authorized reader before rendering.
export function normalizeButtonLinkDraft(value:string,mode:ButtonLinkMode):string|null {
  const text=String(value??"").trim();
  if(!text)return "";
  if(mode==="email"){
    const address=text.replace(/^mailto:/i,"");
    if(!/^[^\s@?]+@[^\s@?]+(?:\?[^\s]*)?$/.test(address))return null;
    return safeButtonUrl("mailto:"+address);
  }
  if(mode==="phone")return safeButtonUrl("tel:"+text.replace(/^tel:/i,""));
  return WEB_PAGE_LINK.test(text)?text:safeButtonUrl(text);
}
