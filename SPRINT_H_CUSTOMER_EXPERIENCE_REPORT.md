# Sprint H — Real-World Customer Experience Report

## Purpose

Prepare Beauty Chemistry for structured first-customer testing. This sprint does not claim that real iPhone or live-customer testing occurred.

## Release under review

- Version: `1.0.0-rc.1`
- Environment: local and browser-simulated only
- No deployment or live Supabase change

## New-customer journey assessment

### Opening the app

**Result: Ready for local customer testing**

The opening screen communicates a personal beauty collection, formula awareness and saved rituals. The cream, ivory and champagne palette is consistent with the intended premium identity.

Customer-facing first-step actions are visible:

- Add to shelf
- Explore ingredients
- Set up beauty profile

### Account creation and sign-in

**Result: Implemented; live testing required**

Account UI modes are clear, and password validation is visible. Local tests cover signup, login, password recovery and sign-out state.

One usability improvement was implemented: account deletion and purchase restoration are now hidden unless server capability flags confirm that the feature is configured.

### Beauty Profile

**Result: Ready for local testing**

Profile setup is presented as a short choice-based experience rather than a long form. Choices map to routine personalization and Beauty Club preferences.

### Product discovery

**Result: Ready for local testing**

Users can search the catalogue, use a barcode or enter a product manually. Catalogue results are clearly labelled unverified. Empty search and manual entry remain usable.

### My Shelf

**Result: Ready for local testing**

My Shelf supports search, category filtering, editing, duplicate handling and provenance messaging.

### Ingredient exploration

**Result: Ready for local testing**

The app communicates that text matches do not establish safety, compatibility or concentration. Captured/transcribed ingredients require user confirmation.

### Routines

**Result: Ready for local testing**

Routine creation uses visible product choices and morning/evening/anytime options. Routines are clearly described as personal organizers rather than treatment advice.

### Beauty Assistant

**Result: Implemented; live AI testing required**

The assistant status now reports whether the server is configured. It explains that replies are AI-generated and should not be treated as verified product facts.

No live OpenAI call or live quota test is claimed.

### Beauty Club

**Result: Ready for local testing**

Beauty Club explains the quizzes and notes as reflections or trends, not diagnosis or product recommendations. Bingo and diary empty states are understandable.

### Membership

**Result: Boundary clear; provider testing required**

The UI does not claim purchase restoration or premium provider access when those integrations are unavailable. Server entitlement state is authoritative.

## Trust and privacy findings

The app uses responsible uncertainty language across:

- Catalogue data
- Shelf Scan suggestions
- Ingredient transcription
- Formula overlap
- Allergy and sensitivity questions
- AI responses

Privacy copy now says that assistant questions and local collection context are sent to OpenAI. The app still needs a published privacy policy and provider/data-retention review.

## Implemented Sprint H fixes

1. Account deletion and restore-purchase controls now hide when server capabilities do not support them.
2. The auth dialog now describes account/session purpose without overstating sync.
3. AI status is driven by server health configuration.
4. Footer text separates device persistence from account-sync status.
5. Duplicate Sprint G launch-readiness headings were removed.

## Verification classification

### Verified automatically

- 288 Node tests
- 14 browser tests
- SQL integration and RLS suites
- Quota and routine concurrency suites
- Deployment manifest
- Production security-header smoke test
- Public auth-config only-field behavior
- No private key exposure in browser/static assets

### Verified manually

- Not yet performed. No real iPhone, real Safari session or live customer has been used.

### Requires iPhone testing

- Safari layout and scrolling
- Keyboard behavior
- Camera and photo permissions
- Barcode detection
- Touch-target usability
- Dialog and safe-area behavior
- Session restoration
- Real offline/reconnect behavior

### Requires live Supabase

- Signup/email confirmation
- Password recovery
- Session refresh
- Cross-account RLS
- Cloud migration and hydration
- Cross-device sync
- Account deletion

### Requires external credentials

- OpenAI live calls
- Supabase service-role operations
- RevenueCat/webhook events

## Launch blockers

No repository-level blocker is intentionally hidden. Public launch remains blocked by external configuration and real-world testing:

1. Production origin and HTTPS
2. Supabase Auth redirects
3. Live disposable test accounts
4. OpenAI production key and live usage test
5. Service-role key and approved deletion test
6. Payment provider and webhook test
7. iPhone Safari/device acceptance
8. Privacy policy and data-retention review
