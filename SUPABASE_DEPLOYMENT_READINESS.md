# Supabase Deployment Readiness

## Current status

- Local migration and checksum validation: PASS
- Supabase CLI availability: NOT VERIFIED; no Supabase CLI was available during the audit
- Live project access: NOT VERIFIED
- Remote migration: NOT PERFORMED

## Required environment names

Required for browser/server configuration:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Required for AI operations:

- `OPENAI_API_KEY`

Server-only optional/configured features:

- `SUPABASE_SERVICE_ROLE_KEY`
- `SUBSCRIPTION_WEBHOOK_SECRET`

The deployment checker reports names and formats only. It never prints environment values.

## Migration manifest

The repository has:

- `supabase/migration-manifest.json`
- `scripts/validate-supabase-deployment.mjs`

The checker validates:

- Chronological migration filenames.
- Manifest-directory parity.
- Every migration SHA-256.
- Supabase URL format.
- Publishable or legacy anon key format.
- Required environment names.

Live URL/key validity is never inferred from format alone.

## Migration order

1. `20261209122000_sprint_a_foundation.sql`
2. `20261229193000_ai_usage_quotas.sql`
3. `20261229200000_sprint_e_database_hardening.sql`
4. `20261229210000_sprint_e2_connected_experience.sql`

## Deployment checklist

Before controlled staging deployment:

1. Create separate development and production Supabase projects.
2. Link the Supabase CLI only to the staging project.
3. Run `npm run deployment:check`.
4. Apply migrations through the CLI or dashboard migration workflow.
5. Verify migration objects, RLS and grants in staging.
6. Verify refresh, auth and RLS using disposable test accounts.
7. Apply migrations to production only after staged verification.

No remote commands are run by this repository's deployment checker.
