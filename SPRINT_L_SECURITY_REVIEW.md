# Sprint L - Security Review

## Authentication

The browser uses Supabase persistent sessions and automatic refresh. Server endpoints verify bearer access tokens. Auth state transitions invalidate stale profile bootstrap operations.

## Cloud sync

Sync storage keys are account-scoped and operations carry account generations. Sign-out invalidates an active operation. Cloud conflicts remain separate from successful synchronization status.

## Supabase migration

The forward AI quota migration now:

- Keeps the original service implementation under `reserve_ai_usage_pre_f7`.
- Creates a replay-safe wrapper for `reserve_ai_usage`.
- Rejects a request ID replayed under another service.
- Revokes anon/public execution and grants authenticated execution.

The migration was replayed twice in a disposable PostgreSQL database. It was not applied live.

## Secrets

- Supabase service-role, OpenAI and webhook secrets remain server-side.
- Provider errors do not include raw provider response details.
- Browser code uses public configuration only.
- No secret value was added to source or reports.

## Remaining security work

- Live RLS and cross-account testing.
- Production origin and redirect allowlist verification.
- Live service-role account deletion test.
- Optional strict CSP.
- Shared-store or provider edge protection for coarse IP limits at scale.
