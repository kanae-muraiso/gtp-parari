// 2026-12-15 JST — PART: Register ARTICLE with the existing PanelDefinition contract.
import type { PanelDefinition } from "../panelDefinitionTypes";
import { ArticlePanelEditor, ArticlePanelRenderer } from "./ArticlePanel";
import { parseArticlePanel, serializeArticlePanel, type ArticlePanelData } from "./articleSsot";

export const articleDefinition: PanelDefinition<ArticlePanelData> = {
  tag: "ARTICLE",
  label: "ARTICLE",
  parse: parseArticlePanel,
  serialize: (data, block) => data.valid ? serializeArticlePanel(data) : block.raw,
  Editor: ArticlePanelEditor,
  editableInFocusView: true,
  Renderer: ArticlePanelRenderer,
};
