import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import "../ingredient-identity.js";
import "../shelf-scan.js";
import "../ingredient-connections.js";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const identityAPI = globalThis.BeautyChemistryIngredientIdentity;
const runnableIngredientScript = source => source.replace(
  /import \{[\s\S]*?\} from "\.\/ingredient-identity\.js";/,
  "const { createExactIngredientIndex, indexIngredientIdentity: indexIdentity, malformedIngredientSegment: isMalformedIngredientSegment, matchIndexedIngredient, normalizeIngredientMatchName: normalizeIdentityName } = window.BeautyChemistryIngredientIdentity;"
);
const script = html.match(/<script>\s*(\(function \(global\) \{[\s\S]*?\}\)\(window\);)\s*<\/script>/)?.[1];
assert.ok(script);
const window = { BeautyChemistryShelfScan: globalThis.BeautyChemistryShelfScan,
  BeautyChemistryIngredients: globalThis.BeautyChemistryIngredients, AbortController, setTimeout, clearTimeout };
vm.runInNewContext(script, { window });

function element() {
  const listeners = new Map();
  const classes = new Set();
  return {
    hidden: true, disabled: false, value: "", textContent: "", files: [], isConnected: true, children: [], dataset: {},
    classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); }, contains(name) { return classes.has(name); } },
    addEventListener(name, callback) { listeners.set(name, callback); },
    dispatch(name, event = {}) { listeners.get(name)?.(event); },
    removeAttribute(name) { delete this[name]; },
    replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); },
    focus() { this.focused = true; },
    showModal() { this.open = true; },
    close() { this.open = false; this.dispatch("close"); }
  };
}

function harness(overrides = {}) {
  const keys = ["dialog", "productLabel", "cameraInput", "fileInput", "previewArea", "previewImage",
    "removeButton", "note", "status", "readyButton", "closeButton", "cancelButton",
    "resultArea", "originalText", "correctedText", "assessment", "uncertainty", "unreadable", "backButton", "showResultButton",
    "reviewButton", "matchingArea", "reviewedText", "counts", "entries", "editButton", "useButton",
    "confirmReadable", "confirmPartial", "partialLabel"];
  const elements = Object.fromEntries(keys.map(key => [key, element()]));
  elements.entries.ownerDocument = { createElement: () => element() };
  const products = [{ id: "one", name: "Serum", brand: "Example", ingredients: "Aqua", ingredientStatus: "verified" },
    { id: "two", name: "Cream", brand: "", ingredients: "", ingredientStatus: "incomplete" }];
  const revoked = [];
  let count = 0;
  let missing = 0;
  const controller = window.BeautyChemistryIngredientCapture.createController({
    ...elements, getProducts: () => products, onMissing: () => { missing += 1; },
    createObjectURL: () => `blob:photo-${++count}`, revokeObjectURL: url => revoked.push(url),
    prepare: async () => new Blob(["jpeg"], { type: "image/jpeg" }),
    confirmImpl: () => true,
    fetchImpl: async () => ({ ok: true, json: async () => ({
      originalExtractedText: "Aqua,\nGlycerin", extractionStatus: "partial", uncertaintyNotes: ["Edge cut off"],
      unreadableSections: [], visibleTextConfidence: "medium", extractionMethod: "ai_vision"
    }) }), ...overrides
  });
  return { elements, products, revoked, controller, missing: () => missing };
}

async function choose(input, file = { type: "image/jpeg", size: 12 }) {
  input.files = [file];
  input.dispatch("change");
  await new Promise(resolve => setImmediate(resolve));
}

test("capture opens only for an existing exact product and keeps saved records unchanged", async () => {
  const h = harness();
  const before = JSON.stringify(h.products);
  assert.equal(h.controller.open("missing"), false);
  assert.equal(h.missing(), 1);
  assert.equal(h.elements.dialog.open, undefined);
  assert.equal(h.controller.open("two"), true);
  assert.equal(h.elements.productLabel.textContent, "Cream");
  await choose(h.elements.cameraInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.match(h.elements.status.textContent, /unverified.*not been saved/i);
  assert.equal(JSON.stringify(h.products), before);
});

test("camera and library selection preview, replace, remove and close revoke temporary URLs", async () => {
  const h = harness();
  const trigger = element();
  h.controller.open("one", trigger);
  await choose(h.elements.cameraInput);
  assert.equal(h.elements.previewImage.src, "blob:photo-1");
  assert.equal(h.elements.previewArea.hidden, false);
  assert.equal(h.elements.readyButton.disabled, false);
  await choose(h.elements.fileInput);
  assert.equal(h.elements.previewImage.src, "blob:photo-2");
  assert.deepEqual(h.revoked, ["blob:photo-1"]);
  h.elements.removeButton.dispatch("click");
  assert.deepEqual(h.revoked, ["blob:photo-1", "blob:photo-2"]);
  assert.equal(h.elements.previewArea.hidden, true);
  assert.equal(h.elements.previewImage.src, undefined);
  assert.equal(h.elements.readyButton.disabled, true);
  await choose(h.elements.fileInput);
  h.elements.note.value = "Region";
  h.elements.closeButton.dispatch("click");
  assert.deepEqual(h.revoked, ["blob:photo-1", "blob:photo-2", "blob:photo-3"]);
  assert.equal(h.elements.note.value, "");
  assert.equal(trigger.focused, true);
  h.controller.open("two", trigger);
  assert.equal(h.elements.productLabel.textContent, "Cream");
  assert.equal(h.elements.previewArea.hidden, true);
  assert.equal(h.elements.note.value, "");
  assert.match(h.elements.status.textContent, /extraction has not happened/i);
});

test("unsupported and oversized files show image preparation errors without losing an existing preview", async () => {
  const h = harness({ prepare: file => globalThis.BeautyChemistryShelfScan.prepareImage(file) });
  h.controller.open("one");
  await choose(h.elements.fileInput, { type: "application/pdf", size: 100 });
  assert.match(h.elements.status.textContent, /supported photo/i);
  assert.equal(h.elements.status.classList.contains("status-error"), true);
  await choose(h.elements.cameraInput, { type: "image/jpeg", size: 25 * 1024 * 1024 + 1 });
  assert.match(h.elements.status.textContent, /25 MB/);
  assert.equal(h.elements.readyButton.disabled, true);
  const other = harness({ prepare: async file => {
    if (file.type === "application/pdf") throw new Error("Choose a supported photo.");
    return new Blob(["jpeg"], { type: "image/jpeg" });
  } });
  other.controller.open("one");
  await choose(other.elements.fileInput);
  await choose(other.elements.fileInput, { type: "application/pdf", size: 1 });
  assert.equal(other.elements.previewImage.src, "blob:photo-1");
  assert.equal(other.elements.readyButton.disabled, false);
  assert.match(other.elements.status.textContent, /supported photo/);
  assert.deepEqual(other.revoked, []);
});

test("a prepared image over the existing upload limit is rejected before preview", async () => {
  const h = harness({ prepare: async () => new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "image/jpeg" }) });
  h.controller.open("one");
  await choose(h.elements.fileInput);
  assert.match(h.elements.status.textContent, /4 MB/);
  assert.equal(h.elements.previewArea.hidden, true);
  assert.equal(h.elements.readyButton.disabled, true);
  assert.deepEqual(h.revoked, []);
});

