# Beauty Chemistry Launch Readiness

## Current architecture

Beauty Chemistry is a vanilla JavaScript, mobile-first web application served by Express.

It includes:

- Supabase browser authentication.
- Server-side Supabase access-token verification.
- Profile bootstrap.
- Password recovery and password updates.
- Persistent AI usage quotas.
- Free, trial and premium membership foundations.
- RevenueCat-compatible webhook verification boundaries.
- Account deletion confirmation and server-side deletion support.
- Product shelf, routines, Beauty Club and ingredient intelligence features.

The app is not currently a native iOS or Android application.

## Completed engineering

- Authentication and session restoration.
- Protected AI routes.
- Password recovery.
- Account switching protections.
- Atomic database quota reservation.
- 14-day trial database function.
- Membership entitlement tables.
- Provider-event audit and duplicate protection.
- RevenueCat-style HMAC webhook verification.
- Restore-purchase endpoint boundary.
- Account deletion foundation.
- Disposable PostgreSQL migration validation.
- Automated Node, browser and SQL tests.

## Supabase setup

Environment variables:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`, required only for account deletion and provider event processing
- `SUBSCRIPTION_WEBHOOK_SECRET`, required for HMAC webhook verification
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `PORT`

Required checks:

1. Confirm the linked project reference.
2. Apply migrations through the normal Supabase migration workflow.
3. Apply migrations in filename order.
4. Confirm RLS on every private table.
5. Confirm authenticated-only execution of quota and trial RPCs.
6. Confirm service-role functions run only from verified server/webhook code.
7. Reload the PostgREST schema cache.

Run:

```bash
npm run deployment:check
```

This is a local readiness check only. It does not access or modify live Supabase.

## Sprint F4 production migration readiness

Production migrations are applied and verified for project `cmedsdequyetdoohlxed`.

- Supabase CLI: repository-local 3.8.0
- Remote PostgreSQL: 17.12
- Linked production project: confirmed
- Remote migration history: all four expected migrations applied
- 20 public tables exist
- RLS is enabled on all 20 public tables
- 48 indexes, 16 functions, 11 triggers and 37 policies verified
- Migration manifest and SHA-256 checksums: verified
- Fresh PostgreSQL 17.12 rehearsal: passed
- SQL integration suites: passed
- Concurrent quota and routine races: passed
- Logical backups: verified and stored outside the repository

PITR remains disabled. The backups do not cover Supabase Auth identities, Storage metadata or actual Storage files.

## Sprint F6 hosting preparation

Render is the recommended initial hosting provider for the Express browser MVP.

Current repository preparation:

- Express supports `npm ci` and `npm start`.
- `/api/health` is configured for provider health checks.
- Public Supabase configuration is exposed only by `/api/auth-config`.
- Service-role, OpenAI and webhook secrets remain server-only.
- Reverse-proxy trust and basic security headers are implemented.
- A secret-free Render blueprint is available in `render.yaml`.
- A production-origin decision remains required before Supabase Auth configuration.

Do not deploy until the exact production HTTPS origin is known and the public Supabase environment variables have been entered privately in the hosting provider.

## Sprint F7 security review

Repository-level pre-deployment security review status: **PASS, with external production gates outstanding**

- Render blueprint reviewed against Express startup, package scripts and the `/api/health` check.
- No paid database, Redis, worker or managed add-on is declared.
- Public Supabase configuration and server-only secrets are separated.
- Security headers preserve same-origin browser authentication and camera/barcode behavior.
- Reverse proxy trust is limited to one provider proxy hop.
- Bearer authentication and RLS boundaries are preserved.
- AI quotas remain database-backed.
- Account deletion and webhook processing fail closed until secrets and approval are available.
- Cloud-sync state remains account-scoped and browser-local.
- In-memory IP limits require shared edge/store protection before horizontal scaling.
- Graceful shutdown now allows 25 seconds before forced exit.
- `/api/health` reports `supabaseConfigured` without exposing credentials.

Live authentication, AI, payments, account deletion and cross-device cloud sync remain not yet tested.

## Sprint I live connectivity and iPhone bug fixes

- Fixed the iPhone Safari `Can't find variable: global` Assistant request error.
- Assistant request IDs now use `window.crypto`.
- Cloud sync status distinguishes network, sign-in and generic cloud failures without claiming success.
- Narrow iPhone header sync controls now wrap and preserve 44 px retry touch targets.
- Barcode input is digit-only, numeric-keyboard enabled and 8-14 digits validated.
- Barcode upstream timeout now returns a distinct 504.
- OpenAI key is missing in the current server environment and must be configured as a server-only secret.
- Live Supabase sync and live OpenAI camera/chat flows remain not tested.

