import type {PanelDefinition} from "../panelDefinitionTypes";
import {parseTest,serializeTest,type TestData} from "@/lib/parari/test/ssot";
import {TestPanelEditor,TestPanelRenderer} from "./TestPanel";
export const testDefinition:PanelDefinition<TestData>={tag:"TEST",label:"TEST",parse:parseTest,serialize:serializeTest,Editor:TestPanelEditor,Renderer:TestPanelRenderer};
