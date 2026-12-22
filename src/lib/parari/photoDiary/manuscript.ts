// src/lib/parari/photoDiary/manuscript.ts
// 2026-12-23 JST — PART: generate canonical existing PAGE and IMAGE syntax.
// All input metadata is collapsed to one line; no new SSOT fields or panel types.
import { serializeImagePanel } from "@/components/parari/panels/image/serializeImagePanel";
import { parsePhotoAssetRef } from "./assets";
import { appendRawPanels } from "./appendPolicy";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { parseImagePanel } from "@/components/parari/panels/image/parseImagePanel";
const sanitize=(value:string,max=200)=>value.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max);
export type PhotoManuscriptItem={url:string;caption:string};
export function photoPanels(photos:readonly PhotoManuscriptItem[]):string{
  return photos.map(photo=>{
    if(!parsePhotoAssetRef(photo.url))throw new Error("Invalid photo asset reference");
    return serializeImagePanel({raw:"",url:photo.url,imageWidth:"100",panelGap:"default",caption:sanitize(photo.caption,300),linkUrl:"",extraLines:[]});
  }).join("\n\n");
}
export function photoPageSsot(title:string,photos:readonly PhotoManuscriptItem[],originBookId?:string):string {
  const parent=originBookId?["originBookId: "+sanitize(originBookId)]:[];
  return ["[PAGE]","title: "+sanitize(title),"subtitle:","mainImage:","titleAlign: left","visibility: private","workType: page",...parent,"",photoPanels(photos),""].join("\n");
}
export function photoBookSsot(title:string):string {
  return ["[BOOK]","title: "+sanitize(title),"subtitle:","author:","coverImage:","cover: false","titlePage: true","toc: true","visibility: private","workType: book","renderMode: page","defaultReadingMode: scroll","physicalPagination: false",""].join("\n");
}

// Exact private references are ordinary IMAGE URL fields, including nested
// IMAGE panels. Never search by caption, date or signed URL.
export function diaryPhotoRefs(source:string):string[]{
  return [...new Set(source.split(/\r?\n/).flatMap(line=>{
    const match=line.match(/^\s*url\s*:\s*(\/api\/photo-diary\/assets\/[^\s]+)\s*$/i);
    return match&&parsePhotoAssetRef(match[1])?[match[1]]:[];
  }))];
}

// Use the original parser and serializer; never rewrite the prior PAGE body.
export function appendDiaryManuscript(source:string,items:readonly PhotoManuscriptItem[]):string{
  const seen=new Set(diaryPhotoRefs(source));
  const add=items.filter(item=>{if(seen.has(item.url))return false;seen.add(item.url);return true;});
  if(!add.length)return source;
  const next=appendRawPanels(source,photoPanels(add));
  const before=parseBlocks(source),after=parseBlocks(next);
  // Fail closed if the actual parser would change or absorb any old panel.
  if(after.length!==before.length+add.length||before.some((block,index)=>after[index]?.kind!==block.kind||after[index]?.raw.trimEnd()!==block.raw.trimEnd())||after.slice(before.length).some((block,index)=>block.kind!=="panel"||block.tag!=="IMAGE"||parseImagePanel(block.raw,block).url!==add[index].url)){
    throw new Error("PAGE structure needs manual editing");
  }
  return next;
}
