# Photo diary — Phase 1, first preview increment

- Base: main 66ec43a655381f840d960474cfdaf1613f23f246.
- Entry: STUDIO / new work / photo diary (`/my/photo-diary`).
- Enable only on the preview branch with `NEXT_PUBLIC_PARARI_PHOTO_DIARY_ENABLED=1`.
- Existing PAGE, BOOK, PAGE_REF and IMAGE SSOT, create/update APIs and ordinary editor are reused. No alternative editor or manuscript store.
- Up to 30 images per selection, 20 MiB original each, compressed JPEG at most 1 MiB per object; experimental total 30 MiB per owner. No changes to normal image quota or storage.
- The browser extracts date/time and GPS before recompression. Sort by local capture date/time; unknown dates remain unknown. GPS stays in memory and is not saved. Place labels are user-entered, optional; optional capture times can appear in captions.
- Separate dev-only private storage bucket, see `photo-diary-preview-storage.sql`. Only an authenticated owner can upload/read/delete. The stable IMAGE URL contains an opaque object reference, not a bearer token. Authorized server reader and export projections sign same-owner image references temporarily. No new public asset endpoint.
- New works are private. Single group creates a PAGE; multiple date groups create a reference BOOK. Existing revision checks apply. Same-screen retry reuses upload and creation IDs. Do not change the fixed preview alias without coordinating any concurrent feature test.
- Local smoke test: `node scripts/test-photo-diary.mjs` (Node 22.18+).
- Pending follow-up: reverse geocoding, optional per-photo place control; durable interrupted batch recovery/cleanup; real iPhone HEIC variants and actual authenticated browser upload / editor / public reader / export regression checks (including image crop, translation and publication paths). Integrate the storage quota with general billing before production. Video and Instagram publishing are separate phases.

## Second preview increment — append to an existing private diary
- Same feature branch and dev-only Storage; no new tables, migrations, SSOT syntax, routes for public users, or production changes.
- The save destination list contains up to 100 recent private works created through the photo diary workflow. Standalone PAGE or reference BOOK; specialized works and linked child PAGEs are not standalone destinations.
- For each date group in a BOOK, suggest a unique matching ISO-date PAGE title; allow selecting any eligible private photo PAGE or a new PAGE. Unknown/ambiguous dates require a manual choice. Existing PAGEs receive IMAGE panels at the end, preserving all existing blocks; existing BOOK outline is appended via the shared helper and revision-checked APIs. The PAGE source keeps the usual translation reconciliation.
- Use the digest of the compressed JPEG for stable photo IDs, and compare exact compressed bytes against up to 100 early-preview random-ID images. Repeated source selections that compress to identical bytes are skipped across the selected diary; re-encoded/cropped photos are not perceptually deduplicated. Work-create retries use existing idempotency IDs; no replacement of previously written text or captions.
- Guard against nonprivate/deleted work, special-purpose BOOK/PAGE, PAGEs in shared BOOKs, invalid translation state, and parser changes to existing blocks. The owner and current revision remain checked by normal APIs.
- Build runs the photo metadata and real-parser append tests. Real signed-in multi-day append, cross-device/HEIC re-encoding, and interrupted-job cleanup are still preview acceptance items. For conversion of a single-day PAGE to BOOK, use the existing ordinary BOOK creation flow; automatic conversion is not included.
