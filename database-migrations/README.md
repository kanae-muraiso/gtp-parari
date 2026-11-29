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

The initial files in `database-migrations/supabase/migrations/` are a production-schema-only baseline, a Storage metadata/policy baseline, and the separate CLASS A schedule-count change. The baseline includes no application table rows or Storage objects.

## Development bootstrap

Development already has the same schema and Storage metadata represented by temporary ledger versions `20261129043631` and `20261129043817`; the CLASS A change is present there under temporary version `20261129043841`. After confirming the checked-out files and linked project ref, record the canonical baseline files as already present in Development. This changes only the migration ledger and does not execute their SQL:

```sh
npx supabase --workdir ./database-migrations migration repair 20261129090000 20261129095000 --status applied --linked
npx supabase --workdir ./database-migrations db push --dry-run --linked
```

The dry run should show only `20261129100000_class_a_unlimited_schedule_count.sql`. It is idempotent and should be a no-op on the already prepared Development schema. Then apply it to Development to record the canonical version:

```sh
npx supabase --workdir ./database-migrations db push --linked
npx supabase --workdir ./database-migrations migration list --linked
```

## Future schema changes

1. Create a file with `npx supabase --workdir ./database-migrations migration new <short-name>`.
2. Write and review the SQL; apply to Development first with `db push --dry-run`, then `db push`.
3. Commit the exact migration file in the same PR as the application change.
4. Apply the same file/version to Production only after the release is reviewed and approved.

Do not use `--include-all`, `migration squash --remote`, or `migration repair` against Production without a specific reviewed cutover plan. Production currently has 193 historical migration records that do not match the active repository history. A Production baseline repair is a separate metadata-only operation; it must be explained and approved before execution.

## Fresh-project recovery

To rebuild a fresh isolated Supabase project, link the CLI workdir to that project and apply the active migrations in timestamp order. This is a schema/configuration bootstrap only; it intentionally has no production or development member/work data.
