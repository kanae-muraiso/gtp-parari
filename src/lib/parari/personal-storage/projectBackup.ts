// Portable, owner-bound VIDEO COMPOSITION snapshot. File bytes never leave
// the browser except through an explicit user-selected download or folder.
import { parseVideoMixer, serializeVideoMixer, createVideoCompositionSsot, type VideoMixerSettings } from "../video-mixer/videoMixerSsot";
import { readLocalAsset, type LocalProject, type StorageScope, type MediaRole } from "./localMedia";
const FORMAT="PARARI-VIDEO-COMPOSITION", CHUNK=4*1024*1024, MAX_HEADER=65536;
const ROLES:MediaRole[]=["videoA","videoB","masterAudio","export"];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Entry={role:MediaRole;name:string;type:string;size:number;digest:string};
export type Backup={scope:StorageScope;title:string;settings:VideoMixerSettings;files:Partial<Record<MediaRole,File>>;entries:Entry[];createdAt:string};
function hex(buffer:ArrayBuffer){return Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,"0")).join("");}
// Hash every byte in bounded chunks, then hash their ordered SHA256 digests.
export async function backupDigest(blob:Blob):Promise<string>{
  const hashes=new Uint8Array(Math.ceil(blob.size/CHUNK)*32);let i=0;
  for(let at=0;at<blob.size;at+=CHUNK){const hash=await crypto.subtle.digest("SHA-256",await blob.slice(at,at+CHUNK).arrayBuffer());hashes.set(new Uint8Array(hash),i);i+=32;}
  return hex(await crypto.subtle.digest("SHA-256",hashes));
}
function titleSafe(title:string){return title.replace(/[\r\n\u0000-\u001f]/g," ").trim().slice(0,160)||"Untitled video";}
function scopeValid(s:StorageScope){return s&&typeof s.ownerId==="string"&&typeof s.workId==="string"&&UUID.test(s.ownerId)&&UUID.test(s.workId)}
function checkSettings(settings:VideoMixerSettings,roles:MediaRole[]){
  if(!roles.includes("videoA"))throw Error("Video A is missing from the backup.");
  if(settings.audioSource==="b"&&!roles.includes("videoB")||settings.audioSource==="external"&&!roles.includes("masterAudio"))throw Error("The selected master audio is missing.");
  if(settings.sync&&roles.includes("videoB")!==(settings.sync.offsetB!==null))throw Error("The backup synchronization settings do not match its sources.");
}
export async function makeBackup(scope:StorageScope,project:LocalProject,title:string,settings:VideoMixerSettings,progress?:(text:string)=>void):Promise<File>{
  if(!scopeValid(scope)||project.scope.ownerId!==scope.ownerId||project.scope.workId!==scope.workId)throw Error("Project ownership mismatch.");
  const clean=parseVideoMixer(serializeVideoMixer(settings)),entries:Entry[]=[],parts:Blob[]=[];
  for(const role of ROLES){
    const asset=project.assets[role];if(!asset)continue;
    progress?.("Checking "+role+"…");
    const blob=await readLocalAsset(scope,asset);
    entries.push({role,name:asset.name.slice(0,255),type:asset.type,size:blob.size,digest:await backupDigest(blob)});parts.push(blob);
  }
  checkSettings(clean,entries.map(e=>e.role));
  const header=new TextEncoder().encode(JSON.stringify({format:FORMAT,version:1,scope,title:titleSafe(title),panel:serializeVideoMixer(clean),createdAt:new Date().toISOString(),entries}));
  if(header.length>MAX_HEADER)throw Error("Backup header is too large.");
  const length=new Uint8Array(4);new DataView(length.buffer).setUint32(0,header.length);
  const name=titleSafe(title).replace(/[^\p{L}\p{N} ._-]/gu,"_").slice(0,80)+"-"+scope.workId.slice(0,8)+"-"+crypto.randomUUID()+".parari";
  return new File([length,header,...parts],name,{type:"application/octet-stream"});
}
export async function parseBackup(file:Blob,expected:StorageScope,progress?:(text:string)=>void):Promise<Backup>{
  if(file.size<5)throw Error("Invalid .parari file.");
  const n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
  if(n<1||n>MAX_HEADER||4+n>=file.size)throw Error("Invalid backup header.");
  const h=JSON.parse(await file.slice(4,4+n).text());
  if(!h||h.format!==FORMAT||h.version!==1||!scopeValid(h.scope)||typeof h.title!=="string"||typeof h.panel!=="string"||typeof h.createdAt!=="string"||!Array.isArray(h.entries)||h.entries.length>4)throw Error("Unsupported VIDEO COMPOSITION backup (Storage Lab files are not compatible).");
  if(h.scope.ownerId!==expected.ownerId)throw Error("This backup belongs to a different PARARI account.");
  if(h.scope.workId!==expected.workId)throw Error("Open the original video project in My Videos before restoring this backup.");
  const settings=parseVideoMixer(h.panel),entries:Entry[]=[],files:Backup["files"]={};
  let at=4+n;
  for(const e of h.entries){
    if(!e||!ROLES.includes(e.role)||files[e.role]||typeof e.name!=="string"||e.name.length>255||typeof e.type!=="string"||e.type.length>255||!Number.isSafeInteger(e.size)||e.size<=0||e.size>file.size-at||typeof e.digest!=="string"||!/^[0-9a-f]{64}$/.test(e.digest))throw Error("Invalid backup media entry.");
    progress?.("Verifying "+e.role+"…");
    const blob=file.slice(at,at+e.size,e.type);
    if(await backupDigest(blob)!==e.digest)throw Error("Backup media integrity check failed: "+e.role);
    files[e.role]=new File([blob],e.name,{type:e.type});
    entries.push({role:e.role,name:e.name,type:e.type,size:e.size,digest:e.digest});at+=e.size;
  }
  if(at!==file.size)throw Error("Unexpected trailing backup data.");
  checkSettings(settings,entries.map(e=>e.role));
  return {scope:expected,title:titleSafe(h.title),settings,files,entries,createdAt:h.createdAt};
}
export function backupSsot(title:string,settings:VideoMixerSettings){
  const base=createVideoCompositionSsot(titleSafe(title));return base.slice(0,base.indexOf("[VIDEO_MIXER]"))+serializeVideoMixer(settings)+"\n";
}
export function downloadBackup(file:File){
  const url=URL.createObjectURL(file),link=document.createElement("a");link.href=url;link.download=file.name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
type Folder=FileSystemDirectoryHandle & {queryPermission(options:{mode:"readwrite"}):Promise<string>;requestPermission(options:{mode:"readwrite"}):Promise<string>};
export function folderSupported(){return typeof (window as any).showDirectoryPicker==="function";}
async function folderSetting(owner:string,value?:Folder):Promise<Folder|null>{
  return new Promise((resolve,reject)=>{
    const q=indexedDB.open("parari-personal-backup-folders-v1",1);q.onupgradeneeded=()=>q.result.createObjectStore("folders");q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("Close other PARARI tabs."));
    q.onsuccess=()=>{const db=q.result,tx=db.transaction("folders",value?"readwrite":"readonly"),store=tx.objectStore("folders"),req=value?store.put(value,owner):store.get(owner);tx.oncomplete=()=>{db.close();resolve(value??req.result??null)};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error("Folder preference failed."))};};
  });
}
export async function savedBackupFolder(owner:string){return folderSetting(owner);}
export async function chooseBackupFolder(owner:string):Promise<Folder>{
  if(!folderSupported())throw Error("Folder access is unavailable. Use Download backup and Files instead.");
  const parent=await (window as any).showDirectoryPicker({mode:"readwrite",id:"parari-project-backups"});
  const folder=await parent.getDirectoryHandle("PARARI Video Projects",{create:true}) as Folder;
  await folderSetting(owner,folder);return folder;
}
export async function writeBackupFolder(folder:Folder,file:File,scope:StorageScope,progress?:(text:string)=>void){
  if(await folder.queryPermission({mode:"readwrite"})!=="granted")throw Error("Reconnect the saved folder before saving.");
  const handle=await folder.getFileHandle(file.name,{create:true});
  let written=false;
  try{
    const w=await handle.createWritable();
    try{for(let i=0;i<file.size;i+=CHUNK){await w.write(file.slice(i,i+CHUNK));progress?.("Writing backup · "+Math.min(100,Math.round((i+CHUNK)/file.size*100))+"%");}await w.close();}
    catch(e){await w.abort().catch(()=>{});throw e}
    const saved=await handle.getFile();if(saved.size!==file.size)throw Error("Backup size mismatch.");
    await parseBackup(saved,scope,progress);written=true;
  }finally{if(!written)await folder.removeEntry(file.name).catch(()=>{});}
}
