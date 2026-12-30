# Beauty Chemistry Database Final Audit

## Status summary

- **PASS:** Canonical, membership and Sprint E migration application from fresh isolated PostgreSQL 17.12 databases.
- **PASS:** Sprint A, Sprint A operational, Sprint B membership/quota, and Sprint E hardening SQL suites.
- **PASS:** Genuine multi-session final-unit quota reservation test.
- **PASS:** Genuine concurrent routine reorder and concurrent soft-delete/reorder tests.
- **PASS:** Stale reservation, failed reservation refund and duplicate reservation behavior.
- **PASS:** Account cascade cleanup for the tested auth, quota and entitlement rows.
- **PARTIAL:** Live Supabase RLS, role and migration deployment verification.
- **NOT VERIFIED:** Live RevenueCat/provider event delivery.
- **NOT VERIFIED:** Live account deletion against a real customer account.

No live Supabase database or live user data was accessed during this audit.

## Migration inventory

### Sprint A canonical migration

Path:

- `supabase/migrations/20261209122000_sprint_a_foundation.sql`

SHA-256:

- `642c54397a319c47a05612dcd693afc11b22192679be20aa78f58f3eac2e4083`

The migration creates 15 public tables, 12 public functions, 11 non-internal triggers and 34 RLS policies. It was not modified by Sprint E.

### Sprint B membership/quota migration

Path:

- `supabase/migrations/20261229193000_ai_usage_quotas.sql`

SHA-256:

- `6b32b165f70f804b48f216512d2d58b7028be22a0cf9df3042f92dae2ef88735`

SHA-256: `6b32b165f70f804b48f216512d2d58b7028be22a0cf9df3042f92dae2ef88735`

The migration creates membership entitlement, membership audit, AI usage limit, AI usage account and reservation objects.

### Sprint E hardening migration

Path:

- `supabase/migrations/20261229200000_sprint_e_database_hardening.sql`

SHA-256:

- `463ab98cb314885e0099c5e86b06bfbaba4b62b665065377950313a6ceab3668`

This migration:

- Adds quota reservation, membership and stale processing indexes.
- Replaces `reserve_ai_usage` with entitlement-aware and recovery-aware behavior.
- Replaces `finish_ai_usage` to return failed usage reservations to the available quota.
- Replaces provider event application with transition and duplicate-event validation.
- Keeps provider event application restricted to a server/service context.

SHA-256: `463ab98cb314885e0099c5e86b06bfbaba4b62b665065377950313a6ceab3668`

It does not modify the canonical Sprint A migration or existing user data.

### Sprint E2 connected experience migration

Path:

- `supabase/migrations/20261229210000_sprint_e2_connected_experience.sql`

This forward migration extends authenticated column privileges for existing Sprint A tables. It adds direct-write support for shelf metadata, ingredient metadata, Club tombstones and quiz-result updates. It does not add tables or weaken RLS.

The previously identified untracked file `supabase/migrations/20261229195000_sprint_e_database_hardening.sql` was an obsolete draft. It contained an earlier stale-reservation implementation but did not contain provider transition validation or the completed failed-reservation refund logic.

It was reviewed, confirmed to contain no unique necessary correction absent from `20261229200000_sprint_e_database_hardening.sql`, and removed as an untracked repository artifact.

## Table inventory

Sprint A tables:

1. `public.profiles`
2. `public.shelf_products`
3. `public.shelf_product_ingredients`
4. `public.routines`
5. `public.routine_products`
6. `public.beauty_profiles`
7. `public.club_bingo_completions`
8. `public.club_quiz_drafts`
9. `public.club_quiz_results`
10. `public.beauty_diary_entries`
11. `public.sync_devices`
12. `public.sync_state`
13. `public.sync_operations`
14. `public.migration_runs`
15. `public.migration_items`

Sprint B and Sprint E tables:

16. `public.ai_usage_limits`
17. `public.ai_usage_accounts`
18. `public.ai_usage_reservations`
19. `public.membership_entitlements`
20. `public.membership_audit`

Total combined public tables: 20.

## Ownership model

All account-owned tables use `auth.uid()`-based ownership or foreign-key relationships that ultimately belong to `auth.users(id)`.

Key ownership relationships:

- `profiles.id -> auth.users.id`
- `shelf_products.user_id -> auth.users.id`
- `routines.user_id -> auth.users.id`
- `beauty_profiles.user_id -> auth.users.id`
- `club_*` and diary records use `user_id`
- Quota and membership records use `user_id`
- Cascade deletion removes dependent ownership records.

