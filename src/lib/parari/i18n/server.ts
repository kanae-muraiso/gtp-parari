import {cookies,headers} from "next/headers";
import {UI_LOCALE_COOKIE,resolveUiLocale} from "./locale";
// Request-local SSR locale. No mutation of cookies while rendering.
export async function requestUiLocale(explicit:unknown){
 const [jar,requestHeaders]=await Promise.all([cookies(),headers()]);
 return resolveUiLocale(explicit,jar.get(UI_LOCALE_COOKIE)?.value,requestHeaders.get("accept-language")??"");
}
