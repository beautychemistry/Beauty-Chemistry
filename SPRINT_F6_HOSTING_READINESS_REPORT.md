# Sprint F6: Hosting & Deployment Readiness Report

## Status

**PASS — repository and hosting preparation**

**NOT YET TESTED — live deployed authentication, AI, cloud sync and payments**

No deployment was created, no provider account was contacted, no database changes occurred and no secrets were added.

## What was inspected

- Express server architecture and startup behavior
- Package scripts and dependencies
- Supabase browser and server integration
- Environment-variable names and `.env.example`
- Auth redirect construction and session settings
- Cloud-sync implementation and live-readiness boundaries
- Existing launch and Sprint F documentation
- Migration and deployment verification
- Git repository provider and deployment manifest availability
- Current security headers and health endpoint

## Provider recommendation

**Render** is recommended for the first production MVP.

Reasons:

1. It runs the existing Node/Express process without refactoring.
2. It supports encrypted environment variables and server-only secrets.
3. It provides automatic HTTPS and custom domains.
4. It offers a Frankfurt region for lower UK/EU latency.
5. It has an always-on paid service at a realistic early-stage cost.
6. It provides health checks and straightforward rollback/scaling.
7. It is simpler than Fly.io or container-cloud IAM for a single Express service.

Railway is the strongest alternative if a usage-based bill is acceptable. Fly.io is a strong option for European regional control but has more operational setup. DigitalOcean, Cloud Run and Container Apps are suitable later-scale alternatives but do not offer a simpler MVP launch experience here.

## Cost expectations

- Render 512 MB Starter Web Service: approximately US$7/month.
- Render 1 CPU/2 GB Standard Web Service: approximately US$25/month.
- Supabase: existing project cost remains separate.
- OpenAI: usage billed separately.
- Domain: separate if a custom domain is purchased.
- Initial MVP budget should allow a 512 MB or 1 GB always-on instance, with planned scale if real traffic or memory pressure requires it.

Prices can change and must be confirmed in the selected provider dashboard before purchase.

## Already ready

- Express application and `npm start` entry point
- `npm ci`-compatible lockfile
- `/api/health` health endpoint
- `/api/auth-config` public-config boundary
- Public/secret separation in server code
- Supabase migration history deployed and verified
- 20 public tables and RLS verified in production
- Browser Supabase session handling
- Server-side access-token verification
- Provider webhook signature boundary
- Graceful process shutdown support
- Proxy trust, cache, frame, MIME, referrer and permissions headers
- Secret-free Render blueprint

## Required configuration

Public:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `NODE_ENV=production`
- `OPENAI_MODEL` optional

Server-only:

- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `SUBSCRIPTION_WEBHOOK_SECRET`

The service-role key and webhook secret are not required for the first login test. The OpenAI key is not required for first authentication testing.

## CORS and security

The current browser and API are same-origin, so no CORS allowlist is required for current deployment.

If a separate frontend origin is introduced:

- Add an exact-origin CORS allowlist.
- Do not use `*` with bearer-authenticated APIs.
- Configure matching Supabase redirect origins.

## Secure browser MVP assessment

**PASS for browser MVP architecture**

The app uses:

- Supabase publishable browser configuration
- Server-side bearer-token verification
- RLS and account ownership
- Server-only secret boundaries
- No-store API caching
- Security headers and HTTPS at the hosting layer

**Remaining blockers**

- Exact production origin unknown
- Hosting provider account and paid service not created
- Supabase Auth Site URL and redirects unconfigured
- Public key validity in the deployed production environment untested
- `SUPABASE_SERVICE_ROLE_KEY` missing
- `OPENAI_API_KEY` missing
- `SUBSCRIPTION_WEBHOOK_SECRET` missing
- No live authentication test evidence
- No live cloud-sync test evidence
- No live AI test evidence
- No live webhook test evidence
- No privacy policy, terms or payment infrastructure
- Native app and store requirements remain outside browser MVP scope

## Code changes made

1. Added reverse-proxy trust for the hosting runtime.
2. Added no-sniff, frame-denial, referrer, permissions and production HSTS headers.
3. Added `no-store` for `/api/*` responses.
4. Added SIGTERM/SIGINT graceful HTTP-server shutdown.
5. Added a secret-free `render.yaml` blueprint for the recommended provider.

These changes do not alter application functionality or database behavior.
