import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import "../ingredient-identity.js";
import "../ingredient-connections.js";

const identityAPI = globalThis.BeautyChemistryIngredientIdentity;
const runnableIngredientScript = source => source.replace(
  /import \{[\s\S]*?\} from "\.\/ingredient-identity\.js";/,
  "const { createExactIngredientIndex, indexIngredientIdentity: indexIdentity, malformedIngredientSegment: isMalformedIngredientSegment, matchIndexedIngredient, normalizeIngredientMatchName: normalizeIdentityName } = window.BeautyChemistryIngredientIdentity;"
);
const { deriveFormulaDNA, compareFormulaDNA, compareFormulaDNAGroup } = globalThis.BeautyChemistryIngredients;
const derive = (ingredients, extra = {}) => deriveFormulaDNA({ ingredients, ...extra });
const names = entries => entries.map(entry => entry.canonicalName);

test("group comparison builds a resolved identity matrix for two or three lists without changing the two-list API", () => {
  const a = derive("Aqua, Unknown; Water; Aqua; Glycerin; ???");
  const b = derive("Glycerol; Retinol");
  const c = derive("Water; Salicylic Acid; Water; Unknown");
  const before = JSON.stringify([a, b, c]);
  const group = compareFormulaDNAGroup([a, b, c]);
  assert.deepEqual(group.comparisonAB, compareFormulaDNA(a, b));
  assert.deepEqual(group.matrix, [
    { canonicalName: "Aqua", segmentIndicesByProduct: [[2, 3], null, [0, 2]] },
    { canonicalName: "Glycerin", segmentIndicesByProduct: [[4], [0], null] },
    { canonicalName: "Retinol", segmentIndicesByProduct: [null, [1], null] },
    { canonicalName: "Salicylic Acid", segmentIndicesByProduct: [null, null, [1]] }
  ]);
  assert.equal(group.products[0].ambiguousEntries.length, 2);
  assert.equal(group.products[0].unresolvedEntries.length, 1);
  assert.equal(group.products[2].unresolvedEntries.length, 1);
  assert.equal(group.products[2].coverage.uniqueResolvedIdentities, 2);
  assert.equal(group.products[2].coverage.resolvedOccurrences, 3);
  assert.deepEqual(compareFormulaDNAGroup([a, b]).comparisonAB, compareFormulaDNA(a, b));
  assert.deepEqual(compareFormulaDNAGroup([a, b, c]), compareFormulaDNAGroup([a, b, c]));
  group.products[2].fingerprint.originalText = "Changed";
  assert.equal(JSON.stringify([a, b, c]), before);
  assert.throws(() => compareFormulaDNAGroup([a]), /two or three/);
  assert.throws(() => compareFormulaDNAGroup([a, b, c, a]), /two or three/);
  assert.throws(() => compareFormulaDNAGroup([a, b, { ...c, referenceDataVersion: "other" }]), /matching method and reference-data versions/);
});

test("group comparison handles identical, disjoint and empty lists without inventing identities", () => {
  const same = compareFormulaDNAGroup([derive("Aqua"), derive("Water"), derive("Aqua; Aqua")]);
  assert.deepEqual(same.matrix, [{ canonicalName: "Aqua", segmentIndicesByProduct: [[0], [0], [0, 1]] }]);
  const different = compareFormulaDNAGroup([derive("Aqua"), derive("Retinol"), derive("")]);
  assert.deepEqual(different.matrix, [
    { canonicalName: "Aqua", segmentIndicesByProduct: [[0], null, null] },
    { canonicalName: "Retinol", segmentIndicesByProduct: [null, [0], null] }
  ]);
  assert.equal(different.products[2].coverage.totalEntries, 0);
  assert.deepEqual(compareFormulaDNAGroup([derive(""), derive("???"), derive("Unknown")]).matrix, []);
});

test("comparison groups identical lists and counts aliases and duplicates only once", () => {
  const a = derive("Aqua; Glycerin; Niacinamide; Aqua; Glycerol");
  const b = derive("Water; Glycerol; Nicotinamide");
  const result = compareFormulaDNA(a, b);
  assert.deepEqual(names(result.shared), ["Aqua", "Glycerin", "Niacinamide"]);
  assert.deepEqual(result.shared[0].formulaAIndices, [0, 3]);
  assert.deepEqual(result.shared[0].formulaBIndices, [0]);
  assert.deepEqual(result.shared[1].formulaAIndices, [1, 4]);
  assert.deepEqual(result.onlyInA, []);
  assert.deepEqual(result.onlyInB, []);
  assert.deepEqual(result.formulaA.coverage, {
    totalEntries: 5, resolvedOccurrences: 5, uniqueResolvedIdentities: 3, unresolvedEntries: 0, ambiguousEntries: 0
  });
  assert.equal(result.similarity.label, "Similarity of resolved recorded ingredient names");
  assert.equal(result.similarity.percentage, 100);
  assert.equal(result.similarity.sharedUniqueIdentities, 3);
  assert.equal(result.similarity.unionUniqueIdentities, 3);
  assert.match(result.similarity.limitation, /not overall formula similarity/);
  assert.equal(compareFormulaDNA(a, a).similarity.percentage, 100);
});

