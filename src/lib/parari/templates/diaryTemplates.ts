// A purpose-specific BOOK format; dated PAGEs and shared permissions remain the existing mechanisms.
export type DiaryMode="personal"|"exchange";
export function readDiaryMode(source:string|null|undefined):DiaryMode|null{
 const lines=String(source??"").trimStart().split(/\r?\n/);
 if(!/^\[(?:BOOK|BOOKINFO)(?=[:\s\]])[^\]]*\]/i.test(lines[0]??""))return null;
 for(const line of lines.slice(1)){
  if(!line.trim()||!/^\s*[A-Za-z][A-Za-z0-9_]*\s*:/.test(line))break;
  const value=line.match(/^\s*diaryMode\s*:\s*(personal|exchange)\s*$/i)?.[1]?.toLowerCase();
  if(value==="personal"||value==="exchange")return value;
 }
 return null;
}
export function makeDiaryTemplate(mode:DiaryMode,title:string){
 const name=title.replace(/[\r\n\u0000-\u001f]/g," ").trim().slice(0,120)|| (mode==="personal"?"Diary":"Exchange diary");
 return {id:mode==="personal"?"diary":"exchange-diary",kind:"book" as const,title:name,description:"",initialTitle:name,ssot:[
  "[BOOK] "+name,"title: "+name,"subtitle:","author:","coverImage:","cover: false","titlePage: false","toc: true","workType: book","visibility: private","renderMode: scroll","defaultReadingMode: scroll","physicalPagination: false","diaryMode: "+mode,"",""
 ].join("\n")};
}
export function availableDiaryModes(diary:boolean,exchange:boolean):DiaryMode[]{
 return [...(diary?["personal" as const]:[]),...(exchange?["exchange" as const]:[])];
}
