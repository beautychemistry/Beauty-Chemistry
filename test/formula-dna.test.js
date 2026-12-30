import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import "../ingredient-connections.js";
import "../formula-dna.js";

const { deriveFormulaDNA } = globalThis.BeautyChemistryIngredients;
const { renderFormulaDNA } = globalThis.BeautyChemistryFormulaDNAView;

test("standalone preview derives and renders its illustrative incomplete sample", async () => {
  const page = await readFile(new URL("../formula-dna-preview.html", import.meta.url), "utf8");
  assert.match(page, /Illustrative example only/);
  assert.match(page, /simulated capture information/);
  assert.match(page, /src="\.\/ingredient-connections\.js"/);
  assert.match(page, /src="\.\/formula-dna\.js"/);
  assert.match(page, /href="\.\/formula-dna\.css"/);
  const script = page.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const preview = { innerHTML: "" };
  runInNewContext(script, {
    BeautyChemistryIngredients: globalThis.BeautyChemistryIngredients,
    BeautyChemistryFormulaDNAView: globalThis.BeautyChemistryFormulaDNAView,
    document: { getElementById: id => id === "preview" ? preview : null }
  });
  for (const expected of ["Resolved identity", "Ambiguous entry", "Unresolved entry",
    "Confirmed duplicate identity", "Uncertain duplicate relationship", "Incomplete or completeness unknown",
    "AI transcribed", "Packaging confirmation not recorded", "AI extraction assessment: partial"]) {
    assert.ok(preview.innerHTML.includes(expected), `Missing ${expected}`);
  }
});

