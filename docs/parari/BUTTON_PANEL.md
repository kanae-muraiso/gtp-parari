# BUTTON PANEL — Design STEP 1 (2026-12-21 JST)

The existing single-line BUTTON SSOT remains the only authored source. Existing variants, widths, alignment, label and URL are unchanged; the added choices are optional colon tokens, before the existing alignment suffix. Default choices serialize without an extra token. No database migration.

```
[BUTTON:primary:w50:bshape-square:bheight-large:btext-small:bbg-light-blue:bfg-purple:bborder-red:center]Go | https://example.com/go
```

- `bshape-square`, `bshape-rounded`; omission = existing pill.
- `bheight-small`, `bheight-large`; omission = existing medium padding.
- `btext-small`, `btext-large`; omission = existing medium font.
- `bbg-<color>`, `bfg-<color>`, `bborder-<color>`: white, black, gray, red, orange, yellow, green, blue, purple; light-yellow, light-pink, light-orange, light-green, light-blue, light-purple, light-gray. Palette values reuse TEXT's named colors/highlights. Invalid values are ignored; no arbitrary CSS. Where custom background is selected and foreground isn't set, a contrasting black or white is chosen automatically. Setting border color adds a 1px line.
- Choosing a preset restores its three colors while retaining shape/height/text size. Reset added styles returns to the unmodified preset without changing URL, label, width or alignment.
- Design and Link menus use ten UI locales. Link editing and opening behavior remain unchanged for STEP 1. Common panel frame styles remain separate.
- The editor, legacy display and compiled public reader share appearance helpers; reader projection includes only validated display fields. Existing email/EPUB button link semantics remain unchanged; custom visual styling is limited to PARARI's editor and web reader for this step.

`npm run test:button-design` exercises old and new SSOT, PAGE and legacy BOOK projection, actual editor controls, URL preservation, reset, colors and ten locales. Included in the regular build gate.

## STEP 2 — Links (2026-12-21 JST)

- Optional `btarget-same` token: opens in the same tab. Omission preserves the original new-tab behaviour. All STEP 1 design tokens coexist unchanged.
- URL, email and telephone shortcuts use the original URL portion of the SSOT. A malformed nonempty draft is not committed; an explicit clearing of the field is supported. URL checking opens only the current valid, saved link and always uses a new tab to preserve the editor. This validates URL syntax and safe protocols, not destination availability. WEB `page:slug` notation remains supported by its reader.
- The author's own public and unlisted PAGE/BOOK picker uses the existing authenticated owner-scoped parari_books query (25 results per request, explicit user-initiated search/pagination). The picker is lazy, uses no privileged key, and excludes private, deleted, expired, foreign, WEB and local-tool works. It saves `/p/<work-id>`, the existing stable reader path; EPUB converts relative links using its existing canonical-domain logic. Access controls and any paid/subscriber reader gate are unchanged. No DB migration.
- Public reader and legacy/editor display share the link safety check and target. EPUB/email retain their existing export handling, including their prior phone-link limitations.
- Regression suite includes real React link controls, mocked owner-scoped work loading and filtering, invalid draft retention, PAGE/BOOK projections, design and link coexistence, and localization.

## STEP 3 — Icons (2026-12-21 JST)

- Optional `bicon-<name>` identifies one of 14 fixed icons: arrow-right, external-link, book, download, mail, phone, cart, calendar, play, check, info, map-pin, home, file. Omission leaves existing BUTTONs unchanged. Optional `biconpos-right` places the icon after the label; omission places it before the label. Invalid values and placement without an icon are discarded.
- Design menu contains a localized icon selector and, only when an icon is selected, a left/right selector. Removing the icon clears placement. Presets and STEP 1 style reset retain the icon; icon changes retain link and layout settings. The button remains a text-labelled link.
- The editor and both web reader paths share the same fixed SVG glyphs, inheriting text size and color. Icons are decorative for screen readers; no uploaded icon, raw SVG, image URL or custom CSS is accepted. SSOT remains the single authored source; database schema, access controls and EPUB/email link export remain unchanged.
- Regression checks include all 14 glyphs, both placements, round-trip SSOT, invalid/omitted options, PAGE/BOOK output, real React editor changes, common panel style preservation and ten UI locales.
