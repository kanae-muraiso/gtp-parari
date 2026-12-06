import type { PanelDefinition } from "../panelDefinitionTypes";
import type { ClassCommunicationData } from "./classCommunicationTypes";
import { parseClassCommunicationPanel, serializeClassCommunicationPanel } from "./classCommunicationTypes";
import { ClassCommunicationPanelEditor } from "./ClassCommunicationPanelEditor";
import { ClassCommunicationPanelRenderer } from "./ClassCommunicationPanelRenderer";

export const classCommunicationDefinition: PanelDefinition<ClassCommunicationData> = {
  tag: "CLASSCOMM",
  label: "通信・許可",
  description: "生徒からの申請、運営者の回答、許可後の内容を一続きで設計します。",
  parse: parseClassCommunicationPanel,
  serialize: serializeClassCommunicationPanel,
  Editor: ClassCommunicationPanelEditor,
  Renderer: ClassCommunicationPanelRenderer,
};
