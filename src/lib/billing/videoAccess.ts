// VIDEO product quota is independent of ordinary VIDEO panels and total PAGE limits.
import {getEffectivePlan,type BillingLike} from "./plan";
import {parseBlocks} from "../parari/ssot-v2/parseBlocks";
import {parseVideoMixer} from "../parari/video-mixer/videoMixerSsot";
import {hasLocalVideoMixer} from "../parari/video/videoPage";
export const FREE_VIDEO_MIXER_LIMIT=1;
export const VIDEO_OFFLINE_LEASE_MS=30*86400000;
export type VideoQuotaWork={id:string;content:string|null;created_at?:string|null;is_deleted?:boolean|null;visibility?:string|null};
export type VideoAccess={kind:"paid"|"monitor"|"video_monitor"|"free";limit:number|null;count:number;editableWorkId:string|null;canCreate:boolean};
export function getVideoAccess(billing:BillingLike|null|undefined,isMonitor:boolean,works:readonly VideoQuotaWork[],videoMonitor=false):VideoAccess{
 const mixers=works.filter(w=>!w.is_deleted&&hasLocalVideoMixer(w.content)).sort((a,b)=>(a.created_at??"").localeCompare(b.created_at??"")||a.id.localeCompare(b.id));
 const kind=isMonitor?"monitor":videoMonitor?"video_monitor":getEffectivePlan(billing)!=="free"?"paid":"free";
 const limit=kind==="free"?FREE_VIDEO_MIXER_LIMIT:null;
 return {kind,limit,count:mixers.length,editableWorkId:kind==="free"?mixers[0]?.id??null:null,canCreate:limit===null||mixers.length<limit};
}
// Exempt only valid private video compositions from the scoped monitor's ordinary
// standalone work count. The shared database PAGE-pool ceiling still applies.
export function isScopedMonitorComposition(work:VideoQuotaWork):boolean{
 if(work.is_deleted||work.visibility!=="private")return false;
 const blocks=parseBlocks(work.content??"").filter(b=>b.kind!=="text"||b.raw.trim());
 if(blocks.length!==2||blocks[0].kind!=="panel"||blocks[0].tag!=="PAGE"||blocks[1].kind!=="panel"||blocks[1].tag!=="VIDEO_MIXER"||!/^visibility:\s*private\s*$/im.test(blocks[0].raw))return false;
 try{parseVideoMixer(blocks[1].raw);return true;}catch{return false;}
}
export function canEditVideoWork(access:VideoAccess,workId:string){return access.limit===null||access.editableWorkId===workId;}
export function videoOfflineExpiry(now=Date.now()){return now+VIDEO_OFFLINE_LEASE_MS;}
