// src/lib/parari/reels/sourcePolicy.ts
// 2026-12-23 JST — PART: narrow, read-only source projection for public PAGE/BOOK reels.
// The server must first verify ownership, visibility and sale status, and call the
// existing authorized reader in its public (anonymous) mode. Never read raw SSOT here.
import type {CompiledReaderView,SafeReaderBlock} from "@/lib/parari/reader/compileReaderView";
export const REEL_SOURCE_LIMIT=120;
export const reelEnabled=()=>process.env.NEXT_PUBLIC_PARARI_REELS_ENABLED==="1";
export type ReelSourcePhoto={id:string;src:string;caption:string;pageTitle:string;pageIndex:number};
export type ReelSource={title:string;photos:ReelSourcePhoto[];eligibleCount:number;omittedCount:number};
type ReaderProjection=Pick<CompiledReaderView,"document"|"blocksBySheetId">;
export function isPublicReelWork(work:{owner:string;visibility?:string|null;is_deleted?:boolean|null;expires_at?:string|null},owner:string,now=Date.now()){
  return work.owner===owner&&work.visibility==="public"&&work.is_deleted!==true&&(!work.expires_at||Number.isFinite(Date.parse(work.expires_at))&&Date.parse(work.expires_at)>now);
}
// Only own PARARI image objects from the configured project; no external images,
// arbitrary URLs, redirects, private gallery buckets, or storage credentials.
export function ownedReelImage(src:string,owner:string,storageBase:string):string|null{
  if(!/^[0-9a-f-]{36}$/i.test(owner)||/[\u0000-\u001f\u007f\\]/.test(src))return null;
  try{
    const base=new URL(storageBase),url=new URL(src);
    if(base.protocol!=="https:"||url.protocol!=="https:"||url.origin!==base.origin||url.username||url.password||url.hash)return null;
    const path=decodeURIComponent(url.pathname);
    if(path.includes("\\")||/[\u0000-\u001f\u007f]/.test(path)||path.split("/").some(p=>p==="."||p===".."))return null;
    if(path.startsWith("/storage/v1/object/public/parari-images/"+owner+"/")&&path.length>("/storage/v1/object/public/parari-images/"+owner+"/").length&&!url.search)return url.href;
    if(path.startsWith("/storage/v1/object/sign/parari-photo-diary/"+owner+"/")&&
      /^[0-9a-f-]{36}\.jpg$/i.test(path.slice(("/storage/v1/object/sign/parari-photo-diary/"+owner+"/").length))&&
      url.searchParams.get("token")&&[...url.searchParams.keys()].every(k=>k==="token")&&url.searchParams.getAll("token").length===1)return url.href;
  }catch{/* fail closed */}
  return null;
}
const clean=(value:string,max:number)=>Array.from(value.replace(/[\u0000-\u001f\u007f]/g," ").trim()).slice(0,max).join("");
export function selectPublicReelSources(reader:ReaderProjection,title:string,owner:string,storageBase:string):ReelSource|null{
  if(reader.document.format!=="page"&&reader.document.format!=="book")return null;
  const photos:ReelSourcePhoto[]=[];
  let eligibleCount=0,omittedCount=0;
  // Order is the genuine compiled reader's PAGE order, never object-key order.
  reader.document.book.pageSheets.forEach((sheet,pageIndex)=>{
    let photoIndex=0;
    function visit(blocks:readonly SafeReaderBlock[]){
      for(const block of blocks){
        if(block.kind==="image"){
          const id="page-"+pageIndex+"-photo-"+photoIndex++;
          const src=ownedReelImage(block.src??"",owner,storageBase);
          if(!src){omittedCount++;continue;}
          eligibleCount++;
          if(photos.length<REEL_SOURCE_LIMIT)photos.push({id,src,caption:clean(block.caption??"",100),pageTitle:clean(sheet.title??"",120),pageIndex});
        }else if(block.kind==="article"&&block.blocks)visit(block.blocks);
        else if(block.kind==="carousel"&&block.cards)for(const card of block.cards)visit(card.blocks);
      }
    }
    visit(reader.blocksBySheetId[sheet.id]??[]);
  });
  return {title:clean(title,160),photos,eligibleCount,omittedCount};
}
