import type { PanelDefinition } from "../panelDefinitionTypes";
import { GamePanelEditor, GamePanelRenderer } from "./GamePanelBindings";
import { parseGamePanel, serializeGamePanel, type GameConfig } from "./gameConfig";
export const gameDefinition: PanelDefinition<GameConfig> = {
 tag:"GAME",label:"GAME",description:"ゲームパネル",
 parse:parseGamePanel,serialize:serializeGamePanel,Editor:GamePanelEditor,Renderer:GamePanelRenderer
};
