// src/lib/parari/photoDiary/client.ts
// 2026-12-23 JST — PART: existing image compression and work create/update APIs.
import { heicTo, isHeic } from "heic-to";
import { supabase } from "@/lib/supabaseClient";
import { compressImageToJpeg } from "@/components/parari/panels/image/imageUploadUtils";
import { parseBookOutline, replaceBookOutline, isReferenceBookSsot } from "@/lib/parari/book/pageRefs";
import { PHOTO_DIARY_BUCKET, PHOTO_DIARY_MAX_JPEG_BYTES, photoAssetRef, parsePhotoAssetRef } from "./assets";
import { PHOTO_MAX_BYTES } from "./metadata";
import { captureDayFromTitle,digestUuid,type DiaryPageOption } from "./appendPolicy";
import { splitPageTranslationSsot } from "@/lib/parari/i18n/pageTranslationSsot";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { photoPageSsot, photoBookSsot, appendDiaryManuscript, diaryPhotoRefs, type PhotoManuscriptItem } from "./manuscript";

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
export type DiaryPageJob={requestId:string;title:string;photos:PhotoManuscriptItem[];destinationPageId?:string};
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

export async function sha256Hex(bytes:ArrayBuffer):Promise<string>{
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function jpegIdentity(jpeg:Blob):Promise<string>{return digestUuid(await sha256Hex(await jpeg.arrayBuffer()));}
export async function appendRequestId(targetId:string,day:string|null,photoIds:string[]):Promise<string>{
  const bytes=new TextEncoder().encode(JSON.stringify([targetId,day,[...photoIds].sort()]));
  // Work creation already accepts v1–v5 UUIDs. Use RFC 4122 v5
  // (SHA-1 is used as a UUID algorithm, not a security credential).
  const namespace=Uint8Array.from([0x61,0x22,0x89,0x73,0x1c,0x74,0x4e,0xc8,0x83,0x69,0x13,0x0b,0x98,0x02,0x53,0x5a]);
  const input=new Uint8Array(namespace.length+bytes.length);input.set(namespace);input.set(bytes,namespace.length);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1",input)),b=>b.toString(16).padStart(2,"0")).join("");
  const key=digestUuid(digest.padEnd(64,"0"));
  return key.slice(0,14)+"5"+key.slice(15);
}

type DiaryRow={id:string;owner:string;title:string|null;content:string|null;revision:number;visibility:string|null;stable_slug:string|null;is_deleted:boolean|null};
export type DiaryTarget={id:string;title:string;kind:"page"|"book"};
export type DiaryDestination={target:DiaryTarget;pages:DiaryPageOption[];refs:string[];pageCount:number};
const diaryColumns="id,owner,title,content,revision,visibility,stable_slug,is_deleted";
const isPhotoSlug=(row:DiaryRow,kind:"page"|"book")=>new RegExp("^"+kind+"-photo-[a-f0-9]{32}$","i").test(row.stable_slug??"");
function sourceOf(row:DiaryRow):string {
  const split=splitPageTranslationSsot(row.content??"");
  if(split.invalid)throw new Error("Invalid translation data");
  return split.source;
}
function ordinary(source:string):boolean{
  // Do not add photos through this workflow to special-purpose works
  // even when a previously ordinary photo diary was converted later.
  const header=source.trimStart().split(/\r?\n/).slice(1);
  const firstPanel=header.findIndex(line=>/^\s*\[/.test(line));
  const fields=header.slice(0,firstPanel<0?header.length:firstPanel);
  return !fields.some(line=>/^\s*(?:mode|diaryMode|collaborationMode|stepbookStep|authoringSet)\s*:\s*(?:newsletter|stepbook|personal|exchange|contributions|true|kindle)\s*$/i.test(line));
}
function eligible(row:DiaryRow,kind:"page"|"book"):boolean{
  if(row.is_deleted||row.visibility!=="private"||!isPhotoSlug(row,kind)||!Number.isInteger(row.revision))return false;
  try{
    const source=sourceOf(row);
    if(!ordinary(source))return false;
    if(kind==="book")return isReferenceBookSsot(source);
    return /^\s*\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(source)&&parseBlocks(source).filter(b=>b.kind==="panel"&&/^(PAGE|PAGEINFO)$/.test(b.tag)).length===1;
  }catch{return false;}
}
function label(row:DiaryRow,kind:"page"|"book"):DiaryTarget{
  return {id:row.id,title:row.title?.trim()||row.id,kind};
}
function hasParent(row:DiaryRow){return /^\s*originBookId\s*:\s*\S+/mi.test(sourceOf(row));}
export async function listDiaryTargets():Promise<DiaryTarget[]>{
  const {client,owner}=await sessionFor();
  const {data,error}=await client.from("parari_books").select(diaryColumns).eq("owner",owner).eq("visibility","private").or("is_deleted.is.null,is_deleted.eq.false").like("stable_slug","%-photo-%").order("updated_at",{ascending:false}).limit(100);
  if(error)throw new Error("Could not list drafts");
  return ((data??[]) as DiaryRow[]).flatMap(row=>eligible(row,"book")?[label(row,"book")]:eligible(row,"page")&&!hasParent(row)?[label(row,"page")]:[]);
}
async function readDiaryRow(owner:string,id:string):Promise<DiaryRow>{
  const {client}=await sessionFor(owner);
  const {data,error}=await client.from("parari_books").select(diaryColumns).eq("id",id).eq("owner",owner).maybeSingle();
  if(error||!data)throw new Error("Draft unavailable");
  return data as DiaryRow;
}
async function readDiaryBookPages(owner:string,book:DiaryRow):Promise<DiaryRow[]>{
  const ids=[...new Set(parseBookOutline(sourceOf(book)).flatMap(entry=>entry.kind==="page"?[entry.id]:[]))];
  if(ids.length>300)throw new Error("Too many PAGE references");
  const {client}=await sessionFor(owner);
  const pages:DiaryRow[]=[];
  for(let i=0;i<ids.length;i+=50){
    const {data,error}=await client.from("parari_books").select(diaryColumns).eq("owner",owner).in("id",ids.slice(i,i+50));
    if(error)throw new Error("Could not read PAGE references");
    pages.push(...((data??[]) as DiaryRow[]).filter(row=>!row.is_deleted));
  }
  const byId=new Map(pages.map(row=>[row.id,row]));
  return ids.flatMap(id=>byId.has(id)?[byId.get(id)!]:[]);
}
async function assertNotInSharedBook(owner:string,pageId:string){
  // A privately stored PAGE may still be read through a shared BOOK.
  // Do not append to it through this private-draft workflow.
  const {client}=await sessionFor(owner);
  const {data,error}=await client.from("parari_books").select("id,content,visibility").eq("owner",owner).or("is_deleted.is.null,is_deleted.eq.false").ilike("content","%"+pageId+"%").limit(301);
  if(error||(data??[]).length>300)throw new Error("Could not verify draft sharing");
  if((data??[]).some(row=>row.visibility!=="private"&&parseBookOutline(row.content??"").some(entry=>entry.kind==="page"&&entry.id===pageId)))throw new Error("PAGE is part of a shared BOOK");
}
export async function loadDiaryDestination(owner:string,id:string):Promise<DiaryDestination>{
  const row=await readDiaryRow(owner,id);
  if(eligible(row,"page")){
    if(hasParent(row))throw new Error("Select the parent BOOK");
    await assertNotInSharedBook(owner,id);
    return {target:label(row,"page"),pages:[],refs:diaryPhotoRefs(sourceOf(row)),pageCount:1};
  }
  if(!eligible(row,"book"))throw new Error("Draft unavailable");
  const children=await readDiaryBookPages(owner,row);
  return {target:label(row,"book"),pages:children.filter(child=>eligible(child,"page")).map(child=>({id:child.id,title:child.title?.trim()||child.id,day:captureDayFromTitle(child.title??"")})),refs:[...new Set(children.flatMap(child=>diaryPhotoRefs(child.content??"")))],pageCount:parseBookOutline(sourceOf(row)).filter(entry=>entry.kind==="page").length};
}
export async function existingDiaryAssets(owner:string,refs:readonly string[],photoIds:readonly string[]):Promise<Map<string,string>>{
  const result=new Map<string,string>(),wanted=new Set(photoIds);
  const legacy:string[]=[];
  for(const ref of refs){
    const asset=parsePhotoAssetRef(ref);
    if(!asset||asset.owner!==owner)continue;
    const id=asset.path.split("/")[1].slice(0,-4);
    if(wanted.has(id))result.set(id,ref);
    else if(id[14]!=="8")legacy.push(ref);
  }
  // Earlier preview used random IDs. Compare exact previously compressed
  // JPEG bytes (bounded by the preview bucket quota) without any external API.
  const {client}=await sessionFor(owner);
  for(let i=0;i<Math.min(legacy.length,100)&&result.size<wanted.size;i+=4){
    await Promise.all(legacy.slice(i,Math.min(i+4,100)).map(async ref=>{
      const asset=parsePhotoAssetRef(ref)!;
      const {data,error}=await client.storage.from(PHOTO_DIARY_BUCKET).download(asset.path);
      if(!error&&data&&data.size<=PHOTO_DIARY_MAX_JPEG_BYTES){
        const id=await jpegIdentity(data);if(wanted.has(id))result.set(id,ref);
      }
    }));
  }
  return result;
}
async function appendToDiaryPage(owner:string,row:DiaryRow,items:PhotoManuscriptItem[]){
  if(!eligible(row,"page"))throw new Error("PAGE is no longer a private diary draft");
  await assertNotInSharedBook(owner,row.id);
  const source=sourceOf(row),next=appendDiaryManuscript(source,items);
  if(next===source)return;
  await workApi(owner,"/api/works/update",{workId:row.id,title:row.title??"",content:next,expectedRevision:row.revision});
}
export async function appendDiaryWorks(owner:string,targetId:string,pages:DiaryPageJob[],progress:(count:number)=>void):Promise<{id:string;kind:"page"|"book";skipped:number}>{
  let skipped=0,done=0;
  const initial=await loadDiaryDestination(owner,targetId);
  for(const group of pages){
    // Reread the authoritative manuscript immediately before each write.
    // Revision mismatch is rejected by the existing work update endpoint.
    const dest=await loadDiaryDestination(owner,targetId);
    if(dest.target.kind!==initial.target.kind)throw new Error("Draft changed");
    const seen=new Set(dest.refs);
    const items=group.photos.filter(item=>{if(seen.has(item.url)){skipped++;return false;}seen.add(item.url);return true;});
    if(!items.length){progress(++done);continue;}
    if(dest.target.kind==="page"){
      await appendToDiaryPage(owner,await readDiaryRow(owner,targetId),items);
    }else if(group.destinationPageId){
      if(!dest.pages.some(page=>page.id===group.destinationPageId))throw new Error("Selected PAGE is no longer an eligible member");
      await appendToDiaryPage(owner,await readDiaryRow(owner,group.destinationPageId),items);
    }else{
      const limits=await workApi(owner,"/api/works/limits");
      if(limits.limits?.pageLimitPerWork!=null&&dest.pageCount>=limits.limits.pageLimitPerWork)throw new Error("PAGE limit reached");
      const id=await createWork(owner,group.requestId,"page",group.title,photoPageSsot(group.title,items,targetId),targetId);
      const book=await readDiaryRow(owner,targetId);
      if(!eligible(book,"book"))throw new Error("BOOK is no longer a private diary draft");
      const outline=parseBookOutline(sourceOf(book));
      if(!outline.some(entry=>entry.kind==="page"&&entry.id===id)){
        await workApi(owner,"/api/works/update",{workId:targetId,title:book.title??dest.target.title,content:replaceBookOutline(sourceOf(book),[...outline,{kind:"page",id}]),expectedRevision:book.revision});
      }
    }
    progress(++done);
  }
  return {id:targetId,kind:initial.target.kind,skipped};
}
