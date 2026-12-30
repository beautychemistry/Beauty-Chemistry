# Beauty Chemistry Sprint F - Live Integration Plan

## Purpose

This plan prepares a controlled transition from disposable PostgreSQL testing to a real Supabase development project.

It does not authorize or execute remote access. No remote project will be linked, no remote migration will be run, and no live credential will be requested or printed.

## Current implementation freeze

No unnecessary architecture changes should be made during Sprint F.

The existing browser application, Express server, four migrations, migration manifest and deployment checker are the integration baseline.

## Required environment variables

Required for browser/server Supabase configuration:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Required for the current AI feature set:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` is optional; default `gpt-4.1-mini`

Required for server-only account/provider operations:

- `SUPABASE_SERVICE_ROLE_KEY`
- `SUBSCRIPTION_WEBHOOK_SECRET`

Optional runtime setting:

- `PORT`

Environment rules:

- Development and production must use separate values.
- `SUPABASE_ANON_KEY` must be a publishable key or legacy anon key.
- A service-role key must never be placed in `index.html`, JavaScript browser files, `VITE_*` variables or static environment bundles.
- The server obtains service-role and provider secrets only from server environment variables.
- Secret values must not be written into migration files, shell history, test fixtures or reports.

The repository example file is `.env.example`. It identifies names only and must not contain real values.

## Supabase project setup

Create or select a dedicated development project. Do not use production for the first controlled connection.

Before applying migrations:

1. Confirm that Email Auth is enabled.
2. Confirm the project uses the standard `auth.users` schema.
3. Confirm `anon`, `authenticated` and `postgres` roles exist.
4. Confirm the `public` schema exists.
5. Confirm the `extensions` schema and `pgcrypto` extension are available.
6. Confirm RLS is not disabled globally.
7. Create a database backup or snapshot.
8. Record the project reference outside source control.
9. Record migration history before adding files.

Do not modify live customer data or reset the project.

## Authentication redirect configuration

The browser currently uses the current window origin for:

- Email signup confirmation.
- Password recovery.

Configure exact redirect allowlist entries in Supabase Auth:

Local development:

- `http://localhost:3000`
- `http://localhost:3000/`
- The exact alternate local origin if the server is served from a different port or host

Controlled staging:

- The exact staging origin, including scheme and port
- The exact staging root URL with `/`

Production:

- The exact production origin
- The exact production root URL with `/`

Do not enable wildcards unless Supabase and the deployment architecture make their risk acceptable.

Confirm:

- Site URL matches the intended environment.
- Signup email confirmation is enabled only at the desired environment stage.
- Password recovery sends to an allowed root URL.
- `detectSessionInUrl` is enabled for the browser client.
- Password recovery callback returns to password-update mode.

## Environment separation

Development:

- Dedicated local or development Supabase project.
- Disposable test accounts only.
- Local Express process on a fixed origin.
- Development publishable/anon key.
- Development-only OpenAI key if AI testing is approved.
- No production service-role key.
- No production webhook secret.

Staging:

- Dedicated Supabase staging project.
- Staging application origin.
- Staging publishable/anon key.
- Server-only staging service-role key.
- Server-only staging webhook secret.
- Test-only provider event IDs and test accounts.

Production:

- Separate Supabase project.
- Production origin.
- Production publishable/anon key.
- Production service-role key stored only in approved server secrets.
- Production webhook secret stored only in approved server secrets.
- No direct browser exposure of server secrets.

Never copy a development service-role key into a browser bundle or `.env.example`.

## Migration manifest

Authoritative manifest:

`supabase/migration-manifest.json`

Migration order:

1. `20261209122000_sprint_a_foundation.sql`
   - SHA-256: `642c54397a319c47a05612dcd693afc11b22192679be20aa78f58f3eac2e4083`
2. `20261229193000_ai_usage_quotas.sql`
   - SHA-256: `6b32b165f70f804b48f216512d2d58b7028be22a0cf9df3042f92dae2ef88735`
3. `20261229200000_sprint_e_database_hardening.sql`
   - SHA-256: `463ab98cb314885e0099c5e86b06bfbaba4b62b665065377950313a6ceab3668`
4. `20261229210000_sprint_e2_connected_experience.sql`
   - SHA-256: `f471f64d585896b44dea158e12bf0be609b7eb33414a569b478b83076a4975e3`

Run this before deployment:

```bash
npm run deployment:check
```

The current machine has no verified Supabase CLI in `PATH`. CLI availability must be checked before using Supabase CLI commands. The deployment checker must report local manifest success before any remote action.

## Migration prerequisites

Sprint A requires a normal Supabase project with:

- `auth.users`.
- `auth.uid()`.
- Supabase `anon` and `authenticated` roles.
- `extensions.pgcrypto`.
- `public` schema usage.
- Standard Supabase grant and RLS behavior.
- PostgreSQL support for deferred unique constraints and the SQL constructs used in the migration.

