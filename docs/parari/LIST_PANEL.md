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
