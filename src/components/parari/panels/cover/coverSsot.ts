// src/components/parari/panels/cover/coverSsot.ts
// 2026-12-16 JST — PART: Normal PAGE's closed COVER panel, using ordinary SSOT fields.
export const COVER_KEYS = ["title", "date", "issue", "feature", "publisher"] as const;
export type CoverKey = typeof COVER_KEYS[number];
export const COVER_POSITIONS = ["above", "top", "middle", "bottom", "below", "hidden"] as const;
export type CoverPosition = typeof COVER_POSITIONS[number];
export const COVER_FONTS = ["serif", "sans"] as const;
export type CoverFont = typeof COVER_FONTS[number];
export const COVER_ALIGNS = ["left", "center", "right"] as const;
export type CoverAlign = typeof COVER_ALIGNS[number];

export type CoverLettering = { size: number; font: CoverFont; position: CoverPosition; align: CoverAlign };
type Layout = { label: string; width: number; height: number; arch?: boolean; order: CoverKey[]; title: CoverPosition; feature: CoverPosition; meta: CoverPosition; publisher: CoverPosition };
// Arrangement and aspect-ratio reference: the ten prior newsletter designs.
// Only these design ideas are reproduced; no newsletter editor or data model.
export const COVER_LAYOUTS = {
  "01": { label: "誌名を中央に", width: 480, height: 318, title: "middle", feature: "below", meta: "below", publisher: "below", order: ["title","feature","date","issue","publisher"] },
  "02": { label: "誌名を上に", width: 480, height: 302, title: "above", feature: "bottom", meta: "above", publisher: "above", order: ["date","issue","publisher","title","feature"] },
  "03": { label: "すべて絵の中に", width: 480, height: 442, title: "top", feature: "bottom", meta: "bottom", publisher: "bottom", order: ["title","feature","date","issue","publisher"] },
  "04": { label: "絵から始まる一枚", width: 480, height: 240, title: "below", feature: "below", meta: "below", publisher: "below", order: ["date","issue","publisher","title","feature"] },
  "05": { label: "特集を主役に", width: 480, height: 288, title: "above", feature: "middle", meta: "above", publisher: "below", order: ["title","date","issue","feature","publisher"] },
  "06": { label: "上下に分ける", width: 480, height: 230, title: "above", feature: "below", meta: "below", publisher: "below", order: ["title","feature","date","issue","publisher"] },
  "07": { label: "左上と右下", width: 480, height: 380, title: "top", feature: "bottom", meta: "below", publisher: "below", order: ["title","feature","publisher","date","issue"] },
  "09": { label: "余白で囲む", width: 422, height: 210, title: "above", feature: "below", meta: "above", publisher: "below", order: ["date","issue","title","feature","publisher"] },
  "10": { label: "正方形の窓", width: 240, height: 240, title: "above", feature: "below", meta: "below", publisher: "below", order: ["title","feature","date","issue","publisher"] },
  "12": { label: "アーチの小窓", width: 268, height: 250, arch: true, title: "below", feature: "below", meta: "below", publisher: "below", order: ["title","feature","date","issue","publisher"] },
} satisfies Record<string, Layout>;
export type CoverPreset = keyof typeof COVER_LAYOUTS;
export const COVER_PRESETS = ["01","02","03","04","05","06","07","09","10","12"] as const;
export const COVER_LABELS: Record<CoverKey,string> = { title:"表題・誌名", date:"発行日", issue:"号数", feature:"特集タイトル", publisher:"発行者名" };
export type CoverPanelData = {
  valid: boolean;
  preset: CoverPreset;
  title: string; date: string; issue: string; feature: string; publisher: string;
  coverImage: string;
  lettering: Record<CoverKey, CoverLettering>;
};