Sprint B requires Sprint A.

It adds membership, entitlement, quota and reservation tables and RPC functions.

Sprint E requires Sprint A and Sprint B.

It replaces quota reservation/finish logic and adds provider-event hardening indexes and functions.

Sprint E2 requires all previous migrations.

It only adds authenticated column grants for existing Sprint A tables. It must not be applied before the prior migrations create those tables and roles.

## Migration conflicts and compatibility risks

No extra migration draft is expected in the manifest.

Before deployment, verify that:

- No migration with the same filename exists remotely.
- No duplicate object or policy exists from a manual dashboard change.
- No table or function from earlier manual setup conflicts with the migration names.
- Postgres and migration history are recorded by the selected deployment tool.
- `pgcrypto` is in `extensions`, not a conflicting non-Supabase schema.
- PostgREST schema cache can be reloaded after migration application.
- The service-role account is not used for normal browser operations.

Do not rewrite a historical migration to mask a remote conflict. Add a forward migration only after diagnosis and approval.

## Safe migration deployment sequence

No remote operation is authorized now.

After separate written approval:

1. Verify development project identity independently.
2. Take a snapshot or backup.
3. Run the local deployment checker.
4. Run hashes locally and compare the manifest.
5. Confirm migration history is empty or contain no conflicting application migrations.
6. Apply migration 1.
7. Stop and verify the 15 Sprint A tables, policies and RPC behavior.
8. Apply migration 2.
9. Stop and verify membership/quota tables and functions.
10. Apply migration 3.
11. Stop and verify hardening functions and provider-event behavior.
12. Apply migration 4.
13. Stop and verify authenticated column grants.
14. Reload PostgREST.
15. Run controlled SQL validation suites.
16. Run the `/api/auth-config` and `/api/health` checks.
17. Create disposable test accounts.
18. Run registration, login, session refresh, RLS and account-switch tests.
19. Do not apply or test real customer data.
20. Re-run deployment checker in the staging environment.

Supabase CLI commands are intentionally not included as executable remote instructions here. The exact command form must be confirmed after CLI installation and project authorization.

## Controlled first-connection test

The first test should use no secrets in the browser:

1. Configure only `SUPABASE_URL` and `SUPABASE_ANON_KEY` for the server.
2. Start the Express app locally.
3. Request `/api/health`.
4. Confirm `status` is `ok` and no secret value is returned.
5. Request `/api/auth-config`.
6. Confirm `configured=true`.
7. Confirm the response contains only public URL and publishable/anon configuration.
8. Open a browser to the local app origin.
9. Create a disposable test account.
10. Confirm signup confirmation behavior if confirmation is enabled.
11. Sign in.
12. Confirm profile bootstrap creates only that test user's records.
13. Sign out.
14. Sign in with a second disposable test account.
15. Confirm no first-account cloud data is visible.
16. Create one disposable shelf item and one routine.
17. Refresh and sign in again.
18. Confirm cloud hydration and RLS protect each account.
19. Run no account-deletion test until the service-role key is separately configured and approved.
20. Stop and record exact pass/fail evidence.

Expected status:

- `/api/auth-config`: public configuration present.
- `/api/health`: server reachable.
- Supabase Auth: test account session created.
- RLS: cross-account reads return no rows.
- Sync: first test account sees only its own records.
- Migration: all objects exist once.

## Server secret requirements

Core live server readiness:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Required for account deletion:

- `SUPABASE_SERVICE_ROLE_KEY`

Required for provider webhook verification:

- `SUBSCRIPTION_WEBHOOK_SECRET`

Required for AI features:

- `OPENAI_API_KEY`

Do not enable provider or account-deletion live operations until separate staging verification is approved.

## Rollback and recovery

Before migration:

- Create a development project snapshot.
- Record migration history.
- Record migration checksums.
- Record RLS and grant verification output.
- Preserve local migration files unchanged.

If a migration fails:

1. Stop the deployment.
2. Do not run a destructive reset.
3. Record the migration filename and PostgreSQL error.
4. Diagnose object, policy or dependency conflicts.
5. Add a forward correction migration only if necessary.
6. Never conceal or rewrite an already-applied migration.

If a forward migration is not safe:

- Preserve the project snapshot.
- Restore the snapshot only in the isolated development project.
- Rebuild a clean disposable project and replay the complete manifest.
- Re-run all SQL suites.

Production rollback strategy:

- Prefer forward fixes.
- Do not drop user-owned tables or data.
- Do not downgrade historical migrations.
- Do not remove RLS to restore availability.
- Verify account data and AI/quota state after any forward fix.

## Approval gate

The following remains prohibited until explicit user approval:

- Supabase CLI project linking.
- Supabase dashboard secret entry.
- Remote migration application.
- Remote test-account creation.
- Remote auth configuration changes.
- Live provider configuration.
- Live payment activation.
- Remote account deletion testing.

The next action after this plan is approval of the controlled development-project connection.
