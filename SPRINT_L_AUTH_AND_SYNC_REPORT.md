# Sprint L - Authentication and Sync Report

## Authentication findings

Existing authentication behavior includes:

- Supabase session persistence and auto-refresh.
- Password signup, sign-in, recovery and update.
- Account-switch profile bootstrap race protection.
- Sign-out state invalidation.
- Account deletion browser cleanup.
- Server bearer-token verification.

The iPhone `global.crypto` defect remains absent from browser application code.

## Cloud sync fixes

- Conflict detection now retains a `conflict` status instead of a false `synced` status.
- Keep-cloud resolution hydrates cloud data explicitly.
- Keep-local resolution schedules a real local push.
- Offline and sign-out states remain distinct.
- Outbox records remain account-scoped.
- Active operations are invalidated across account changes and sign-out.

## Live verification required

- Real Supabase session expiry.
- Live auth redirect behavior.
- Cross-device account isolation.
- Real network interruption recovery.
- Browser storage-full behavior.
