import {parseBlocks} from "../ssot-v2/parseBlocks";
import {isWritingPageWithBookInfo} from "../book/pageRefs";

/** Standard writing surface for ordinary PAGEs. Keep the previous editor
 * available only by explicit legacy request; preserve dedicated work routes. */
export function usesStandardPageEditor(source:string,requestedMode:string|null,fromVideo:boolean):boolean {
  if(fromVideo||requestedMode==="legacy")return false;
  const blocks=parseBlocks(source);
  const first=blocks.find(block=>block.kind==="panel"||block.raw.trim());
  if(first?.kind==="panel"&&/^(WEB|WEBINFO)$/.test(first.tag))return false;
  if(first?.kind==="panel"&&/^(BOOK|BOOKINFO)$/.test(first.tag)&&!isWritingPageWithBookInfo(source))return false;
  if(blocks.some(block=>block.kind==="panel"&&block.tag==="VIDEO_MIXER"))return false;
  return true;
}
