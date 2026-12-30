# Sprint F4 Completion Report

## Deployment readiness verdict

**READY FOR EXPLICIT PRODUCTION DEPLOYMENT APPROVAL**

This verdict means production migration execution may be considered only after a separate explicit approval. No migration was applied by this rehearsal.

## Project verification

- Project: Beauty Chemistry
- Project reference: `cmedsdequyetdoohlxed`
- Supabase CLI: repository-local 3.8.0
- Production PostgreSQL: 17.12
- Remote public table count: 0
- Pending migrations: 4
- PITR: disabled

## Migration manifest verification

All local migration files match the manifest:

| Migration | SHA-256 |
|---|---|
| `20261209122000_sprint_a_foundation.sql` | `642c54397a319c47a05612dcd693afc11b22192679be20aa78f58f3eac2e4083` |
| `20261229193000_ai_usage_quotas.sql` | `6b32b165f70f804b48f216512d2d58b7028be22a0cf9df3042f92dae2ef88735` |
| `20261229200000_sprint_e_database_hardening.sql` | `463ab98cb314885e0099c5e86b06bfbaba4b62b665065377950313a6ceab3668` |
| `20261229210000_sprint_e2_connected_experience.sql` | `f471f64d585896b44dea158e12bf0be609b7eb33414a569b478b83076a4975e3` |

## Migration inspection

The sequence is ordered by dependency:

1. Foundation creates the canonical public tables, foreign keys to `auth.users`, metadata triggers, account-owned RPCs and RLS.
2. AI quota and membership migration adds its five public tables and inserts free/premium limit rows.
3. Database hardening replaces quota/provider functions and adds six indexes.
4. Connected-experience migration adds column-level `authenticated` grants to existing Sprint A tables.

Potentially sensitive operations are limited to:

- Security-definer functions, using `set search_path = ''` and explicit `public`, `auth`, or `extensions` references.
- Ownership of selected functions to `postgres`.
- Table, function and column grant/revoke statements.
- RLS enablement and account-scoped policies.
- Triggered metadata and soft-delete behavior.

No migration contains `DROP TABLE`, `DROP SCHEMA`, `TRUNCATE`, destructive `DELETE`, or `UPDATE` statements against existing application data. The data-bearing operation in migration 2 inserts only the two AI limit seed rows.

The migration 1 `create extension` and foreign keys correctly depend on Supabase-compatible `extensions`, `auth.users` and `auth.uid()`; migration 1 must remain first.

## Disposable rehearsal

The complete sequence was applied to a fresh disposable PostgreSQL 17.12 container. Every migration exited successfully.

The resulting public schema contained:

- 20 tables
- 48 indexes
- 16 public functions
- 11 triggers
- 37 RLS policies
- RLS enabled on every public table

All security-definer functions were owner-verified as `postgres`.

## Test verification

Passed:

- `test/sprint-a-foundation-regression.sql`
- `test/sprint-a-operational-rpc-regression.sql`
- `test/sprint-b-ai-usage-regression.sql`
- `test/sprint-e-database-hardening.sql`
- `test/sprint-e2-local-integration.sql`
- `test/sprint-e-concurrency.sh`
- Repository Node suite: 285 tests passed, 0 failed

The concurrency suite verified:

- Two-session final-unit quota reservation allows one reservation
- Concurrent routine reorder leaves one valid position set
- Concurrent soft-delete/reorder produces a consistent final routine state

## Authenticated dry run

Using the existing CLI 3.8.0 login with `SUPABASE_ACCESS_TOKEN` omitted, `supabase db push --linked --dry-run` returned:

```text
Would push these migrations:
20261209122000_sprint_a_foundation.sql
20261229193000_ai_usage_quotas.sql
20261229200000_sprint_e_database_hardening.sql
20261229210000_sprint_e2_connected_experience.sql
```

The JSON dry-run result contained exactly those four filenames and no seed or role changes.

## Backup verification

Backups remain intact outside the repository:

| File | Size | SHA-256 |
|---|---:|---|
| `beauty-chemistry-public-schema.sql` | 1,410 bytes | `995ae9cc6b54dd20ff67d6730c8dc77b7c2ee5be7544a33219427f94ac803533` |
| `beauty-chemistry-public-data.sql` | 730 bytes | `f30d7969dc136fc1d6fd535466d790764f6e9668676cae38b6d7a5a2198a1f12` |

The directory is `/home/codespace/beauty-chemistry-backups`.

The report remains intact at `PRE_MIGRATION_BACKUP_REPORT.md`.

These are logical public-schema backups only. They do not include Auth users, actual Storage objects, Storage metadata outside the dump scope, secrets or project configuration. PITR remains disabled.

## Preserve backups outside Codespace

Before deployment, copy both SQL files and the report to an approved external destination, for example a secure personal/local encrypted volume or private secure object storage. Suitable options include:

- Encrypted local archive from another trusted machine
- Organization-approved secret-safe file storage
- An encrypted cloud drive with MFA and restricted sharing

Do not upload the files to a public repository or unapproved shared folder. Verify the downloaded copy’s SHA-256 matches this report.

## Deployment prerequisites

Before production deployment:

1. Preserve an external copy of both SQL backups and the report.
2. Obtain explicit separate approval for the actual `supabase db push`.
3. Re-run the authenticated dry run immediately before deployment.
4. Apply migrations one at a time if the chosen workflow permits it.
5. Stop on the first migration error.
6. Verify the public object inventory and RLS/grants after deployment.
7. Run application smoke tests for authentication, quota reservation and account-owned writes.

No billing, PITR, project-settings or authentication changes were made.
