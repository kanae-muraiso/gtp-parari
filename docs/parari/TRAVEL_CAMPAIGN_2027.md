# PARARI TRAVEL — 2027 campaign preview

- Base: main 23196f506c584ff98f8f4a6f5865f3fba11e403a.
- Public entry: /travel. Standalone Japanese how-to: /travel/guide. /travel/start is a noindex auth/activation continuation, never a new authoring interface.
- Product help/marketing copy is not an authored PAGE/BOOK; no new work store, parser, editor, viewer, SSOT fields, migrations, entitlement, or storage policy. Existing /my/photo-diary and existing authoring endpoints remain unchanged.
- The primary CTA checks the existing feature gate. The login continuation is the fixed same-origin /travel/start. A signed-in user explicitly activates STUDIO using the existing helper if needed; no activation on mount, no new work until the existing create flow saves it.
- Both dev and production were checked using a read-only aggregate: no profile with username travel. "travel" is reserved in the existing profile settings validation; no DB schema change.
- Search: canonical www.production, robots noindex on preview and the /travel/start route. Only production + enabled feature may add /travel and /travel/guide to the existing sitemap; the work filtering rules are unchanged.
- Images: optimized first-party campaign illustrations from previously created PARARI_旅を記録しよう_第1弾.zip (01, 03, 05). 02 not used. No real published travel example verified; illustrated completion and guide screen examples are labelled as such. No private work, screenshots with personal information, or photo metadata is shown.
- Preview-specific flag NEXT_PUBLIC_PARARI_PHOTO_DIARY_ENABLED=1 on feature/travel-campaign-2027 only. Use established preview dev project; no production env changes. No login email or actual photo upload initiated during implementation.
- Tests: node scripts/test-travel-campaign.cjs; npm run test:photo-diary; npm run test:workspace-navigation; node scripts/test-auth-return-to.cjs; npm run check:repo-hygiene; npm run typecheck; npm run build.
- Before production: verify phone and desktop preview, signed-in new and existing user (only dev accounts), actual selected photo save and editor opening, update guide screenshots and authorized publicly available work link if available, and recheck username collision. Production merge/deploy requires separate user approval.
