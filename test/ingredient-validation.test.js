import assert from "node:assert/strict";
import { test } from "node:test";
import "../ingredient-connections.js";
import { INGREDIENT_SCHEMA_VERSION, validateIngredientLibrary } from "../ingredient-validation.js";

const pilot = globalThis.BeautyChemistryIngredients.ingredientLibraryData;
const copy = () => structuredClone(pilot);
const codes = result => result.issues.map(issue => issue.code);
const has = (result, code, field) => result.issues.some(issue =>
  issue.code === code && (!field || issue.field === field));

test("all five pilot profiles validate without mutation and report actual source limitations", () => {
  const before = JSON.stringify(pilot);
  const result = validateIngredientLibrary(pilot);
  assert.equal(INGREDIENT_SCHEMA_VERSION, 1);
  assert.equal(result.valid, true);
  assert.equal(JSON.stringify(pilot), before);
  assert.deepEqual(result.issues.map(({ recordId, code }) => [recordId, code]), [
    ["inci:glycerin", "source_access_unspecified"],
    ["inci:salicylic acid", "source_access_unspecified"],
    ["inci:salicylic acid", "source_not_verified"],
    ["inci:retinol", "source_access_unspecified"]
  ]);
  assert.ok(result.issues.every(issue => issue.severity === "warning" && issue.field && issue.reason));
  assert.deepEqual(result, validateIngredientLibrary(pilot));
});

test("invalid library, required identity fields and schema versions fail explicitly", () => {
  assert.equal(validateIngredientLibrary(null).valid, false);
  assert.ok(has(validateIngredientLibrary({ schemaVersion: 1, records: null }), "invalid_type", "records"));
  assert.ok(has(validateIngredientLibrary({ schemaVersion: 2, records: [] }), "unsupported_schema_version", "schemaVersion"));
  const library = copy();
  library.records[0].id = " ";
  delete library.records[0].inciName;
  library.records[1].schemaVersion = 2;
  library.records.push(null);
  const result = validateIngredientLibrary(library);
  assert.equal(result.valid, false);
  assert.ok(has(result, "required_text", "records[0].id"));
  assert.ok(has(result, "required_text", "records[0].inciName"));
  assert.ok(has(result, "unsupported_schema_version", "records[1].schemaVersion"));
  assert.ok(has(result, "invalid_type", "records[5]"));
  assert.equal(result.issues.find(issue => issue.field === "records[0].id").recordIndex, 0);
});

test("duplicate identifiers, normalized canonical names and broken references are errors", () => {
  const library = copy();
  const record = library.records[0];
  library.records[1].id = record.id;
  library.records[1].inciName = " NIACINAMIDE ";
  record.sources.push(structuredClone(record.sources[0]));
  record.researchClaims[1].id = record.researchClaims[0].id;
  record.researchClaims[0].sourceIds = ["missing"];
  record.cosmeticFunctions.push({ function: "Humectant", explanation: "Example", sourceIds: [] });
  const result = validateIngredientLibrary(library);
  for (const code of ["duplicate_record_id", "duplicate_canonical_name", "duplicate_source_id", "duplicate_entry_id",
    "broken_source_reference", "missing_source_references"]) assert.ok(has(result, code), code);
  assert.equal(result.valid, false);
  assert.equal(result.issues.find(issue => issue.code === "broken_source_reference").recordId, record.id);
});

test("validates claims, sources, reviews, unknowns and optional section types", () => {
  const library = copy();
  const record = library.records[0];
  record.researchClaims[0].evidenceCategory = "Excellent";
  record.researchClaims[0].limitations = "";
  record.researchClaims[0].sampleSize = -1;
  record.sources[0].url = "not a URL";
  record.sources[0].publicationYear = "2005";
  record.sources[0].dateChecked = "2026-02-30";
  record.unknowns[0].status = null;
  record.lastReviewed = "yesterday";
  record.mechanisms = {};
  const result = validateIngredientLibrary(library);
  for (const code of ["invalid_evidence_category", "required_text", "invalid_sample_size", "invalid_url",
    "invalid_year", "invalid_date", "invalid_type"]) assert.ok(has(result, code), code);
  assert.ok(has(result, "required_text", "records[0].unknowns[0].status"));
  assert.ok(has(result, "invalid_type", "records[0].mechanisms"));
});

test("missing optional research and other sections do not create errors", () => {
  const library = copy();
  for (const key of ["researchClaims", "mechanisms", "safetyAssessments", "cosmeticFunctions",
    "unknowns", "reviewSummaries", "identityNotes", "marketRegions", "limitations"]) delete library.records[0][key];
  const result = validateIngredientLibrary(library);
  assert.equal(result.valid, true);
  assert.ok(!result.issues.some(issue => issue.field.startsWith("records[0].")));
});

test("alias collisions and unapproved aliases are reported without choosing an identity", () => {
  const library = copy();
  library.records[1].alternativeNames.push({ name: "  NICOTINAMIDE ", sourceIds: ["glycerin-cosing"], confidence: "unverified", status: "pending" });
  library.records[2].alternativeNames.push({ name: "Glycerin", sourceIds: ["ha-review"] });
  const before = JSON.stringify(library);
  const result = validateIngredientLibrary(library);
  assert.equal(result.valid, true);
  assert.ok(has(result, "ambiguous_alias", "records[0].alternativeNames[0].name"));
  assert.ok(has(result, "ambiguous_alias", "records[1].alternativeNames[3].name"));
  assert.ok(has(result, "ambiguous_alias", "records[2].alternativeNames[0].name"));
  assert.ok(has(result, "alias_not_supported"));
  assert.ok(has(result, "alias_status_unconfirmed"));
  assert.ok(has(result, "alias_status_unspecified"));
  assert.equal(JSON.stringify(library), before);
});

test("unverified supporting sources, invalid reference types and duplicate references are visible", () => {
  const library = copy();
  const record = library.records[3];
  record.alternativeNames[0].sourceIds = ["salicylic-jaad", "salicylic-jaad", 4];
  record.alternativeNames[0].verificationStatus = "unverified";
  record.cosmeticFunctions.push({ function: "Example", explanation: "Example", verificationStatus: "unverified", sourceIds: ["salicylic-jaad"] });
  const result = validateIngredientLibrary(library);
  assert.equal(result.valid, false);
  for (const code of ["unverified_source_reference", "duplicate_source_reference", "invalid_source_reference", "alias_not_verified", "function_not_verified"]) {
    assert.ok(codes(result).includes(code), code);
  }
});

test("identity convention mismatch is a warning rather than an automatic ID rewrite", () => {
  const library = copy();
  library.records[0].id = "legacy-stable-id";
  const result = validateIngredientLibrary(library);
  assert.equal(result.valid, true);
  assert.ok(has(result, "identity_id_mismatch", "records[0].id"));
  assert.equal(library.records[0].id, "legacy-stable-id");
});
