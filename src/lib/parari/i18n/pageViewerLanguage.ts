import { UI_LOCALES, isUiLocale, type UiLocale } from "./locale";

// The interface language is deliberately unrelated to the PAGE opening language.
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
