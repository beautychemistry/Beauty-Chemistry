(function (global) {
  "use strict";

  const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
  const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
  const MAX_IMAGE_DIMENSION = 2048;
  const MAX_DECODED_PIXELS = 60_000_000;
  const CATEGORY_LABELS = {
    name: "Product name",
    brand: "Brand",
    productType: "Product type",
    category: "Category",
    sizeVariant: "Size or variant",
    position: "Image position"
  };
  const PRODUCT_CATEGORIES = ["Skincare", "Makeup", "Haircare", "Body care", "Tanning", "Fragrance", "Other"];

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function imageError(message) {
    return new Error(message);
  }

  async function decodeImage(file) {
    if (typeof global.createImageBitmap === "function") {
      try {
        const bitmap = await global.createImageBitmap(file);
        return { image: bitmap, release: () => bitmap.close?.() };
      } catch {
        // Fall through to the browser's image element decoder.
      }
    }

    if (typeof global.Image !== "function" || !global.URL?.createObjectURL) {
      throw imageError("This browser could not open the selected photo. Try a JPEG or PNG image.");
    }
    const url = global.URL.createObjectURL(file);
    try {
      const image = new global.Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(imageError("This photo could not be opened. Try another image."));
        image.src = url;
      });
      return { image, release: () => global.URL.revokeObjectURL(url) };
    } catch (error) {
      global.URL.revokeObjectURL(url);
      throw error;
    }
  }

  function encodeJPEG(canvas, quality) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(blob => blob
          ? resolve(blob)
          : reject(imageError("The selected photo could not be compressed. Try another image.")), "image/jpeg", quality);
      } catch {
        reject(imageError("The selected photo could not be compressed. Try another image."));
      }
    });
  }

  async function prepareImage(file) {
    if (!file || typeof file.type !== "string" ||
        !file.type.toLowerCase().startsWith("image/") ||
        file.type.toLowerCase() === "image/svg+xml") {
      throw imageError("Choose a supported photo file, such as JPEG, PNG, WebP or HEIC.");
    }
    if (!Number.isFinite(file.size) || file.size <= 0) {
      throw imageError("The selected photo is empty. Choose another image.");
    }
    if (file.size > MAX_SOURCE_BYTES) {
      throw imageError("Choose a photo smaller than 25 MB.");
    }
    if (!global.document?.createElement) {
      throw imageError("Photo processing is unavailable in this browser.");
    }

    const decoded = await decodeImage(file);
    try {
      const { image } = decoded;
      const sourceWidth = image.width || image.naturalWidth;
      const sourceHeight = image.height || image.naturalHeight;
      if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) ||
          sourceWidth < 1 || sourceHeight < 1 ||
          sourceWidth * sourceHeight > MAX_DECODED_PIXELS) {
        throw imageError("This photo's dimensions are too large to process safely. Choose a smaller image.");
      }

      const initialScale = Math.min(1, MAX_IMAGE_DIMENSION / sourceWidth, MAX_IMAGE_DIMENSION / sourceHeight);
      let width = Math.max(1, Math.round(sourceWidth * initialScale));
      let height = Math.max(1, Math.round(sourceHeight * initialScale));
      while (true) {
        const canvas = global.document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw imageError("Photo processing is unavailable in this browser.");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);

        for (const quality of [0.84, 0.76, 0.68]) {
          const compressed = await encodeJPEG(canvas, quality);
          if (compressed.size <= MAX_UPLOAD_BYTES) return compressed;
        }
        if (Math.max(width, height) <= 1280) {
          throw imageError("This photo could not be compressed below the 4 MB upload limit. Choose another image.");
        }
        const scale = Math.max(1280 / Math.max(width, height), 0.82);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
    } finally {
      decoded.release();
    }
  }

  function originLabel(origin) {
    if (origin === "visible_text") return "read from visible text";
    if (origin === "visual_inference") return "visual inference";
    return "not clear";
  }

  function confidenceLabel(confidence) {
    if (confidence === "high") return "High confidence · check the label";
    if (confidence === "medium") return "Medium confidence · check the details";
    return "Needs review";
  }

  function normalizedLabel(value) {
    return String(value || "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  function validPosition(position) {
    return Boolean(position &&
      [position.x, position.y, position.width, position.height]
        .every(value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1) &&
      position.width > 0 && position.height > 0 &&
      position.x + position.width <= 1 && position.y + position.height <= 1);
  }

  function boxesOverlap(left, right) {
    if (!validPosition(left) || !validPosition(right)) return 0;
    const width = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
    const height = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
    const intersection = width * height;
    const union = left.width * left.height + right.width * right.height - intersection;
    return union > 0 ? intersection / union : 0;
  }

  function normalizeCandidate(candidate) {
    const fieldOrigins = candidate.fieldOrigins && typeof candidate.fieldOrigins === "object"
      ? candidate.fieldOrigins
      : {};
    const name = typeof candidate.name === "string" ? candidate.name : "";
    const brand = typeof candidate.brand === "string" ? candidate.brand : "";
    const productType = typeof candidate.productType === "string" ? candidate.productType : "";
    const category = PRODUCT_CATEGORIES.includes(candidate.category) ? candidate.category : "";
    const sizeVariant = typeof candidate.sizeVariant === "string" ? candidate.sizeVariant : "";
    const visibleText = Array.isArray(candidate.visibleText) ? candidate.visibleText.filter(value => typeof value === "string") : [];
    const normalizedName = normalizedLabel(name);
    const normalizedBrand = normalizedLabel(brand);
    const identityVisible = Boolean(normalizedName && normalizedBrand &&
      fieldOrigins.name === "visible_text" && fieldOrigins.brand === "visible_text" &&
      visibleText.some(line => normalizedLabel(line).includes(normalizedName)) &&
      visibleText.some(line => normalizedLabel(line).includes(normalizedBrand)));
    const confidence = !identityVisible ? "needs_review"
      : candidate.confidence === "high" ? "high"
        : candidate.confidence === "medium" ? "medium" : "needs_review";
    const needsReview = new Set(Array.isArray(candidate.needsReview)
      ? candidate.needsReview.filter(value => CATEGORY_LABELS[value])
      : []);
    if (!name || fieldOrigins.name !== "visible_text") needsReview.add("name");
    if (!brand || fieldOrigins.brand !== "visible_text") needsReview.add("brand");
    if (!productType || fieldOrigins.productType === "unknown") needsReview.add("productType");
    if (!category || fieldOrigins.category === "unknown") needsReview.add("category");
    if (!sizeVariant || fieldOrigins.sizeVariant !== "visible_text") needsReview.add("sizeVariant");
    if (!validPosition(candidate.position)) needsReview.add("position");
    return {
      name,
      brand,
      productType,
      category,
      sizeVariant,
      description: typeof candidate.description === "string" ? candidate.description : "",
      position: validPosition(candidate.position) ? { ...candidate.position } : null,
      confidence,
      fieldOrigins: {
        name: fieldOrigins.name || "unknown",
        brand: fieldOrigins.brand || "unknown",
        productType: fieldOrigins.productType || "unknown",
        category: fieldOrigins.category || "unknown",
        sizeVariant: fieldOrigins.sizeVariant || "unknown"
      },
      visibleText,
      needsReview: [...needsReview],
      uncertainty: typeof candidate.uncertainty === "string" ? candidate.uncertainty : "",
      manualFields: new Set(),
      selected: false,
      duplicateAction: "review",
      unidentified: false,
      retryUsed: false,
      originalConfidence: confidence,
      retryMessage: ""
    };
  }

  function candidateEligibility(candidate) {
    if (candidate.unidentified) return { selectable: false, reason: "Marked unidentified. Edit the details to identify it first." };
    if (!candidate.name.trim()) return { selectable: false, reason: "Add a product name before selecting this suggestion." };
    return { selectable: true, reason: "" };
  }

  function candidateAddable(candidate) {
    return candidateEligibility(candidate).selectable && PRODUCT_CATEGORIES.includes(candidate.category);
  }

  function createBatchAddHandler({ getProducts, setProducts, createProduct, persist, findExactProductMatches }) {
    let pending = false;
    return async function addBatch(entries) {
      if (pending) return { ok: false, error: "The batch is already being saved. Please wait." };
      pending = true;
      const previousProducts = getProducts();
      try {
        const additions = entries.filter(entry => entry.duplicateAction !== "skip");
        const records = additions.map(entry => createProduct(entry));
        const groups = findExactProductMatches([...previousProducts, ...records]);
        const duplicateRecords = new Set(groups.flat());
        const unresolved = additions.filter(entry => {
          const record = records[additions.indexOf(entry)];
          return duplicateRecords.has(record) && entry.duplicateAction !== "add_anyway";
        });
        if (unresolved.length) {
          return { ok: false, needsDuplicateReview: true, candidateIndexes: unresolved.map(entry => entry.index) };
        }
        if (!records.length) {
          return { ok: true, addedCount: 0, skippedCount: entries.length };
        }
        setProducts([...previousProducts, ...records]);
        if (!persist()) {
          setProducts(previousProducts);
          return { ok: false, error: "My Shelf could not be saved. Nothing from this batch was added; please try again." };
        }
        return { ok: true, addedCount: records.length, skippedCount: entries.length - records.length };
      } catch (error) {
        setProducts(previousProducts);
        return {
          ok: false,
          error: error instanceof Error
            ? `My Shelf could not be saved. Nothing from this batch was added: ${error.message}`
            : "My Shelf could not be saved. Nothing from this batch was added; please try again."
        };
      } finally {
        pending = false;
      }
    };
  }

  function markerMarkup(candidates) {
    const placed = [];
    return candidates.map((candidate, index) => {
      if (!validPosition(candidate.position)) return "";
      const position = candidate.position;
      const center = {
        x: (position.x + position.width / 2) * 100,
        y: (position.y + position.height / 2) * 100
      };
      const offsets = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [7, 5], [-7, -5], [7, -5], [-7, 5]];
      let point = center;
      for (const [dx, dy] of offsets) {
        const x = Math.max(3, Math.min(97, center.x + dx));
        const y = Math.max(3, Math.min(97, center.y + dy));
        if (placed.every(other => Math.abs(other.x - x) > 6 || Math.abs(other.y - y) > 6)) {
          point = { x, y };
          break;
        }
      }
      placed.push(point);
      return `<button type="button" class="shelf-scan-marker" style="left:${point.x}%;top:${point.y}%" data-scan-marker="${index}" aria-label="Go to product suggestion ${index + 1}">${index + 1}</button>`;
    }).join("");
  }

  function candidateMarkup(candidate, index) {
    const needsReview = Array.isArray(candidate.needsReview) ? candidate.needsReview : [];
    const eligibility = candidateEligibility(candidate);
    const field = (key, label, value) => {
      const origin = candidate.manualFields.has(key) ? "you edited this" : originLabel(candidate.fieldOrigins[key]);
      return `<p><strong>${label}:</strong> <span data-candidate-value="${key}">${value
        ? `${escapeHTML(value)} <span class="shelf-scan-origin">· ${origin}</span>`
        : `Unknown <span class="shelf-scan-origin">· not clear from the photo</span>`}</span></p>`;
    };
    const reviewLabels = needsReview.map(key => CATEGORY_LABELS[key]).filter(Boolean);
    const position = validPosition(candidate.position)
      ? `Approximately ${Math.round((candidate.position.x + candidate.position.width / 2) * 100)}% from the left and ${Math.round((candidate.position.y + candidate.position.height / 2) * 100)}% from the top`
      : "Unknown · position unclear";
    const visibleText = Array.isArray(candidate.visibleText)
      ? candidate.visibleText.filter(value => typeof value === "string" && value.trim()).slice(0, 12)
      : [];
    const nameMarkup = candidate.name
      ? escapeHTML(candidate.name)
      : `Product ${index + 1} · identification unclear`;
    const categoryOptions = ['<option value="">Unknown / choose category</option>', ...PRODUCT_CATEGORIES.map(category =>
      `<option value="${category}"${candidate.category === category ? " selected" : ""}>${category}</option>`
    )].join("");
    const editableField = (key, label, value, maximum = 120) =>
      `<label class="shelf-scan-edit-field">${label}<input type="text" maxlength="${maximum}" value="${escapeHTML(value)}" data-scan-candidate="${index}" data-candidate-field="${key}" aria-label="Edit ${label.toLocaleLowerCase()} for suggestion ${index + 1}"></label>`;
    const reviewMessage = reviewLabels.length
      ? `Check these details: ${reviewLabels.map(escapeHTML).join(", ")}.`
      : "Check the visible label before relying on this suggestion.";
    return `    <article class="shelf-scan-card" data-candidate-index="${index}">
      <span class="shelf-scan-card-number">Product ${index + 1}</span>
      <label class="shelf-scan-select-row">
        <input type="checkbox" data-batch-select="${index}"${candidate.selected ? " checked" : ""}${eligibility.selectable ? "" : " disabled"}>
        <span>${eligibility.selectable ? "Select this product for My Shelf" : escapeHTML(eligibility.reason)}</span>
      </label>
      <div class="shelf-scan-card-head">
        <span class="shelf-scan-confidence${candidate.confidence === "high" ? " is-high" : ""}" data-confidence-badge>${confidenceLabel(candidate.confidence)}</span>
        ${needsReview.length ? '<span class="shelf-scan-review">Check details</span>' : ""}
      </div>
      <h3>${nameMarkup}</h3>
      ${field("name", "Product name", candidate.name)}
      ${field("brand", "Brand", candidate.brand)}
      ${field("productType", "Product type", candidate.productType)}
      ${field("category", "Category", candidate.category)}
      ${field("sizeVariant", "Size or variant", candidate.sizeVariant)}
      <p><strong>Visible packaging:</strong> ${candidate.description ? escapeHTML(candidate.description) : "Description unclear"}</p>
      <p><strong>Approximate location:</strong> ${position}</p>
      ${visibleText.length ? `<p><strong>Text read from packaging:</strong> ${visibleText.map(escapeHTML).join(" · ")}</p>` : '<p><strong>Text read from packaging:</strong> No clear text recognized.</p>'}
      <p class="shelf-scan-review-note" data-review-note>${reviewMessage}</p>
      ${candidate.uncertainty ? `<p><strong>Uncertainty:</strong> ${escapeHTML(candidate.uncertainty)}</p>` : ""}
      <div class="shelf-scan-edit-grid">
        ${editableField("name", "Product name", candidate.name)}
        ${editableField("brand", "Brand", candidate.brand, 100)}
        ${editableField("productType", "Product type", candidate.productType, 80)}
        <label class="shelf-scan-edit-field">Category<select data-scan-candidate="${index}" data-candidate-field="category" aria-label="Correct category for suggestion ${index + 1}">${categoryOptions}</select></label>
        ${editableField("sizeVariant", "Size or variant", candidate.sizeVariant, 80)}
      </div>
      <div class="shelf-scan-card-actions">
        ${candidate.confidence !== "high" || needsReview.length
          ? `<button type="button" class="button secondary" data-retry-candidate="${index}"${candidate.retryUsed ? " disabled" : ""}>${candidate.retryUsed ? "Retry used" : "Retry with full photo"}</button>`
          : ""}
        <button type="button" class="button secondary" data-unidentify-candidate="${index}">Mark unidentified</button>
        <button type="button" class="button secondary" data-remove-candidate="${index}">Remove item</button>
      </div>
      <p class="shelf-scan-retry-note">${escapeHTML(candidate.retryMessage || (
        validPosition(candidate.position)
          ? "Retry uses the existing full photo and this item's approximate location; it does not crop the image."
          : "Retry uses the existing full photo and visible product clues; without a clear location it may not isolate this item."
      ))}</p>
    </article>`;
  }

  function createController({
    fileInput,
    cameraInput = null,
    previewArea,
    previewImage,
    scanButton,
    removeButton,
    status,
    results,
    resultSummary,
    candidateList,
    markerLayer = null,
    batchControls = null,
    selectedCount = null,
    selectAllButton = null,
    deselectAllButton = null,
    reviewBatchButton = null,
    batchReview = null,
    batchReviewList = null,
    returnToCandidatesButton = null,
    addBatchButton = null,
    batchStatus = null,
    batchSuccess = null,
    batchSuccessMessage = null,
    batchSuccessDetails = null,
    viewShelfButton = null,
    getProducts = () => [],
    findExactProductMatches = () => [],
    onBatchAdd = async () => ({ ok: false, error: "Batch adding is unavailable." }),
    onViewShelf = () => {},
    onAuthRequired = () => {},
    fetchImpl = global.fetch.bind(global),
    prepare = prepareImage,
    createObjectURL = file => global.URL.createObjectURL(file),
    revokeObjectURL = url => global.URL.revokeObjectURL(url),
    confirmImpl = message => global.confirm(message)
  }) {
    let selectedFile = null;
    let previewUrl = null;
    let scanPending = false;
    let candidates = [];
    let preparedPhoto = null;
    let reviewingBatch = false;
    let batchPending = false;
    let aiRequestId = null;
    const fileInputs = [fileInput, cameraInput].filter(Boolean);

    function makeAiRequestId() {
      if (global.crypto?.randomUUID) return global.crypto.randomUUID();
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, character => {
        const random = Math.floor(Math.random() * 16);
        const value = character === "x" ? random : (random & 0x3) | 0x8;
        return value.toString(16);
      });
    }

    function resetFileInputs() {
      fileInputs.forEach(input => { input.value = ""; });
    }

    function setFileInputsDisabled(disabled) {
      fileInputs.forEach(input => { input.disabled = disabled; });
    }

    function setStatus(message, isError = false) {
      status.textContent = message;
      status.classList.toggle("status-error", isError);
    }

    function clearResults() {
      candidates = [];
      reviewingBatch = false;
      results.hidden = true;
      resultSummary.textContent = "";
      candidateList.innerHTML = "";
      candidateList.hidden = false;
      if (markerLayer) markerLayer.innerHTML = "";
      if (batchControls) batchControls.hidden = true;
      if (batchReview) batchReview.hidden = true;
      if (batchReviewList) batchReviewList.innerHTML = "";
      if (batchSuccess) batchSuccess.hidden = true;
      if (batchStatus) batchStatus.textContent = "";
    }

    function releasePreview() {
      if (previewUrl) revokeObjectURL(previewUrl);
      previewUrl = null;
      previewImage.removeAttribute("src");
      previewArea.hidden = true;
    }

    function clear() {
      if (scanPending) return;
      selectedFile = null;
      preparedPhoto = null;
      aiRequestId = null;
      releasePreview();
      clearResults();
      resetFileInputs();
      scanButton.disabled = true;
      removeButton.disabled = true;
      setStatus("");
    }

    function selectFile(file) {
      if (scanPending) return false;
      selectedFile = null;
      preparedPhoto = null;
      releasePreview();
      clearResults();
      if (!file) {
        resetFileInputs();
        scanButton.disabled = true;
        removeButton.disabled = true;
        setStatus("");
        return false;
      }
      if (typeof file.type !== "string" ||
          !file.type.toLowerCase().startsWith("image/") ||
          file.type.toLowerCase() === "image/svg+xml") {
        resetFileInputs();
        scanButton.disabled = true;
        removeButton.disabled = true;
        setStatus("Choose a supported photo file, such as JPEG, PNG, WebP or HEIC.", true);
        return false;
      }
      if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_SOURCE_BYTES) {
        resetFileInputs();
        scanButton.disabled = true;
        removeButton.disabled = true;
        setStatus(file.size > MAX_SOURCE_BYTES ? "Choose a photo smaller than 25 MB." : "The selected photo is empty.", true);
        return false;
      }
      selectedFile = file;
      previewUrl = createObjectURL(file);
      previewImage.src = previewUrl;
      previewArea.hidden = false;
      scanButton.disabled = false;
      removeButton.disabled = false;
      resetFileInputs();
      setStatus("Photo selected. Start the scan when you are ready.");
      return true;
    }

    function showCandidates(nextCandidates) {
      candidates = nextCandidates.map(normalizeCandidate);
      results.hidden = false;
      if (candidates.length === 0) {
        resultSummary.textContent = "AI-generated suggestions can miss products or misread labels. No distinct product packages were identified. Try another photo with products separated, labels facing the camera and good lighting.";
        candidateList.innerHTML = '<p class="shelf-scan-empty">No products were detected in this photo. Choose another image and try again.</p>';
        if (markerLayer) markerLayer.innerHTML = "";
        return;
      }
      resultSummary.textContent = `These ${candidates.length} AI-generated ${candidates.length === 1 ? "suggestion is" : "suggestions are"} not confirmed product matches. Please check names, brands and categories yourself. Nothing has been added to My Shelf.`;
      renderCandidates();
    }

    function renderCandidates() {
      candidateList.innerHTML = candidates.map(candidateMarkup).join("") ||
        '<p class="shelf-scan-empty">No candidates remain in this review. Scan the photo again to start over.</p>';
      if (markerLayer) markerLayer.innerHTML = markerMarkup(candidates);
      candidateList.hidden = reviewingBatch;
      if (batchControls) batchControls.hidden = !candidates.length || reviewingBatch;
      if (batchReview) batchReview.hidden = !reviewingBatch;
      if (batchSuccess) batchSuccess.hidden = true;
      updateSelectionSummary();
      if (reviewingBatch) renderBatchReview();
    }

    function updateSelectionSummary() {
      const count = candidates.filter(candidate => candidate.selected).length;
      if (selectedCount) selectedCount.textContent = `${count} selected`;
      if (reviewBatchButton) reviewBatchButton.disabled = count === 0 || batchPending;
      if (selectAllButton) {
        selectAllButton.disabled = !candidates.some(candidateAddable) || batchPending;
      }
      if (deselectAllButton) {
        deselectAllButton.disabled = count === 0 || batchPending;
      }
    }

    function renderBatchReview() {
      if (!batchReviewList) return;
      const selected = candidates
        .map((candidate, index) => ({ candidate, index }))
        .filter(item => item.candidate.selected);
      const existing = getProducts();
      const matchRecords = selected.map(({ candidate, index }) => ({
        id: `temporary-shelf-scan-${index}`,
        scanIndex: index,
        name: candidate.name,
        brand: candidate.brand,
        category: candidate.category
      }));
      const groups = findExactProductMatches([...existing, ...matchRecords]);
      const issues = [];
      const reviewItems = selected.map(({ candidate, index }, selectedPosition) => {
        const record = matchRecords[selectedPosition];
        const group = groups.find(matches => matches.includes(record)) || [];
        const existingMatches = group.filter(product => existing.includes(product));
        const scanMatches = group
          .filter(product => matchRecords.includes(product) && product !== record)
          .map(product => product.scanIndex + 1);
        const missing = [];
        if (!candidate.name.trim()) missing.push("Product name required");
        if (!PRODUCT_CATEGORIES.includes(candidate.category)) missing.push("Category required");
        if (!candidate.brand.trim()) missing.push("Brand not recorded");
        if (!candidate.productType.trim()) missing.push("Product type not recorded");
        if (!candidate.sizeVariant.trim()) missing.push("Size or variant not recorded");
        missing.push("Ingredients not provided; ingredient information will remain incomplete");
        if (!candidate.name.trim() || !PRODUCT_CATEGORIES.includes(candidate.category)) {
          issues.push(candidate.name.trim() ? "category" : "product name");
        }
        const hasDuplicate = existingMatches.length > 0 || scanMatches.length > 0;
        if (hasDuplicate && !["skip", "add_anyway"].includes(candidate.duplicateAction)) {
          issues.push("duplicate decision");
        }
        const duplicateDetails = [
          ...existingMatches.map(product => `My Shelf: ${product.name}${product.brand ? ` · ${product.brand}` : ""}`),
          ...scanMatches.map(number => `Selected scan suggestion ${number}`)
        ];
        return `<article class="shelf-scan-batch-review-card">
          <h4>${escapeHTML(candidate.name || `Product ${index + 1}`)}${candidate.brand ? ` <span>· ${escapeHTML(candidate.brand)}</span>` : ""}</h4>
          <p><strong>Category:</strong> ${escapeHTML(candidate.category || "Not recorded")}</p>
          <p><strong>Missing information:</strong> ${missing.map(escapeHTML).join("; ")}</p>
          ${hasDuplicate ? `<div class="shelf-scan-duplicate-warning"><strong>Possible exact duplicate</strong><p>${duplicateDetails.map(escapeHTML).join("; ")}</p><label>Choose what to do<select data-batch-duplicate="${index}" aria-label="Choose what to do with possible duplicate ${index + 1}"><option value="review"${candidate.duplicateAction === "review" ? " selected" : ""}>Review before adding</option><option value="skip"${candidate.duplicateAction === "skip" ? " selected" : ""}>Skip this duplicate</option><option value="add_anyway"${candidate.duplicateAction === "add_anyway" ? " selected" : ""}>Add anyway as a separate product</option></select></label><p>Existing products will never be overwritten or merged.</p></div>` : ""}
        </article>`;
      });
      batchReviewList.innerHTML = selected.length
        ? `<p class="shelf-scan-batch-count">${selected.length} ${selected.length === 1 ? "product" : "products"} selected</p>${reviewItems.join("")}`
        : '<p class="shelf-scan-empty">No products are selected. Return to the candidates to select products.</p>';
      if (addBatchButton) addBatchButton.disabled = selected.length === 0 || issues.length > 0 || batchPending;
      if (batchStatus && !batchPending) {
        batchStatus.textContent = issues.length
          ? "Resolve required product details and duplicate choices before adding. Your selections are kept."
          : "";
      }
    }

    function updateCandidateField(index, field, value, input) {
      const candidate = candidates[index];
      if (!candidate || !["name", "brand", "productType", "category", "sizeVariant"].includes(field)) return;
      candidate[field] = value;
      candidate.manualFields.add(field);
      if (field === "name" && value.trim()) candidate.unidentified = false;
      candidate.confidence = "needs_review";
      const card = input.closest(".shelf-scan-card");
      if (card && typeof card.querySelector === "function") {
        const displayedValue = card.querySelector(`[data-candidate-value="${field}"]`);
        if (displayedValue) {
          displayedValue.textContent = value || "Unknown";
          const provenance = global.document.createElement("span");
          provenance.className = "shelf-scan-origin";
          provenance.textContent = value ? "· you edited this" : "· not clear from the photo";
          displayedValue.append(" ", provenance);
        }
        const badge = card.querySelector("[data-confidence-badge]");
        if (badge) {
          badge.textContent = confidenceLabel(candidate.confidence);
          badge.classList.remove("is-high");
        }
        const note = card.querySelector("[data-review-note]");
        if (note) note.textContent = "You edited this suggestion. Please check your changes against the packaging.";
      }
    }

    function handleCandidateClick(event) {
      const target = event.target.closest("button");
      if (!target) return;
      const index = Number(target.dataset.retryCandidate ?? target.dataset.unidentifyCandidate ??
        target.dataset.removeCandidate ?? target.dataset.scanMarker);
      if (!Number.isInteger(index) || index < 0 || index >= candidates.length) return;
      if (target.hasAttribute("data-remove-candidate")) {
        candidates.splice(index, 1);
        renderCandidates();
      } else if (target.hasAttribute("data-unidentify-candidate")) {
        const candidate = candidates[index];
        for (const field of ["name", "brand", "productType", "category", "sizeVariant"]) {
          candidate[field] = "";
          candidate.fieldOrigins[field] = "unknown";
          candidate.manualFields.add(field);
        }
        candidate.confidence = "needs_review";
        candidate.unidentified = true;
        candidate.selected = false;
        candidate.needsReview = ["name", "brand", "productType", "category", "sizeVariant"];
        candidate.uncertainty = "Marked unidentified by you.";
        renderCandidates();
      } else if (target.hasAttribute("data-retry-candidate")) {
        void retryCandidate(index, target);
      } else if (target.hasAttribute("data-scan-marker")) {
        candidateList.querySelector(`[data-candidate-index="${index}"]`)?.scrollIntoView({
          block: "nearest",
          behavior: "smooth"
        });
      }
    }

    function handleCandidateChange(event) {
      const checkbox = event.target.closest("[data-batch-select]");
      if (checkbox) {
        const index = Number(checkbox.dataset.batchSelect);
        const candidate = candidates[index];
        if (!candidate || !candidateEligibility(candidate).selectable) {
          if (candidate) candidate.selected = false;
          checkbox.checked = false;
          updateSelectionSummary();
          return;
        }
        candidate.selected = checkbox.checked;
        updateSelectionSummary();
        if (reviewingBatch) renderBatchReview();
        return;
      }
      if (event.target.closest("[data-scan-candidate][data-candidate-field]")) {
        renderCandidates();
        return;
      }
      const duplicateChoice = event.target.closest("[data-batch-duplicate]");
      if (duplicateChoice) {
        const candidate = candidates[Number(duplicateChoice.dataset.batchDuplicate)];
        if (!candidate || !["review", "skip", "add_anyway"].includes(duplicateChoice.value)) return;
        candidate.duplicateAction = duplicateChoice.value;
        renderBatchReview();
      }
    }

    function reviewSelected() {
      if (!candidates.some(candidate => candidate.selected) || batchPending) return;
      reviewingBatch = true;
      renderCandidates();
    }

    function returnToCandidates() {
      if (batchPending) return;
      reviewingBatch = false;
      renderCandidates();
      candidatesListFocus();
    }

    function candidatesListFocus() {
      candidateList.querySelector?.(".shelf-scan-select-row input:not(:disabled)")?.focus();
    }

    async function addSelectedBatch() {
      if (!reviewingBatch || batchPending) return;
      renderBatchReview();
      if (addBatchButton?.disabled) return;
      const entries = candidates
        .map((candidate, index) => ({ candidate, index, duplicateAction: candidate.duplicateAction }))
        .filter(entry => entry.candidate.selected);
      batchPending = true;
      if (addBatchButton) {
        addBatchButton.disabled = true;
        addBatchButton.textContent = "Adding to My Shelf…";
      }
      if (batchStatus) batchStatus.textContent = "Saving your selected products…";
      updateSelectionSummary();
      let messageToRestore = "";
      try {
        const result = await onBatchAdd(entries);
        if (!result?.ok) {
          if (result?.needsDuplicateReview) {
            for (const index of result.candidateIndexes || []) {
              if (candidates[index]) candidates[index].duplicateAction = "review";
            }
            messageToRestore = "Your shelf changed while you were reviewing. Check the duplicate choices again; your selections are kept.";
            return;
          }
          messageToRestore = result?.error || "My Shelf could not be saved. Your selections are still here; please try again.";
          return;
        }
        const needsReview = candidates.filter(candidate =>
          !candidate.selected && (candidate.unidentified ||
            candidate.confidence !== "high" || candidate.needsReview.length > 0)
        ).length;
        reviewingBatch = false;
        if (batchReview) batchReview.hidden = true;
        if (batchControls) batchControls.hidden = true;
        candidateList.hidden = true;
        if (batchSuccess) batchSuccess.hidden = false;
        if (batchSuccessMessage) {
          batchSuccessMessage.textContent = result.addedCount
            ? "Your shelf just got bigger!"
            : "No new products were added.";
        }
        if (batchSuccessDetails) {
          batchSuccessDetails.textContent = `${result.addedCount} ${result.addedCount === 1 ? "product added" : "products added"} · ${result.skippedCount} skipped as duplicates · ${needsReview} other ${needsReview === 1 ? "suggestion needs" : "suggestions need"} further review.`;
        }
        if (batchStatus) batchStatus.textContent = "";
      } catch (error) {
        messageToRestore = error instanceof Error
          ? error.message
          : "My Shelf could not be saved. Your selections are still here; please try again.";
      } finally {
        batchPending = false;
        if (addBatchButton) {
          addBatchButton.textContent = "Add selected to My Shelf";
          addBatchButton.disabled = false;
        }
        updateSelectionSummary();
        if (reviewingBatch) {
          renderBatchReview();
          if (messageToRestore && batchStatus) batchStatus.textContent = messageToRestore;
        }
      }
    }

    function selectAll() {
      candidates.forEach(candidate => {
        if (candidateAddable(candidate)) candidate.selected = true;
      });
      renderCandidates();
    }

    function deselectAll() {
      candidates.forEach(candidate => { candidate.selected = false; });
      renderCandidates();
    }

    function bestRetryMatch(retryCandidates, original) {
      if (!Array.isArray(retryCandidates) || retryCandidates.length === 0) return null;
      if (validPosition(original.position)) {
        const located = retryCandidates
          .filter(candidate => validPosition(candidate.position))
          .map(candidate => {
            const overlap = boxesOverlap(candidate.position, original.position);
            const leftCenterX = candidate.position.x + candidate.position.width / 2;
            const leftCenterY = candidate.position.y + candidate.position.height / 2;
            const rightCenterX = original.position.x + original.position.width / 2;
            const rightCenterY = original.position.y + original.position.height / 2;
            return { candidate, overlap, distance: Math.hypot(leftCenterX - rightCenterX, leftCenterY - rightCenterY) };
          })
          .sort((left, right) => right.overlap - left.overlap || left.distance - right.distance)[0];
        return located && (located.overlap > 0 || located.distance <= 0.2) ? located.candidate : null;
      }
      const knownName = normalizedLabel(original.name);
      const knownBrand = normalizedLabel(original.brand);
      const knownText = new Set(original.visibleText.map(normalizedLabel).filter(Boolean));
      const matches = retryCandidates.filter(candidate => {
        const candidateName = normalizedLabel(candidate.name);
        const candidateBrand = normalizedLabel(candidate.brand);
        const candidateText = new Set(candidate.visibleText.map(normalizedLabel).filter(Boolean));
        const sameText = [...knownText].some(value => candidateText.has(value));
        return Boolean((knownName && candidateName === knownName) ||
          (knownBrand && candidateBrand === knownBrand) || sameText);
      });
      return matches.length === 1 ? matches[0] : null;
    }

    async function retryCandidate(index, button) {
      const candidate = candidates[index];
      if (!candidate || candidate.retryUsed || scanPending || !selectedFile) return;
      if (candidate.manualFields.size && !confirmImpl(
        "Retry using the full photo? Your manual corrections will be kept and will not be overwritten."
      )) return;
      if (!preparedPhoto) {
        candidate.retryMessage = "The temporary photo is no longer available. Choose the photo again to retry.";
        renderCandidates();
        return;
      }
      const focus = {
        position: candidate.position,
        name: candidate.name,
        brand: candidate.brand,
        productType: candidate.productType,
        category: candidate.category,
        visibleText: candidate.visibleText.slice(0, 8)
      };
      if (!validPosition(focus.position) && !focus.visibleText.length &&
          !focus.name && !focus.brand && !focus.productType) {
        candidate.retryMessage = "There is no clear location or readable product clue to target. Choose a clearer photo before retrying.";
        renderCandidates();
        return;
      }
      candidate.retryUsed = true;
      scanPending = true;
      button.disabled = true;
      button.textContent = "Retrying…";
      candidate.retryMessage = "Looking again at this package in the full photo…";
      setStatus(`Retrying product ${index + 1} using the existing photo…`);
      try {
        const headers = { "content-type": "image/jpeg" };
        if (!aiRequestId) aiRequestId = makeAiRequestId();
        headers["x-beauty-request-id"] = aiRequestId;
        headers["x-shelf-scan-focus"] = JSON.stringify(focus);
        const response = await fetchImpl("/api/shelf-scan", {
          method: "POST",
          headers,
          body: preparedPhoto
        });
        const payload = await response.json().catch(() => null);
        if (response.status === 401) {
          throw Object.assign(
            new Error("Your session has expired. Sign in again to continue."),
            { code: "session_expired", status: 401 }
          );
        }
        if (!response.ok) throw imageError(payload?.error || "The retry could not be completed. Please review the current suggestion.");
        const match = bestRetryMatch(payload?.candidates, candidate);
        if (!match) {
          candidate.retryMessage = "The retry did not return one clear match for this item. Your existing suggestion and edits were kept.";
          setStatus("The retry was inconclusive. The current suggestion and your edits remain unchanged.", true);
          renderCandidates();
          return;
        }
        const refreshed = normalizeCandidate(match);
        for (const field of ["name", "brand", "productType", "category", "sizeVariant"]) {
          if (!candidate.manualFields.has(field)) {
            candidate[field] = refreshed[field];
            candidate.fieldOrigins[field] = refreshed.fieldOrigins[field];
          }
        }
        candidate.position = refreshed.position || candidate.position;
        candidate.description = refreshed.description || candidate.description;
        candidate.visibleText = refreshed.visibleText.length ? refreshed.visibleText : candidate.visibleText;
        candidate.needsReview = refreshed.needsReview;
        candidate.uncertainty = refreshed.uncertainty;
        candidate.originalConfidence = refreshed.originalConfidence;
        candidate.confidence = candidate.manualFields.size ? "needs_review" : refreshed.confidence;
        candidate.retryMessage = "Retry complete. Any details you edited were kept.";
        setStatus("Retry complete. Check the updated suggestion against the label.");
        renderCandidates();
      } catch (error) {
        if (
          error?.code === "authentication_required"
          || error?.code === "session_expired"
          || error?.code === "authentication_unavailable"
          || error?.code === "authentication_network_error"
        ) {
          onAuthRequired(error);
        }
        candidate.retryMessage = error instanceof Error ? error.message : "The retry could not be completed.";
        setStatus(candidate.retryMessage, true);
        renderCandidates();
      } finally {
        scanPending = false;
      }
    }

    async function scan() {
      if (!selectedFile || scanPending) return;
      const file = selectedFile;
      scanPending = true;
      scanButton.disabled = true;
      removeButton.disabled = true;
      setFileInputsDisabled(true);
      clearResults();
      setStatus("Preparing your photo in this browser…");
      try {
        const image = await prepare(file);
        if (!image || image.type !== "image/jpeg" || image.size <= 0 || image.size > MAX_UPLOAD_BYTES) {
          throw imageError("The prepared photo must be a JPEG smaller than 4 MB. Please choose another image.");
        }
        preparedPhoto = image;
        setStatus("Looking for separate product packages…");
        aiRequestId = aiRequestId || makeAiRequestId();
        const response = await fetchImpl("/api/shelf-scan", {
          method: "POST",
          headers: {
            "content-type": "image/jpeg",
            "x-beauty-request-id": aiRequestId
          },
          body: image
        });
        const payload = await response.json().catch(() => null);
        if (response.status === 401) {
          throw Object.assign(
            new Error("Your session has expired. Sign in again to continue."),
            { code: "session_expired", status: 401 }
          );
        }
        if (!response.ok) {
          throw imageError(payload?.error || "Shelf Scan could not process this photo. Please try again.");
        }
        if (!payload || !Array.isArray(payload.candidates)) {
          throw imageError("Shelf Scan returned an unreadable result. Please try another photo.");
        }
        showCandidates(payload.candidates);
        setStatus(payload.candidates.length
          ? "Scan complete. Review every suggestion before relying on its details."
          : "No products were detected. You can choose another photo and retry.");
      } catch (error) {
        if (
          error?.code === "authentication_required"
          || error?.code === "session_expired"
          || error?.code === "authentication_unavailable"
          || error?.code === "authentication_network_error"
        ) {
          onAuthRequired(error);
        }
        setStatus(error instanceof Error && error.message
          ? error.message
          : "Shelf Scan could not process this photo. Please try again.", true);
      } finally {
        scanPending = false;
        setFileInputsDisabled(false);
        scanButton.disabled = !selectedFile;
        removeButton.disabled = !selectedFile;
      }
    }

    fileInputs.forEach(input => input.addEventListener("change", () => selectFile(input.files?.[0])));
    candidateList.addEventListener("input", event => {
      const input = event.target.closest("[data-scan-candidate][data-candidate-field]");
      if (!input) return;
      updateCandidateField(Number(input.dataset.scanCandidate), input.dataset.candidateField, input.value, input);
    });
    candidateList.addEventListener("change", event => {
      const input = event.target.closest("[data-scan-candidate][data-candidate-field]");
      if (!input) return;
      updateCandidateField(Number(input.dataset.scanCandidate), input.dataset.candidateField, input.value, input);
    });
    candidateList.addEventListener("change", handleCandidateChange);
    candidateList.addEventListener("click", handleCandidateClick);
    markerLayer?.addEventListener("click", handleCandidateClick);
    batchReviewList?.addEventListener("change", handleCandidateChange);
    selectAllButton?.addEventListener("click", selectAll);
    deselectAllButton?.addEventListener("click", deselectAll);
    reviewBatchButton?.addEventListener("click", reviewSelected);
    returnToCandidatesButton?.addEventListener("click", returnToCandidates);
    addBatchButton?.addEventListener("click", () => { void addSelectedBatch(); });
    viewShelfButton?.addEventListener("click", onViewShelf);
    scanButton.addEventListener("click", () => { void scan(); });
    removeButton.addEventListener("click", clear);
    scanButton.disabled = true;
    removeButton.disabled = true;
    return {
      selectFile,
      clear,
      scan,
      getCandidates: () => candidates.slice(),
      selectAll,
      deselectAll,
      reviewSelected,
      returnToCandidates,
      addSelectedBatch
    };
  }

  global.BeautyChemistryShelfScan = {
    createBatchAddHandler,
    createController,
    prepareImage
  };
})(globalThis);
