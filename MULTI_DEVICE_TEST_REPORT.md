# Multi-Device Test Report

## Available verification

Genuine local database concurrency is available for:

- Quota final-unit reservation.
- Routine reorder version conflicts.
- Soft-delete/reorder races.
- RLS account isolation.

## Multi-device browser simulation

Controlled unit tests cover:

- Separate account outboxes.
- Account switching without exposing the previous account.
- Sign-out invalidating active sync.
- Shared migration marker behavior.
- Concurrent sync coalescing.
- Stale shelf tombstone protection.

## Not demonstrated

Genuine cross-device production sync was not demonstrated because no live Supabase environment or live test accounts were used.

A real staging test must verify:

- Device A and Device B share the same authenticated test account.
- Device B hydrates Device A's cloud data.
- Device B changes are visible after Device A rehydrates.
- Test user B cannot read test user A data.
- Routine, product, profile, diary and Club conflicts resolve predictably.
- Interrupted sync resumes after browser restart.
