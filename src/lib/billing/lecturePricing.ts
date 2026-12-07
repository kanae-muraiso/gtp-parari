// LECTURE and VIDEO MIXER sell the same existing PLUS subscription.
// Keep a single release gate and the same currency/price configuration.
import { WRITERS_B_MONTHLY_PRICE_JPY } from "./writersPricing";
import { videoSalesAvailability,videoCheckoutPrice } from "./videoMixerPricing";
export const LECTURE_MONTHLY_PRICE_JPY = WRITERS_B_MONTHLY_PRICE_JPY;
export const lectureSalesAvailability=videoSalesAvailability;
export const lectureCheckoutPrice=videoCheckoutPrice;
