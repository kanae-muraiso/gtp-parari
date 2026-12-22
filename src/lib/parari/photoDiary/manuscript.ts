// src/lib/parari/photoDiary/manuscript.ts
// 2026-12-23 JST — PART: generate canonical existing PAGE and IMAGE syntax.
// All input metadata is collapsed to one line; no new SSOT fields or panel types.
import { serializeImagePanel } from "@/components/parari/panels/image/serializeImagePanel";
import { parsePhotoAssetRef } from "./assets";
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
