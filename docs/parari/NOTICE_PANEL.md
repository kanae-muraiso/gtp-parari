# NOTICE PANEL – STEP 1 and 2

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
No new grammar, preset ID, data model, DB migration or separate settings store.
In STEP 1, the existing `pstyle.*` attributes are the only saved appearance settings.
Legacy notices retain the existing variant-based defaults until edited.
PAGE/BOOK readers reuse the existing PanelFrame styling; no reader changes.
EPUB keeps its previous semantic aside and rich-text output. Preset colors
are not newly introduced into EPUB in this step. Title typography, alignment and icons are addressed in STEP 2; EPUB design fidelity remains deferred to STEP 3.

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

Web PAGE and BOOK reader / editor preview honor the new choices. The existing
EPUB semantic aside and content remain unchanged; appearance in EPUB is
deferred to STEP 3. Regression checks include real focus editor settings, all
ten localized choices, content edits, reset, preservation of both style sets,
safe reader projection, rich inline text and EPUB compatibility.