test("a removed product cannot continue, including after image preparation begins", async () => {
  const h = harness();
  h.controller.open("one");
  await choose(h.elements.fileInput);
  h.products.shift();
  h.elements.readyButton.dispatch("click");
  assert.match(h.elements.status.textContent, /no longer on My Shelf/);
  assert.equal(h.elements.readyButton.disabled, true);

  let resolve;
  const slow = harness({ prepare: () => new Promise(done => { resolve = done; }) });
  slow.controller.open("one");
  slow.elements.fileInput.files = [{ type: "image/jpeg", size: 1 }];
  slow.elements.fileInput.dispatch("change");
  slow.products.shift();
  resolve(new Blob(["jpeg"], { type: "image/jpeg" }));
  await new Promise(done => setImmediate(done));
  assert.match(slow.elements.status.textContent, /no longer on My Shelf/);
  assert.equal(slow.elements.previewArea.hidden, true);
});

test("closing or replacing during preparation cannot restore a stale photo", async () => {
  const pending = [];
  const h = harness({ prepare: () => new Promise(resolve => pending.push(resolve)) });
  h.controller.open("one");
  h.elements.cameraInput.files = [{ type: "image/jpeg", size: 1 }];
  h.elements.cameraInput.dispatch("change");
  h.elements.fileInput.files = [{ type: "image/jpeg", size: 1 }];
  h.elements.fileInput.dispatch("change");
  pending[1](new Blob(["new"], { type: "image/jpeg" }));
  await new Promise(resolve => setImmediate(resolve));
  pending[0](new Blob(["old"], { type: "image/jpeg" }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.elements.previewImage.src, "blob:photo-1");
  h.elements.fileInput.dispatch("change");
  h.elements.cancelButton.dispatch("click");
  pending[2](new Blob(["later"], { type: "image/jpeg" }));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.elements.previewImage.src, undefined);
  assert.deepEqual(h.revoked, ["blob:photo-1"]);
});

