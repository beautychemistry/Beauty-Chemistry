export const INGREDIENT_SCHEMA_VERSION = 1;

const evidenceCategories = new Set(["Strong", "Moderate", "Limited", "Mixed", "Insufficient"]);
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = value => typeof value === "string" && value.trim().length > 0;
const nameKey = value => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Validate a schema-v1 structured library without changing it or resolving identities.
 * Issues use library-relative field paths and retain the record index and recorded ID.
 */
export function validateIngredientLibrary(library) {
  const issues = [];
  const issue = (severity, code, field, reason, recordIndex = null, recordId = null) => {
    issues.push({ severity, code, recordIndex, recordId, field, reason });
  };
  if (!isObject(library)) {
    issue("error", "invalid_type", "$", "Library must be an object.");
    return { valid: false, issues };
  }
  if (library.schemaVersion !== INGREDIENT_SCHEMA_VERSION) {
    issue("error", "unsupported_schema_version", "schemaVersion", "Library schemaVersion must be 1.");
    return { valid: false, issues };
  }
  if (!Array.isArray(library.records)) {
    issue("error", "invalid_type", "records", "Records must be an array.");
    return { valid: false, issues };
  }

  const recordIds = new Map();
  const canonicalNames = new Map();
  const identities = new Map();

  library.records.forEach((record, recordIndex) => {
    const base = `records[${recordIndex}]`;
    const recordId = isObject(record) && isText(record.id) ? record.id : null;
    const add = (severity, code, path, reason) =>
      issue(severity, code, `${base}${path ? `.${path}` : ""}`, reason, recordIndex, recordId);
    if (!isObject(record)) {
      add("error", "invalid_type", "", "Record must be an object.");
      return;
    }

    const requiredText = (object, key, path) => {
      if (!isText(object[key])) {
        add("error", "required_text", `${path}${key}`, "A non-empty string is required.");
        return false;
      }
      return true;
    };
    const optionalText = (object, key, path, nullable = false) => {
      if (object[key] !== undefined && !(nullable && object[key] === null) && !isText(object[key])) {
        add("error", "invalid_text", `${path}${key}`, "Expected a non-empty string when present.");
      }
    };
    const optionalDate = (object, key, path, nullable = false) => {
      if (object[key] !== undefined && !(nullable && object[key] === null) && !isDate(object[key])) {
        add("error", "invalid_date", `${path}${key}`, "Expected a valid date in YYYY-MM-DD format.");
      }
    };
    const optionalArray = key => {
      if (record[key] === undefined) return [];
      if (!Array.isArray(record[key])) {
        add("error", "invalid_type", key, "Expected an array.");
        return [];
      }
      return record[key];
    };
    const recordIdValid = requiredText(record, "id", "");
    const nameValid = requiredText(record, "inciName", "");
    if (recordIdValid) {
      if (record.id !== record.id.trim()) add("error", "invalid_id", "id", "ID must not have surrounding whitespace.");
      if (recordIds.has(record.id)) {
        add("error", "duplicate_record_id", "id", `ID is also used by records[${recordIds.get(record.id)}].`);
      } else recordIds.set(record.id, recordIndex);
    }
    if (record.schemaVersion !== INGREDIENT_SCHEMA_VERSION) {
      add("error", "unsupported_schema_version", "schemaVersion", "Record schemaVersion must be 1.");
      return;
    }
    if (nameValid) {
      const key = nameKey(record.inciName);
      if (canonicalNames.has(key)) {
        add("error", "duplicate_canonical_name", "inciName", `Canonical name also occurs in records[${canonicalNames.get(key)}].`);
      } else canonicalNames.set(key, recordIndex);
      if (recordIdValid && record.id !== `inci:${key}`) {
        add("warning", "identity_id_mismatch", "id", "ID differs from the current matcher's canonical ID convention; review identity resolution.");
      }
      if (!identities.has(key)) identities.set(key, []);
      identities.get(key).push({ recordIndex, recordId, field: `${base}.inciName`, kind: "canonical" });
    }

    for (const key of ["verificationStatus", "profileCompleteness", "reviewStatus"]) optionalText(record, key, "");
    optionalDate(record, "lastReviewed", "");
    for (const key of ["marketRegions", "limitations"]) {
      optionalArray(key).forEach((value, i) => {
        if (!isText(value)) add("error", "invalid_text", `${key}[${i}]`, "Expected a non-empty string.");
      });
    }

    const sources = new Map();
    const sourceList = optionalArray("sources");
    if (record.sources === undefined || (Array.isArray(record.sources) && !sourceList.length)) {
      add("warning", "no_sources", "sources", "No sources are recorded for this ingredient.");
    }
    sourceList.forEach((source, i) => {
      const path = `sources[${i}].`;
      if (!isObject(source)) {
        add("error", "invalid_type", `sources[${i}]`, "Source must be an object.");
        return;
      }
      if (requiredText(source, "id", path)) {
        if (source.id !== source.id.trim()) add("error", "invalid_id", `${path}id`, "ID must not have surrounding whitespace.");
        if (sources.has(source.id)) add("error", "duplicate_source_id", `${path}id`, "Source ID is duplicated within this record.");
        else sources.set(source.id, source);
      }
      requiredText(source, "title", path);
      if (requiredText(source, "url", path)) {
        try {
          if (!["http:", "https:"].includes(new URL(source.url).protocol)) throw new Error("Unsupported protocol");
        } catch {
          add("error", "invalid_url", `${path}url`, "Expected an absolute HTTP or HTTPS URL.");
        }
      }
      if (requiredText(source, "verificationStatus", path) && source.verificationStatus !== "verified") {
        add("warning", "source_not_verified", `${path}verificationStatus`, "Source is not recorded as verified; do not treat it as confirmed.");
      }
      for (const key of ["organisation", "publisher", "sourceType", "marketRegion", "accessLimitations"]) optionalText(source, key, path);
      optionalDate(source, "dateChecked", path);
      if (source.publicationYear !== undefined && source.publicationYear !== null &&
          (!Number.isInteger(source.publicationYear) || source.publicationYear < 1 || source.publicationYear > 9999)) {
        add("error", "invalid_year", `${path}publicationYear`, "Expected a positive four-digit-range year or null.");
      }
      if (source.accessLimitations === undefined) {
        add("warning", "source_access_unspecified", `${path}accessLimitations`, "Source access or review scope is not recorded.");
      }
    });

    const references = (item, path) => {
      if (!Array.isArray(item.sourceIds) || item.sourceIds.length === 0) {
        add("error", "missing_source_references", `${path}sourceIds`, "At least one source ID is required for this entry.");
        return;
      }
      const seen = new Set();
      item.sourceIds.forEach((id, i) => {
        const field = `${path}sourceIds[${i}]`;
        if (!isText(id)) add("error", "invalid_source_reference", field, "Source ID must be a non-empty string.");
        else if (!sources.has(id)) add("error", "broken_source_reference", field, `Source ID "${id}" is not present in this record.`);
        else {
          if (sources.get(id).verificationStatus !== "verified") {
            add("warning", "unverified_source_reference", field, `Source "${id}" is not recorded as verified.`);
          }
          if (seen.has(id)) add("warning", "duplicate_source_reference", field, "Source ID is repeated in this entry.");
          seen.add(id);
        }
      });
    };
    const entryIds = new Map();
    const checkEntries = (section, required, optional = [], withId = false) => {
      optionalArray(section).forEach((entry, i) => {
        const path = `${section}[${i}].`;
        if (!isObject(entry)) {
          add("error", "invalid_type", `${section}[${i}]`, "Entry must be an object.");
          return;
        }
        for (const key of required) requiredText(entry, key, path);
        for (const key of optional) optionalText(entry, key, path);
        if (withId && isText(entry.id)) {
          if (entry.id !== entry.id.trim()) add("error", "invalid_id", `${path}id`, "ID must not have surrounding whitespace.");
          if (entryIds.has(entry.id)) add("error", "duplicate_entry_id", `${path}id`, `Entry ID is also used at ${entryIds.get(entry.id)}.`);
          else entryIds.set(entry.id, `${base}.${path}id`);
        }
        references(entry, path);
        if (section === "alternativeNames" && isText(entry.name)) {
          const key = nameKey(entry.name);
          if (!identities.has(key)) identities.set(key, []);
          identities.get(key).push({ recordIndex, recordId, field: `${base}.${path}name`, kind: "alias" });
          if (entry.confidence === undefined) add("warning", "alias_status_unspecified", `${path}confidence`, "Alias confidence is not recorded.");
          else if (isText(entry.confidence) && entry.confidence !== "supported") {
            add("warning", "alias_not_supported", `${path}confidence`, "Alias is not recorded as supported; do not treat it as confirmed.");
          }
          if (isText(entry.status) && !["supported", "approved", "verified"].includes(entry.status)) {
            add("warning", "alias_status_unconfirmed", `${path}status`, "Alias status is not recorded as supported, approved or verified.");
          }
          if (isText(entry.verificationStatus) && entry.verificationStatus !== "verified") {
            add("warning", "alias_not_verified", `${path}verificationStatus`, "Alias is not recorded as verified; do not treat it as confirmed.");
          }
        }
        if (section === "cosmeticFunctions" && isText(entry.verificationStatus) && entry.verificationStatus !== "verified") {
          add("warning", "function_not_verified", `${path}verificationStatus`, "Cosmetic function is not recorded as verified.");
        }
        if (section === "researchClaims") {
          if (isText(entry.evidenceCategory) && !evidenceCategories.has(entry.evidenceCategory)) {
            add("error", "invalid_evidence_category", `${path}evidenceCategory`, "Evidence category is not supported by schema version 1.");
          }
          if (entry.sampleSize !== undefined && entry.sampleSize !== null &&
              (!Number.isInteger(entry.sampleSize) || entry.sampleSize < 1)) {
            add("error", "invalid_sample_size", `${path}sampleSize`, "Expected a positive integer or null.");
          }
        }
        if (section === "safetyAssessments") optionalDate(entry, "assessmentDate", path, true);
      });
    };
    checkEntries("alternativeNames", ["name"], ["confidence", "status", "verificationStatus"]);
    checkEntries("cosmeticFunctions", ["function", "explanation"], ["verificationStatus"]);
    checkEntries("researchClaims", ["id", "type", "claim", "evidenceCategory", "evidenceRationale", "limitations"],
      ["studyDesign", "concentration", "duration", "population", "mainFindings"], true);
    checkEntries("mechanisms", ["id", "statement", "limitations"], ["evidenceStatus", "experimentalModel", "details"], true);
    checkEntries("safetyAssessments", ["id", "title", "summary", "scope", "limitations"], ["jurisdiction"], true);
    checkEntries("reviewSummaries", ["summary", "limitations"]);
    checkEntries("identityNotes", ["text"]);
    optionalArray("unknowns").forEach((entry, i) => {
      const path = `unknowns[${i}].`;
      if (!isObject(entry)) add("error", "invalid_type", `unknowns[${i}]`, "Unknown must be an object.");
      else {
        requiredText(entry, "topic", path);
        requiredText(entry, "status", path);
      }
    });
  });

  for (const entries of identities.values()) {
    for (const entry of entries) {
      if (entry.kind !== "alias") continue;
      const others = entries.filter(other => other !== entry);
      if (others.length) {
        issue("warning", "ambiguous_alias", entry.field,
          `Name also occurs at ${others.map(other => other.field).join(", ")}; do not assume an identity.`,
          entry.recordIndex, entry.recordId);
      }
    }
  }
  return { valid: !issues.some(item => item.severity === "error"), issues };
}
