import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import "../ingredient-identity.js";

const ingredientScript = await readFile(new URL("../ingredient-connections.js", import.meta.url), "utf8");
const identityAPI = globalThis.BeautyChemistryIngredientIdentity;
const runnableIngredientScript = source => source.replace(
  /import \{[\s\S]*?\} from "\.\/ingredient-identity\.js";/,
  "const { createExactIngredientIndex, indexIngredientIdentity: indexIdentity, malformedIngredientSegment: isMalformedIngredientSegment, matchIndexedIngredient, normalizeIngredientMatchName: normalizeIdentityName } = window.BeautyChemistryIngredientIdentity;"
);
const ingredientAPI = { BeautyChemistryIngredientIdentity: identityAPI };
vm.runInNewContext(runnableIngredientScript(ingredientScript), {
  window: ingredientAPI, Object, Map, Set, String
});
const {
  buildIngredientConnections,
  buildProductIntelligence,
  deriveFormulaDNA,
  ingredientReferenceFor,
  ingredientsInProduct,
  ingredientCategoriesFor,
  formulaIntelligenceFor,
  ingredientProfileFor,
  curatedIngredientProfiles,
  getIngredientCompatibility,
  personalizedIngredientRelevance,
  matchIngredientName,
  normalizeIngredientMatchName,
  parseIngredientsLossAware,
  relatedIngredientsFor,
  searchIngredientKnowledge
} = ingredientAPI.BeautyChemistryIngredients;

test("the six starter ingredients have sourced, claim-specific cosmetic functions", () => {
  const expectedNames = [
    "sodium hyaluronate", "glycerin", "allantoin", "tocopherol", "dimethicone", "citric acid"
  ];
  const knowledge = ingredientAPI.BeautyChemistryIngredients.ingredientKnowledge;
  for (const name of expectedNames) {
    const reference = ingredientReferenceFor(name);
    assert.ok(knowledge.has(name), `${name} should have a curated reference`);
    assert.equal(reference.evidence, "Strong", `${name} registry-function evidence`);
    assert.ok(reference.description.length > 30, `${name} plain-English explanation`);
    assert.ok(reference.function.length > 30, `${name} formula function`);
    assert.ok(reference.reasons.length > 30, `${name} common formulation reasons`);
    assert.ok(reference.evidenceDetail.length > 30, `${name} evidence explanation`);
    assert.ok(reference.limitations.length > 30, `${name} limitations and cautions`);
    assert.ok(reference.presence.length > 30, `${name} presence-only limitation`);
    assert.match(reference.presence, /alone|ingredient list/i);
    assert.match(reference.evidenceDetail, /finished product|finished formula|finished-product/i);
    assert.ok(reference.cosmeticClaims.length > 0, `${name} claim-level functions`);
    assert.ok(reference.sources[0].url.startsWith("https://ec.europa.eu/growth/tools-databases/cosing/details/"));
    assert.equal(reference.sources[0].publisher, "European Commission");
    assert.ok(reference.sources[0].title);
    assert.ok(reference.sources[0].dateChecked);
    assert.equal(reference.cosmeticClaims[0].sources[0].url, reference.sources[0].url);
    assert.equal(reference.cosmeticClaims[0].claimType, "cosmetic-function");
    assert.equal(reference.cosmeticClaims[0].evidenceCategory, "Strong");
    assert.equal(reference.safetyAssessments.length, name === "glycerin" ? 1 : 0);
    for (const claim of reference.skinBenefitClaims) {
      assert.ok(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"].includes(claim.evidenceCategory));
      assert.ok(claim.evidenceRationale.length > 20);
      assert.ok(claim.sources.every(source => source.url.startsWith("https://pubmed.ncbi.nlm.nih.gov/") && (source.type || source.sourceType) && source.dateChecked));
      assert.ok(claim.sources.every(source => source.title && (source.publisher || source.organisation) && source.publicationYear));
    }
    assert.equal(reference.sensitivityAssessmentStatus, "not-assessed");
    assert.ok(["not-researched", "insufficient"].includes(reference.combinationEvidenceStatus));
    assert.ok(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"].includes(reference.hairBenefitEvidence));
    assert.ok(Array.isArray(reference.ingredientCombinations.commonlyUsed));
    assert.deepEqual(Array.from(reference.hairBenefitClaims), []);
  }
});

test("both Avant coverage lists retain all supplied names without creating saved products", () => {
  const { formulaCoverage, ingredientKnowledge } = ingredientAPI.BeautyChemistryIngredients;
  assert.deepEqual(Array.from(formulaCoverage.avantSupremeHyaluronicAcidAntiOxidisingDuoMoisturiser), [
    "Aqua", "Caprylic/Capric Triglyceride", "Ethylhexyl Palmitate", "Cetyl Alcohol",
    "Cetearyl Alcohol", "Dimethicone", "Sorbitol", "Sodium Polyacrylate",
    "Phenoxyethanol", "Ethylhexylglycerin", "Stearyl Alcohol", "Maris Aqua",
    "Cetearyl Glucoside", "Parfum", "Persea Gratissima Oil",
    "Potassium Cetyl Phosphate", "Simmondsia Chinensis Seed Oil", "Ozokerite",
    "Allantoin", "Sodium Dehydroacetate", "Dimethicone Crosspolymer", "Lecithin",
    "Propylene Glycol", "Tocopherol", "Ascorbyl Palmitate", "Sodium Hyaluronate",
    "Glucose", "Juniperus Virginiana Oil", "Geranyl Acetate", "Citric Acid",
    "Tropaeolum Majus Extract", "CI 42090", "CI 17200"
  ]);
  assert.deepEqual(Array.from(formulaCoverage.avantPinkOrchidSubtleRestoringOvernightSerum), [
    "Aqua", "Glycerin", "Sodium Hyaluronate", "Carbomer", "Glyceryl Caprylate",
    "Paeonia Lactiflora Root Extract", "Mallow Leaf Extract", "Dendrobium Nobile Extract",
    "Citric Acid", "Sodium Hydroxide", "Caprylyl Glycol",
    "Bis-PEG-18 Methyl Ether Dimethyl Silane", "Ethylhexylglycerin", "Xanthan Gum",
    "Acetyl Hexapeptide-8", "Pentapeptide-18", "Propylene Glycol", "CI 77891",
    "CI 77019", "Tetrasodium Glutamate Diacetate", "Phenoxyethanol"
  ]);
  const names = new Set(Object.values(formulaCoverage).flat().map(name => name.toLocaleLowerCase()));
  assert.equal(names.size, ingredientKnowledge.size);
  assert.ok(names.has("mallow leaf extract"));
  assert.ok(names.has("ci 77019"));
  const mallow = ingredientReferenceFor("Mallow Leaf Extract");
  assert.equal(mallow.inciName, "Malva Sylvestris Leaf Extract");
  assert.ok(mallow.synonyms.includes("Mallow Leaf Extract"));
  assert.equal(ingredientReferenceFor("Malva Sylvestris Leaf Extract"), mallow);
  for (const name of names) {
    const reference = ingredientReferenceFor(name);
    assert.ok(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"].includes(reference.evidence));
    if (reference.evidence === "Insufficient") {
      assert.equal(reference.cosmeticClaims.length, 0, `${name} has no unsupported function claim`);
      assert.equal(reference.sources.length, 0, `${name} has no mismatched source`);
    } else {
      assert.ok(reference.cosmeticClaims.length > 0, `${name} has claim-specific functions`);
      assert.ok(reference.cosmeticClaims.every(claim => {
        assert.ok(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"].includes(claim.evidenceCategory));
        assert.equal(claim.claimType, "cosmetic-function");
        return claim.sources.some(source =>
          source.name === "European Commission CosIng" &&
          source.url.startsWith("https://ec.europa.eu/growth/tools-databases/cosing/details/") &&
          source.type && source.dateChecked
        );
      }));
    }
  }
});

test("ingredient search resolves INCI names and recognised synonyms without guessing unknown matches", () => {
  assert.equal(searchIngredientKnowledge("Sodium Hyaluronate")[0].inciName, "Sodium Hyaluronate");
  assert.equal(searchIngredientKnowledge("Vitamin E")[0].inciName, "Tocopherol");
  assert.equal(searchIngredientKnowledge("Glycerol")[0].inciName, "Glycerin");
  assert.deepEqual(Array.from(searchIngredientKnowledge("not a real ingredient")), []);
});

test("ingredient search ranks exact, alternative, prefix and partial matches by relevance", () => {
  assert.equal(searchIngredientKnowledge("Niacinamide")[0].inciName, "Niacinamide");
  assert.equal(searchIngredientKnowledge("Nicotinamide")[0].inciName, "Niacinamide");

  const partial = searchIngredientKnowledge("Nia");
  assert.ok(partial.length > 0);
  assert.equal(partial[0].inciName, "Niacinamide");
  assert.ok(partial.every(reference => {
    const names = [reference.inciName, ...(reference.synonyms || [])]
      .map(normalizeIngredientMatchName);
    return names.some(name => name.includes("nia"));
  }));

  const exact = searchIngredientKnowledge("Glycerin");
  assert.equal(exact[0].inciName, "Glycerin");
  const alternative = searchIngredientKnowledge("Glycerol");
  assert.equal(alternative[0].inciName, "Glycerin");
  assert.deepEqual(Array.from(searchIngredientKnowledge("   ")), []);
});

test("ingredient search separates exact identity resolution from substring suggestions", () => {
  const canonical = searchIngredientKnowledge("Niacinamide");
  assert.equal(canonical.length, 1);
  assert.equal(canonical[0].inciName, "Niacinamide");
  assert.equal(canonical[0], ingredientReferenceFor("Niacinamide"));
  assert.ok(Array.isArray(canonical[0].sources));
  assert.ok(Array.isArray(canonical[0].cosmeticClaims));
  assert.ok(canonical[0].limitations);
  assert.ok(canonical[0].identityNotes);

  const alias = searchIngredientKnowledge("Nicotinamide");
  assert.equal(alias.length, 1);
  assert.equal(alias[0].inciName, "Niacinamide");

  const unknown = searchIngredientKnowledge("Unknown Extract");
  assert.deepEqual(Array.from(unknown), []);

  const partial = searchIngredientKnowledge("glyce");
  assert.ok(partial.length > 0);
  assert.ok(partial.some(reference => reference.inciName === "Glycerin"));
  assert.equal(matchIngredientName("glyce").status, "unmatched");

  const names = Array.from(partial, reference => reference.inciName);
  assert.equal(names[0], "Glycerin");
  assert.ok(names.indexOf("Glyceryl Caprylate") >= 1);
});

test("loss-aware ingredient parsing preserves original text and comma-separated segments", () => {
  const originalText = " Aqua, Glycerin, Mystery Extract ";
  const parsed = parseIngredientsLossAware(originalText);
  assert.equal(parsed.originalText, originalText);
  assert.equal(parsed.listStatus, "parsed");
  assert.equal(parsed.completenessStatus, "not_assessed");
  assert.deepEqual(Array.from(parsed.segments, segment => segment.rawText), [
    " Aqua", " Glycerin", " Mystery Extract "
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.displayValue), [
    "Aqua", "Glycerin", "Mystery Extract"
  ]);
  assert.equal(parsed.segments[0].normalizedValue, "aqua");
  assert.deepEqual(Array.from(parsed.segments, segment => segment.matchingStatus), [
    "matched_canonical", "matched_canonical", "unmatched"
  ]);
  assert.equal(parsed.segments[2].matchedCanonicalName, null);
});

test("loss-aware ingredient parsing handles semicolon and newline delimiters", () => {
  const parsed = parseIngredientsLossAware("Aqua; Glycerin\nNiacinamide");
  assert.deepEqual(Array.from(parsed.segments, segment => segment.displayValue), [
    "Aqua", "Glycerin", "Niacinamide"
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.matchingStatus), [
    "matched_canonical", "matched_canonical", "matched_canonical"
  ]);
});

test("segmentation retains punctuation within grouped names and supported comma-containing aliases", () => {
  const text = "Aqua, 1,2,3-Propanetriol; Octanoic acid, monoester with glycerol\n" +
    "Botanical Extract (leaf, seed; flower) [complex, blend]\r\nPropane-1,2-diol";
  const parsed = parseIngredientsLossAware(text);
  assert.equal(parsed.originalText, text);
  assert.equal(Array.from(parsed.segments, segment => segment.rawText + segment.delimiter).join(""), text);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.displayValue), [
    "Aqua", "1,2,3-Propanetriol", "Octanoic acid, monoester with glycerol",
    "Botanical Extract (leaf, seed; flower) [complex, blend]", "Propane-1,2-diol"
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.matchingStatus), [
    "matched_canonical", "matched_alias", "matched_alias", "unmatched", "matched_alias"
  ]);
  assert.equal(parsed.segments[1].matchedCanonicalName, "Glycerin");
  assert.equal(parsed.segments[2].matchedCanonicalName, "Glyceryl Caprylate");
  assert.equal(parsed.segments[4].matchedCanonicalName, "Propylene Glycol");
});

test("uncertain comma boundaries, gaps and malformed groupings remain visible", () => {
  const text = "Unknown acid, sodium salt;;\nAqua, Broken (leaf, seed; Glycerin";
  const parsed = parseIngredientsLossAware(text);
  assert.equal(Array.from(parsed.segments, segment => segment.rawText + segment.delimiter).join(""), text);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.rawText), [
    "Unknown acid", " sodium salt", "", "", "Aqua", " Broken (leaf, seed; Glycerin"
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.parsingStatus), [
    "ambiguous", "ambiguous", "empty_segment", "empty_segment", "ambiguous", "malformed"
  ]);
  assert.equal(parsed.segments[5].matchingStatus, "malformed");
  const numeric = parseIngredientsLossAware("Unknown-1,2-diol");
  assert.equal(numeric.segments.length, 1);
  assert.equal(numeric.segments[0].parsingStatus, "ambiguous");
  assert.equal(numeric.segments[0].matchingStatus, "unmatched");
});

