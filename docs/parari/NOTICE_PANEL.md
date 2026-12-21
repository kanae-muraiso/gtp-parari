# NOTICE PANEL – STEP 1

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
The existing `pstyle.*` attributes remain the only saved appearance settings.
Legacy notices retain the existing variant-based defaults until edited.
PAGE/BOOK readers reuse the existing PanelFrame styling; no reader changes.
EPUB keeps its previous semantic aside and rich-text output. Preset colors
are not newly introduced into EPUB in this step. Title typography, alignment,
icons and EPUB design fidelity are deferred to STEP 2/3.

## Regression tests
`npm run test:notice-presets` checks preset application, existing style and title/body
preservation, ten locales, focus editor view/design menu, custom adjustment,
reopen, PAGE/BOOK reader projection and generated EPUB archive.
