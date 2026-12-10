# Standard PAGE editor milestone — 2026-12-10

## Current scope
- Ordinary PAGE: single standard editing surface. TEXT is directly editable; panels can be folded, rendered or designed. WYSWYG toggles guides only when selected again.
- Four-line writing runway only during active TEXT editing, never stored in SSOT. The reader's explicit panel padding and inter-panel gap remain authoritative.
- Retain previous PAGE editor via `?mode=legacy` for recovery. No destructive deletion of legacy code at this milestone.
- BOOK/WEB structure management, collaboration/exchange diary and VIDEO MIXER dedicated workflows are not replaced at this milestone. CLASS remains out of scope/frozen.

## Deferred — next development cycle
- Drag-and-drop panel reordering, including TEXT. Use a dedicated unobtrusive handle on panel boundaries so it does not interfere with text selection or media playback. Support keyboard and touch alternatives.
- Preserve the entire panel SSOT including metadata, attributes and nested contents when moving. Respect PAGE/BOOK structural constraints and collaboration permissions; do not reorder across document boundaries unless explicitly designed.
- Provide undo/recovery and test no data loss, no automatic TEXT insertion, and correct focus/caret after reorder.
- No drag implementation in this milestone.

## Release gate
- Preview first: confirm inactive/active TEXT height on desktop/mobile, default PAGE opening, save/reopen and public reader; smoke-test older PAGEs, multilingual content, legacy escape hatch, and dedicated routes. Production promotion only on explicit owner instruction.