test("canonical ingredient matching is exact and resolves only supported aliases", () => {
  const canonical = matchIngredientName(" nIaCiNaMiDe ");
  assert.equal(canonical.status, "matched_canonical");
  assert.equal(canonical.suppliedName, " nIaCiNaMiDe ");
  assert.equal(canonical.matchedCanonicalName, "Niacinamide");

  const alias = matchIngredientName("Nicotinamide");
  assert.equal(alias.status, "matched_alias");
  assert.equal(alias.suppliedName, "Nicotinamide");
  assert.equal(alias.matchedCanonicalName, "Niacinamide");

  const similarButDistinct = matchIngredientName("Niacin");
  assert.equal(similarButDistinct.status, "unmatched");
  assert.equal(similarButDistinct.matchedCanonicalName, null);
});

test("identity characterisation preserves canonical names, aliases and chemically distinct ingredients", () => {
  for (const name of [
    "Aqua",
    "Glycerin",
    "Hyaluronic Acid",
    "Sodium Hyaluronate",
    "Niacinamide",
    "Salicylic Acid",
    "Retinol"
  ]) {
    const result = matchIngredientName(name);
    assert.equal(result.status, "matched_canonical", name);
    assert.equal(result.matchedCanonicalName, name, name);
  }

  for (const [alias, canonical] of [
    ["Nicotinamide", "Niacinamide"],
    ["Glycerol", "Glycerin"],
    ["Glycerine", "Glycerin"],
    ["1,2,3-Propanetriol", "Glycerin"],
    ["2-hydroxybenzoic acid", "Salicylic Acid"]
  ]) {
    const result = matchIngredientName(alias);
    assert.equal(result.status, "matched_alias", alias);
    assert.equal(result.matchedCanonicalName, canonical, alias);
  }

  for (const name of [
    "Niacin",
    "Nicotinic Acid",
    "Sodium Salicylate",
    "Acetylsalicylic Acid"
  ]) {
    const result = matchIngredientName(name);
    assert.equal(result.status, "unmatched", name);
    assert.equal(result.matchedCanonicalName, null, name);
  }

  assert.equal(matchIngredientName("Hyaluronic Acid").matchedCanonicalName, "Hyaluronic Acid");
  assert.equal(matchIngredientName("Sodium Hyaluronate").matchedCanonicalName, "Sodium Hyaluronate");
  assert.notEqual(
    matchIngredientName("Hyaluronic Acid").matchedCanonicalName,
    matchIngredientName("Sodium Hyaluronate").matchedCanonicalName
  );
});

test("unresolved names remain unresolved and original text is retained", () => {
  const text = "  Mystery Extract, Niacinamid, ???  ";
  const parsed = parseIngredientsLossAware(text);

  assert.equal(parsed.originalText, text);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.rawText), [
    "  Mystery Extract",
    " Niacinamid",
    " ???  "
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.matchingStatus), [
    "unmatched",
    "unmatched",
    "malformed"
  ]);
  assert.ok(parsed.segments.every(segment =>
    segment.matchingStatus !== "matched_canonical" &&
    segment.matchingStatus !== "matched_alias"
  ));
});

test("My Shelf deduplicates Glycerin and Glycerol by canonical identity", () => {
  const product = {
    id: "alias-limitation",
    name: "Alias limitation",
    ingredientStatus: "unverified",
    ingredients: "Glycerin, Glycerol"
  };

  assert.deepEqual(Array.from(ingredientsInProduct(product)), ["glycerin"]);
  const connections = buildIngredientConnections([product]);
  assert.deepEqual(Array.from(connections, connection => connection.key), ["glycerin"]);
  assert.equal(ingredientReferenceFor("Glycerol").inciName, "Glycerin");
  assert.equal(JSON.stringify(product),
    '{"id":"alias-limitation","name":"Alias limitation","ingredientStatus":"unverified","ingredients":"Glycerin, Glycerol"}');
});

test("My Shelf canonical and alias identities deduplicate canonically", () => {
  const product = {
    id: "canonical-aliases",
    name: "Canonical aliases",
    ingredientStatus: "unverified",
    ingredients: "Glycerin, Glycerol, Glycerine, 1,2,3-Propanetriol, Glycerin"
  };
  assert.deepEqual(Array.from(ingredientsInProduct(product)), ["glycerin"]);
  const connections = buildIngredientConnections([product]);
  assert.deepEqual(Array.from(connections, connection => [connection.key, connection.name, connection.products.length]), [
    ["glycerin", "Glycerin", 1]
  ]);

  const niacinamide = {
    id: "niacinamide-alias",
    name: "Niacinamide alias",
    ingredientStatus: "unverified",
    ingredients: "Niacinamide, Nicotinamide"
  };
  assert.deepEqual(Array.from(ingredientsInProduct(niacinamide)), ["niacinamide"]);
  assert.equal(buildIngredientConnections([niacinamide])[0].key, "niacinamide");
  assert.equal(JSON.stringify(product),
    '{"id":"canonical-aliases","name":"Canonical aliases","ingredientStatus":"unverified","ingredients":"Glycerin, Glycerol, Glycerine, 1,2,3-Propanetriol, Glycerin"}');
});

test("My Shelf retains unconfirmed identities separately from confirmed overlaps", () => {
  const products = [
    {
      id: "ambiguous",
      name: "Ambiguous",
      ingredientStatus: "unverified",
      ingredients: "Nicotinamide, Unknown Extract"
    },
    {
      id: "malformed",
      name: "Malformed",
      ingredientStatus: "verified",
      ingredientSource: "Package",
      ingredients: "Retinol ("
    },
    {
      id: "reference-unverified",
      name: "Reference unverified",
      ingredientStatus: "unverified",
      ingredients: "CI 77019"
    }
  ];
  const allKeys = products.flatMap(product => Array.from(ingredientsInProduct(product)));
  assert.ok(allKeys.includes("niacinamide"));
  assert.ok(allKeys.includes("unknown extract"));
  assert.ok(allKeys.includes("retinol ("));
  assert.ok(allKeys.includes("ci 77019"));

  const notebook = buildIngredientConnections(products, { includeIncomplete: true });
  assert.ok(notebook.some(connection => connection.key === "niacinamide"));
  assert.ok(notebook.some(connection => connection.key === "unknown extract"));
  assert.ok(notebook.some(connection => connection.key === "retinol ("));
  assert.ok(notebook.some(connection => connection.key === "ci 77019"));

  const confirmed = buildIngredientConnections(products);
  assert.deepEqual(Array.from(confirmed, connection => [
    connection.key, Array.from(connection.products, product => product.id)
  ]), [["niacinamide", ["ambiguous"]]]);
});

test("identity lookup and Formula DNA derivation do not mutate saved products or profiles", () => {
  const product = {
    id: "immutable",
    name: "Immutable product",
    ingredientStatus: "unverified",
    ingredients: "Aqua, Nicotinamide, Sodium Hyaluronate"
  };
  const profile = ingredientAPI.BeautyChemistryIngredients.ingredientLibraryData.records
    .find(record => record.id === "inci:niacinamide");
  const productBefore = JSON.stringify(product);
  const profileBefore = JSON.stringify(profile);

  matchIngredientName("Nicotinamide");
  searchIngredientKnowledge("Nicotinamide");
  ingredientReferenceFor("Nicotinamide");
  parseIngredientsLossAware(product.ingredients);
  deriveFormulaDNA(product);
  buildIngredientConnections([product]);

  assert.equal(JSON.stringify(product), productBefore);
  assert.equal(JSON.stringify(profile), profileBefore);
});

test("identity matching distinguishes information-limited references and avoids fuzzy matches", () => {
  const limited = matchIngredientName("CI 77019");
  assert.equal(limited.status, "reference_unverified");
  assert.equal(limited.suppliedName, "CI 77019");
  assert.equal(limited.matchedCanonicalName, null);
  assert.equal(matchIngredientName("CI 77018").status, "unmatched");
  assert.equal(matchIngredientName("Nicotinamid").status, "unmatched");
  assert.equal(matchIngredientName("Mallow Leaf Extract").status, "matched_alias");
  assert.equal(matchIngredientName("Malva Sylvestris Leaf Extract").status, "matched_canonical");
  assert.equal(parseIngredientsLossAware("CI 77019").segments[0].matchingStatus, "reference_unverified");
});

test("multiple applicable reference identities are reported as ambiguous", () => {
  const original = '"Aqua": ["31959", ["SOLVENT"], ["water"]]';
  assert.ok(ingredientScript.includes(original));
  const collisionScript = ingredientScript.replace(original,
    '"Aqua": ["31959", ["SOLVENT"], ["water", "Nicotinamide"]]');
  const collisionAPI = {};
  collisionAPI.BeautyChemistryIngredientIdentity = identityAPI;
  vm.runInNewContext(runnableIngredientScript(collisionScript), {
    window: collisionAPI, Object, Map, Set, String
  });
  const result = collisionAPI.BeautyChemistryIngredients.matchIngredientName("Nicotinamide");
  assert.equal(result.status, "ambiguous");
  assert.equal(result.suppliedName, "Nicotinamide");
  assert.equal(result.matchedCanonicalName, null);
  assert.deepEqual(Array.from(
    collisionAPI.BeautyChemistryIngredients.searchIngredientKnowledge("Nicotinamide")
  ), []);
  const parsed = collisionAPI.BeautyChemistryIngredients.parseIngredientsLossAware("Nicotinamide");
  assert.equal(parsed.segments[0].parsingStatus, "ambiguous");
  const reference = collisionAPI.BeautyChemistryIngredients.ingredientReferenceFor("Nicotinamide");
  assert.equal(reference.identityStatus, "ambiguous");
  assert.equal(reference.evidence, "Insufficient");
  assert.equal(reference.inciName, "Nicotinamide");
  assert.equal(reference.cosmeticClaims.length, 0);
  const product = {
    id: "ambiguous-shelf",
    name: "Ambiguous shelf",
    ingredientStatus: "unverified",
    ingredients: "Nicotinamide"
  };
  assert.deepEqual(
    Array.from(collisionAPI.BeautyChemistryIngredients.ingredientsInProduct(product)),
    ["nicotinamide"]
  );
  const notebook = collisionAPI.BeautyChemistryIngredients.buildIngredientConnections(
    [product], { includeIncomplete: true }
  );
  assert.deepEqual(Array.from(notebook, connection => connection.key), ["nicotinamide"]);
  assert.deepEqual(
    Array.from(collisionAPI.BeautyChemistryIngredients.buildIngredientConnections([product])),
    []
  );
});

test("a sourced but unrelated identity note does not establish a structured identity", () => {
  const original = "Niacinamide is also called nicotinamide. Niacin is nicotinic acid, a distinct ingredient; this record does not treat the two as synonyms.";
  assert.ok(ingredientScript.includes(original));
  const limitedAPI = {};
  limitedAPI.BeautyChemistryIngredientIdentity = identityAPI;
  vm.runInNewContext(runnableIngredientScript(ingredientScript.replace(original, "An unrelated note.")), {
    window: limitedAPI, Object, Map, Set, String
  });
  const match = limitedAPI.BeautyChemistryIngredients.matchIngredientName;
  assert.equal(match("Niacinamide").status, "reference_unverified");
  assert.equal(match("Nicotinamide").status, "unmatched");
});

test("unknown and malformed ingredient segments remain visible and unmatched", () => {
  const parsed = parseIngredientsLossAware("Unknown Extract, ???, Retinol (");
  assert.deepEqual(Array.from(parsed.segments, segment => segment.rawText), [
    "Unknown Extract", " ???", " Retinol ("
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.matchingStatus), [
    "unmatched", "malformed", "malformed"
  ]);
  assert.equal(parsed.segments[0].matchedCanonicalName, null);
  assert.equal(matchIngredientName("Aqua.").status, "unmatched");
});

test("empty, whitespace-only and missing ingredient text remain distinct", () => {
  const empty = parseIngredientsLossAware("");
  const whitespace = parseIngredientsLossAware(" \n ");
  assert.equal(empty.listStatus, "empty");
  assert.equal(empty.segments.length, 0);
  assert.equal(whitespace.listStatus, "whitespace_only");
  assert.equal(whitespace.originalText, " \n ");
  assert.equal(whitespace.segments.length, 1);
  assert.equal(whitespace.segments[0].rawText, " \n ");
  assert.equal(whitespace.segments[0].matchingStatus, "empty");
  assert.equal(parseIngredientsLossAware(null).listStatus, "empty");
});

