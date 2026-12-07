import {isLectureProjectId} from "./lectureSsot";
export type Slide = {id:string;start:number;image:string;script:string};
export type Crop={left:number;top:number;right:number;bottom:number};
export type LocalLecture={version:1;projectId?:string;title:string;slides:Slide[];crop:Crop;interval:number;threshold:number};
export type LectureSummary={key:string;projectId:string|null;title:string;count:number};
let localDb:Promise<IDBDatabase>|null=null;
function lectureDb(){
 if(!localDb)localDb=new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open("parari-lecture-local",1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("projects"))request.result.createObjectStore("projects");};
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();localDb=null;};resolve(db);};
  request.onerror=()=>reject(request.error||Error("Local storage unavailable."));
 }).catch(e=>{localDb=null;throw e;});
 return localDb;
}
export const fileKey=(file:File)=>JSON.stringify([file.name,file.size,file.lastModified]);
export async function readLocal(key:string):Promise<LocalLecture|undefined>{
 const db=await lectureDb();
 return new Promise((resolve,reject)=>{const r=db.transaction("projects","readonly").objectStore("projects").get(key);r.onsuccess=()=>resolve(r.result as LocalLecture|undefined);r.onerror=()=>reject(r.error);});
}
export async function listLectures():Promise<LectureSummary[]>{
 const db=await lectureDb();
 return new Promise((resolve,reject)=>{const rows:LectureSummary[]=[];const r=db.transaction("projects","readonly").objectStore("projects").openCursor();r.onerror=()=>reject(r.error);r.onsuccess=()=>{const c=r.result;if(!c){resolve(rows);return;}const v=c.value as LocalLecture;if(v?.version===1&&Array.isArray(v.slides)&&v.slides.length)rows.push({key:String(c.key),projectId:isLectureProjectId(v.projectId)?v.projectId:null,title:v.title,count:v.slides.length});c.continue();};});
}
export async function deleteLecture(key:string){
 const db=await lectureDb();
 return new Promise<void>((resolve,reject)=>{const tx=db.transaction("projects","readwrite");tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);tx.objectStore("projects").delete(key);});
}
export async function writeLocal(key:string,project:LocalLecture,limit:number|null){
 const db=await lectureDb();
 return new Promise<void>((resolve,reject)=>{
  const tx=db.transaction("projects","readwrite"),store=tx.objectStore("projects");
  let failure:Error|null=null;
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(failure||tx.error||Error("Local save cancelled."));
  const existing=store.getKey(key);
  existing.onsuccess=()=>{
   if(existing.result!==undefined||limit===null){store.put(project,key);return;}
   const count=store.count();count.onsuccess=()=>{if(count.result>=limit){failure=Error("FREE allows one saved lecture on this browser.");tx.abort();}else store.put(project,key);};
  };
 });
}
