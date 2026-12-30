# Beauty Chemistry

Beauty Chemistry is a mobile-first vanilla JavaScript application for building a personal beauty collection and notebook. It includes a product shelf, routines, ingredient research, Beauty Club activities, beauty diary entries, barcode lookup and camera-assisted image workflows.

The app uses browser localStorage for local-first collection and Beauty Club state. Supabase authentication, profile bootstrap and account-scoped cloud synchronization boundaries are implemented; live cross-device synchronization requires real Supabase test accounts.

## Current architecture

Beauty Chemistry is a single-page application served by Express.

- `index.html` contains the main application UI and local collection state.
- `server.js` serves the app and exposes API routes for barcode lookup, catalogue search, Shelf Scan, ingredient extraction and Beauty Assistant chat.
- `auth.js` implements Supabase signup, login, logout, persistent session restoration and profile bootstrap.
- `beauty-club.js` implements Bingo challenges, quizzes, preferences, achievements and diary logic.
- `shelf-scan.js` implements temporary Shelf Scan review and batch-selection behavior.
- `ingredient-connections.js`, `ingredient-identity.js` and `ingredient-validation.js` implement ingredient matching and reference data.
- `formula-dna.js` and `formula-dna.css` implement the Formula DNA renderer.
- `formula-dna-preview.html` and `formula-dna-comparison-preview.html` are standalone development previews.

## Local data

The application currently uses these browser localStorage keys:

- `beautyChemistryData`
- `beautyChemistryProducts`
- `beautyChemistryClub`

`beautyChemistryData` holds the current products, routines, preferences and chat history. `beautyChemistryProducts` is retained for legacy migration. `beautyChemistryClub` holds bingo completions, quiz drafts and results, preferences and diary entries.

Changing or clearing browser site data can remove local records. Account-scoped cloud sync is active only after authentication and real live verification.

## Supabase authentication

The browser uses the official Supabase JavaScript client.

Implemented behavior includes:

- Email signup.
- Email confirmation redirect.
- Login.
- Logout.
- Persistent session restoration.
- Auth-state subscriptions.
- Loading, error and signed-in UI states.
- Account-switch and sign-out race protection.
- Profile bootstrap for `profiles` and `beauty_profiles`.

When a valid session exists, the app fetches the user's profile and beauty profile. Missing records are created through the authenticated Supabase client only if RLS permits the operation. Duplicate insert races are re-read instead of creating duplicate records.

Account bootstrap is separate from cloud syncing. The browser sync engine uses account-scoped local migration, outbox and retry state and can upload or hydrate shelf, routine, Beauty Club, diary and profile data. Live cross-device behavior remains to be verified with real Supabase accounts.

Never use a Supabase service-role key in browser code or expose it through a public endpoint.

## Database foundation

The canonical Sprint A migration is:

`supabase/migrations/20261209122000_sprint_a_foundation.sql`

It defines profile, shelf, routine, Beauty Club, diary, sync and migration tables, RLS policies, grants and operational functions.

The migration passed isolated PostgreSQL 17.12 application and SQL regression testing. The original four migrations are verified as applied to the live production project. The forward request-service-binding migration has passed disposable PostgreSQL replay but has not been applied live.

The migration RPC functions for local-data migration are not enabled for browser users.

## Ingredient Intelligence

The Ingredient Library supports exact INCI names, recognised aliases, role/category browsing and information-limited profiles for unmatched names.

Formula DNA is a local parsing and identity view. It identifies resolved, ambiguous and unresolved recorded segments, and derives only functional groups supported by the current curated reference. It does not infer concentrations, formulation percentages or finished-product performance.

Ingredient profiles separate:

- identity,
- cosmetic functions,
- research-backed claims,
- safety assessments,
- limitations,
- source quality,
- and unverified or unknown areas.

Saved Beauty Profile preferences may add contextual relevance to an ingredient profile. They are not diagnoses or individual suitability conclusions.

Sprint K adds 33 structured curated ingredient profiles, plain-English role explanations, compatibility classifications and formulation-cautious Formula DNA summaries. Compatibility distinguishes generally complementary combinations, careful introduction, potential irritation, formulation dependency and insufficient evidence.

## Production readiness

