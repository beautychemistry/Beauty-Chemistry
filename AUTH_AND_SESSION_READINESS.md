# Authentication and Session Readiness

## Implemented

- Supabase browser auth with persisted sessions.
- Automatic token refresh configuration.
- Session restoration.
- Password login and signup.
- Password recovery and update.
- Verified server bearer middleware.
- 401, 403, 503 and network error handling.
- Sign-out state invalidation.
- Auth lifecycle events for sync initialization.
- Account-specific cloud migration and outbox state.
- In-flight sync invalidation after account switching.
- Concurrent sync coalescing.

## Tested locally

- Missing and malformed bearer tokens.
- Invalid and expired access tokens.
- Missing public configuration.
- Sign-out during auth bootstrap.
- Stale profile bootstrap results.
- Account A profile isolation from account B.
- Browser-supplied user IDs ignored by server middleware.
- Sign-out invalidating active sync operations.

## Remaining live verification

- Real refresh-token failure and recovery.
- Browser restart with persisted Supabase session.
- Multiple tabs with simultaneous sign-out.
- Sign-out during an AI request.
- Real account switching across two devices.
- Deleted-account access behavior.
- Live password-recovery redirect origins.
