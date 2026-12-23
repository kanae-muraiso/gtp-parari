// Shared non-secret Reel job contract. Does not read or write SSOT.
export const REEL_MAX_BYTES=25*1024*1024;
export const REEL_JOB_TABLE="parari_instagram_reel_jobs";
export const REEL_BUCKET="parari-reel-temporary";
export const ACTIVE_REEL_STATES=["awaiting_upload","uploaded","creating","processing","ready","publishing","uncertain"] as const;
export type ReelStatus=typeof ACTIVE_REEL_STATES[number]|"published"|"failed"|"cancelled"|"expired";
export type ReelJob={id:string;owner_user_id:string;work_id:string;account_generation:string;ig_user_id:string;idempotency_key:string;video_sha256:string;video_bytes:number;caption:string;share_to_feed:boolean;status:ReelStatus;container_id:string|null;media_id:string|null;permalink:string|null;error_code:string|null;confirmed_at:string;expires_at:string;updated_at:string;media_removed_at:string|null;destination_username:string};
export type ReelJobView={id:string;status:ReelStatus;username:string;caption:string;shareToFeed:boolean;permalink:string|null;errorCode:string|null;mediaRemoved:boolean;expiresAt:string};
export type ReelIntent={workId:string;idempotencyKey:string;sha256:string;bytes:number;caption:string;shareToFeed:boolean;username:string;confirmed:true};
export const reelUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function parseReelIntent(x:unknown):ReelIntent|null{
  if(!x||typeof x!=="object")return null;
  const i=x as Record<string,unknown>;
  if(i.confirmed!==true||typeof i.workId!=="string"||!reelUuid.test(i.workId)||typeof i.idempotencyKey!=="string"||!reelUuid.test(i.idempotencyKey)||typeof i.sha256!=="string"||! /^[a-f0-9]{64}$/.test(i.sha256)||typeof i.bytes!=="number"||!Number.isSafeInteger(i.bytes)||i.bytes<1||i.bytes>REEL_MAX_BYTES||typeof i.caption!=="string"||Array.from(i.caption).length>2200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(i.caption)||typeof i.shareToFeed!=="boolean"||typeof i.username!=="string"||! /^[A-Za-z0-9_.]{1,30}$/.test(i.username))return null;
  return {workId:i.workId,idempotencyKey:i.idempotencyKey,sha256:i.sha256,bytes:i.bytes,caption:i.caption,shareToFeed:i.shareToFeed,username:i.username,confirmed:true};
}
export function sameReelIntent(j:ReelJob,i:ReelIntent){return j.work_id===i.workId&&j.idempotency_key===i.idempotencyKey&&j.video_sha256===i.sha256&&j.video_bytes===i.bytes&&j.caption===i.caption&&j.share_to_feed===i.shareToFeed&&j.destination_username===i.username;}
export function projectReelJob(j:ReelJob):ReelJobView{return {id:j.id,status:j.status,username:j.destination_username,caption:j.caption,shareToFeed:j.share_to_feed,permalink:j.permalink,errorCode:j.error_code,mediaRemoved:!!j.media_removed_at,expiresAt:j.expires_at};}
export const jobPath=(owner:string,id:string)=>{if(!reelUuid.test(owner)||!reelUuid.test(id))throw Error("invalid");return owner+"/"+id+".mp4";};
export const isActive=(s:ReelStatus)=>(ACTIVE_REEL_STATES as readonly string[]).includes(s);
export const isTerminal=(s:ReelStatus)=>!isActive(s)||s==="uncertain";
// Accept only the exact MP4 export envelope: ftyp, one movie, media data,
// 3–60 seconds, AVC and AAC tracks, 720×1280. Verify bytes/hash separately.
export function validGeneratedMp4(data:Uint8Array):boolean{
  if(data.byteLength<128||data.byteLength>REEL_MAX_BYTES)return false;
  const dv=new DataView(data.buffer,data.byteOffset,data.byteLength);
  type Box={kind:string;start:number;end:number};
  let count=0;
  const boxes=(start:number,end:number):Box[]=>{const arr:Box[]=[];for(let p=start;p<end;){if(++count>4000||p+8>end)throw Error("box");let size=dv.getUint32(p),head=8;const kind=String.fromCharCode(...data.subarray(p+4,p+8));if(size===1){if(p+16>end)throw Error("box");size=Number(dv.getBigUint64(p+8));head=16;}if(size===0)size=end-p;if(!Number.isSafeInteger(size)||size<head||p+size>end)throw Error("box");arr.push({kind,start:p+head,end:p+size});p+=size;}return arr;};
  const kids=(b:Box)=>boxes(b.start,b.end);
  const child=(b:Box,k:string)=>kids(b).find(x=>x.kind===k);
  const within=(b:Box,p:number,n:number)=>p>=b.start&&p+n<=b.end;
  try{
    const top=boxes(0,data.byteLength);if(top[0]?.kind!=="ftyp"||!top.some(b=>b.kind==="mdat")||top.filter(b=>b.kind==="moov").length!==1)return false;
    const movie=top.find(b=>b.kind==="moov")!,mvhd=child(movie,"mvhd");if(!mvhd||!within(mvhd,mvhd.start,4))return false;
    const v=data[mvhd.start],off=mvhd.start+(v===1?20:12);if((v!==0&&v!==1)||!within(mvhd,off,v===1?12:8))return false;
    const time=dv.getUint32(off),duration=v===1?Number(dv.getBigUint64(off+4)):dv.getUint32(off+4);if(!time||duration/time<2.99||duration/time>60.1)return false;
    const tracks=kids(movie).filter(b=>b.kind==="trak");if(tracks.length!==2)return false;
    let video=false,audio=false;
    for(const t of tracks){const media=child(t,"mdia"),minf=media&&child(media,"minf"),stbl=minf&&child(minf,"stbl"),stsd=stbl&&child(stbl,"stsd");if(!stsd||!within(stsd,stsd.start,8)||dv.getUint32(stsd.start+4)!==1)return false;
      const entry=boxes(stsd.start+8,stsd.end)[0];if(!entry)return false;
      if(entry.kind==="avc1"||entry.kind==="avc3"){if(!within(entry,entry.start+24,4)||dv.getUint16(entry.start+24)!==720||dv.getUint16(entry.start+26)!==1280)return false;video=true;}
      else if(entry.kind==="mp4a"){audio=true;}else return false;
    }
    return video&&audio;
  }catch{return false;}
}
