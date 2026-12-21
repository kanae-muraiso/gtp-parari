// src/components/parari/panels/table/tableSsot.ts
// 2026-10-30 JST
// PART: TABLE SSOT codec. Cell text remains in the work's sole SSOT.
import type { RichTextColorName } from "@/lib/parari/richText/textColors";
import type { TextHighlightName } from "@/lib/parari/richText/textDecorations";

export type TableCellAlignment = "left" | "center" | "right";
// Keep the codec runtime-independent for the Markdown conversion path.
// These bounded tokens deliberately match the existing TEXT palettes.
export const TABLE_TEXT_COLORS = ["black", "gray", "red", "orange", "yellow", "green", "blue", "purple"] as const satisfies readonly RichTextColorName[];
export const TABLE_BACKGROUND_COLORS = ["yellow", "pink", "orange", "green", "blue", "purple", "gray"] as const satisfies readonly TextHighlightName[];
export type TableTextColor = typeof TABLE_TEXT_COLORS[number];
export type TableBackgroundColor = typeof TABLE_BACKGROUND_COLORS[number];
export type TableCellStyle = {
  weight?: "bold" | "normal"; italic?: true; underline?: true; strike?: true;
  color?: TableTextColor; background?: TableBackgroundColor;
};
export type TableBorderWidth = 0 | 1 | 2 | 3;
export type TableBorders = { width: TableBorderWidth; color?: TableTextColor };
export type TableLayout = {
  columnWidths?: number[]; cellAlignments?: TableCellAlignment[][];
  cellStyles?: TableCellStyle[][]; borders?: TableBorders;
};

export function isTableTextColor(value: unknown): value is TableTextColor {
  return (TABLE_TEXT_COLORS as readonly unknown[]).includes(value);
}
export function isTableBackgroundColor(value: unknown): value is TableBackgroundColor {
  return (TABLE_BACKGROUND_COLORS as readonly unknown[]).includes(value);
}
export function isTableBorderWidth(value: unknown): value is TableBorderWidth {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

function encodeCellStyle(style: TableCellStyle): string {
  return [
    style.weight === "bold" || style.weight === "normal" ? style.weight : "",
    style.italic === true ? "italic" : "",
    style.underline === true ? "underline" : "",
    style.strike === true ? "strike" : "",
    isTableTextColor(style.color) ? `fg:${style.color}` : "",
    isTableBackgroundColor(style.background) ? `bg:${style.background}` : "",
  ].filter(Boolean).join("+") || "-";
}

function decodeCellStyle(token: string): TableCellStyle | undefined {
  const style: TableCellStyle = {};
  if (token === "-") return style;
  for (const flag of token.split("+")) {
    if ((flag === "bold" || flag === "normal") && !style.weight) style.weight = flag;
    else if (flag === "italic" && !style.italic) style.italic = true;
    else if (flag === "underline" && !style.underline) style.underline = true;
    else if (flag === "strike" && !style.strike) style.strike = true;
    else if (flag.startsWith("fg:") && isTableTextColor(flag.slice(3)) && !style.color) style.color = flag.slice(3) as TableTextColor;
    else if (flag.startsWith("bg:") && isTableBackgroundColor(flag.slice(3)) && !style.background) style.background = flag.slice(3) as TableBackgroundColor;
    else return undefined;
  }
  return style;
}

function decodeCellStyles(value: string, rows: string[][]): TableCellStyle[][] | undefined {
  const matrix = value.split(";").map(row => row.split(",").map(decodeCellStyle));
  if (matrix.length !== rows.length || !matrix.every((row, r) => row.length === rows[r].length && row.every(Boolean))) return;
  const styles = matrix as TableCellStyle[][];
  return styles.some(row => row.some(style => encodeCellStyle(style) !== "-")) ? styles : undefined;
}

function encodeCellStyles(styles: TableCellStyle[][] | undefined, rows: string[][]): string | undefined {
  if (!styles || styles.length !== rows.length || !styles.every((row, r) => row.length === rows[r].length)) return;
  const tokens = styles.map(row => row.map(encodeCellStyle));
  return tokens.some(row => row.some(token => token !== "-")) ? tokens.map(row => row.join(",")).join(";") : undefined;
}

function decodeBorders(value: string): TableBorders | undefined {
  const match = /^([0-3]),([a-z]+)$/.exec(value);
  if (!match) return;
  const width = Number(match[1]);
  const color = match[2];
  if (!isTableBorderWidth(width) || (color !== "default" && !isTableTextColor(color))) return;
  if (width === 1 && color === "default") return;
  return {width, ...(isTableTextColor(color) ? {color} : {})};
}

function encodeBorders(borders: TableBorders | undefined): string | undefined {
  if (!borders || !isTableBorderWidth(borders.width)) return;
  const color = isTableTextColor(borders.color) ? borders.color : "default";
  return borders.width === 1 && color === "default" ? undefined : `${borders.width},${color}`;
}

export function validColumnWidths(widths: number[] | undefined, count: number): number[] | undefined {
  return widths?.length === count && widths.every(w => Number.isInteger(w) && w > 0 && w <= 10000) ? widths : undefined;
}

export function validCellAlignments(alignments: TableCellAlignment[][] | undefined, rows: string[][]): TableCellAlignment[][] | undefined {
  if (!alignments || alignments.length !== rows.length || !alignments.every((row, r) =>
    row.length === rows[r].length && row.every(a => a === "left" || a === "center" || a === "right")
  ) || !alignments.some(row => row.some(a => a !== "left"))) return;
  return alignments;
}

export type TablePanelData = { caption: string; header: boolean; rows: string[][] } & TableLayout;

function encode(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r/g, "\\r").replace(/\n/g, "\\n").replace(/\|/g, "\\|");
}

