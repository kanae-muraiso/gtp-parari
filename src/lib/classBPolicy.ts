/** CLASS B policy: a billable unit is one dated class session in a calendar month.
 * Sessions are aggregated across every business owned by the operator.
 * The first five-session block is the bundled CLASS + WRITERS B package. */
export const CLASS_B_BLOCK_PRICE_JPY = 1000;
export const CLASS_B_OCCURRENCES_PER_BLOCK = 5;
export const CLASS_B_INCLUDES_WRITERS_B = true;
export const CLASS_B_CLASS_MEMBER_LIMIT = 30;
export const CLASS_B_MONTHLY_EVENT_LIMIT = 3;
export const CLASS_B_EVENT_CAPACITY = 50;
export const CLASS_B_SALES_FEE_BPS = 500;

export function classBOccurrenceAllowance(quantity: number): number {
  if (!Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > Math.floor(Number.MAX_SAFE_INTEGER / CLASS_B_OCCURRENCES_PER_BLOCK)) return 0;
  return quantity * CLASS_B_OCCURRENCES_PER_BLOCK;
}

export function classBMonthlyPrice(quantity: number): number {
  if (!Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > Math.floor(Number.MAX_SAFE_INTEGER / CLASS_B_BLOCK_PRICE_JPY)) return 0;
  return quantity * CLASS_B_BLOCK_PRICE_JPY;
}

export function classBBlocksRequired(monthlySessions: number): number {
  if (!Number.isSafeInteger(monthlySessions) || monthlySessions < 0) return 0;
  // An active CLASS package has a one-block minimum, even in a month with no
  // scheduled sessions; that block includes WRITERS B.
  return Math.max(1, Math.ceil(monthlySessions / CLASS_B_OCCURRENCES_PER_BLOCK));
}
