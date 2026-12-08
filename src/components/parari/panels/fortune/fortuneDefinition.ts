import type { PanelDefinition } from "../panelDefinitionTypes";
import { FortunePanelEditor, FortunePanelRenderer } from "./FortunePanel";
import { parseFortunePanel, serializeFortunePanel, type FortuneConfig } from "./fortuneSsot";
export const fortuneDefinition: PanelDefinition<FortuneConfig> = {
 tag:"FORTUNE",label:"FORTUNE",description:"占いパネル",
 parse:parseFortunePanel,serialize:serializeFortunePanel,Editor:FortunePanelEditor,Renderer:FortunePanelRenderer
};
