export function normalizeIngredientMatchName(value) {
  return String(value || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
}

export function malformedIngredientSegment(value) {
  const text = String(value || "").trim();
  if (!text || /^[\p{P}\p{S}\s]+$/u.test(text)) return true;
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const character of text) {
    if (["(", "[", "{"].includes(character)) stack.push(character);
    else if (Object.hasOwn(pairs, character) && stack.pop() !== pairs[character]) return true;
  }
  return stack.length > 0;
}

export function createExactIngredientIndex() {
  return new Map();
}

export function indexIngredientIdentity(index, name, canonicalName, established = false) {
  const canonicalKey = normalizeIngredientMatchName(canonicalName);
  const key = normalizeIngredientMatchName(name);
  if (!key || !canonicalKey) return index;
  if (!index.has(key)) index.set(key, new Map());
  const identities = index.get(key);
  const existing = identities.get(canonicalKey);
  identities.set(canonicalKey, {
    canonicalName,
    established: established || existing?.established || false
  });
  return index;
}

export function matchIndexedIngredient(index, value) {
  const suppliedName = String(value ?? "");
  const displayValue = suppliedName.trim();
  const normalizedValue = normalizeIngredientMatchName(displayValue);
  if (!displayValue) {
    return {
      suppliedName,
      normalizedValue,
      status: "empty",
      matchedCanonicalName: null
    };
  }
  if (malformedIngredientSegment(displayValue)) {
    return {
      suppliedName,
      normalizedValue,
      status: "malformed",
      matchedCanonicalName: null
    };
  }

  const exactMatches = index.get(normalizedValue);
  if (!exactMatches?.size) {
    return {
      suppliedName,
      normalizedValue,
      status: "unmatched",
      matchedCanonicalName: null
    };
  }
  if (exactMatches.size > 1) {
    return {
      suppliedName,
      normalizedValue,
      status: "ambiguous",
      matchedCanonicalName: null
    };
  }
  const identity = exactMatches.values().next().value;
  if (!identity.established) {
    return {
      suppliedName,
      normalizedValue,
      status: "reference_unverified",
      matchedCanonicalName: null
    };
  }
  const matchedCanonicalName = identity.canonicalName;
  return {
    suppliedName,
    normalizedValue,
    status: normalizedValue === normalizeIngredientMatchName(matchedCanonicalName)
      ? "matched_canonical"
      : "matched_alias",
    matchedCanonicalName
  };
}

const identityAPI = {
  normalizeIngredientMatchName,
  malformedIngredientSegment,
  createExactIngredientIndex,
  indexIngredientIdentity,
  matchIndexedIngredient
};

if (typeof globalThis !== "undefined") {
  globalThis.BeautyChemistryIngredientIdentity = identityAPI;
}
