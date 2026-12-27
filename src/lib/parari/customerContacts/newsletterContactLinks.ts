// 2026-12-27 JST — PART: Existing same-origin authentication continuation.
import {WORK_ID,safeRegistrationOrigin} from "@/lib/parari/workSubscriptions/links";
import {localizedHref,type UiLocale} from "@/lib/parari/i18n/locale";
export function newsletterContactHref(bookId:string,mode:"join"|"manage",origin:string,locale:UiLocale){
 if(!WORK_ID.test(bookId))return null;
 const query=new URLSearchParams({mode,returnTo:safeRegistrationOrigin(origin,"/p/"+bookId)});
 return localizedHref("/join/newsletter/"+bookId+"?"+query.toString(),locale);
}
