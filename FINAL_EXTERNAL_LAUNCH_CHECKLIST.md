# Final External Launch Checklist

This checklist contains only actions requiring external access or genuine real-world testing. No item is completed by repository tests.

## Production hosting

- [ ] Choose and create the Render account or another approved hosting provider.
- [ ] Create a paid always-on Web Service.
- [ ] Purchase a domain only if a custom domain is approved.
- [ ] Configure HTTPS and the exact production origin.
- [ ] Set `SUPABASE_URL` privately in the hosting environment.
- [ ] Set `SUPABASE_ANON_KEY` privately in the hosting environment.
- [ ] Set `NODE_ENV=production`.
- [ ] Confirm provider health check uses `/api/health`.
- [ ] Verify `/api/auth-config` returns only public configuration.

## Supabase Auth

- [ ] Set Auth Site URL to the exact production root.
- [ ] Add exact production signup/password-recovery redirect URLs.
- [ ] Remove or avoid wildcard redirect origins.
- [ ] Confirm email confirmation policy.
- [ ] Confirm password and captcha/rate-limit settings.
- [ ] Confirm custom SMTP if required.
- [ ] Apply the forward `20261230000000_security_request_service_binding.sql` migration only after separate production approval.
- [ ] Re-run migration history and function verification after application.

## Authentication acceptance

- [ ] Create disposable test account A.
- [ ] Create disposable test account B.
- [ ] Test signup confirmation.
- [ ] Test login and logout.
- [ ] Test browser restart session restoration.
- [ ] Test token refresh.
- [ ] Test expired and invalid bearer tokens.
- [ ] Test password recovery and password update.
- [ ] Verify account A cannot read account B data.
- [ ] Verify profile bootstrap creates only account-owned records.

## Cloud sync acceptance

- [ ] Test first-login local-to-cloud migration.
- [ ] Test cloud hydration on a second browser/device.
- [ ] Test offline changes and reconnection.
- [ ] Test retry/outbox persistence after browser restart.
- [ ] Test product, routine, diary and Club conflict paths.
- [ ] Test deletion/tombstone propagation.
- [ ] Test account switching and sign-out invalidation.
- [ ] Test cross-device account isolation.

## Server secrets

- [ ] Configure `OPENAI_API_KEY` in server-only secret storage.
- [ ] Confirm `OPENAI_MODEL` if replacing the default.
- [ ] Configure `SUPABASE_SERVICE_ROLE_KEY` in server-only secret storage.
- [ ] Configure `SUBSCRIPTION_WEBHOOK_SECRET` in server-only secret storage.
- [ ] Confirm provider logs redact authorization and secret headers.
- [ ] Never place secrets in browser variables or source.

## AI acceptance

- [ ] Test live chat authentication and quota reservation.
- [ ] Test live Shelf Scan.
- [ ] Test live ingredient extraction.
- [ ] Test timeout, provider error and retry/refund behavior.
- [ ] Test duplicate and cross-service request IDs.
- [ ] Verify supported medical and allergy uncertainty wording.
- [ ] Set usage budgets and provider alerts.

## Payments and membership

- [ ] Configure RevenueCat or the approved provider.
- [ ] Configure subscription products and entitlements.
- [ ] Map provider app-user IDs to Supabase UUIDs.
- [ ] Configure webhook URL.
- [ ] Test initial purchase, renewal and trial.
- [ ] Test cancellation, grace period, past due and expiration.
- [ ] Test duplicate webhook delivery.
- [ ] Test refund/revoke behavior.
- [ ] Test purchase restoration only after native integration exists.

## Account deletion

- [ ] Configure service-role key.
- [ ] Create disposable deletion test account.
- [ ] Verify browser cleanup and sign-out.
- [ ] Verify Auth identity deletion.
- [ ] Verify cascaded database records.
- [ ] Verify support/deletion records are defined.

## Privacy and legal

- [ ] Publish privacy policy.
- [ ] Publish terms and cancellation information.
- [ ] Review OpenAI data processing and retention.
- [ ] Review barcode provider/Open Beauty Facts usage.
- [ ] Review Supabase region and data residency.
- [ ] Define account and deletion retention periods.
- [ ] Complete camera/photo permission copy and consent review.

## Production acceptance

- [ ] Run real iPhone Safari test.
- [ ] Run real Android Chrome test.
- [ ] Run real-device camera/barcode test.
- [ ] Test password recovery callback.
- [ ] Test no-CORS same-origin deployment.
- [ ] Add CSP only after a browser-origin inventory.
- [ ] Configure shared rate-limit protection before horizontal scaling.
- [ ] Complete backup/PITR decision.
- [ ] Complete monitoring and alerting.
