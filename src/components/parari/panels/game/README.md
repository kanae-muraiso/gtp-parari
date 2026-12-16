# GAME PANEL foundation (2026-12-12)

Development branch: game-panel-foundation; based on main. No existing file edits in phase 0.
Status: GAME registered in SSOT parser, panel registry, editor and compiled reader on this branch. Author insertion defaults off; set NEXT_PUBLIC_PARARI_GAME_PREVIEW=1 only in isolated development/preview to try it. Production and fixed preview unchanged.

## Architecture
- GameConfig holds author-owned settings only. Reader play state is local to each mounted panel, never written to work SSOT or database.
- Each game lives in its own module. When registering GAME, use a lazy loader so non-GAME pages do not import gameplay code. Add a registry as additional games arrive.
- Version 1 draft: [GAME] / config: JSON / [/GAME], mirroring FORTUNE's container format. Preserve style attributes via existing panel style machinery when integrating.
- First game: tic-tac-toe, computer or same-device two-player, three difficulty levels. Hard uses minimax; easy uses random; normal mixes both. No online play, score service, database migration or new dependency.
- UI copy for existing ten languages; localized layout and accessibility need browser testing.
- FREE author: one published GAME panel; PLUS+: unlimited and custom materials/options. Readers free. Draft/testing allowed for all. Confirm existing account-wide quota mechanism and enforce on server before enabling public creation. No billing changes in phase 0.
- Preserve existing PAGE, BOOK, WEB and legacy SSOT. Never add loading overhead to pages without GAME.
- Keep production and fixed preview untouched until registration and tests are ready.

## Integration checklist (code written; build/browser tests pending)
1. GAME tag/container registered; codec and adjacent TEXT regression tests added. Future unknown game/version preservation remains to be implemented.
2. Author picker and edit preview wired behind an opt-in preview flag; verify panel ID/style preservation in browser.
3. Compiled reader and shared registry connected to lazy loader; verify legacy reader, touch/keyboard and PAPER/WEB/SLIDE behavior.
4. Add localized editor labels, extension discovery, and server-side entitlement/quota enforcement.
5. Engine and SSOT/reader tests wired into build; add browser regression tests and verify production bundle.
6. Merge latest main into this dedicated branch before preview; check existing performance and test all ten languages on desktop/mobile.
7. Publish only after owner verification.

Engine-only test: node scripts/test-game-engine.mjs

## Six-game extension (2026-12-16)
- Adds solo 15 puzzle (solvable 4×4 board), memory pairs (4/6/8 pairs) and number merge (4×4, target 2048, continue afterward).
- Existing GAME version 1, panel/editor/compiled reader and shared publication quota unchanged. The mode selector is omitted for solo games; number merge has no difficulty selector. Solo modes ignore the saved duel mode; switching back preserves it.
- Gameplay is local and ephemeral. No new dependency, database update, or account-specific game permissions. Initial boards are deterministic from panel ID for SSR/hydration consistency; replay generates a fresh board. Custom images and vocabulary pairs are deferred.
- New engine tests: node scripts/test-solo-games.mjs; SSOT/reader/quota tests cover all six types.

## Nine-game extension (2026-12-16)
- Adds 9×9 Sudoku with verified unique solutions, 40/34/28-clue generation targets and hints; difficulty is approximated by clue count, not a human strategy rating.
- Mine puzzle has difficulty-specific board/mine counts, a safe first reveal including adjacent squares, flood reveal, explicit touch-friendly flag mode and desktop right click.
- Word search uses preset English words and straight horizontal/vertical/diagonal selection in either direction. Tap the two endpoints; overlap is allowed for compatible words. Every requested word is guaranteed present.
- Six existing games and version-1 GAME config, shared renderer, quota and authoring routes are preserved. These three new puzzles are lazy-loaded. Author-defined word lists and custom game materials remain deferred.
