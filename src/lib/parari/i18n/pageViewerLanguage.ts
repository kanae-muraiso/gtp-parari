import { UI_LOCALES, isUiLocale, type UiLocale } from "./locale";

// UI language is a preference, never an explicit content-language override.
export function explicitContentLanguage(search:string):UiLocale|null{
  const value=new URLSearchParams(search).get("contentLang");
  return isUiLocale(value)?value:null;
}

const originalLabels:Record<UiLocale,string>={
  ja:"原文",en:"Original",ko:"원문","zh-CN":"原文","zh-TW":"原文",
  es:"Original","pt-BR":"Original",de:"Original",fr:"Original",it:"Original"
};

export function contentLanguageOptions(sourceLocale:UiLocale,availableLocales:readonly UiLocale[],uiLocale:UiLocale){
  const original=UI_LOCALES.find(l=>l.code===sourceLocale);
  if(!original)return [];
  return [{code:original.code,label:original.label+" ("+originalLabels[uiLocale]+")"},
    ...UI_LOCALES.filter(l=>l.code!==sourceLocale&&availableLocales.includes(l.code))];
}

export type PageOpeningLanguage="original"|"visitor"|UiLocale;
export function isPageOpeningLanguage(value:unknown):value is PageOpeningLanguage{
  return value==="original"||value==="visitor"||isUiLocale(value);
}
export function resolveOpeningLanguage(source:UiLocale,policy:unknown,explicit:unknown,visitor:unknown):UiLocale{
  if(isUiLocale(explicit))return explicit;
  if(policy==="visitor")return isUiLocale(visitor)?visitor:source;
  return isUiLocale(policy)?policy:source;
}
