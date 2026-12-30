# Sprint K - Test Report

## Baseline

- Baseline Node tests: 298
- Baseline Playwright browser tests: 18

## Final local results

- Node tests: 325 passed, 0 failed
- Playwright browser tests: 19 passed, 0 failed
- Production dependency audit: 0 vulnerabilities
- Git whitespace check: passed
- Deployment manifest check: passed locally; live verification not performed
- SQL/concurrency suites: not required for this application-only Sprint K change; no database schema or live database state changed

## Node coverage added

Sprint K added meaningful coverage for:

- 33 curated profile records
- priority ingredient names
- missing profile fallbacks
- evidence categories
- medical-claim language boundaries
- complementary and careful-introduction compatibility
- formulation-dependent and insufficient-evidence pairs
- order-independent compatibility lookup
- profile personalisation and generic fallback
- Formula DNA functional, active, fragrance and uncertainty output
- misspellings and no-result searches
- botanical and barrier-caution limitations

## Browser coverage added

Added coverage for:

- beginner-facing ingredient detail
- primary role and formulation cautions
- compatibility display
- profile relevance and generic fallback
- 390 px mobile rendering and horizontal overflow

## External verification remaining

- Live OpenAI key and provider calls
- Live Supabase authentication and sync
- Real iPhone/Android device testing
- Live account deletion and payment provider testing
- Manufacturer or regulatory product verification
