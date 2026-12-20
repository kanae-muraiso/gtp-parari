# TEXT WYSIWYG decorations

- `*text*`, `**text**`, `***text***`, and existing `!!color+bold+italic|text!!` keep their existing notation. I and U appear next to B.
- Underline: `⟦u|text⟧`, optionally `⟦u+bold+italic+red|text⟧` with an existing named color. A literal backslash or `⟧` in the body is backslash-escaped. Only recognized modifier names are accepted. Underlined text is a plain text run, not HTML.
- Divider: `⟦hr⟧` on its own paragraph (empty line separators as for headings). Three hyphens, em dashes, and the token in a non-standalone paragraph remain ordinary text. Clicking the divider button inserts at the cursor or at the end of a selection, without replacing the selected text. A following paragraph supports continuing writing. Selecting the rule and deleting it removes the same SSOT paragraph.
- The only persisted source is the existing TEXT body. No new panel type, database field, editor-state persistence, or migration. Lexical's horizontal-rule node is a transient TEXT presentation node (not a PARARI structure tag).
- Public viewer, shared rich text renderer, EPUB and PAGE translation use the same dedicated token recognition. Existing link labels remain links and keep their existing formatting behavior.
- `npm run test:text-decorations` tests actual WYSIWYG edit actions, roundtrip, viewer, EPUB, SSOT and translation. DOM geometry is simulated; the fixed preview is for manual interaction testing.
