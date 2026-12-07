import {isLectureProjectId} from "./lectureSsot";
import {openPersonalStorageDB,checkStorageRoom} from "../personal-storage/localMedia";
export type Slide={id:string;start:number;image:string;script:string};
export type Crop={left:number;top:number;right:number;bottom:number};
export type LocalLecture={version:1;projectId?:string;title:string;slides:Slide[];crop:Crop;interval:number;threshold:number;audio?:Blob;duration?:number;sourceName?:string};
export type LectureSummary={key:string;projectId:string|null;title:string;count:number;hasAudio:boolean;audioBytes:number};
const ownerPrefix=(owner:string)=>owner+"/lecture/";
const storedKey=(owner:string,key:string)=>ownerPrefix(owner)+key;
export const fileKey=(file:File)=>JSON.stringify([file.name,file.size,file.lastModified]);
async function legacyRead(key:string):Promise<LocalLecture|undefined>{
 // Old preview projects are imported only by explicitly selecting their original file.
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open("parari-lecture-local",1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains("projects"))r.result.createObjectStore("projects");};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 try{return await new Promise((resolve,reject)=>{const r=db.transaction("projects","readonly").objectStore("projects").get(key);r.onsuccess=()=>resolve(r.result as LocalLecture|undefined);r.onerror=()=>reject(r.error);});}finally{db.close();}
}
export async function readLocal(owner:string,key:string,allowLegacy=false):Promise<LocalLecture|undefined>{
 const db=await openPersonalStorageDB();
 let row:LocalLecture|undefined;
 try{row=await new Promise((resolve,reject)=>{const r=db.transaction("lectures","readonly").objectStore("lectures").get(storedKey(owner,key));r.onsuccess=()=>resolve(r.result as LocalLecture|undefined);r.onerror=()=>reject(r.error);});}finally{db.close();}
 return row??(allowLegacy?await legacyRead(key):undefined);
}
export async function listLectures(owner:string):Promise<LectureSummary[]>{
 const db=await openPersonalStorageDB(),prefix=ownerPrefix(owner);
 try{return await new Promise((resolve,reject)=>{const rows:LectureSummary[]=[];const r=db.transaction("lectures","readonly").objectStore("lectures").openCursor(IDBKeyRange.bound(prefix,prefix+"\uffff"));r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c){resolve(rows);return;}const v=c.value as LocalLecture;if(v?.version===1&&Array.isArray(v.slides)&&v.slides.length)rows.push({key:String(c.key).slice(prefix.length),projectId:isLectureProjectId(v.projectId)?v.projectId:null,title:v.title,count:v.slides.length,hasAudio:!!v.audio?.size,audioBytes:v.audio?.size??0});c.continue();};});}finally{db.close();}
}
export async function findLecture(owner:string,id:string){const item=(await listLectures(owner)).find(x=>x.projectId===id);return item?{key:item.key,project:await readLocal(owner,item.key)}:null;}
export async function deleteLecture(owner:string,key:string){
 const db=await openPersonalStorageDB();
 try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction("lectures","readwrite");tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);tx.objectStore("lectures").delete(storedKey(owner,key));});}finally{db.close();}
}
export async function writeLocal(owner:string,key:string,project:LocalLecture,limit:number|null){
 const db=await openPersonalStorageDB();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction("lectures","readwrite"),store=tx.objectStore("lectures"),k=storedKey(owner,key),prefix=ownerPrefix(owner);
  let failure:Error|null=null;
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(failure||tx.error||Error("Local save cancelled."));
  const existing=store.getKey(k);
  existing.onsuccess=()=>{
   if(existing.result!==undefined||limit===null){store.put(project,k);return;}
   const count=store.count(IDBKeyRange.bound(prefix,prefix+"\uffff"));count.onsuccess=()=>{if(count.result>=limit){failure=Error("FREE allows one saved lecture on this browser.");tx.abort();}else store.put(project,k);};
  };
 });}finally{db.close();}
}
export async function checkLectureAudioSpace(blob:Blob){await checkStorageRoom(blob.size);}