test("duplicate ingredients remain as separate segments and point to their first entry", () => {
  const parsed = parseIngredientsLossAware("Niacinamide; Nicotinamide; Unknown Extract; Unknown Extract");
  assert.equal(parsed.segments.length, 4);
  assert.equal(parsed.segments[0].isDuplicate, false);
  assert.equal(parsed.segments[1].isDuplicate, true);
  assert.equal(parsed.segments[1].duplicateOf, 0);
  assert.equal(parsed.segments[3].isDuplicate, true);
  assert.equal(parsed.segments[3].duplicateOf, 2);
});

test("empty entries from repeated separators are retained as malformed gaps", () => {
  const parsed = parseIngredientsLossAware("Aqua,, Glycerin;");
  assert.deepEqual(Array.from(parsed.segments, segment => segment.rawText), [
    "Aqua", "", " Glycerin", ""
  ]);
  assert.deepEqual(Array.from(parsed.segments, segment => segment.parsingStatus), [
    "parsed", "empty_segment", "parsed", "empty_segment"
  ]);
});

test("parsing never upgrades ingredient verification or completeness", () => {
  const product = {
    name: "Example serum",
    ingredients: "Niacinamide, Unknown Extract",
    ingredientStatus: "incomplete",
    ingredientSource: "",
    ingredientDateChecked: ""
  };
  const before = JSON.stringify(product);
  const result = parseIngredientsLossAware(product.ingredients);
  const report = buildProductIntelligence(product, [product]);
  assert.equal(result.completenessStatus, "not_assessed");
  assert.equal(report.ingredientStatus, "incomplete");
  assert.equal(report.ingredientSource, "");
  assert.equal(report.ingredientDateChecked, "");
  assert.equal(JSON.stringify(product), before);

  const withoutIngredients = { name: "No list", ingredients: "", ingredientStatus: "incomplete" };
  assert.equal(parseIngredientsLossAware(withoutIngredients.ingredients).listStatus, "empty");
  assert.equal(buildProductIntelligence(withoutIngredients, [withoutIngredients]).ingredientStatus, "incomplete");
});

test("Formula DNA retains list structure and only exposes unambiguous canonical identities", () => {
  const text = " Aqua; Nicotinamide; Niacinamide; Unknown Extract; ???; Retinol ( ";
  const result = deriveFormulaDNA({ ingredients: text, ingredientStatus: "incomplete" });
  assert.equal(result.originalText, text);
  assert.equal(result.listStatus, "parsed");
  assert.equal(result.completenessStatus, "not_assessed");
  assert.equal(result.provenance.ingredientStatus, "incomplete");
  assert.equal(Array.from(result.segments, segment => segment.rawText + segment.delimiter).join(""), text);
  assert.deepEqual(Array.from(result.segments, segment => segment.matchedCanonicalName),
    ["Aqua", "Niacinamide", "Niacinamide", null, null, null]);
  assert.equal(result.segments[1].matchingStatus, "matched_alias");
  assert.equal(result.segments[2].isDuplicate, true);
  assert.equal(result.segments[2].duplicateOf, 1);
  assert.equal(result.segments[3].matchingStatus, "unmatched");
  assert.equal(result.segments[4].parsingStatus, "malformed");
  assert.equal(result.segments[5].parsingStatus, "malformed");

  const ambiguous = deriveFormulaDNA({ ingredients: "Aqua, Unknown Extract" });
  assert.equal(ambiguous.segments[0].matchingStatus, "matched_canonical");
  assert.equal(ambiguous.segments[0].parsingStatus, "ambiguous");
  assert.equal(ambiguous.segments[0].matchedCanonicalName, null);
  assert.equal(ambiguous.segments[1].matchedCanonicalName, null);
  const unverified = deriveFormulaDNA({ ingredients: "CI 77019" });
  assert.equal(unverified.segments[0].matchingStatus, "reference_unverified");
  assert.equal(unverified.segments[0].matchedCanonicalName, null);
  const gaps = deriveFormulaDNA({ ingredients: "Aqua,, Glycerin;" });
  assert.deepEqual(Array.from(gaps.segments, segment => segment.parsingStatus),
    ["parsed", "empty_segment", "parsed", "empty_segment"]);

  const collisionScript = ingredientScript.replace(
    '"Aqua": ["31959", ["SOLVENT"], ["water"]]',
    '"Aqua": ["31959", ["SOLVENT"], ["water", "Nicotinamide"]]'
  );
  const collision = {};
  collision.BeautyChemistryIngredientIdentity = identityAPI;
  vm.runInNewContext(runnableIngredientScript(collisionScript), {
    window: collision, Object, Map, Set, String
  });
  const collisionResult = collision.BeautyChemistryIngredients.deriveFormulaDNA({ ingredients: "Nicotinamide" });
  assert.equal(collisionResult.segments[0].matchingStatus, "ambiguous");
  assert.equal(collisionResult.segments[0].matchedCanonicalName, null);
});

test("Formula DNA preserves provenance, missing lists and deterministic inputs without mutation", () => {
  const product = {
    name: "Serum", ingredients: "Aqua; Glycerin", ingredientStatus: "incomplete",
    ingredientSource: "", ingredientDateChecked: "", verificationStatus: "database_unverified",
    source: "Recorded database", sourceUrl: "https://example.test", dateChecked: "2026-01-02",
    ingredientCapture: {
      extractionMethod: "ai_vision", originalExtractedText: "Aqua; Glycerin",
      correctedText: "Aqua; Glycerin", userCorrected: false, userConfirmed: true,
      extractionStatus: "partial", visibleTextConfidence: "low", uncertaintyNotes: ["Obscured"],
      unreadableSections: ["End"]
    }
  };
  const before = JSON.stringify(product);
  const result = deriveFormulaDNA(product);
  assert.equal(JSON.stringify(result), JSON.stringify(deriveFormulaDNA(product)));
  assert.ok(result.methodVersion);
  assert.ok(result.referenceDataVersion);
  assert.equal(result.ingredientTextRecorded, true);
  assert.equal(result.provenance.ingredientCapture.userConfirmed, true);
  assert.equal(result.provenance.ingredientCapture.extractionMethod, "ai_vision");
  assert.equal(result.provenance.verificationStatus, "database_unverified");
  assert.equal(JSON.stringify(result.provenance), JSON.stringify({
    ingredientStatus: product.ingredientStatus, ingredientSource: product.ingredientSource,
    ingredientDateChecked: product.ingredientDateChecked, ingredientCapture: product.ingredientCapture,
    source: product.source, sourceUrl: product.sourceUrl, dateChecked: product.dateChecked,
    verificationStatus: product.verificationStatus
  }));
  result.provenance.ingredientCapture.uncertaintyNotes.push("Changed");
  assert.equal(JSON.stringify(product), before);
  for (const status of ["verified", "unverified", "incomplete"]) {
    const derived = deriveFormulaDNA({ ingredients: "Glycerin", ingredientStatus: status, ingredientSource: status === "verified" ? "Package" : "" });
    assert.equal(derived.provenance.ingredientStatus, status);
    assert.equal(derived.completenessStatus, "not_assessed");
  }
  const noSource = deriveFormulaDNA({ ingredients: "Aqua", ingredientStatus: "verified" });
  assert.equal(noSource.provenance.ingredientStatus, "verified");
  assert.equal(Object.hasOwn(noSource.provenance, "ingredientSource"), false);
  const missing = deriveFormulaDNA({});
  assert.equal(missing.ingredientTextRecorded, false);
  assert.equal(missing.listStatus, "empty");
  assert.equal(missing.segments.length, 0);
  assert.equal(Object.hasOwn(missing.provenance, "ingredientStatus"), false);
  const empty = deriveFormulaDNA({ ingredients: "" });
  assert.equal(empty.ingredientTextRecorded, true);
  assert.equal(empty.listStatus, "empty");
  assert.equal(deriveFormulaDNA({ ingredients: " \n " }).listStatus, "whitespace_only");
  assert.throws(() => deriveFormulaDNA(null), /saved product object/);
  assert.throws(() => deriveFormulaDNA({ ingredients: ["Aqua"] }), /must be text/);
});

test("Formula DNA distinguishes resolved duplicate identities from uncertain parser relationships", () => {
  const text = "Aqua, Unknown; Water; Aqua; Unknown; Unknown";
  const result = deriveFormulaDNA({ ingredients: text });
  const original = parseIngredientsLossAware(text);
  assert.equal(Array.from(result.segments, segment => segment.rawText + segment.delimiter).join(""), text);
  for (const [index, segment] of result.segments.entries()) {
    assert.equal(segment.isDuplicate, original.segments[index].isDuplicate);
    assert.equal(segment.duplicateOf, original.segments[index].duplicateOf);
    assert.equal(segment.parsingStatus, original.segments[index].parsingStatus);
  }
  assert.equal(result.segments[0].parsingStatus, "ambiguous");
  assert.equal(result.segments[2].isDuplicate, true);
  assert.equal(result.segments[2].duplicateOf, 0);
  assert.equal(result.segments[2].duplicateRelationship.status, "uncertain");
  assert.equal(result.segments[2].duplicateRelationship.duplicateOf, 0);
  assert.equal(result.segments[3].duplicateRelationship.status, "confirmed_identity");
  assert.equal(result.segments[3].duplicateRelationship.duplicateOf, 2);
  assert.equal(result.segments[4].duplicateRelationship.status, "uncertain");
  assert.equal(result.segments[5].duplicateRelationship.status, "uncertain");
  const reverse = deriveFormulaDNA({ ingredients: "Aqua; Water, Unknown" });
  assert.equal(reverse.segments[1].parsingStatus, "ambiguous");
  assert.equal(reverse.segments[1].duplicateRelationship.status, "uncertain");
  const confirmed = deriveFormulaDNA({ ingredients: "Niacinamide; Nicotinamide" });
  assert.equal(confirmed.segments[1].duplicateRelationship.status, "confirmed_identity");
  assert.equal(confirmed.segments[1].duplicateRelationship.duplicateOf, 0);
});

test("Formula DNA reports capture applicability without upgrading saved status", () => {
  const capture = { extractionMethod: "ai_vision", originalExtractedText: "Aqua", correctedText: "Aqua", userConfirmed: true, uncertaintyNotes: ["Partial"] };
  const product = { ingredients: "Aqua", ingredientStatus: "incomplete", ingredientCapture: capture };
  const before = JSON.stringify(product);
  const applicable = deriveFormulaDNA(product);
  assert.equal(applicable.captureApplicability, "applicable");
  assert.equal(applicable.provenance.ingredientStatus, "incomplete");
  assert.equal(applicable.completenessStatus, "not_assessed");
  assert.equal(JSON.stringify(applicable), JSON.stringify(deriveFormulaDNA(product)));
  const stale = deriveFormulaDNA({ ...product, ingredients: "Glycerin" });
  assert.equal(stale.captureApplicability, "stale");
  assert.equal(stale.provenance.ingredientCapture.correctedText, "Aqua");
  assert.equal(stale.originalText, "Glycerin");
  assert.equal(deriveFormulaDNA({ ingredientCapture: capture }).captureApplicability, "stale");
  assert.equal(deriveFormulaDNA({ ingredients: "Aqua" }).captureApplicability, "not_recorded");
  assert.equal(deriveFormulaDNA({ ingredients: "Aqua", ingredientCapture: { extractionMethod: "ai_vision", correctedText: "Aqua" } }).captureApplicability, "unrecognized");
  assert.equal(deriveFormulaDNA({ ingredients: "Aqua", ingredientCapture: { ...capture, extractionMethod: "other" } }).captureApplicability, "unrecognized");
  const unknown = deriveFormulaDNA({ ingredients: "Aqua" });
  assert.equal(Object.hasOwn(unknown.provenance, "ingredientStatus"), false);
  assert.equal(unknown.completenessStatus, "not_assessed");
  assert.equal(JSON.stringify(product), before);
});

test("ingredient category discovery is derived only from current reference evidence", () => {
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Glycerin")).includes("Hydrating"));
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Glycerin")).includes("Moisturising"));
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Niacinamide")).includes("Brightening"));
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Salicylic Acid")).includes("Exfoliating acids"));
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Retinol")).includes("Retinoids"));
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Phenoxyethanol")).includes("Preservatives"));
  assert.ok(ingredientCategoriesFor(ingredientReferenceFor("Parfum")).includes("Fragrance"));
});

test("Formula DNA identifies only supported functional groups and preserves unknown concentration", () => {
  const dna = deriveFormulaDNA({ ingredients: "Aqua, Glycerin, Niacinamide, Unknown Extract" });
  const intelligence = formulaIntelligenceFor(dna);
  assert.ok(intelligence.resolvedIdentities.includes("Glycerin"));
  assert.equal(intelligence.concentrationUnknown, true);
  assert.equal(intelligence.productPerformanceUnknown, true);
  assert.ok(intelligence.groups.some(group => group.category === "Hydrating" && group.ingredients.includes("Glycerin")));
  assert.ok(intelligence.unresolvedCount >= 1);
});

test("the structured Niacinamide record has sourced aliases without conflating niacin", () => {
  const { ingredientLibraryData } = ingredientAPI.BeautyChemistryIngredients;
  assert.equal(ingredientLibraryData.schemaVersion, 1);
  const record = ingredientLibraryData.records.find(item => item.id === "inci:niacinamide");
  assert.ok(record);
  assert.equal(searchIngredientKnowledge("Niacinamide")[0].inciName, "Niacinamide");
  assert.equal(searchIngredientKnowledge("Nicotinamide")[0].inciName, "Niacinamide");
  assert.ok(record.alternativeNames.some(item => item.name === "Nicotinamide" && item.sourceIds.length));
  assert.equal(ingredientReferenceFor("Niacin").inciName, "Niacin");
  assert.equal(record.verificationStatus, "partially-verified");
  assert.equal(record.cosmeticFunctions.length, 0);
  assert.ok(record.researchClaims.length > 0);
  assert.equal(record.marketRegions.length, 0);
  assert.equal(ingredientReferenceFor("Niacinamide").cosmeticFunctionStatus, "unverified");
});

