// VIDEO MIXER uses the existing PLUS subscription, not a second product.
// Explicit release flags keep preview testing and live charging separate.
import { WRITERS_B_MONTHLY_PRICE_JPY } from "./writersPricing";
import { PLAN_ENTITLEMENTS } from "./plan";
export const VIDEO_MIXER_PATH="/video-mixer";
export const VIDEO_WORKSPACE_PATH="/my/video-mixer";
export const VIDEO_MIXER_USD_CENTS=PLAN_ENTITLEMENTS.plus.monthlyPriceUsd*100;
export type VideoCurrency="jpy"|"usd";
export function videoCurrencyForLanguage(language:"ja"|"en"):VideoCurrency{return language==="ja"?"jpy":"usd";}
export type PlusInterval="month"|"year";
export function videoPriceAmount(currency:VideoCurrency,interval:PlusInterval="month"){return (currency==="jpy"?WRITERS_B_MONTHLY_PRICE_JPY:VIDEO_MIXER_USD_CENTS)*(interval==="year"?10:1);}
export function annualPlusPriceId(currency:unknown,env:Record<string,string|undefined>){return currency==="jpy"?env.STRIPE_PLUS_JPY_ANNUAL_PRICE_ID:currency==="usd"?env.STRIPE_PLUS_USD_ANNUAL_PRICE_ID:undefined;}
export function annualPlusAvailability(env:Record<string,string|undefined>){const monthly=videoSalesAvailability(env);return {jpy:monthly.jpy&&!!annualPlusPriceId("jpy",env),usd:monthly.usd&&!!annualPlusPriceId("usd",env)};}
export function videoSalesMode(env:Record<string,string|undefined>){
  const key=env.STRIPE_SECRET_KEY??"";
  if(env.VERCEL_ENV==="production"&&env.PARARI_VIDEO_SALES_ENABLED==="1"&&/^(sk|rk)_live_/.test(key))return "live";
  if(env.VERCEL_ENV!=="production"&&env.PARARI_VIDEO_TEST_CHECKOUT==="1"&&/^(sk|rk)_test_/.test(key))return "test";
  return "closed";
}
export function videoUsdPriceId(env:Record<string,string|undefined>){return env.STRIPE_VIDEO_USD_PRICE_ID||env.STRIPE_PLUS_PRICE_ID;}
export function videoSalesAvailability(env:Record<string,string|undefined>){
  const mode=videoSalesMode(env);
  return {mode,jpy:mode!=="closed"&&!!env.STRIPE_PLUS_JPY_PRICE_ID,usd:mode!=="closed"&&env.PARARI_VIDEO_USD_ENABLED==="1"&&!!videoUsdPriceId(env)};
}
export function videoCheckoutPrice(currency:unknown,env:Record<string,string|undefined>,interval:PlusInterval="month"){
  if(interval==="year"){const a=annualPlusAvailability(env);return currency==="jpy"&&a.jpy||currency==="usd"&&a.usd?annualPlusPriceId(currency,env):undefined;}
  const config=videoSalesAvailability(env);
  if(currency==="jpy"&&config.jpy)return env.STRIPE_PLUS_JPY_PRICE_ID;
  if(currency==="usd"&&config.usd)return videoUsdPriceId(env);
  return undefined;
}
export function videoCheckoutOrigin(appUrl:string,requestOrigin:string){
  try{
    const configured=new URL(appUrl),request=new URL(requestOrigin);
    if(configured.protocol!=="https:"||configured.username||configured.password||configured.pathname!=="/"||configured.search||configured.hash||request.protocol!=="https:"||request.username||request.password||request.pathname!=="/"||request.search||request.hash)return null;
    if(configured.origin===request.origin)return request.origin;
    // Permit only the two known production hosts; never accept arbitrary return origins.
    const productionHosts=new Set(["https://parari.app","https://www.parari.app"]);
    return productionHosts.has(configured.origin)&&productionHosts.has(request.origin)?request.origin:null;
  }catch{return null}
}
export function videoCheckoutReturn(origin:string,language?:"ja"|"en"){const suffix=language?"&lang="+language:"";return {success:origin+VIDEO_MIXER_PATH+"?checkout=success&session_id={CHECKOUT_SESSION_ID}"+suffix,cancel:origin+VIDEO_MIXER_PATH+"?checkout=cancel"+suffix};}
