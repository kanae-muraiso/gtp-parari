// Layout is optional TABLE SSOT metadata; absent values preserve legacy layout.
import { validColumnWidths, type TableCellAlignment, type TableCellStyle, type TableLayout } from "./tableSsot";
export type { TableCellAlignment } from "./tableSsot";

export function columnPercentages(widths: number[] | undefined, count: number): number[] | undefined {
  const valid = validColumnWidths(widths, count);
  if (!valid) return;
  const total = valid.reduce((a, b) => a + b, 0);
  return valid.map(w => w * 100 / total);
}

export function widthWeights(sizes: number[]): number[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  return sizes.map(w => Math.max(1, Math.round(w * 10000 / total)));
}

export function resizeColumnPair(widths: number[], col: number, delta: number, minimum: number): number[] {
  const next = [...widths];
  const pair = next[col] + next[col + 1];
  const min = Math.max(1, Math.min(Math.floor(pair / 2), minimum));
  next[col] = Math.max(min, Math.min(pair - min, next[col] + Math.round(delta)));
  next[col + 1] = pair - next[col];
  return next;
}

export function cellAlignment(layout: TableLayout, row: number, col: number): TableCellAlignment {
  const value = layout.cellAlignments?.[row]?.[col];
  return value === "center" || value === "right" ? value : "left";
}

export function changeTableStructure<T extends TableLayout & {rows: string[][]}>(
  data: T, axis: "row" | "col", index: number, operation: "add" | "remove",
): T {
  const change = <V,>(items: V[], newValue: V) => {
    const next = [...items];
    if (operation === "add") next.splice(index + 1, 0, newValue);
    else next.splice(index, 1);
    return next;
  };
  const rows = axis === "row" ? change(data.rows, Array<string>(data.rows[0].length).fill("")) : data.rows.map(row => change(row, ""));
  const cellAlignments = data.cellAlignments && (axis === "row"
    ? change(data.cellAlignments, Array<TableCellAlignment>(data.rows[0].length).fill("left"))
    : data.cellAlignments.map(row => change<TableCellAlignment>(row, "left")));
  const cellStyles = data.cellStyles && (axis === "row"
    ? change(data.cellStyles, Array.from({length: data.rows[0].length}, (): TableCellStyle => ({})))
    : data.cellStyles.map(row => change<TableCellStyle>(row, {})));
  let columnWidths = data.columnWidths;
  if (axis === "col" && columnWidths) {
    if (operation === "add") {
      const split = [...columnWidths];
      split[index] /= 2;
      split.splice(index + 1, 0, split[index]);
      columnWidths = widthWeights(split);
    } else {
      columnWidths = widthWeights(columnWidths.filter((_, c) => c !== index));
    }
  }
  return {...data, rows, columnWidths, cellAlignments, ...(cellStyles ? {cellStyles} : {})};
}