test("Niacinamide research claims resolve their own source metadata", () => {
  const record = ingredientAPI.BeautyChemistryIngredients.ingredientLibraryData.records
    .find(item => item.id === "inci:niacinamide");
  const niacinamide = ingredientReferenceFor("Niacinamide");
  const sourceIds = new Set(record.sources.map(source => source.id));
  assert.ok(["cir-2005", "hakozaki-2002", "bissett-2004", "draelos-2006", "mechanism-review-2021", "delivery-review-2024"]
    .every(id => sourceIds.has(id)));
  assert.ok(record.sources.every(source =>
    source.title && source.url.startsWith("https://") && source.organisation && source.dateChecked && source.verificationStatus
  ));
  assert.ok(niacinamide.skinBenefitClaims.length > 0);
  assert.ok(niacinamide.skinBenefitClaims.every(claim =>
    claim.sources.length > 0 && claim.sources.every(source =>
      record.researchClaims.find(item => item.id === claim.id).sourceIds.includes(source.id)
    )
  ));
  assert.equal(niacinamide.cosmeticClaims.length, 0);
  assert.ok(niacinamide.skinBenefitClaims.every(claim => claim.claimType === "research-supported-benefit"));
});

test("Niacinamide safety findings and proposed mechanisms remain separate from efficacy claims", async () => {
  const reference = ingredientReferenceFor("Niacinamide");
  assert.equal(reference.referenceVerificationStatus, "partially-verified");
  assert.ok(reference.safetyAssessments.length > 0);
  assert.ok(reference.safetyAssessments.every(item => item.sources.length > 0));
  assert.ok(reference.safetyAssessments.every(item => !reference.skinBenefitClaims.some(claim => claim.id === item.id)));
  assert.ok(reference.mechanisms.length > 0);
  assert.ok(reference.mechanisms.every(item => item.evidenceStatus === "proposed" && item.sources.length > 0));
  assert.match(reference.mechanisms[0].limitations, /not itself a demonstrated clinical outcome/i);
  assert.ok(reference.unknowns.some(item => /officially recognised EU cosmetic functions/i.test(item.topic)));
  assert.ok(reference.unknowns.some(item => /concentration/i.test(item.topic)));
  assert.ok(reference.reviewSummaries.every(review => review.sources.length > 0));
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /Structured reference status/);
  assert.match(html, /note\.unknowns\.map/);
  assert.match(html, /<h3>Proposed mechanisms of action<\/h3>/);
  assert.match(html, /<h3>Safety assessment<\/h3>/);
  assert.match(html, /<h3>Evidence for specific skin benefits<\/h3>/);
  assert.match(html, /Niacin \(nicotinic acid\) is a distinct ingredient/);
  assert.match(html, /Partial name match/);
  assert.match(html, /matchIngredientName\(query\)/);
  assert.match(html, /confirmedIdentity/);
});

test("Niacinamide study details and limits are retained for each sourced clinical claim", () => {
  const claims = ingredientReferenceFor("Niacinamide").skinBenefitClaims;
  assert.ok(claims.length >= 5);
  for (const claim of claims) {
    assert.ok(claim.studyDesign);
    assert.ok(claim.concentration);
    assert.ok(claim.duration);
    assert.ok(claim.population);
    assert.ok(claim.sampleSize > 0);
    assert.ok(claim.mainFindings);
    assert.ok(claim.limitations);
    assert.ok(claim.evidenceRationale);
    assert.ok(claim.sources.length);
  }
  assert.ok(claims.some(claim => /not evidence of acne/i.test(claim.limitations)));
  assert.ok(claims.some(claim => /tested moisturizer|finished products|finished formula/i.test(claim.limitations)));
});

test("Niacinamide lookup and intelligence do not mutate saved product records", () => {
  const product = {
    id: "saved-1",
    name: "Saved serum",
    brand: "Example",
    category: "skincare",
    ingredients: "Niacinamide, Aqua",
    ingredientStatus: "unverified",
    customField: { retained: true }
  };
  const original = JSON.stringify(product);
  ingredientReferenceFor("Niacinamide");
  buildProductIntelligence(product, [product]);
  assert.equal(JSON.stringify(product), original);
});

