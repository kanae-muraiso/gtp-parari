# Simple TABLE panel

2026-10-30 JST

TABLE is a text-only grid inserted from the existing panel menu (表). It starts with two columns and three rows. The author can edit cells and an optional caption, toggle the first row as column headings, insert below/right of the focused cell, and remove that row/column. A nonempty removal asks for confirmation. At least one row and column remain. Cell merging, calculations, media, and COLLECTION view switching are outside this implementation.

The work SSOT remains the only stored source. Existing works need no migration and existing tags keep their format. A new explicitly closed panel is added:

```text
[TABLE]
caption: 比較表
header: true
|項目|内容|
|A|説明|
[/TABLE]
```

Each row starts and ends with a pipe; empty cells are retained. Backslash, pipe, newline and carriage return inside a value are escaped as `\\`, `\|`, `\n`, `\r`. Caption uses the same escaping. This prevents user cell text from becoming structural PAGE/BOOK tags. `header: false` makes all rows body rows. Short rows are padded without discarding any cell. The existing explicit-container parser protects the table boundaries. Style attributes remain in the existing header attribute system.

The shared panel registry renders a semantic table with caption and column headers. React escapes text, and the table region can scroll horizontally on small screens. EPUB uses escaped XHTML table/thead/tbody/th/td and line breaks, with simple borders and wrapping. This is a reflow table, not an image or interactive widget.

Validation: `npm run test:table-panel`, `npm run test:epub-export`, the existing unified-viewer and legacy-route regressions, and typecheck. The table test exercises real React DOM cell entry and row/column operations with jsdom, round-trip through block serialization, and the actual EPUB writer. It is not a visual Kindle device test.

## Layout editing (Step 1)

Optional TABLE body fields (approved backward-compatible SSOT extension):

```text
[TABLE]
caption: 比較表
header: true
widths: 3000,7000
alignments: center,left;left,right
|項目|内容|
|A|説明|
[/TABLE]
```

Widths are positive integer weights (1–10000 per column); rendered widths are proportional to their sum. Without the field, the previous automatic column layout remains unchanged. Alignments are row-major, comma-separated per row and semicolon-separated between rows, with values left, center or right. Omit the field when every cell is left-aligned. Invalid dimensions or values are ignored rather than altering text. Drag a separator between first-row cells to resize its neighboring columns; arrow keys also adjust the separator. Dragging previews the layout without saving until pointer-up. Reset widths restores automatic layout. Align the selected cell independently, including headings. Row/column insertion and removal keep the layout attached to its cells; adding a column divides the selected column's width when custom widths exist. The public reader, translated reader and EPUB use the same optional metadata. No DB changes or migrations.

## Cell styling and table borders (Step 2)

Optional body fields, extending the approved Step 1 notation without changing cell text:

```text
[TABLE]
caption: 比較表
header: true
widths: 3000,7000
alignments: center,left;left,right
cellStyles: bold+bg:blue,-;-,underline+fg:red+bg:yellow
borders: 2,purple
|項目|内容|
|A|説明|
[/TABLE]
```

- `cellStyles`: row-major matrix using comma-separated cells and semicolon-separated rows, `-` for default, and `+`-joined flags: `bold`, `normal`, `italic`, `underline`, `strike`, `fg:<TEXT color>`, `bg:<TEXT highlight color>`. Only the named TEXT palettes are accepted; no arbitrary CSS. A default heading retains its existing bold and shaded appearance; `normal` overrides the heading weight. Reset restores the default whole-cell style without changing alignment or cell contents.
- `borders`: table grid width (0, 1, 2 or 3 pixels) and a named TEXT color or `default`. Width 0 hides the grid; 1 with default color is the existing grid. These are table grid settings, not the enclosing panel's existing frame border.
- Omit default metadata. Invalid style metadata is ignored without changing cells. Row/column insertion/removal carries each cell's formatting and alignment with its text. Translation extracts cell text only; rendering applies style metadata in the editor, reader and EPUB. No Lexical state, other panel changes, DB changes or migration.
- Two expandable editing menus (Text & background, Borders) keep the toolbar compact. Controls use the configured UI locale. Cell styles apply to the entire selected cell, not a text substring.

## Grid editing (Step 3)

No SSOT syntax or public reader changes. Copy a spreadsheet range and paste into the starting cell. Tab-delimited multi-cell clipboard text is applied as one grid edit; a spreadsheet HTML-table hint allows single-column clipboard ranges to be identified without parsing or displaying HTML. Ordinary multiline text is still pasted into one cell. The explicit **Paste grid** menu also accepts TSV or CSV, including a single column, trailing empty cells and escaped quoted fields with embedded line breaks. The pasted range expands the table as needed (bounded to 10,000 cells and 1 million characters for a paste); the affected existing nonempty cells require confirmation before overwrite. Target-cell styles and alignments are preserved; newly created cells have default styles. Existing custom column width ratios remain proportional when new columns are appended. Pasted values are literal text, never formulas, HTML or structural syntax.

Select a cell and choose **Move**: move its row up/down or its column left/right. Each move keeps the selected cell, content, alignment and formatting together; custom column widths follow their columns. The first row remains the designated header if the header toggle is enabled. Grid border settings, caption and enclosing panel width are unaffected.
