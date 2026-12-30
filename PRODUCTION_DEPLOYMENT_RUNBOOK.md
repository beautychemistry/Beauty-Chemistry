# Production Deployment Runbook

## Purpose

Prepare and verify a production deployment for the current Express application. This runbook does not authorize deployment, database changes or secret creation.

## Production identity

- Supabase project reference: `cmedsdequyetdoohlxed`
- Supabase migration history: four migrations already applied and verified
- Recommended application host: Render
- Deployment mode: one Node/Express web service
- Repository region: choose a European region for the UK/EU target audience

## Required provider configuration

### Public browser/server configuration

Set in the Render service environment:

| Variable | Classification | Required before auth |
|---|---|---|
| `SUPABASE_URL` | Public project URL | Yes |
| `SUPABASE_ANON_KEY` | Public publishable/anon key | Yes |
| `NODE_ENV` | Public runtime setting | Yes |
| `OPENAI_MODEL` | Non-secret runtime setting | Optional |

`NODE_ENV=production` enables the production HSTS header.

### Server-only secrets

Set using provider secret/environment controls, never in source or browser variables:

| Variable | Purpose | Required before auth |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Account deletion/provider operations | No for initial auth test |
| `OPENAI_API_KEY` | AI endpoints | No for initial auth test |
| `SUBSCRIPTION_WEBHOOK_SECRET` | RevenueCat-compatible webhook verification | No for initial auth test |

Do not set any secret through `NEXT_PUBLIC_*`, `VITE_*`, browser JavaScript or `render.yaml` values.

### Provider defaults

- Build: `npm ci`
- Start: `npm start`
- Health: `GET /api/health`
- Port: supplied by `PORT`; application listens on `0.0.0.0`
- Region: `Frankfurt` if available
- Instance: paid always-on Starter/Standard tier

## Production origin and Supabase Auth

The exact production origin is blocked until the domain or provider hostname is known.

Configure Supabase only after the HTTPS origin is fixed:

1. Set Auth **Site URL** to the exact production root, for example `https://app.example.com`.
2. Add `https://app.example.com/` to the redirect allowlist.
3. Add only exact additional origins intentionally used for authentication.
4. Use the same exact origin for signup `emailRedirectTo` and password `redirectTo`.
5. Do not enable wildcard redirect origins for MVP launch.
6. Confirm email confirmation and password-recovery behaviour match production.
7. Confirm the browser session uses persistent storage and automatic refresh.

The code currently derives redirects from `window.location.origin`, so the deployed origin must match Supabase exactly. It does not require a separate redirect origin variable.

## Security and server readiness

Before deployment:

- Keep `X-Frame-Options`, no-sniff, referrer and permissions headers enabled.
- HSTS is emitted only when `NODE_ENV=production`.
- The Express process trusts one reverse-proxy hop for `req.ip`.
- `/api/*` responses use `Cache-Control: no-store`.
- There is no CORS middleware because the browser and API are same-origin.
- If a separate frontend/API origin is later introduced, define an exact allowlist and remove wildcard origin behaviour.
- Do not expose service-role or provider keys to browser routes.
- Configure provider request logs so secret values are never logged.

## Deployment sequence

1. Verify Git is on the intended branch and the working tree contains only approved changes.
2. Create a paid Render Web Service linked to the repository.
3. Select the Node runtime and Frankfurt region.
4. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `NODE_ENV=production`.
5. Leave server-only secrets unset until their corresponding feature is explicitly tested.
6. Deploy only the application; do not run a migration command.
7. Verify `/api/health`.
8. Verify `/api/auth-config` exposes only the public URL and public key.
9. Add the provider hostname/custom domain and enable HTTPS.
10. Configure Supabase Auth Site URL and exact redirects.
11. Create disposable Supabase test accounts outside real customer data.
12. Test signup, confirmation, login, refresh, logout and account switching.
13. Test RLS with two accounts.
14. Add service-role/OpenAI/webhook secrets only after approval for their feature tests.

## Verification commands

Local:

```bash
npm ci
npm test
npm run test:browser
npm run deployment:check
```

Post-deployment smoke checks:

```bash
curl -fsS https://<production-origin>/api/health
curl -fsS https://<production-origin>/api/auth-config
```

Do not print or store the `/api/auth-config` response in a public log if the key is considered sensitive; the key is a public publishable key but should still be treated carefully.

## Rollback

1. Stop accepting traffic or restore the previous provider deployment revision.
2. Revert only application configuration/environment changes.
3. Do not reset or drop Supabase database objects.
4. Preserve migration history and user data.
5. Do not rotate public keys unless the provider has evidence of misuse.

