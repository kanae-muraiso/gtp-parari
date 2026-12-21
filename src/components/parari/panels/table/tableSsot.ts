// src/components/parari/panels/table/tableSsot.ts
// 2026-10-30 JST
// PART: TABLE SSOT codec. Cell text remains in the work's sole SSOT.
export type TableCellAlignment = "left" | "center" | "right";
export type TableLayout = { columnWidths?: number[]; cellAlignments?: TableCellAlignment[][] };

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
  for (const line of lines.slice(1)) {
    if (line === "[/TABLE]") break;
    if (line.startsWith("caption: ")) caption = decode(line.slice(9));
    else if (line.startsWith("header: ")) header = line.slice(8).trim() !== "false";
    else if (line.startsWith("widths: ")) columnWidths = line.slice(8).split(",").map(Number);
    else if (line.startsWith("alignments: ")) cellAlignments = line.slice(12).split(";").map(row => row.split(",") as TableCellAlignment[]);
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
  return { caption, header, rows: padded, ...(widths ? { columnWidths: widths } : {}), ...(alignments ? {cellAlignments: alignments} : {}) };
}

export function serializeTablePanel(data: TablePanelData): string {
  const widths = validColumnWidths(data.columnWidths, data.rows[0]?.length ?? 1);
  const alignments = validCellAlignments(data.cellAlignments, data.rows);
  return ["[TABLE]", `caption: ${encode(data.caption)}`, `header: ${data.header}`,
    ...(widths ? [`widths: ${widths.join(",")}`] : []),
    ...(alignments ? [`alignments: ${alignments.map(row => row.join(",")).join(";")}`] : []),
    ...data.rows.map(row => `|${row.map(encode).join("|")}|`), "[/TABLE]"].join("\n");
}

export function createTablePanel(): string {
  return serializeTablePanel({ caption: "", header: true, rows: [["", ""], ["", ""], ["", ""]] });
}
