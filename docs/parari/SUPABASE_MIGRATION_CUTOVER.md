# Supabase migration cutover plan

Last reviewed: 2026-11-29

## Current environments

- Vercel Production uses production Supabase project `gqlwepkldjxqvlfxsoel`.
- Vercel Preview and Development use isolated Supabase project `nthvimbghnxiqrilwgkp`.
- Development data is test data and must not be copied into Production.
- No Production schema, data, Auth CAPTCHA, or migration-ledger change is part of this plan.

## Why normal `supabase db push` is not safe yet

The migration histories are not a reliable representation of one another:

- Production reports 193 migration-ledger entries; repository `main` has 138 active migration files.
- Only 49 version numbers overlap. Production has 144 ledger versions not present as active files in `main`; the repository has 89 file entries without a matching Production version (including a duplicate timestamp).
- Development currently records three temporary baseline entries: `20261129043631`, `20261129043817`, and `20261129043841`. The final entry represents the CLASS A schedule-count change, but its checked-in file on PR #338 is timestamped `20261129100000`.
- The checked-in history starts with a migration that assumes pre-existing application tables. It is not a complete empty-project bootstrap.
- The repository does not yet contain `supabase/config.toml`.

A read-only schema comparison on 2026-11-29 found 150 relations, 337 indexes, 171 public policies, and the public constraints aligned between Production and Development. The visible columns/defaults for `user_private_profiles` match, though their physical column positions differ because of a dropped-column slot. The app-relevant schema difference currently visible is that Development has dropped the `class_a_limit_new_class` trigger and `class_a_guard_new_class()` function via the development migration, while Production still has them. The `supabase_vault` extension versions also differ (Production 0.3.1, Development 0.3.2); this is platform-managed. This comparison does not yet constitute a full migration-chain/bootstrap verification.

Until the migration cutover is complete, do not run `supabase db push`, `supabase migration squash --remote`, or `supabase migration repair` against Production. Do not apply the old migration directory to a fresh project. A CLI push can attempt SQL that the live database already has, and remote squash/repair changes Supabase's migration ledger.

## Recommended cutover

1. Preserve the existing migration files unchanged in a dated archive outside the active `supabase/migrations` directory. Do not delete or rewrite them.
2. Add a new active schema baseline generated from the **Production schema only**, with no member, work, or other application rows. Add required Storage bucket/policy configuration separately because a normal schema dump does not copy Storage objects.
3. Keep the CLASS A schedule-count change as a migration after the baseline. Do not fold it into the baseline; Production still has the guard and must receive the change only through an approved release.
4. Resolve the timestamp mismatch between Development's three ledger entries and the canonical checked-in migration files. Compare schema, extensions, bucket definitions, and Storage policies before deciding any ledger repair.
5. Prepare the exact cutover procedure: the baseline filename/version, whether historical ledger entries can remain untouched, any Development ledger adjustment, backup/export status, and what command will be run in each project. Review the baseline from a clean, isolated Supabase project before Production is considered.
6. If approved, mark the baseline as already applied in the existing Production database through a migration-ledger metadata operation. Do not execute the baseline DDL on Production or alter application rows. Preserve historical ledger rows unless the reviewed CLI procedure proves a specific change is required.
7. After the cutover, create timestamped SQL files with `supabase migration new <name>`, apply each to Development first, commit the exact SQL alongside related code, and apply the reviewed migration to Production only after explicit release approval.
8. Use the same migration SQL and version in both environments. Never transfer Development member/work data to Production.

## Production gate

The Production ledger operation is **not performed by this plan**. Before any change, present the exact migration version and command, the before/after ledger effect, backup/export status, and confirmation that it will not run schema DDL or copy data. The active migration directory must be ready first. If a schema mismatch remains, stop and reconcile it.

## Operational checklist for each schema change

- Write a timestamped migration file before applying SQL.
- Review the SQL for data changes, destructive operations, grants, RLS, and function ownership/search path.
- Apply the migration to Development first and inspect its migration history.
- Include the exact SQL file in the code PR; do not make unrecorded Dashboard SQL Editor changes.
- Before a Production release, compare the file against the reviewed PR and take a current backup/export.
- Apply the same file/version to Production in the release window; verify the migration ledger and resulting schema.
- Keep all application test data in Development.
