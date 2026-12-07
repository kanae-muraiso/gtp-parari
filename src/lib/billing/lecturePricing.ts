import { WRITERS_B_MONTHLY_PRICE_JPY } from "./writersPricing";
export const LECTURE_MONTHLY_PRICE_JPY = WRITERS_B_MONTHLY_PRICE_JPY;
export function lectureSalesAvailability(env:Record<string,string|undefined>) {
 const key=env.STRIPE_SECRET_KEY??"";
 const mode=env.VERCEL_ENV==="production"&&env.PARARI_LECTURE_SALES_ENABLED==="1"&&/^(sk|rk)_live_/.test(key)?"live":env.VERCEL_ENV!=="production"&&env.PARARI_LECTURE_TEST_CHECKOUT==="1"&&/^(sk|rk)_test_/.test(key)?"test":"closed";
 return {mode,jpy:mode!=="closed"&&!!env.STRIPE_PLUS_JPY_PRICE_ID,usd:false};
}