test("comparison handles disjoint and partially overlapping identities regardless of order", () => {
  const a = derive("Aqua; Glycerin; Niacinamide");
  const b = derive("Retinol; Glycerol; Aqua; Salicylic Acid");
  const result = compareFormulaDNA(a, b);
  assert.deepEqual(names(result.shared), ["Aqua", "Glycerin"]);
  assert.deepEqual(result.shared.map(entry => entry.formulaBIndices), [[2], [1]]);
  assert.deepEqual(names(result.onlyInA), ["Niacinamide"]);
  assert.deepEqual(names(result.onlyInB), ["Retinol", "Salicylic Acid"]);
  assert.equal(result.similarity.sharedUniqueIdentities, 2);
  assert.equal(result.similarity.unionUniqueIdentities, 5);
  assert.equal(result.similarity.percentage, 40);
  assert.match(result.limitation, /not resolved in the other list/);
  const reordered = compareFormulaDNA(derive("Aqua; Glycerin"), derive("Glycerin; Aqua"));
  assert.equal(reordered.similarity.percentage, 100);
  assert.deepEqual(reordered.formulaB.fingerprint.segments.map(entry => entry.rawText), ["Glycerin", " Aqua"]);
  const disjoint = compareFormulaDNA(derive("Aqua"), derive("Retinol"));
  assert.deepEqual(disjoint.shared, []);
  assert.deepEqual(names(disjoint.onlyInA), ["Aqua"]);
  assert.deepEqual(names(disjoint.onlyInB), ["Retinol"]);
  assert.equal(disjoint.similarity.percentage, 0);
});

test("ambiguous identity matches are not compared as resolved identities", async () => {
  const script = (await readFile(new URL("../ingredient-connections.js", import.meta.url), "utf8"))
    .replace('"Aqua": ["31959", ["SOLVENT"], ["water"]]', '"Aqua": ["31959", ["SOLVENT"], ["water", "Nicotinamide"]]');
  const window = { BeautyChemistryIngredientIdentity: identityAPI };
  runInNewContext(runnableIngredientScript(script), { window, Object, Map, Set, String });
  const { deriveFormulaDNA: fixtureDerive, compareFormulaDNA: fixtureCompare } = window.BeautyChemistryIngredients;
  const result = fixtureCompare(fixtureDerive({ ingredients: "Nicotinamide; Aqua" }), fixtureDerive({ ingredients: "Niacinamide; Aqua" }));
  assert.equal(result.formulaA.ambiguousEntries[0].matchingStatus, "ambiguous");
  assert.equal(result.formulaA.ambiguousEntries[0].matchedCanonicalName, null);
  assert.equal(result.shared.length, 1);
  assert.equal(result.shared[0].canonicalName, "Aqua");
  assert.equal(result.onlyInB[0].canonicalName, "Niacinamide");
  assert.equal(result.similarity.percentage, 50);
});

test("Formula DNA characterisation keeps resolved, ambiguous and unresolved entries distinct", async () => {
  const script = (await readFile(new URL("../ingredient-connections.js", import.meta.url), "utf8"))
    .replace('"Aqua": ["31959", ["SOLVENT"], ["water"]]', '"Aqua": ["31959", ["SOLVENT"], ["water", "Nicotinamide"]]');
  const window = { BeautyChemistryIngredientIdentity: identityAPI };
  runInNewContext(runnableIngredientScript(script), { window, Object, Map, Set, String });
  const deriveFormulaDNA = window.BeautyChemistryIngredients.deriveFormulaDNA;
  const text = "  Aqua; Nicotinamide; Mystery Extract  ";
  const dna = deriveFormulaDNA({ ingredients: text, ingredientStatus: "unverified" });

  assert.equal(dna.originalText, text);
  assert.deepEqual(Array.from(dna.segments, segment => segment.rawText), [
    "  Aqua",
    " Nicotinamide",
    " Mystery Extract  "
  ]);
  assert.deepEqual(Array.from(dna.segments, segment => segment.matchingStatus), [
    "matched_canonical",
    "ambiguous",
    "unmatched"
  ]);
  assert.equal(dna.segments[0].matchedCanonicalName, "Aqua");
  assert.equal(dna.segments[1].matchedCanonicalName, null);
  assert.equal(dna.segments[2].matchedCanonicalName, null);
  assert.equal(dna.segments[0].parsingStatus, "parsed");
  assert.equal(dna.segments[1].parsingStatus, "ambiguous");
  assert.equal(dna.segments[2].parsingStatus, "parsed");
  assert.equal(dna.segments[2].duplicateRelationship.status, "none");
  assert.equal(dna.segments[2].duplicateRelationship.duplicateOf, null);
});

