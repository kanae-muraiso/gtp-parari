/**
 * Personal Storage v1 — browser-local, no network operations.
 * Call only with the authenticated owner's ID and actual PARARI work UUID.
 * Owner partitioning prevents accidental cross-account lookup; it is NOT
 * an encryption boundary against other scripts or users of the same profile.
 */
export type MediaRole = "videoA" | "videoB" | "masterAudio" | "export";
export type StorageScope = { ownerId: string; workId: string };
export type LocalAsset = {
  id: string; role: MediaRole; name: string; type: string; size: number;
  backend: "opfs" | "idb"; createdAt: string; sampleHash: string;
};
export type LocalProject = { key: string; scope: StorageScope; revision: number; assets: Partial<Record<MediaRole, LocalAsset>> };
type ProjectRow = LocalProject;
type BlobRow = { id: string; blob: Blob };
export type RetiredAsset = LocalAsset & { key:string; scope:StorageScope; retiredAt:string };
const DB = "parari-personal-storage-v1";
const ROLES: MediaRole[] = ["videoA", "videoB", "masterAudio", "export"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateScope(scope: StorageScope) {
  if (!UUID.test(scope.ownerId) || !UUID.test(scope.workId)) throw new Error("A valid owner and work UUID are required.");
}
function scopeKey(scope: StorageScope) { validateScope(scope); return scope.ownerId.toLowerCase() + "/" + scope.workId.toLowerCase(); }
function assetKey(scope: StorageScope, id: string) { if (!UUID.test(id)) throw new Error("Invalid asset ID."); return scopeKey(scope) + "/" + id; }
export function openPersonalStorageDB(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const q=indexedDB.open(DB,3);
    q.onupgradeneeded=()=>{const db=q.result;if(!db.objectStoreNames.contains("projects"))db.createObjectStore("projects",{keyPath:"key"});if(!db.objectStoreNames.contains("blobs"))db.createObjectStore("blobs",{keyPath:"id"});if(!db.objectStoreNames.contains("retired"))db.createObjectStore("retired",{keyPath:"key"});if(!db.objectStoreNames.contains("lectures"))db.createObjectStore("lectures");};
    q.onsuccess=()=>{q.result.onversionchange=()=>q.result.close();resolve(q.result);};q.onerror=()=>reject(q.error);q.onblocked=()=>reject(new Error("Close other PARARI tabs to continue."));
  });
}
async function transaction<T>(stores:string[], mode:IDBTransactionMode, callback:(tx:IDBTransaction)=>IDBRequest<T>):Promise<T>{
  const db=await openPersonalStorageDB();
  try{return await new Promise<T>((resolve,reject)=>{
    const tx=db.transaction(stores,mode);let request:IDBRequest<T>;
    try{request=callback(tx)}catch(e){tx.abort();reject(e);return}
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=tx.onerror=()=>reject(tx.error||request.error||new Error("Storage transaction failed."));
  });}finally{db.close()}
}
async function mediaDirectory(scope:StorageScope){
  validateScope(scope);
  if(!navigator.storage?.getDirectory)throw new Error("OPFS unavailable.");
  const root=await navigator.storage.getDirectory();
  const base=await root.getDirectoryHandle(DB,{create:true});
  const owner=await base.getDirectoryHandle(scope.ownerId.toLowerCase(),{create:true});
  return owner.getDirectoryHandle(scope.workId.toLowerCase(),{create:true});
}
async function canWriteOPFS(scope:StorageScope){
  try{
    const d=await mediaDirectory(scope),name="probe-"+crypto.randomUUID();
    try{const h=await d.getFileHandle(name,{create:true});if(typeof h.createWritable!=="function")return false;const w=await h.createWritable();await w.write(new Uint8Array([1]));await w.close();return (await h.getFile()).size===1;}
    finally{await d.removeEntry(name).catch(()=>{});}
  }catch{return false}
}
async function fingerprint(blob:Blob){
  const size=Math.min(65536,blob.size),a=new Uint8Array(await blob.slice(0,size).arrayBuffer()),b=new Uint8Array(await blob.slice(Math.max(0,blob.size-size)).arrayBuffer());
  const sample=new Uint8Array(a.length+b.length);sample.set(a);sample.set(b,a.length);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",sample)),n=>n.toString(16).padStart(2,"0")).join("");
}
async function verifyCopy(source:Blob,copy:Blob){
  // Fast integrity check, not a full-file cryptographic identity or deduplication test.
  if(source.size!==copy.size||await fingerprint(source)!==await fingerprint(copy))throw new Error("Stored media did not pass verification.");
}
export async function loadLocalProject(scope:StorageScope):Promise<LocalProject|null>{
  const key=scopeKey(scope);
  return (await transaction<ProjectRow|undefined>(["projects"],"readonly",tx=>tx.objectStore("projects").get(key)))??null;
}
export async function readLocalAsset(scope:StorageScope,asset:LocalAsset):Promise<Blob>{
  const key=assetKey(scope,asset.id);
  let file:Blob|undefined;
  if(asset.backend==="opfs"){
    const dir=await mediaDirectory(scope);
    file=await (await dir.getFileHandle(asset.id)).getFile();
  }else if(asset.backend==="idb"){
    file=(await transaction<BlobRow|undefined>(["blobs"],"readonly",tx=>tx.objectStore("blobs").get(key)))?.blob;
  }
  if(!file||file.size!==asset.size||await fingerprint(file)!==asset.sampleHash)throw new Error("Local media is missing or incomplete. Restore from your backup.");
  return file.type===asset.type?file:new Blob([file],{type:asset.type});
}
/**
 * Save a replacement under an immutable asset ID, verify it, then update
 * the manifest in one compare-and-set transaction. Prior assets remain on disk
 * until an explicit cleanup policy is implemented; revision history is not yet exposed.
 */
