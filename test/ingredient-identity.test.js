import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import "../ingredient-connections.js";
import {
  createExactIngredientIndex,
  indexIngredientIdentity,
  malformedIngredientSegment,
  matchIndexedIngredient,
  normalizeIngredientMatchName
} from "../ingredient-identity.js";

const oldIdentityAPI = globalThis.BeautyChemistryIngredients;

function testIndex() {
  const index = createExactIngredientIndex();
  indexIngredientIdentity(index, "Niacinamide", "Niacinamide", true);
  indexIngredientIdentity(index, "Nicotinamide", "Niacinamide", true);
  indexIngredientIdentity(index, "Glycerin", "Glycerin", true);
  indexIngredientIdentity(index, "Glycerol", "Glycerin", true);
  indexIngredientIdentity(index, "Hyaluronic Acid", "Hyaluronic Acid", true);
  indexIngredientIdentity(index, "Sodium Hyaluronate", "Sodium Hyaluronate", true);
  indexIngredientIdentity(index, "Salicylic Acid", "Salicylic Acid", true);
  indexIngredientIdentity(index, "2-hydroxybenzoic acid", "Salicylic Acid", true);
  return index;
}

test("ingredient identity normalization preserves exact matching semantics", () => {
  assert.equal(normalizeIngredientMatchName("  Niacinamide  "), "niacinamide");
  assert.equal(normalizeIngredientMatchName("Ａｑｕａ"), "aqua");
  assert.equal(normalizeIngredientMatchName("Glyceryl   Caprylate"), "glyceryl caprylate");
  assert.equal(normalizeIngredientMatchName(null), "");
});

test("extracted index matches exact canonical INCI names", () => {
  const index = testIndex();
  for (const name of ["Niacinamide", "Glycerin", "Hyaluronic Acid", "Sodium Hyaluronate", "Salicylic Acid"]) {
    const result = matchIndexedIngredient(index, name);
    assert.equal(result.status, "matched_canonical", name);
    assert.equal(result.matchedCanonicalName, name, name);
  }
});

test("extracted index matches only explicitly indexed aliases", () => {
  const index = testIndex();
  for (const [alias, canonical] of [
    ["Nicotinamide", "Niacinamide"],
    ["Glycerol", "Glycerin"],
    ["2-hydroxybenzoic acid", "Salicylic Acid"]
  ]) {
    const result = matchIndexedIngredient(index, alias);
    assert.equal(result.status, "matched_alias", alias);
    assert.equal(result.matchedCanonicalName, canonical, alias);
  }

  assert.equal(matchIndexedIngredient(index, "Niacin").status, "unmatched");
  assert.equal(matchIndexedIngredient(index, "Nicotinic Acid").status, "unmatched");
  assert.equal(matchIndexedIngredient(index, "Sodium Salicylate").status, "unmatched");
  assert.equal(matchIndexedIngredient(index, "Acetylsalicylic Acid").status, "unmatched");
  assert.equal(matchIndexedIngredient(index, "Nicotinamid").status, "unmatched");
});

test("extracted index preserves collision ambiguity instead of guessing", () => {
  const index = testIndex();
  indexIngredientIdentity(index, "Shared Name", "Ingredient A", true);
  indexIngredientIdentity(index, "Shared Name", "Ingredient B", true);

  const result = matchIndexedIngredient(index, "Shared Name");
  assert.equal(result.status, "ambiguous");
  assert.equal(result.suppliedName, "Shared Name");
  assert.equal(result.normalizedValue, "shared name");
  assert.equal(result.matchedCanonicalName, null);

  const separate = matchIndexedIngredient(index, "Hyaluronic Acid");
  const salt = matchIndexedIngredient(index, "Sodium Hyaluronate");
  assert.equal(separate.status, "matched_canonical");
  assert.equal(salt.status, "matched_canonical");
  assert.notEqual(separate.matchedCanonicalName, salt.matchedCanonicalName);
});

test("extracted matching preserves empty, malformed, and unresolved statuses", () => {
  const index = testIndex();
  assert.equal(matchIndexedIngredient(index, "").status, "empty");
  assert.equal(matchIndexedIngredient(index, "  ").status, "empty");
  assert.equal(matchIndexedIngredient(index, "Retinol (").status, "malformed");
  assert.equal(matchIndexedIngredient(index, "???").status, "malformed");
  assert.equal(matchIndexedIngredient(index, "Unknown Extract").status, "unmatched");

  assert.equal(malformedIngredientSegment("Retinol ("), true);
  assert.equal(malformedIngredientSegment("Glycerin"), false);

  const result = matchIndexedIngredient(index, "  Mystery Extract  ");
  assert.equal(result.suppliedName, "  Mystery Extract  ");
  assert.equal(result.normalizedValue, "mystery extract");
  assert.equal(result.status, "unmatched");
  assert.equal(result.matchedCanonicalName, null);
});

