import {parseBlocks} from "./parseBlocks";
import type {CSSProperties} from "react";

export const WORK_PALETTES = ["classic", "modern", "earth"] as const;
export type WorkPalette = typeof WORK_PALETTES[number];

type Tone = readonly [soft: string, line: string, fill: string, hover: string, ink: string];
type ToneName = "blue" | "green" | "red" | "yellow" | "orange" | "cyan" | "purple" | "neutral";
const TONES: Record<Exclude<WorkPalette,"classic">,Record<ToneName,Tone>> = {
  modern: {
    blue: ["#E8EDF3","#C4CFDF","#596E8C","#405674","#344761"],
    green: ["#E8EEE6","#C5D3C0","#587355","#465F44","#354D34"],
    red: ["#F5E8E3","#E1BFB3","#A06054","#82493F","#713F34"],
    yellow: ["#F5F0E0","#D9C89B","#C9B67D","#B7A36B","#55451E"],
    orange: ["#F6EEE1","#E6D3B7","#9B7953","#795B3B","#644A31"],
    cyan: ["#E5EEEE","#BED4D2","#527A77","#395E5C","#304F4D"],
    purple: ["#F0E9F0","#D9CADC","#806788","#604B67","#524059"],
    neutral: ["#F5F1EB","#DAD7D0","#605A55","#4D4640","#393633"],
  },
  earth: {
    blue: ["#EAE0CF","#D6C8B5","#766E56","#5D5744","#4B4036"],
    green: ["#EBEBDD","#C6C9AB","#71764F","#555B39","#45482D"],
    red: ["#F3E5DB","#DABBA8","#996043","#784A34","#633B28"],
    yellow: ["#F6EEDB","#DFCAA2","#D1B88A","#B99D6B","#564324"],
    orange: ["#F3E9D9","#D9C3A5","#906E49","#705235","#5D432C"],
    cyan: ["#E5EBE5","#C4D0C7","#59766A","#435C51","#354C42"],
    purple: ["#EEE5E7","#D3BFC6","#866675","#674C59","#563D49"],
    neutral: ["#F3EDE2","#D6C8B5","#67594A","#514437","#4B4036"],
  },
};

export function workPaletteSwatches(palette: WorkPalette): readonly string[] {
  if (palette === "classic") return ["#2563EB","#6B7280","#16A34A","#DC2626","#FACC15","#06B6D4"];
  const t=TONES[palette];
  return [t.blue[2],t.neutral[2],t.green[2],t.red[2],t.yellow[2],t.cyan[2]];
}

export function workPaletteStyle(palette: WorkPalette): CSSProperties {
  if (palette === "classic") return {};
  const result: Record<string,string>={};
  const names=["soft","line","fill","hover","ink"];
  for (const [tone,colors] of Object.entries(TONES[palette])) {
    colors.forEach((color,index)=>{result["--parari-tone-"+tone+"-"+names[index]]=color;});
  }
  return result as CSSProperties;
}

function workHeader(source: string) {
  const first=parseBlocks(source).find(block=>block.kind!=="text"||block.raw.replace(/[\s\u200B\uFEFF]/g,""));
  return first?.kind==="panel" && /^(PAGE|PAGEINFO|BOOK|BOOKINFO|WEB|WEBINFO)$/.test(first.tag) ? first : null;
}

const metaLine=/^[ \t]*workPalette[ \t]*:[ \t]*([^\r\n]*)/im;
export function canSetWorkPalette(source: string): boolean { return Boolean(workHeader(source)); }
export function readWorkPalette(source: string): WorkPalette {
  const value=workHeader(source)?.raw.match(metaLine)?.[1]?.trim().toLowerCase();
  return value==="modern"||value==="earth"?value:"classic";
}
export function writeWorkPalette(source: string, palette: WorkPalette): string {
  if (!WORK_PALETTES.includes(palette)) return source;
  const header=workHeader(source);
  if (!header || readWorkPalette(source)===palette) return source;
  const raw=header.raw;
  const newline=source.includes("\r\n")?"\r\n":"\n";
  const next=metaLine.test(raw)
    ? raw.replace(metaLine,"workPalette: "+palette)
    : raw.replace(/^([^\r\n]*)(\r?\n|$)/,(_all,first:string,ending:string)=>first+newline+"workPalette: "+palette+(ending||newline));
  return source.slice(0,header.start)+next+source.slice(header.end);
}
