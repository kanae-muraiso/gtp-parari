// apps/tools/parari/src/components/parari/panels/accordion/parseAccordionPanel.ts
// 2026-06-22 15:45 JST - ACCORDIONパネル parse

import { readAccordionDesign, type AccordionDesign } from "./accordionDesign";
import type { PanelBlock } from "@/lib/parari/ssot-v2/panelTypes";

export type AccordionPanelData = {
  title: string;
  body: string;
  headerVariant?: string;
  bodyVariant?: string;
  design?: AccordionDesign;
  raw: string;
};

export function parseAccordionPanel(
  raw: string,
  block: PanelBlock
): AccordionPanelData {
  const normalizedRaw = raw.replace(/\r\n/g, "\n");
  const lines = normalizedRaw.split("\n");

  const firstLine = lines[0] ?? "";
  const bodyLines = lines.slice(1);

  const match = firstLine.match(
    /^\s*\[ACCORDION(?::([^\]\s]+))?(?:\s+([^\]]+))?\](.*)$/,
  );

  const variantText = match?.[1] ?? block.variant;
  const title = match?.[3]?.trim() ?? "";

  const [headerVariant, bodyVariant] = variantText
    ? variantText.split("/")
    : [undefined, undefined];

  const design = readAccordionDesign(match?.[2]);
  return {
    ...(design ? { design } : {}),
    title,
    body: bodyLines.join("\n"),
    headerVariant: headerVariant || undefined,
    bodyVariant: bodyVariant || undefined,
    raw,
  };
}
