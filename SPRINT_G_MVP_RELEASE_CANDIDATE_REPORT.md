# Sprint G — MVP Release Candidate Report

## Release candidate

- Version: `1.0.0-rc.1`
- Status: Repository release candidate
- Public launch: **Blocked by external configuration and real-world acceptance testing**
- Deployment: **Not performed**
- Live Supabase changes: **None**
- Live Supabase migrations: **None added or applied**

## Customer journey review

### Ready

- Opening the application
- Adding a product manually or through catalogue/barcode review
- Editing and searching My Shelf
- Creating, editing, reordering and deleting routines
- Beauty Club quizzes, bingo, preferences and diary
- Ingredient Explorer and conservative Formula DNA messaging
- Beauty Assistant local prompts and uncertainty handling
- Session restoration and sign-out UI
- Offline and reconnection status surfaces

### Fixed and tested

- AI status now reflects `/api/health` configuration instead of permanently saying “not yet checked”.
- Restore purchases is hidden from the account UI until a provider integration exists.
- Restore-purchases requests now return a specific unavailable-provider message rather than an authentication-style error.
- Signed-out account transitions now clear the active account UI while preserving account snapshots in browser storage.
- Footer messaging now distinguishes device persistence from account-sync status.
- Package metadata now identifies the MVP release candidate as `1.0.0-rc.1`.

## Membership experience

Free and premium entitlement boundaries remain database/server controlled. The frontend does not invent premium state.

The purchase-restoration endpoint remains intentionally unavailable until a real store/provider integration is configured. The UI does not present it as a working feature.

The 14-day trial database RPC remains unchanged. Live trial eligibility is not claimed without external testing.

## Hosting and release engineering

Recommended host:

- Render
- Node runtime
- `npm ci`
- `npm start`
- `/api/health`
- Frankfurt region
- One paid always-on Web Service

No database, Redis, worker or managed paid add-on is declared.

## MVP versioning

Use semantic release-candidate versions:

- Current: `1.0.0-rc.1`
- Subsequent candidate fixes: `1.0.0-rc.2`, `1.0.0-rc.3`
- Public MVP: `1.0.0`
- Patch fixes: `1.0.1`
- Backward-compatible additions: `1.1.0`

Tag candidates only after the release checklist passes locally and external launch gates are recorded.

## Release checklist

- [ ] Set exact production origin
- [ ] Configure Supabase Auth redirects
- [ ] Configure public Supabase environment variables
- [ ] Configure server-only provider secrets
- [ ] Apply the forward security migration after separate approval
- [ ] Run live authentication acceptance tests
- [ ] Run live cross-device sync acceptance tests
- [ ] Run live AI acceptance tests
- [ ] Run live account-deletion acceptance test
- [ ] Run live provider/webhook acceptance test
- [ ] Complete privacy and terms review
- [ ] Complete real iPhone and Android testing
- [ ] Create release tag and checksum
- [ ] Preserve the previous provider revision for rollback

## Rollback approach

1. Stop traffic or restore the previous provider deployment revision.
2. Restore the previous application environment configuration.
3. Do not reset or drop Supabase database objects.
4. Do not rewrite applied migrations.
5. Use a forward migration only for a repository-approved database fix.
6. Preserve account data and migration history.

## Customer acceptance checklist

- [ ] Open the app on the exact production origin
- [ ] Create a disposable account
- [ ] Confirm signup and email confirmation
- [ ] Sign in and sign out
- [ ] Restore a browser session after restart
- [ ] Complete Beauty Profile choices
- [ ] Add a manual product
- [ ] Search and evaluate a catalogue product
- [ ] Add a barcode result
- [ ] Use My Shelf and edit a product
- [ ] Add ingredient text and verify uncertainty prompts
- [ ] Create and reorder a routine
- [ ] Ask the Beauty Assistant a safe, scoped question
- [ ] Complete a quiz and save a diary entry
- [ ] Test offline/reconnect status
- [ ] Test account switching and account isolation

## Test results

- Node suite: 288 passed, 0 failed
- Browser suite: 14 passed, 0 failed
- Production dependency audit: 0 vulnerabilities
- Deployment manifest validation: PASS locally
- Local production health smoke test: PASS
- Auth-config public-field smoke test: PASS
- Membership without bearer token: 401
- Cloud-sync static asset: 200
- Sprint A foundation SQL: PASS
- Sprint A operational RPC SQL: PASS
- Sprint B AI usage SQL: PASS
- Sprint E hardening SQL: PASS
- Sprint E2 RLS integration SQL: PASS
- Concurrent final-unit quota: PASS
- Concurrent routine reorder: PASS
- Concurrent soft-delete/reorder: PASS

## Remaining external launch gates

- Requires external configuration: production origin, Supabase redirects, hosting secrets and provider setup.
- Requires real customer testing: live signup, account switching, sync, AI, account deletion and payments.
- Launch blocker: public or paid launch before external configuration and real-world acceptance tests are complete.
