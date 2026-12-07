// VIDEO product quota is independent of ordinary VIDEO panels and total PAGE limits.
import {getEffectivePlan,type BillingLike} from "./plan";
import {hasLocalVideoMixer} from "../parari/video/videoPage";
export const FREE_VIDEO_MIXER_LIMIT=1;
export const VIDEO_OFFLINE_LEASE_MS=30*86400000;
export type VideoQuotaWork={id:string;content:string|null;created_at?:string|null;is_deleted?:boolean|null};
export type VideoAccess={kind:"paid"|"monitor"|"video_monitor"|"free";limit:number|null;count:number;editableWorkId:string|null;canCreate:boolean};
export function getVideoAccess(billing:BillingLike|null|undefined,isMonitor:boolean,works:readonly VideoQuotaWork[],videoMonitor=false):VideoAccess{
 const mixers=works.filter(w=>!w.is_deleted&&hasLocalVideoMixer(w.content)).sort((a,b)=>(a.created_at??"").localeCompare(b.created_at??"")||a.id.localeCompare(b.id));
 const kind=isMonitor?"monitor":videoMonitor?"video_monitor":getEffectivePlan(billing)!=="free"?"paid":"free";
 const limit=kind==="free"?FREE_VIDEO_MIXER_LIMIT:null;
 return {kind,limit,count:mixers.length,editableWorkId:kind==="free"?mixers[0]?.id??null:null,canCreate:limit===null||mixers.length<limit};
}
export function canEditVideoWork(access:VideoAccess,workId:string){return access.limit===null||access.editableWorkId===workId;}
export function videoOfflineExpiry(now=Date.now()){return now+VIDEO_OFFLINE_LEASE_MS;}
