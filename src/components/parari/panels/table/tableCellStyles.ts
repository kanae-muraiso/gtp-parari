// src/components/parari/panels/table/tableCellStyles.ts
// 2026-12-21 JST
// PART: Bounded TABLE style projection shared by editing, reading and EPUB.
import type { CSSProperties } from "react";
import { RICH_TEXT_COLOR_HEX } from "@/lib/parari/richText/textColors";
import { TEXT_HIGHLIGHT_HEX } from "@/lib/parari/richText/textDecorations";
import { cellAlignment } from "./tableLayout";
import { isTableBackgroundColor, isTableBorderWidth, isTableTextColor, type TableCellStyle, type TablePanelData } from "./tableSsot";

export function selectedCellStyle(data: TablePanelData, row: number, col: number): TableCellStyle {
  return data.cellStyles?.[row]?.[col] ?? {};
}

export function changeCellStyle(data: TablePanelData, row: number, col: number, style: TableCellStyle): TablePanelData {
  return {...data, cellStyles: data.rows.map((cells, r) => cells.map((_, c) => r === row && c === col ? style : selectedCellStyle(data, r, c)))};
}

export function cellIsBold(data: TablePanelData, row: number, col: number): boolean {
  const weight = selectedCellStyle(data, row, col).weight;
  return weight === "bold" || (weight !== "normal" && data.header && row === 0);
}

// Two separate style groups let the editor color the whole cell while keeping
// its text area transparent, and avoid touching old default heading/grid styles.
export function tableCellTextStyle(data: TablePanelData, row: number, col: number): CSSProperties {
  const style = selectedCellStyle(data, row, col);
  const decorations = [style.underline === true ? "underline" : "", style.strike === true ? "line-through" : ""].filter(Boolean);
  return {
    ...(data.cellAlignments ? {textAlign: cellAlignment(data, row, col)} : {}),
    ...(style.weight === "bold" ? {fontWeight: "bold"} : style.weight === "normal" ? {fontWeight: "normal"} : {}),
    ...(style.italic === true ? {fontStyle: "italic"} : {}),
    ...(decorations.length ? {textDecoration: decorations.join(" ")} : {}),
    ...(isTableTextColor(style.color) ? {color: RICH_TEXT_COLOR_HEX[style.color]} : {}),
  };
}

export function tableCellBoxStyle(data: TablePanelData, row: number, col: number): CSSProperties {
  const style = selectedCellStyle(data, row, col);
  const borders = data.borders;
  return {
    ...(isTableBackgroundColor(style.background) ? {backgroundColor: TEXT_HIGHLIGHT_HEX[style.background]} : {}),
    ...(borders && isTableBorderWidth(borders.width) ? {borderWidth: `${borders.width}px`} : {}),
    ...(borders && isTableTextColor(borders.color) ? {borderColor: RICH_TEXT_COLOR_HEX[borders.color]} : {}),
  };
}

export function tableCellDisplayStyle(data: TablePanelData, row: number, col: number): CSSProperties {
  return {...tableCellTextStyle(data, row, col), ...tableCellBoxStyle(data, row, col)};
}

// Only allowlisted property names and finite palette values can reach EPUB.
export function tableCellEpubCss(data: TablePanelData, row: number, col: number): string {
  const style = tableCellDisplayStyle(data, row, col);
  return Object.entries(style).map(([key, value]) => `${key.replace(/[A-Z]/g, char => "-" + char.toLowerCase())}:${value}`).join(";");
}
