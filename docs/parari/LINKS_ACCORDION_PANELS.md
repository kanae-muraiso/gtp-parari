# LINKS and ACCORDION writing controls
2026-12-22 JST — integrated Kindle-panel editing improvements on main 5368001.

## SSOT (optional attributes only)
Existing variants, body syntax, legacy content and access rules stay in place. New attributes are validated and omitted for defaults. No new tags, database tables, or migration.

LINKS: label | URL lines are unchanged. All links in a panel share layout (default wrapped buttons, vertical buttons, text), alignment, shape, size, custom colors and opening mode. Attributes:
- linkslayout=vertical|text; linksalign=center|right; linksshape=square|rounded; linkssize=small|large.
- linksbg, linksfg, linksborder use existing BUTTON palette. Text format uses foreground only.
- linkstarget=same (default new tab).
- Editor URL checks reject unsafe schemes; author can paste bare domains, relative addresses, HTTP(S), mailto, or web fragments. Empty value clears an address; invalid nonempty draft remains uncommitted. Existing authorization-safe BUTTON picker selects only owner's linkable public/unlisted PAGE or BOOK, saved as existing URL, no visibility changes. Link editing and ordering are available by an explicit per-link menu without hover. The URL check opens separately in a new tab from editor.

ACCORDION: existing title on opening line, rich body, header/body variants retained. Optional accordiontitle / accordiontext = 80|120|150; accordionalign=center|right; accordionopen=on (default closed). Explicit initial opening only affects WEB readers; editor body remains visible. Existing pstyle frame controls now expose the same six NOTICE color presets, plus reset frame settings; text/header/body design reset is separate (preserves frame and body). Existing plain default legacy accordion remains closed. Body-only variant selection now serializes primary/body instead of silently dropping it.

## Export and compatibility
EPUB hyperlinks stay semantic and reflowable (no UI buttons, target attributes or Web layout); optional link size and alignment are retained. ACCORDION exports all saved text as static aside even if closed on Web. Explicit frame, title/body sizes, alignment and validated header/body colors are reflected with relative CSS and monochrome fallback. Unconfigured legacy aside remains unchanged. Existing security checks block invalid export links; no raw SSOT is emitted by public projection, export does not modify saved author content. Kindle device testing and signed-in preview acceptance remain separate.
