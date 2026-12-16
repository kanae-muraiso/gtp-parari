import type {PanelDefinition} from "../panelDefinitionTypes";
import {parseSubscribePanel,serializeSubscribePanel,type SubscribePanelData} from "@/lib/parari/newsletter/subscribeSsot";
import {SubscribePanelEditor,SubscribePanelRenderer} from "./SubscribePanel";
export const subscribeDefinition:PanelDefinition<SubscribePanelData>={
  tag:"SUBSCRIBE",label:"SUBSCRIBE",description:"ニュースレター購読登録",parse:parseSubscribePanel,serialize:serializeSubscribePanel,Editor:SubscribePanelEditor,Renderer:SubscribePanelRenderer,
};