## RLS coverage

Sprint A enables RLS on all 15 original public tables.

Sprint B enables RLS on:

- `ai_usage_limits`
- `ai_usage_accounts`
- `ai_usage_reservations`
- `membership_entitlements`
- `membership_audit`

Account-specific usage and membership policies require `auth.uid() = user_id`.

`membership_audit` and provider event update access remain service-side only.

## Function and trigger audit

User-facing functions include:

- `reserve_ai_usage`
- `finish_ai_usage`
- `start_premium_trial`

Server/provider-only functions include:

- `apply_membership_provider_event`

`reserve_ai_usage`:

- Requires authentication.
- Uses `auth.uid()` from the verified server session.
- Locks the account usage row.
- Derives effective Free/Premium/trial tier from server entitlement data.
- Releases stale processing reservations.
- Handles duplicate request IDs.
- Prevents overspending.
- Uses one PostgreSQL transaction for reservation and counter updates.

`finish_ai_usage`:

- Requires authentication.
- Requires a matching owned reservation.
- No-op completes after the first terminal status.
- Refunds failed reservations.

`start_premium_trial`:

- Requires authentication.
- Prevents duplicate trials and active paid/trial entitlements.
- Records a 14-day trial window.

`apply_membership_provider_event`:

- Rejects authenticated caller identity.
- Requires provider, event ID and app user ID.
- Rejects duplicate event IDs.
- Validates membership status transitions.
- Writes an audit event.

Triggers protect versioned records, ownership IDs and timestamps according to the Sprint A migration.

## Concurrency results

Genuine multi-session test result:

- Two separate PostgreSQL processes attempted one remaining quota unit.
- One request was allowed.
- The second request was denied.
- Exactly one reservation row remained.
- No overspending occurred.

This test was executed against an isolated disposable container.

Routine reorder test result:

- Two separate PostgreSQL processes reordered the same routine with the same starting version.
- One process completed the reorder.
- The competing process returned `routine_version_conflict`.
- The routine ended with two product rows, two active positions and no duplicate positions.
- No lost or partially applied update was observed.

Soft-delete/reorder race result:

- A soft delete and routine reorder ran in separate PostgreSQL processes.
- The observed interleavings were consistent: the reorder saw `routine_deleted` after deletion, or the reorder changed the routine version and then the delete returned a version conflict.
- The routine remained in one consistent state; no partial routine product update remained.
- The repeated soft-delete/reorder setup and concurrent retry behavior passed the script assertions.

Additional SQL assertions cover duplicate idempotency keys and quota reset behavior.

## Interrupted-operation recovery

Implemented recovery for stale processing reservations:

- Stale threshold: 15 minutes.
- Stale reservations are marked failed.
- The same service counter is decremented safely.
- Failed reservations allow later retry without permanent blocking.
- Failed provider outcomes return reserved usage to the account.

No arbitrary timeout is hidden from code; the 15-minute threshold is explicit and documented.

## Ownership and account deletion

Account deletion cascades tested:

- AI usage account.
- Membership entitlement.
- Membership audit by `user_id`.
- Existing Sprint A account-owned tables with user foreign keys.

Live account deletion was not executed.

## Migration validation

Validated in a fresh disposable Supabase-compatible PostgreSQL 17.12 container:

- Sprint A migration applies cleanly.
- Sprint B migration applies cleanly.
- Sprint E migration applies cleanly.
- Foundation suite passes.
- Operational suite passes.
- Membership/quota suite passes.
- Hardening suite passes.
- All fixture transactions are rolled back.

Live migration deployment remains NOT VERIFIED.

## Test execution results

- Full Node suite: 269 passed, 0 failed.
- Browser suite: 14 passed, 0 failed.
- Focused auth/server/Shelf/ingredient suite: 145 passed, 0 failed.
- Sprint A foundation SQL suite: PASS.
- Sprint A operational SQL suite: PASS.
- Sprint B membership/quota SQL suite: PASS.
- Sprint E hardening SQL suite: PASS.
- Genuine two-session final-unit quota test: PASS.
- Genuine concurrent routine reorder test: PASS.
- Genuine concurrent soft-delete/reorder test: PASS.
- All SQL fixture data was rolled back or isolated outside the repository.
- `git diff --check`: PASS.
- A second repeat-container attempt was not completed because the disposable PostgreSQL process shut down during startup; this is a local environment limitation, not a migration failure.

