# Sprint F7: Pre-Deployment Security and Configuration Review

## Executive status

**Repository pre-deployment review: PASS, with external production gates outstanding**

No deployment, purchase, database write, migration, secret creation or production configuration change was performed.

## Deployment blueprint review

`render.yaml` matches the actual application:

- Build command: `npm ci`
- Start command: `npm start`
- Health check: `/api/health`
- Runtime: Node
- Proposed region: Frankfurt
- Proposed plan: paid Starter Web Service
- No database or Redis add-on
- No worker or paid additional service
- `autoDeploy: false`
- Public and runtime variables use provider values or safe literals
- Secret variables use `sync: false`

The blueprint declares no paid add-on. It does request a paid Web Service, which is an expected hosting cost but must not be created until separately approved.

Every application environment variable is accounted for:

| Variable | Classification | Deployment status |
|---|---|---|
| `SUPABASE_URL` | Public project URL | Format validation exists; live deployed validity untested |
| `SUPABASE_ANON_KEY` | Public publishable/anon key | Format validation exists; live deployed validity untested |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret | Missing locally; not required for initial authentication test |
| `OPENAI_API_KEY` | Server-only secret | Missing locally |
| `OPENAI_MODEL` | Non-secret runtime setting | Optional; code defaults to `gpt-4.1-mini` |
| `SUBSCRIPTION_WEBHOOK_SECRET` | Server-only secret | Missing locally |
| `NODE_ENV` | Runtime setting | Set to `production` in the blueprint |
| `PORT` | Provider-supplied runtime setting | Not required in the blueprint; app defaults to 3000 locally |

No reference to `NEXT_PUBLIC_*`, `VITE_*`, browser service-role variables or browser OpenAI variables was found in the application.

## Findings

### Critical

No critical repository or configuration findings were identified.

### High

#### H1 — Live authentication and production origin remain unverified

The exact public HTTPS origin is unknown, and Supabase Auth Site URL and redirect allowlist settings have not been verified through external account access.

**Required action:** configure the exact production origin and redirects outside this repository before live authentication testing.

#### H2 — Account deletion remains externally unavailable

Account deletion correctly fails closed without `SUPABASE_SERVICE_ROLE_KEY`. When configured, it uses a verified bearer token and an explicit `DELETE` confirmation before invoking the Supabase Admin API.

**Required action:** do not enable or test account deletion until the service-role boundary and approved live-test account are available.

#### H3 — Webhook processing and provider payments remain unverified

The RevenueCat-compatible endpoint has HMAC verification, timestamp validation and fail-closed configuration. It remains untested with a real provider and secret.

**Required action:** configure and test only through a separately approved staging/payment process.

### Medium

#### M1 — In-memory rate limits are replica-local

Chat, Shelf Scan and ingredient-extraction IP limits use in-process `Map` values. Multiple Render instances or restarts will not share state. This only affects coarse abuse limits; persistent membership and AI quota enforcement remain database-backed and RLS-protected.

**Required action:** add provider edge protection or a shared store before high-traffic horizontal scaling.

#### M2 — Reverse-proxy trust is provider-dependent

`app.set("trust proxy", 1)` is appropriate for a single trusted reverse proxy hop, but the deployment provider must preserve a one-hop proxy chain. It affects `request.ip`, not authentication or RLS.

**Required action:** verify the provider's socket/proxy behavior before relying on per-IP limits. This setting is fail-safe for the proposed one-service Render deployment.

#### M3 — Health configuration status should be treated as readiness metadata

The `/api/health` endpoint now reports `supabaseConfigured` without exposing secrets. It still returns HTTP 200 for process liveness. Providers should use `/api/health` for liveness, while `/api/auth-config` verifies authentication readiness.

#### M4 — CSP was not added

A strict Content Security Policy would require review of inline scripts and styles throughout the existing browser app. It was intentionally not added because a blanket CSP could break authentication or application functionality.

**Required action:** add a separately tested CSP after inventorying all inline scripts/styles and allowed Supabase origins.

#### M5 — Browser and server origin separation

The application is same-origin today, so CORS middleware is not required. A separate frontend origin later would require a deliberate exact-origin allowlist.

### Low

#### L1 — HSTS remains production-only

HSTS is emitted only with `NODE_ENV=production`. The `includeSubDomains` directive is not an immediate parent-domain preload.

#### L2 — Provider logs need secret-safe configuration

The code does not log bearer tokens, API keys, service-role keys or webhook secrets. Provider log collection should still be configured to redact request headers and query values.

#### L3 — Static assets and source have no real secrets

No `.env`, private key or secret value was found in source, static assets or deployment documentation. `.gitignore` excludes `.env` and private key artifacts.

## Security boundary review

### Authentication

- Browser sessions use `persistSession`, automatic refresh and URL session detection.
- Password signup/recovery redirects use `window.location.origin`.
- Server endpoints verify bearer tokens with the Supabase publishable/anon key.
- Missing and invalid sessions fail closed.
- Browser code does not accept ownership identifiers as server authority.

Live login, refresh and cross-account behavior remain untested.

### Account deletion

- Requires verified authentication.
- Requires exact confirmation text.
- Requires server-only service-role key.
- Calls Supabase Admin deletion for the verified user ID.
- No live account deletion test was performed.

### AI quota enforcement

- Authentication is required for chat, Shelf Scan and ingredient extraction.
- Persistent quota reservation is performed through Supabase RPC.
- AI routes finish reservations as succeeded or failed.
- Database-backed quota is the authoritative limit.
- IP rate limits are coarse and local to each process.

### Cloud sync

- Browser direct writes use the verified Supabase session.
- RLS and ownership checks remain the database authority.
- The sync engine uses account-scoped local state.
- Conflict handling and tombstones are preserved.
- Live cross-account and cross-device sync remain untested.

### Webhook security

- Timestamped HMAC format is checked.
- Secret minimum length is enforced.
- Signature mismatches fail closed.
- Event IDs and account IDs are validated.
- Provider event mutation is handled by a database RPC.

## Render blueprint review

No accidental databases, Redis services, workers or managed add-ons are declared.

The blueprint declares one paid Web Service. It does not create or purchase that service and is safe to commit as configuration.

One production decision remains: whether to run a 512 MB Starter instance or move directly to a larger always-on instance.

## Safe fixes applied

1. `/api/health` now includes a boolean `supabaseConfigured` readiness indicator without exposing URL or key values.
2. Health tests now verify the new boolean and existing response fields.
3. Graceful shutdown now allows existing connections 25 seconds before forced exit.
4. Existing security headers, proxy trust and feature behavior were preserved.

## Tests

- Node suite: 287 passed, 0 failed.
- Browser suite: 14 passed, 0 failed.
- Local production-header and health smoke test: PASS.
- `/api/auth-config` local smoke test: PASS in the current environment.
- Deployment manifest: PASS locally.
- Live Supabase, live auth, live AI, live sync, live webhook and live account deletion: NOT TESTED.

## Outstanding launch gates

1. Exact production HTTPS origin
2. Supabase Auth Site URL and exact redirect allowlist
3. Disposable live test accounts
4. Live login, refresh, logout and cross-account RLS test
5. Service-role key and approved account-deletion test
6. OpenAI key and approved AI live test
7. Subscription webhook secret and approved staging/payment event test
8. Horizontal-scaling decision or shared-store protection
9. Privacy and production policy documentation
10. Optional CSP implementation with browser verification

