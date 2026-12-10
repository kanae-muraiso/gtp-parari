// Versioned authoring metadata, retained in IMAGE extraLines. The ordinary
// url is still the flattened JPEG, so readers and EMAIL never need these fields.
export type OverlayLayer = { text: string; size: number; color: string; font: "sans" | "serif" | "italic" | "bold" };
export type OverlaySettings = { layers: OverlayLayer[]; align: "left" | "center" | "right"; position: number; shade: number };
export type ImageTextComposition = { version: 1; sourceUrl: string; renderedUrl: string; settings: OverlaySettings };
const KEY = "imageTextComposition:";
export function defaultOverlay(): OverlaySettings {
  return { layers: [
    {text:"",size:5,color:"#ffffff",font:"italic"},
    {text:"",size:9,color:"#ffffff",font:"bold"},
    {text:"",size:4,color:"#ffffff",font:"sans"},
  ], align:"center",position:50,shade:25 };
}
const validUrl = (v: unknown): v is string => typeof v === "string" && v.length <= 2048 && /^https:\/\/[^\s]+$/i.test(v);
const range = (v: unknown,min:number,max:number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
export function validOverlay(v: unknown): v is OverlaySettings {
  if (!v || typeof v !== "object") return false;
  const s = v as OverlaySettings;
  return ["left","center","right"].includes(s.align) && range(s.position,0,100) && range(s.shade,0,75) &&
    Array.isArray(s.layers) && s.layers.length === 3 && s.layers.every(l => l && typeof l.text === "string" &&
      l.text.length <= 240 && range(l.size,2,20) && /^#[0-9a-f]{6}$/i.test(l.color) && ["sans","serif","italic","bold"].includes(l.font));
}
export function clearImageText(lines: string[]) {
  return lines.filter(line => !/^\s*imageTextComposition\s*:/i.test(line));
}
export function readImageText(lines:string[],currentUrl:string): ImageTextComposition | null {
  const matches = lines.filter(line => /^\s*imageTextComposition\s*:/i.test(line));
  if (matches.length !== 1 || matches[0].length > 12000) return null;
  try {
    const v = JSON.parse(matches[0].slice(matches[0].indexOf(":")+1)) as ImageTextComposition;
    return v?.version === 1 && validUrl(v.sourceUrl) && validUrl(v.renderedUrl) && v.renderedUrl === currentUrl && validOverlay(v.settings) ? v : null;
  } catch { return null; }
}
export function writeImageText(lines:string[], composition:ImageTextComposition) {
  // JSON stays on one line; do not introduce SSOT panel delimiters.
  return [...clearImageText(lines), KEY+" "+JSON.stringify(composition).replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029")];
}
