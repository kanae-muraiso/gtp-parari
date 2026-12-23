// Pure schema for preview-only fallback: no arbitrary URLs, bytes or video files.
export function parseServerReelRequest(value:unknown){
  if(!value||typeof value!=="object")return null;
  const x=value as Record<string,unknown>;
  if(typeof x.workId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.workId)||!Array.isArray(x.photoIds)||x.photoIds.length<1||x.photoIds.length>20||
    x.photoIds.some(v=>typeof v!=="string"||!/^page-\d{1,4}-photo-\d{1,4}$/.test(v))||new Set(x.photoIds).size!==x.photoIds.length||
    typeof x.seconds!=="number"||!Number.isInteger(x.seconds)||x.seconds<2||x.seconds>6||x.includeCaptions!==false)return null;
  return {workId:x.workId,photoIds:x.photoIds as string[],seconds:x.seconds};
}