test("unresolved, ambiguous, malformed and uncertain duplicates remain separate and traceable", () => {
  const a = derive("Aqua, Unknown; Water; Aqua; Unknown; Unknown; ???; CI 77019;");
  const b = derive("Aqua; Unknown; ???");
  const result = compareFormulaDNA(a, b);
  assert.deepEqual(names(result.shared), ["Aqua"]);
  assert.deepEqual(result.shared[0].formulaAIndices, [2, 3]);
  assert.equal(result.formulaA.fingerprint.segments[2].duplicateRelationship.status, "uncertain");
  assert.equal(result.formulaA.fingerprint.segments[3].duplicateRelationship.status, "confirmed_identity");
  assert.deepEqual(result.formulaA.ambiguousEntries.map(entry => entry.index), [0, 1]);
  assert.deepEqual(result.formulaA.unresolvedEntries.map(entry => entry.index), [4, 5, 6, 7, 8]);
  assert.equal(result.formulaA.unresolvedEntries[0].duplicateRelationship.status, "uncertain");
  assert.equal(result.formulaA.unresolvedEntries[2].parsingStatus, "malformed");
  assert.equal(result.formulaA.unresolvedEntries[3].matchingStatus, "reference_unverified");
  assert.equal(result.formulaA.unresolvedEntries[4].parsingStatus, "empty_segment");
  assert.deepEqual(result.formulaA.coverage, {
    totalEntries: 9, resolvedOccurrences: 2, uniqueResolvedIdentities: 1, unresolvedEntries: 5, ambiguousEntries: 2
  });
  assert.deepEqual(result.formulaB.unresolvedEntries.map(entry => entry.index), [1, 2]);
  assert.equal(result.similarity.percentage, 100);
  assert.match(result.similarity.limitation, /unresolved and ambiguous/);
});

test("empty lists and lists without resolved identities suppress similarity", () => {
  for (const [a, b] of [["", ""], ["Aqua", ""], ["Unknown; ???", "Aqua"], ["Aqua, Unknown", "Aqua"]]) {
    const result = compareFormulaDNA(derive(a), derive(b));
    assert.equal(result.similarity, null);
    assert.deepEqual(result.shared, []);
  }
  const result = compareFormulaDNA(derive(""), derive("Aqua"));
  assert.deepEqual(names(result.onlyInB), ["Aqua"]);
  assert.equal(result.formulaA.coverage.totalEntries, 0);
});

test("comparison preserves incomplete provenance, input data, versions and deterministic output", () => {
  const a = derive("Aqua; Glycerin", {
    ingredientStatus: "incomplete",
    ingredientCapture: { extractionMethod: "ai_vision", originalExtractedText: "Aqua", correctedText: "Aqua" }
  });
  const b = derive("Water; Unknown", { ingredientStatus: "unverified", ingredientSource: "Sample source" });
  const before = JSON.stringify([a, b]);
  const result = compareFormulaDNA(a, b);
  assert.equal(JSON.stringify(result), JSON.stringify(compareFormulaDNA(a, b)));
  assert.equal(JSON.stringify([a, b]), before);
  assert.equal(result.formulaA.fingerprint.originalText, "Aqua; Glycerin");
  assert.equal(result.formulaA.fingerprint.provenance.ingredientStatus, "incomplete");
  assert.equal(result.formulaA.fingerprint.completenessStatus, "not_assessed");
  assert.equal(result.formulaA.fingerprint.captureApplicability, "stale");
  assert.equal(result.formulaB.fingerprint.provenance.ingredientSource, "Sample source");
  assert.equal(result.formulaA.fingerprint.referenceDataVersion, a.referenceDataVersion);
  result.formulaA.fingerprint.provenance.ingredientCapture.correctedText = "Changed";
  result.shared[0].formulaAIndices.push(99);
  assert.equal(JSON.stringify([a, b]), before);
  assert.throws(() => compareFormulaDNA(a, { ...b, methodVersion: "other" }), /matching method and reference-data versions/);
  assert.throws(() => compareFormulaDNA(a, { ...b, referenceDataVersion: "other" }), /matching method and reference-data versions/);
  assert.throws(() => compareFormulaDNA(a, null), /two derived Formula DNA representations/);
});
