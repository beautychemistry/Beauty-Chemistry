# Sprint L - External Configuration Checklist

## Required production configuration

Server:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `SUBSCRIPTION_WEBHOOK_SECRET`
- `PORT`
- `NODE_ENV=production`

## Supabase

- Confirm production project reference.
- Configure exact production HTTPS origin.
- Configure Auth Site URL and redirect allowlist.
- Apply forward migration only after staged approval.
- Verify RLS and authenticated RPC grants.
- Verify account deletion with an isolated disposable account.

## OpenAI

- Configure the key in provider/server secret storage only.
- Verify provider key authentication.
- Verify quota, timeout and credit exhaustion behavior.
- Do not expose the key to browser code.

## Payments

- Configure Apple and Google products.
- Configure RevenueCat environment and entitlement.
- Map app-user IDs to Supabase users.
- Configure and test webhook secrets in staging.
- Complete renewal, cancellation, refund and restore testing.

## Hosting and native apps

- Confirm exact production origin.
- Verify one-hop reverse proxy behavior.
- Configure privacy and provider log redaction.
- Configure iPhone and Android camera/photo permissions.
- Complete real-device closed testing.