export async function saveLocalAsset(scope:StorageScope,role:MediaRole,file:File,expectedRevision:number):Promise<LocalProject>{
  const key=scopeKey(scope);
  if(!ROLES.includes(role)||!file.size||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new Error("Invalid media or revision.");
  await checkStorageRoom(file.size);
  const id=crypto.randomUUID(), backend=(await canWriteOPFS(scope))?"opfs":"idb";
  const asset:LocalAsset={id,role,name:file.name,type:file.type||"application/octet-stream",size:file.size,backend,createdAt:new Date().toISOString(),sampleHash:await fingerprint(file)};
  let staged=false;
  try{
    if(backend==="opfs"){
      const dir=await mediaDirectory(scope);const h=await dir.getFileHandle(id,{create:true});staged=true;
      const w=await h.createWritable();
      try{for(let offset=0;offset<file.size;offset+=4*1024*1024)await w.write(file.slice(offset,offset+4*1024*1024));await w.close();}
      catch(e){await w.abort().catch(()=>{});throw e}
      await verifyCopy(file,await h.getFile());
    }else{
      await transaction(["blobs"],"readwrite",tx=>tx.objectStore("blobs").add({id:assetKey(scope,id),blob:file}));staged=true;
      await verifyCopy(file,await readLocalAsset(scope,asset));
    }
    const db=await openPersonalStorageDB();
    try{return await new Promise<LocalProject>((resolve,reject)=>{
      const tx=db.transaction(["projects","retired"],"readwrite"),store=tx.objectStore("projects"),q=store.get(key);
      let next:LocalProject, conflict=false;
      q.onsuccess=()=>{
        const previous=q.result as ProjectRow|undefined;
        if((previous?.revision??0)!==expectedRevision){conflict=true;tx.abort();return}
        next={key,scope:{ownerId:scope.ownerId.toLowerCase(),workId:scope.workId.toLowerCase()},revision:expectedRevision+1,assets:{...previous?.assets,[role]:asset}};
        recordRetired(tx,scope,previous?.assets??{},next.assets);
        store.put(next);
      };
      tx.oncomplete=()=>resolve(next);
      tx.onabort=tx.onerror=()=>reject(conflict?new Error("Project changed in another tab. Reopen before saving."):tx.error||new Error("Unable to commit project."));
    });}finally{db.close()}
  }catch(e){
    if(staged){if(backend==="opfs"){try{await (await mediaDirectory(scope)).removeEntry(id)}catch{}}else{await transaction(["blobs"],"readwrite",tx=>tx.objectStore("blobs").delete(assetKey(scope,id))).catch(()=>{});}}
    throw e;
  }
}
export async function localStorageEstimate(){
  const result=await navigator.storage.estimate();
  return {usage:result.usage??null,quota:result.quota??null,persistent:await navigator.storage.persisted().catch(()=>false)};
}


/** Replace the complete asset manifest atomically, after every new file has
 * been copied and verified. Unchanged files can be reused by the caller.
 * Old assets are retained; failed staging never replaces a working project. */
export async function restoreLocalAssets(scope:StorageScope,files:Partial<Record<MediaRole,File>>,expectedRevision:number,reuse:Partial<Record<MediaRole,LocalAsset>>={},verify?:(source:Blob,stored:Blob)=>Promise<void>):Promise<LocalProject>{
  const key=scopeKey(scope);
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||(!files.videoA&&!reuse.videoA))throw Error("Invalid restore request.");
  await checkStorageRoom(Object.values(files).reduce((n,f)=>n+(f?.size??0),0));
  const nextAssets:Partial<Record<MediaRole,LocalAsset>>={};
  const staged:LocalAsset[]=[];
  let committed=false;
  async function clean(asset:LocalAsset){
    if(asset.backend==="opfs"){try{await (await mediaDirectory(scope)).removeEntry(asset.id)}catch{}}
    else await transaction(["blobs"],"readwrite",tx=>tx.objectStore("blobs").delete(assetKey(scope,asset.id))).catch(()=>{});
  }
  try{
    for(const role of ROLES){
      const file=files[role],old=reuse[role];
      if(old){if(old.role!==role||file)throw Error("Invalid restore role.");await readLocalAsset(scope,old);nextAssets[role]=old;continue;}
      if(!file)continue;
      if(!file.size)throw Error("Empty backup asset.");
      const id=crypto.randomUUID(),backend=(await canWriteOPFS(scope))?"opfs":"idb";
      const asset:LocalAsset={id,role,name:file.name,type:file.type||"application/octet-stream",size:file.size,backend,createdAt:new Date().toISOString(),sampleHash:await fingerprint(file)};
      staged.push(asset);
      if(backend==="opfs"){
        const h=await (await mediaDirectory(scope)).getFileHandle(id,{create:true});
        const w=await h.createWritable();
        try{for(let offset=0;offset<file.size;offset+=4*1024*1024)await w.write(file.slice(offset,offset+4*1024*1024));await w.close();}
        catch(e){await w.abort().catch(()=>{});throw e}
        const stored=await h.getFile();await verifyCopy(file,stored);await verify?.(file,stored);
      }else{
        await transaction(["blobs"],"readwrite",tx=>tx.objectStore("blobs").add({id:assetKey(scope,id),blob:file}));
        const stored=await readLocalAsset(scope,asset);await verifyCopy(file,stored);await verify?.(file,stored);
      }
      nextAssets[role]=asset;
    }
    const db=await openPersonalStorageDB();
    try{
      const next=await new Promise<LocalProject>((resolve,reject)=>{
        const tx=db.transaction(["projects","retired"],"readwrite"),store=tx.objectStore("projects"),q=store.get(key);
        let conflict=false;
        const row:LocalProject={key,scope:{ownerId:scope.ownerId.toLowerCase(),workId:scope.workId.toLowerCase()},revision:expectedRevision+1,assets:nextAssets};
        q.onsuccess=()=>{
          const previous=q.result as LocalProject|undefined;
          if((previous?.revision??0)!==expectedRevision||ROLES.some(role=>reuse[role]&&previous?.assets[role]?.id!==reuse[role]?.id)){conflict=true;tx.abort();return;}
          recordRetired(tx,scope,previous?.assets??{},row.assets);store.put(row);
        };
        tx.oncomplete=()=>resolve(row);tx.onabort=tx.onerror=()=>reject(conflict?Error("Project changed in another tab. Reopen before restoring."):tx.error||Error("Restore commit failed."));
      });
      committed=true;return next;
    }finally{db.close()}
  }finally{if(!committed)for(const asset of staged)await clean(asset);}
}


