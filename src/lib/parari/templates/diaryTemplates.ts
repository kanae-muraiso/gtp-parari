import {readBookPurpose} from "../book/mode";
// A purpose-specific BOOK format; dated PAGEs and shared permissions remain the existing mechanisms.
export type DiaryMode="personal"|"exchange";
export function readDiaryMode(source:string|null|undefined):DiaryMode|null{
 const purpose=readBookPurpose(source)
 return purpose.mode==="diary"?purpose.diaryMode:null
}
export function makeDiaryTemplate(mode:DiaryMode,title:string){
 const name=title.replace(/[\r\n\u0000-\u001f]/g," ").trim().slice(0,120)|| (mode==="personal"?"Diary":"Exchange diary");
 return {id:mode==="personal"?"diary":"exchange-diary",kind:"book" as const,title:name,description:"",initialTitle:name,ssot:[
  "[BOOK] "+name,"mode: diary","diaryMode: "+mode,"title: "+name,"subtitle:","author:","coverImage:","cover: false","titlePage: false","toc: true","visibility: private","renderMode: scroll","defaultReadingMode: scroll","physicalPagination: false","",""
 ].join("\n")};
}
export function availableDiaryModes(diary:boolean,exchange:boolean):DiaryMode[]{
 return [...(diary?["personal" as const]:[]),...(exchange?["exchange" as const]:[])];
}
