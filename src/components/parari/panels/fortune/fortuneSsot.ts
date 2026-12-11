export const FORTUNE_METHODS = ["astrology", "numerology", "omikuji", "tarot", "compatibility", "iching", "nine-star", "four-pillars", "name-reading"] as const;
export const FORTUNE_STYLES = ["gentle", "practical", "mystic", "playful"] as const;
export const FORTUNE_PERIODS = ["day", "week", "month"] as const;
export type FortuneMethod = typeof FORTUNE_METHODS[number];
export type FortuneStyle = typeof FORTUNE_STYLES[number];
export type FortunePeriod = typeof FORTUNE_PERIODS[number];
export type FortuneConfig = { id: string; method: FortuneMethod; title: string; style: FortuneStyle; periods: FortunePeriod[] };
function valid<T extends string>(values: readonly T[], value: unknown): value is T { return typeof value === "string" && values.includes(value as T); }
export function parseFortunePanel(raw: string): FortuneConfig {
  let config: Record<string, unknown> = {};
  try { const value = JSON.parse(raw.split(/\r?\n/).find(line => line.startsWith("config: "))?.slice(8) ?? "{}"); if (value && typeof value === "object" && !Array.isArray(value)) config = value; } catch {}
  const periods = Array.isArray(config.periods) ? FORTUNE_PERIODS.filter(p => (config.periods as unknown[]).includes(p)) : [...FORTUNE_PERIODS];
  return { id: typeof config.id === "string" ? config.id.slice(0, 100) : "", method: valid(FORTUNE_METHODS, config.method) ? config.method : "astrology", title: typeof config.title === "string" ? config.title.slice(0, 120) : "", style: valid(FORTUNE_STYLES, config.style) ? config.style : "gentle", periods: periods.length ? periods : [...FORTUNE_PERIODS] };
}
export function serializeFortunePanel(config: FortuneConfig): string {
  return "[FORTUNE]\nconfig: " + JSON.stringify(config) + "\n[/FORTUNE]";
}
export function createFortunePanel(): string {
  return serializeFortunePanel({ id: globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36), method: "astrology", title: "", style: "gentle", periods: [...FORTUNE_PERIODS] });
}
