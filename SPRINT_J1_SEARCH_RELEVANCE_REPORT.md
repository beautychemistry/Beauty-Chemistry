# Sprint J1 - Ingredient Search Relevance Report

## Summary

Sprint J1 improves the real-world usability of the existing Ingredient Library without changing ingredient evidence or live services.

## Search relevance

Implemented deterministic relevance tiers:

1. Exact INCI name.
2. Exact recognised alternative name.
3. Prefix match.
4. General substring match.
5. Conservative close-spelling match.

Examples:

- `Niacinamide` resolves to Niacinamide as an exact INCI match.
- `Nicotinamide` resolves Niacinamide as a recognised alternative.
- `Nia` returns Niacinamide before less directly relevant partial matches.
- `Glycerol` resolves Glycerin through a recognised alternative.
- Unknown, ambiguous and malformed searches do not create speculative ingredient matches.

Fuzzy matching is limited to longer queries and small edit distances. It is only shown as a close-spelling match and cannot replace exact identity resolution.

## Result cards

Search cards now show:

- prominent INCI name,
- primary cosmetic role,
- short plain-English explanation,
- concise evidence/confidence label,
- match type,
- an open-full-explanation action.

Technical source metadata remains in the full ingredient dialog rather than in result cards.

## Mobile

The search/filter control stack is mobile-safe:

- search controls stack below 600 px,
- cards use the available viewport width,
- names, roles and summaries use wrapping and overflow-safe text,
- result metadata wraps instead of forcing horizontal overflow,
- 390 px viewport browser coverage confirms no document-level horizontal overflow.

## Tests

Added coverage for:

- exact Niacinamide search,
- partial Nia search,
- recognised alternative names,
- empty searches,
- no-result searches,
- role filtering,
- 390 px mobile card rendering,
- ambiguity and fuzzy-result preservation.

## Remaining limitations

- The ingredient library is still a curated partial reference.
- Fuzzy and partial matches are discovery aids, not identity confirmation.
- Live ingredient-package and manufacturer verification remain external gates.
