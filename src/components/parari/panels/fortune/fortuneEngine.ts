import type { FortuneConfig, FortunePeriod } from "./fortuneSsot";
export type Day = { year: number; month: number; day: number };
export function parseBirth(value: string): Day | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1900 || year > 9999) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() + 1 === month && d.getUTCDate() === day ? { year, month, day } : null;
}
export function localDay(date = new Date()): Day { return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() }; }
export function dayKey(d: Day): string { return [d.year, String(d.month).padStart(2,"0"), String(d.day).padStart(2,"0")].join("-"); }
export function periodStart(day: Day, period: FortunePeriod): Day {
  const d = new Date(Date.UTC(day.year, day.month - 1, period === "month" ? 1 : day.day));
  if (period === "week") d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth()+1, day: d.getUTCDate() };
}
// Conventional approximate tropical zodiac date bands; not a computed natal chart.
export function zodiac(d: Day): number {
  const boundaries = [20,19,21,20,21,22,23,23,23,24,23,22];
  return (d.month + 8 + (d.day >= boundaries[d.month-1] ? 1 : 0)) % 12;
}
export function reduceNumber(n: number): number { while(n > 9) n = String(n).split("").reduce((s,v)=>s+Number(v),0); return n; }
export function lifePath(d: Day): number { return reduceNumber(dayKey(d).replace(/-/g,"").split("").reduce((s,v)=>s+Number(v),0)); }
export function personalNumber(birth: Day, day: Day, period: FortunePeriod): number {
  const year = reduceNumber(birth.month + birth.day + day.year);
  const month = reduceNumber(year + day.month);
  return period === "month" ? month : reduceNumber(month + day.day);
}
export function hash(value: string): number {
  let h = 2166136261;
  for(let i=0;i<value.length;i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}
export type FortuneResult = { theme: number; variant: number; sign?: number; number?: number; fortune?: number; start: string };
export function calculate(config: FortuneConfig, birth: Day | null, today: Day, period: FortunePeriod, drawSeed = ""): FortuneResult | null {
  const start = periodStart(today, period), key = dayKey(start);
  const seed = hash([config.id, config.method, config.style, birth ? dayKey(birth) : drawSeed, period, key].join("|"));
  if(config.method === "omikuji") return { theme: seed % 6, variant: (seed >>> 8) % 4, fortune: (seed >>> 16) % 5, start:key };
  if(!birth || dayKey(birth) > dayKey(today)) return null;
  if(config.method === "numerology") {
    const n = personalNumber(birth,start,period);
    return { theme:(n-1)%6, variant:seed%4, number:lifePath(birth), start:key };
  }
  const sign = zodiac(birth), current = zodiac(start);
  const relation = (current-sign+12)%12;
  // Editorial entertainment theme: retain the approximate solar relation, but rotate by civil period.
  const ordinal=Math.floor(Date.UTC(start.year,start.month-1,start.day)/86400000);
  const cycle=period==="day"?ordinal:period==="week"?Math.floor((ordinal+3)/7):start.year*12+start.month-1;
  return { theme:((relation+cycle)%6+6)%6, variant:seed%4, sign, start:key };
}