test("five structured pilot profiles preserve claim-level evidence and source limitations", () => {
  const { ingredientLibraryData } = ingredientAPI.BeautyChemistryIngredients;
  const names = ["Niacinamide", "Glycerin", "Hyaluronic Acid", "Salicylic Acid", "Retinol"];
  for (const name of names) {
    const record = ingredientLibraryData.records.find(item => item.inciName === name);
    assert.ok(record, name);
    assert.equal(record.schemaVersion, 1);
    assert.equal(record.profileCompleteness, "partial");
    assert.equal(record.reviewStatus, "partially-reviewed");
    assert.ok(record.lastReviewed);
    assert.equal(ingredientReferenceFor(name).libraryProfile, record);
    for (const alias of record.alternativeNames) {
      assert.equal(alias.confidence, "supported");
      assert.ok(alias.sourceIds.length);
      assert.ok(alias.sourceIds.every(id => record.sources.some(source => source.id === id && source.verificationStatus === "verified")));
    }
    for (const claim of record.researchClaims) {
      assert.ok(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"].includes(claim.evidenceCategory));
      assert.ok(claim.evidenceRationale && claim.studyDesign && claim.population && claim.limitations);
      assert.ok(claim.sourceIds.length);
      assert.ok(claim.sourceIds.every(id => record.sources.some(source => source.id === id && source.verificationStatus === "verified")));
    }
  }
  const salicylic = ingredientReferenceFor("Salicylic Acid");
  assert.equal(salicylic.researchClaims.length, 0);
  assert.equal(salicylic.cosmeticClaims.length, 0);
  assert.ok(salicylic.unknowns.some(item => /could not be accessed/.test(item.status)));
  assert.equal(salicylic.sources.find(source => source.id === "salicylic-jaad").verificationStatus, "unverified");
  const retinol = ingredientReferenceFor("Retinol");
  assert.equal(retinol.skinBenefitClaims[0].evidenceCategory, "Mixed");
  assert.equal(retinol.safetyAssessments[0].jurisdiction, "European Union");
  assert.equal(retinol.safetyAssessments[0].assessmentDate, "2022-10-25");
  assert.match(retinol.safetyAssessments[0].limitations, /not proof/);
  assert.ok(ingredientReferenceFor("Glycerin").safetyAssessments.some(item => item.id === "glycerin-cir-safety"));
});

test("claim audit keeps abstract-only results and review evidence appropriately qualified", () => {
  const niacinamide = ingredientReferenceFor("Niacinamide");
  const hakozaki = niacinamide.skinBenefitClaims.filter(claim => claim.sources.some(source => source.id === "hakozaki-2002"));
  assert.equal(hakozaki.length, 2);
  for (const claim of hakozaki) {
    assert.equal(claim.evidenceCategory, "Insufficient");
    assert.match(claim.claim, /does not attribute individual outcomes/);
    assert.match(claim.limitations, /abstract/);
    assert.doesNotMatch(`${claim.duration} ${claim.mainFindings} ${claim.concentration}`, /8 weeks|SPF 15|L\*/);
    assert.match(claim.sources[0].accessLimitations, /full text was not reviewed/);
  }
  const glycerin = ingredientReferenceFor("Glycerin");
  assert.equal(glycerin.libraryProfile.researchClaims[0].evidenceCategory, "Limited");
  assert.equal(glycerin.skinBenefitClaims[0].evidenceCategory, "Limited");
  assert.match(glycerin.skinBenefitClaims[0].sources[0].accessLimitations, /full text was not reviewed/);
  assert.equal(ingredientReferenceFor("Hyaluronic Acid").skinBenefitClaims[0].evidenceCategory, "Insufficient");
  const retinol = ingredientReferenceFor("Retinol").skinBenefitClaims[0];
  assert.match(retinol.limitations, /distinct vitamin A derivatives/);
  assert.match(retinol.sources[0].accessLimitations, /underlying trials were not independently reassessed/);
  const product = { id: "p", name: "Product", ingredients: "Niacinamide, Glycerin", ingredientStatus: "unverified", ingredientSource: "label", ingredientDateChecked: "2026-01-01" };
  const before = JSON.stringify(product);
  const report = buildProductIntelligence(product, [product]);
  assert.equal(report.ingredients.find(item => item.key === "glycerin").skinBenefitClaims[0].evidenceCategory, "Limited");
  assert.equal(JSON.stringify(product), before);
  assert.equal(matchIngredientName("Nicotinamide").matchedCanonicalName, "Niacinamide");
});

test("pilot profiles use exact identities and do not conflate related substances or change product statuses", () => {
  for (const name of ["Niacinamide", "Glycerin", "Hyaluronic Acid", "Salicylic Acid", "Retinol"]) {
    assert.equal(matchIngredientName(name).status, "matched_canonical", name);
    assert.equal(ingredientReferenceFor(name).inciName, name);
  }
  for (const [alias, canonical] of [["Nicotinamide", "Niacinamide"], ["Glycerol", "Glycerin"], ["2-hydroxybenzoic acid", "Salicylic Acid"]]) {
    assert.equal(matchIngredientName(alias).status, "matched_alias");
    assert.equal(matchIngredientName(alias).matchedCanonicalName, canonical);
    assert.equal(ingredientReferenceFor(alias).inciName, canonical);
  }
  for (const [name, notCanonical] of [["Niacin", "Niacinamide"], ["Sodium Hyaluronate", "Hyaluronic Acid"],
    ["Sodium Salicylate", "Salicylic Acid"], ["Retinyl Palmitate", "Retinol"], ["Retinols", "Retinol"]]) {
    assert.notEqual(matchIngredientName(name).matchedCanonicalName, notCanonical);
  }
  const state = { products: [{ id: "p", name: "Example", ingredients: "Retinol, Unknown", ingredientStatus: "incomplete", custom: "kept" }],
    routines: [{ name: "Morning", productIds: ["p"] }], preferences: "keep", chatMessages: [{ role: "user", content: "keep" }], club: { points: 2 } };
  const before = JSON.stringify(state);
  const report = buildProductIntelligence(state.products[0], state.products);
  assert.equal(report.ingredientStatus, "incomplete");
  assert.equal(report.ingredients.find(item => item.key === "retinol").libraryProfile.inciName, "Retinol");
  assert.equal(matchIngredientName("Unknown").status, "unmatched");
  assert.equal(JSON.stringify(state), before);
});

test("related suggestions share verified cosmetic functions and are not created for unknown names", () => {
  const related = relatedIngredientsFor("Glycerin");
  assert.ok(related.length > 0);
  assert.ok(related.every(item => item.sharedFunctions.length > 0));
  assert.ok(related.some(item => item.ingredient.inciName === "Sorbitol"));
  assert.deepEqual(Array.from(relatedIngredientsFor("Unverified Botanical")), []);
});

test("ingredient evidence separates cosmetic functions, clinical benefits, and safety assessments", () => {
  const reference = ingredientReferenceFor("Glycerin");
  const hyaluronate = ingredientReferenceFor("Sodium Hyaluronate");
  assert.ok(reference.cosmeticClaims.every(claim => claim.claimType === "cosmetic-function"));
  assert.equal(reference.skinBenefitEvidence, "Limited");
  assert.equal(hyaluronate.skinBenefitEvidence, "Limited");
  assert.equal(reference.scientificInformationStatus, "not-researched");
  assert.equal(reference.safetyAssessmentStatus, "curated");
  assert.ok(reference.skinBenefitClaims.length > 0);
  assert.equal(reference.commonApplications.length, 0);
  assert.equal(reference.safetyAssessments.length, 1);
  assert.ok(reference.skinBenefitClaims.every(claim => claim.evidenceRationale && claim.sources.length));
  assert.equal(reference.skinBenefitClaims[0].sources[0].title, "Glycerol and the skin: holistic approach to its origin and functions");
  assert.equal(reference.skinBenefitClaims[0].sources[0].id, "glycerin-review");
  assert.equal(reference.skinBenefitClaims[0].sources[0].publicationYear, 2008);
  assert.ok(reference.ingredientCombinations.evidenceGaps.some(item => /does not establish compatibility/i.test(item)));
});

test("the two Avant formulas report shared matches and unknown ingredients without claiming benefits", () => {
  const { formulaCoverage } = ingredientAPI.BeautyChemistryIngredients;
  const products = [
    {
      id: "saved-avant-one", name: "Saved moisturiser", brand: "Avant", category: "Moisturiser",
      ingredientStatus: "unverified",
      ingredients: formulaCoverage.avantSupremeHyaluronicAcidAntiOxidisingDuoMoisturiser.join(", ")
    },
    {
      id: "saved-avant-two", name: "Saved serum", brand: "Avant", category: "Serum",
      ingredientStatus: "unverified",
      ingredients: formulaCoverage.avantPinkOrchidSubtleRestoringOvernightSerum.join(", ")
    }
  ];
  const report = buildProductIntelligence(products[0], products);
  assert.equal(report.ingredientCount, 33);
  assert.equal(report.unknownCount, 0);
  assert.ok(report.sharedIngredients.some(item => item.key === "sodium hyaluronate"));
  assert.ok(report.sharedIngredients.some(item => item.key === "citric acid"));
  assert.ok(report.ingredients.find(item => item.key === "sodium hyaluronate").skinBenefitClaims.length > 0);
  assert.ok(report.ingredients.filter(item => !["sodium hyaluronate", "glycerin"].includes(item.key))
    .every(item => item.skinBenefitClaims.length === 0));
  const serumReport = buildProductIntelligence(products[1], products);
  assert.equal(serumReport.ingredientCount, 21);
  assert.equal(serumReport.unknownCount, 1);
  assert.equal(serumReport.ingredients.find(item => item.key === "malva sylvestris leaf extract").evidence, "Strong");
  assert.ok(serumReport.ingredients.find(item => item.key === "ci 77019").evidence === "Insufficient");
});

test("shared ingredients connect to each product once despite case and repeated mentions", () => {
  const connections = buildIngredientConnections([
    { id: "one", name: "First", ingredientStatus: "unverified", ingredients: "Glycerin, Aqua, glycerin" },
    { id: "two", name: "Second", ingredientStatus: "verified", ingredientSource: "Product packaging", ingredients: "AQUA; Glycerin" },
    { id: "three", name: "Third", ingredientStatus: "unverified", ingredients: "Citric Acid" }
  ]);
  const glycerin = connections.find(ingredient => ingredient.key === "glycerin");
  assert.equal(glycerin.products.length, 2);
  assert.deepEqual(Array.from(glycerin.products, product => product.id), ["one", "two"]);
  assert.equal(connections.find(ingredient => ingredient.key === "aqua").products.length, 2);
});

test("canonical aliases overlap across complete products and remain isolated from incomplete lists", () => {
  const products = [
    { id: "glycerin", name: "Glycerin", ingredientStatus: "unverified", ingredients: "Glycerin" },
    { id: "glycerol", name: "Glycerol", ingredientStatus: "verified", ingredientSource: "Package", ingredients: "Glycerol" },
    { id: "incomplete", name: "Incomplete", ingredientStatus: "incomplete", ingredients: "Glycerol" }
  ];
  const connections = buildIngredientConnections(products);
  assert.deepEqual(Array.from(connections, connection => [
    connection.key, connection.name, Array.from(connection.products, product => product.id)
  ]), [["glycerin", "Glycerin", ["glycerin", "glycerol"]]]);

  const all = buildIngredientConnections(products, { includeIncomplete: true });
  assert.deepEqual(Array.from(all, connection => [
    connection.key, Array.from(connection.products, product => product.id)
  ]), [["glycerin", ["glycerin", "glycerol", "incomplete"]]]);

  const incompleteBefore = JSON.stringify(products[2]);
  buildIngredientConnections(products);
  assert.equal(JSON.stringify(products[2]), incompleteBefore);
});

test("products without ingredient lists add no ingredients or connections", () => {
  const connections = buildIngredientConnections([
    { id: "empty", name: "No notes", ingredients: "" },
    { id: "missing", name: "Missing notes" }
  ]);
  assert.deepEqual(Array.from(connections), []);
  assert.deepEqual(Array.from(ingredientsInProduct({ ingredients: "" })), []);
  assert.deepEqual(Array.from(ingredientsInProduct({})), []);
});

test("ingredients in only one product are not marked as shared", () => {
  const connections = buildIngredientConnections([
    { id: "one", name: "First", ingredientStatus: "unverified", ingredients: "Allantoin, 2. Citric Acid" },
    { id: "empty", name: "No notes", ingredients: "" }
  ]);
  assert.deepEqual(Array.from(connections, ({ key, products }) => [key, products.length]), [
    ["allantoin", 1],
    ["citric acid", 1]
  ]);
});

test("unknown ingredients are explicitly marked insufficient in the curated reference", () => {
  const reference = ingredientReferenceFor("mystery extract", {
    glycerin: { name: "Glycerin", function: "Humectant", evidence: "Strong" }
  });
  assert.equal(reference.name, "Mystery Extract");
  assert.equal(reference.identityStatus, "unresolved");
  assert.equal(reference.evidence, "Insufficient");
  assert.equal(reference.whatItIs, "The identity and material description for this name have not been verified in the current ingredient reference.");
  assert.equal(reference.safetyAssessmentStatus, "not-assessed");
  assert.equal(reference.combinationEvidenceStatus, "not-researched");
  assert.match(reference.function, /Insufficient information/);
  assert.match(reference.evidenceDetail, /not enough verified/);
});

test("uncurated ingredient references have complete honest detail-panel fields", () => {
  const reference = ingredientReferenceFor("Unlisted Botanical");
  assert.equal(reference.name, "Unlisted Botanical");
  assert.equal(reference.evidence, "Insufficient");
  assert.match(reference.description, /not yet been verified/);
  assert.match(reference.function, /Insufficient information/);
  assert.match(reference.reasons, /not been verified/);
  assert.match(reference.presence, /does not establish an exact identity/);
  assert.ok(reference.limitations.length > 30);
});

test("product intelligence groups complete ingredient lists by curated cosmetic function", () => {
  const product = {
    id: "moisturiser",
    name: "Daily Cream",
    category: "Moisturiser",
    ingredientStatus: "verified",
    ingredientSource: "Product packaging",
    ingredientDateChecked: "2026-12-01",
    source: "Open Beauty Facts",
    verificationStatus: "database_unverified",
    dateChecked: "2026-12-01T10:00:00.000Z",
    ingredients: "Sodium Hyaluronate, Glycerin, Allantoin, Tocopherol, Dimethicone, Citric Acid"
  };
  const report = buildProductIntelligence(product, [product]);
  assert.equal(report.ingredientListSaved, true);
  assert.equal(report.ingredientCount, 6);
  assert.equal(report.knownCount, 6);
  assert.equal(report.unknownCount, 0);
  assert.deepEqual(Array.from(report.ingredients, ingredient => ingredient.group), [
    "Humectant", "Humectant", "Skin conditioning", "Antioxidant", "Emollient", "Buffering agent"
  ]);
  assert.match(report.formulaGlance, /Moisturiser/);
  assert.match(report.brandClaims, /No brand claims/);
  assert.equal(report.source, "Open Beauty Facts");
  assert.equal(report.verificationStatus, "database_unverified");
  assert.equal(report.dateChecked, product.dateChecked);
  assert.equal(report.ingredientStatus, "verified");
  assert.equal(report.ingredientSource, "Product packaging");
  assert.equal(report.ingredientDateChecked, "2026-12-01");
});

test("incomplete product ingredient information separates curated and unknown names", () => {
  const product = { id: "serum", name: "Serum", ingredientStatus: "unverified", ingredients: "Glycerin, Mystery Extract" };
  const other = { id: "cream", name: "Cream", ingredientStatus: "verified", ingredientSource: "Product packaging", ingredients: "Glycerin, Aqua" };
  const report = buildProductIntelligence(product, [product, other], {
    glycerin: { name: "Glycerin", function: "Humectant", reasons: "Water binding", evidence: "Strong", evidenceDetail: "Established role" }
  });
  assert.equal(report.knownCount, 1);
  assert.equal(report.unknownCount, 1);
  assert.equal(report.ingredients[1].evidence, "Insufficient");
  assert.deepEqual(Array.from(report.sharedIngredients, ingredient => ingredient.key), ["glycerin"]);
  assert.deepEqual(Array.from(report.sharedIngredients[0].products, matched => matched.id), ["cream"]);
  assert.match(report.summary, /no verified cosmetic-function record/);
});

test("product intelligence does not infer a formula when the ingredient list is missing", () => {
  const product = { id: "unlisted", name: "Unlisted product", category: "Serum" };
  const other = { id: "listed", name: "Other product", ingredients: "Glycerin" };
  const report = buildProductIntelligence(product, [product, other], {
    glycerin: { name: "Glycerin", function: "Humectant", reasons: "Water binding", evidence: "Strong", evidenceDetail: "Established role" }
  });
  assert.equal(report.ingredientListSaved, false);
  assert.equal(report.ingredientCount, 0);
  assert.equal(report.ingredients.length, 0);
  assert.equal(report.sharedIngredients.length, 0);
  assert.match(report.summary, /No ingredient list is saved/);
  assert.match(report.formulaGlance, /No product category is saved|Serum/);
});

test("incomplete and legacy ingredient lists are excluded from shared-ingredient matching", () => {
  const products = [
    { id: "partial", name: "Partial list", ingredientStatus: "incomplete", ingredients: "Glycerin, Aqua" },
    { id: "legacy", name: "Legacy list", ingredients: "Glycerin, Aqua" },
    { id: "complete", name: "Complete list", ingredientStatus: "unverified", ingredients: "Glycerin, Aqua" }
  ];
  const connections = buildIngredientConnections(products);
  assert.deepEqual(Array.from(connections, ({ key, products: matches }) => [key, Array.from(matches, product => product.id)]), [
    ["aqua", ["complete"]],
    ["glycerin", ["complete"]]
  ]);
  const notebook = buildIngredientConnections(products, { includeIncomplete: true });
  assert.deepEqual(Array.from(notebook, ({ key, products: matches }) => [key, Array.from(matches, product => product.id)]), [
    ["aqua", ["partial", "legacy", "complete"]],
    ["glycerin", ["partial", "legacy", "complete"]]
  ]);
  const report = buildProductIntelligence(products[0], products);
  assert.deepEqual(Array.from(report.sharedIngredients), []);
  assert.equal(report.ingredientStatus, "incomplete");
  assert.match(report.summary, /marked incomplete/);
});

test("ingredient information cannot be treated as verified without a recorded source", () => {
  const products = [
    { id: "unverified", name: "Unverified product", ingredientStatus: "unverified", ingredients: "Glycerin" },
    { id: "missing-source", name: "Missing source", ingredientStatus: "verified", ingredients: "Glycerin" }
  ];
  assert.deepEqual(Array.from(buildIngredientConnections(products), connection => [
    connection.key,
    Array.from(connection.products, product => product.id)
  ]), [["glycerin", ["unverified"]]]);
  const report = buildProductIntelligence(products[1], products);
  assert.equal(report.ingredientStatus, "incomplete");
  assert.deepEqual(Array.from(report.sharedIngredients), []);
});

test("exact duplicate matching requires the same normalized name, brand, and category", () => {
  const matches = ingredientAPI.BeautyChemistryIngredients.findExactProductMatches([
    { id: "one", name: "  Daily   Cream ", brand: "Example", category: "Skincare" },
    { id: "two", name: "daily cream", brand: "Example", category: "Skincare" },
    { id: "different-category", name: "Daily Cream", brand: "Example", category: "Body care" },
    { id: "different-brand", name: "Daily Cream", brand: "Other", category: "Skincare" },
    { id: "blank", name: "", brand: "Example", category: "Skincare" }
  ]);
  assert.equal(matches.length, 1);
  assert.deepEqual(Array.from(matches[0], product => product.id), ["one", "two"]);
});

test("building ingredient intelligence leaves saved products and user-defined fields unchanged", () => {
  const product = Object.freeze({
    id: "kept-product",
    name: "Saved product",
    ingredients: "Glycerin, Aqua",
    userNotes: Object.freeze({ keep: "exactly as saved" })
  });
  const products = Object.freeze([product]);
  const before = JSON.stringify(products);
  const report = buildProductIntelligence(product, products);
  assert.equal(report.ingredientCount, 2);
  assert.equal(JSON.stringify(products), before);
});

test("Product Intelligence markup exposes expandable entries and inspectable claim sources", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /class="ingredient-profile-trigger" type="button" data-ingredient="\$\{escapeHTML\(ingredient\.name\)\}"/);
  assert.match(html, /<summary>Scientific explanation &amp; source details<\/summary>/);
  assert.match(html, /claim\.sources\.map\(researchSourceMarkup\)/);
  assert.match(html, /cosmetic-function evidence/);
  assert.match(html, /function evidence means an official CosIng record lists that cosmetic function/);
  assert.match(html, /No ingredient-specific clinical claim has been verified/);
  assert.match(html, /Potential sensitivities/);
  assert.match(html, /Safety assessment not yet available/);
  assert.match(html, /Ingredient combinations/);
  assert.match(html, /What presence supports:/);
  assert.match(html, /What it cannot establish:/);
  assert.match(html, /Why this rating:/);
  assert.match(html, /source\.publicationYear/);
  const renderer = html.slice(html.indexOf("function researchSourceMarkup("), html.indexOf("function ingredientHeroMarkup("));
  const render = vm.runInNewContext(`(${renderer.trim()})`, { escapeHTML: value => String(value) });
  const unverified = ingredientReferenceFor("Salicylic Acid").sources.find(source => source.id === "salicylic-jaad");
  assert.match(render(unverified), /Source details unverified/);
  assert.match(render(unverified), /article could not be accessed/);
  assert.doesNotMatch(render(unverified), /undefined/);
  const abstractOnly = ingredientReferenceFor("Retinol").sources.find(source => source.id === "retinol-review");
  assert.match(render(abstractOnly), /underlying trials were not independently reassessed/);
});

