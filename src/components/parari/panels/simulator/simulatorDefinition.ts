// src/components/parari/panels/simulator/simulatorDefinition.ts — 2026-12-30 JST
// PART: Existing PanelDefinition extension; no independent persistence.
import type {PanelDefinition} from "../panelDefinitionTypes";
import {parseSimulatorPanel,serializeSimulatorPanel} from "@/lib/parari/simulator/ssot";
import type {SimulatorData} from "@/lib/parari/simulator/model";
import {SimulatorPanelEditor} from "./SimulatorPanelEditor";
import {SimulatorPanelRenderer} from "./SimulatorPanelRenderer";
export const simulatorDefinition:PanelDefinition<SimulatorData>={
 tag:"SIMULATOR",label:"SIMULATOR",parse:parseSimulatorPanel,
 serialize:(data,block)=>data.config?serializeSimulatorPanel(data.config,block.raw):block.raw,
 Editor:SimulatorPanelEditor,Renderer:SimulatorPanelRenderer
};
