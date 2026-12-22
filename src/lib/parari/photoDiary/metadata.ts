// src/lib/parari/photoDiary/metadata.ts
// 2026-12-23 JST — PART: bounded, local photo capture metadata extraction.
// Never infer capture time from the file modification date.
export type CaptureMetadata = {
  capturedAt: string | null; // ISO-like local clock, not a UTC timestamp
  offset: string | null;
  latitude: number | null;
  longitude: number | null;
};
export const emptyCaptureMetadata: CaptureMetadata = {capturedAt:null,offset:null,latitude:null,longitude:null};
export const PHOTO_MAX_BYTES=20*1024*1024;
export const PHOTO_MAX_COUNT=30;

export function normalizeLocalCapture(value:string):string|null {
  const m=value.trim().match(/^(\d{4})[-:](\d{2})[-:](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if(!m)return null;
  const [,y,mo,d,h,mi,s="00"]=m;
  const year=Number(y),month=Number(mo),day=Number(d);
  if(year<1000||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||Number(h)>23||Number(mi)>59||Number(s)>59)return null;
  return y+"-"+mo+"-"+d+"T"+h+":"+mi+":"+s;
}
function normalizeOffset(value:string):string|null {
  const m=value.trim().match(/^([+-])(\d{2}):(\d{2})$/);
  return m&&Number(m[2])<=14&&Number(m[3])<60&&(Number(m[2])!==14||m[3]==="00")?value.trim():null;
}
function parseTiff(bytes:Uint8Array, start:number, end:number):CaptureMetadata {
  const result={...emptyCaptureMetadata};
  if(start<0||end>bytes.length||start+8>end)return result;
  const little=bytes[start]===0x49&&bytes[start+1]===0x49;
  if(!little&&!(bytes[start]===0x4d&&bytes[start+1]===0x4d))return result;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const valid=(p:number,n:number)=>Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=start&&n>=0&&p+n<=end;
  const u16=(p:number)=>valid(p,2)?view.getUint16(p,little):0;
  const u32=(p:number)=>valid(p,4)?view.getUint32(p,little):0;
  if(u16(start+2)!==42)return result;
  type Entry={type:number,count:number,value:number};
  function ifd(offset:number):Map<number,Entry>{
    const out=new Map<number,Entry>(),p=start+offset;
    if(offset<8||!valid(p,2))return out;
    const n=u16(p);
    if(n>512||!valid(p+2,n*12))return out;
    for(let i=0;i<n;i++){
      const at=p+2+12*i,type=u16(at+2),count=u32(at+4);
      const unit=({1:1,2:1,3:2,4:4,5:8,7:1} as Record<number,number>)[type];
      if(!unit||count>65536)continue;
      const length=unit*count,value=length<=4?at+8:start+u32(at+8);
      if(valid(value,length))out.set(u16(at),{type,count,value});
    }
    return out;
  }
  function ascii(entry:Entry|undefined){
    if(!entry||entry.type!==2||entry.count>128)return "";
    return String.fromCharCode(...bytes.subarray(entry.value,entry.value+entry.count)).replace(/\0.*$/,"").trim();
  }
  function pointer(entry:Entry|undefined){return entry?.type===4&&entry.count===1?u32(entry.value):0;}
  function coordinate(entry:Entry|undefined,ref:string,positive:string,negative:string,max:number):number|null {
    if(!entry||entry.type!==5||entry.count!==3||![positive,negative].includes(ref))return null;
    const parts:number[]=[];
    for(let i=0;i<3;i++){const a=u32(entry.value+i*8),b=u32(entry.value+i*8+4);if(!b)return null;parts.push(a/b);}
    if(parts[1]>=60||parts[2]>=60)return null;
    const degree=parts[0]+parts[1]/60+parts[2]/3600;
    return degree<=max?(ref===negative?-degree:degree):null;
  }
  const root=ifd(u32(start+4)),exif=ifd(pointer(root.get(0x8769))),gps=ifd(pointer(root.get(0x8825)));
  result.capturedAt=normalizeLocalCapture(ascii(exif.get(0x9003)));
  result.offset=result.capturedAt?normalizeOffset(ascii(exif.get(0x9011))):null;
  result.latitude=coordinate(gps.get(2),ascii(gps.get(1)),"N","S",90);
  result.longitude=coordinate(gps.get(4),ascii(gps.get(3)),"E","W",180);
  if(result.latitude===null||result.longitude===null){result.latitude=null;result.longitude=null;}
  return result;
}
function isExif(bytes:Uint8Array,i:number){return i+6<=bytes.length&&bytes[i]===69&&bytes[i+1]===120&&bytes[i+2]===105&&bytes[i+3]===102&&bytes[i+4]===0&&bytes[i+5]===0;}
export function readCaptureMetadata(bytes:Uint8Array):CaptureMetadata {
  if(bytes.length<8||bytes.length>PHOTO_MAX_BYTES)return {...emptyCaptureMetadata};
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes[0]===0xff&&bytes[1]===0xd8){
    for(let i=2;i+4<=bytes.length;){
      if(bytes[i++]!==0xff)break;
      while(i<bytes.length&&bytes[i]===0xff)i++;
      if(i>=bytes.length)break;
      const marker=bytes[i++];
      if(marker===0xda||marker===0xd9)break;
      if(marker===1||(marker>=0xd0&&marker<=0xd7))continue;
      if(i+2>bytes.length)break;
      const length=v.getUint16(i,false);
      if(length<2||i+length>bytes.length)break;
      if(marker===0xe1&&isExif(bytes,i+2)&&length>=16)return parseTiff(bytes,i+8,i+length);
      i+=length;
    }
  }else if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10){
    for(let i=8;i+12<=bytes.length;){
      const length=v.getUint32(i,false);
      if(length>bytes.length-i-12)break;
      if(String.fromCharCode(...bytes.subarray(i+4,i+8))==="eXIf")return parseTiff(bytes,i+8,i+8+length);
      i+=length+12;
    }
  }else if(String.fromCharCode(...bytes.subarray(4,8))==="ftyp"){
    // HEIF/HEIC contains an embedded TIFF Exif item. Prefer the Exif marker
    // where present, then validate a bounded TIFF candidate. Fragmented items
    // may have no contiguous TIFF payload; those are intentionally unknown.
    let candidates=0;
    for(let i=0;i+8<=bytes.length&&candidates<64;i++){
      const tiff=(bytes[i]===0x49&&bytes[i+1]===0x49&&bytes[i+2]===42&&bytes[i+3]===0)||(bytes[i]===0x4d&&bytes[i+1]===0x4d&&bytes[i+2]===0&&bytes[i+3]===42);
      if(!tiff)continue;
      candidates++;
      const found=parseTiff(bytes,i,bytes.length);
      if(found.capturedAt||found.latitude!==null)return found;
    }
  }
  return {...emptyCaptureMetadata};
}
export async function captureMetadata(file:File):Promise<CaptureMetadata>{
  if(file.size>PHOTO_MAX_BYTES)return {...emptyCaptureMetadata};
  try{return readCaptureMetadata(new Uint8Array(await file.arrayBuffer()));}
  catch{return {...emptyCaptureMetadata};}
}
export type DatedPhoto={id:string; capturedAt:string|null};
export function groupPhotos<T extends DatedPhoto>(photos:readonly T[],singlePage=false):Array<{day:string|null;photos:T[]}>{
  const sorted=photos.map((photo,index)=>({photo,index})).sort((a,b)=>{
    const x=a.photo.capturedAt,y=b.photo.capturedAt;
    return x&&y?(x<y?-1:x>y?1:a.index-b.index):x?-1:y?1:a.index-b.index;
  }).map(x=>x.photo);
  if(singlePage)return sorted.length?[{day:null,photos:sorted}]:[];
  const groups:Array<{day:string|null;photos:T[]}>=[];
  for(const p of sorted){
    const day=p.capturedAt?.slice(0,10)??null,last=groups[groups.length-1];
    if(last&&last.day===day)last.photos.push(p);
    else groups.push({day,photos:[p]});
  }
  return groups;
}