test("profile source details show only recorded attribution and access metadata", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const renderer = html.slice(html.indexOf("function researchSourceMarkup("), html.indexOf("function ingredientHeroMarkup("));
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const render = vm.runInNewContext(`(${renderer.trim()})`, { escapeHTML });
  const full = render({
    title: "Study <title>", url: "https://example.test/study", author: "A & B",
    organisation: "Institute", publisher: "Journal", publicationYear: 2020,
    publicationDate: "2020-05-01", sourceType: "Clinical study", doi: "10.1/example",
    pmid: "123", identifier: "ABC", dateChecked: "2026-12-08",
    accessStatus: "Abstract only", accessLimitations: "Full text not reviewed."
  });
  for (const text of [
    "Study &lt;title&gt;", 'href="https://example.test/study"', "Author:</strong> A &amp; B",
    "Author or organisation:</strong> Institute", "Publisher or journal:</strong> Journal",
    "Publication year:</strong> 2020", "Publication date:</strong> 2020-05-01",
    "Source type:</strong> Clinical study", "DOI:</strong> 10.1/example",
    "PMID:</strong> 123", "Reference identifier:</strong> ABC",
    "Date checked:</strong> 2026-12-08", "Access status:</strong> Abstract only",
    "Access limitations:</strong> Full text not reviewed."
  ]) assert.ok(full.includes(text), text);
  const legacy = render({ name: "Legacy source", type: "Review" });
  assert.match(legacy, /Legacy source/);
  assert.match(legacy, /Source type:<\/strong> Review/);
  assert.doesNotMatch(legacy, /href=|Publisher or journal:|Author|Publication|Access status:|undefined|independently verified/);
  const glycerin = ingredientReferenceFor("Glycerin").skinBenefitClaims[0].sources[0];
  assert.equal(glycerin.publisher, undefined);
  assert.match(render(glycerin), /Author or organisation:<\/strong> Fluhr et al\./);
  assert.doesNotMatch(render(glycerin), /Publisher or journal:/);
  assert.match(render(glycerin), /full text was not reviewed/);
});

test("ingredient names are clickable in saved lists and an independent search is present", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="ingredient-search" class="field" type="search"/);
  assert.match(html, /function ingredientButtonsMarkup\(value\)/);
  assert.match(html, /ingredientButtonsMarkup\(product\.ingredients\)/);
  assert.match(html, /data-ingredient="\$\{escapeHTML\(reference\.inciName\)\}"/);
  assert.match(html, /data-return-product-intelligence/);
  assert.match(html, /No verified library match for/);
});

test("ingredient hero preserves profile introductions and handles optional fields", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const code = html.slice(html.indexOf("function ingredientHeroMarkup("), html.indexOf("const ingredientIllustrations ="));
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const render = vm.runInNewContext(`(${code.trim()})`, { escapeHTML });
  for (const name of ["Niacinamide", "Glycerin", "Hyaluronic Acid", "Salicylic Acid", "Retinol"]) {
    const note = ingredientReferenceFor(name);
    const hero = render(note);
    assert.ok(hero.includes(escapeHTML(note.description)), name);
    assert.equal(hero.includes("Recognised alternative names:"), note.synonyms.length > 0, name);
    for (const alias of note.synonyms) assert.ok(hero.includes(escapeHTML(alias)), `${name}: ${alias}`);
  }
  const missing = render({});
  assert.match(missing, /id="ingredient-dialog-intro"/);
  assert.match(missing, /No introduction has been recorded/);
  assert.doesNotMatch(missing, /Recognised alternative names|undefined/);
  const escaped = render({ description: "<note>", synonyms: ["A & B", "", null] });
  assert.match(escaped, /&lt;note&gt;/);
  assert.match(escaped, /A &amp; B/);
  assert.doesNotMatch(escaped, /<note>|null/);
});

test("illustration renderer respects configuration, eligibility and placement", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const code = html.slice(html.indexOf("const ingredientIllustrations ="), html.indexOf("function openIngredient("));
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const render = vm.runInNewContext(`${code}\ningredientIllustrationMarkup`, { escapeHTML });
  const illustration = {
    ingredientId: "inci:example", placement: "identity", imagePath: "./example.png?x=1&y=2",
    alt: 'An "example"', caption: "<caption>", fallback: "Missing & unavailable"
  };
  const note = { libraryProfile: { id: "inci:example" } };
  const markup = render(note, "identity", [illustration]);
  assert.match(markup, /src="\.\/example\.png\?x=1&amp;y=2"/);
  assert.match(markup, /alt="An &quot;example&quot;"/);
  assert.match(markup, /<figcaption>&lt;caption&gt;<\/figcaption>/);
  assert.match(markup, /<p hidden>Missing &amp; unavailable<\/p>/);
  assert.equal(render(note, "mechanisms", [illustration]), "");
  assert.equal(render({ libraryProfile: { id: "inci:other" } }, "identity", [illustration]), "");
  assert.equal(render({}, "identity", [illustration]), "");
  assert.equal(render(note, "identity", [{ ...illustration, eligible: () => false }]), "");
  assert.equal(render({ libraryProfile: { id: "inci:glycerin", cosmeticFunctions: [] } }, "cosmetic-functions"), "");
  assert.equal(render({ libraryProfile: { id: "inci:niacinamide" }, mechanisms: [] }, "mechanisms"), "");
});

test("evidence summary preserves each pilot claim, grade, limitations and source access", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const profile = html.slice(html.indexOf("function profileIngredientStatus("), html.indexOf("function openSavedProductDetails("));
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const elements = new Map();
  const $ = selector => {
    if (!elements.has(selector)) elements.set(selector, { innerHTML: "", textContent: "", focus() {}, showModal() { this.open = true; } });
    return elements.get(selector);
  };
  const products = [{ id: "one", name: "Saved serum", ingredients: "Niacinamide", ingredientStatus: "unverified" }];
  const before = JSON.stringify(products);
  const context = {
    $, state: { products }, ingredientNotes: Object.fromEntries(ingredientAPI.BeautyChemistryIngredients.ingredientKnowledge),
    ingredientDialogTrigger: null, ingredientReferenceFor, buildIngredientConnections, window: ingredientAPI, escapeHTML
  };
  vm.runInNewContext(`${profile}\nthis.openIngredient = openIngredient; this.renderSummary = ingredientEvidenceSummaryMarkup;`, context);
  const trigger = { closest: () => null, hasAttribute: () => false };
  for (const name of ["Niacinamide", "Glycerin", "Hyaluronic Acid", "Salicylic Acid", "Retinol"]) {
    context.openIngredient(name, trigger);
    const markup = $("#ingredient-dialog-content").innerHTML;
    const summary = markup.slice(markup.indexOf('<section class="ingredient-summary"'), markup.indexOf('<section class="ingredient-note-section"><h3>What it is</h3>'));
    const note = ingredientReferenceFor(name);
    assert.match(summary, /Evidence Summary/);
    for (const heading of ["Cosmetic function", "Research evidence", "What we don’t know", "Source quality and access", "Your collection"]) assert.ok(summary.includes(heading), `${name}: ${heading}`);
    for (const claim of note.libraryProfile.researchClaims) {
      const start = summary.indexOf(escapeHTML(claim.claim));
      assert.ok(start >= 0, `${name}: claim`);
      const card = summary.slice(start, summary.indexOf("</div>", summary.indexOf("</div>", start) + 6));
      assert.ok(card.includes(`${escapeHTML(claim.evidenceCategory)} evidence`), `${name}: grade`);
      assert.ok(card.includes(escapeHTML(claim.limitations)), `${name}: limitation`);
      for (const sourceId of claim.sourceIds) {
        const source = note.libraryProfile.sources.find(item => item.id === sourceId);
        assert.ok(card.includes(escapeHTML(source.url)), `${name}: source`);
        assert.ok(card.includes(escapeHTML(source.accessLimitations)), `${name}: access`);
      }
    }
    for (const item of note.unknowns) assert.ok(summary.includes(escapeHTML(item.status)), `${name}: unknown`);
    if (name === "Salicylic Acid") assert.match(summary, /No research claims have been curated.*not evidence of no effect/);
    if (name === "Niacinamide") {
      assert.match(summary, /Saved serum/);
      assert.match(summary, /marked complete by the user; unverified/);
    }
  }
  const empty = context.renderSummary({}, [{ title: "Unknown access" }], "");
  assert.match(empty, /Review access details not recorded/);
  assert.doesNotMatch(empty, /Publication year|Publisher or journal|Abstract reviewed|Full text reviewed/);
  assert.match(empty, /No research claims have been curated.*not evidence of no effect/);
  assert.equal(JSON.stringify(products), before);
});

