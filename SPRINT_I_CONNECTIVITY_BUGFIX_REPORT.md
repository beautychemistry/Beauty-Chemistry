# Sprint I - Live App Connectivity and Customer Bug Fixes

## Summary

Sprint I addressed confirmed iPhone-visible defects in Safari: an Assistant JavaScript exception, misleading sync status behavior, incomplete narrow-screen sync controls, barcode validation/timeout feedback and server capability reporting.

No live deployment was performed. No live Supabase database write or migration was made.

## Confirmed fixes

### 1. Assistant `Can't find variable: global`

**Root cause**

The browser module in `index.html` sent the Assistant request using `global.crypto.randomUUID()`. `global` is not a browser-standard variable in this module. Safari iOS reported `Can't find variable: global`.

**Fix**

The Assistant request now uses `window.crypto?.randomUUID`.

**Verification**

- Browser source regression verifies no `x-beauty-request-id` code uses `global`.
- Browser suite passes.
- The full Assistant request path remains authenticated and server-validated.

**OpenAI key status**

The current server environment reports `OPENAI_API_KEY` missing. The AI endpoint fails closed with `ai_not_configured`; it does not fabricate an answer.

Configure the key as a server-only secret:

- GitHub Codespaces: add `OPENAI_API_KEY` under Codespaces repository/user secrets.
- Restart/rebuild the Codespace process so `npm start` receives the value.
- Do not add the key to `index.html`, JavaScript, `.env.example`, Git, logs or browser configuration.

Optional server model:

- `OPENAI_MODEL`
- Default remains `gpt-4.1-mini`

The Shelf Scan model is currently fixed at `gpt-5.4-mini` and is not controlled by `OPENAI_MODEL`.

### 2. Cloud sync status

**Diagnosis**

Cloud sync is not an Express endpoint. It uses the browser Supabase client and direct Supabase tables/RPCs. The app can therefore report `Sync failed` while local data remains saved.

The status now reports:

- `Waiting offline`
- `Sync failed · network unavailable`
- `Sync failed · sign in again`
- `Sync failed · check connection`

The status is not reported as synced unless `syncInternal()` completes and writes `synced`.

**Fix**

- Sync failure now stores a privacy-safe generic diagnostic in browser state.
- Retry and sync error text is more actionable.
- Raw database messages are not displayed to the customer.
- Narrow-screen header CSS wraps auth/sync controls and keeps the retry action usable.

**Remaining live requirements**

- Supabase public URL and publishable/anon key must match the project.
- Codespaces forwarded HTTPS origin must be added to Supabase Auth redirect configuration.
- Live access-token/session verification must succeed.
- Live RLS/column grants must permit direct writes.
- The forward security migration must remain applied if live migration order requires it.

No live sync success is claimed.

### 3. Barcode lookup

**Fix**

- Barcode input is numeric-only, 14-character limited and uses iPhone numeric keyboard mode.
- Browser code strips non-digits before lookup.
- Server accepts 8-14 digits.
- 404 responses remain product-not-found responses.
- Upstream 502 remains temporary service failure.
- 504 is returned for upstream timeout.

**Camera distinction**

Barcode lookup and Shelf Photo Identification are separate flows:

- Barcode lookup reads a barcode and calls `/api/barcode/:code`.
- Shelf photo identification uploads a JPEG to `/api/shelf-scan`.

### 4. Camera Shelf Scan

The Shelf Scan client uses an authenticated fetch wrapper, 4 MB JPEG limit, browser resizing, 45-second OpenAI timeout and structured response parsing.

The camera flow requires:

- iOS Safari secure HTTPS context
- Camera permission
- Valid signed-in session
- `OPENAI_API_KEY`
- AI quota reservation
- Live OpenAI provider access

Camera opening alone is not considered success. No live OpenAI camera identification was performed.

## iPhone and header fixes

- Header status controls wrap on 390 px screens.
- Auth, sync and retry controls retain 44 px touch height.
- Barcode input uses numeric keyboard and 14-character limit.
- Sync status no longer only repeats a generic failure label.

## Regressions added

- Browser source rejects `global.crypto` in the Assistant request.
- iPhone barcode input attributes are verified.
- Sync-failure state excludes raw database errors.
- Auth capability flags hide unavailable account deletion/purchase restore controls.
- Barcode upstream timeout returns 504.
- OpenAI missing-key behavior remains fail-closed.

## Test results

- Node: 293 passed, 0 failed.
- Browser: 16 passed, 0 failed.
- SQL integration suites: Passed.
- Cross-user RLS suites: Passed.
- Final-unit quota concurrency: Passed.
- Routine reorder concurrency: Passed.
- Soft-delete/reorder concurrency: Passed.
- Production dependency audit: 0 vulnerabilities.
- Production health/auth/barcode smoke: health 200, unauthenticated membership/chat 401, invalid barcode 400.
- Live OpenAI: Not tested.
- Live Supabase sync: Not tested.
- Live iPhone network: Retested evidence not available in this environment.

## Remaining external configuration

1. Set `OPENAI_API_KEY` in Codespaces Secrets or the hosting server environment.
2. Confirm the forwarded HTTPS origin.
3. Add the exact origin to Supabase Auth redirect allowlist.
4. Confirm live publishable/anon key belongs to project `cmedsdequyetdoohlxed`.
5. Confirm live RLS and grants permit direct browser sync writes.
6. Configure service-role key only if account deletion/provider operations are tested.
7. Configure webhook secret only when payments are enabled.
8. Apply only an explicitly approved live forward migration if its migration history requires it.