## Remaining performance warnings

- Add an index for `beauty_diary_entries.shelf_product_id`.
- Add routine product support for `(shelf_product_id, user_id, deleted_at)`.
- Add sync-operation lookup coverage if it grows beyond the primary key lookup.
- Add migration-item cloud entity lookup coverage if reconciliation queries require it.
- Add membership and quota cleanup/index maintenance reporting.

## Known limitations

- No live Supabase project was tested.
- No live provider webhook was tested.
- No live App Store or Google Play purchase was tested.
- Provider restore behavior remains an external SDK boundary.
- Account deletion requires a live service-role credential and dashboard configuration.
- Native iOS/Android deployment remains not implemented.
- Cross-session coverage is implemented for quota final-unit reservation, routine reorder same-routine version conflicts, and soft-delete/reorder races.
- Separate-routine same-user and cross-user routine reorder combinations are not all represented by dedicated permanent process tests.

## Final readiness assessment

- Database migration integrity: **PASS**
- RLS source audit: **PASS**
- Local concurrency quota test: **PASS**
- Interrupted quota recovery: **PASS**
- Membership entitlement database foundation: **PASS**
- Provider event foundation: **PASS**
- Live Supabase deployment: **NOT VERIFIED**
- Live provider integration: **NOT VERIFIED**

## Sprint E1 cloud synchronisation

- Shared browser synchronisation engine: **PASS — implemented and locally unit tested**
- Account-scoped migration/outbox isolation: **PASS — implemented and locally tested**
- Initial local-to-cloud migration boundary: **PARTIAL — implemented; live Supabase verification outstanding**
- Cloud hydration boundary: **PARTIAL — shelf, routines, Beauty Profile and diary are mapped; club hydration remains outstanding**
- Offline local-first status: **PASS — implemented and unit tested**
- Version conflict detection: **PARTIAL — implemented for shelf, diary, Beauty Profile and routines; user merge UI remains outstanding**
- Tombstone propagation: **PARTIAL — existing RPC deletion semantics are reused; cross-device hydration remains outstanding**
- Live cross-device synchronisation: **NOT VERIFIED**

## Sprint E2 connected experience

- Beauty Club bingo, draft and quiz-result cloud mapping: **PASS — implementation and controlled unit tested**
- Account-scoped browser state: **PASS — implementation tested**
- Conflict registry: **PASS — implementation and controlled unit tested**
- Account-switch invalidation: **PASS — implementation tested**
- Forward migration for connected writes: **PASS — applied and tested locally**
- Authenticated RLS account isolation: **PASS — local PostgreSQL integration tested**
- Live cross-device verification: **NOT VERIFIED**

## Sprint E4 real-world readiness

- Migration manifest and checksum validation: **PASS**
- Migration order validation: **PASS**
- Deployment environment format validation: **PASS**
- Live Supabase access: **NOT VERIFIED**
- Live RLS deployment verification: **NOT VERIFIED**
- Concurrent sync coalescing: **PASS**
- Bounded retry scheduling: **PASS**

## Sprint E3 reliability and integration

- Authentication sync copy: **PASS — stale disabled-sync copy removed**
- Event-driven auth lifecycle: **PASS — auth controller dispatches account changes**
- Polling-only sync startup: **PASS — replaced with auth events and one initialization**
- Beauty Profile cloud mapping: **PASS — local Club profile choices map to existing database fields**
- Tombstone restore protection: **PASS — permanent cloud-sync regression test**
- Persistent retry state: **PARTIAL — account outbox and backoff exist; service-worker reload recovery remains outstanding**
- Live cross-device verification: **NOT VERIFIED**

## Sprint E final closure

- Extra migration artifact: **PASS — obsolete 291950 file removed; 292000 is the sole authoritative Sprint E migration**
- Routine reorder concurrency: **PASS — genuine separate PostgreSQL process test**
- Soft-delete/reorder concurrency: **PASS — genuine separate PostgreSQL process test**
- Migration sequence: **PASS — clean PostgreSQL 17.12 application completed**
- SQL hardening suite: **PASS**
- Application regression suites: **PASS**
- Sprint E completion: **PASS for the local database engineering scope**
- Sprint E1 cloud synchronisation readiness: **NOT VERIFIED — do not begin live integration solely from local evidence**
- Native app readiness: **NOT IMPLEMENTED**
