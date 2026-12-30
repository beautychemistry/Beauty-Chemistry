import assert from "node:assert/strict";
import { test } from "node:test";
import "../ingredient-connections.js";
import "../shelf-scan.js";

const { createBatchAddHandler, createController, prepareImage } = globalThis.BeautyChemistryShelfScan;
const findExactProductMatches = globalThis.BeautyChemistryIngredients.findExactProductMatches;

function fakeElement() {
  const listeners = new Map();
  const classes = new Set();
  return {
    hidden: true,
    disabled: false,
    value: "",
    textContent: "",
    innerHTML: "",
    files: [],
    classList: {
      toggle(name, enabled) {
        if (enabled) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      }
    },
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeAttribute(name) {
      if (name === "src") delete this.src;
    },
    querySelector() {
      return null;
    },
    dispatch(name, event = {}) {
      listeners.get(name)?.(event);
    }
  };
}

function createHarness(overrides = {}) {
  const elements = {
    fileInput: fakeElement(),
    markerLayer: fakeElement(),
    previewArea: fakeElement(),
    previewImage: fakeElement(),
    scanButton: fakeElement(),
    removeButton: fakeElement(),
    status: fakeElement(),
    results: fakeElement(),
    resultSummary: fakeElement(),
    candidateList: fakeElement(),
    batchControls: fakeElement(),
    selectedCount: fakeElement(),
    selectAllButton: fakeElement(),
    deselectAllButton: fakeElement(),
    reviewBatchButton: fakeElement(),
    batchReview: fakeElement(),
    batchReviewList: fakeElement(),
    returnToCandidatesButton: fakeElement(),
    addBatchButton: fakeElement(),
    batchStatus: fakeElement(),
    batchSuccess: fakeElement(),
    batchSuccessMessage: fakeElement(),
    batchSuccessDetails: fakeElement(),
    viewShelfButton: fakeElement()
  };
  const controller = createController({
    ...elements,
    findExactProductMatches,
    createObjectURL: () => "blob:temporary-photo",
    revokeObjectURL: () => {},
    prepare: async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9])], { type: "image/jpeg" }),
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ candidates: [] })
    }),
    ...overrides
  });
  return { elements, controller };
}

function suggestion(overrides = {}) {
  return {
    name: null,
    brand: "Example Beauty",
    productType: "moisturiser",
    category: "Skincare",
    sizeVariant: null,
    description: 'An ivory tube <img src=x onerror="alert(1)">.',
    position: { x: 0.1, y: 0.2, width: 0.3, height: 0.5 },
    confidence: "medium",
    fieldOrigins: {
      name: "unknown",
      brand: "visible_text",
      productType: "visual_inference",
      category: "visual_inference",
      sizeVariant: "unknown"
    },
    visibleText: ["EXAMPLE BEAUTY"],
    needsReview: ["name", "category"],
    uncertainty: "Product name is not legible.",
    ...overrides
  };
}

function identifiedSuggestion(name, overrides = {}) {
  return suggestion({
    name,
    confidence: "high",
    category: "Skincare",
    visibleText: ["EXAMPLE BEAUTY", name],
    needsReview: [],
    fieldOrigins: {
      name: "visible_text",
      brand: "visible_text",
      productType: "visual_inference",
      category: "visual_inference",
      sizeVariant: "unknown"
    },
    ...overrides
  });
}

test("Shelf Scan accepts image selections, rejects unsupported files, and can clear a preview", () => {
  const revoked = [];
  const { elements, controller } = createHarness({
    createObjectURL: () => "blob:preview",
    revokeObjectURL: url => revoked.push(url)
  });
  assert.equal(controller.selectFile({ type: "application/pdf", size: 20 }), false);
  assert.match(elements.status.textContent, /Choose a supported photo/);
  assert.equal(elements.scanButton.disabled, true);

  assert.equal(controller.selectFile({ type: "image/jpeg", size: 30 }), true);
  assert.equal(elements.previewArea.hidden, false);
  assert.equal(elements.previewImage.src, "blob:preview");
  assert.equal(elements.scanButton.disabled, false);

  controller.clear();
  assert.equal(elements.previewArea.hidden, true);
  assert.equal(elements.scanButton.disabled, true);
  assert.deepEqual(revoked, ["blob:preview"]);
});

