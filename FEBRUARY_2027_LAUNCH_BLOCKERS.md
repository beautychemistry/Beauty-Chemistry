# February 2027 Launch Blockers

## Immediate blockers

1. The exact production HTTPS origin is unverified.
2. Supabase Auth Site URL and exact redirect allowlist are unverified.
3. Live cross-device synchronization test has not occurred.
4. Supabase service-role and provider webhook credentials remain absent or unverified.
5. Live account deletion and provider event reconciliation remain unverified.
6. Live OpenAI provider operation remains unverified.
7. Native iOS/Android packaging is not implemented.
8. App Store and Google Play subscriptions are not configured.
9. RevenueCat native SDK integration is not implemented.
10. Privacy and terms review remains outstanding.
11. The live project has four applied migrations; the repository's forward service-binding migration requires separate approval before live application.

## Controlled next steps

1. Create separate staging and production Supabase projects.
2. Run the local deployment checker.
3. Apply migrations to staging.
4. Verify auth, RLS, sync and account switching using test accounts.
5. Complete provider-independent webhook tests.
6. Configure production secrets outside browser code.
7. Test account deletion in an isolated account.
8. Complete real-device browser and native wrapper testing.
9. Complete subscription store configuration before enabling payments.
10. Obtain legal/privacy review and publication.
