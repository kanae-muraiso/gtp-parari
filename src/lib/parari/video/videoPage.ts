// A video work is a PAGE, not a new database entity or a particular product.
// A future DANCE_PAD panel can participate in the same list without changing it.
import {parseBlocks} from "../ssot-v2/parseBlocks";
const VIDEO_BODY_TAGS=new Set(["VIDEO","VIDEO_MIXER","LECTURE","DANCE_PAD","DANCEPAD"]);
export function isVideoPage(content:string|null|undefined):boolean{
  const blocks=parseBlocks(content??"").filter(b=>b.kind!=="text"||b.raw.replace(/[\s\u200B\uFEFF]/g,""));
  const first=blocks[0];
  return !!first&&first.kind==="panel"&&["PAGE","PAGEINFO"].includes(first.tag)
    &&!blocks.slice(1).some(b=>b.kind==="panel"&&["PAGE","PAGEINFO","BOOK","BOOKINFO","WEB","WEBPAGE"].includes(b.tag))
    &&blocks.slice(1).some(b=>b.kind==="panel"&&VIDEO_BODY_TAGS.has(b.tag));
}
export function hasLocalVideoMixer(content:string|null|undefined){
  return parseBlocks(content??"").some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER");
}
export function videoPageTool(content:string|null|undefined){
  const tags=parseBlocks(content??"").flatMap(b=>b.kind==="panel"?[b.tag]:[]);
  return tags.includes("VIDEO_MIXER")?"VIDEO MIXER":tags.includes("LECTURE")?"LECTURE":tags.includes("DANCE_PAD")||tags.includes("DANCEPAD")?"DANCE PAD":"VIDEO";
}

// My LOCAL includes tools that keep their working material on the device,
// not ordinary VIDEO panels with remotely hosted media.
export function isLocalToolPage(content:string|null|undefined):boolean{
  return isVideoPage(content)&&parseBlocks(content??"").some(b=>b.kind==="panel"&&(b.tag==="VIDEO_MIXER"||b.tag==="LECTURE"));
}
