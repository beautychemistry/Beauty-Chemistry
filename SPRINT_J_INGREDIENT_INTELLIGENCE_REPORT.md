# Sprint J - Ingredient Intelligence Report

## Summary

Sprint J strengthens the existing Ingredient Explorer and Formula DNA features without changing membership entitlements, live database state or external providers.

## What was already implemented

- Curated INCI identity and alias matching.
- Conservative unresolved, malformed and ambiguous ingredient handling.
- Evidence-graded ingredient claims and source metadata.
- Formula DNA parsing and product comparison.
- Ingredient collection and overlap context.
- Ingredient profiles for the current pilot ingredient records.
- Cosmetic-function, research, safety and limitation sections.
- Explicit ingredient-list concentration and finished-product disclaimers.

## What was improved

### Ingredient discovery

- Added an ingredient role/category filter beside search.
- Added search feedback with result counts.
- Added a searching state and 140 ms input debounce.
- Added category-aware empty and no-match states.
- Preserved exact INCI and recognised synonym matching.
- Added role labels to search results.
- Added mobile stacking for search and category controls.

### Formula DNA

- Formula DNA now derives a functional ingredient summary from resolved identities and current reference categories.
- The summary identifies likely functional groups only from recorded source evidence or existing cosmetic-function data.
- The view explicitly states that concentrations are unknown and that functional groups do not establish product performance.

### Personal relevance

- Ingredient profiles now show a clearly labelled preference-context section when saved preference text or Beauty Profile choices mention relevant topics.
- Relevance is limited to hydration, uneven-looking skin/pigmentation, sensitivity/fragrance and barrier support.
- The UI states that this is contextual information, not a diagnosis, allergy assessment or individual recommendation.

### Search and compatibility language

- Existing uncertainty and incompatibility warnings remain conservative.
- Search and category results do not infer safety or a medical conclusion.
- Collection matches remain text matches, not evidence of compatibility or interaction.

## What was newly implemented

- `ingredientCategoriesFor(reference)` derives curated category labels from cosmetic functions and explicitly supported ingredient/research patterns.
- `formulaIntelligenceFor(dna)` adds functional grouping to derived Formula DNA representations.
- Formula DNA rendering now includes a dedicated functional summary.
- Ingredient search category filtering and mobile control layout.
- A preference-context block for personalised ingredient explanations.

## Category boundaries

Current categories include hydration, moisturising, barrier support, soothing, exfoliating acids, retinoids, antioxidants, brightening, peptides, cleansing agents, preservatives, fragrance and UV filters.

Categories are not complete global taxonomies and are only shown when supported by the current knowledge base or explicit identity/function rules.

## Test results

Passed:

- 296 Node tests.
- 17 Playwright browser tests.
- Dedicated category tests.
- Formula DNA functional-summary tests.
- Ingredient Library browser search/filter/preference-context test.
- Formula DNA, identity, ambiguity and duplicate preservation tests.
- Existing authentication, shelf, routines, Assistant, cloud-sync and signed-out browser coverage.

Environment:

- Playwright Chromium was missing when browser testing began; the existing browser dependency was installed and the suite was rerun successfully.

## Incomplete

- The ingredient library remains a curated partial reference, not a universal ingredient database.
- Concentrations cannot be derived from ingredient-list text.
- Live product-package verification remains unavailable.
- Product-specific formulation interactions remain unverified.
- Full skin/medical sensitivity assessment is intentionally not inferred.

## Live external testing still required

- Live OpenAI availability and key injection.
- Real iPhone Safari rendering and touch behavior.
- Live Supabase account sync.
- Real packaging or manufacturer ingredient-list verification.
