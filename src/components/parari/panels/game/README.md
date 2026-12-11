# GAME PANEL foundation (2026-12-12)

Development branch: game-panel-foundation; based on main. No existing file edits in phase 0.
Status: isolated tic-tac-toe engine, draft SSOT codec and reader UI. Not registered in EDITOR, VIEWER or production.

## Architecture
- GameConfig holds author-owned settings only. Reader play state is local to each mounted panel, never written to work SSOT or database.
- Each game lives in its own module. When registering GAME, use a lazy loader so non-GAME pages do not import gameplay code. Add a registry as additional games arrive.
- Version 1 draft: [GAME] / config: JSON / [/GAME], mirroring FORTUNE's container format. Preserve style attributes via existing panel style machinery when integrating.
- First game: tic-tac-toe, computer or same-device two-player, three difficulty levels. Hard uses minimax; easy uses random; normal mixes both. No online play, score service, database migration or new dependency.
- UI copy for existing ten languages; localized layout and accessibility need browser testing.
- FREE author: one published GAME panel; PLUS+: unlimited and custom materials/options. Readers free. Draft/testing allowed for all. Confirm existing account-wide quota mechanism and enforce on server before enabling public creation. No billing changes in phase 0.
- Preserve existing PAGE, BOOK, WEB and legacy SSOT. Never add loading overhead to pages without GAME.
- Keep production and fixed preview untouched until registration and tests are ready.

## Next integration checklist
1. Register GAME as explicit protected SSOT container and panel tag; round-trip malformed input and adjacent TEXT; preserve unknown game/version configs on future compatibility path.
2. Register author picker/settings and panel edit preview; preserve panel ID and style.
3. Connect compiled and legacy reader paths with lazy game loader; ensure touch and keyboard interaction without triggering page-turn actions. Confirm PAPER/WEB/SLIDE behavior.
4. Add localized editor labels, extension discovery, and server-side entitlement/quota enforcement.
5. Wire engine test into build and add reader/editor regression tests and production bundle check.
6. Merge latest main into this dedicated branch before preview; check existing performance and test all ten languages on desktop/mobile.
7. Publish only after owner verification.

Engine-only test: node scripts/test-game-engine.mjs
