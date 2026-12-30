# Privacy and Security Readiness

## Technical controls

- Supabase access tokens are verified server-side.
- Browser code receives only public Supabase configuration.
- Service-role credentials are server-only.
- RLS protects account-owned database tables.
- Browser ownership fields are not trusted as proof of identity.
- Quota and membership decisions are server/database authoritative.
- Account deletion requires explicit confirmation.
- Account-specific browser state is namespaced.
- Cloud and local tombstones prevent ordinary deleted-record restoration.

## Personal data boundaries

Personal data may include:

- Profile choices and preferences.
- Shelf products and ingredients.
- Routines.
- Beauty Diary entries.
- Beauty Club progress.
- Assistant conversation context.
- Account identifiers and membership state.

Assistant context should remain bounded and should not include secrets or unrelated browser state.

## Remaining work

- Publish and review a final privacy policy.
- Define data retention periods.
- Define support and deletion request processes.
- Review third-party OpenAI and barcode-provider processing.
- Verify provider and database data residency.
- Verify live account deletion and deletion logs.
- Complete real-device camera/photo permission review.
- Obtain qualified legal/compliance review.

Technical controls do not themselves establish legal compliance.