async function comparisonPreviewHarness(options = {}) {
  const page = await readFile(new URL("../formula-dna-comparison-preview.html", import.meta.url), "utf8");
  const script = page.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const element = properties => ({
    ...properties,
    listeners: {},
    addEventListener(type, handler) { this.listeners[type] = handler; },
    setAttribute(name, value) { this[name] = value; },
    focus() { this.focused = true; }
  });
  const form = element({});
  const defaultInput = value => element({ value, defaultValue: value });
  const inputA = defaultInput(page.match(/<textarea id="formula-a"[^>]*>([^<]*)<\/textarea>/)[1]);
  const inputB = defaultInput(page.match(/<textarea id="formula-b"[^>]*>([^<]*)<\/textarea>/)[1]);
  const nameA = defaultInput(page.match(/<input id="product-a-name"[^>]*value="([^"]*)"/)[1]);
  const nameB = defaultInput(page.match(/<input id="product-b-name"[^>]*value="([^"]*)"/)[1]);
  const nameC = defaultInput("");
  const inputC = defaultInput("");
  const thirdProduct = element({ hidden: true });
  const addThird = element({ hidden: false });
  const removeThird = element({ hidden: true });
  const loadExamples = element({});
  const preview = element({ innerHTML: "" });
  const status = element({ textContent: "" });
  const nodes = { "comparison-form": form, "product-a-name": nameA, "product-b-name": nameB,
    "product-c-name": nameC, "formula-a": inputA, "formula-b": inputB, "formula-c": inputC,
    "third-product": thirdProduct, "add-third": addThird, "remove-third": removeThird,
    "load-examples": loadExamples, comparison: preview, "comparison-status": status };
  const calls = { comparisons: 0, fingerprints: 0, errors: [], privacy: [] };
  const ingredients = globalThis.BeautyChemistryIngredients;
  const prohibited = name => (...args) => { calls.privacy.push(name); throw new Error(`Unexpected ${name}`); };
  const document = { getElementById: id => nodes[id] };
  Object.defineProperty(document, "cookie", { get: prohibited("cookie read"), set: prohibited("cookie write") });
  const storage = { getItem: prohibited("storage read"), setItem: prohibited("storage write"), removeItem: prohibited("storage delete"), clear: prohibited("storage clear") };
  runInNewContext(script, {
    BeautyChemistryIngredients: {
      ...ingredients,
      compareFormulaDNAGroup: (...args) => {
        calls.comparisons++;
        if (options.fail) throw new Error("comparison failure");
        return ingredients.compareFormulaDNAGroup(...args);
      }
    },
    BeautyChemistryFormulaDNAView: {
      renderFormulaDNA: dna => { calls.fingerprints++; return renderFormulaDNA(dna); }
    },
    document,
    localStorage: storage,
    sessionStorage: storage,
    indexedDB: { open: prohibited("database") },
    fetch: prohibited("fetch"),
    XMLHttpRequest: prohibited("XMLHttpRequest"),
    WebSocket: prohibited("WebSocket"),
    console: { error: (...args) => calls.errors.push(args) }
  });
  const submit = () => {
    let prevented = false;
    form.listeners.submit({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  };
  return { page, preview, status, inputA, inputB, inputC, nameA, nameB, nameC,
    thirdProduct, addThird, removeThird, loadExamples, calls, submit };
}

test("comparison preview uses actual comparison results and both fingerprint renderers", async () => {
  const { page, preview, status, calls } = await comparisonPreviewHarness();
  assert.match(page, /invented examples, not real products/);
  assert.match(page, /<label for="product-a-name">Product A name<\/label>/);
  assert.match(page, /<label for="product-b-name">Product B name<\/label>/);
  assert.match(page, /<label for="formula-a">Formula A ingredient list<\/label>/);
  assert.match(page, /<label for="formula-b">Formula B ingredient list<\/label>/);
  assert.match(page, /role="status" aria-live="polite"/);
  assert.equal(calls.comparisons, 1);
  assert.equal(calls.fingerprints, 2);
  for (const expected of ["Comparison summary", "Similarity of resolved recorded ingredient names", "50%",
    "Shared resolved identities", "Only in Product A: Illustrative Product A", "Only in Product B: Illustrative Product B", "Niacinamide", "Retinol",
    "Product A (Illustrative Product A): entries 3, 4", "Unresolved entries", "Ambiguous entries", "Unique resolved identities",
    "Confirmed duplicate identity", "Uncertain duplicate relationship", "Ingredient-list origin: not recorded",
    "Incomplete or completeness unknown", "not overall formula similarity"]) {
    assert.ok(preview.innerHTML.includes(expected), `Missing ${expected}`);
  }
  assert.match(status.textContent, /Comparison updated.*50%/);
});

test("comparison interactions do not access storage, cookies, databases or network APIs", async () => {
  const { calls, nameA, nameB, nameC, inputA, inputB, inputC, addThird, removeThird, loadExamples, submit } = await comparisonPreviewHarness();
  nameA.value = "Personal A";
  nameA.listeners.input();
  nameB.value = "Personal B";
  inputA.value = "Aqua; Glycerin";
  inputB.value = "Water; Retinol";
  submit();
  addThird.listeners.click();
  nameC.value = "Personal C";
  inputC.value = "Aqua";
  submit();
  removeThird.listeners.click();
  loadExamples.listeners.click();
  assert.deepEqual(calls.privacy, []);
  assert.deepEqual(calls.errors, []);
});

test("comparison preview adds, edits and removes a third product and restores the two-product result", async () => {
  const { preview, status, nameA, nameB, nameC, inputA, inputB, inputC, thirdProduct, addThird, removeThird, loadExamples, submit } = await comparisonPreviewHarness();
  assert.equal(thirdProduct.hidden, true);
  addThird.listeners.click();
  assert.equal(thirdProduct.hidden, false);
  assert.equal(addThird.hidden, true);
  assert.equal(removeThird.hidden, false);
  assert.equal(addThird["aria-expanded"], "true");
  assert.equal(nameC.focused, true);
  assert.match(preview.innerHTML, /No overall three-product similarity is calculated/);
  assert.doesNotMatch(preview.innerHTML, /class="similarity"/);
  nameA.value = "First";
  nameB.value = "Second";
  nameC.value = "Third <name>";
  nameC.listeners.input();
  inputA.value = "Aqua, Unknown; Water; Aqua; Glycerin; ???";
  inputB.value = "Glycerol; Retinol";
  inputC.value = "Water; Salicylic Acid; Water; Unknown";
  submit();
  assert.match(preview.innerHTML, /Product C: Third &lt;name&gt;/);
  assert.match(preview.innerHTML, /Resolved identity matrix/);
  assert.match(preview.innerHTML, /Product C: Third &lt;name&gt;<\/span><strong>Resolved<\/strong><span class="entry-detail">Entries 1, 3/);
  assert.match(preview.innerHTML, /Ambiguous entry/);
  assert.match(preview.innerHTML, /Unresolved entry/);
  assert.match(preview.innerHTML, /Confirmed duplicate identity/);
  assert.match(status.textContent, /three products/);
  inputC.value = "";
  submit();
  assert.match(preview.innerHTML, /No ingredient list entries are recorded/);
  assert.doesNotMatch(preview.innerHTML, /Salicylic Acid/);
  removeThird.listeners.click();
  assert.equal(thirdProduct.hidden, true);
  assert.equal(addThird.hidden, false);
  assert.equal(removeThird.hidden, true);
  assert.equal(addThird["aria-expanded"], "false");
  assert.doesNotMatch(preview.innerHTML, /Product C/);
  assert.match(preview.innerHTML, /Similarity of resolved recorded ingredient names/);
  addThird.listeners.click();
  loadExamples.listeners.click();
  assert.equal(thirdProduct.hidden, true);
  assert.equal(inputC.value, "");
  assert.equal(nameC.value, "");
  assert.match(status.textContent, /Illustrative examples loaded/);
});

test("comparison preview uses escaped user-provided product names throughout and restores examples", async () => {
  const { preview, status, inputA, inputB, nameA, nameB, loadExamples, calls, submit } = await comparisonPreviewHarness();
  nameA.value = 'My <Serum> & "Cream"';
  nameA.listeners.input();
  nameB.value = "Other Product";
  inputA.value = "Aqua; Glycerin";
  inputB.value = "Water; Retinol";
  submit();
  assert.match(preview.innerHTML, /Based on user-entered information; not independently verified/);
  assert.match(preview.innerHTML, /Only in Product A: My &lt;Serum&gt; &amp; &quot;Cream&quot;/);
  assert.match(preview.innerHTML, /Only in Product B: Other Product/);
  assert.match(preview.innerHTML, /Product A \(My &lt;Serum&gt; &amp; &quot;Cream&quot;\): entries 1/);
  assert.match(preview.innerHTML, /Product B: Other Product · Recorded list/);
  assert.doesNotMatch(preview.innerHTML, /<Serum>/);
  assert.doesNotMatch(preview.innerHTML, /AI transcribed|marked complete|checked against a recorded source/);
  nameB.value = "Changed B";
  nameB.listeners.input();
  inputB.value = "Glycerin";
  submit();
  assert.match(preview.innerHTML, /Changed B/);
  assert.doesNotMatch(preview.innerHTML, /Other Product/);
  loadExamples.listeners.click();
  assert.equal(nameA.value, nameA.defaultValue);
  assert.equal(nameB.value, nameB.defaultValue);
  assert.equal(inputA.value, inputA.defaultValue);
  assert.equal(inputB.value, inputB.defaultValue);
  assert.match(preview.innerHTML, /Illustrative examples; invented and unverified/);
  assert.match(preview.innerHTML, /50%/);
  assert.match(status.textContent, /Illustrative examples loaded/);
  assert.equal(calls.comparisons, 4);
});

test("comparison preview handles missing and long product names and long lists", async () => {
  const { preview, inputA, inputB, nameA, nameB, submit } = await comparisonPreviewHarness();
  nameA.value = "  ";
  nameA.listeners.input();
  nameB.value = "A".repeat(500);
  inputA.value = "Unknown".repeat(100);
  inputB.value = "";
  submit();
  assert.match(preview.innerHTML, /Product A: Name not provided/);
  assert.ok(preview.innerHTML.includes(nameB.value));
  assert.ok(preview.innerHTML.includes(inputA.value));
  assert.match(preview.innerHTML, /Similarity is unavailable/);
  nameB.value = "";
  submit();
  assert.match(preview.innerHTML, /Product B: Name not provided/);
});

test("comparison preview updates changed, identical, different and repeated inputs without stale results", async () => {
  const { preview, status, inputA, inputB, calls, submit } = await comparisonPreviewHarness();
  inputA.value = "Aqua; Glycerin";
  inputB.value = "Aqua; Niacinamide";
  inputA.listeners.input();
  assert.match(status.textContent, /Inputs changed/);
  submit();
  assert.match(preview.innerHTML, /33\.33%/);
  assert.match(preview.innerHTML, /Niacinamide/);
  assert.doesNotMatch(preview.innerHTML, /Retinol/);
  inputB.value = "Aqua; Glycerin";
  submit();
  assert.match(preview.innerHTML, /100%/);
  assert.doesNotMatch(preview.innerHTML, /Niacinamide/);
  inputB.value = "Retinol";
  submit();
  assert.match(preview.innerHTML, />0%/);
  assert.match(preview.innerHTML, /Retinol/);
  assert.equal(calls.comparisons, 4);
  assert.equal(calls.fingerprints, 8);
});

test("comparison preview keeps duplicates, ambiguous and unknown text, and handles empty lists", async () => {
  const { preview, status, inputA, inputB, submit } = await comparisonPreviewHarness();
  inputA.value = "Aqua, Unknown; Water; Aqua; ???; <img src=x>";
  inputB.value = "Aqua; Aqua";
  submit();
  assert.match(preview.innerHTML, /Confirmed duplicate identity/);
  assert.match(preview.innerHTML, /Uncertain duplicate relationship/);
  assert.match(preview.innerHTML, /Ambiguous entry/);
  assert.match(preview.innerHTML, /Unresolved entry/);
  assert.match(preview.innerHTML, /&lt;img src=x&gt;/);
  assert.doesNotMatch(preview.innerHTML, /<img src=x>/);
  assert.match(preview.innerHTML, /1 shared unique identities of 1 unique resolved identities/);
  inputA.value = "";
  submit();
  assert.match(preview.innerHTML, /Similarity is unavailable/);
  assert.match(preview.innerHTML, /No ingredient list entries are recorded/);
  assert.doesNotMatch(preview.innerHTML, /100%/);
  assert.match(status.textContent, /Similarity is unavailable/);
  inputB.value = "";
  submit();
  assert.equal((preview.innerHTML.match(/No ingredient list entries are recorded/g) || []).length, 2);
  assert.doesNotMatch(preview.innerHTML, /Aqua/);
});

test("comparison preview reports errors without leaving stale results", async () => {
  const { preview, status, calls, submit } = await comparisonPreviewHarness({ fail: true });
  assert.equal(preview.innerHTML, "");
  assert.match(status.textContent, /could not be completed/);
  assert.equal(calls.errors.length, 1);
  submit();
  assert.equal(calls.errors.length, 2);
  assert.match(status.textContent, /could not be completed/);
});

test("Formula DNA view preserves entry order, uncertainty and duplicate distinctions", () => {
  const product = { ingredients: "Aqua, Unknown; Water; Aqua; Glycerin; Glycerol; ???", ingredientStatus: "incomplete" };
  const before = JSON.stringify(product);
  const dna = deriveFormulaDNA(product);
  const beforeDna = JSON.stringify(dna);
  const html = renderFormulaDNA(dna);
  assert.match(html, /Recorded list fingerprint/);
  assert.match(html, /not a complete chemical formula/);
  assert.match(html, /<ol class="formula-dna-strand" role="list">/);
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /Entry 1 · Ambiguous entry/);
  assert.match(html, /Entry 3 · Resolved identity/);
  assert.match(html, /Uncertain duplicate relationship with entry 1/);
  assert.match(html, /Confirmed duplicate identity of entry 3/);
  assert.match(html, /Confirmed duplicate identity of entry 5/);
  assert.match(html, /Entry 7 · Unresolved entry/);
  assert.match(html, /Recorded segment: <span class="formula-dna-raw"> Glycerol<\/span>/);
  assert.match(html, /Original ingredient-list text<\/summary><pre>Aqua, Unknown; Water; Aqua; Glycerin; Glycerol; \?\?\?<\/pre>/);
  assert.match(html, /Incomplete or completeness unknown/);
  assert.match(html, /Functional ingredient summary/);
  assert.match(html, /Concentrations are unknown/);
  assert.match(html, /Method version 2 · Reference data ingredient-identities-2026-12-08-v1/);
  assert.ok(html.indexOf("Entry 1 ·") < html.indexOf("Entry 3 ·"));
  assert.ok(html.indexOf("Entry 3 ·") < html.indexOf("Entry 7 ·"));
  assert.equal(renderFormulaDNA(dna), html);
  assert.equal(JSON.stringify(product), before);
  assert.equal(JSON.stringify(dna), beforeDna);
});

test("Formula DNA view exposes notable active, fragrance and formulation context", () => {
  const html = renderFormulaDNA(deriveFormulaDNA({
    ingredients: "Aqua, Retinol, Salicylic Acid, Parfum"
  }));
  assert.match(html, /Notable active context/);
  assert.match(html, /Fragrance component/);
  assert.match(html, /Formulation overview/);
  assert.match(html, /Concentrations are unknown/);
});

test("Formula DNA view distinguishes capture applicability and recorded list status", () => {
  const capture = {
    extractionMethod: "ai_vision", originalExtractedText: "Aqua", correctedText: "Aqua",
    userConfirmed: true, userCorrected: false, extractionStatus: "partial",
    uncertaintyNotes: ["Edge unreadable"], unreadableSections: ["End"]
  };
  const applicable = renderFormulaDNA(deriveFormulaDNA({
    ingredients: "Aqua", ingredientStatus: "verified", ingredientSource: "Package",
    ingredientDateChecked: "2026-12-08", ingredientCapture: capture
  }));
  assert.match(applicable, /checked against a recorded source by the user; not independently verified/);
  assert.match(applicable, /AI transcribed/);
  assert.match(applicable, /Confirmed by the user against packaging; not independently verified/);
  assert.match(applicable, /AI extraction assessment: partial; not proof of completeness/);
  assert.match(applicable, /Edge unreadable/);
  assert.match(applicable, /Ingredient source date checked:<\/strong> 2026-12-08/);
  const stale = renderFormulaDNA(deriveFormulaDNA({ ingredients: "Glycerin", ingredientCapture: capture }));
  assert.match(stale, /Capture information is stale/);
  assert.doesNotMatch(stale, /AI transcribed|Confirmed by the user against packaging|Edge unreadable/);
  const missing = renderFormulaDNA(deriveFormulaDNA({}));
  assert.match(missing, /No ingredient list entries are recorded/);
  assert.match(missing, /No ingredient list recorded/);
  assert.match(missing, /Not assessed/);
  assert.match(renderFormulaDNA(deriveFormulaDNA({ ingredients: "Aqua" })), /Incomplete or completeness unknown/);
  assert.match(renderFormulaDNA(deriveFormulaDNA({ ingredients: "Aqua", ingredientStatus: "unverified" })), /Marked complete by the user; unverified/);
  assert.match(renderFormulaDNA(deriveFormulaDNA({ ingredients: "Aqua", ingredientStatus: "verified" })), /Incomplete or completeness unknown/);
});

test("Formula DNA view escapes recorded text and preserves empty and malformed segments", () => {
  const dna = deriveFormulaDNA({ ingredients: "Aqua;; <img src=x onerror=alert(1)>", ingredientSource: "<source>" });
  const html = renderFormulaDNA(dna);
  assert.match(html, /Entry 2 · Unresolved entry/);
  assert.match(html, /Recorded segment: \(empty\)/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;source&gt;/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.throws(() => renderFormulaDNA(null), /derived Formula DNA representation/);
});
