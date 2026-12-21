# NOTICE PANEL – STEP 1–3

## Editing
In the current Writing editor, open the panel's blue-dot menu and select Style.
The six presets (Standard/column, Information, Tip, Caution, Important, Reference)
use gray, blue, green, yellow, red and purple, respectively. A selection applies
a matching light background and thin border, large radius and medium padding.
Existing fine-grained style controls remain available below the presets.
The selected preset is inferred from these five style values; custom appearances
need not match any preset. Width (where already set in SSOT), outer spacing, line
height, paragraph spacing, the semantic variant, title and body are not changed.
The new preset labels support all ten UI locales.

## SSOT and compatibility
STEP 1 adds no new grammar, preset ID, data model, DB migration or separate settings store.
In STEP 1, the existing `pstyle.*` attributes are the only saved appearance settings.
Legacy notices retain the existing variant-based defaults until edited.
PAGE/BOOK readers reuse the existing PanelFrame styling; no reader changes.
STEP 1 keeps the previous EPUB aside and rich-text output; STEP 2 introduces title/body settings and STEP 3 projects both into EPUB.

## Regression tests
`npm run test:notice-presets` checks preset application, existing style and title/body
preservation, ten locales, focus editor view/design menu, custom adjustment,
reopen, PAGE/BOOK reader projection and generated EPUB archive.

## STEP 2 – text and title presentation

In the NOTICE design editor, open the compact Design section. Title and body
sizes can independently be 80%, 100%, 120% or 150%; title alignment can be left,
center or right. Six fixed decorative icons (information, tip, caution,
important, reference and check), or no icon, and an optional divider between a
nonempty title and body are available. Reset affects only these five choices,
not the common panel style. Labels support all ten UI locales.

The backward-compatible NOTICE header attributes are `noticetitle`,
`noticetext`, `noticealign`, `noticeicon`, and `noticedivider=on`.
Default values (100%, left, no icon, no line) are omitted. Invalid or repeated
values for the same attribute are ignored; all values are restricted to
allowlists. No new storage or database migration. The editor stores these
settings only in SSOT, and the server projects validated values instead of raw
header syntax into the reader. STEP 1 visual style remains independently
stored in the existing `pstyle.*` attributes.

Web PAGE and BOOK reader / editor preview honor the new choices. STEP 3 adds corresponding EPUB appearance; the semantic aside and content remain intact. Regression checks include real focus editor settings, all
ten localized choices, content edits, reset, preservation of both style sets,
safe reader projection, rich inline text and EPUB compatibility.

## STEP 3 – EPUB3 / Kindle-oriented design

Export reads the existing validated NOTICE design and common frame attributes
from SSOT. Only explicit frame settings are converted; an unconfigured legacy
NOTICE (including legacy variants) and ACCORDION retain their original static
aside. No saved format or DB changes. Both standalone PAGE and referenced or
inline BOOK use the existing authorized export path.

- Six preset colors and manual background/border settings become a light,
  dark-text palette with contrasting borders. An explicitly black background
  is adapted to light gray for e-ink/inline-text readability. A monochrome CSS
  media query supplies neutral backgrounds and borders when supported by the
  reader; grayscale conversion remains readable even if the query is ignored.
- Border visibility, rounded corners, padding, bottom spacing, paragraph
  spacing and line spacing are carried into fixed, allowlisted CSS classes.
  Width remains the reflowable text column, not a fixed web-panel width.
- Title/body size uses relative em units, title alignment maps to CSS, and
  the six web icons become static typographic symbols. The optional divider
  is rendered only when both title and body exist. No script, remote icon,
  raw SSOT, or arbitrary author-supplied CSS is included.
- Actual Kindle rendering depends on the conversion/device and may simplify
  CSS, rounded corners or glyphs. No claim of physical Kindle verification.
  No separate export mode or new persisted fields are introduced.

Regression coverage inspects generated EPUB ZIP/XHTML/CSS for all six presets,
monochrome fallback, all icons, manual style, rich text/links/ruby/footnotes,
invalid settings, old aside output and the saved PAGE / referenced BOOK export
route with simulated authorization and storage. Existing export policy remains
"simplify" (not pixel-identical web rendering).
