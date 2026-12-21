// 2026-12-21 JST — optional, allowlisted icon names; no author-supplied SVG or markup.
export const BUTTON_ICONS=["arrow-right","external-link","book","download","mail","phone","cart","calendar","play","check","info","map-pin","home","file"] as const;
export type ButtonIconName=typeof BUTTON_ICONS[number];
export type ButtonIconPosition="right"; // omitted = left
export function normalizeButtonIcon(value:unknown):ButtonIconName|undefined{
 return typeof value==="string"&&(BUTTON_ICONS as readonly string[]).includes(value)?value as ButtonIconName:undefined;
}
export function extractButtonIcon(tokens:string[]){
 const icon=normalizeButtonIcon(tokens.find(token=>token.startsWith("bicon-"))?.slice(6));
 const iconPosition:ButtonIconPosition|undefined=icon&&tokens.includes("biconpos-right")?"right":undefined;
 return {tokens:tokens.filter(token=>!token.startsWith("bicon-")&&!token.startsWith("biconpos-")),...(icon?{icon}:{}),...(iconPosition?{iconPosition}:{})};
}
export function buttonIconTokens(icon:unknown,position:unknown):string[]{
 const name=normalizeButtonIcon(icon);
 return name?["bicon-"+name,...(position==="right"?["biconpos-right"]:[])]:[];
}
