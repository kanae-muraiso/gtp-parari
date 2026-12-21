# LIST PANEL — STEP 1 (2026-12-22 JST)

The existing LIST SSOT remains the only authored source. The optional header attribute identifies the list presentation independently of the existing color variant and common panel styles.

```
[LIST:primary listmarker=number] Travel
[ITEM]
Passport
[ITEM]
Ticket
```

- Omitted marker = existing bullet list, `listmarker=number` = automatic decimal numbering, `listmarker=check` = static check glyph, `listmarker=none` = no marker. Invalid or duplicate values fall back to bullets. Changing back to bullets removes the optional attribute. No authored numbers are removed.
- The Design selector is available in ten UI locales. Existing title, items, reorder/delete/add controls, rich inline text and panel styles are retained. Explicit ITEM content beginning with existing emphasis delimiters is preserved rather than stripped as a bullet; legacy untagged item parsing remains unchanged.
- The server-safe reader projection passes only the validated marker, not source markup. PAGE and BOOK share the current legacy UI render path. The EPUB3 writer uses ordered and unordered list elements; check glyphs are static text, not a checkbox or script. The bullet option retains the existing EPUB output. EPUB check/no-marker appearance should also be checked in Kindle Previewer; no Kindle-device verification is claimed. HTML email output remains its prior simplified list behavior.
- `npm run test:list-markers` validates all four choices, existing LIST compatibility, actual React controls, auto renumbering, PAGE and BOOK readers, the actual composer (common styles and adjacent text), ten UI locales and XML inside generated EPUB archives. Included in the normal build gate. No DB migration, access change, hierarchy or bulk-paste features.

## STEP 2 — editing and hierarchy

An optional ITEM attribute stores depth in the existing SSOT without a database change:

```
[LIST listmarker=number] Travel
[ITEM]
Preparation
[ITEM level=1]
Passport
[ITEM level=2]
Check expiration
[ITEM]
Departure
```

- Plain ITEM remains depth 0. Depth 1 or 2 is optional (three levels total); invalid values fall back to depth 0 and skipped parents are normalized. Existing untagged and tagged flat LISTs retain their original behavior. Authored numbers and rich inline text are preserved.
- Enter adds and focuses the next sibling, after the current item's children. Shift+Enter remains a line break. Tab/Shift+Tab indent/outdent when possible; explicit buttons provide the same operations for touch and keyboard. Each level has its own numbering sequence. A parent moves together with its descendants, including drag-and-drop and sibling arrows. Outdent places a branch after its former parent's remaining descendants, and deleting a parent promotes children rather than deleting them.
- Bulk input appends one plain-text line per root item, skipping blank lines and familiar bullet prefixes; manually authored numbers remain. To avoid accidentally interpreting structural panel tags, bulk input rejects them. Limit: 500 lines / 50,000 characters per operation. Drag has buttons as a fallback.
- PAGE/BOOK reader and EPUB3 use nested semantic lists; all four marker styles from STEP 1 remain available. HTML email continues its previous simplified behavior; direct Kindle-device appearance has not been verified.
- The same regression suite now checks hierarchy round trips, numbering, actual editor keyboard/focus/drag and bulk controls, translations, composer style retention, and EPUB XHTML hierarchy.

## STEP 3 — compact design settings

Only nonstandard selections add optional header attributes; the existing LIST structure, marker, variant, levels, rich text and common panel style remain unchanged.

```
[LIST:primary listmarker=number listgap=wide listtext=120 listtitle=150] Travel
[ITEM]
Preparation
[ITEM level=1]
Passport
```

- Item spacing: omit for the existing standard; `listgap=compact` or `listgap=wide` adjusts sibling and nested-list spacing. Item text and title size are independent; `listtext=80|120|150` and `listtitle=80|120|150` scale the respective existing base sizes. The standard 100% is omitted; invalid or duplicate values fall back to the existing defaults. Inline rich-text sizes remain relative to the selected item size.
- The existing Design menu now groups format, spacing, item size, title size and the existing background variant selector in a responsive grid. Localized preset names, a color swatch and a reset for spacing/size are provided in all ten UI locales. Reset restores only the new settings, keeping color, marker, hierarchy and content. Existing color-variant rendering and the independent common panel background settings are unchanged.
- The WYSIWYG editor updates immediately; the public PAGE/BOOK projection returns only the validated display values. EPUB exports relative font sizes and semantic nested lists with explicit optional spacing CSS. Legacy color variants are not newly exported as book backgrounds. Default LIST HTML appearance remains unchanged; Kindle-device behavior is not claimed.
- The regression suite covers all four markers, nested and flat display, invalid/duplicate/default options, localized controls, immediate editor changes, reset/reopen, composer common styles, reader projections and generated EPUB XHTML/CSS. No DB changes, migration, access changes or new persistence source.