## Sprint H customer experience testing

Sprint H has prepared a structured iPhone customer-testing package:

- `SPRINT_H_CUSTOMER_EXPERIENCE_REPORT.md`
- `IPHONE_CUSTOMER_ACCEPTANCE_TEST_PLAN.md`

Automated browser tests cover the initial mobile journey, camera denial, manual entry and account UI. Real iPhone Safari, live Supabase and external-provider testing remain manual gates.

## Sprint J ingredient intelligence and premium customer experience

- Ingredient Explorer now supports role/category browsing, result feedback and mobile-safe search controls.
- Formula DNA now presents a functional-group summary derived only from resolved identities and current reference categories.
- Ingredient profiles can show contextual relevance for saved profile preferences without diagnosing or recommending suitability.
- The overview and account copy now explain the application and membership boundaries more clearly.
- Sprint J reports:
  - `SPRINT_J_INGREDIENT_INTELLIGENCE_REPORT.md`
  - `SPRINT_J_CUSTOMER_EXPERIENCE_REPORT.md`
- Automated verification: 296 Node tests passed and 17 Playwright browser tests passed locally.
- Live OpenAI, Supabase, payment-provider and real-device testing remain external gates.

## Sprint J1 ingredient search relevance

- Ingredient search now ranks exact INCI names, exact alternatives, prefixes, substrings and conservative close-spelling matches separately.
- `Nia` prioritises Niacinamide rather than unrelated substring matches.
- Search cards show the ingredient name, primary role, plain-English summary, understandable evidence confidence and an open-profile action.
- Mobile cards wrap safely and have 390 px browser-viewport overflow coverage.
- Sprint J1 report: `SPRINT_J1_SEARCH_RELEVANCE_REPORT.md`.

## Sprint K intelligence upgrade

- Added 33 structured curated ingredient profiles with plain-English sections, profile concerns, formulation cautions and evidence confidence.
- Added compatibility classifications for complementary, careful-introduction, formulation-dependent and insufficient-evidence combinations.
- Formula DNA now reports active, fragrance, preservative, UV, barrier and soothing formulation context while preserving uncertainty.
- Personalisation uses only saved preferences and has a generic fallback.
- No live database migration, deployment or membership entitlement change occurred.
- Reports:
  - `SPRINT_K_INTELLIGENCE_UPGRADE_REPORT.md`
  - `SPRINT_K_INGREDIENT_EVIDENCE_REPORT.md`
  - `SPRINT_K_CUSTOMER_EXPERIENCE_REPORT.md`
  - `SPRINT_K_TEST_REPORT.md`
- Automated verification: 325 Node tests passed and 19 browser tests passed locally.

## Sprint L production readiness

- Cloud sync conflict operations now preserve conflict status instead of falsely reporting success.
- Keep-cloud and keep-local conflict resolution behavior is separated.
- Account-change and sign-out invalidate active sync operations.
- Forward AI request-service migration is replay-safe locally.
- AI invalid-key, credit/quota, timeout and provider-throttling failures are represented by distinct customer-safe responses.
- RevenueCat remains locally partial and externally unverified.
- The app remains a responsive web app, not a native iOS or Android wrapper.
- Reports:
  - `SPRINT_L_PRODUCTION_READINESS_REPORT.md`
  - `SPRINT_L_SECURITY_REVIEW.md`
  - `SPRINT_L_AUTH_AND_SYNC_REPORT.md`
  - `SPRINT_L_SUBSCRIPTION_READINESS_REPORT.md`
  - `SPRINT_L_MOBILE_READINESS_REPORT.md`
  - `SPRINT_L_EXTERNAL_CONFIGURATION_CHECKLIST.md`
- Automated verification: 328 Node tests passed and 19 browser tests passed locally.
- Live auth, sync, AI, account deletion and payment verification remain outstanding.

## Sprint G MVP release candidate

