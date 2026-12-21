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
