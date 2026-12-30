# Sprint L - Subscription Readiness Report

## Actual implementation status

RevenueCat is only partially implemented.

Implemented locally:

- Server membership entitlement query.
- 14-day trial database path.
- RevenueCat timestamped HMAC webhook format.
- Provider event duplicate protection.
- Restore-purchase fail-closed endpoint.
- Premium/free status display.

Not implemented or externally verified:

- Native RevenueCat purchase SDK.
- Apple/Google product setup.
- Store product-to-entitlement mapping.
- Real renewal and cancellation handling.
- Real refund event acceptance testing.
- Purchase restoration in a native app.

No subscription prices or entitlement boundaries were changed.

## Remaining work

1. Configure Apple and Google store products.
2. Configure RevenueCat apps and entitlement.
3. Map provider app-user IDs to Supabase users.
4. Configure server webhook secret privately.
5. Test staging renewal, cancellation and duplicate events.
6. Integrate native SDK restore and purchase flows.
