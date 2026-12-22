// src/lib/parari/photoDiary/geoIndex.ts
// 2026-12-23 JST — PART: local-only nearby-city suggestions from GeoNames.
// No original photo coordinate is sent to the server or written to SSOT.
export const GEO_DATA_VERSION="20261222";
export const GEO_MAX_DISTANCE_KM=15;
const GEO_BASE="/photo-diary-geonames/"+GEO_DATA_VERSION;
const earthRadiusKm=6371.0088;
const toRadians=Math.PI/180;
export type GeoRegion=readonly [country:string,region:string];
export type GeoPoint=readonly [latitude:number,longitude:number,name:string,regionIndex:number];
export type GeoManifest={version:string;pointCount:number;shardCount:number;regions:GeoRegion[]};
export type GeoCandidate={name:string;region:string;country:string;distanceKm:number};
export type GeoIndex={
  // A three-dimensional unit sphere avoids longitude-wrap and pole errors.
  vectors:Float64Array;
  points:readonly GeoPoint[];
  regions:readonly GeoRegion[];
};
export function validPhotoCoordinate(latitude:unknown,longitude:unknown):boolean{
  return typeof latitude==="number"&&typeof longitude==="number"&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180;
}
function validLabel(value:unknown):value is string{
  return typeof value==="string"&&value.length<=120&&!/[\u0000-\u001f\u007f]/.test(value);
}
export function makeGeoIndex(points:readonly GeoPoint[],regions:readonly GeoRegion[]):GeoIndex{
  if(!points.length||points.length>100000||!regions.length||regions.length>5000)throw Error("Invalid location index size");
  for(const region of regions){
    if(!Array.isArray(region)||region.length!==2||typeof region[0]!=="string"||!/^[A-Z]{2}$/.test(region[0])||!validLabel(region[1]))throw Error("Invalid location region");
  }
  const vectors=new Float64Array(points.length*3);
  points.forEach((point,index)=>{
    if(!Array.isArray(point)||point.length!==4||!validPhotoCoordinate(point[0],point[1])||!validLabel(point[2])||!point[2].trim()||!Number.isInteger(point[3])||point[3]<0||point[3]>=regions.length)throw Error("Invalid location point");
    const lat=point[0]*toRadians,lon=point[1]*toRadians,cos=Math.cos(lat);
    vectors[index*3]=cos*Math.cos(lon);vectors[index*3+1]=cos*Math.sin(lon);vectors[index*3+2]=Math.sin(lat);
  });
  return {points,regions,vectors};
}
export function nearestGeoCandidate(index:GeoIndex,latitude:number|null,longitude:number|null):GeoCandidate|null{
  if(!validPhotoCoordinate(latitude,longitude))return null;
  const lat=latitude!*toRadians,lon=longitude!*toRadians;
  const x=Math.cos(lat)*Math.cos(lon),y=Math.cos(lat)*Math.sin(lon),z=Math.sin(lat);
  let best=-1,score=Math.cos(GEO_MAX_DISTANCE_KM/earthRadiusKm);
  for(let i=0;i<index.points.length;i++){
    const dot=x*index.vectors[i*3]+y*index.vectors[i*3+1]+z*index.vectors[i*3+2];
    if(dot>score){best=i;score=dot;}
  }
  if(best<0)return null; // Far away, on water or absent from this city dataset.
  const point=index.points[best],region=index.regions[point[3]];
  return {name:point[2],region:region[1],country:region[0],distanceKm:earthRadiusKm*Math.acos(Math.min(1,Math.max(-1,score)))};
}
export function formatGeoCandidate(candidate:GeoCandidate,locale:string):string{
  let country=candidate.country;
  try{country=new Intl.DisplayNames([locale],{type:"region"}).of(candidate.country)??country;}catch{/* older browser: ISO country code */}
  const seen=new Set<string>();
  return [candidate.name,candidate.region,country].filter(value=>{
    const key=value.trim().toLocaleLowerCase();
    if(!key||seen.has(key))return false;
    seen.add(key);return true;
  }).join(", ").slice(0,120);
}
export function effectivePhotoPlace(manual:string|undefined,common:string,suggested:string|null|undefined,includeSuggestions:boolean):string{
  // Explicitly empty individual override means "do not save a location".
  return (manual??(common.trim()||(includeSuggestions?suggested??"":""))).replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,120);
}
export function unifiedPhotoPlace(values:readonly string[]):string{
  if(!values.length||!values[0]||values.some(value=>value!==values[0]))return "";
  return values[0];
}
let indexPromise:Promise<GeoIndex>|null=null;
export function loadGeoIndex():Promise<GeoIndex>{
  if(indexPromise)return indexPromise;
  indexPromise=(async()=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
    try{
      async function get(path:string):Promise<unknown>{
        // Every visitor requests exactly the same paths. The coordinates
        // never appear in a URL, header, request body or analytics event.
        const response=await fetch(GEO_BASE+"/"+path,{cache:"force-cache",credentials:"same-origin",referrerPolicy:"no-referrer",signal:controller.signal});
        if(!response.ok)throw Error("Location index unavailable");
        return response.json();
      }
      const manifest=await get("index.json") as GeoManifest;
      if(manifest?.version!==GEO_DATA_VERSION||!Number.isInteger(manifest.pointCount)||manifest.pointCount<50000||manifest.pointCount>100000||manifest.shardCount!==12||!Array.isArray(manifest.regions))throw Error("Location index is invalid");
      const shards=await Promise.all(Array.from({length:12},(_,i)=>get("cities-"+String(i).padStart(2,"0")+".json")));
      if(shards.some(shard=>!Array.isArray(shard)))throw Error("Location index is invalid");
      const points=(shards as GeoPoint[][]).flat();
      if(points.length!==manifest.pointCount)throw Error("Location index is incomplete");
      return makeGeoIndex(points,manifest.regions);
    }finally{clearTimeout(timer);}
  })().catch(error=>{indexPromise=null;throw error;});
  return indexPromise;
}
