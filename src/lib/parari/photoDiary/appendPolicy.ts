// src/lib/parari/photoDiary/appendPolicy.ts
// 2026-12-23 JST — PART: append selection and stable image identity.
// This is transient planning only. The existing manuscript is the sole saved source.
export type DiaryPageOption={id:string;title:string;day:string|null};
export function captureDayFromTitle(title:string):string|null {
  const match=title.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|$)/);
  if(!match)return null;
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  return year>=1000&&month>=1&&month<=12&&day>=1&&day<=new Date(Date.UTC(year,month,0)).getUTCDate()?match[0].trim():null;
}
export function suggestDiaryPage(day:string|null,pages:readonly DiaryPageOption[]):string{
  if(!day)return "";
  const matches=pages.filter(page=>page.day===day);
  return matches.length===1?matches[0].id:"";
}
// UUID v8 from the exact compressed JPEG digest. No coordinates or timestamps.
export function digestUuid(digest:string):string{
  if(!/^[a-f0-9]{64}$/.test(digest))throw new Error("Invalid image digest");
  const chars=digest.slice(0,32).split("");
  chars[12]="8";chars[16]=((Number.parseInt(chars[16],16)&3)|8).toString(16);
  const raw=chars.join("");
  return [raw.slice(0,8),raw.slice(8,12),raw.slice(12,16),raw.slice(16,20),raw.slice(20)].join("-");
}
export function appendRawPanels(source:string,panels:string):string{
  if(!panels)return source;
  // Do not reconstruct prior SSOT. Add a separator only; the caller validates
  // the existing parser's result before sending it to the normal update API.
  return source+(source.endsWith("\n\n")?"":source.endsWith("\n")?"\n":"\n\n")+panels+"\n";
}
