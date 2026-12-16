# PANEL audience — first preview

Base: ordinary PAGE editor on main 52854a2d. Work-level confidentiality
and eligibility are separate from panel visibility. For publications whose
existence must not be disclosed, publish a separate membership work.

## SSOT and reader
- No attribute: existing behavior (everyone already authorized for the work).
- `[T audience=subscriber]`, `[ARTICLE audience=paid] Title`, same
  attribute grammar for other body PANEL tags; PAGE/BOOK/WEB structure and
  private extension tools do not have a selector.
- AUTHOR can preview everyone, subscriber, paid through the existing /p
  reader and share-read. The request override is owner-only on the server.
- Real newsletter subscription/paid entitlement linkage is a later step;
  ordinary readers always receive only public panels. Login, account Plus,
  buying a work or unrelated membership cannot grant panel access.
- An ARTICLE restriction covers all children; children can be stricter.
  Filtering precedes reader document composition, TOC, SEO and sales preview.
  The underlying source is not rewritten by viewing. Direct source SELECT
  is restricted to owners and actual editors for marked works.
- Translation publication and HTML email export are deferred on marked works
  to avoid reassigning fields or distributing limited content inadvertently.
  Class public landing/event embeds fall back to their ordinary standard pages
  for marked works. Raw shelf data and source-derived thumbnail fallbacks are
  withheld on marked works.
- The preview retains the existing media storage and URL behavior. A previously
  shared public image/video/audio URL is not made private by this attribute.
  Do not use actual confidential information in this preview; earlier preview
  deployments share the development database and have not received this code.
  MEMBERSHIP is also not a private-media storage feature.

## Deploy
Migration 20261216032359 was applied to parari-dev only. Must be reviewed and
applied to production together with reader code before any real restricted
publication. No production migration, merge or fixed preview alias switch.
