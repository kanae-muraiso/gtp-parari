# PARARI GALLERY — Phase 1 (2026-12-17 JST)

## Scope
Stage 1 is an isolated operator catalog. It does not change the static 68 images,
the IMAGE/COVER picker, work SSOT, Viewer, billing or user image storage.
The new catalog is NOT visible in author workflows until a separate Stage 2.

- Manager: `/my/operations/gallery` (existing superuser menu and server-side internal admin allowlist).
- Dedicated catalog tables and storage buckets; draft objects are private, approved
  objects use immutable UUID paths in a public bucket. Hiding an asset does not delete
  published objects. Originals are normalized WebP (max 2560px), metadata stripped,
  with 480px thumbs. Byte-identical normalized assets are detected as duplicates.
- Admin selects multiple files; one multipart request per file (4 MiB input limit).
- Source and usage conditions are required. Publication is an explicit admin operation.
- Category slugs remain stable, labels support the ten PARARI languages (ja/en required).
- The existing stock images and categories remain bundled; category seed slugs define
  the future mapping. Stage 2 must join by stable slug and preserve original URLs.

## External upload protocol
Create a dedicated import key in the manager. It is displayed once. Only the SHA-256
hash is stored. Revoke any unused/lost key in the same manager. It permits import only;
no catalog enumeration, public approval or removal. Use a different key in the dev
and production environments. Keep it in a secret manager, never in a work or client JS.

Use HTTPS, one file per request:
```sh
curl --fail-with-body -X POST "$PARARI_ORIGIN/api/gallery/import" \
  -H "Authorization: Bearer $GALLERY_IMPORT_KEY" \
  -F 'file=@cover.webp' \
  -F 'title=Evening in Kyoto' \
  -F 'category_slug=world-travel' \
  -F 'source=PARARI original artwork' \
  -F 'license=Approved for use in PARARI works' \
  -F 'tags=travel,Kyoto'
```
HTTP 201 returns `{id,duplicate:false,status:"draft"}`; HTTP 200 with
`{duplicate:true}` means normalized bytes already exist. Invalid or revoked tokens
are rejected. Check HTTP results per image and retry only failed uploads.
All new imports are drafts: the API cannot override status, IDs or storage settings.

## Development rollout
Migration `database-migrations/supabase/migrations/20261216150219_parari_gallery_phase1.sql`
contains only three new tables and two new buckets. Follow the existing DB migration
workdir instructions; validate against the development project first. Do not apply to
production until separate approval. Never run all unrelated pending migrations to deploy
this change.

Run `npm run test:gallery-phase1` (PGlite SQL and in-memory Storage adapter, actual
route modules and Sharp codec). Also test on a signed-in development Manager,
including real Storage privacy and public access. Build/typecheck and existing
IMAGE/COVER regression must pass. Production and preview are distinct.

## Stage 2 original integration requirements
New catalog read endpoint returns only approved metadata and immutable URLs.
Load the live catalog alongside the fixed list when the existing shared picker
opens, not when the editor opens; paginate, maintain fallback to bundled gallery,
and reuse existing IMAGE/COVER serialization. Check crop/text overlays, reader,
EPUB and existing works. No SSOT format change. Integration must start again from
latest main after overlapping IMAGE/COVER/NEWSLETTER development settles.

## Stage 2 implementation (2026-12-17 JST)
The standard `ImagePanelEditor` (also used by COVER) now mounts
`StockGalleryPicker` only when the author enters "ギャラリーから選ぶ".
The stock list remains bundled and keeps every URL. Category slugs connect the
original categories to administrator-managed labels/order; new categories appear
when they have a published asset. New images load in pages of 24, with lazy
thumbnail loading, abortable requests and retry. A live catalog outage retains
the existing 68 images.

- GET `/api/gallery/catalog`: public category names/order only; includes the
  original five plus categories with an approved asset.
- GET `/api/gallery/catalog?category=<slug>&page=1`: only published assets;
  title, source, use conditions, stable full-image URL and thumbnail URL.
  No drafts, hidden assets, key data, hashes or operator metadata are projected.
- `Cache-Control: no-store`: opening the gallery again sees additions or removals
  without deployment. A hidden previously-published file remains available at
  the saved URL, as intended.
- The full immutable Storage URL goes through the **existing** IMAGE/COVER SSOT
  update path. The thumbnail is never serialized. No work schema, reader,
  export API, authorization or billing change is needed.
- Development DB migration from Phase 1 is sufficient; no new schema or
  production migration is introduced in this stage.

`test:gallery-phase2` tests actual read routes with a service-role adapter, the
real editor in a DOM, category/pagination/permissions, fallback and retry,
saved URLs through reopen and reader, crop/text URL wiring, and real EPUB archive
generation with a mocked WebP fetch. Hosted sign-in, Storage/CORS and upload
verification remain separate from this test. Both gallery tests are included
in the build regression gate.