function decode(value: string): string {
  return value.replace(/\\([\\nr|])/g, (_, char: string) => char === "n" ? "\n" : char === "r" ? "\r" : char);
}

export function parseTablePanel(raw: string): TablePanelData {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const rows: string[][] = [];
  let caption = "";
  let header = true;
  let columnWidths: number[] | undefined;
  let cellAlignments: TableCellAlignment[][] | undefined;
  let cellStyleTokens: string | undefined;
  let borders: TableBorders | undefined;
  for (const line of lines.slice(1)) {
    if (line === "[/TABLE]") break;
    if (line.startsWith("caption: ")) caption = decode(line.slice(9));
    else if (line.startsWith("header: ")) header = line.slice(8).trim() !== "false";
    else if (line.startsWith("widths: ")) columnWidths = line.slice(8).split(",").map(Number);
    else if (line.startsWith("alignments: ")) cellAlignments = line.slice(12).split(";").map(row => row.split(",") as TableCellAlignment[]);
    else if (line.startsWith("cellStyles: ")) cellStyleTokens = line.slice(12);
    else if (line.startsWith("borders: ")) borders = decodeBorders(line.slice(9));
    else if (line.startsWith("|") && line.endsWith("|")) {
      const cells: string[] = [];
      let cell = "";
      for (let i = 1; i < line.length; i++) {
        if (line[i] === "\\" && i + 1 < line.length) cell += line[i] + line[++i];
        else if (line[i] === "|") { cells.push(decode(cell)); cell = ""; }
        else cell += line[i];
      }
      rows.push(cells);
    }
  }
  const width = Math.max(1, ...rows.map(row => row.length));
  const padded = rows.length ? rows.map(row => [...row, ...Array(width - row.length).fill("")]) : [[""]];
  const widths = validColumnWidths(columnWidths, width);
  const alignments = validCellAlignments(cellAlignments, padded);
  const cellStyles = cellStyleTokens === undefined ? undefined : decodeCellStyles(cellStyleTokens, padded);
  return { caption, header, rows: padded, ...(widths ? { columnWidths: widths } : {}), ...(alignments ? {cellAlignments: alignments} : {}),
    ...(cellStyles ? {cellStyles} : {}), ...(borders ? {borders} : {}) };
}

export function serializeTablePanel(data: TablePanelData): string {
  const widths = validColumnWidths(data.columnWidths, data.rows[0]?.length ?? 1);
  const alignments = validCellAlignments(data.cellAlignments, data.rows);
  const cellStyles = encodeCellStyles(data.cellStyles, data.rows);
  const borders = encodeBorders(data.borders);
  return ["[TABLE]", `caption: ${encode(data.caption)}`, `header: ${data.header}`,
    ...(widths ? [`widths: ${widths.join(",")}`] : []),
    ...(alignments ? [`alignments: ${alignments.map(row => row.join(",")).join(";")}`] : []),
    ...(cellStyles ? [`cellStyles: ${cellStyles}`] : []),
    ...(borders ? [`borders: ${borders}`] : []),
    ...data.rows.map(row => `|${row.map(encode).join("|")}|`), "[/TABLE]"].join("\n");
}

export function createTablePanel(): string {
  return serializeTablePanel({ caption: "", header: true, rows: [["", ""], ["", ""], ["", ""]] });
}
