# Beauty Chemistry Cloud Synchronisation Architecture

## Status

Sprint E1 adds a local-first browser synchronisation boundary. The implementation is suitable for local testing, but live cross-device synchronisation remains unverified until a configured Supabase project is tested.

Sprint E2 completes Beauty Club mapping, account-scoped browser state, retry/backoff state, conflict recording and a forward migration for authenticated connected-experience writes.

Sprint E3 removes polling-only auth transitions, wires account events directly into sync lifecycle, integrates Beauty Profile database fields and adds permanence for profile/tombstone regressions.

Sprint E4 adds concurrent-sync coalescing, bounded retry scheduling, migration manifest checks and an explicit cloud-sync static delivery route.

## Architecture

The browser uses `cloud-sync.js` as the shared synchronisation engine. It owns:

- Verified-account resolution through the existing Supabase auth controller.
- Account-specific local outbox and migration state.
- Initial local-to-cloud migration.
- Cloud hydration for shelf, routines, Beauty Profile and diary data.
- Incremental push scheduling after local writes.
- Offline waiting and retry behaviour.
- Duplicate-safe migration markers.
- Version conflict reporting.
- Tombstone-aware local/cloud mapping.

The engine does not use browser-supplied user IDs. Supabase RLS and server-authenticated session data remain authoritative.

## Data flow

1. A local write updates the existing browser collection or Beauty Club state.
2. The app writes the local state first.
3. When signed in, the shared engine schedules an incremental push.
4. The engine upserts account-owned records through the browser Supabase client.
5. Routine changes use `replace_routine_product_order`.
6. Shelf and routine deletions use the existing soft-delete RPC functions.
7. Successful cloud operations receive a local `synced` status.
8. Network or database failures leave local data intact and report `sync_failed` or `waiting_to_sync`.

## Authentication

Cloud operations require the Supabase browser session. The auth controller resolves the verified user and supplies the configured browser client. The engine never accepts a browser ownership value as proof of identity.

No service-role key is browser-accessible.

## Local storage and account isolation

Existing collection storage remains:

- `beautyChemistryData`
- `beautyChemistryProducts` as legacy import
- `beautyChemistryClub`

Account-specific sync state is stored under:

- `beautyChemistrySync:<encoded-user-id>:migration`
- `beautyChemistrySync:<encoded-user-id>:outbox`
- `beautyChemistrySync:<encoded-user-id>:last_sync`

Signing out clears the active engine account. Account-scoped state prevents one account's pending operations from being treated as another account's operations.

## Migration

On first sign-in, the engine validates collection and Beauty Club data, creates an account-scoped migration marker, and uploads the local snapshot. The export hash, migration id and completion state are stored locally.

Repeated migration attempts:

- Do not repeat completed imports.
- Retry a failed import safely.
- Hydrate cloud data after a completed or duplicate migration.
- Keep local data if an upload fails.

Partial server verification is not claimed. A live migration requires a running Supabase project and user session.

## Conflict resolution

- New cloud versions are detected before shelf and diary writes.
- Routine writes use expected-version RPC validation.
- Beauty Profile writes use the existing cloud version before upsert.
- A newer cloud record produces a visible `Review needed` status and prevents automatic overwrite.
- Deleted records remain tombstoned and are not restored by ordinary update paths.
- Routine and shelf soft-delete operations use existing versioned RPC semantics.
- Idempotent operation ids protect routine retry and delete retries.

User-facing conflict resolution is currently visible as a non-destructive status. Automatic UI conflict merging is not yet implemented.

## Offline behaviour

The app performs local reads and writes immediately. When connectivity is unavailable:

- Writes remain saved on the device.
- Sync status becomes `Waiting to sync`.
- The outbox remains account-scoped.
- Network restoration schedules a retry.

The UI is not allowed to report `Synced` unless the engine completed cloud operations.

## Security

Database operations continue to rely on the existing RLS policies and ownership foreign keys. The engine:

- Uses verified authenticated identity.
- Omits or avoids browser-supplied ownership fields.
- Uses existing soft-delete and routine RPCs.
- Uses account-scoped local state.
- Never exposes technical cloud errors as ordinary UI copy.

## Database dependencies

Uses existing tables:

- `profiles`
- `beauty_profiles`
- `shelf_products`
- `shelf_product_ingredients`
- `routines`
- `routine_products`
- `club_bingo_completions`
- `club_quiz_drafts`
- `club_quiz_results`
- `beauty_diary_entries`
- `sync_state`
- `sync_devices`

Existing RPC dependencies:

- `replace_routine_product_order`
- `soft_delete_routine`
- `soft_delete_shelf_product`

Sprint E2 adds a forward migration:

- `20261229210000_sprint_e2_connected_experience.sql`

It grants authenticated direct-write access only to existing account-owned columns needed for shelf metadata, ingredient metadata, Club tombstones and quiz-result updates. It does not grant service-role access or weaken RLS.

No historical migration is modified.

## Remaining live deployment requirements

- Supabase project URL and publishable browser key.
- Authenticated local or deployed test session.
- Live RLS verification for every direct upsert.
- Account switching test against real remote data.
- Cross-device conflict testing.
- Club quiz/result hydration and review UI completion.
- Routine/diary conflict merge UI.
- Service-worker or native background scheduling for true mobile/offline scheduling.
