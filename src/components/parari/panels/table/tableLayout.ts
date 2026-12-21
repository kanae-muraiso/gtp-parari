// Layout is optional TABLE SSOT metadata; absent values preserve legacy layout.
export type TableCellAlignment = "left" | "center" | "right";
export type TableLayout = { columnWidths?: number[]; cellAlignments?: TableCellAlignment[][] };

export function validColumnWidths(widths: number[] | undefined, count: number): number[] | undefined {
  return widths?.length === count && widths.every(w => Number.isInteger(w) && w > 0 && w <= 10000) ? widths : undefined;
}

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

export function validCellAlignments(alignments: TableCellAlignment[][] | undefined, rows: string[][]): TableCellAlignment[][] | undefined {
  if (!alignments || alignments.length !== rows.length || !alignments.every((row, r) =>
    row.length === rows[r].length && row.every(a => a === "left" || a === "center" || a === "right")
  ) || !alignments.some(row => row.some(a => a !== "left"))) return;
  return alignments;
}

export function cellAlignment(layout: TableLayout, row: number, col: number): TableCellAlignment {
  return layout.cellAlignments?.[row]?.[col] ?? "left";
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
  return {...data, rows, columnWidths, cellAlignments};
}
