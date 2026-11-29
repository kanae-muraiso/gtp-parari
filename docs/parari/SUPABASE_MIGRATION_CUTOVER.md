# Supabase migration cutover plan

Last reviewed: 2026-11-29

## Current environments

- Vercel Production uses the production Supabase project `gqlwepkldjxqvlfxsoel`.
- Vercel Preview and Development use the isolated development Supabase project `nthvimbghnxiqrilwgkp`.
- Development data is disposable test data and must not be copied into production.
- No production schema, data, Auth CAPTCHA, or migration-ledger change is part of this document.

## Why normal `supabase db push` is not safe yet

The migration histories are not a reliable representation of one another:

- Production reports 193 migration-ledger entries; the repository's `main` has 138 active migration files.
- Only 49 version numbers overlap. Production contains many versions absent from the repository, while the repository has migrations absent from production's ledger.
- The development project currently records three bootstrap entries: `20261129043631`, `20261129043817`, and `20261129043841`. These do not match the checked-in migration filenames.
- The checked-in history starts with a migration that assumes pre-existing application tables. It is not a complete empty-database bootstrap.
- There is no committed `supabase/config.toml` yet.

Until the cutover is completed, do not run `supabase db push`, `supabase migration squash --remote`, or `supabase migration repair` against Production. Do not apply the old migration directory to a fresh project. A CLI push can attempt SQL that the live database already has, and a remote squash/repair changes Supabase's migration ledger.

## Recommended cutover

1. Preserve the existing migration files unchanged in a dated archive directory in Git history. Do not delete or rewrite them.
2. Add a new active migration baseline generated from the **production schema only** (no member, work, or other application rows). Include the required Storage bucket/policy configuration in a separate migration because the normal schema dump does not carry Storage object data.
3. Keep the development-only CLASS A schedule-count change as a distinct migration after the production baseline. Do not fold it into the baseline; it is a real schema difference that may later be released independently.
4. Compare production and development schema, extensions, bucket definitions, and Storage policies. Resolve the development baseline's three temporary ledger versions to the exact checked-in migration versions.
5. Prepare a cutover script listing the exact old ledger versions to retire and the new baseline version to mark applied. Review it against a fresh production schema dump before any production metadata operation.
6. After approval, update only `supabase_migrations.schema_migrations` metadata on Production so the baseline is recognized as already present. This must not execute baseline DDL or touch application rows. Record a pre-change export and the exact before/after ledger.
7. From then on, create timestamped SQL files with `supabase migration new <name>`, apply each file to the isolated development project first, commit it in the same PR as related code, and apply the reviewed file to Production only after explicit release approval.
8. Use the exact same migration SQL and version in both environments. Never transfer development member/work data to Production.

## Production gate

The production ledger cutover is **not performed by this plan**. It is a one-time metadata change needed before normal CLI pushes can be considered safe. Before doing it, present the proposed old-version retirement list, new baseline version, backup/export status, and confirmation that the operation will not run DDL or copy data. If any schema mismatch remains, stop and reconcile it first.

## Operational checklist for each schema change

- Write a timestamped migration file before applying SQL.
- Review the SQL for table data changes, destructive operations, grants, RLS, and function ownership/search path.
- Apply the migration to Development first and inspect its migration history.
- Include the exact SQL file in the code PR; do not make unrecorded Dashboard SQL Editor changes.
- Before Production release, compare the file against the reviewed PR and take a current backup/export.
- Apply the same file/version to Production in the release window; verify the migration ledger and resulting schema.
- Keep all application test data in Development.
