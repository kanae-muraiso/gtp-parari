// The BUTTON still stores an ordinary internal URL, not a new SSOT token.
import {safeAuthReturnTo} from "@/lib/parari/auth/returnTo";
import {isUiLocale,localizedHref,type UiLocale} from "@/lib/parari/i18n/locale";
export const WORK_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type RegistrationAction="register"|"subscribe"|"continue";
export type WorkRegistrationAction=Exclude<RegistrationAction,"register">;
const registrationPath="/join/parari-registration";
export function registrationHref(action:RegistrationAction,workId?:string):string|null{
 if(action==="register")return registrationPath;
 return workId&&WORK_ID.test(workId)?"/join/work/"+workId+"?action="+action:null;
}
export function registrationLink(raw:string):{action:RegistrationAction;workId?:string}|null{
 if(raw===registrationPath)return {action:"register"};
 const m=/^\/join\/work\/([0-9a-f-]+)\?action=(subscribe|continue)$/i.exec(raw);
 return m&&WORK_ID.test(m[1])&&(m[2]==="subscribe"||m[2]==="continue")?{action:m[2],workId:m[1]}:null;
}
export function safeRegistrationOrigin(raw:string|null|undefined,fallback="/mypage"):string{
 const safe=safeAuthReturnTo(raw);
 let path:string;
 try{path=decodeURIComponent(new URL(safe,"https://parari.invalid").pathname);}catch{return fallback;}
 if(safe==="/"||/^\/(?:api|auth|login|join)(?:[/?#]|$)/i.test(path))return fallback;
 return safe;
}
export function registrationLinkInContext(href:string,origin:string,locale:UiLocale):string{
 if(!registrationLink(href))return href;
 const url=new URL(href,"https://parari.invalid");
 url.searchParams.set("returnTo",safeRegistrationOrigin(origin));
 url.searchParams.set("lang",locale);
 return url.pathname+url.search;
}
export function registrationResultHref(action:WorkRegistrationAction,workId:string,origin:string|null,locale:UiLocale):string{
 const work="/p/"+workId;
 if(action==="subscribe")return localizedHref(safeRegistrationOrigin(origin,work),locale);
 const url=new URL(work,"https://parari.invalid");
 const original=new URL(safeRegistrationOrigin(origin,work),"https://parari.invalid");
 const contentLanguage=original.searchParams.get("contentLang");
 if(isUiLocale(contentLanguage))url.searchParams.set("contentLang",contentLanguage);
 return localizedHref(url.pathname+url.search,locale);
}
export function registrationLoginHref(returnTo:string,locale:UiLocale):string {
 return "/login?"+new URLSearchParams({returnTo:safeAuthReturnTo(returnTo),lang:locale,reauth:"1"}).toString();
}