- Application release version: `1.0.0-rc.1`
- First-time UX: overview, shelf, profile, routines and feature discovery remain local-first and test-covered.
- AI status: browser UI reports configured/setup/status-unavailable honestly based on the server health endpoint.
- Purchase restoration: intentionally hidden and fail-closing until a real store/provider integration is configured.
- Account sync: footer messaging distinguishes device persistence from account-sync status.
- Signed-out account switching: authenticated account state is cleared from the active UI while preserving its account snapshot in storage.
- Release evidence and rollback checklist: maintained in `SPRINT_G_MVP_RELEASE_CANDIDATE_REPORT.md`.

## Migration order

1. `supabase/migrations/20261209122000_sprint_a_foundation.sql`
2. `supabase/migrations/20261229193000_ai_usage_quotas.sql`
3. `supabase/migrations/20261229200000_sprint_e_database_hardening.sql`
4. `supabase/migrations/20261229210000_sprint_e2_connected_experience.sql`
5. Forward security migration: `supabase/migrations/20261230000000_security_request_service_binding.sql`

Do not modify or replace the canonical Sprint A migration.

## RevenueCat setup

RevenueCat is the recommended subscription provider for iOS and Android.

Configure:

1. Apple App Store Connect app and subscription products.
2. Google Play Console app and subscription products.
3. RevenueCat iOS and Android apps.
4. RevenueCat Entitlement ID for Premium.
5. Monthly and annual product offerings.
6. Trial configuration if App Store or Google Play requires it.
7. Store account mapping.
8. App User ID mapping to Supabase authenticated user IDs.
9. HMAC webhook signing secret.
10. Webhook URL pointing to `/api/subscriptions/webhook`.
11. RevenueCat SDK API keys in native app configuration, never server secrets.

The server currently verifies the RevenueCat timestamped HMAC format:

`X-RevenueCat-Webhook-Signature: t=<timestamp>,v1=<hmac_sha256_hex>`

The server should receive a verified Supabase user ID from the `app_user_id` mapping.

Purchase restoration remains unavailable until native SDK or provider integration is configured.

## Apple and Google requirements

Apple:

- Apple Developer account.
- App Store Connect app record.
- Bundle identifier.
- Signed iOS build.
- Subscription products and 14-day trial where allowed.
- Privacy manifest and privacy policy.
- Camera and photo permissions.
- App Store review credentials.

Google:

- Google Play Console account.
- Android package name.
- Play signing and app signing.
- Subscription products and trial configuration.
- Privacy declaration.
- Camera and photo permissions.
- Closed testing track.

## Native app readiness

The current app is not wrapped in a native shell.

The practical next step is Capacitor or another native wrapper only after:

1. A stable production web URL exists.
2. Supabase redirects use the production app origin or native deep-link scheme.
3. Apple/Google signing is available.
4. Camera, photo and subscription SDK permissions are verified.

Do not add native dependencies until this boundary is approved.

## Security checklist

- Supabase access tokens verified server-side.
- Service-role key server-only.
- RLS enforced for private tables.
- Membership changes server-authoritative.
- Quota reservation is atomic.
- Provider webhook signatures verified.
- Duplicate webhook events protected.
- Account deletion requires verified authentication and explicit confirmation.
- No live account deletion in tests.
- No service-role key in browser code.

## Testing

Run:

```bash
npm test
npm run test:browser
npm run deployment:check
```

SQL suites are intended for isolated disposable PostgreSQL:

- `test/sprint-a-foundation-regression.sql`
- `test/sprint-a-operational-rpc-regression.sql`
- `test/sprint-b-ai-usage-regression.sql`
- `test/sprint-e-database-hardening.sql`
- `test/sprint-e-concurrency.sh`
- `test/sprint-e2-local-integration.sql`

## Known external blockers

- Forward security migration approval/application.
- Supabase service-role key for account deletion/provider events.
- RevenueCat project and webhook secret.
- Apple App Store and Google Play accounts.
- Store subscription product IDs.
- Native SDK configuration and API keys.
- Production deep-link and redirect URLs.
- Privacy policy and terms.
- Payment cancellation/refund policy language.
- Real-device iPhone and Android testing.

## Recommended launch sequence

1. Finish staging Supabase environment.
2. Apply migrations in staging.
3. Add provider credentials to server-only secrets.
4. Configure RevenueCat products and entitlements.
5. Configure webhooks and verify duplicate/idempotent events.
6. Configure native deep links and redirects.
7. Build a native staging app.
8. Complete real-device authentication and purchase restoration tests.
9. Test account deletion in an isolated account.
10. Add privacy and terms.
11. Conduct closed beta.
12. Apply migrations to production.
13. Launch without making purchasing claims until store verification succeeds.
