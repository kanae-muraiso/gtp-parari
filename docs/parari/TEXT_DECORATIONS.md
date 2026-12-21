# TEXT WYSIWYG decorations

- `*text*`, `**text**`, `***text***`, and existing `!!color+bold+italic|text!!` keep their existing notation. B applies bold directly; its adjacent ▾ opens italic, underline, strikethrough and clear formatting. H ▾ contains H2, H3 and normal.
- Underline: `⟦u|text⟧`, optionally `⟦u+bold+italic+red|text⟧` with an existing named color. A literal backslash or `⟧` in the body is backslash-escaped. Only recognized modifier names are accepted. Underlined text is a plain text run, not HTML.
- Divider: `⟦hr⟧` on its own paragraph (empty line separators as for headings). Three hyphens, em dashes, and the token in a non-standalone paragraph remain ordinary text. Selecting Divider from the … (other / structure) menu inserts at the cursor or at the end of a selection, without replacing the selected text. A following paragraph supports continuing writing. Selecting the rule and deleting it removes the same SSOT paragraph.
- The only persisted source is the existing TEXT body. No new panel type, database field, editor-state persistence, or migration. Lexical's horizontal-rule node is a transient TEXT presentation node (not a PARARI structure tag).
- Public viewer, shared rich text renderer, EPUB and PAGE translation use the same dedicated token recognition. Existing link labels remain links and keep their existing formatting behavior.
- EPUB3 preserves all eight named foreground colors using the same fixed palette as the editor. Named color alone does not imply bold, including colored underlining; explicit bold/italic are retained. Unnamed legacy red emphasis retains its weight and gains the original red. Size, background and strikethrough combinations continue to preserve their existing colors. Monochrome and reader themes may display the chosen colors differently; the EPUB does not replace them with bold.
- `npm run test:text-decorations` tests actual WYSIWYG edit actions, roundtrip, viewer, EPUB, SSOT and translation. DOM geometry is simulated; the fixed preview is for manual interaction testing.

## Relative size and paragraph alignment

- A ▾: 80%, 100% (inherited/default), 120%, 150%, 200%. Applies to selected text or subsequent typing; 100% removes only the size override. For example `⟦s:150+bold+italic+underline+red|text⟧`. Only the four non-default size values and known modifiers are recognized. Delimiter escaping matches underline. Sizes are relative to the enclosing text/heading, not fixed pixels.
- ≡ ▾: left (default), center, right. Applies to the current/selected paragraphs, including their soft lines. Center/right are recorded with a leading `⟦a:center⟧` or `⟦a:right⟧`; headings retain their `## ` or `### ` prefix. Left removes the override. TOC uses plain heading labels.
- New layout syntax never changes panel boundaries or database schema. Oversized decorated paragraphs are kept intact in the physical-page fallback. Link labels retain the existing plain-label serialization behavior.

## Inline background highlight

- The color dropdown contains separate foreground and highlight palettes with independent reset actions. The existing red-text toggle remains available within the foreground palette. Seven pale colors (yellow/pink/orange/green/blue/purple/gray) and clear. Applies to selected characters or subsequent typing, independently of the panel background. Clear removes only the highlight. New labels follow the ten UI locales.
- `⟦bg:yellow|text⟧` and `⟦bg:blue+s:150+bold+italic+underline+red|text⟧` store the author's highlight and optional existing styles in the same TEXT SSOT. Fixed named palette only; escape backslash and closing delimiter exactly as size/underline. Without a highlight, existing notation remains byte-compatible. The 100% size resets size only. No new DB fields.
- Public/legacy reader, editor, EPUB/HTML email, TOC and PAGE translation share the token grammar, and physical-page fallback keeps highlight runs intact. Existing link labels keep their previous plain-label serialization. Optional dictionary study backgrounds may take precedence visually, without changing author SSOT.

## Strike, clear formatting and history

- S with a strike (under B ▾) toggles selected text or subsequent typing. The default-size token is `⟦st|text⟧` (optional existing flags); size/highlight tokens accept the additional `+strike` flag. Plain `~~` remains literal. The shared reader, EPUB/HTML email, TOC and translation recognize the same grammar.
- T× (under B ▾) clears inline styling (bold, italic, underline, strike, author color, highlight and size) from only the selected characters; with a caret, it resets subsequent typing. Paragraph/heading style, alignment, links and notes are unchanged. Existing link-label serialization remains intact.
- ↶/↷ operate the existing Lexical history for the active TEXT editor session. Buttons are disabled when their respective stack is empty. These operations are not PAGE/PANEL structure history or persistent cross-session history. An externally replaced TEXT starts a fresh history boundary. No new DB fields or persisted history. The four new control labels use the ten UI locales.

## Compact secondary toolbar

- Undo/redo remain direct. H ▾ groups block types; B is a direct bold command and its arrow groups the other inline formats. A ▾ and ≡ ▾ keep the existing size and alignment options. A shared color dropdown shows both palettes; … groups Divider with the existing TEXT/PAGE/CHAPTER split actions when available. Image, link, media and panel insertion remain available. Inline-only fields retain their narrower set of permitted controls. Opening a popup must preserve the selection. Clicking outside or Escape dismisses it. Popup position is constrained to the viewport; actual browser geometry should be checked in preview.