/** Only committed superseded assets are eligible for explicit cleanup.
 * Never classify arbitrary unreferenced files as safe: they might be in-flight
 * writes by another tab or leftovers from a pre-ledger release. */
export function supersededAssets(old:LocalProject["assets"],next:LocalProject["assets"]):LocalAsset[]{
  const activeIds=new Set(Object.values(next).map(a=>a?.id));
  return ROLES.flatMap(role=>{const asset=old[role];return asset&&!activeIds.has(asset.id)?[asset]:[];});
}
function recordRetired(tx:IDBTransaction,scope:StorageScope,old:LocalProject["assets"],next:LocalProject["assets"]){
  for(const asset of supersededAssets(old,next)){
    tx.objectStore("retired").put({...asset,key:assetKey(scope,asset.id),scope:{ownerId:scope.ownerId.toLowerCase(),workId:scope.workId.toLowerCase()},retiredAt:new Date().toISOString()} satisfies RetiredAsset);
  }
}
export function projectBytes(p:LocalProject|null|undefined){return Object.values(p?.assets??{}).reduce((sum,a)=>sum+(a?.size??0),0);}
export async function ownerStorageSummary(ownerId:string){
  if(!UUID.test(ownerId))throw Error("Invalid owner.");
  const prefix=ownerId.toLowerCase()+"/";
  const range=IDBKeyRange.bound(prefix,prefix+"\uffff");
  const [projects,retired]=await Promise.all([
    transaction<LocalProject[]>(["projects"],"readonly",tx=>tx.objectStore("projects").getAll(range)),
    transaction<RetiredAsset[]>(["retired"],"readonly",tx=>tx.objectStore("retired").getAll(range))
  ]);
  return {projects,retired,activeBytes:projects.reduce((n,p)=>n+projectBytes(p),0),retiredBytes:retired.reduce((n,a)=>n+a.size,0)};
}
export async function removeActiveAsset(scope:StorageScope,role:MediaRole,expectedRevision:number){
  const key=scopeKey(scope);
  if(!ROLES.includes(role))throw Error("Invalid media role.");
  const db=await openPersonalStorageDB();
  try{return await new Promise<LocalProject>((resolve,reject)=>{
    const tx=db.transaction(["projects","retired"],"readwrite"),store=tx.objectStore("projects"),q=store.get(key);
    let next:LocalProject,conflict=false;
    q.onsuccess=()=>{
      const previous=q.result as LocalProject|undefined;
      if(!previous||previous.revision!==expectedRevision||!previous.assets[role]){conflict=true;tx.abort();return;}
      const assets={...previous.assets};delete assets[role];
      next={...previous,assets,revision:previous.revision+1};
      recordRetired(tx,scope,previous.assets,assets);store.put(next);
    };
    tx.oncomplete=()=>resolve(next);tx.onabort=tx.onerror=()=>reject(conflict?Error("Project changed. Reopen before removing media."):tx.error||Error("Remove failed."));
  });}finally{db.close()}
}
export async function cleanRetiredAsset(ownerId:string,key:string){
  if(!UUID.test(ownerId)||!key.startsWith(ownerId.toLowerCase()+"/"))throw Error("Invalid cleanup scope.");
  const row=await transaction<RetiredAsset|undefined>(["retired"],"readonly",tx=>tx.objectStore("retired").get(key));
  if(!row||row.scope.ownerId!==ownerId.toLowerCase()||assetKey(row.scope,row.id)!==key)throw Error("Retired media is no longer available.");
  const current=await loadLocalProject(row.scope);
  if(Object.values(current?.assets??{}).some(a=>a?.id===row.id))throw Error("Media is still active and cannot be removed.");
  // Retired IDs cannot be promoted by any current write path: restoration
  // accepts reused IDs only if they are already active at the CAS revision.
  if(row.backend==="opfs"){
    try{await (await mediaDirectory(row.scope)).removeEntry(row.id);}
    catch(e){if(!(e instanceof DOMException&&e.name==="NotFoundError"))throw e;}
  }else{
    await transaction(["blobs"],"readwrite",tx=>tx.objectStore("blobs").delete(key));
  }
  await transaction(["retired"],"readwrite",tx=>tx.objectStore("retired").delete(key));
  return row.size;
}
export async function requestLocalPersistence(){
  return typeof navigator.storage?.persist==="function"?navigator.storage.persist():false;
}
export async function checkStorageRoom(bytes:number){
  if(!Number.isFinite(bytes)||bytes<=0)return;
  const estimate=await localStorageEstimate().catch(()=>null);
  if(estimate&&estimate.quota!==null&&estimate.usage!==null&&bytes>estimate.quota-estimate.usage)
    throw Error("Not enough estimated browser storage. Save a backup and free up space before retrying.");
}
