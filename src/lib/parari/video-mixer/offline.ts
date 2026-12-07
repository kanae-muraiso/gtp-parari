// Explicit device-local opt-in; never stores access tokens, passwords, or API responses.
import { parseBlocks } from "../ssot-v2/parseBlocks";
import { parseVideoMixer } from "./videoMixerSsot";
export type VideoWork={id:string;title:string;content:string;revision:number;owner:string;visibility:string};
export type VideoDraft={owner:string;id:string;baseRevision:number;title:string;content:string};
const KEY="parari-video-offline-v3",DRAFT="parari-video-local-draft-v1:", DAYS=30*86400000;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validComposition(content:string){
  try{
    if(typeof content!=="string"||content.length>65536)return false;
    const b=parseBlocks(content).filter(x=>x.kind!=="text"||x.raw.trim());
    if(b.length!==2||b[0].kind!=="panel"||b[0].tag!=="PAGE"||!/^visibility:\s*private\s*$/im.test(b[0].raw)||b[1].kind!=="panel"||b[1].tag!=="VIDEO_MIXER")return false;
    parseVideoMixer(b[1].raw);return true;
  }catch{return false}
}
function validWork(w:VideoWork,owner:string){
  return !!w&&uuid.test(w.id)&&w.owner===owner&&w.visibility==="private"&&typeof w.title==="string"&&w.title.length<=300&&Number.isSafeInteger(w.revision)&&w.revision>=1&&validComposition(w.content);
}
type Grant={owner:string;expires:number;works:VideoWork[]};
export function parseOfflineGrant(raw:string|null,now=Date.now()):Grant|null{
  try{
    const g=JSON.parse(raw??"null");
    if(!g||!uuid.test(g.owner)||!Number.isFinite(g.expires)||g.expires<=now||g.expires>now+DAYS+60000||!Array.isArray(g.works)||g.works.length>500||!g.works.every((w:VideoWork)=>validWork(w,g.owner)))return null;
    return {owner:g.owner,expires:g.expires,works:g.works.map((w:VideoWork)=>({id:w.id,title:w.title,content:w.content,revision:w.revision,owner:w.owner,visibility:"private"}))};
  }catch{return null}
}
export function readOfflineGrant(){return parseOfflineGrant(localStorage.getItem(KEY));}
export function writeOfflineGrant(owner:string,works:VideoWork[],enable=false,accessUntil?:number){
  const existing=readOfflineGrant();
  if(!enable&&existing?.owner!==owner)return;
  if(!uuid.test(owner))throw Error("Invalid offline account.");
  if(enable&&(!Number.isFinite(accessUntil)||accessUntil!<=Date.now()))throw Error("Active VIDEO access is required.");
  const expires=Math.min(enable?Date.now()+DAYS:existing!.expires,accessUntil??Infinity);
  if(expires<=Date.now()){revokeOfflineGrant();return;}
  const next:Grant={owner,expires,works:works.filter(w=>validWork(w,owner)).slice(0,500).map(w=>({id:w.id,title:w.title,content:w.content,revision:w.revision,owner:w.owner,visibility:"private"}))};
  localStorage.setItem(KEY,JSON.stringify(next));
}
export function revokeOfflineGrant(){try{localStorage.removeItem(KEY);localStorage.removeItem("parari-video-offline-v1");localStorage.removeItem("parari-video-offline-v2")}catch{}}
export function reconcileOfflineAccount(owner:string|null){
  try{const g=readOfflineGrant();if(!owner||g&&g.owner!==owner)revokeOfflineGrant();}catch{}
}
export function validDraft(d:VideoDraft,owner:string,id:string){
  return !!d&&uuid.test(id)&&uuid.test(owner)&&d.owner===owner&&d.id===id&&Number.isSafeInteger(d.baseRevision)&&d.baseRevision>=1&&typeof d.title==="string"&&d.title.length<=300&&validComposition(d.content);
}
function draftKey(owner:string,id:string){if(!uuid.test(owner)||!uuid.test(id))throw Error("Invalid draft scope.");return DRAFT+owner+":"+id;}
export function readVideoDraft(owner:string,id:string):VideoDraft|null{
  try{const d=JSON.parse(localStorage.getItem(draftKey(owner,id))??"null");return validDraft(d,owner,id)?d:null}catch{return null}
}
export function writeVideoDraft(d:VideoDraft){
  if(!validDraft(d,d.owner,d.id))throw Error("Invalid local draft.");
  localStorage.setItem(draftKey(d.owner,d.id),JSON.stringify(d));
}
export function clearVideoDraft(owner:string,id:string){localStorage.removeItem(draftKey(owner,id))}
export function draftConflict(d:VideoDraft,w:VideoWork){return d.baseRevision!==w.revision}
export async function prepareVideoOffline(){
  if(!navigator.serviceWorker)throw Error("Offline app storage is unavailable in this browser.");
  // Warm the optional encoder chunk as well as the already loaded editor.
  await import("mediabunny");
  const reg=await navigator.serviceWorker.register("/my/video-mixer/sw.js",{scope:"/my/video-mixer"});
  const worker=reg.active??await new Promise<ServiceWorker>((resolve,reject)=>{
    const w=reg.installing??reg.waiting;
    if(!w){reject(Error("Offline worker unavailable."));return;}
    const timeout=setTimeout(()=>reject(Error("Offline setup timed out.")),20000);
    const check=()=>{if(w.state==="activated"){clearTimeout(timeout);resolve(w)}else if(w.state==="redundant"){clearTimeout(timeout);reject(Error("Offline worker failed."))}};
    w.addEventListener("statechange",check);check();
  });
  const assets=performance.getEntriesByType("resource").map(e=>e.name).filter(name=>{try{const u=new URL(name);return u.origin===location.origin&&u.pathname.startsWith("/_next/static/")}catch{return false}});
  await new Promise<void>((resolve,reject)=>{
    const channel=new MessageChannel();
    const timeout=setTimeout(()=>{channel.port1.close();reject(Error("Offline cache preparation timed out."))},60000);
    channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();e.data?.ok?resolve():reject(Error(e.data?.error??"Offline cache preparation failed."))};
    worker.postMessage({type:"PREPARE_VIDEO_OFFLINE",assets},[channel.port2]);
  });
}
