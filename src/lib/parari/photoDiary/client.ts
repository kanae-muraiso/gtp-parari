// src/lib/parari/photoDiary/client.ts
// 2026-12-23 JST — PART: existing image compression and work create/update APIs.
import { heicTo, isHeic } from "heic-to";
import { supabase } from "@/lib/supabaseClient";
import { compressImageToJpeg } from "@/components/parari/panels/image/imageUploadUtils";
import { parseBookOutline, replaceBookOutline } from "@/lib/parari/book/pageRefs";
import { PHOTO_DIARY_BUCKET, PHOTO_DIARY_MAX_JPEG_BYTES, photoAssetRef, parsePhotoAssetRef } from "./assets";
import { PHOTO_MAX_BYTES } from "./metadata";
import { photoPageSsot, photoBookSsot, type PhotoManuscriptItem } from "./manuscript";

export async function prepareDiaryJpeg(file:File):Promise<File>{
  if(file.size<=0||file.size>PHOTO_MAX_BYTES)throw new Error("Invalid image size");
  const heic=/\.(heic|heif)$/i.test(file.name)||/^image\/(heic|heif)$/i.test(file.type)||await isHeic(file).catch(()=>false);
  let normalized=file;
  if(heic){
    const converted=await heicTo({blob:file,type:"image/jpeg",quality:0.92});
    const blob=Array.isArray(converted)?converted[0]:converted;
    normalized=new File([blob],"photo.jpg",{type:"image/jpeg"});
  }else if(!/^image\/(jpeg|png|webp)$/i.test(file.type)&&!/\.(jpe?g|png|webp)$/i.test(file.name)){
    throw new Error("Unsupported image");
  }
  // The existing canvas helper returns its input if it cannot encode. Fail
  // closed in this flow rather than uploading an original with hidden EXIF.
  for(const size of [1200,900,640]){
    const jpeg=await compressImageToJpeg(normalized,size,0.72);
    if(jpeg===normalized||jpeg.type!=="image/jpeg"||jpeg.size===0)throw new Error("Image encoding failed");
    if(jpeg.size<=PHOTO_DIARY_MAX_JPEG_BYTES)return jpeg;
  }
  throw new Error("Image too large after compression");
}
async function sessionFor(owner?:string){
  if(!supabase)throw new Error("Storage unavailable");
  const {data:{session},error}=await supabase.auth.getSession();
  if(error||!session||owner&&session.user.id!==owner)throw new Error("Login required");
  return {client:supabase,token:session.access_token,owner:session.user.id};
}
export async function photoDiaryOwner(){return (await sessionFor()).owner;}
export async function uploadDiaryPhoto(owner:string,id:string,jpeg:File):Promise<string>{
  if(jpeg.type!=="image/jpeg"||jpeg.size<=0||jpeg.size>PHOTO_DIARY_MAX_JPEG_BYTES)throw new Error("Invalid compressed image");
  const {client}=await sessionFor(owner),url=photoAssetRef(owner,id),path=parsePhotoAssetRef(url)!.path;
  const bucket=client.storage.from(PHOTO_DIARY_BUCKET);
  const {error}=await bucket.upload(path,jpeg,{contentType:"image/jpeg",cacheControl:"60",upsert:false});
  if(error){
    // If a response was lost after a successful upload, recover the same
    // private asset by its immutable UUID instead of creating a duplicate.
    const {data}=await bucket.createSignedUrl(path,60);
    if(!data?.signedUrl)throw new Error("Image upload failed");
  }
  return url;
}
async function workApi(owner:string,endpoint:string,body?:object){
  const {token}=await sessionFor(owner);
  const response=await fetch(endpoint,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result?.ok)throw new Error(result?.message??"Work request failed");
  return result;
}
export type DiaryPageJob={requestId:string;title:string;photos:PhotoManuscriptItem[]};
export async function checkDiaryLimits(owner:string,pageCount:number,book:boolean){
  const result=await workApi(owner,"/api/works/limits");
  if(book&&result.limits?.pageLimitPerWork!=null&&pageCount>result.limits.pageLimitPerWork)throw new Error("PAGE limit reached");
  if(book&&result.limits?.bookLimit!=null&&result.usage?.bookCount>=result.limits.bookLimit)throw new Error("BOOK limit reached");
  if(!book&&result.limits?.workLimit!=null&&result.usage?.standaloneCount>=result.limits.workLimit)throw new Error("Work limit reached");
}
async function createWork(owner:string,requestId:string,kind:"page"|"book",title:string,ssot:string,parentBookId?:string){
  const result=await workApi(owner,"/api/works/create",{createRequestId:requestId,stableSlug:kind+"-photo-"+requestId.replace(/-/g,""),...(parentBookId?{parentBookId}:{}),template:{kind,initialTitle:title,ssot,privateWork:true}});
  if(typeof result.id!=="string")throw new Error("Work create failed");
  return result.id as string;
}
export async function createDiaryWorks(owner:string,bookRequestId:string|null,title:string,pages:DiaryPageJob[],progress:(count:number)=>void):Promise<{id:string;kind:"page"|"book"}>{
  if(!pages.length)throw new Error("No photos selected");
  if(!bookRequestId){
    const page=pages[0];
    const id=await createWork(owner,page.requestId,"page",page.title,photoPageSsot(page.title,page.photos));
    progress(1);return {id,kind:"page"};
  }
  const bookId=await createWork(owner,bookRequestId,"book",title,photoBookSsot(title));
  const pageIds:string[]=[];
  for(const page of pages){
    const id=await createWork(owner,page.requestId,"page",page.title,photoPageSsot(page.title,page.photos,bookId),bookId);
    pageIds.push(id);
    // Re-read the authoritative BOOK and append only missing PAGE_REFs. This
    // preserves unrelated entries, manual edits, and revision-conflict checks.
    const {client}=await sessionFor(owner);
    const {data:book,error}=await client.from("parari_books").select("id,owner,title,content,revision,visibility").eq("id",bookId).eq("owner",owner).maybeSingle();
    if(error||!book||book.visibility!=="private"||typeof book.revision!=="number")throw new Error("Book is no longer an editable private draft");
    const outline=parseBookOutline(String(book.content??""));
    if(!outline.some(entry=>entry.kind==="page"&&entry.id===id)){
      await workApi(owner,"/api/works/update",{workId:bookId,title:book.title??title,content:replaceBookOutline(String(book.content??""),[...outline,{kind:"page",id}]),expectedRevision:book.revision});
    }
    progress(pageIds.length);
  }
  return {id:bookId,kind:"book"};
}
