(function attachFormulaDNAView(root) {
  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function recordedStatus(provenance, hasText) {
    if (!hasText) return "No ingredient list recorded.";
    if (provenance.ingredientStatus === "verified" && String(provenance.ingredientSource || "").trim()) {
      return "Marked complete and checked against a recorded source by the user; not independently verified.";
    }
    if (provenance.ingredientStatus === "unverified") return "Marked complete by the user; unverified.";
    return "Incomplete or completeness unknown.";
  }

  function captureMarkup(dna) {
    if (dna.captureApplicability === "stale") return "<p>Capture information is stale and does not apply to this ingredient list.</p>";
    if (dna.captureApplicability === "unrecognized") return "<p>Capture information is unrecognized; its applicability is unknown.</p>";
    if (dna.captureApplicability !== "applicable") return "<p>Ingredient-list origin: not recorded.</p>";
    const capture = dna.provenance.ingredientCapture;
    const corrected = capture.userCorrected === true ? "Corrected by the user." : capture.userCorrected === false ? "No user correction recorded." : "Correction status unknown.";
    const confirmed = capture.userConfirmed === true ? "Confirmed by the user against packaging; not independently verified." : "Packaging confirmation not recorded.";
    return `<p>Ingredient-list origin: AI transcribed. ${corrected} ${confirmed}</p>
      ${capture.extractionStatus ? `<p>AI extraction assessment: ${escapeHTML(capture.extractionStatus)}; not proof of completeness.</p>` : ""}
      ${Array.isArray(capture.uncertaintyNotes) && capture.uncertaintyNotes.length ? `<p>Extraction limitations: ${capture.uncertaintyNotes.map(escapeHTML).join("; ")}</p>` : ""}
      ${Array.isArray(capture.unreadableSections) && capture.unreadableSections.length ? `<p>Unreadable sections: ${capture.unreadableSections.map(escapeHTML).join("; ")}</p>` : ""}
      <details><summary>Original AI transcription</summary><pre>${escapeHTML(capture.originalExtractedText)}</pre></details>`;
  }

  function intelligenceMarkup(dna) {
    const intelligence = dna.intelligence;
    if (!intelligence || !Array.isArray(intelligence.groups) || !intelligence.groups.length) {
      return `<section class="formula-dna-intelligence" aria-label="Functional ingredient summary">
        <h3>Functional ingredient summary</h3>
        <p>No functional groups could be established from the recorded text and current reference data.</p>
        <p>Ingredient lists cannot establish exact concentrations, formulation function or finished-product performance.</p>
      </section>`;
    }
    const groups = intelligence.groups.map(group =>
      `<li><strong>${escapeHTML(group.category)}</strong><span>${group.ingredients.map(escapeHTML).join(", ")}</span></li>`
    ).join("");
    return `<section class="formula-dna-intelligence" aria-label="Functional ingredient summary">
      <h3>Functional ingredient summary</h3>
      <p>Groups below describe roles represented in the curated reference, not measured amounts or a guaranteed formula outcome.</p>
      <ul>${groups}</ul>
      ${intelligence.unresolvedCount ? `<p>${intelligence.unresolvedCount} recorded ${intelligence.unresolvedCount === 1 ? "entry could" : "entries could"} not be assigned to a functional group and remains unresolved or ambiguous.</p>` : ""}
      ${intelligence.activeIngredients?.length ? `<p><strong>Notable active context:</strong> ${intelligence.activeIngredients.map(escapeHTML).join(", ")}.</p>` : ""}
      ${intelligence.fragranceIngredients?.length ? `<p><strong>Fragrance component:</strong> ${intelligence.fragranceIngredients.map(escapeHTML).join(", ")}. This is a formulation component, not a sensitivity finding.</p>` : ""}
      ${intelligence.preservationIngredients?.length ? `<p><strong>Preservative context:</strong> ${intelligence.preservationIngredients.map(escapeHTML).join(", ")}.</p>` : ""}
      ${intelligence.uvIngredients?.length ? `<p><strong>UV filter context:</strong> ${intelligence.uvIngredients.map(escapeHTML).join(", ")}.</p>` : ""}
      <p><strong>Formulation overview:</strong> ${escapeHTML(intelligence.formulationOverview || "No formulation overview established.")}</p>
      <p>Concentrations are unknown. Ingredient order and text alone cannot establish formulation effectiveness or individual suitability.</p>
    </section>`;
  }

  function entryMarkup(segment) {
    const resolved = segment.parsingStatus === "parsed" && segment.matchedCanonicalName &&
      ["matched_canonical", "matched_alias"].includes(segment.matchingStatus);
    const ambiguous = segment.parsingStatus === "ambiguous" || segment.matchingStatus === "ambiguous";
    const status = resolved ? "Resolved identity" : ambiguous ? "Ambiguous entry" : "Unresolved entry";
    const label = resolved ? segment.matchedCanonicalName : segment.displayValue || "Empty entry";
    const duplicate = segment.duplicateRelationship;
    const duplicateLabel = duplicate.status === "confirmed_identity"
      ? `Confirmed duplicate identity of entry ${duplicate.duplicateOf + 1}.`
      : duplicate.status === "uncertain" ? `Uncertain duplicate relationship with entry ${duplicate.duplicateOf + 1}.` : "";
    return `<li class="formula-dna-entry ${resolved ? "is-resolved" : ambiguous ? "is-ambiguous" : "is-unresolved"}">
      <span class="formula-dna-mark" aria-hidden="true"></span>
      <div class="formula-dna-entry-content"><span class="formula-dna-entry-status">Entry ${segment.index + 1} · ${status}</span>
        <strong class="formula-dna-entry-name">${escapeHTML(label)}</strong>
        <span class="formula-dna-entry-raw">Recorded segment: ${segment.rawText ? `<span class="formula-dna-raw">${escapeHTML(segment.rawText)}</span>` : "(empty)"}</span>
        ${duplicateLabel ? `<span class="formula-dna-duplicate">${escapeHTML(duplicateLabel)}</span>` : ""}
      </div>
    </li>`;
  }

  function renderFormulaDNA(dna) {
    if (!dna || !Array.isArray(dna.segments) || !dna.provenance ||
        typeof dna.originalText !== "string" || typeof dna.methodVersion !== "string" ||
        typeof dna.referenceDataVersion !== "string") {
      throw new TypeError("Formula DNA renderer requires a derived Formula DNA representation.");
    }
    const hasText = Boolean(dna.originalText.trim());
    const provenance = dna.provenance;
    return `<section class="formula-dna" aria-label="Formula DNA recorded ingredient list fingerprint">
      <header class="formula-dna-header"><p class="formula-dna-eyebrow">Beauty Chemistry · Formula DNA</p>
        <h2>Recorded list fingerprint</h2>
        <p>A visual record of ingredient-list entries, not a complete chemical formula or a measure of product performance, safety or suitability.</p></header>
      <div class="formula-dna-body">
        ${intelligenceMarkup(dna)}
        <h3>Ingredients in recorded order</h3>
        ${dna.segments.length ? `<ol class="formula-dna-strand" role="list">${dna.segments.map(entryMarkup).join("")}</ol>` : `<p>No ingredient list entries are recorded.</p>`}
        <details class="formula-dna-original"><summary>Original ingredient-list text</summary><pre>${escapeHTML(dna.originalText)}</pre></details>
        <section class="formula-dna-provenance" aria-label="Ingredient list provenance and status">
          <h3>List provenance and status</h3>
          <p><strong>Recorded ingredient-list status:</strong> ${escapeHTML(recordedStatus(provenance, hasText))}</p>
          <p><strong>Formula DNA completeness:</strong> ${dna.completenessStatus === "not_assessed" ? "Not assessed." : "Status not recognized."}</p>
          ${provenance.ingredientSource ? `<p><strong>Ingredient source recorded:</strong> ${escapeHTML(provenance.ingredientSource)}</p>` : ""}
          ${provenance.ingredientDateChecked ? `<p><strong>Ingredient source date checked:</strong> ${escapeHTML(provenance.ingredientDateChecked)}</p>` : ""}
          ${captureMarkup(dna)}
        </section>
        <p class="formula-dna-versions">Method version ${escapeHTML(dna.methodVersion)} · Reference data ${escapeHTML(dna.referenceDataVersion)}</p>
      </div>
    </section>`;
  }

  root.BeautyChemistryFormulaDNAView = { renderFormulaDNA };
})(typeof window === "undefined" ? globalThis : window);