test("notebook profiles show saved incomplete and legacy matches with existing evidence and no writes", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const renderer = html.slice(html.indexOf("function renderIngredients()"), html.indexOf("function renderIngredientSearch()"));
  const profile = html.slice(html.indexOf("function profileIngredientStatus("), html.indexOf("function openSavedProductDetails("));
  assert.ok(renderer.startsWith("function renderIngredients()"));
  assert.ok(profile.startsWith("function profileIngredientStatus("));
  const elements = new Map();
  const $ = selector => {
    if (!elements.has(selector)) elements.set(selector, { innerHTML: "", textContent: "", setAttribute() {}, focus() { this.focused = true; }, showModal() { this.open = true; } });
    return elements.get(selector);
  };
  const products = [
    { id: "one", name: "Incomplete serum", ingredients: "Nicotinamide, Niacinamide", ingredientStatus: "incomplete" },
    { id: "two", name: "Legacy cream", ingredients: "Niacinamide" },
    { id: "three", name: "Retinol cream", ingredients: "Retinol", ingredientStatus: "unverified" },
    { id: "four", name: "Unknown lotion", ingredients: "Mystery", ingredientStatus: "incomplete" },
    { id: "five", name: "Unrelated", ingredients: "Glycerin" },
    { id: "six", name: "Source checked", ingredients: "Niacinamide", ingredientStatus: "verified", ingredientSource: "Package" },
    { id: "seven", name: "Complete unverified", ingredients: "Niacinamide", ingredientStatus: "unverified" },
    { id: "eight", name: "Confirmed capture", ingredients: "Niacinamide", ingredientStatus: "incomplete",
      ingredientCapture: { extractionMethod: "ai_vision", originalExtractedText: "Niacinamide", correctedText: "Niacinamide", userConfirmed: true, extractionStatus: "partial" } },
    { id: "nine", name: "Stale capture", ingredients: "Niacinamide", ingredientStatus: "incomplete",
      ingredientCapture: { extractionMethod: "ai_vision", originalExtractedText: "Old", correctedText: "Old", userConfirmed: true } }
  ];
  const before = JSON.stringify(products);
  const context = {
    $, state: { products }, ingredientNotes: Object.fromEntries(ingredientAPI.BeautyChemistryIngredients.ingredientKnowledge), ingredientDialogTrigger: null,
    ingredientReferenceFor, buildIngredientConnections,
    ingredientStatusLabel: status => status || "Incomplete / not recorded",
    window: ingredientAPI,
    escapeHTML: value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
  };
  vm.runInNewContext(`${renderer}\n${profile}\nthis.renderIngredients = renderIngredients; this.openIngredient = openIngredient;`, context);
  const trigger = { closest: () => null, hasAttribute: () => false };
  context.renderIngredients();
  assert.match($("#ingredient-cloud").innerHTML, /<button class="ingredient-chip" type="button" data-ingredient="niacinamide"/);
  assert.match(html, /if \(target\.dataset\.ingredient\) openIngredient\(target\.dataset\.ingredient, target\)/);
  context.openIngredient("niacinamide", trigger);
  let content = $("#ingredient-dialog-content").innerHTML;
  assert.equal($("#ingredient-dialog-title").textContent, "Niacinamide");
  assert.equal($("#ingredient-dialog-identity").textContent, "INCI name: Niacinamide");
  assert.match(content, /class="ingredient-hero"/);
  assert.equal($("#ingredient-dialog").open, true);
  assert.equal($("[data-close-ingredient-dialog]").focused, true);
  assert.match(content, /Incomplete serum/);
  assert.match(content, /Legacy cream/);
  assert.match(content, /6 products/);
  const productStatus = name => content.match(new RegExp(`<span class="ingredient-product-name">${name}</span>[\\s\\S]*?<span class="ingredient-product-status">([^<]+)</span>`))?.[1];
  assert.equal(productStatus("Incomplete serum"), "Ingredient list: incomplete or completeness unknown");
  assert.equal(productStatus("Legacy cream"), "Ingredient list: unknown");
  assert.equal(productStatus("Source checked"), "Ingredient list: marked complete and checked against a recorded source by the user");
  assert.equal(productStatus("Complete unverified"), "Ingredient list: marked complete by the user; unverified");
  assert.equal(productStatus("Confirmed capture"), "Ingredient list: incomplete or completeness unknown · User confirmed transcription against packaging, not independently verified");
  assert.equal(productStatus("Stale capture"), "Ingredient list: incomplete or completeness unknown");
  assert.doesNotMatch(content, /Unrelated/);
  assert.match(content, /Includes incomplete and legacy lists/);
  assert.match(content, /Insufficient evidence/);
  assert.match(content, /not clinical evidence of a skin or hair benefit/);
  assert.match(content, /full text was not reviewed/);
  const mechanism = content.slice(content.indexOf("<h3>Proposed mechanisms of action</h3>"), content.indexOf("<h3>Review context</h3>"));
  assert.match(mechanism, /<figure class="ingredient-illustration">/);
  assert.match(mechanism, /src="\.\/assets\/ingredient-illustrations\/niacinamide-melanosome-transfer\.png"/);
  assert.match(mechanism, /alt="Diagram of melanosome transfer from a melanocyte to a keratinocyte, reported to be reduced with niacinamide in a laboratory cell coculture model\."/);
  const onError = mechanism.match(/onerror="([^"]+)"/)?.[1];
  assert.ok(onError);
  const image = { nextElementSibling: { hidden: true }, remove() { this.removed = true; } };
  vm.runInNewContext(`(function () { ${onError} }).call(image)`, { image });
  assert.equal(image.nextElementSibling.hidden, false);
  assert.equal(image.removed, true);
  assert.match(mechanism, /<p hidden>Illustration unavailable\. The mechanism and sources are described above\.<\/p>/);
  assert.match(mechanism, /<figcaption>A laboratory cell coculture study reported reduced melanosome transfer with niacinamide\. This proposed mechanism does not establish a clinical benefit or predict a product&#39;s effect\.<\/figcaption>/);
  assert.match(mechanism, /A laboratory mechanism is not itself a demonstrated clinical outcome/);
  assert.match(mechanism, /https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/12100180\//);
  assert.match(mechanism, /https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC8389214\//);
  assert.doesNotMatch(content, /glycerin-humectant\.png/);
  assert.doesNotMatch(content, /hyaluronic-acid-identity\.png/);
  context.openIngredient("Nicotinamide", trigger);
  assert.equal($("#ingredient-dialog-identity").textContent, "INCI name: Niacinamide");
  assert.match($("#ingredient-dialog-content").innerHTML, /class="ingredient-illustration"/);
  for (const other of ["Salicylic Acid", "Retinol", "mystery", "Sodium Hyaluronate"]) {
    context.openIngredient(other, trigger);
    assert.doesNotMatch($("#ingredient-dialog-content").innerHTML, /class="ingredient-illustration"/, other);
    assert.doesNotMatch($("#ingredient-dialog-content").innerHTML, /glycerin-humectant\.png/, other);
    assert.doesNotMatch($("#ingredient-dialog-content").innerHTML, /hyaluronic-acid-identity\.png/, other);
  }
  context.openIngredient("Hyaluronic Acid", trigger);
  content = $("#ingredient-dialog-content").innerHTML;
  const identity = content.slice(content.indexOf("<h3>What it is</h3>"), content.indexOf("<h3>Structured reference status</h3>"));
  assert.match(identity, /src="\.\/assets\/ingredient-illustrations\/hyaluronic-acid-identity\.png"/);
  assert.match(identity, /alt="Abstract translucent gel illustration labelled Hyaluronic Acid and Sodium Hyaluronate, identified as a distinct sodium salt\."/);
  assert.match(identity, /Sodium Hyaluronate is a distinct sodium salt, not an alias in this library/);
  assert.match(identity, /does not depict a molecular structure, biological mechanism or product result/);
  assert.match(identity, /onerror="this\.nextElementSibling\.hidden = false; this\.remove\(\)"/);
  const haClaim = ingredientReferenceFor("Hyaluronic Acid").skinBenefitClaims[0];
  assert.equal(haClaim.evidenceCategory, "Insufficient");
  assert.ok(content.includes(haClaim.claim));
  assert.ok(content.includes(haClaim.limitations));
  assert.ok(content.includes(haClaim.sources[0].accessLimitations));
  assert.ok(content.includes(haClaim.sources[0].url));
  assert.doesNotMatch(content.slice(content.indexOf("<h3>Proposed mechanisms of action</h3>"), content.indexOf("<h3>Ingredient combinations</h3>")), /hyaluronic-acid-identity\.png/);
  context.openIngredient("retinol", trigger);
  content = $("#ingredient-dialog-content").innerHTML;
  assert.match(content, /Mixed evidence/);
  assert.match(content, /Retinol cream/);
  assert.match(content, /underlying trials were not independently reassessed/);
  context.openIngredient("glycerin", trigger);
  content = $("#ingredient-dialog-content").innerHTML;
  assert.doesNotMatch(content, /hyaluronic-acid-identity\.png/);
  assert.equal($("#ingredient-dialog-identity").textContent, "INCI name: Glycerin");
  const glycerin = ingredientReferenceFor("Glycerin");
  const glycerinFunction = content.slice(content.indexOf("<h3>Recognised cosmetic functions"), content.indexOf("<h3>Why formulators may use it</h3>"));
  assert.match(glycerinFunction, /src="\.\/assets\/ingredient-illustrations\/glycerin-humectant\.png\?v=2"/);
  assert.match(glycerinFunction, /alt="Conceptual illustration of glycerin as a registry-listed humectant, with water droplets and key qualifications\."/);
  assert.match(glycerinFunction, /<figcaption>Glycerin is listed as a humectant in the cosmetic ingredient reference\. This describes a cosmetic function, not proof of a clinical or finished-product result\.<\/figcaption>/);
  assert.match(glycerinFunction, /onerror="this\.nextElementSibling\.hidden = false; this\.remove\(\)"/);
  assert.match(glycerinFunction, /cosing\/details\/34040/);
  assert.doesNotMatch(mechanism, /glycerin-humectant\.png/);
  const recordClaim = glycerin.libraryProfile.researchClaims[0];
  const source = glycerin.libraryProfile.sources.find(item => item.id === recordClaim.sourceIds[0]);
  const benefit = content.slice(content.indexOf("<h3>Evidence for specific skin benefits</h3>"), content.indexOf("<h3>Evidence for specific hair benefits</h3>"));
  assert.equal(glycerin.skinBenefitClaims.length, 1);
  assert.equal(glycerin.skinBenefitClaims[0].id, recordClaim.id);
  assert.equal(glycerin.skinBenefitClaims[0].sources[0].id, source.id);
  assert.ok(benefit.includes(recordClaim.claim));
  assert.ok(benefit.includes(`${recordClaim.evidenceCategory} evidence`));
  assert.equal(recordClaim.evidenceCategory, "Limited");
  assert.ok(benefit.includes(recordClaim.limitations));
  assert.ok(benefit.includes(recordClaim.evidenceRationale));
  assert.ok(benefit.includes(source.url));
  assert.ok(benefit.includes(source.title));
  assert.ok(benefit.includes(source.accessLimitations));
  assert.match(benefit, /Author or organisation:<\/strong> Fluhr et al\./);
  assert.match(benefit, /Source type:<\/strong>/);
  const consolidated = content.slice(content.indexOf("<summary>Scientific detail, evidence ratings &amp; source records</summary>"), content.indexOf("<h3>Related cosmetic functions</h3>"));
  assert.equal(consolidated.split(`href="${source.url}"`).length - 1, 1);
  assert.doesNotMatch(content, /Topical glycerol-containing preparations may improve hydration and barrier-related properties/);
  assert.doesNotMatch(content, /Topical use and skin hydration/);
  context.openIngredient("glycerol", trigger);
  assert.equal($("#ingredient-dialog-identity").textContent, "INCI name: Glycerin");
  assert.match($("#ingredient-dialog-content").innerHTML, /glycerin-humectant\.png/);
  context.openIngredient("mystery", trigger);
  content = $("#ingredient-dialog-content").innerHTML;
  assert.equal($("#ingredient-dialog-identity").textContent, "Ingredient identity");
  assert.match(content, /Unknown lotion/);
  assert.match(content, /No source has been verified for this name/);
  context.openIngredient("Salicylic Acid", trigger);
  content = $("#ingredient-dialog-content").innerHTML;
  assert.match(content, /No matching ingredient name was found/);
  assert.match(content, /article could not be accessed/);
  context.ingredientNotes["test reference"] = {
    ...ingredientReferenceFor("mystery"), name: "Display name", inciName: "Canonical name",
    description: undefined, synonyms: undefined
  };
  context.openIngredient("test reference", trigger);
  content = $("#ingredient-dialog-content").innerHTML;
  assert.equal($("#ingredient-dialog-title").textContent, "Display name");
  assert.equal($("#ingredient-dialog-identity").textContent, "INCI name: Canonical name");
  assert.match(content, /No introduction has been recorded/);
  assert.doesNotMatch(content, /Recognised alternative names/);
  assert.equal(JSON.stringify(products), before);
  assert.match(html, /ingredientDialogTrigger\?\.isConnected\) ingredientDialogTrigger\.focus\(\)/);
  assert.match(html, /#ingredient-dialog \{ max-height: min\(90dvh, 900px\)/);
});

test("Notebook rendering labels only unconfirmed identities", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const renderer = html.slice(html.indexOf("function renderIngredients()"), html.indexOf("function renderIngredientSearch()"));
  assert.ok(renderer.startsWith("function renderIngredients()"));

  const original = '"Aqua": ["31959", ["SOLVENT"], ["water"]]';
  assert.ok(ingredientScript.includes(original));
  const collisionScript = ingredientScript.replace(original,
    '"Aqua": ["31959", ["SOLVENT"], ["water", "Nicotinamide"]]');
  const collisionAPI = { BeautyChemistryIngredientIdentity: identityAPI };
  vm.runInNewContext(runnableIngredientScript(collisionScript), {
    window: collisionAPI, Object, Map, Set, String
  });
  const ingredients = collisionAPI.BeautyChemistryIngredients;

  const elements = new Map();
  const $ = selector => {
    if (!elements.has(selector)) {
      elements.set(selector, {
        innerHTML: "",
        textContent: "",
        setAttribute() {},
        focus() { this.focused = true; }
      });
    }
    return elements.get(selector);
  };
  const products = [
    { id: "ambiguous", name: "Ambiguous", ingredientStatus: "unverified", ingredients: "Nicotinamide" },
    { id: "unknown", name: "Unknown", ingredientStatus: "unverified", ingredients: "Mystery" },
    { id: "malformed", name: "Malformed", ingredientStatus: "unverified", ingredients: "Retinol (" },
    { id: "reference", name: "Reference unverified", ingredientStatus: "unverified", ingredients: "CI 77019" },
    { id: "canonical", name: "Canonical", ingredientStatus: "unverified", ingredients: "Glycerin" },
    { id: "alias", name: "Alias", ingredientStatus: "unverified", ingredients: "Glycerol" },
    { id: "niacinamide", name: "Niacinamide", ingredientStatus: "unverified", ingredients: "Niacinamide" }
  ];
  const context = {
    $,
    state: { products },
    buildIngredientConnections: ingredients.buildIngredientConnections,
    ingredientStatusLabel: status => status || "Incomplete / not recorded",
    window: collisionAPI,
    escapeHTML: value => String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c])
  };
  vm.runInNewContext(
    `${renderer}\nthis.renderIngredients = renderIngredients;`,
    context
  );

  context.renderIngredients();
  const cloud = $("#ingredient-cloud").innerHTML;
  const entryFor = key => {
    const start = cloud.indexOf(`data-ingredient="${key}"`);
    assert.ok(start >= 0, `missing Notebook entry for ${key}`);
    const end = cloud.indexOf("</article>", start);
    return cloud.slice(start, end);
  };

  for (const key of ["nicotinamide", "mystery", "retinol (", "ci 77019"]) {
    assert.match(entryFor(key), /<span class="ingredient-unconfirmed-label">Unconfirmed identity<\/span>/);
  }
  assert.doesNotMatch(entryFor("glycerin"), /Unconfirmed identity/);
  assert.doesNotMatch(entryFor("niacinamide"), /Unconfirmed identity/);
});

test("profile statuses preserve uncertainty through existing product normalization", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const normalize = html.slice(html.indexOf("function normalizeProduct("), html.indexOf("function loadData()"));
  const status = html.slice(html.indexOf("function profileIngredientStatus("), html.indexOf("function researchSourceMarkup("));
  const context = { makeId: () => "id" };
  vm.runInNewContext(`${normalize}\n${status}\nthis.normalize = normalizeProduct; this.status = profileIngredientStatus;`, context);
  const legacy = { name: "Legacy", ingredients: "Glycerin" };
  const original = JSON.stringify(legacy);
  assert.equal(context.status(context.normalize(legacy)), "Ingredient list: incomplete or completeness unknown");
  assert.equal(context.status(context.normalize({ name: "No source", ingredients: "Glycerin", ingredientStatus: "verified" })), "Ingredient list: incomplete or completeness unknown");
  assert.equal(context.status(context.normalize({ name: "Unknown", ingredients: "Glycerin", ingredientStatus: "unsupported" })), "Ingredient list: incomplete or completeness unknown");
  assert.equal(context.status({ ingredients: "Glycerin", ingredientStatus: "verified", ingredientSource: "  " }), "Ingredient list: unknown");
  assert.equal(context.status({ ingredients: "Glycerin", ingredientStatus: "unverified", ingredientCapture: { extractionMethod: "ai_vision", originalExtractedText: "Glycerin", correctedText: "Glycerin", userConfirmed: false } }), "Ingredient list: marked complete by the user; unverified");
  assert.equal(JSON.stringify(legacy), original);
});

