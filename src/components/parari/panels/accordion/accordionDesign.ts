// 2026-12-22 JST — optional ACCORDION text appearance and initial web state.
import { noticeFontSize, type NoticeSize, type NoticeAlign } from "../notice/noticeDesign";
export type AccordionDesign = {titleSize?: NoticeSize; textSize?: NoticeSize; align?: NoticeAlign; open?: true};
const keys = {titleSize:"accordiontitle",textSize:"accordiontext",align:"accordionalign",open:"accordionopen"} as const;
const size = (v:unknown): v is NoticeSize => v==="80"||v==="120"||v==="150";
export function normalizeAccordionDesign(input?: AccordionDesign): AccordionDesign | undefined {
  const d:AccordionDesign = {};
  if (size(input?.titleSize)) d.titleSize=input.titleSize;
  if (size(input?.textSize)) d.textSize=input.textSize;
  if (input?.align==="center"||input?.align==="right") d.align=input.align;
  if (input?.open===true) d.open=true;
  return Object.keys(d).length?d:undefined;
}
export function readAccordionDesign(attrs?: string): AccordionDesign | undefined {
  const tokens=(attrs??"").split(/\s+/);
  const attr=(key:string)=>{const matches=tokens.filter(t=>t.startsWith(key+"="));return matches.length===1?matches[0].slice(key.length+1):undefined;};
  return normalizeAccordionDesign({titleSize:attr(keys.titleSize) as NoticeSize,textSize:attr(keys.textSize) as NoticeSize,align:attr(keys.align) as NoticeAlign,open:attr(keys.open)==="on"?true:undefined});
}
export function serializeAccordionDesign(input?: AccordionDesign): string {
  const d=normalizeAccordionDesign(input);
  return [d?.titleSize&&keys.titleSize+"="+d.titleSize,d?.textSize&&keys.textSize+"="+d.textSize,d?.align&&keys.align+"="+d.align,d?.open&&keys.open+"=on"].filter(Boolean).map(v=>" "+v).join("");
}
export function accordionTitleStyle(input?:AccordionDesign) {
  const d=normalizeAccordionDesign(input);
  return {...(d?.titleSize?{fontSize:noticeFontSize(d.titleSize,14)}:{}),...(d?.align?{textAlign:d.align}:{})};
}
