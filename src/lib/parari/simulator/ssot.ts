// src/lib/parari/simulator/ssot.ts — 2026-12-30 JST
// PART: New closed SSOT panel only, with no independent persisted model.
import {SIM_LIMITS,validSimulator,type SimulatorConfig,type SimulatorData} from "./model";
export function parseSimulatorPanel(raw:string):SimulatorData{
 // Reject duplicate config lines, unknown schema, missing close, and unexpected content.
 // The common PANEL wrapper may carry style/audience attributes or trailing gap markers.
 const lines=raw.trim().split(/\r?\n/);
 if(!/^\[SIMULATOR(?:\s+[^\]\r\n]*)?\]$/i.test(lines[0]??"")||!lines[1]?.startsWith("config: ")||!/^\[\/SIMULATOR\]$/i.test(lines[2]??"")||lines.slice(3).some(l=>l.trim()&&!/^\s*\[(?:PANEL_GAP|FIGURE_GAP)\](?:\s+\S+)?\s*$/i.test(l)))return {config:null};
 const json=lines[1].slice(8);
 if(new TextEncoder().encode(json).length>SIM_LIMITS.bytes)return {config:null};
 try{const data:unknown=JSON.parse(json);return {config:validSimulator(data)?data:null};}catch{return {config:null};}
}
export function serializeSimulatorPanel(config:SimulatorConfig,previousRaw?:string):string{
 if(!validSimulator(config))throw new Error("Invalid SIMULATOR");
 // Keep the existing common header and gap lines. Never replace unrelated blocks.
 const lines=previousRaw?.trim().split(/\r?\n/);
 const header=lines&&/^\[SIMULATOR(?:\s+[^\]\r\n]*)?\]$/i.test(lines[0])?lines[0]:"[SIMULATOR]";
 const tail=lines?.slice(3).filter(l=>/^\s*\[(?:PANEL_GAP|FIGURE_GAP)\](?:\s+\S+)?\s*$/i.test(l))??[];
 return [header,"config: "+JSON.stringify(config),"[/SIMULATOR]",...tail].join("\n");
}
