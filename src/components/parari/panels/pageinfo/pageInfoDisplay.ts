// src/components/parari/panels/pageinfo/pageInfoDisplay.ts
// 2026-12-01 JST
// PART: Shared PAGE display projection (no source SSOT in public data).
import { getMetaValue, parseMetaFields } from "../shared/metaFields";

export function parsePageInfoDisplay(raw: string) {
  const fields = parseMetaFields(raw);

  const title = getMetaValue(fields, ["title"], "");
  const subtitle = getMetaValue(fields, ["subtitle"], "");
  const mainImage = getMetaValue(fields, ["mainImage", "main_image"], "");
  const mainImageWidth = getMetaValue(
    fields,
    ["mainImageWidth", "main_image_width"],
    "100",
  );
  const mainImageOrder = getMetaValue(
    fields,
    ["mainImageOrder", "main_image_order"],
    "textFirst",
  );
  const titleAlign = getMetaValue(
    fields,
    ["titleAlign", "title_align"],
    "left",
  );

  const showTitle = normalizeBooleanMeta(
    getMetaValue(fields, ["showTitle", "show_title"], "true"),
    true,
  );

  return { title, subtitle, mainImage, mainImageWidth, mainImageOrder, titleAlign, showTitle };
}
export type PageInfoDisplay = ReturnType<typeof parsePageInfoDisplay>;

function normalizeBooleanMeta(
  value: string,
  defaultValue: boolean,
): boolean {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (
    normalized === "true" ||
    normalized === "1" ||
    normalized === "yes" ||
    normalized === "on"
  ) {
    return true;
  }

  if (
    normalized === "false" ||
    normalized === "0" ||
    normalized === "no" ||
    normalized === "off"
  ) {
    return false;
  }

  return defaultValue;
}