test("capture is integrated without storage or automatic matching", () => {
  assert.match(html, /data-capture-ingredients="\$\{escapeHTML\(product\.id\)\}"/);
  assert.match(html, /ingredientCapture\.open\(target\.dataset\.captureIngredients, target, applyIngredientCapture\)/);
  assert.match(html, /id="ingredient-capture-camera"[^>]*capture="environment"/);
  assert.match(html, /id="ingredient-capture-file"[^>]*accept="image\/\*"/);
  assert.doesNotMatch(script, /localStorage|saveData/);
  assert.match(html, /#ingredient-capture-dialog[^{]*\{[^}]*max-height: 92vh/);
  assert.match(html, /\.ingredient-capture-body[^{]*\{[^}]*env\(safe-area-inset-bottom\)/);
});

test("confirmed correction is parsed locally without changing the transcription, products or calling the API", async () => {
  let calls = 0;
  const h = harness({ fetchImpl: async () => {
    calls++;
    return { ok: true, json: async () => ({
      originalExtractedText: "Original AI text", extractionStatus: "partial", uncertaintyNotes: [],
      unreadableSections: [], visibleTextConfidence: "medium", extractionMethod: "ai_vision"
    }) };
  } });
  const before = JSON.stringify(h.products);
  h.controller.open("one");
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  const corrected = "Niacinamide; Nicotinamide;;CI 77019\nMystery Extract, sodium salt; ???;";
  h.elements.correctedText.value = corrected;
  h.elements.correctedText.dispatch("input");
  h.elements.reviewButton.dispatch("click");
  assert.equal(h.elements.originalText.textContent, "Original AI text");
  assert.equal(h.elements.reviewedText.textContent, corrected);
  assert.equal(h.elements.matchingArea.hidden, false);
  const parsed = globalThis.BeautyChemistryIngredients.parseIngredientsLossAware(corrected);
  const rows = h.elements.entries.children;
  assert.equal(rows.length, parsed.segments.length);
  assert.equal(rows.map(row => row.children[2].textContent + parsed.segments[rows.indexOf(row)].delimiter).join(""), corrected);
  const output = rows.map(row => row.children.map(child => child.textContent).join(" ")).join("\n");
  assert.match(output, /Sourced canonical match/);
  assert.match(output, /Supported alias match/);
  assert.match(output, /Matched canonical name: Niacinamide/);
  assert.match(output, /Unverified reference/);
  assert.match(output, /Unknown ingredient/);
  assert.match(output, /boundary is uncertain/);
  assert.match(output, /Empty segment/);
  assert.match(output, /Needs manual review/);
  assert.match(h.elements.counts.textContent, new RegExp(`^${parsed.segments.length} parsed entries`));
  assert.equal(calls, 1);
  assert.equal(JSON.stringify(h.products), before);

  h.elements.editButton.dispatch("click");
  assert.equal(h.elements.matchingArea.hidden, true);
  assert.equal(h.elements.correctedText.focused, true);
  h.elements.correctedText.value = "Glycerin; Unknown Extract";
  h.elements.correctedText.dispatch("input");
  h.elements.reviewButton.dispatch("click");
  assert.equal(h.elements.reviewedText.textContent, "Glycerin; Unknown Extract");
  assert.equal(h.elements.entries.children.length, 2);
  assert.equal(h.elements.originalText.textContent, "Original AI text");
  assert.equal(calls, 1);
  h.elements.correctedText.value = "Aqua";
  h.elements.correctedText.dispatch("input");
  assert.equal(h.elements.matchingArea.hidden, true);
  assert.equal(h.elements.reviewedText.textContent, "");
  h.elements.dialog.close();
  assert.equal(h.elements.entries.children.length, 0);
});

test("empty corrections and ambiguous identity results remain explicit in the local review", async () => {
  const source = await readFile(new URL("../ingredient-connections.js", import.meta.url), "utf8");
  const original = '"Aqua": ["31959", ["SOLVENT"], ["water"]]';
  assert.ok(source.includes(original));
  const collision = { BeautyChemistryIngredientIdentity: identityAPI };
  vm.runInNewContext(runnableIngredientScript(source.replace(original,
    '"Aqua": ["31959", ["SOLVENT"], ["water", "Nicotinamide"]]')),
  { window: collision, Object, Map, Set, String });
  const h = harness({ parseIngredients: collision.BeautyChemistryIngredients.parseIngredientsLossAware });
  h.controller.open("one");
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  h.elements.correctedText.value = "Nicotinamide";
  h.elements.reviewButton.dispatch("click");
  assert.match(h.elements.entries.children[0].children[0].textContent, /Ambiguous match/);
  assert.match(h.elements.counts.textContent, /1 ambiguous or uncertain/);
  h.elements.correctedText.value = "";
  h.elements.correctedText.dispatch("input");
  h.elements.reviewButton.dispatch("click");
  assert.match(h.elements.counts.textContent, /^0 parsed entries/);
  assert.equal(h.elements.entries.children.length, 0);
});

test("local review is unavailable before transcription or after its product is removed", async () => {
  const h = harness();
  h.controller.open("one");
  h.elements.reviewButton.dispatch("click");
  assert.equal(h.elements.matchingArea.hidden, true);
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  h.products.shift();
  h.elements.reviewButton.dispatch("click");
  assert.equal(h.elements.matchingArea.hidden, true);
  assert.match(h.elements.status.textContent, /no longer on My Shelf/);
});

test("reviewed text is returned only to the same selected product after explicit review", async () => {
  const h = harness();
  const applied = [];
  const before = JSON.stringify(h.products);
  h.controller.open("two", null, (id, text, provenance) => { applied.push({ id, text, provenance }); return true; });
  assert.equal(h.elements.useButton.hidden, false);
  await choose(h.elements.cameraInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  h.elements.correctedText.value = "Nicotinamide; Glycerin";
  h.elements.useButton.dispatch("click");
  assert.equal(applied.length, 0);
  h.elements.reviewButton.dispatch("click");
  h.elements.confirmReadable.checked = true;
  h.elements.confirmPartial.checked = true;
  h.elements.useButton.dispatch("click");
  assert.equal(applied.length, 1);
  assert.equal(applied[0].id, "two");
  assert.equal(applied[0].text, "Nicotinamide; Glycerin");
  assert.equal(applied[0].provenance.originalExtractedText, "Aqua,\nGlycerin");
  assert.equal(applied[0].provenance.extractionStatus, "partial");
  assert.equal(applied[0].provenance.userConfirmed, true);
  assert.equal(h.elements.dialog.open, false);
  assert.equal(JSON.stringify(h.products), before);
  h.controller.open("one");
  assert.equal(h.elements.useButton.hidden, true);
});

test("cancelled, stale, empty or deleted-product reviews cannot apply text", async () => {
  const h = harness();
  let calls = 0;
  h.controller.open("one", null, () => { calls++; return false; });
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  h.elements.correctedText.value = "";
  h.elements.reviewButton.dispatch("click");
  h.elements.confirmReadable.checked = true;
  h.elements.confirmPartial.checked = true;
  h.elements.useButton.dispatch("click");
  assert.match(h.elements.status.textContent, /empty/i);
  assert.equal(calls, 0);
  h.elements.correctedText.value = "Aqua";
  h.elements.reviewButton.dispatch("click");
  h.elements.correctedText.value = "Changed";
  h.elements.useButton.dispatch("click");
  assert.equal(calls, 0);
  h.elements.reviewButton.dispatch("click");
  h.elements.confirmReadable.checked = true;
  h.elements.confirmPartial.checked = true;
  h.elements.useButton.dispatch("click");
  assert.equal(calls, 1);
  assert.equal(h.elements.dialog.open, true);
  h.products.shift();
  h.elements.useButton.dispatch("click");
  assert.match(h.elements.status.textContent, /no longer on My Shelf/);
  assert.equal(calls, 1);
  h.elements.cancelButton.dispatch("click");
  assert.equal(h.elements.dialog.open, false);
});

test("confirmation requires readable text and explicit acknowledgement of incomplete or uncertain extraction", async () => {
  for (const extractionStatus of ["partial", "uncertain", "unreadable", "apparently_complete"]) {
    let applied;
    const h = harness({ fetchImpl: async () => ({ ok: true, json: async () => ({
      originalExtractedText: extractionStatus === "unreadable" ? "" : "Aqua",
      extractionStatus, uncertaintyNotes: [], unreadableSections: extractionStatus === "apparently_complete" ? [] : ["Obscured"],
      visibleTextConfidence: "low", extractionMethod: "ai_vision"
    }) }) });
    h.controller.open("two", null, (_id, _text, provenance) => { applied = provenance; return true; });
    await choose(h.elements.fileInput);
    h.elements.readyButton.dispatch("click");
    await new Promise(resolve => setImmediate(resolve));
    h.elements.correctedText.value = "";
    h.elements.reviewButton.dispatch("click");
    h.elements.useButton.dispatch("click");
    assert.match(h.elements.status.textContent, /empty/i);
    h.elements.correctedText.value = "Aqua; Unknown";
    h.elements.reviewButton.dispatch("click");
    h.elements.useButton.dispatch("click");
    assert.match(h.elements.status.textContent, /confirm.*packaging/i);
    h.elements.confirmReadable.checked = true;
    h.elements.useButton.dispatch("click");
    if (extractionStatus !== "apparently_complete") {
      assert.equal(applied, undefined);
      assert.match(h.elements.status.textContent, /acknowledge/i);
      h.elements.confirmPartial.checked = true;
      h.elements.useButton.dispatch("click");
    }
    assert.equal(applied.extractionStatus, extractionStatus);
    assert.equal(applied.userConfirmed, true);
    assert.equal(applied.originalExtractedText, extractionStatus === "unreadable" ? "" : "Aqua");
    assert.equal(applied.correctedText, "Aqua; Unknown");
    assert.deepEqual(Array.from(applied.unreadableSections), extractionStatus === "apparently_complete" ? [] : ["Obscured"]);
  }
});

test("confirmed capture saves atomically to the selected product with replacement approval and conservative provenance", () => {
  const start = html.indexOf("    function handleProductSubmit(event)");
  const end = html.indexOf("    function removeProduct(id)", start);
  const original = { id: "two", name: "Cream", brand: "Brand", category: "Skincare",
    ingredients: "Old", ingredientStatus: "verified", ingredientSource: "Old label",
    ingredientDateChecked: "2026-01-01", barcode: "123", custom: "preserved" };
  const other = { id: "one", name: "Other", ingredients: "Unchanged" };
  const state = { products: [other, original], routines: [{ name: "Morning", productIds: ["two"] }],
    preferences: "Sensitive", chatMessages: [{ role: "user", content: "Hello" }] };
  const before = JSON.stringify(state);
  const fields = {
    "#product-id": { value: "two" }, "#product-name": { value: "Cream" },
    "#product-brand": { value: "Brand" }, "#product-category": { value: "Skincare" },
    "#product-ingredients": { value: "Aqua; Unknown" }, "#product-barcode": { value: "123" },
    "#product-image": { value: "" }, "#product-quantity": { value: "" }, "#product-source": { value: "" },
    "#product-source-url": { value: "" }, "#product-verified": { checked: false },
    "#product-date-checked": { value: "" }, "#product-ingredient-status": { value: "verified" },
    "#product-ingredient-source": { value: "Old label" }, "#product-ingredient-date": { value: "2026-01-01" },
    "#product-form": { reportValidity: () => true }, "#product-dialog": { close() {} }
  };
  const provenance = { originalExtractedText: "Aqua", correctedText: "Aqua; Unknown", extractionStatus: "partial",
    uncertaintyNotes: ["Cut off"], unreadableSections: ["Lower line"], extractionMethod: "ai_vision",
    visibleTextConfidence: "low", userCorrected: true, userConfirmed: true };
  let approved = false;
  let writable = false;
  let writes = 0;
  const messages = [];
  const context = {
    state, pendingIngredientCapture: { productId: "two", correctedText: provenance.correctedText, provenance }, dateInputValue: value => value.slice(0, 10),
    window: { confirm: () => approved }, $: selector => fields[selector], showToast: message => messages.push(message),
    makeId: () => "new", updateIngredientStatusRequirements() {}, unlockedClubAchievementIds: () => [],
    saveData: () => { if (!writable) return false; writes++; return true; }, queueNewClubAchievements() {},
    renderClubAchievements() {}, renderAll() {}
  };
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.submit = handleProductSubmit;`, context);
  const submit = () => context.submit({ preventDefault() {} });
  submit();
  assert.equal(JSON.stringify(state), before);
  assert.equal(writes, 0);
  approved = true;
  submit();
  assert.equal(JSON.stringify(state), before);
  assert.equal(writes, 0);
  fields["#product-ingredients"].value = "Changed after confirmation";
  writable = true;
  submit();
  assert.equal(JSON.stringify(state), before);
  assert.match(messages.at(-1), /changed/i);
  fields["#product-ingredients"].value = provenance.correctedText;
  submit();
  assert.equal(writes, 1);
  assert.equal(state.products[0], other);
  assert.equal(state.products[1].ingredients, "Aqua; Unknown");
  assert.equal(state.products[1].ingredientStatus, "incomplete");
  assert.equal(state.products[1].ingredientSource, "");
  assert.equal(state.products[1].ingredientDateChecked, "");
  assert.equal(state.products[1].ingredientCapture, provenance);
  assert.equal(state.products[1].barcode, "123");
  assert.equal(state.products[1].custom, "preserved");
  assert.deepEqual(state.routines, [{ name: "Morning", productIds: ["two"] }]);
  assert.equal(state.preferences, "Sensitive");
  assert.deepEqual(state.chatMessages, [{ role: "user", content: "Hello" }]);
  assert.match(messages.at(-1), /saved for Cream/i);
});

test("the product submit handler persists the draft only on submit and keeps unrelated product data", () => {
  const start = html.indexOf("    function handleProductSubmit(event)");
  const end = html.indexOf("    function removeProduct(id)", start);
  assert.ok(start >= 0 && end > start);
  const original = { id: "two", name: "Cream", brand: "Brand", category: "Skincare",
    ingredients: "Old", ingredientStatus: "verified", ingredientSource: "Old label",
    ingredientDateChecked: "2026-01-01", barcode: "123456789012", custom: "preserved" };
  const state = { products: [original], routines: [{ name: "Morning", productIds: ["two"] }] };
  const fields = {
    "#product-id": { value: "two" }, "#product-name": { value: "Cream" },
    "#product-brand": { value: "Brand" }, "#product-category": { value: "Skincare" },
    "#product-ingredients": { value: "Aqua; Glycerin" }, "#product-barcode": { value: "123456789012" },
    "#product-image": { value: "" }, "#product-quantity": { value: "" }, "#product-source": { value: "" },
    "#product-source-url": { value: "" }, "#product-verified": { checked: false },
    "#product-date-checked": { value: "" }, "#product-ingredient-status": { value: "incomplete" },
    "#product-ingredient-source": { value: "" }, "#product-ingredient-date": { value: "" },
    "#product-form": { reportValidity: () => true }, "#product-dialog": { close() {} }
  };
  let writes = 0;
  const context = {
    state, pendingIngredientCapture: null, dateInputValue: value => value.slice(0, 10), window: { confirm: () => true }, $: selector => fields[selector], showToast() {}, makeId: () => "new",
    updateIngredientStatusRequirements() {}, unlockedClubAchievementIds: () => [],
    saveData: () => { writes++; return true; }, queueNewClubAchievements() {},
    renderClubAchievements() {}, renderAll() {}
  };
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.submit = handleProductSubmit;`, context);
  assert.equal(writes, 0);
  assert.equal(state.products[0].ingredients, "Old");
  context.submit({ preventDefault() {} });
  assert.equal(writes, 1);
  assert.equal(state.products[0].id, "two");
  assert.equal(state.products[0].ingredients, "Aqua; Glycerin");
  assert.equal(state.products[0].ingredientStatus, "incomplete");
  assert.equal(state.products[0].barcode, "123456789012");
  assert.equal(state.products[0].custom, "preserved");
  assert.deepEqual(state.routines, [{ name: "Morning", productIds: ["two"] }]);

  state.products[0].ingredientCapture = { originalExtractedText: "Previous capture", userConfirmed: true, extractionMethod: "ai_vision" };
  fields["#product-ingredients"].value = "New manually entered ingredients";
  context.submit({ preventDefault() {} });
  assert.equal(state.products[0].ingredients, "New manually entered ingredients");
  assert.equal("ingredientCapture" in state.products[0], false);
  assert.equal(state.products[0].barcode, "123456789012");
});

test("ingredient extraction handles 401 without applying stale results", async () => {
  let authError = null;
  let calls = 0;
  const h = harness({
    onAuthRequired: error => { authError = error; },
    fetchImpl: async () => {
      calls += 1;
      throw Object.assign(new Error("Your session has expired."), { code: "session_expired", status: 401 });
    }
  });
  h.controller.open("one");
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  await Promise.resolve();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(calls, 1);
  assert.equal(authError?.code, "session_expired");
  assert.equal(h.elements.originalText.textContent, "");
  assert.equal(h.elements.correctedText.value, "");
  assert.equal(h.elements.resultArea.hidden, true);
});

test("extraction keeps the original separate from corrections and blocks duplicate requests", async () => {
  let resolve;
  const calls = [];
  const h = harness({ fetchImpl: (url, options) => {
    calls.push({ url, options });
    return new Promise(done => { resolve = done; });
  } });
  const before = JSON.stringify(h.products);
  h.controller.open("one");
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  h.elements.readyButton.dispatch("click");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/ingredient-extraction");
  assert.equal(calls[0].options.body.type, "image/jpeg");
  assert.equal(h.elements.readyButton.disabled, true);
  resolve({ ok: true, json: async () => ({
    originalExtractedText: " Aqua,\r\nGlycerin ", extractionStatus: "uncertain",
    uncertaintyNotes: ["Blurred"], unreadableSections: ["End of label"], visibleTextConfidence: "low", extractionMethod: "ai_vision"
  }) });
  await new Promise(done => setImmediate(done));
  assert.equal(h.elements.originalText.textContent, " Aqua,\r\nGlycerin ");
  h.elements.correctedText.value = "Aqua, Glycerin";
  assert.equal(h.elements.originalText.textContent, " Aqua,\r\nGlycerin ");
  assert.match(h.elements.assessment.textContent, /Uncertain/);
  assert.match(h.elements.unreadable.textContent, /End of label/);
  h.elements.backButton.dispatch("click");
  assert.equal(h.elements.resultArea.hidden, true);
  assert.equal(h.elements.correctedText.value, "Aqua, Glycerin");
  h.elements.showResultButton.dispatch("click");
  assert.equal(h.elements.resultArea.hidden, false);
  assert.equal(JSON.stringify(h.products), before);
  h.elements.dialog.close();
  assert.equal(h.elements.originalText.textContent, "");
  assert.equal(h.elements.correctedText.value, "");
});

test("all extraction statuses and unreadable text remain clearly separate from editable corrections", async () => {
  const results = [
    { originalExtractedText: "Aqua,\nGlycerin", extractionStatus: "apparently_complete", uncertaintyNotes: [], unreadableSections: [], visibleTextConfidence: "high", extractionMethod: "ai_vision" },
    { originalExtractedText: "Aqua", extractionStatus: "partial", uncertaintyNotes: ["Lower edge is cut off"], unreadableSections: ["Lower edge"], visibleTextConfidence: "medium", extractionMethod: "ai_vision" },
    { originalExtractedText: "Aqua", extractionStatus: "uncertain", uncertaintyNotes: ["Text is blurred"], unreadableSections: ["One line"], visibleTextConfidence: "low", extractionMethod: "ai_vision" },
    { originalExtractedText: "", extractionStatus: "unreadable", uncertaintyNotes: ["Label is too blurry"], unreadableSections: ["Full ingredient panel"], visibleTextConfidence: "low", extractionMethod: "ai_vision" }
  ];
  const h = harness({ fetchImpl: async () => ({ ok: true, json: async () => results.shift() }) });
  h.controller.open("one");
  await choose(h.elements.fileInput);
  for (const [status, original, marker, note] of [
    ["apparently_complete", "Aqua,\nGlycerin", /Apparently complete/, /No additional limitations/],
    ["partial", "Aqua", /Partial/, /Lower edge is cut off/],
    ["uncertain", "Aqua", /Uncertain/, /Text is blurred/],
    ["unreadable", "", /Unreadable/, /Label is too blurry/]
  ]) {
    h.elements.readyButton.dispatch("click");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.elements.originalText.textContent, original);
    assert.equal(h.elements.assessment.dataset.extractionStatus, status);
    assert.match(h.elements.assessment.textContent, marker);
    assert.match(h.elements.uncertainty.textContent, note);
    assert.match(h.elements.unreadable.textContent, status === "apparently_complete" ? /No unclear sections/ : /Full ingredient panel|Lower edge|One line/);
    h.elements.correctedText.value = "User-entered text";
    h.elements.correctedText.dispatch("input");
    assert.equal(h.elements.originalText.textContent, original);
    assert.equal(h.elements.assessment.dataset.extractionStatus, status);
    assert.match(h.elements.unreadable.textContent, status === "apparently_complete" ? /No unclear sections/ : /Full ingredient panel|Lower edge|One line/);
    h.elements.correctedText.value = original;
  }
  assert.equal(JSON.stringify(h.products), JSON.stringify([
    { id: "one", name: "Serum", brand: "Example", ingredients: "Aqua", ingredientStatus: "verified" },
    { id: "two", name: "Cream", brand: "", ingredients: "", ingredientStatus: "incomplete" }
  ]));
});

test("correction guidance and editable field are sized and labelled for mobile review", () => {
  assert.match(html, /The original above stays unchanged/);
  assert.match(html, /unclear or unreadable text is not filled in automatically/);
  assert.match(html, /id="ingredient-capture-corrected"[^>]*rows="8"/);
  assert.match(html, /@media \(max-width: 600px\)[\s\S]*?\.ingredient-capture-result textarea \{ min-height: 190px[^}]*font-size: 16px/);
  assert.match(html, /id="ingredient-capture-assessment" class="ingredient-capture-assessment" role="status"/);
});

test("extraction handles unreadable, malformed, server and network responses", async () => {
  const responses = [
    { ok: true, json: async () => ({ originalExtractedText: "", extractionStatus: "unreadable", uncertaintyNotes: ["Blurred"],
      unreadableSections: ["Entire list"], visibleTextConfidence: "low", extractionMethod: "ai_vision" }) },
    { ok: true, json: async () => ({ originalExtractedText: "Aqua" }) },
    { ok: false, json: async () => ({ error: "Extraction timed out." }) }
  ];
  const h = harness({ fetchImpl: async () => {
    if (responses.length) return responses.shift();
    throw new Error("Network unavailable");
  } });
  h.controller.open("one");
  await choose(h.elements.fileInput);
  for (const expected of [/unverified/, /invalid/, /timed out/, /Network unavailable/]) {
    h.elements.readyButton.dispatch("click");
    await new Promise(done => setImmediate(done));
    assert.match(h.elements.status.textContent, expected);
  }
  assert.equal(h.elements.originalText.textContent, "");
  assert.equal(h.elements.resultArea.hidden, true);
});

test("a rate-limited extraction and failed retry never apply stale transcription", async () => {
  let requests = 0;
  let applied = 0;
  const failures = [];
  const h = harness({
    onExtractionFailure: id => failures.push(id),
    fetchImpl: async () => {
      requests++;
      if (requests === 2) return { ok: true, json: async () => ({
        originalExtractedText: "Aqua", extractionStatus: "partial", uncertaintyNotes: [],
        unreadableSections: ["Obscured"], visibleTextConfidence: "low", extractionMethod: "ai_vision"
      }) };
      return { ok: false, status: 429, json: async () => ({
        error: "The AI service is temporarily rate-limited. Please try again later."
      }) };
    }
  });
  const before = JSON.stringify(h.products);
  h.controller.open("one", null, () => { applied++; return true; });
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.match(h.elements.status.textContent, /Extraction failed; no new transcription.*rate-limited/i);
  assert.equal(h.elements.resultArea.hidden, true);
  assert.deepEqual(failures, ["one"]);
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  h.elements.correctedText.value = "Aqua; Glycerin";
  h.elements.reviewButton.dispatch("click");
  h.elements.confirmReadable.checked = true;
  h.elements.confirmPartial.checked = true;
  h.elements.readyButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.match(h.elements.status.textContent, /Extraction failed; no new transcription.*rate-limited/i);
  assert.equal(h.elements.resultArea.hidden, true);
  assert.equal(h.elements.matchingArea.hidden, true);
  assert.equal(h.elements.originalText.textContent, "");
  assert.equal(h.elements.correctedText.value, "");
  assert.equal(h.elements.assessment.dataset.extractionStatus, undefined);
  h.elements.showResultButton.dispatch("click");
  h.elements.useButton.dispatch("click");
  assert.equal(h.elements.resultArea.hidden, true);
  assert.equal(applied, 0);
  assert.deepEqual(failures, ["one", "one"]);
  h.elements.cancelButton.dispatch("click");
  assert.equal(JSON.stringify(h.products), before);
});

test("confirmation wording distinguishes ingredient checks from product-detail checks", () => {
  const wording = "I have checked the ingredient list against the product packaging and confirm that this transcription reflects what I can read. This is my confirmation only, not independent manufacturer verification.";
  const original = "I checked the product details against its packaging. Ingredient status is recorded separately; this is my confirmation, not an independent verification.";
  assert.match(html, /id="product-verified"[^>]*><span>[^<]*does not confirm the ingredient list/i);
  const confirmation = html.match(/<input id="ingredient-capture-confirm-readable"[^>]*><span>([^<]*)<\/span>/g);
  assert.deepEqual(confirmation, [`<input id="ingredient-capture-confirm-readable" type="checkbox"><span>${wording}</span>`]);
  assert.equal(html.includes(original), false);
  assert.equal(html.split(wording).length - 1, 1);
  assert.equal((html.match(/id="product-verified"/g) || []).length, 1);
});

test("saving unchanged ingredient text preserves prior provenance without recording a new capture", () => {
  const start = html.indexOf("    function handleProductSubmit(event)");
  const end = html.indexOf("    function removeProduct(id)", start);
  for (const priorCapture of [undefined, {
    originalExtractedText: "Aqua", correctedText: "Aqua", extractionStatus: "partial",
    extractionMethod: "ai_vision", userCorrected: false, userConfirmed: true
  }]) {
    const original = { id: "one", name: "Serum", brand: "Brand", category: "Skincare",
      ingredients: "Aqua", ingredientStatus: "unverified", ingredientSource: "Package",
      ingredientDateChecked: "2026-01-01", ...(priorCapture ? { ingredientCapture: priorCapture } : {}) };
    const state = { products: [original] };
    const fields = {
      "#product-id": { value: "one" }, "#product-name": { value: "Serum" }, "#product-brand": { value: "Brand" },
      "#product-category": { value: "Skincare" }, "#product-ingredients": { value: "Aqua" },
      "#product-barcode": { value: "" }, "#product-image": { value: "" }, "#product-quantity": { value: "" },
      "#product-source": { value: "" }, "#product-source-url": { value: "" }, "#product-date-checked": { value: "" },
      "#product-verified": { checked: true }, "#product-ingredient-status": { value: "unverified" },
      "#product-ingredient-source": { value: "Package" }, "#product-ingredient-date": { value: "2026-01-01" },
      "#product-form": { reportValidity: () => true }, "#product-dialog": { close() {} }
    };
    const context = {
      state, pendingIngredientCapture: null, dateInputValue: value => value.slice(0, 10), window: { confirm() { throw new Error("Unexpected replacement prompt"); } },
      $: selector => fields[selector], showToast() {}, makeId: () => "new",
      updateIngredientStatusRequirements() {}, unlockedClubAchievementIds: () => [], saveData: () => true,
      queueNewClubAchievements() {}, renderClubAchievements() {}, renderAll() {}
    };
    vm.runInNewContext(`${html.slice(start, end)}; globalThis.submit = handleProductSubmit;`, context);
    context.submit({ preventDefault() {} });
    assert.equal(state.products[0].ingredients, "Aqua");
    assert.equal(state.products[0].ingredientStatus, "unverified");
    assert.equal(state.products[0].ingredientSource, "Package");
    assert.equal(state.products[0].ingredientDateChecked, "2026-01-01");
    assert.equal(state.products[0].ingredientCapture, priorCapture);
    assert.equal(state.products[0].verificationStatus, "user_checked");
  }
});

test("ingredient provenance display distinguishes capture, source attribution and unknown legacy information", () => {
  const start = html.indexOf("    function ingredientProvenanceMarkup(product)");
  const end = html.indexOf("    function setProductCategory", start);
  assert.ok(start >= 0 && end > start);
  const context = {
    escapeHTML: value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]),
    formatDate: value => value
  };
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.render = ingredientProvenanceMarkup;`, context);
  const legacy = { ingredients: "Aqua" };
  const before = JSON.stringify(legacy);
  const legacyMarkup = context.render(legacy);
  assert.match(legacyMarkup, /origin unknown/);
  assert.match(legacyMarkup, /Incomplete or completeness unknown/);
  assert.match(legacyMarkup, /No source check recorded/);
  assert.match(legacyMarkup, /Manufacturer \/ independent verification<\/strong><br>Not recorded/);
  assert.doesNotMatch(legacyMarkup, /Ingredient source<\/strong>|Ingredient source checked<\/strong>/);
  assert.equal(JSON.stringify(legacy), before);
  const source = context.render({ ingredients: "Aqua", ingredientStatus: "verified", ingredientSource: "Package <source>", ingredientDateChecked: "2026-01-02" });
  assert.match(source, /checked against a recorded source by the user/);
  assert.match(source, /not independently verified/);
  assert.match(source, /Package &lt;source&gt;/);
  assert.match(source, /2026-01-02/);
  assert.match(source, /origin unknown/);
  assert.match(source, /Manufacturer \/ independent verification<\/strong><br>Not recorded/);
  assert.match(source, /safety, suitability, concentration or effectiveness/);
  for (const [status, label] of [["partial", "Partial"], ["uncertain", "Uncertain"], ["unreadable", "Unreadable"], ["apparently_complete", "Apparently complete"]]) {
    const markup = context.render({ ingredients: "Aqua", ingredientStatus: "incomplete",
      ingredientCapture: { extractionMethod: "ai_vision", originalExtractedText: "Aqua", correctedText: "Aqua",
        userCorrected: status === "partial", userConfirmed: status !== "uncertain", extractionStatus: status,
        unreadableSections: ["Hidden <line>"], uncertaintyNotes: ["Blurred"] } });
    assert.match(markup, /AI transcribed/);
    assert.match(markup, new RegExp(label));
    assert.match(markup, /Hidden &lt;line&gt;/);
    assert.match(markup, /Blurred/);
    assert.match(markup, status === "partial" ? /Corrected by the user/ : /No user correction recorded/);
    assert.match(markup, status === "uncertain" ? /Packaging confirmation<\/strong><br>Not recorded/ : /Confirmed by the user against packaging/);
    assert.match(markup, /Manufacturer \/ independent verification<\/strong><br>Not recorded/);
  }
  const stale = context.render({ ingredients: "New", ingredientCapture: { extractionMethod: "ai_vision", originalExtractedText: "Old", correctedText: "Old", userConfirmed: true } });
  assert.match(stale, /origin unknown/);
  assert.doesNotMatch(stale, /AI transcribed|Confirmed by the user against packaging/);
});

test("unrelated edits preserve capture provenance and recorded source date; changed text requires approval", () => {
  const start = html.indexOf("    function handleProductSubmit(event)");
  const end = html.indexOf("    function removeProduct(id)", start);
  const capture = { extractionMethod: "ai_vision", originalExtractedText: "Aqua", correctedText: "Aqua", userConfirmed: true };
  const original = { id: "one", name: "Serum", category: "Skincare", ingredients: "Aqua",
    ingredientStatus: "verified", ingredientSource: "Label", ingredientDateChecked: "2026-01-01T10:00:00Z",
    ingredientCapture: capture, custom: "kept" };
  const state = { products: [original] };
  const fields = {
    "#product-id": { value: "one" }, "#product-name": { value: "Updated" }, "#product-brand": { value: "" },
    "#product-category": { value: "Skincare" }, "#product-ingredients": { value: "Aqua" },
    "#product-barcode": { value: "" }, "#product-image": { value: "" }, "#product-quantity": { value: "" },
    "#product-source": { value: "" }, "#product-source-url": { value: "" }, "#product-date-checked": { value: "" },
    "#product-verified": { checked: false }, "#product-ingredient-status": { value: "verified" },
    "#product-ingredient-source": { value: "Label" }, "#product-ingredient-date": { value: "2026-01-01" },
    "#product-form": { reportValidity: () => true }, "#product-dialog": { close() {} }
  };
  let approved = false, writes = 0;
  const context = { state, pendingIngredientCapture: null, dateInputValue: value => value.slice(0, 10),
    window: { confirm: () => approved }, $: selector => fields[selector], showToast() {}, makeId: () => "new",
    updateIngredientStatusRequirements() {}, unlockedClubAchievementIds: () => [],
    saveData: () => { writes++; return true; }, queueNewClubAchievements() {}, renderClubAchievements() {}, renderAll() {} };
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.submit = handleProductSubmit;`, context);
  const submit = () => context.submit({ preventDefault() {} });
  submit();
  assert.equal(state.products[0].ingredientCapture, capture);
  assert.equal(state.products[0].ingredientDateChecked, "2026-01-01T10:00:00Z");
  assert.equal(state.products[0].ingredientSource, "Label");
  assert.equal(state.products[0].ingredientStatus, "verified");
  assert.equal(state.products[0].custom, "kept");
  fields["#product-ingredients"].value = "New";
  submit();
  assert.equal(writes, 1);
  assert.equal(state.products[0].ingredients, "Aqua");
  approved = true;
  submit();
  assert.equal(writes, 2);
  assert.equal(state.products[0].ingredients, "New");
  assert.equal(state.products[0].ingredientStatus, "incomplete");
  assert.equal(state.products[0].ingredientSource, "");
  assert.equal(state.products[0].ingredientDateChecked, "");
  assert.equal(state.products[0].ingredientCapture, undefined);
  assert.equal(state.products[0].custom, "kept");
});

test("closing during extraction aborts and cannot restore a result", async () => {
  let resolve;
  let signal;
  const h = harness({ fetchImpl: (_url, options) => {
    signal = options.signal;
    return new Promise(done => { resolve = done; });
  } });
  h.controller.open("one");
  await choose(h.elements.fileInput);
  h.elements.readyButton.dispatch("click");
  h.elements.dialog.close();
  assert.equal(signal.aborted, true);
  resolve({ ok: true, json: async () => ({}) });
  await new Promise(done => setImmediate(done));
  assert.equal(h.elements.resultArea.hidden, true);
  assert.equal(h.elements.originalText.textContent, "");
});