The forward AI request-service migration is replay-safe locally. Cloud sync conflicts preserve a non-synced status and account/sign-out invalidation is enforced. OpenAI configuration, invalid credentials, quota exhaustion and timeouts return customer-safe server responses. Live Supabase, OpenAI, payment-provider and real-device verification remain external launch gates.

## Dependencies

Runtime dependencies include:

- Express
- Supabase JavaScript client
- OpenAI JavaScript client
- dotenv

Development dependencies include:

- Node.js test runner
- Playwright

The app also uses modern browser APIs for features such as camera access and image processing.

## Setup

Node.js 20 or newer is recommended.

```bash
npm install
npm start
```

The server defaults to port 3000.

For a separate preview port:

```bash
PORT=3001 npm start
```

Open the forwarded local port in a browser. Keep the server running while using the app.

## Environment variables

Set these environment variables outside source control:

- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUBSCRIPTION_WEBHOOK_SECRET`
- `PORT`

No real values or credentials belong in this repository or in the browser. Use `.env.example` only as an empty template. The server must keep the OpenAI key private.

## Supabase configuration

Before using authentication:

- Confirm the live project uses the intended Supabase project.
- Configure allowed redirect URLs for the current development origin.
- Confirm email confirmation behavior.
- Confirm password requirements.
- Confirm the public URL and anon/publishable key are served through `/api/auth-config`.
- Do not expose a service-role or secret key.

Live Supabase settings and live migration deployment are still separate production steps.

## API routes

The Express server provides:

- `GET /api/health`
- `GET /api/auth-config`
- `GET /api/products/search`
- `GET /api/barcode/:code`
- `POST /api/shelf-scan`
- `POST /api/ingredient-extraction`
- `POST /api/chat`

The product catalogue and barcode routes use Open Beauty Facts.

The Shelf Scan and ingredient extraction routes send prepared JPEG images to OpenAI for structured processing. The Beauty Assistant sends the user's question and limited local collection context to OpenAI. These provider requests can incur cost and are subject to provider retention policies.

AI and image endpoints are intended for controlled development use. Before public or paid-beta deployment, they need stronger account authentication, quotas and persistent abuse controls.

## Data and product intelligence

The app provides:

- Saved product and ingredient data.
- Barcode lookup and manual entry.
- Shelf category filtering and editing.
- Routine creation and ordering.
- Ingredient parsing and exact-name matching.
- Conservative ingredient overlap views.
- Shelf Scan candidate review.
- Ingredient-list capture and correction review.
- Formula DNA derivation and comparison.
- Beauty Bingo, quizzes, preferences, diary entries and achievements.

Ingredient information, AI output and external catalogue records are not independent proof of a product's formula, concentration, safety or clinical result. The UI separates source information, user confirmation and unverified data.

## Mobile behavior

The interface includes responsive layouts and mobile camera/file controls.

Safari and other mobile browsers may differ in:

- Camera permission behavior.
- Barcode Detection API support.
- Session restoration.
- LocalStorage availability.
- Forwarded-origin redirect handling.

Real iPhone Safari and Android testing are required before private beta.

## Tests

Run the complete JavaScript test suite:

```bash
npm test
```

Run the browser-focused suite directly:

```bash
npm run test:browser
```

The test suite covers authentication, profile bootstrap, browser UI reconciliation, local data workflows, Beauty Club, shelf scanning, ingredient extraction, ingredient matching and Formula DNA.

OpenAI tests use mock clients and do not consume API credits. Live barcode tests require network access.

The SQL regression suites are in:

- `test/sprint-a-foundation-regression.sql`
- `test/sprint-a-operational-rpc-regression.sql`

They are intended for an isolated PostgreSQL environment and roll back their fixtures.

## Current limitations

The following external launch capabilities remain to be verified or completed:

- Live cross-device Supabase synchronization.
- Live account deletion.
- Live OpenAI provider operation.
- Live RevenueCat/payment webhook operation.
- Production privacy, consent and data-retention screens.
- Native iOS/Android packaging.
- Store subscription setup.

The app is feature-complete as a local-first browser MVP, but external integrations remain unverified until real staging or production accounts are used.

## Development previews

Standalone Formula DNA previews are available at:

- `/formula-dna-preview.html`
- `/formula-dna-comparison-preview.html`

They use illustrative, incomplete and unverified data. They do not save or send entered information to an API.
