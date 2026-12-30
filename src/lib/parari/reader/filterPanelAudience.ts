// Project existing SSOT before document, TOC, metadata and safe reader blocks
// are derived. Never persist this result. Unmarked sources stay byte-for-byte.
import { textPanelHeaderStart } from "../ssot-v2/editorTextPanels";
import { parseBlocks } from "../ssot-v2/parseBlocks";
import { applyPanelAudienceToRaw, canReadPanel, hasPanelAudience, readPanelAudience, type ReaderAudience } from "../ssot-v2/panelAudience";
import { parseSimulatorPanel } from "@/lib/parari/simulator/ssot";
import { parseSubscribePanel, serializeSubscribePanel } from "@/lib/parari/newsletter/subscribeSsot";
import { parseArticlePanel } from "@/components/parari/panels/article/articleSsot";
import { parseCarouselPanel } from "@/components/parari/panels/carousel/parseCarouselPanel";
import { serializeCarouselPanel } from "@/components/parari/panels/carousel/serializeCarouselPanel";

export function filterPanelAudience(source: string, reader: ReaderAudience = "public", depth = 0): string {
  if (!hasPanelAudience(source)) return source;
  if (depth > 5) return "";
  // WEB wrappers are not authorable with this attribute. Fail closed rather
  // than let a nested source or malformed marker slip into their metadata.
  if (/^\s*\[(?:WEB|WEBINFO)(?=[:\s\]])/i.test(source)) return "";
  let result = source;
  const edits: {start:number;end:number;raw:string}[] = [];
  for (const block of parseBlocks(source)) {
    const audience = readPanelAudience(block.attrs);
    if (block.kind==="panel" && block.tag==="SIMULATOR" && audience!=="public" && !parseSimulatorPanel(block.raw).config)return "";
    if (block.kind==="panel" && ["ARTICLE","CAROUSEL","COVER","TABLE","FORTUNE","GAME","MARKDOWN"].includes(block.tag) && audience!=="public") {
      // A missing explicit closing marker may leave children parsed as
      // siblings. Do not accidentally expose those children.
      const close = new RegExp("^\\s*\\[/"+block.tag+"\\]\\s*$","im");
      if(!close.test(block.raw))return "";
    }
    // Legacy SUBSCRIBE has no body or buttonLabel; the new container must
    // close explicitly before any nested content may be projected.
    if(block.kind==="panel" && block.tag==="SUBSCRIBE" && audience!=="public" &&
        /^buttonLabel:/im.test(block.raw) && !parseSubscribePanel(block.raw).closed)return "";
    let start = block.start;
    let raw = block.raw;
    if (block.kind === "text") {
      // parseBlocks' text offsets start after the explicit [T ...] header.
      if (audience !== "public" || /\baudience[ \t]*=/i.test(block.attrs ?? "")) {
        const headerStart = textPanelHeaderStart(source,block);
        if (headerStart===null) return "";
        const header = source.slice(headerStart,start);
        start=headerStart;
        raw = applyPanelAudienceToRaw(header, "public") + raw;
      } else if (hasPanelAudience(raw)) {
        // Anything not parsed as a real child panel is not safe to project.
        edits.push({start,end:block.end,raw:""});
        continue;
      }
    } else {
      raw = applyPanelAudienceToRaw(raw, "public");
    }
    if (!canReadPanel(audience, reader)) {
      edits.push({start,end:block.end,raw:""});
      continue;
    }
    if (block.kind === "panel" && hasPanelAudience(raw)) {
      if (block.tag === "ARTICLE") {
        const article = parseArticlePanel(raw);
        if (!article.valid) { edits.push({start,end:block.end,raw:""}); continue; }
        const first = raw.indexOf("\n");
        const last = raw.lastIndexOf("[/ARTICLE]");
        if (first < 0 || last <= first) { edits.push({start,end:block.end,raw:""}); continue; }
        raw = raw.slice(0,first+1) + filterPanelAudience(raw.slice(first+1,last),reader,depth+1).trimEnd() + "\n[/ARTICLE]\n\n";
      } else if (block.tag === "SUBSCRIBE") {
        const data = parseSubscribePanel(raw);
        if (!data.valid || !data.closed) { edits.push({start,end:block.end,raw:""}); continue; }
        const header = raw.slice(0,raw.indexOf("\n"));
        raw = serializeSubscribePanel({...data,bodySsot:filterPanelAudience(data.bodySsot,reader,depth+1)})
          .replace(/^\[SUBSCRIBE\]/,header)+"\n\n";
      } else if (block.tag === "CAROUSEL") {
        // Keep the outer header (variant/style) and use the existing card parser.
        const header = raw.slice(0,raw.indexOf("\n"));
        const cards = parseCarouselPanel(raw.replace(/^.*\n/,"[CAROUSEL]\n")).cards;
        const filtered = cards.map(card=>({...card,bodySsot:filterPanelAudience(card.bodySsot,reader,depth+1)})).filter(card=>card.bodySsot.trim());
        raw = serializeCarouselPanel({cards:filtered}).replace(/^\[CAROUSEL\]/,header)+"\n\n";
      } else {
        edits.push({start,end:block.end,raw:""});
        continue;
      }
    }
    if (raw !== source.slice(start,block.end)) edits.push({start,end:block.end,raw});
  }
  for (const edit of edits.reverse()) result=result.slice(0,edit.start)+edit.raw+result.slice(edit.end);
  // A marker that was not handled by the canonical parser must never go out.
  return hasPanelAudience(result) ? "" : result;
}