test("extracted index preserves the reference_unverified status", () => {
  const index = createExactIngredientIndex();
  indexIngredientIdentity(index, "CI 77019", "CI 77019", false);

  const result = matchIndexedIngredient(index, "CI 77019");
  assert.equal(result.status, "reference_unverified");
  assert.equal(result.matchedCanonicalName, null);
});

test("matchIngredientName compatibility adapter delegates to the extracted module", async () => {
  const source = await readFile(new URL("../ingredient-connections.js", import.meta.url), "utf8");
  assert.match(source, /matchIndexedIngredient,\s*\n\s*normalizeIngredientMatchName as normalizeIdentityName/);
  assert.match(source, /function matchIngredientName\(value\) \{\s*return matchIndexedIngredient\(exactIngredientMatches, value\);\s*\}/);

  for (const [input, status, canonical] of [
    ["Niacinamide", "matched_canonical", "Niacinamide"],
    ["Nicotinamide", "matched_alias", "Niacinamide"],
    ["Shared Name", "unmatched", null],
    ["Unknown Extract", "unmatched", null],
    ["CI 77019", "reference_unverified", null]
  ]) {
    const result = oldIdentityAPI.matchIngredientName(input);
    assert.equal(result.status, status, input);
    assert.equal(result.matchedCanonicalName, canonical, input);
  }
});

test("extracted identity foundation is in parity with the complete current ingredient data", () => {
  const index = createExactIngredientIndex();
  const inputs = new Set();

  for (const [, reference] of oldIdentityAPI.ingredientKnowledge) {
    const established = reference.researchStatus === "official-function-reference";
    indexIngredientIdentity(index, reference.inciName, reference.inciName, established);
    inputs.add(reference.inciName);
    inputs.add(`  ${reference.inciName}  `);
    if (established) {
      for (const alias of reference.synonyms || []) {
        indexIngredientIdentity(index, alias, reference.inciName, true);
        inputs.add(alias);
      }
    }
  }

  for (const record of oldIdentityAPI.ingredientLibraryData.records) {
    const verifiedSourceIds = new Set(record.sources
      .filter(source => source.verificationStatus === "verified")
      .map(source => source.id));
    const hasVerifiedSources = item => Array.isArray(item.sourceIds) &&
      item.sourceIds.length > 0 &&
      item.sourceIds.every(id => verifiedSourceIds.has(id));
    const established = ["verified", "partially-verified"].includes(record.verificationStatus) &&
      record.id === `inci:${normalizeIngredientMatchName(record.inciName)}` &&
      record.identityNotes.some(note =>
        hasVerifiedSources(note) &&
        normalizeIngredientMatchName(note.text).includes(normalizeIngredientMatchName(record.inciName))
      );

    indexIngredientIdentity(index, record.inciName, record.inciName, established);
    inputs.add(record.inciName);
    inputs.add(`  ${record.inciName}  `);
    for (const alternative of record.alternativeNames || []) {
      if (established && hasVerifiedSources(alternative)) {
        indexIngredientIdentity(index, alternative.name, record.inciName, true);
        inputs.add(alternative.name);
      }
    }
  }

  for (const input of [
    "",
    "   ",
    "???",
    "Retinol (",
    "Unknown Extract",
    "Niacin",
    "Nicotinic Acid",
    "Sodium Salicylate",
    "Acetylsalicylic Acid",
    "CI 77019",
    "Ａｑｕａ",
    "glycerin\n"
  ]) inputs.add(input);

  for (const input of inputs) {
    const oldResult = oldIdentityAPI.matchIngredientName(input);
    const newResult = matchIndexedIngredient(index, input);
    assert.equal(newResult.status, oldResult.status, `status: ${JSON.stringify(input)}`);
    assert.equal(newResult.suppliedName, oldResult.suppliedName, `supplied: ${JSON.stringify(input)}`);
    assert.equal(newResult.normalizedValue, oldResult.normalizedValue, `normalized: ${JSON.stringify(input)}`);
    assert.equal(newResult.matchedCanonicalName, oldResult.matchedCanonicalName,
      `canonical: ${JSON.stringify(input)}`);
  }

  indexIngredientIdentity(index, "Shared Name", "Ingredient A", true);
  indexIngredientIdentity(index, "Shared Name", "Ingredient B", true);
  assert.equal(matchIndexedIngredient(index, "Shared Name").status, "ambiguous");
});
