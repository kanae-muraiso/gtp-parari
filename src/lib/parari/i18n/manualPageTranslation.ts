import {isCompletePageEdition,type PageTranslationManifest,type PageTranslationEdition} from "./pageContentLocale";
import {isUiLocale,type UiLocale} from "./locale";

// Manual and external-AI inputs share one versioned draft contract.
export function emptyManualDraft(manifest:PageTranslationManifest,target:UiLocale):PageTranslationEdition{
 return {version:1,pageId:manifest.pageId,grammarVersion:manifest.grammarVersion,sourceRevision:manifest.sourceRevision,locale:target,status:"draft",values:Object.fromEntries(manifest.fields.map(f=>[f.id,""]))};
}
export function readManualDraft(input:string,manifest:PageTranslationManifest,target:UiLocale):PageTranslationEdition|null{
 try{
  const draft:unknown=JSON.parse(input);
  if(!draft||typeof draft!=="object"||Array.isArray(draft))return null;
  const d=draft as PageTranslationEdition;
  if(d.version!==1||d.pageId!==manifest.pageId||d.grammarVersion!==manifest.grammarVersion||d.sourceRevision!==manifest.sourceRevision||d.locale!==target||d.status!=="draft"||!isUiLocale(target)||target===manifest.sourceLocale||!d.values||typeof d.values!=="object"||Array.isArray(d.values))return null;
  if(Object.keys(d.values).length!==manifest.fields.length||!manifest.fields.every(f=>Object.prototype.hasOwnProperty.call(d.values,f.id)&&typeof d.values[f.id]==="string"))return null;
  return {...emptyManualDraft(manifest,target),values:Object.fromEntries(manifest.fields.map(f=>[f.id,d.values[f.id]]))};
 }catch{return null;}
}
export function updateManualDraft(draft:PageTranslationEdition,fieldId:string,value:string):PageTranslationEdition{
 if(!Object.prototype.hasOwnProperty.call(draft.values,fieldId))return draft;
 return {...draft,values:{...draft.values,[fieldId]:value}};
}
export function manualDraftProgress(manifest:PageTranslationManifest,draft:PageTranslationEdition){
 return {filled:manifest.fields.filter(f=>Boolean(draft.values[f.id]?.trim())).length,total:manifest.fields.length,complete:isCompletePageEdition(manifest,draft)};
}
