// 2026-12-19 JST — normal reference BOOK, not a new manuscript format.
import type {ParariTemplate} from "./defaultTemplates";
export function makeStepbookTemplate(locale:string):ParariTemplate{
 const title=locale==="ja"?"新しいSTEPBOOK":"New STEPBOOK";
 return {id:"stepbook",kind:"book",title:"STEPBOOK",description:locale==="ja"?"受講者ごとに順番にPAGEを公開":"Release pages one step at a time",initialTitle:title,ssot:["[BOOK]","title: "+title,"mode: stepbook","stepRule: time","stepHours: 24","stepPass: 80","workPalette: modern","subtitle:","author:","coverImage:","cover: true","titlePage: true","toc: true","workType: book","visibility: private","sourceLocale: "+locale,"renderMode: page","defaultReadingMode: paged","physicalPagination: false","",""].join("\n")};
}
