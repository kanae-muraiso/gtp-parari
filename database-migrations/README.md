# Supabase database migrations

This directory is a dedicated Supabase CLI workdir for database changes. The historical files in the repository's existing `supabase/migrations/` are retained unchanged; do not point this new CLI workflow at them.

## Environment routing

- Development / Vercel Preview: project ref `nthvimbghnxiqrilwgkp`.
- Production / Vercel Production: project ref `gqlwepkldjxqvlfxsoel`.
- Never copy Development auth users, works, or other application rows to Production.

Use the CLI 2.39 syntax already installed on the project Mac:

```sh
npx supabase --workdir ./database-migrations link --project-ref nthvimbghnxiqrilwgkp
npx supabase --workdir ./database-migrations migration list --linked
```

The active files in `database-migrations/supabase/migrations/` are:
- `20261129090000_production_schema_baseline.sql`: Production DDL only; no application table rows.
- `20261129095000_storage_configuration_baseline.sql`: five bucket definitions and 18 `storage.objects` policies; no Storage objects.
- `20261129100000_class_a_unlimited_schedule_count.sql`: the distinct CLASS A schedule-count change.

The Production and Development bucket definitions and Storage policies currently match.

## Development bootstrap

Development already has the baseline schema and Storage metadata under temporary ledger versions `20261129043631` and `20261129043817`; the CLASS A change is present under temporary version `20261129043841`. After the PR is merged and these files are available locally, confirm the linked project ref is Development. Then record the canonical baseline files as already present in Development. This changes only the migration ledger and does not execute their SQL:

```sh
npx supabase --workdir ./database-migrations migration repair 20261129090000 20261129095000 --status applied --linked
npx supabase --workdir ./database-migrations db push --dry-run --linked
```

The dry run should show only `20261129100000_class_a_unlimited_schedule_count.sql`. The SQL is idempotent and should be a no-op on the already prepared Development schema. Apply it to Development to record the canonical version:

```sh
npx supabase --workdir ./database-migrations db push --linked
npx supabase --workdir ./database-migrations migration list --linked
```

## Future schema changes

1. Create a file with `npx supabase --workdir ./database-migrations migration new <short-name>`.
2. Review the SQL and apply it to Development first; inspect with `db push --dry-run` before `db push`.
3. Commit the exact migration file in the same PR as the related application change.
4. Apply the same file/version to Production only after the release is reviewed and approved.

Do not use `--include-all`, `migration squash --remote`, or `migration repair` against Production without a separate reviewed cutover plan. Production currently has 193 historical migration records that do not match the active repository history. Marking the new baseline as applied on Production would only change migration-ledger metadata; it would not execute the baseline DDL or change application rows. Explain the exact version and command before doing so.

## Recovery limitation

A clean rebuild of a fresh Supabase project from this workdir has not yet been verified. Do not use these migrations for emergency restore or as a production bootstrap until a clean isolated rebuild has been reviewed.
