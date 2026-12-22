import "server-only";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import type { CompiledReaderView, SafeReaderBlock } from "@/lib/parari/reader/compileReaderView";
import type { EpubBookModel } from "@/lib/parari/epub/buildEpubModel";
import { PHOTO_DIARY_BUCKET,parsePhotoAssetRef } from "./assets";

// Call only after existing PAGE/BOOK authorization and audience filtering.
// A manuscript can never grant access to an asset from a different owner.
async function signRefs(refs:string[],owner:string):Promise<Map<string,string>>{
  const result=new Map<string,string>();
  const pending=[...new Set(refs)].map(ref=>({ref,asset:parsePhotoAssetRef(ref)})).filter(x=>x.asset!==null);
  if(!pending.length)return result;
  for(const {ref,asset} of pending){
    result.set(ref,"");
    if(asset!.owner!==owner)continue;
    try{
      const {data,error}=await supabaseAdmin.storage.from(PHOTO_DIARY_BUCKET).createSignedUrl(asset!.path,600);
      if(!error&&data?.signedUrl)result.set(ref,data.signedUrl);
    }catch{/* fail closed */}
  }
  return result;
}
export async function signPhotoDiaryReader(reader:CompiledReaderView,owner:string){
  const images:Extract<SafeReaderBlock,{kind:"image"}>[]=[];
  function visit(blocks:SafeReaderBlock[]){
    for(const block of blocks){
      if(block.kind==="image")images.push(block);
      else if(block.kind==="article")visit(block.blocks);
      else if(block.kind==="carousel")for(const card of block.cards)visit(card.blocks);
    }
  }
  for(const blocks of Object.values(reader.blocksBySheetId))visit(blocks);
  const signed=await signRefs(images.map(x=>x.src),owner);
  for(const image of images)if(signed.has(image.src))image.src=signed.get(image.src)!;
}
export async function signPhotoDiaryEpub(model:EpubBookModel,owner:string){
  const refs:string[]=[model.coverImageUrl];
  for(const item of model.items)for(const block of item.blocks)if(block.type==="image")refs.push(block.url);
  const signed=await signRefs(refs,owner);
  if(signed.has(model.coverImageUrl))model.coverImageUrl=signed.get(model.coverImageUrl)!;
  for(const item of model.items)for(const block of item.blocks)if(block.type==="image"&&signed.has(block.url))block.url=signed.get(block.url)!;
}
