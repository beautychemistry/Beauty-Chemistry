# Beauty Chemistry Database Foundation Validation

## Canonical migration

- File: `supabase/migrations/20261209122000_sprint_a_foundation.sql`
- SHA-256: `642c54397a319c47a05612dcd693afc11b22192679be20aa78f58f3eac2e4083`
- Line count: `2585`

## Newly executed validation

The canonical migration was applied to the fresh disposable container
`beautychemistry-migration-test-v3` using PostgreSQL 17.12.

Verified object counts after migration:

- Tables: 15
- Public functions: 12
- Non-internal triggers: 11
- RLS policies: 34
- RLS-enabled public tables: 15

The four application security-definer functions are owned by `postgres`
and use `search_path = ""`.

Newly executed in v3:

- Migration application: PASS.
- PostgreSQL version: 17.12.
- Container isolation: network disabled, no ports or mounts.
- RLS table coverage: 15 of 15 tables.
- Profile ownership and cross-user RLS checks: PASS.
- Profile metadata update, protected ID/created-at and no-op behavior: PASS.
- Sync-state metadata, protected ID/user ownership and no-op behavior: PASS.
- Shared shelf-product trigger: PASS.
- Sync-device metadata trigger: PASS.
- Migration-RPC anonymous/authenticated execute privileges: PASS, all three denied.
- Security-definer shelf-delete replay and cross-user behavior: PASS.
- Club records: all four supported entity types returned soft-delete success;
  complete cross-user/replay matrices remain not run in this suite.
- Routine soft-delete: PASS.
- Routine replacement:
  - Valid reorder: PASS.
  - Duplicate product list: PASS expected `duplicate_shelf_product`.
  - Deleted/missing shelf product: PASS expected
    `cross_user_deleted_or_missing_shelf_product`.
  - New routine creation: PASS.
- All executed test transactions were rolled back and no test fixture
  rows remained.

## Newly executed v3 SQL suites

The following suites were executed separately with
`ON_ERROR_STOP=1`, verbose output and outer `ROLLBACK`:

- `test/sprint-a-foundation-regression.sql`: PASS.
- `test/sprint-a-operational-rpc-regression.sql`: PASS.

Foundation suite assertions executed successfully for:

- Profile own-insert, own visibility and cross-user isolation.
- Cross-user profile insert rejection.
- Profile mutable, explicit-version, no-op and protected-ID/created-at behavior.
- Anonymous profile denial.
- Sync-state mutable, no-op and protected-ID/user-ID behavior.
- Shared shelf-product and sync-device metadata triggers.
- Migration-RPC execute privileges.
- Authenticated/anonymous grants for the four application
  security-definer functions.
- Shelf, routine and bingo soft-delete state.
- New-routine replacement state.

Operational suite assertions executed successfully for:

- Shelf soft-delete success and replay.
- Shelf payload-mismatch, cross-user, stale, missing, deleted and
  anonymous-denial behavior.
- Soft-delete behavior for bingo, quiz draft, quiz result and diary entry.
- Routine soft-delete success and state.
- Routine replacement, duplicate-product rejection, deleted-product
  rejection and new-routine creation.
- Migration-RPC permission checks.

The scripts use explicit `DO` assertions and caught SQLSTATE checks for
expected denials/conflicts. Unexpected SQL errors stop the suites.

Test-file changes made:

- Replaced the earlier illustrative foundation suite with assertion-based
  checks and explicit expected-error handling.
- Replaced the earlier illustrative operational suite with assertion-based
  replay, ownership, stale-version, and replacement checks.
- Kept each suite in a separate outer transaction with final `ROLLBACK`.

Not run deterministically:

- Cross-process lock-cycle/deadlock test.
- The prior advisory-lock coordination attempt was inconclusive and no
  40P01 result was established.

Tests not run or not fully covered in the new SQL suites:

- Complete replay/missing/already-deleted matrix for every club entity.
- Concurrent duplicate-delete and replacement sessions.
- Interrupted-operation recovery scenarios.
- A complete 501-ID boundary test.
- All migration-RPC behavior; those three RPCs remain intentionally denied
  to anon and authenticated.

## Historical Copilot-reported results

The previous disposable v2 database reported:

- 15 tables, 12 public functions, 11 triggers and 34 policies.
- Profile, sync-state, shared-trigger, RLS and RPC privilege tests passed.
- Security-definer and routine replacement tests passed in that historical run.
- A later five-ID concurrency suite was inconclusive and encountered
  fixture/harness failures.
- An attempted deterministic advisory-lock deadlock test was inconclusive.
- Docker RWLayer recovery failure prevented v2 from being restarted.

These are historical reports, not newly executed v3 evidence.

## Concurrency and warning status

- No deterministic 40P01 deadlock test is claimed.
- Missing/deleted/cross-user shelf behavior remains separately testable.
- Stale processing operations have no automatic recovery mechanism.
- Potential lock-order and race concerns remain documented.
- Deterministic cross-session deadlock testing was not completed.
- No live Supabase migration or deployment was performed.

## Remaining performance warnings

- Add an index for `beauty_diary_entries.shelf_product_id`.
- Add `(shelf_product_id, user_id, deleted_at)` support for
  `routine_products`.
- Add sync-operation lookup support for `(entity_type, entity_id,
  status, updated_at)` if operations are searched beyond the
  `(user_id, operation_id)` primary key.
- Add `migration_items.cloud_entity_id` support if migration
  reconciliation becomes a query pattern.

## Remaining data-integrity warnings

- `sync_operations.completed_at` should be enforced consistently with
  `status = 'completed'`.
- Migration-run status timestamps and confirmed counts need state
  invariants before migration RPC workflows are exposed.
- Migration-item confirmed timestamps, cloud entity IDs, hash format,
  and attempt counts need stronger constraints.
- Version and count fields can be constrained to positive/non-negative
  values when existing data is verified.
- Processing sync operations need a timeout or recovery mechanism.

## Project changes

New project files:

- `test/sprint-a-foundation-regression.sql`
- `test/sprint-a-operational-rpc-regression.sql`
- `docs/database-foundation-validation.md`
- Migration-status timestamp/count invariants can be strengthened later.
- Performance indexes remain recommendations, not migration blockers.

## Live Supabase

No live Supabase database was accessed, migrated or modified.
