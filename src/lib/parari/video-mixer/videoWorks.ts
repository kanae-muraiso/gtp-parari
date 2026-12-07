// A video work is still a PAGE. Its authoring panel, not a separate
// database table, filename, title or URL, determines the My VIDEO projection.
import { parseBlocks } from "../ssot-v2/parseBlocks";
export type VideoTool="VIDEO_MIXER"|"DANCE_PAD";
export function videoTools(source:string|null|undefined):VideoTool[]{
  const blocks=parseBlocks(source??"").filter(b=>b.kind!=="text"||b.raw.replace(/[\u200B\uFEFF]/g,"").trim());
  if(blocks[0]?.kind!=="panel"||!["PAGE","PAGEINFO"].includes(blocks[0].tag)||blocks.some(b=>b.kind==="panel"&&["BOOK","BOOKINFO","WEB","WEBINFO","WEBPAGE"].includes(b.tag)))return [];
  return [...new Set(blocks.flatMap(b=>b.kind==="panel"&&(b.tag==="VIDEO_MIXER"||b.tag==="DANCE_PAD")?[b.tag as VideoTool]:[]))];
}
export function isVideoWork(source:string|null|undefined){return videoTools(source).length>0;}
export function videoToolLabel(source:string|null|undefined){return videoTools(source).map(t=>t==="VIDEO_MIXER"?"VIDEO MIXER":"DANCE PAD").join(" / ");}