function defaultLettering(preset: CoverPreset): CoverPanelData["lettering"] {
  const layout: Layout = COVER_LAYOUTS[preset];
  return Object.fromEntries(COVER_KEYS.map(key => {
    const large = key === "title" || key === "feature";
    const align: CoverAlign = key === "publisher" ? (preset === "05" ? "center" : preset === "07" ? "left" : "right")
      : key === "date" || key === "issue" ? (["05","07"].includes(preset) ? "right" : "left")
      : preset === "07" && key === "feature" ? "right" : ["03","04","07","09"].includes(preset) || (preset === "05" && key === "title") ? "left" : "center";
    return [key, {
      size: key === "title" ? (preset === "05" ? 28 : 42) : key === "feature" ? (preset === "05" ? 40 : 27) : 15,
      font: large ? "serif" : "sans",
      position: key === "date" || key === "issue" ? layout.meta : layout[key],
      align,
    }];
  })) as CoverPanelData["lettering"];
}
export function applyCoverPreset(data: CoverPanelData, preset: CoverPreset): CoverPanelData {
  // Choosing a template resets only the typography/placement, never content or image.
  return {...data, preset, lettering: defaultLettering(preset)};
}
function initialCover(preset: CoverPreset = "01"): CoverPanelData {
  return {valid:true,preset,title:"",date:"",issue:"",feature:"",publisher:"",coverImage:"",lettering:defaultLettering(preset)};
}
const STYLE_NAMES = ["Size", "Font", "Position", "Align"] as const;
const fieldNames = new Set<string>([...COVER_KEYS, "coverImage", ...COVER_KEYS.flatMap(k=>STYLE_NAMES.map(s=>k+s))]);
function singleLine(value: string): string { return value.replace(/[\r\n]+/g," ").trim(); }

export function parseCoverPanel(raw: string): CoverPanelData {
  const lines = raw.replace(/\r\n/g,"\n").trim().split("\n");
  const opening = lines[0]?.match(/^\[COVER(?::([^\]\s]+))?(?:\s+[^\]]+)?\]$/i);
  const preset = (opening?.[1] ?? "01") as CoverPreset;
  const validPreset = COVER_PRESETS.includes(preset);
  const data = initialCover(validPreset ? preset : "01");
  if (!opening || !validPreset || !/^\[\/COVER\]$/i.test(lines.at(-1) ?? "")) return {...data,valid:false};
  const fields = new Map<string,string>();
  for (const line of lines.slice(1,-1)) {
    if (!line.trim()) continue;
    const m = line.match(/^\s*([A-Za-z][A-Za-z0-9]*)\s*:\s*(.*)$/);
    // Preserve malformed/unknown content in source by refusing to edit it.
    if (!m || !fieldNames.has(m[1]) || fields.has(m[1])) return {...data,valid:false};
    fields.set(m[1], m[2].trim());
  }
  for (const key of COVER_KEYS) {
    data[key]=fields.get(key) ?? "";
    const size=fields.get(key+"Size"), font=fields.get(key+"Font"), position=fields.get(key+"Position"), align=fields.get(key+"Align");
    const style=data.lettering[key];
    if (size !== undefined) {
      if (!/^\d+$/.test(size) || Number(size)<12 || Number(size)>64) return {...data,valid:false};
      style.size=Number(size);
    }
    if (font !== undefined) {
      if (!COVER_FONTS.includes(font as CoverFont)) return {...data,valid:false};
      style.font=font as CoverFont;
    }
    if (position !== undefined) {
      if (!COVER_POSITIONS.includes(position as CoverPosition)) return {...data,valid:false};
      style.position=position as CoverPosition;
    }
    if (align !== undefined) {
      if (!COVER_ALIGNS.includes(align as CoverAlign)) return {...data,valid:false};
      style.align=align as CoverAlign;
    }
  }
  data.coverImage=fields.get("coverImage") ?? "";
  return data;
}

export function serializeCoverPanel(data: CoverPanelData): string {
  return [
    "[COVER:"+data.preset+"]",
    ...COVER_KEYS.map(key=>key+": "+singleLine(data[key])),
    "coverImage: "+singleLine(data.coverImage),
    ...COVER_KEYS.flatMap(key=>{
      const style=data.lettering[key];
      return [key+"Size: "+style.size,key+"Font: "+style.font,key+"Position: "+style.position,key+"Align: "+style.align];
    }),
    "[/COVER]",
  ].join("\n");
}
export function createCoverPanel(): string {
  return serializeCoverPanel({...initialCover(),title:"新しい表紙"});
}