test("the dedicated camera input and camera-roll input share the same temporary review flow", () => {
  const cameraInput = fakeElement();
  const { elements, controller } = createHarness({ cameraInput });
  cameraInput.files = [{ type: "image/jpeg", size: 50 }];
  cameraInput.dispatch("change");
  assert.equal(elements.previewArea.hidden, false);
  assert.equal(elements.scanButton.disabled, false);
  assert.equal(cameraInput.value, "");
  assert.equal(elements.fileInput.value, "");
  controller.clear();
});

test("expired Shelf Scan returns one 401 and does not repeat the paid request", async () => {
  let calls = 0;
  let authError = null;
  const { elements, controller } = createHarness({
    onAuthRequired: error => { authError = error; },
    fetchImpl: async () => {
      calls += 1;
      return {
        ok: false,
        status: 401,
        json: async () => ({ error: "Authentication is required." })
      };
    }
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  assert.equal(calls, 1);
  assert.equal(authError?.code, "session_expired");
  assert.match(elements.status.textContent, /session has expired/i);
});

test("candidate details can be edited in temporary memory and marking unidentified clears suggestions", async () => {
  const { elements, controller } = createHarness({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        candidates: [suggestion({
          name: "Calm Cream",
          confidence: "medium",
          fieldOrigins: {
            name: "visible_text",
            brand: "visible_text",
            productType: "visual_inference",
            category: "visual_inference",
            sizeVariant: "unknown"
          }
        })]
      })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  const input = {
    value: "Corrected product",
    dataset: { scanCandidate: "0", candidateField: "name" },
    closest() { return this; }
  };
  elements.candidateList.dispatch("input", { target: input });
  assert.equal(controller.getCandidates()[0].name, "Corrected product");
  assert.ok(controller.getCandidates()[0].manualFields.has("name"));
  assert.equal(controller.getCandidates()[0].confidence, "needs_review");

  const markUnidentified = {
    dataset: { unidentifyCandidate: "0" },
    hasAttribute(name) { return name === "data-unidentify-candidate"; },
    closest() { return this; }
  };
  elements.candidateList.dispatch("click", { target: markUnidentified });
  assert.equal(controller.getCandidates()[0].name, "");
  assert.equal(controller.getCandidates()[0].brand, "");
  assert.equal(controller.getCandidates()[0].confidence, "needs_review");
  assert.match(elements.candidateList.innerHTML, /Product 1 · identification unclear/);
});

test("candidate removal updates temporary review cards and numbered position markers", async () => {
  const first = suggestion({
    name: "Calm Cream",
    confidence: "high",
    position: { x: 0.1, y: 0.1, width: 0.25, height: 0.4 },
    fieldOrigins: {
      name: "visible_text", brand: "visible_text", productType: "visible_text",
      category: "visual_inference", sizeVariant: "unknown"
    }
  });
  const second = suggestion({
    name: "Bright Serum",
    brand: "Other Beauty",
    confidence: "medium",
    position: { x: 0.6, y: 0.2, width: 0.2, height: 0.5 },
    fieldOrigins: {
      name: "visible_text", brand: "visible_text", productType: "visual_inference",
      category: "visual_inference", sizeVariant: "unknown"
    }
  });
  const { elements, controller } = createHarness({
    fetchImpl: async () => ({ ok: true, json: async () => ({ candidates: [first, second] }) })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  assert.equal((elements.markerLayer.innerHTML.match(/class="shelf-scan-marker"/g) || []).length, 2);
  assert.match(elements.markerLayer.innerHTML, /aria-label="Go to product suggestion 1"/);

  const remove = {
    dataset: { removeCandidate: "0" },
    hasAttribute(name) { return name === "data-remove-candidate"; },
    closest() { return this; }
  };
  elements.candidateList.dispatch("click", { target: remove });
  assert.equal(controller.getCandidates().length, 1);
  assert.equal(controller.getCandidates()[0].name, "Bright Serum");
  assert.equal((elements.markerLayer.innerHTML.match(/class="shelf-scan-marker"/g) || []).length, 1);
  assert.match(elements.markerLayer.innerHTML, /Go to product suggestion 1/);
});

test("batch selection is deliberate and select-all ignores unidentified suggestions", async () => {
  const { elements, controller } = createHarness({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        candidates: [
          identifiedSuggestion("Calm Cream"),
          suggestion({ name: "", category: "Skincare" }),
          identifiedSuggestion("Bright Serum", { confidence: "needs_review", needsReview: ["brand"] }),
          identifiedSuggestion("Missing Category", { category: "" })
        ]
      })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();

  assert.equal(controller.getCandidates().every(candidate => !candidate.selected), true);
  assert.equal(elements.selectedCount.textContent, "0 selected");
  assert.match(elements.candidateList.innerHTML, /data-batch-select="1" disabled/);

  controller.selectAll();
  assert.deepEqual(controller.getCandidates().map(candidate => candidate.selected), [true, false, true, false]);
  assert.equal(elements.selectedCount.textContent, "2 selected");
  controller.deselectAll();
  assert.deepEqual(controller.getCandidates().map(candidate => candidate.selected), [false, false, false, false]);

  controller.getCandidates()[0].selected = true;
  controller.reviewSelected();
  assert.equal(elements.batchReview.hidden, false);
  assert.equal(elements.candidateList.hidden, true);
  controller.returnToCandidates();
  assert.equal(controller.getCandidates()[0].selected, true);
  assert.equal(elements.batchReview.hidden, true);
});

test("marking a candidate unidentified prevents selection", async () => {
  const { elements, controller } = createHarness({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ candidates: [identifiedSuggestion("Calm Cream")] })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  controller.getCandidates()[0].selected = true;
  elements.candidateList.dispatch("click", {
    target: {
      dataset: { unidentifyCandidate: "0" },
      hasAttribute: name => name === "data-unidentify-candidate",
      closest() { return this; }
    }
  });
  assert.equal(controller.getCandidates()[0].unidentified, true);
  assert.equal(controller.getCandidates()[0].selected, false);
  assert.match(elements.candidateList.innerHTML, /data-batch-select="0" disabled/);
});

test("pre-add review shows missing fields and keeps selections when returning to edit", async () => {
  const { elements, controller } = createHarness({
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        candidates: [identifiedSuggestion("Calm Cream", { category: "" })]
      })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  elements.candidateList.dispatch("change", {
    target: {
      dataset: { batchSelect: "0" },
      checked: true,
      closest(selector) { return selector === "[data-batch-select]" ? this : null; }
    }
  });
  controller.reviewSelected();

  assert.match(elements.batchReviewList.innerHTML, /Category required/);
  assert.match(elements.batchReviewList.innerHTML, /Ingredients not provided; ingredient information will remain incomplete/);
  assert.equal(elements.addBatchButton.disabled, true);
  controller.returnToCandidates();
  assert.equal(controller.getCandidates()[0].selected, true);
});

test("possible exact duplicates require a choice and never overwrite the existing product", async () => {
  const existing = {
    id: "saved-1", name: "Calm Cream", brand: "Example Beauty", category: "Skincare",
    ingredients: "Glycerin", ingredientStatus: "unverified", customField: "preserve me"
  };
  let additions = 0;
  const { elements, controller } = createHarness({
    getProducts: () => [existing],
    onBatchAdd: async entries => {
      additions += 1;
      assert.equal(entries[0].duplicateAction, "add_anyway");
      return { ok: true, addedCount: 1, skippedCount: 0 };
    },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ candidates: [identifiedSuggestion("Calm Cream")] })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  assert.equal(additions, 0, "scanning alone must not save products");
  controller.selectAll();
  controller.reviewSelected();
  assert.match(elements.batchReviewList.innerHTML, /Possible exact duplicate/);
  assert.equal(elements.addBatchButton.disabled, true);

  elements.batchReviewList.dispatch("change", {
    target: {
      dataset: { batchDuplicate: "0" },
      value: "add_anyway",
      closest(selector) { return selector === "[data-batch-duplicate]" ? this : null; }
    }
  });
  assert.equal(additions, 0, "review and duplicate choices must not save products");
  assert.equal(elements.addBatchButton.disabled, false);
  elements.addBatchButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(additions, 1);
  assert.equal(elements.batchSuccess.hidden, false);
  assert.match(elements.batchSuccessMessage.textContent, /Your shelf just got bigger/);
  assert.equal(existing.customField, "preserve me");
  assert.equal(existing.ingredients, "Glycerin");
});

test("batch persistence is atomic, keeps unverified ingredients empty, and skips exact duplicates", async () => {
  const existing = {
    id: "saved-1", name: "Calm Cream", brand: "Example Beauty", category: "Skincare",
    ingredients: "Glycerin", ingredientStatus: "unverified", barcode: "123456789012"
  };
  let products = [existing];
  let writes = 0;
  const addBatch = createBatchAddHandler({
    getProducts: () => products,
    setProducts: value => { products = value; },
    createProduct: ({ candidate, index }) => ({
      id: `new-${index}`,
      name: candidate.name,
      brand: candidate.brand,
      category: candidate.category,
      ingredients: "",
      ingredientStatus: "incomplete",
      ingredientSource: "",
      barcode: ""
    }),
    persist: () => { writes += 1; return true; },
    findExactProductMatches
  });
  const duplicateEntry = {
    index: 0,
    candidate: { name: "Calm Cream", brand: "Example Beauty", category: "Skincare" },
    duplicateAction: "review"
  };

  const review = await addBatch([duplicateEntry]);
  assert.equal(review.ok, false);
  assert.equal(review.needsDuplicateReview, true);
  assert.equal(products.length, 1);
  assert.equal(writes, 0);

  const skipped = await addBatch([{ ...duplicateEntry, duplicateAction: "skip" }]);
  assert.deepEqual(skipped, { ok: true, addedCount: 0, skippedCount: 1 });
  assert.equal(products.length, 1);
  assert.equal(writes, 0);

  const added = await addBatch([{ ...duplicateEntry, duplicateAction: "add_anyway" }]);
  assert.equal(added.ok, true);
  assert.equal(added.addedCount, 1);
  assert.equal(products.length, 2);
  assert.equal(products[0], existing);
  assert.equal(products[0].barcode, "123456789012");
  assert.equal(products[1].ingredients, "");
  assert.equal(products[1].ingredientStatus, "incomplete");
  assert.equal(products[1].ingredientSource, "");
  assert.equal(products[1].barcode, "");

  const repeated = await addBatch([{
    index: 1,
    candidate: { name: "Calm Cream", brand: "Example Beauty", category: "Skincare" },
    duplicateAction: "review"
  }]);
  assert.equal(repeated.needsDuplicateReview, true);
  assert.equal(products.length, 2);
});

test("failed batch persistence rolls back the complete in-memory product update", async () => {
  const existing = [{ id: "saved-1", name: "Saved serum", category: "Skincare" }];
  let products = existing;
  const addBatch = createBatchAddHandler({
    getProducts: () => products,
    setProducts: value => { products = value; },
    createProduct: ({ candidate }) => ({
      id: "new-1", name: candidate.name, brand: candidate.brand, category: candidate.category
    }),
    persist: () => false,
    findExactProductMatches
  });

  const result = await addBatch([{
    index: 0,
    candidate: { name: "New serum", brand: "New brand", category: "Skincare" },
    duplicateAction: "review"
  }]);
  assert.equal(result.ok, false);
  assert.match(result.error, /Nothing from this batch was added/);
  assert.equal(products, existing);
});

test("repeated batch submission is blocked while the first save is pending", async () => {
  let releaseSave;
  let calls = 0;
  const { controller } = createHarness({
    onBatchAdd: () => {
      calls += 1;
      return new Promise(resolve => { releaseSave = () => resolve({ ok: true, addedCount: 1, skippedCount: 0 }); });
    },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ candidates: [identifiedSuggestion("Calm Cream")] })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  controller.selectAll();
  controller.reviewSelected();
  const firstSubmission = controller.addSelectedBatch();
  const secondSubmission = controller.addSelectedBatch();
  assert.equal(calls, 1);
  releaseSave();
  await Promise.all([firstSubmission, secondSubmission]);
  assert.equal(calls, 1);
});

test("batch save rechecks duplicates immediately before persistence and preserves selections", async () => {
  let products = [];
  let writes = 0;
  const addBatch = createBatchAddHandler({
    getProducts: () => products,
    setProducts: value => { products = value; },
    createProduct: ({ candidate, index }) => ({
      id: `new-${index}`, name: candidate.name, brand: candidate.brand, category: candidate.category
    }),
    persist: () => { writes += 1; return true; },
    findExactProductMatches
  });
  const appearingDuplicate = {
    id: "just-added", name: "Calm Cream", brand: "Example Beauty", category: "Skincare"
  };
  const { elements, controller } = createHarness({
    getProducts: () => products,
    onBatchAdd: entries => {
      products.push(appearingDuplicate);
      return addBatch(entries);
    },
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ candidates: [identifiedSuggestion("Calm Cream")] })
    })
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  controller.selectAll();
  controller.reviewSelected();
  elements.addBatchButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(writes, 0);
  assert.equal(products.length, 1);
  assert.equal(controller.getCandidates()[0].selected, true);
  assert.match(elements.batchStatus.textContent, /shelf changed while you were reviewing/i);
  assert.match(elements.batchReviewList.innerHTML, /Possible exact duplicate/);
  assert.equal(elements.addBatchButton.disabled, true);
});

test("retry uses the existing photo once and preserves manual corrections", async () => {
  let calls = 0;
  let confirmations = 0;
  let initialHeaders;
  let retryHeaders;
  const original = suggestion({
    name: "Calm Cream",
    confidence: "medium",
    position: { x: 0.1, y: 0.2, width: 0.3, height: 0.5 },
    fieldOrigins: {
      name: "visible_text", brand: "visible_text", productType: "visual_inference",
      category: "visual_inference", sizeVariant: "unknown"
    }
  });
  const improved = suggestion({
    name: "Calm Barrier Cream",
    brand: "AI Brand Correction",
    confidence: "high",
    position: { x: 0.11, y: 0.2, width: 0.29, height: 0.5 },
    fieldOrigins: {
      name: "visible_text", brand: "visible_text", productType: "visible_text",
      category: "visual_inference", sizeVariant: "visible_text"
    }
  });
  const { elements, controller } = createHarness({
    confirmImpl: message => {
      confirmations += 1;
      assert.match(message, /manual corrections will be kept/);
      return true;
    },
    fetchImpl: async (_url, options) => {
      calls += 1;
      if (calls === 1) {
        initialHeaders = options.headers;
        return { ok: true, json: async () => ({ candidates: [original] }) };
      }
      retryHeaders = options.headers;
      return { ok: true, json: async () => ({ candidates: [improved] }) };
    }
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  const brandInput = {
    value: "My corrected brand",
    dataset: { scanCandidate: "0", candidateField: "brand" },
    closest() { return this; }
  };
  elements.candidateList.dispatch("input", { target: brandInput });
  const retryButton = {
    dataset: { retryCandidate: "0" },
    hasAttribute(name) { return name === "data-retry-candidate"; },
    closest() { return this; }
  };
  elements.candidateList.dispatch("click", { target: retryButton });
  await new Promise(resolve => setImmediate(resolve));

  const candidate = controller.getCandidates()[0];
  assert.equal(calls, 2);
  assert.equal(confirmations, 1);
  assert.ok(retryHeaders["x-shelf-scan-focus"]);
  assert.equal(retryHeaders["x-beauty-request-id"], initialHeaders["x-beauty-request-id"]);
  assert.equal(candidate.name, "Calm Barrier Cream");
  assert.equal(candidate.brand, "My corrected brand");
  assert.ok(candidate.manualFields.has("brand"));
  assert.equal(candidate.confidence, "needs_review");
  assert.match(candidate.retryMessage, /details you edited were kept/);
  assert.match(elements.candidateList.innerHTML, /My corrected brand/);

  elements.candidateList.dispatch("click", { target: retryButton });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
});

test("retry uses visible clues when location is unavailable and refuses an unidentifiable target", async () => {
  let calls = 0;
  const { elements, controller } = createHarness({
    fetchImpl: async (_url, options) => {
      calls += 1;
      if (calls === 1) {
        return {
          ok: true,
          json: async () => ({
            candidates: [suggestion({
              name: "",
              position: null,
              confidence: "needs_review",
              visibleText: ["EXAMPLE BEAUTY", "CALM CREAM"],
              fieldOrigins: {
                name: "unknown", brand: "visible_text", productType: "visual_inference",
                category: "visual_inference", sizeVariant: "unknown"
              }
            })]
          })
        };
      }
      const focus = JSON.parse(options.headers["x-shelf-scan-focus"]);
      assert.equal(focus.position, null);
      assert.deepEqual(focus.visibleText, ["EXAMPLE BEAUTY", "CALM CREAM"]);
      return {
        ok: true,
        json: async () => ({
          candidates: [suggestion({
            name: "Calm Cream",
            position: null,
            confidence: "medium",
            visibleText: ["EXAMPLE BEAUTY", "CALM CREAM"]
          })]
        })
      };
    }
  });
  controller.selectFile({ type: "image/jpeg", size: 100 });
  await controller.scan();
  const retryButton = {
    dataset: { retryCandidate: "0" },
    hasAttribute(name) { return name === "data-retry-candidate"; },
    closest() { return this; }
  };
  elements.candidateList.dispatch("click", { target: retryButton });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
  assert.equal(controller.getCandidates()[0].name, "Calm Cream");
  assert.match(controller.getCandidates()[0].retryMessage, /details you edited were kept/);

  let noClueCalls = 0;
  const noClues = createHarness({
    fetchImpl: async () => {
      noClueCalls += 1;
      return {
        ok: true,
        json: async () => ({
          candidates: [suggestion({
            name: "",
            brand: "",
            productType: "",
            category: "",
            position: null,
            visibleText: [],
            confidence: "needs_review",
            fieldOrigins: {
              name: "unknown", brand: "unknown", productType: "unknown",
              category: "unknown", sizeVariant: "unknown"
            }
          })]
        })
      };
    }
  });
  noClues.controller.selectFile({ type: "image/jpeg", size: 100 });
  await noClues.controller.scan();
  noClues.elements.candidateList.dispatch("click", { target: retryButton });
  assert.equal(noClueCalls, 1);
  assert.equal(noClues.controller.getCandidates()[0].retryUsed, false);
  assert.match(noClues.controller.getCandidates()[0].retryMessage, /no clear location or readable product clue/);
});

test("Shelf Scan keeps AI results temporary and renders uncertainty without unsafe markup", async () => {
  const savedData = new Map([
    ["beautyChemistryData", JSON.stringify({ products: [{ id: "saved-1", name: "Existing cream" }], routines: [] })],
    ["beautyChemistryClub", JSON.stringify({ diaryEntries: [{ id: "club-1" }] })]
  ]);
  const storage = {
    getItem: key => savedData.get(key) ?? null,
    setItem: (key, value) => savedData.set(key, value),
    removeItem: key => savedData.delete(key)
  };
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  const before = new Map(savedData);
  try {
    const { elements, controller } = createHarness({
      fetchImpl: async (url, options) => {
        assert.equal(url, "/api/shelf-scan");
        assert.equal(options.method, "POST");
        assert.equal(options.headers["content-type"], "image/jpeg");
        return {
          ok: true,
          json: async () => ({ candidates: [suggestion()] })
        };
      }
    });
    controller.selectFile({ type: "image/heic", size: 200 });
    await controller.scan();

    assert.equal(controller.getCandidates().length, 1);
    assert.equal(elements.results.hidden, false);
    assert.match(elements.resultSummary.textContent, /Nothing has been added to My Shelf/);
    assert.match(elements.candidateList.innerHTML, /Needs review/);
    assert.match(elements.candidateList.innerHTML, /identification unclear/);
    assert.match(elements.candidateList.innerHTML, /&lt;img src=x onerror=/);
    assert.doesNotMatch(elements.candidateList.innerHTML, /<img src=x/);
    assert.deepEqual(savedData, before);
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage);
    else delete globalThis.localStorage;
  }
});

test("Shelf Scan gives a retry message when no packages are detected", async () => {
  const { elements, controller } = createHarness();
  controller.selectFile({ type: "image/png", size: 100 });
  await controller.scan();
  assert.match(elements.resultSummary.textContent, /No distinct product packages were identified/);
  assert.match(elements.candidateList.innerHTML, /choose another image and try again/i);
});

test("Shelf Scan does not upload a compressed image larger than 4 MB", async () => {
  let called = false;
  const { elements, controller } = createHarness({
    prepare: async () => new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "image/jpeg" }),
    fetchImpl: async () => {
      called = true;
      return { ok: true, json: async () => ({ candidates: [] }) };
    }
  });
  controller.selectFile({ type: "image/png", size: 100 });
  await controller.scan();
  assert.match(elements.status.textContent, /smaller than 4 MB/);
  assert.equal(called, false);
});

test("photo preparation rejects non-image formats and oversized source files", async () => {
  await assert.rejects(
    prepareImage({ type: "application/pdf", size: 100 }),
    /Choose a supported photo/
  );
  await assert.rejects(
    prepareImage({ type: "image/jpeg", size: 25 * 1024 * 1024 + 1 }),
    /smaller than 25 MB/
  );
});
