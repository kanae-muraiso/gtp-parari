// PART: PARARI UI locale registry (2026-12-07 JST)
// The UI locale is not a work language or a billing entitlement.
export const UI_LOCALES = [
 {code:"ja",label:"日本語"},{code:"en",label:"English"},
 {code:"ko",label:"한국어"},{code:"zh-CN",label:"简体中文"},
 {code:"zh-TW",label:"繁體中文"},{code:"es",label:"Español"},
 {code:"pt-BR",label:"Português (Brasil)"},
 {code:"de",label:"Deutsch"},{code:"fr",label:"Français"},{code:"it",label:"Italiano"},
] as const;
export type UiLocale=typeof UI_LOCALES[number]["code"];
export type LegacyUiLanguage="ja"|"en";
export const UI_LOCALE_COOKIE="parari_ui_locale";
export const LEGACY_UI_LANGUAGE_KEY="parari:ui-language";
export const UI_LOCALE_EVENT="parari-ui-language-changed";
export function isUiLocale(value:unknown):value is UiLocale{return UI_LOCALES.some(x=>x.code===value);}
export function normalizeUiLocale(value:unknown):UiLocale|undefined{
 if(typeof value!=="string")return undefined;
 const tag=value.trim().replace(/_/g,"-").toLowerCase();
 const exact=UI_LOCALES.find(x=>x.code.toLowerCase()===tag);if(exact)return exact.code;
 const primary=tag.split("-")[0];
 if(primary==="zh")return /(?:^|-)(hant|tw|hk|mo)(?:-|$)/.test(tag)?"zh-TW":"zh-CN";
 if(primary==="pt")return "pt-BR";
 if(primary==="ja"||primary==="en"||primary==="ko"||primary==="es"||primary==="de"||primary==="fr"||primary==="it")return primary;
 return undefined;
}
export function preferredBrowserLocale(acceptLanguage:string|readonly string[]):UiLocale|undefined{
 const choices=typeof acceptLanguage==="string"?acceptLanguage.split(","):acceptLanguage;
 return choices.map((part,index)=>{const [tag,...params]=part.trim().split(";");const q=params.find(p=>p.trim().startsWith("q="));return {tag,weight:q?Number(q.trim().slice(2)):1,index};})
 .filter(x=>Number.isFinite(x.weight)&&x.weight>0&&x.weight<=1)
 .sort((a,b)=>b.weight-a.weight||a.index-b.index)
 .map(x=>normalizeUiLocale(x.tag)).find((x):x is UiLocale=>Boolean(x));
}
export function resolveUiLocale(explicit:unknown,saved:unknown,browser:string|readonly string[]):UiLocale{
 return normalizeUiLocale(explicit)??normalizeUiLocale(saved)??preferredBrowserLocale(browser)??"en";
}
export function legacyUiLanguage(locale:UiLocale):LegacyUiLanguage{return locale==="ja"?"ja":"en";}
export function supportedPageLocale(locale:UiLocale,supported:readonly UiLocale[]):UiLocale{
 return supported.includes(locale)?locale:supported.includes("en")?"en":supported[0]??"en";
}
export function localizedHref(path:string,locale:UiLocale):string{
 // Only internal links; preserve existing search and fragment.
 if(!path.startsWith("/")||path.startsWith("//"))throw new Error("Expected an internal path");
 const url=new URL(path,"https://parari.invalid");if(url.origin!=="https://parari.invalid")throw new Error("Expected an internal path");
 url.searchParams.set("lang",locale);return url.pathname+url.search+url.hash;
}
