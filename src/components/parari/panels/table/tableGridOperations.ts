// src/components/parari/panels/table/tableGridOperations.ts
// 2026-12-21 JST
// PART: Pure TABLE paste and reorder operations using the existing SSOT model.
import { widthWeights } from "./tableLayout";
import type { TableCellAlignment, TableCellStyle, TablePanelData } from "./tableSsot";

export const TABLE_PASTE_MAX_CELLS = 10_000;
export const TABLE_PASTE_MAX_CHARS = 1_000_000;
export type TablePasteError = "empty" | "invalid" | "tooLarge";
export type TablePasteResult = {ok: true; rows: string[][]} | {ok: false; error: TablePasteError};

// Excel/Sheets copy uses tabs. Explicit CSV import uses the same state machine.
// Quoted values may contain delimiters, escaped double quotes and line breaks.
// The trailing record terminator is not an extra cell; actual empty cells are.
export function parseTableGrid(value: string, delimiter: "\t" | ","): TablePasteResult {
  if (!value.length) return {ok: false, error: "empty"};
  if (value.length > TABLE_PASTE_MAX_CHARS) return {ok: false, error: "tooLarge"};
  const text = value.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text.length) return {ok: false, error: "empty"};
  const rows: string[][] = [];
  let row: string[] = [], field = "", maxCols = 0;
  let state: "start" | "plain" | "quoted" | "afterQuote" = "start";
  let recordEnded = false;
  const endField = () => {row.push(field);field="";state="start";return row.length <= TABLE_PASTE_MAX_CELLS;};
  const endRow = () => {
    if (!endField()) return false;
    rows.push(row);
    maxCols = Math.max(maxCols, row.length);
    row = [];
    return rows.length * maxCols <= TABLE_PASTE_MAX_CELLS;
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    recordEnded = false;
    if (state === "quoted") {
      if (char === '"') {
        if (text[i + 1] === '"') {field += '"';i++;}
        else state = "afterQuote";
      } else field += char;
    } else if (char === delimiter) {
      if (!endField()) return {ok: false, error: "tooLarge"};
    } else if (char === "\n") {
      if (!endRow()) return {ok: false, error: "tooLarge"};
      recordEnded = true;
    } else if (state === "start" && char === '"') {
      state = "quoted";
    } else if (state === "afterQuote") {
      return {ok: false, error: "invalid"};
    } else {
      field += char;
      state = "plain";
    }
  }
  if (state === "quoted") return {ok: false, error: "invalid"};
  if (!recordEnded && !endRow()) return {ok: false, error: "tooLarge"};
  return {ok: true, rows: rows.map(cells => [...cells, ...Array<string>(maxCols - cells.length).fill("")])};
}

// Use HTML only as a signal that a one-column clipboard came from a spreadsheet.
// Never parse or insert any clipboard HTML (including formulas, scripts or URLs).
// Ordinary multiline prose pasted into a cell remains a normal text-area paste.
export function spreadsheetClipboardGrid(text: string, html: string): TablePasteResult | null {
  if (!text || (!text.includes("\t") && !(text.includes("\n") || text.includes("\r")))) return null;
  if (!text.includes("\t") && !/<table(?:\s|>)/i.test(html.slice(0, TABLE_PASTE_MAX_CHARS))) return null;
  const result = parseTableGrid(text, "\t");
  if (result.ok && result.rows.length * result.rows[0].length <= 1) return null;
  return result;
}

export type PreparedTablePaste = {data: TablePanelData; overwritten: number};

export function prepareTablePaste(data: TablePanelData, startRow: number, startCol: number, grid: string[][]): PreparedTablePaste | null {
  const oldRows = data.rows.length, oldCols = data.rows[0].length;
  if (!Number.isInteger(startRow) || !Number.isInteger(startCol) || startRow < 0 || startRow >= oldRows || startCol < 0 || startCol >= oldCols || !grid.length || !grid[0].length) return null;
  const pasteCols = grid[0].length;
  if (!grid.every(row => row.length === pasteCols) || grid.length * pasteCols > TABLE_PASTE_MAX_CELLS) return null;
  const rowCount = Math.max(oldRows, startRow + grid.length);
  const colCount = Math.max(oldCols, startCol + pasteCols);
  // Never expand to an unreasonably large rectangular editor. Existing large
  // tables can still receive a bounded paste inside their current dimensions.
  if (rowCount * colCount > TABLE_PASTE_MAX_CELLS && (rowCount !== oldRows || colCount !== oldCols)) return null;
  let overwritten = 0;
  const rows = Array.from({length: rowCount}, (_, r) => Array.from({length: colCount}, (_, c) => {
    const value = data.rows[r]?.[c] ?? "";
    const pasteRow = r - startRow, pasteCol = c - startCol;
    if (pasteRow >= 0 && pasteRow < grid.length && pasteCol >= 0 && pasteCol < pasteCols) {
      const next = grid[pasteRow][pasteCol];
      if (value !== "" && next !== value) overwritten++;
      return next;
    }
    return value;
  }));
  const columnWidths = data.columnWidths && colCount > oldCols
    ? widthWeights([...data.columnWidths, ...Array<number>(colCount - oldCols).fill(data.columnWidths.reduce((a,b)=>a+b,0) / oldCols)])
    : data.columnWidths;
  const cellAlignments = data.cellAlignments && Array.from({length: rowCount}, (_, r) =>
    Array.from({length: colCount}, (_, c): TableCellAlignment => data.cellAlignments?.[r]?.[c] ?? "left"));
  const cellStyles = data.cellStyles && Array.from({length: rowCount}, (_, r) =>
    Array.from({length: colCount}, (_, c): TableCellStyle => data.cellStyles?.[r]?.[c] ?? {}));
  return {data: {...data, rows, ...(columnWidths ? {columnWidths} : {}), ...(cellAlignments ? {cellAlignments} : {}), ...(cellStyles ? {cellStyles} : {})}, overwritten};
}

export function moveTableAxis(data: TablePanelData, axis: "row" | "col", from: number, to: number): TablePanelData {
  const length = axis === "row" ? data.rows.length : data.rows[0].length;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= length || to >= length || from === to) return data;
  const move = <T,>(items: T[]): T[] => {
    const next = [...items];
    next.splice(to, 0, next.splice(from, 1)[0]);
    return next;
  };
  const matrix = <T,>(items: T[][]): T[][] => axis === "row" ? move(items) : items.map(move);
  return {
    ...data,
    rows: matrix(data.rows),
    ...(data.cellAlignments ? {cellAlignments: matrix(data.cellAlignments)} : {}),
    ...(data.cellStyles ? {cellStyles: matrix(data.cellStyles)} : {}),
    ...(data.columnWidths && axis === "col" ? {columnWidths: move(data.columnWidths)} : {}),
  };
}
