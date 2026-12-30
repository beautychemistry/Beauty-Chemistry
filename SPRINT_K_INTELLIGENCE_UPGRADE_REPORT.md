# Sprint K - Intelligence Upgrade Report

## Summary

Sprint K upgrades Beauty Chemistry from a partial curated ingredient reference into a structured, beginner-friendly intelligence layer.

## Existing work preserved

- Sprint J and J1 search, Formula DNA and customer-experience work remains in place.
- Existing authentication, local persistence, cloud-sync boundaries and membership logic were not changed.
- Existing Formula DNA parsing, unresolved identities and duplicate handling remain intact.

## Curated profile system

The shared ingredient library now includes 33 structured curated profiles covering:

- Niacinamide, glycerin and hyaluronic-acid forms
- Retinol and retinal
- Salicylic, glycolic, lactic and mandelic acids
- Azelaic and ascorbic acids
- Ascorbyl glucoside
- Ceramides, panthenol, allantoin and squalane
- Urea, zinc PCA and peptides
- Tocopherol and botanical comfort ingredients
- Beta-glucan, tranexamic acid, PHA, bisabolol
- Dimethicone, petrolatum, shea butter, jojoba oil
- Coenzyme Q10 and caffeine

Each curated profile stores:

- common name
- category
- primary and secondary functions
- plain-English explanation
- why formulators use it
- potential benefits
- limitations
- suitability concerns
- sensitivity cautions
- formulation considerations
- evidence confidence

## Product and Formula DNA upgrades

Formula DNA now exposes:

- resolved identity groups
- active ingredient context
- fragrance components
- preservative context
- UV-filter context
- barrier and soothing context
- formulation overview
- unresolved/incomplete formula warnings

The feature continues to state that concentrations and finished-product performance are unknown.

## Personalisation

Beauty Profile free-text preferences and saved preference choices now create contextual relevance explanations. Generic fallbacks remain when no relevance is established.

No diagnosis, medical condition, allergy conclusion or account identity is inferred.

## Remaining limitations

- Curated evidence is still partial and will expand over time.
- Some profiles have no complete source library and remain explicitly limited.
- Formula DNA does not know concentrations, pH, stability or exact product performance.
- Live manufacturer and regulator verification remain external work.