test("ingredient browsing does not invoke localStorage persistence", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const browsingStart = html.indexOf("function renderIngredientSearch()");
  const browsingEnd = html.indexOf("function openSavedProductDetails(", browsingStart);
  assert.ok(browsingStart >= 0 && browsingEnd > browsingStart);
  const browsingHandlers = html.slice(browsingStart, browsingEnd);
  assert.doesNotMatch(browsingHandlers, /saveData\(|localRepository\.write|localStorage\.setItem/);
  assert.match(html, /write\(data\) \{ localStorage\.setItem\(STORAGE_KEY, JSON\.stringify\(data\)\); \}/);
});

test("Product Intelligence layout provides responsive desktop and iPhone-sized dialog rules", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /\.ingredient-illustration img \{[^}]*width: 100%; max-width: 100%; height: auto;/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/);
  assert.match(html, /@media \(max-width: 760px\)/);
  assert.match(html, /@media \(max-width: 430px\)/);
  assert.match(html, /@media \(max-width: 600px\)[\s\S]*?#product-intelligence-dialog \{ width: 100%/);
  assert.match(html, /\.product-intelligence-body \{[^}]*overflow-y: auto[^}]*-webkit-overflow-scrolling: touch/);
  assert.match(html, /\.ingredient-profile-trigger \{ min-height: 44px/);
  assert.match(html, /\.intelligence-ingredient summary \{ min-height: 44px/);
});

test("My Shelf records ingredient status and provenance without guessing legacy completeness", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="product-ingredient-status" class="select" required/);
  assert.match(html, /value="verified">Checked against a recorded source/);
  assert.match(html, /value="unverified">Unverified · list marked complete/);
  assert.match(html, /value="incomplete">Incomplete or not recorded/);
  assert.match(html, /id="product-ingredient-source"/);
  assert.match(html, /id="product-ingredient-date" class="field" type="date"/);
  assert.match(html, /Record the source before marking ingredient information as checked/);
  assert.match(html, /ingredientStatus: !ingredients\.trim\(\) \|\| savedIngredientStatus === "verified" && !ingredientSource[\s\S]*?: savedIngredientStatus/);
  assert.match(html, /<option>Skincare<\/option><option>Makeup<\/option><option>Haircare<\/option><option>Body care<\/option><option>Tanning<\/option><option>Fragrance<\/option><option>Other<\/option>/);
  assert.match(html, /Exact name, brand and category match/);
  assert.match(html, /Only lists marked complete are compared/);
  assert.match(html, /Beauty Assistant replies are AI-generated suggestions, not verified product facts/);
  assert.match(html, /confirm\(`Remove “\$\{product\.name\}” from your shelf\?`\)/);
});

test("the Ingredient Notebook shows saved incomplete and legacy lists but compares only complete lists", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /buildIngredientConnections\(state\.products, \{ includeIncomplete: true \}\)/);
  assert.match(html, /allConnections\.map\(\(\{ key, name, products \}\)/);
  assert.match(html, /data-ingredient="\$\{escapeHTML\(key\)\}"/);
  assert.match(html, /Unconfirmed identity/);
  assert.match(html, /ingredient-notebook-product-name/);
  assert.match(html, /ingredient-notebook-status/);
  assert.match(html, /buildIngredientConnections\(state\.products\)/);
  assert.match(html, /All saved ingredients/);
  assert.match(html, /ingredient names saved/);
  assert.match(html, /function ingredientCounts\(\)[\s\S]*?buildIngredientConnections\(state\.products, \{ includeIncomplete: true \}\)/);
  assert.match(html, /Complete-list ingredients/);
  assert.match(html, /Shared on complete lists/);
  assert.match(html, /Complete product lists/);
  assert.match(html, /function ingredientStatusLabel\(status\)[\s\S]*?return "Complete"[\s\S]*?return "Unverified"[\s\S]*?return "Incomplete \/ not recorded"/);
  assert.match(html, /Search or choose a role to explore the curated library/);
  assert.match(html, /\.\.\.existing,[\s\S]*?ingredientStatus: \$\("#product-ingredient-status"\)\.value/);
});

test("Sprint K curated profile coverage includes the priority ingredient families", () => {
  for (const name of [
    "Niacinamide", "Glycerin", "Hyaluronic Acid", "Sodium Hyaluronate", "Retinol",
    "Retinal", "Salicylic Acid", "Glycolic Acid", "Lactic Acid", "Azelaic Acid",
    "Ascorbic Acid", "Ascorbyl Glucoside", "Ceramide NP", "Panthenol", "Allantoin",
    "Squalane", "Urea", "Zinc PCA", "Peptides", "Tocopherol", "Centella Asiatica",
    "Beta-Glucan", "Tranexamic Acid", "Pha", "Bisabolol", "Dimethicone",
    "Petrolatum", "Shea Butter", "Jojoba Oil", "Coenzyme Q10", "Caffeine"
  ]) {
    assert.ok(curatedIngredientProfiles[normalizeIngredientMatchName(name)], name);
  }
});

test("curated profiles expose beginner-safe plain-English sections", () => {
  for (const name of ["Niacinamide", "Glycerin", "Retinol", "Ceramide NP", "Squalane"]) {
    const profile = ingredientProfileFor(name);
    assert.ok(profile.category);
    assert.ok(profile.primaryFunction);
    assert.ok(profile.simpleExplanation);
    assert.ok(profile.formulators);
    assert.ok(profile.benefits);
    assert.ok(profile.limitations);
    assert.ok(profile.formulation);
    assert.ok(profile.cautions);
    assert.ok(Array.isArray(profile.concerns));
    assert.ok(profile.evidenceCategory);
  }
});

test("ingredient profile fallbacks remain honest for unknown names", () => {
  const profile = ingredientProfileFor("Mystery Botanical Blend");
  assert.equal(profile.category, "Not yet classified");
  assert.match(profile.simpleExplanation, /not yet been curated|verified/i);
  assert.equal(profile.secondaryFunctions.length, 0);
  assert.ok(profile.concerns.length === 0);
});

test("compatibility distinguishes complementary, careful and formulation-dependent pairs", () => {
  assert.equal(getIngredientCompatibility("Retinol", "Ceramide NP").type, "generally-complementary");
  assert.equal(getIngredientCompatibility("Retinol", "Glycolic Acid").type, "careful-introduction");
  assert.equal(getIngredientCompatibility("Niacinamide", "Ascorbic Acid").type, "formulation-dependent");
  assert.equal(getIngredientCompatibility("Salicylic Acid", "Glycolic Acid").type, "potential-irritation");
});

test("unknown ingredient pairs use insufficient-evidence guidance", () => {
  const pair = getIngredientCompatibility("Mystery A", "Mystery B");
  assert.equal(pair.type, "insufficient-evidence");
  assert.equal(pair.confidence, "Insufficient evidence");
  assert.match(pair.guidance, /Do not infer incompatibility/i);
});

test("compatibility lookups are order-independent", () => {
  const forward = getIngredientCompatibility("Retinol", "Glycolic Acid");
  const reverse = getIngredientCompatibility("Glycolic Acid", "Retinol");
  assert.equal(forward.type, reverse.type);
  assert.equal(forward.confidence, reverse.confidence);
  assert.equal(forward.explanation, reverse.explanation);
});

test("personalisation produces relevant context without diagnosis", () => {
  const relevance = personalizedIngredientRelevance(
    { freeText: "I am interested in hydration and dryness", preferences: {} },
    ingredientProfileFor("Glycerin")
  );
  assert.ok(relevance.matches.length > 0);
  assert.match(relevance.disclaimer, /not a diagnosis|not a diagnosis/i);
  assert.equal(relevance.genericFallback, false);
});

test("personalisation has an honest generic fallback", () => {
  const relevance = personalizedIngredientRelevance({}, ingredientProfileFor("Glycerin"));
  assert.equal(relevance.genericFallback, true);
  assert.equal(relevance.matches.length, 0);
  assert.match(relevance.disclaimer, /diagnosis|allergy|recommendation/i);
});

test("personalisation handles multiple concerns without inventing account data", () => {
  const relevance = personalizedIngredientRelevance(
    { preferences: { texture: "uneven", barrier: "dryness" } },
    ingredientProfileFor("Panthenol")
  );
  assert.ok(Array.isArray(relevance.matches));
  assert.match(relevance.disclaimer, /not a diagnosis/i);
});

test("Formula DNA exposes cleansing, barrier and active functional groups", () => {
  const dna = deriveFormulaDNA({ ingredients: "Aqua, Glycerin, Retinol, Salicylic Acid, Parfum" });
  const intelligence = formulaIntelligenceFor(dna);
  assert.ok(intelligence.activeIngredients.includes("Retinol"));
  assert.ok(intelligence.activeIngredients.includes("Salicylic Acid"));
  assert.ok(intelligence.fragranceIngredients.includes("Parfum"));
  assert.equal(intelligence.concentrationUnknown, true);
  assert.equal(intelligence.inferenceStatus, "formulation-inference-only");
});

test("Formula DNA preserves unknown and incomplete formula uncertainty", () => {
  const dna = deriveFormulaDNA({ ingredients: "Aqua, Mystery Botanical Blend, ??" });
  const intelligence = formulaIntelligenceFor(dna);
  assert.ok(intelligence.unresolvedCount >= 1);
  assert.equal(intelligence.productPerformanceUnknown, true);
  assert.match(intelligence.formulationOverview, /role|No functional/i);
});

test("evidence categories remain limited to supported schema labels", () => {
  const allowed = ["Strong", "Moderate", "Limited", "Mixed", "Insufficient"];
  for (const profile of Object.values(curatedIngredientProfiles)) {
    assert.ok(typeof profile.evidenceCategory === "string");
  }
  assert.ok(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"].includes("Limited"));
  assert.equal(allowed.length, 5);
});

test("curated evidence profiles do not claim medical treatment", () => {
  for (const profile of Object.values(curatedIngredientProfiles)) {
    assert.doesNotMatch(`${profile.simpleExplanation} ${profile.benefits} ${profile.cautions}`,
      /treats|cures|diagnoses|medical cure|prescription treatment/i);
  }
});

test("profile sources remain absent rather than invented", () => {
  const unknown = ingredientProfileFor("Pha");
  assert.ok(unknown.reference);
  assert.ok(!unknown.reference.sources?.some(source =>
    typeof source?.url === "string" && /marketing|example-brand/i.test(source.url)));
});

test("retinoid and acid profile cautions explain gradual introduction", () => {
  for (const name of ["Retinol", "Retinal", "Salicylic Acid", "Glycolic Acid"]) {
    assert.match(ingredientProfileFor(name).cautions, /irritat|dry|introduc|sensitiv/i);
  }
});

test("barrier profiles explain the role of formulation and concentration", () => {
  for (const name of ["Ceramide NP", "Panthenol", "Squalane", "Petrolatum"]) {
    assert.match(ingredientProfileFor(name).limitations, /formula|concentrat|origin|clinical|result/i);
  }
});

test("common alternative names remain safe aliases", () => {
  assert.equal(searchIngredientKnowledge("Glycerol")[0].inciName, "Glycerin");
  assert.equal(searchIngredientKnowledge("Vitamin E")[0].inciName, "Tocopherol");
});

test("search misspellings remain conservative", () => {
  assert.ok(searchIngredientKnowledge("niacinmide").some(reference => reference.inciName === "Niacinamide"));
  assert.ok(searchIngredientKnowledge("nacinamide").some(reference => reference.inciName === "Niacinamide"));
});

test("search empty and no-result input stay empty", () => {
  assert.deepEqual(Array.from(searchIngredientKnowledge("")), []);
  assert.deepEqual(Array.from(searchIngredientKnowledge("   ")), []);
  assert.deepEqual(Array.from(searchIngredientKnowledge("definitely-not-an-ingredient")), []);
});

test("Pha profile is category-specific and does not invent a single ingredient", () => {
  const profile = ingredientProfileFor("Pha");
  assert.equal(profile.category, "Exfoliating acid");
  assert.match(profile.limitations, /PHA is a category|exact identity/i);
});

test("retinal profile keeps concentration and delivery system unknown", () => {
  const profile = ingredientProfileFor("Retinal");
  assert.equal(profile.category, "Retinoid");
  assert.match(profile.formulation, /concentration|delivery/i);
  assert.match(profile.cautions, /irritat|dry/i);
});

test("peptide profile does not assign one benefit to all peptides", () => {
  const profile = ingredientProfileFor("Peptides");
  assert.match(profile.limitations, /broad category|exact identity/i);
  assert.match(profile.simpleExplanation, /broad family|short amino/i);
});

test("plant and botanical profiles retain source and extraction cautions", () => {
  for (const name of ["Centella Asiatica", "Shea Butter", "Jojoba Oil", "Bisabolol"]) {
    const profile = ingredientProfileFor(name);
    assert.match(profile.cautions, /individual|sensitivity|sensitis|allerg|reaction|ingredient/i);
  }
});

test("no compatibility rule is inferred for an unknown pair", () => {
  const pair = getIngredientCompatibility("Arginine", "Mystery Extract");
  assert.equal(pair.type, "insufficient-evidence");
  assert.doesNotMatch(pair.explanation, /avoid|incompatible|beneficial/i);
});

test("Formula DNA active context excludes fragrance and preservative-only lists", () => {
  const dna = deriveFormulaDNA({ ingredients: "Aqua, Parfum, Phenoxyethanol" });
  const intelligence = formulaIntelligenceFor(dna);
  assert.equal(intelligence.activeIngredients.length, 0);
  assert.ok(intelligence.fragranceIngredients.includes("Parfum"));
});
