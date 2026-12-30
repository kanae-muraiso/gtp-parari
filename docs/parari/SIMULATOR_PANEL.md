# SIMULATOR panel v1 (2026-12-30 JST)

## SSOT and integration
A top-level standard PAGE (including inline BOOK PAGEs) can add SIMULATOR through the existing insert menu. A referenced PAGE is edited at its source. The only persisted definition is:

```
[SIMULATOR]
config: {"version":1,"title":"Example",...}
[/SIMULATOR]
```

The JSON is the payload of this SSOT tag, not a separately stored model. Parsing is strict, versioned, and bounded. References are to input IDs or earlier calculations only. No JavaScript evaluation, user-defined executable code, reader input persistence, external APIs, or DB migration. Author draft and reader values are local; only explicit Apply updates SSOT. Create/edit cancellation leaves the source untouched. Existing style/audience/revision behavior is retained. New or changed invalid top-level configurations are rejected at the existing work-save boundary.

The author chooses a blank model or the Japanese classroom/CAC/LTV templates, sets inputs, chooses arithmetic operations and visible outputs, then previews and applies. The UI uses the ten existing locale codes. Templates are illustrative, not an economic forecast. Units and formulas remain unchanged by content translation; only human-readable names, descriptions, and notes are eligible. Published calculations are inspectable by readers; no confidential variables or formulas should be included. PDF and EPUB share a static default-value table, with an explicit noninteractive notice.

## Scope
No new placement in WEB, NEWSLETTER, CAROUSEL, ARTICLE, SUBSCRIBE or specialized STEPBOOK content. No account, commerce, extension or storage schema change. No conditional formulas, cross-field validation, charts, scenario comparison, or AI formula construction in v1. The CAC template warns that trial-derived memberships must not exceed trial participants.

## Test gate
`npm run test:simulator-panel` covers template calculations, limits and invalid operands, round-trip, common style, audience filtration, translation fields, old inline BOOK, static print and EPUB, actual reader recalculation/reset, editor template/create/cancel/apply, and the real PAGEComposer insertion menu. Included in the existing build regression gate. This is a synthetic test; deployment and authenticated browser verification are separate gates.
