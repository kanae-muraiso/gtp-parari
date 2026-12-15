// src/components/parari/panels/cover/coverDefinition.ts
// 2026-12-16 JST — PART: Register the COVER in the ordinary PANEL editor and viewer.
import type { PanelDefinition } from "../panelDefinitionTypes";
import { CoverPanelEditor, CoverPanelRenderer } from "./CoverPanel";
import { parseCoverPanel, serializeCoverPanel, type CoverPanelData } from "./coverSsot";

export const coverDefinition: PanelDefinition<CoverPanelData> = {
  tag:"COVER",
  label:"COVER",
  parse:parseCoverPanel,
  serialize:(data,block)=>data.valid?serializeCoverPanel(data):block.raw,
  Editor:CoverPanelEditor,
  Renderer:CoverPanelRenderer,
};
