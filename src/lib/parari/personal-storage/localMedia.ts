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
const DB = "parari-personal-storage-v1";
const ROLES: MediaRole[] = ["videoA", "videoB", "masterAudio", "export"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validateScope(scope: StorageScope) {
  if (!UUID.test(scope.ownerId) || !UUID.test(scope.workId)) throw new Error("A valid owner and work UUID are required.");
}
function scopeKey(scope: StorageScope) { validateScope(scope); return scope.ownerId.toLowerCase() + "/" + scope.workId.toLowerCase(); }
function assetKey(scope: StorageScope, id: string) { if (!UUID.test(id)) throw new Error("Invalid asset ID."); return scopeKey(scope) + "/" + id; }
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const q=indexedDB.open(DB,1);
    q.onupgradeneeded=()=>{q.result.createObjectStore("projects",{keyPath:"key"});q.result.createObjectStore("blobs",{keyPath:"id"});};
    q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(new Error("Close other PARARI tabs to continue."));
  });
}
async function transaction<T>(stores:string[], mode:IDBTransactionMode, callback:(tx:IDBTransaction)=>IDBRequest<T>):Promise<T>{
  const db=await openDB();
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
    const db=await openDB();
    try{return await new Promise<LocalProject>((resolve,reject)=>{
      const tx=db.transaction(["projects"],"readwrite"),store=tx.objectStore("projects"),q=store.get(key);
      let next:LocalProject, conflict=false;
      q.onsuccess=()=>{
        const previous=q.result as ProjectRow|undefined;
        if((previous?.revision??0)!==expectedRevision){conflict=true;tx.abort();return}
        next={key,scope:{ownerId:scope.ownerId.toLowerCase(),workId:scope.workId.toLowerCase()},revision:expectedRevision+1,assets:{...previous?.assets,[role]:asset}};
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
    const db=await openDB();
    try{
      const next=await new Promise<LocalProject>((resolve,reject)=>{
        const tx=db.transaction(["projects"],"readwrite"),store=tx.objectStore("projects"),q=store.get(key);
        let conflict=false;
        const row:LocalProject={key,scope:{ownerId:scope.ownerId.toLowerCase(),workId:scope.workId.toLowerCase()},revision:expectedRevision+1,assets:nextAssets};
        q.onsuccess=()=>{if((q.result?.revision??0)!==expectedRevision){conflict=true;tx.abort();return;}store.put(row)};
        tx.oncomplete=()=>resolve(row);tx.onabort=tx.onerror=()=>reject(conflict?Error("Project changed in another tab. Reopen before restoring."):tx.error||Error("Restore commit failed."));
      });
      committed=true;return next;
    }finally{db.close()}
  }finally{if(!committed)for(const asset of staged)await clean(asset);}
}
