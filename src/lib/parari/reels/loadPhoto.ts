// src/lib/parari/reels/loadPhoto.ts
// 2026-12-23 JST — PART: bounded browser-only load of the authorized image.
const MAX_PHOTO_BYTES=5*1024*1024;
const formats=new Set(["image/jpeg","image/png","image/webp","image/avif"]);
export async function loadReelPhoto(src:string,signal:AbortSignal):Promise<Blob>{
  const response=await fetch(src,{signal,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  if(!response.ok)throw Error("Photo unavailable");
  const type=(response.headers.get("content-type")??"").split(";")[0].trim().toLowerCase();
  const len=response.headers.get("content-length");
  if(!formats.has(type)||(len!==null&&Number(len)>MAX_PHOTO_BYTES)||!response.body)throw Error("Photo format or size unavailable");
  const reader=response.body.getReader();
  const parts:Uint8Array<ArrayBuffer>[]=[];
  let total=0,done=false;
  try{
    while(true){
      const result=await reader.read();
      if(result.done){done=true;break;}
      total+=result.value.byteLength;
      if(total>MAX_PHOTO_BYTES)throw Error("Photo too large");
      // Own the bytes for HTML Blob's ArrayBuffer-only view type.
      parts.push(new Uint8Array(result.value));
    }
    if(!total)throw Error("Empty photo");
    return new Blob(parts,{type});
  }finally{
    if(!done)await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
