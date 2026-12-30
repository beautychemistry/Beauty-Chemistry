import {
  createExactIngredientIndex,
  indexIngredientIdentity as indexIdentity,
  malformedIngredientSegment as isMalformedIngredientSegment,
  matchIndexedIngredient,
  normalizeIngredientMatchName as normalizeIdentityName
} from "./ingredient-identity.js";

(function attachIngredientConnections(root) {
  const formulaCoverage = {
    avantSupremeHyaluronicAcidAntiOxidisingDuoMoisturiser: [
      "Aqua", "Caprylic/Capric Triglyceride", "Ethylhexyl Palmitate", "Cetyl Alcohol",
      "Cetearyl Alcohol", "Dimethicone", "Sorbitol", "Sodium Polyacrylate",
      "Phenoxyethanol", "Ethylhexylglycerin", "Stearyl Alcohol", "Maris Aqua",
      "Cetearyl Glucoside", "Parfum", "Persea Gratissima Oil",
      "Potassium Cetyl Phosphate", "Simmondsia Chinensis Seed Oil", "Ozokerite",
      "Allantoin", "Sodium Dehydroacetate", "Dimethicone Crosspolymer", "Lecithin",
      "Propylene Glycol", "Tocopherol", "Ascorbyl Palmitate", "Sodium Hyaluronate",
      "Glucose", "Juniperus Virginiana Oil", "Geranyl Acetate", "Citric Acid",
      "Tropaeolum Majus Extract", "CI 42090", "CI 17200"
    ],
    avantPinkOrchidSubtleRestoringOvernightSerum: [
      "Aqua", "Glycerin", "Sodium Hyaluronate", "Carbomer", "Glyceryl Caprylate",
      "Paeonia Lactiflora Root Extract", "Mallow Leaf Extract", "Dendrobium Nobile Extract",
      "Citric Acid", "Sodium Hydroxide", "Caprylyl Glycol",
      "Bis-PEG-18 Methyl Ether Dimethyl Silane", "Ethylhexylglycerin", "Xanthan Gum",
      "Acetyl Hexapeptide-8", "Pentapeptide-18", "Propylene Glycol", "CI 77891",
      "CI 77019", "Tetrasodium Glutamate Diacetate", "Phenoxyethanol"
    ]
  };
  const knowledgeSourceDate = "2026-12-07";
  const evidenceCategories = ["Strong", "Moderate", "Limited", "Mixed", "Insufficient"];
  const generalLimitations = "An ingredient name alone does not reveal its amount, exact role in this formula, finished-product performance, or suitability for an individual. Check the complete product information and follow its directions.";
  const cosingBase = "https://ec.europa.eu/growth/tools-databases/cosing/details/";
  const functionDescriptions = {
    "ANTICAKING": ["Powder flow aid", "Helps a powder resist clumping."],
    "ABSORBENT": ["Absorbent", "Can take up substances such as oil or moisture in a formula."],
    "ANTIFOAMING": ["Antifoaming agent", "Helps limit unwanted foam during manufacture or use."],
    "ANTIMICROBIAL": ["Antimicrobial", "Listed for an antimicrobial formulation function; this does not establish a skin-treatment effect."],
    "ANTIOXIDANT": ["Antioxidant", "Helps limit oxidation in a formula; this listing alone does not establish an antioxidant benefit to skin."],
    "BINDING": ["Binding agent", "Helps hold a formula's ingredients together."],
    "BULKING": ["Bulking agent", "Adds volume to a formula."],
    "BUFFERING": ["Buffering agent", "Helps control or maintain a formula's acidity or alkalinity."],
    "COLORANT": ["Colorant", "Adds or adjusts color in a cosmetic product."],
    "CHELATING": ["Chelating agent", "Binds certain metal ions in a formula."],
    "DEODORANT": ["Deodorant", "Listed for a deodorant function; the ingredient name alone does not establish a product outcome."],
    "DENATURANT": ["Denaturant", "Can make a substance unsuitable for ingestion; a cosmetic-function listing is not a skin-benefit claim."],
    "EMULSION STABILISING": ["Emulsion stabilizer", "Helps an emulsion resist separating."],
    "FILM FORMING": ["Film former", "Can form a film on a surface."],
    "FRAGRANCE": ["Fragrance", "Listed for a fragrance-related function."],
    "GEL FORMING": ["Gel former", "Helps create a gel-like consistency."],
    "HAIR CONDITIONING": ["Hair conditioner", "Listed for conditioning hair."],
    "HAIR FIXING": ["Hair fixative", "Helps hold a hairstyle in place."],
    "HUMECTANT": ["Humectant", "Attracts or retains water in a formula or at its surface."],
    "OPACIFYING": ["Opacifier", "Makes a formula less transparent."],
    "ORAL CARE": ["Oral-care function", "Listed for use in oral-care products."],
    "PERFUMING": ["Perfuming agent", "Listed for adding or modifying a product's scent."],
    "PRESERVATIVE": ["Preservative", "Listed for helping preserve a cosmetic formula; this does not establish the preservation performance of a finished product."],
    "REFATTING": ["Refatting agent", "Listed for a refatting function, commonly used to modify cleansing-product feel."],
    "SKIN CONDITIONING": ["Skin conditioning", "Listed for a general skin-conditioning function; this does not specify a clinical skin benefit."],
    "SKIN CONDITIONING - EMOLLIENT": ["Emollient", "Helps soften or smooth the feel of skin in a cosmetic formula."],
    "SKIN CONDITIONING - HUMECTANT": ["Humectant / skin conditioning", "Listed for skin conditioning with a humectant function."],
    "SKIN CONDITIONING - MISCELLANEOUS": ["Skin conditioning", "Listed for a skin-conditioning function; the specific effect is not stated."],
    "SKIN CONDITIONING - OCCLUSIVE": ["Occlusive skin conditioning", "Listed for an occlusive skin-conditioning function; this does not establish a finished-product result."],
    "SKIN PROTECTING": ["Skin protecting", "Listed for a skin-protecting cosmetic function; this is not a medical or safety conclusion."],
    "SOOTHING": ["Soothing", "Listed for a soothing cosmetic function; this alone does not establish a clinical result."],
    "SOLVENT": ["Solvent", "Helps dissolve or carry other ingredients in a formula."],
    "SURFACTANT - CLEANSING": ["Cleansing surfactant", "Listed for a surfactant cleansing function."],
    "SURFACTANT - EMULSIFYING": ["Emulsifier", "Helps combine ingredients such as oil and water into an emulsion."],
    "SURFACTANT - FOAM BOOSTING": ["Foam booster", "Can increase or stabilize foam."],
    "SURFACTANT - HYDROTROPE": ["Hydrotrope", "Can help improve the solubility of some ingredients in a formula."],
    "TONIC": ["Tonic", "Listed for a tonic cosmetic function; the term does not establish a specific skin outcome."],
    "VISCOSITY CONTROLLING": ["Viscosity controller", "Helps adjust a formula's thickness or flow."]
  };
  const functionDisplayPriority = [
    "HUMECTANT", "SKIN CONDITIONING - HUMECTANT", "SKIN CONDITIONING - EMOLLIENT",
    "ANTIOXIDANT", "SKIN CONDITIONING - OCCLUSIVE", "SKIN CONDITIONING",
    "SKIN PROTECTING", "SOOTHING", "SOLVENT", "SURFACTANT - EMULSIFYING", "PRESERVATIVE",
    "BUFFERING", "CHELATING", "VISCOSITY CONTROLLING"
  ];
  const ingredientLibraryData = {
    schemaVersion: 1,
    records: [{
      id: "inci:niacinamide",
      inciName: "Niacinamide",
      alternativeNames: [{
        name: "Nicotinamide",
        sourceIds: ["cir-2005", "mechanism-review-2021"]
      }],
      verificationStatus: "partially-verified",
      marketRegions: [],
      sources: [
        {
          id: "cir-2005",
          title: "Final report of the safety assessment of niacinamide and niacin",
          url: "https://pubmed.ncbi.nlm.nih.gov/16596767/",
          organisation: "Cosmetic Ingredient Review Expert Panel",
          publisher: "International Journal of Toxicology",
          sourceType: "Expert-panel safety assessment",
          publicationYear: 2005,
          dateChecked: "2026-12-08",
          verificationStatus: "verified",
          marketRegion: "United States"
        },
        {
          id: "hakozaki-2002",
          title: "The effect of niacinamide on reducing cutaneous pigmentation and suppression of melanosome transfer",
          url: "https://pubmed.ncbi.nlm.nih.gov/12100180/",
          organisation: "Hakozaki et al.",
          publisher: "British Journal of Dermatology",
          sourceType: "Clinical trial and laboratory study",
          publicationYear: 2002,
          dateChecked: "2026-12-08",
          verificationStatus: "verified"
        },
        {
          id: "bissett-2004",
          title: "Topical niacinamide reduces yellowing, wrinkling, red blotchiness, and hyperpigmented spots in aging facial skin",
          url: "https://pubmed.ncbi.nlm.nih.gov/18492135/",
          organisation: "Bissett et al.",
          publisher: "International Journal of Cosmetic Science",
          sourceType: "Randomized split-face clinical study",
          publicationYear: 2004,
          dateChecked: "2026-12-08",
          verificationStatus: "verified"
        },
        {
          id: "draelos-2006",
          title: "The effect of 2% niacinamide on facial sebum production",
          url: "https://pubmed.ncbi.nlm.nih.gov/16766489/",
          organisation: "Draelos et al.",
          publisher: "Journal of Cosmetic and Laser Therapy",
          sourceType: "Two clinical trials",
          publicationYear: 2006,
          dateChecked: "2026-12-08",
          verificationStatus: "verified"
        },
        {
          id: "mechanism-review-2021",
          title: "Mechanistic Basis and Clinical Evidence for the Applications of Nicotinamide (Niacinamide) to Control Skin Aging and Pigmentation",
          url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8389214/",
          organisation: "Boo",
          publisher: "Antioxidants",
          sourceType: "Narrative review",
          publicationYear: 2021,
          dateChecked: "2026-12-08",
          verificationStatus: "verified"
        },
        {
          id: "delivery-review-2024",
          title: "Niacinamide: a review on dermal delivery strategies and clinical evidence",
          url: "https://pubmed.ncbi.nlm.nih.gov/38722460/",
          organisation: "Ong and Goh",
          publisher: "Drug Delivery and Translational Research",
          sourceType: "Review",
          publicationYear: 2024,
          dateChecked: "2026-12-08",
          verificationStatus: "verified"
        }
      ],
      cosmeticFunctions: [],
      researchClaims: [
        {
          id: "pigmentation-5-percent-2002",
          type: "skin-benefit",
          claim: "A report included a paired comparison of a 5% niacinamide moisturizer and vehicle in 18 people with hyperpigmentation; the accessible abstract does not attribute individual outcomes to that comparison.",
          evidenceCategory: "Insufficient",
          evidenceRationale: "The abstract reports results across two clinical studies without assigning each outcome to a specific study. The full article was not reviewed.",
          studyDesign: "Paired clinical comparison using niacinamide moisturizer and vehicle; the abstract describes image analysis and visual grading across the clinical studies.",
          concentration: "5% niacinamide moisturizer",
          duration: "The abstract reports clinical findings after 4 weeks, without specifying the full study duration.",
          population: "18 Japanese women with facial hyperpigmentation",
          sampleSize: 18,
          mainFindings: "The abstract reports decreased hyperpigmentation and increased skin lightness versus vehicle across the clinical studies after 4 weeks, without assigning each outcome to this comparison.",
          limitations: "Small sample; study-specific results and full follow-up cannot be established from the abstract. This tested moisturizer does not establish performance in other formulations.",
          sourceIds: ["hakozaki-2002"]
        },
        {
          id: "facial-lightness-sunscreen-2002",
          type: "skin-benefit",
          claim: "A report included 120 people with facial tanning assigned two of three treatments: vehicle, sunscreen, and 2% niacinamide plus sunscreen; the accessible abstract does not attribute individual outcomes to that comparison.",
          evidenceCategory: "Insufficient",
          evidenceRationale: "The abstract combines findings from two studies and does not report this comparison's individual results. The sunscreen prevents attributing an outcome to niacinamide alone.",
          studyDesign: "Clinical comparison; participants received two of three treatments.",
          concentration: "2% niacinamide plus sunscreen; sunscreen SPF not specified in the abstract",
          duration: "The abstract reports clinical findings after 4 weeks, without specifying the full study duration.",
          population: "120 Japanese women with facial tanning",
          sampleSize: 120,
          mainFindings: "The abstract reports decreased hyperpigmentation and increased skin lightness versus vehicle across the clinical studies after 4 weeks, without assigning each outcome to this comparison.",
          limitations: "The full article was not reviewed; study-specific results and full follow-up cannot be established from the abstract. The active product also contained sunscreen.",
          sourceIds: ["hakozaki-2002"]
        },
        {
          id: "aging-skin-appearance-2004",
          type: "skin-benefit",
          claim: "A 5% niacinamide moisturizer improved several measured aspects of facial skin appearance versus moisturizer control in one 12-week study.",
          evidenceCategory: "Limited",
          evidenceRationale: "The double-blind randomized split-face design compared matched products in 50 participants, but this is one relatively small, short-term study of a finished formula and the authors were affiliated with the product manufacturer.",
          studyDesign: "Double-blind, placebo-controlled, left-right randomized split-face clinical study.",
          concentration: "5% niacinamide in moisturizer",
          duration: "12 weeks; application frequency not specified in the abstract",
          population: "50 Caucasian women aged 40–60 years",
          sampleSize: 50,
          mainFindings: "Compared with control, the niacinamide moisturizer significantly improved fine lines/wrinkles, hyperpigmentation spots, texture, red blotchiness, and skin yellowing (sallowness).",
          limitations: "One study and one tested moisturizer; population and duration limit generalization. A multi-ingredient finished product comparison cannot establish performance in every product or individual.",
          sourceIds: ["bissett-2004"]
        },
        {
          id: "sebum-japan-2006",
          type: "skin-benefit",
          claim: "In a Japanese clinical trial, a 2% niacinamide moisturizer was associated with lower measured sebum excretion rate after 2 and 4 weeks than placebo moisturizer.",
          evidenceCategory: "Limited",
          evidenceRationale: "A double-blind placebo-controlled trial reported differences at two follow-up points, but the result is from one short study and does not establish acne prevention or treatment.",
          studyDesign: "Double-blind, placebo-controlled comparison of two independent balanced groups.",
          concentration: "2% niacinamide moisturizer",
          duration: "4 weeks; measurements at baseline, week 2, and week 4",
          population: "Japanese subjects; demographic details beyond the study population were not supplied in the abstract",
          sampleSize: 100,
          mainFindings: "The niacinamide group had significantly lower sebum excretion rate after 2 and 4 weeks than placebo.",
          limitations: "Short-term measurement of sebum excretion rate is not evidence of acne treatment, reduced casual sebum in every population, or a specific finished-product outcome.",
          sourceIds: ["draelos-2006"]
        },
        {
          id: "sebum-us-2006",
          type: "skin-benefit",
          claim: "In a small Caucasian split-face study, topical 2% niacinamide was associated with reduced casual sebum level at 6 weeks, but not reduced sebum excretion rate.",
          evidenceCategory: "Limited",
          evidenceRationale: "The study used a randomized split-face comparison, but included 30 subjects and reported different outcomes for casual sebum level and sebum excretion rate.",
          studyDesign: "Randomized split-face clinical study.",
          concentration: "Topical 2% niacinamide; formulation not specified for this study in the abstract",
          duration: "6 weeks; measurements at baseline, week 3, and week 6",
          population: "Caucasian subjects; demographic details beyond the study population were not supplied in the abstract",
          sampleSize: 30,
          mainFindings: "At 6 weeks, casual sebum level was significantly reduced; sebum excretion rate was not significantly reduced.",
          limitations: "Small sample and short follow-up. The two measured sebum outcomes differed; this is not evidence of acne prevention or treatment.",
          sourceIds: ["draelos-2006"]
        }
      ],
      mechanisms: [{
        id: "melanosome-transfer",
        statement: "Inhibition of melanosome transfer from melanocytes to keratinocytes is a proposed explanation for some pigmentation findings.",
        evidenceStatus: "proposed",
        experimentalModel: "Keratinocyte/melanocyte coculture model",
        details: "Hakozaki et al. reported 35–68% inhibition of melanosome transfer in a keratinocyte/melanocyte coculture model. The 2021 review describes this as a possible mechanism and notes that niacinamide's specific molecular targets for skin aging and pigmentation are not convincingly established.",
        limitations: "A laboratory mechanism is not itself a demonstrated clinical outcome. The 2021 review says it remains unclear whether effects are direct or mediated through metabolites and reports no convincing specific molecular target.",
        sourceIds: ["hakozaki-2002", "mechanism-review-2021"]
      }],
      safetyAssessments: [{
        id: "cir-cosmetic-safety-2005",
        title: "Cosmetic Ingredient Review Expert Panel safety assessment",
        summary: "The Panel concluded niacinamide and niacin were safe as used in cosmetics, based on the data reviewed and then-current use concentrations. The report's abstract describes no stinging in clinical tests up to 10%, no irritation in use tests and a 21-day cumulative irritation test up to 5%, and no sensitization or photosensitization in the tests discussed. Rabbit skin tests were mostly non-irritant to marginally irritating; some formulations produced ocular irritation. The report also discusses animal and in-vitro findings.",
        scope: "The report assessed niacinamide and niacin together for toxicological review, while identifying niacinamide as nicotinamide and niacin as nicotinic acid. The two names are not interchangeable ingredient identities.",
        limitations: "This 2005 assessment reflects the evidence and cosmetic use concentrations considered at that time. It is not a guarantee that every formulation will suit every person, and it does not replace product-specific or current regional regulatory review.",
        sourceIds: ["cir-2005"]
      }],
      reviewSummaries: [
        {
          summary: "The 2021 narrative review discusses proposed biological mechanisms and clinical studies involving topical niacinamide alone or in combinations. It explicitly notes that specific molecular targets are not convincingly established.",
          limitations: "A narrative review synthesizes heterogeneous studies; combination-formula outcomes do not isolate niacinamide's contribution.",
          sourceIds: ["mechanism-review-2021"]
        },
        {
          summary: "The 2024 review covers dermal delivery strategies and summarizes clinical evidence for topical niacinamide.",
          limitations: "The review is secondary evidence. Its abstract does not provide study-level details sufficient to support additional individual claims here.",
          sourceIds: ["delivery-review-2024"]
        }
      ],
      identityNotes: [
        {
          text: "Niacinamide is also called nicotinamide. Niacin is nicotinic acid, a distinct ingredient; this record does not treat the two as synonyms.",
          sourceIds: ["cir-2005", "mechanism-review-2021"]
        }
      ],
      limitations: [
        "Ingredient presence alone does not establish concentration, finished-product performance, or individual suitability.",
        "The cited clinical findings concern specific finished products, populations, outcomes, and study periods; they do not establish that every niacinamide product produces the same result.",
        "Evidence from one ingredient assessment does not guarantee that every formulation will suit every person."
      ],
      unknowns: [
        { topic: "Officially recognised EU cosmetic functions", status: "not verified against an authoritative CosIng entry; no function is asserted" },
        { topic: "Individual suitability and response", status: "cannot be determined from an ingredient name or the cited studies" },
        { topic: "Concentration and performance in a user's product", status: "unknown from an ingredient list alone" },
        { topic: "Long-term outcomes across populations and formulations", status: "not established by the cited studies" },
        { topic: "Market or regulatory status outside the scope of the cited CIR assessment", status: "not assessed in this record" }
      ]
    }]
  };
  const pilotReviewedDate = "2026-12-08";
  const pilotSource = (id, title, url, organisation, sourceType, publicationYear, verificationStatus = "verified") => ({
    id, title, url, organisation, sourceType, publicationYear, dateChecked: pilotReviewedDate, verificationStatus
  });
  const pilotDefaults = () => ({
    schemaVersion: 1,
    verificationStatus: "partially-verified",
    profileCompleteness: "partial",
    reviewStatus: "partially-reviewed",
    lastReviewed: pilotReviewedDate,
    marketRegions: [],
    cosmeticFunctions: [],
    researchClaims: [],
    mechanisms: [],
    safetyAssessments: [],
    reviewSummaries: [],
    limitations: [generalLimitations],
    unknowns: [{ topic: "Individual finished-product safety and effectiveness", status: "Not established by an ingredient name or ingredient-level research." }]
  });
  const glycerinCosing = pilotSource("glycerin-cosing", "CosIng ingredient entry: Glycerin", `${cosingBase}34040`, "European Commission", "Official cosmetic ingredients database", null);
  const glycerinCIR = pilotSource("glycerin-cir", "Safety Assessment of Glycerin as Used in Cosmetics", "https://pubmed.ncbi.nlm.nih.gov/31840548/", "Becker et al., Cosmetic Ingredient Review Expert Panel", "Expert-panel safety assessment", null);
  const glycerinReview = pilotSource("glycerin-review", "Glycerol and the skin: holistic approach to its origin and functions", "https://pubmed.ncbi.nlm.nih.gov/18510666/", "Fluhr et al.", "Narrative review", 2008);
  const hyaluronicReview = pilotSource("ha-review", "Hyaluronic Acid in Topical Applications: The Various Forms and Biological Effects of a Hero Molecule in the Cosmetics Industry", "https://pubmed.ncbi.nlm.nih.gov/41463312/", "Zanchetta, Scandolera and Reynaud", "Review", 2025);
  const salicylicIdentity = pilotSource("salicylic-pubchem", "Salicylic Acid", "https://pubchem.ncbi.nlm.nih.gov/compound/338", "National Center for Biotechnology Information, PubChem", "Chemical identity database", null);
  const salicylicUnavailable = pilotSource("salicylic-jaad", "JAAD article S0190-9622(23)03389-3: title and findings not confirmed", "https://www.jaad.org/article/S0190-9622(23)03389-3/fulltext", "Journal of the American Academy of Dermatology", "Unverified article", null, "unverified");
  const retinolSCCS = pilotSource("retinol-sccs", "Revision of the scientific opinion on vitamin A (retinol, retinyl acetate, retinyl palmitate), SCCS/1639/21", "https://health.ec.europa.eu/publications/revision-scientific-opinion-sccs157616-vitamin-retinol-retinyl-acetate-retinyl-palmitate_en", "European Commission Scientific Committee on Consumer Safety", "Regulatory scientific opinion", 2022);
  const retinolReview = pilotSource("retinol-review", "Evidence for the Efficacy of Over-the-counter Vitamin A Cosmetic Products in the Improvement of Facial Skin Aging: A Systematic Review", "https://pubmed.ncbi.nlm.nih.gov/34980969/", "Spierings", "Systematic review of human clinical trials", 2021);
  for (const source of [glycerinCIR, glycerinReview]) {
    source.accessLimitations = "Abstract reviewed; full text was not reviewed. Study-level details and risk of bias cannot be independently assessed from the abstract.";
  }
  hyaluronicReview.accessLimitations = "Abstract and selected full-text sections reviewed; individual underlying studies were not independently assessed. Authors reported industry affiliations.";
  retinolReview.accessLimitations = "Abstract and selected full-text sections reviewed; underlying trials were not independently reassessed. The review uses retinols broadly to include distinct vitamin A derivatives.";
  for (const source of ingredientLibraryData.records[0].sources) {
    if (source.id !== "mechanism-review-2021") {
      source.accessLimitations = "Abstract reviewed; full text was not reviewed. Study-level details and risk of bias cannot be independently assessed from the abstract.";
    } else {
      source.accessLimitations = "Abstract and selected full-text sections reviewed; underlying studies were not independently reassessed.";
    }
  }
  salicylicUnavailable.accessLimitations = "The article could not be accessed; title, authors, date and findings were not confirmed.";
  const noFunction = "A source-backed cosmetic function has not yet been curated in this profile.";
  ingredientLibraryData.records.push(
    {
      ...pilotDefaults(), id: "inci:glycerin", inciName: "Glycerin",
      alternativeNames: ["glycerol", "Glycerine", "1,2,3-Propanetriol"].map(name => ({ name, sourceIds: ["glycerin-cosing"], confidence: "supported" })),
      sources: [glycerinCosing, glycerinCIR, glycerinReview],
      identityNotes: [{ text: "Glycerin is also called glycerol; propylene glycol is a distinct ingredient.", sourceIds: ["glycerin-cosing"] }],
      cosmeticFunctions: [{ function: "Humectant", explanation: "Listed as a humectant in the cosmetic ingredient reference.", verificationStatus: "verified", sourceIds: ["glycerin-cosing"] }],
      researchClaims: [{
        id: "glycerin-hydration-review", type: "skin-benefit",
        claim: "A narrative review describes hydration and barrier-related findings for topical glycerol-containing preparations.",
        evidenceCategory: "Limited", evidenceRationale: "The abstract of a narrative review reports findings but does not permit independent appraisal of the underlying studies or a particular formulation.",
        studyDesign: "Narrative review of topical and mechanistic studies", population: "Varied populations; not specified in this summary",
        mainFindings: "The review abstract discusses hydration and barrier-related findings.", limitations: "Only the abstract was reviewed; study populations, formulations and risk of bias were not independently assessed. No specific finished-product effect is established.",
        sourceIds: ["glycerin-review"]
      }],
      safetyAssessments: [{
        id: "glycerin-cir-safety", title: glycerinCIR.title,
        summary: "The expert panel concluded glycerin was safe in the practices of use and concentrations described in its assessment.",
        scope: "Cosmetic ingredients under the conditions reviewed by the panel.", jurisdiction: "United States", assessmentDate: null,
        limitations: "The assessment reviewed animal and human data and specific practices of use; it does not guarantee every finished product is safe or suitable.",
        sourceIds: ["glycerin-cir"]
      }]
    },
    {
      ...pilotDefaults(), id: "inci:hyaluronic acid", inciName: "Hyaluronic Acid", alternativeNames: [],
      sources: [hyaluronicReview],
      identityNotes: [{ text: "Hyaluronic Acid is discussed in the cited review. Sodium Hyaluronate is a distinct sodium salt and is not an alias in this library.", sourceIds: ["ha-review"] }],
      researchClaims: [{
        id: "ha-topical-review", type: "skin-benefit",
        claim: "A review discusses skin and hair findings for topical hyaluronic-acid-containing formulations and derivatives.",
        evidenceCategory: "Insufficient", evidenceRationale: "The review discusses diverse studies but no specific outcome or underlying study has been independently appraised for this summary.",
        studyDesign: "Review of topical forms and studies", population: "Varied studies; not specified in this summary",
        mainFindings: "The authors review cosmetic applications and discuss effects of different forms.", limitations: "Selected review sections, not individual underlying studies, were assessed. Authors have industry affiliations. The review includes derivatives and different molecular weights; its findings cannot be assigned to every formulation or the sodium salt alone.",
        sourceIds: ["ha-review"]
      }]
    },
    {
      ...pilotDefaults(), id: "inci:salicylic acid", inciName: "Salicylic Acid",
      alternativeNames: [{ name: "2-hydroxybenzoic acid", sourceIds: ["salicylic-pubchem"], confidence: "supported" }],
      sources: [salicylicIdentity, salicylicUnavailable],
      identityNotes: [{ text: "Salicylic Acid is 2-hydroxybenzoic acid. Sodium salicylate and acetylsalicylic acid are distinct substances, not aliases in this profile.", sourceIds: ["salicylic-pubchem"] }],
      unknowns: [
        { topic: "Supplied JAAD article", status: "The article could not be accessed and its title and findings were not confirmed; no claim has been extracted." },
        { topic: "Cosmetic functions, clinical effects and safety assessment", status: "Not yet researched in this profile." }
      ]
    },
    {
      ...pilotDefaults(), id: "inci:retinol", inciName: "Retinol", alternativeNames: [],
      sources: [retinolSCCS, retinolReview],
      identityNotes: [{ text: "Retinol is assessed alongside retinyl acetate and retinyl palmitate in the SCCS opinion; these are distinct substances, not aliases.", sourceIds: ["retinol-sccs"] }],
      researchClaims: [{
        id: "retinol-wrinkle-review", type: "skin-benefit",
        claim: "A systematic review found mixed and weak evidence for effects of the studied over-the-counter vitamin A formulations on fine facial lines.",
        evidenceCategory: "Mixed", evidenceRationale: "Four of nine trials reported no statistically significant difference; the review identified major methodological flaws in the five reporting positive results.",
        studyDesign: "Systematic review of nine randomized double-blind vehicle-controlled clinical trials",
        population: "Adults in the reviewed facial skin-aging studies; populations vary by trial",
        mainFindings: "The review described weak evidence for a possible mild effect on fine lines and questioned the validity of positive results.",
        limitations: "The review uses 'retinols' broadly for distinct vitamin A derivatives; its underlying trials were not independently reassessed. It does not establish a result for a particular product or person.",
        sourceIds: ["retinol-review"]
      }],
      safetyAssessments: [{
        id: "retinol-sccs-2022", title: "SCCS/1639/21 vitamin A opinion",
        summary: "The SCCS considered vitamin A safe at the specified retinol-equivalent concentrations in the product categories examined; combined exposure can be of concern for highly exposed consumers.",
        scope: "The opinion considered 0.05% retinol equivalent in body lotion and 0.3% in other leave-on and rinse-off products; it did not draw a conclusion on cosmetic contribution to total exposure because of model inconsistencies.",
        jurisdiction: "European Union", assessmentDate: "2022-10-25",
        limitations: "This scientific opinion is not proof of safety or suitability of every formulation and is not a statement of current legal limits.",
        sourceIds: ["retinol-sccs"]
      }]
    }
  );
  for (const record of ingredientLibraryData.records) {
    record.schemaVersion = 1;
    record.profileCompleteness ||= "partial";
    record.reviewStatus ||= "partially-reviewed";
    record.lastReviewed ||= pilotReviewedDate;
    for (const alternative of record.alternativeNames) alternative.confidence ||= "supported";
  }
  const structuredIngredientRecords = new Map(
    ingredientLibraryData.records.map(record => [normalizeIngredientName(record.inciName), record])
  );
  const structuredIngredientAliases = new Map();
  for (const [ingredientKey, record] of structuredIngredientRecords) {
    structuredIngredientAliases.set(ingredientKey, ingredientKey);
    for (const alternative of record.alternativeNames) {
      structuredIngredientAliases.set(normalizeIngredientName(alternative.name), ingredientKey);
    }
  }

  function structuredReferenceFor(record) {
    const sourceById = new Map(record.sources.map(source => [source.id, source]));
    const resolveSources = sourceIds => sourceIds
      .map(sourceId => sourceById.get(sourceId))
      .filter(Boolean);
    const cosmeticClaims = record.cosmeticFunctions.map(claim => ({
      ...claim,
      claimType: "cosmetic-function",
      sources: resolveSources(claim.sourceIds || [])
    }));
    const researchClaims = record.researchClaims
      .map(claim => ({
        ...claim,
        evidenceDetail: claim.mainFindings,
        sources: resolveSources(claim.sourceIds)
      }));
    const skinBenefitClaims = researchClaims
      .filter(claim => claim.type === "skin-benefit")
      .map(claim => ({ ...claim, claimType: "research-supported-benefit" }));
    const scientificInformation = researchClaims
      .filter(claim => claim.type !== "skin-benefit");
    const safetyAssessments = record.safetyAssessments.map(assessment => ({
      ...assessment,
      sources: resolveSources(assessment.sourceIds)
    }));
    const mechanisms = record.mechanisms.map(mechanism => ({
      ...mechanism,
      sources: resolveSources(mechanism.sourceIds)
    }));
    const reviewSummaries = record.reviewSummaries.map(review => ({
      ...review,
      sources: resolveSources(review.sourceIds)
    }));
    const identityNotes = record.identityNotes.map(note => ({
      ...note,
      sources: resolveSources(note.sourceIds)
    }));
    const sources = [...new Map(
      [
        ...record.sources,
        ...record.alternativeNames.flatMap(alternative => resolveSources(alternative.sourceIds)),
        ...cosmeticClaims.flatMap(claim => claim.sources),
        ...researchClaims.flatMap(claim => claim.sources),
        ...safetyAssessments.flatMap(assessment => assessment.sources),
        ...mechanisms.flatMap(mechanism => mechanism.sources),
        ...reviewSummaries.flatMap(review => review.sources),
        ...identityNotes.flatMap(note => note.sources)
      ].map(source => [source.id || source.url, source])
    ).values()];
    const functions = [...new Set(cosmeticClaims.map(claim => claim.function))];
    return {
      inciName: record.inciName,
      name: record.inciName,
      synonyms: record.alternativeNames.map(alternative => alternative.name),
      otherNames: record.alternativeNames.map(alternative => alternative.name),
      functions,
      description: "This partially verified reference separates sourced findings from evidence gaps. It is not a complete scientific assessment.",
      simpleExplanation: `${record.inciName} is the name used for this record; sourced findings and unverified areas are shown separately below.`,
      function: functions.join(", "),
      reasons: functions.length ? `Listed cosmetic functions: ${functions.join(", ")}.` : noFunction,
      presence: "Presence alone does not establish exact identity, amount, purpose, finished-product result, or individual suitability.",
      whyFormulatorsIncludeIt: functions.length ? `Listed cosmetic functions: ${functions.join(", ")}.` : noFunction,
      whatItIs: identityNotes.map(note => note.text).join(" ") || "Identity information has not yet been curated.",
      whatItIsSources: identityNotes.flatMap(note => note.sources),
      commonApplications: [],
      cosmeticClaims,
      skinBenefitClaims,
      hairBenefitClaims: [],
      hairBenefitEvidence: "Insufficient",
      sensitivityInformation: [],
      sensitivityAssessmentStatus: "not-assessed",
      ingredientCombinations: { commonlyUsed: [], considerations: [], evidenceGaps: [] },
      combinationEvidenceStatus: "not-researched",
      scientificInformation,
      scientificInformationStatus: scientificInformation.length ? "curated" : "not-researched",
      researchClaims,
      mechanisms,
      reviewSummaries,
      identityNotes,
      safetyAssessments,
      safetyAssessmentStatus: safetyAssessments.length ? "curated" : "not-assessed",
      limitations: record.limitations.join(" "),
      sources,
      evidence: functions.length ? "Strong" : "Insufficient",
      evidenceCategory: functions.length ? "Strong" : "Insufficient",
      evidenceDetail: functions.length
        ? "Evidence for registry-listed cosmetic functions is provided with the relevant claim sources."
        : "No official cosmetic function has been verified for this record.",
      cosmeticFunctionStatus: record.cosmeticFunctions.length ? "verified" : "unverified",
      skinBenefitEvidence: skinBenefitClaims.length && skinBenefitClaims.every(claim =>
        claim.evidenceCategory === skinBenefitClaims[0].evidenceCategory)
        ? skinBenefitClaims[0].evidenceCategory : "Insufficient",
      researchStatus: "partially-curated",
      dateChecked: "",
      referenceVerificationStatus: record.verificationStatus,
      marketRegions: record.marketRegions,
      unknowns: record.unknowns,
      libraryRecordVersion: ingredientLibraryData.schemaVersion,
      libraryProfile: record
    };
  }
  const structuredIngredientReferences = new Map(
    [...structuredIngredientRecords].map(([key, record]) => [key, structuredReferenceFor(record)])
  );

  // Exact INCI matches from CosIng. Functions are registry-listed cosmetic functions,
  // not claims about clinical skin benefits or the performance of any finished product.
  const cosingEntries = {
    "Aqua": ["31959", ["SOLVENT"], ["water"]],
    "Caprylic/Capric Triglyceride": ["74816", ["FRAGRANCE", "SOLVENT", "PERFUMING", "SKIN CONDITIONING - OCCLUSIVE"], []],
    "Ethylhexyl Palmitate": ["33890", ["SKIN CONDITIONING - EMOLLIENT", "PERFUMING"], ["Hexadecanoic acid, 2-ethylhexyl ester", "Octyl palmitate"]],
    "Cetyl Alcohol": ["32596", ["SKIN CONDITIONING - EMOLLIENT", "SURFACTANT - EMULSIFYING", "EMULSION STABILISING", "SURFACTANT - FOAM BOOSTING", "FRAGRANCE", "OPACIFYING", "SURFACTANT - CLEANSING", "VISCOSITY CONTROLLING"], ["Hexadecan-1-ol"]],
    "Cetearyl Alcohol": ["75132", ["SKIN CONDITIONING - EMOLLIENT", "SURFACTANT - EMULSIFYING", "EMULSION STABILISING", "SURFACTANT - FOAM BOOSTING", "OPACIFYING", "SURFACTANT - CLEANSING", "VISCOSITY CONTROLLING"], []],
    "Dimethicone": ["33401", ["ANTIFOAMING", "SKIN CONDITIONING - EMOLLIENT", "SKIN CONDITIONING", "SKIN PROTECTING"], ["dimeticone"]],
    "Sorbitol": ["38191", ["HUMECTANT", "FRAGRANCE", "SKIN CONDITIONING", "PERFUMING"], ["D-Glucitol"]],
    "Sodium Polyacrylate": ["79997", ["ABSORBENT", "BINDING", "SKIN CONDITIONING - EMOLLIENT", "EMULSION STABILISING", "FILM FORMING", "HAIR FIXING", "SKIN CONDITIONING", "VISCOSITY CONTROLLING"], ["2-Propenoic acid, homopolymer, sodium salt"]],
    "Phenoxyethanol": ["36522", ["ANTIMICROBIAL", "PRESERVATIVE"], ["2-Phenoxyethanol"]],
    "Ethylhexylglycerin": ["33896", ["DEODORANT", "SKIN CONDITIONING"], ["1,2-Propanediol, 3-(2-ethylhexyloxy)"]],
    "Stearyl Alcohol": ["38319", ["SKIN CONDITIONING - EMOLLIENT", "SURFACTANT - EMULSIFYING", "EMULSION STABILISING", "SURFACTANT - FOAM BOOSTING", "FRAGRANCE", "OPACIFYING", "REFATTING", "SURFACTANT - CLEANSING", "VISCOSITY CONTROLLING"], ["Octadecan-1-ol"]],
    "Maris Aqua": ["35170", ["HUMECTANT", "SOLVENT"], []],
    "Cetearyl Glucoside": ["75137", ["SURFACTANT - EMULSIFYING", "SURFACTANT - CLEANSING"], []],
    "Parfum": ["35851", ["FRAGRANCE", "PERFUMING"], []],
    "Persea Gratissima Oil": ["79502", ["SKIN CONDITIONING"], []],
    "Potassium Cetyl Phosphate": ["79512", ["SURFACTANT - EMULSIFYING", "SURFACTANT - CLEANSING"], []],
    "Simmondsia Chinensis Seed Oil": ["58617", ["SKIN CONDITIONING - EMOLLIENT", "HAIR CONDITIONING", "SKIN CONDITIONING"], []],
    "Ozokerite": ["78292", ["BINDING", "EMULSION STABILISING", "OPACIFYING", "VISCOSITY CONTROLLING"], []],
    "Allantoin": ["31411", ["SKIN CONDITIONING", "SKIN PROTECTING", "SOOTHING"], ["Urea, (2,5-dioxo-4-imidazolidinyl)-"]],
    "Sodium Dehydroacetate": ["37851", ["PRESERVATIVE"], ["Sodium 1-(3,4-dihydro-6-methyl-2,4-dioxo-2H-pyran-3-ylidene)ethanolate"]],
    "Dimethicone Crosspolymer": ["55749", ["EMULSION STABILISING", "HAIR FIXING", "VISCOSITY CONTROLLING"], []],
    "Lecithin": ["34995", ["ANTISTATIC", "SKIN CONDITIONING - EMOLLIENT", "SURFACTANT - EMULSIFYING", "SKIN CONDITIONING"], []],
    "Propylene Glycol": ["37269", ["HUMECTANT", "FRAGRANCE", "SOLVENT", "VISCOSITY CONTROLLING", "SKIN CONDITIONING - HUMECTANT", "SKIN CONDITIONING - MISCELLANEOUS"], ["Propane-1,2-diol"]],
    "Tocopherol": ["80273", ["ANTIOXIDANT", "FRAGRANCE", "SKIN CONDITIONING - MISCELLANEOUS", "SKIN CONDITIONING - OCCLUSIVE"], ["alpha-tocopherol", "Vitamin E"]],
    "Ascorbyl Palmitate": ["32007", ["ANTIOXIDANT", "FRAGRANCE"], ["6-O-Palmitoylascorbic acid"]],
    "Sodium Hyaluronate": ["79556", ["HUMECTANT", "SKIN CONDITIONING"], ["Hyaluronate Sodium", "Hyaluronic acid, sodium, salt"]],
    "Glucose": ["34012", ["HUMECTANT"], ["dextrose"]],
    "Juniperus Virginiana Oil": ["78070", ["FRAGRANCE", "TONIC"], []],
    "Geranyl Acetate": ["33995", ["TONIC", "PERFUMING"], []],
    "Citric Acid": ["32858", ["BUFFERING", "CHELATING", "FRAGRANCE"], ["2-Hydroxy-1,2,3-propanetricarboxylic acid"]],
    "Tropaeolum Majus Extract": ["80441", ["ANTIMICROBIAL", "SKIN CONDITIONING", "TONIC"], []],
    "CI 42090": ["32756", ["COLORANT", "HAIR DYEING"], []],
    "CI 17200": ["32730", ["COLORANT", "HAIR DYEING"], []],
    "Glycerin": ["34040", ["DENATURANT", "HAIR CONDITIONING", "HUMECTANT", "ORAL CARE", "SKIN PROTECTING", "SOLVENT", "VISCOSITY CONTROLLING", "PERFUMING", "FRAGRANCE", "SKIN CONDITIONING - HUMECTANT"], ["glycerol", "Glycerine", "1,2,3-Propanetriol"]],
    "Carbomer": ["74820", ["EMULSION STABILISING", "GEL FORMING", "VISCOSITY CONTROLLING"], []],
    "Glyceryl Caprylate": ["34049", ["DEODORANT", "SKIN CONDITIONING - EMOLLIENT", "SURFACTANT - EMULSIFYING"], ["Octanoic acid, monoester with glycerol"]],
    "Paeonia Lactiflora Root Extract": ["58067", ["SKIN CONDITIONING"], []],
    "Mallow Leaf Extract": ["83572", ["SKIN CONDITIONING"], ["Malva sylvestris leaf extract"]],
    "Dendrobium Nobile Extract": ["55726", ["SKIN CONDITIONING"], []],
    "Sodium Hydroxide": ["37890", ["BUFFERING", "DENATURANT"], []],
    "Caprylyl Glycol": ["74860", ["DEODORANT", "SKIN CONDITIONING - EMOLLIENT", "HAIR CONDITIONING", "SKIN CONDITIONING"], ["Octane-1,2-diol"]],
    "Bis-PEG-18 Methyl Ether Dimethyl Silane": ["54713", ["SKIN CONDITIONING - EMOLLIENT", "SURFACTANT - FOAM BOOSTING", "HAIR CONDITIONING", "HUMECTANT", "SURFACTANT - HYDROTROPE", "SKIN CONDITIONING", "SURFACTANT - CLEANSING"], []],
    "Xanthan Gum": ["80699", ["BINDING", "SURFACTANT - EMULSIFYING", "EMULSION STABILISING", "GEL FORMING", "SKIN CONDITIONING", "SURFACTANT - CLEANSING", "VISCOSITY CONTROLLING"], []],
    "Acetyl Hexapeptide-8": ["54135", ["HUMECTANT", "SKIN CONDITIONING"], []],
    "Pentapeptide-18": ["85801", ["SKIN CONDITIONING"], []],
    "CI 77891": ["97171", ["COLORANT"], []],
    "Tetrasodium Glutamate Diacetate": ["84400", ["CHELATING"], ["L-Aspartic Acid, N, N-bis(carboxylatomethyl)-L-glutamate"]]
  };

  function normalizeIngredientName(value) {
    return String(value || "")
      .trim()
      .replace(/^\s*\d+[\.\)]\s*/, "")
      .replace(/\s+/g, " ")
      .toLocaleLowerCase();
  }

  function displayIngredientName(value) {
    return String(value || "").trim().replace(/\b\w/g, letter => letter.toLocaleUpperCase());
  }

  function makeClaim(functionName, source) {
    const [label, explanation] = functionDescriptions[functionName] || [
      functionName.toLocaleLowerCase().replace(/\b\w/g, letter => letter.toLocaleUpperCase()),
      "CosIng lists this cosmetic function; the specific effect in a finished product is not established by this listing."
    ];
    return {
      function: label,
      cosingFunction: functionName,
      claimType: "cosmetic-function",
      explanation,
      evidence: "Strong",
      evidenceCategory: "Strong",
      evidenceDetail: "Strong evidence that the European Commission CosIng database lists this cosmetic function. This registry entry is not clinical evidence that the ingredient benefits skin or that a finished product performs a particular way.",
      limitations: "A registry-listed cosmetic function is not evidence of a clinical skin benefit, safety for an individual, or performance in a finished product.",
      sources: [source]
    };
  }

  const ingredientKnowledge = new Map(
    Object.values(formulaCoverage).flat().filter((name, index, list) =>
      list.findIndex(candidate => normalizeIngredientName(candidate) === normalizeIngredientName(name)) === index
    ).map(inciName => {
      const key = normalizeIngredientName(inciName);
      const entry = cosingEntries[inciName];
      if (!entry) {
        return [key, {
          inciName, name: inciName, synonyms: [], functions: [],
          otherNames: [],
          description: "This name appears in the supplied product ingredient list, but an exact matching reference has not been verified.",
          function: "Insufficient information to confirm a cosmetic function for this exact name.",
          reasons: "A formulation reason has not been verified for this exact ingredient name.",
          simpleExplanation: "An exact matching ingredient reference has not been verified.",
          whyFormulatorsIncludeIt: "Insufficiently researched in this knowledge base.",
          whatItIs: "The identity and material description for this name have not been verified in the current ingredient reference.",
          whatItIsSources: [],
          commonApplications: [],
          cosmeticClaims: [], skinBenefitClaims: [], limitations: generalLimitations,
          hairBenefitClaims: [], hairBenefitEvidence: "Insufficient",
          sensitivityInformation: [], sensitivityAssessmentStatus: "not-assessed",
          ingredientCombinations: { commonlyUsed: [], considerations: [], evidenceGaps: [] },
          combinationEvidenceStatus: "not-researched",
          scientificInformation: [], scientificInformationStatus: "not-researched",
          safetyAssessments: [], safetyAssessmentStatus: "not-assessed",
          sources: [], evidence: "Insufficient", evidenceCategory: "Insufficient",
          evidenceDetail: "An exact CosIng entry was not verified for this name. No function or benefit is inferred.",
          skinBenefitEvidence: "Insufficient",
          presence: "Presence alone does not establish an exact identity, amount, purpose, finished-product result, or individual suitability.",
          researchStatus: "insufficient", dateChecked: knowledgeSourceDate
        }];
      }
      const source = {
        name: "European Commission CosIng",
        title: `CosIng ingredient entry: ${inciName}`,
        publisher: "European Commission",
        url: `${cosingBase}${entry[0]}`,
        type: "Official cosmetic ingredients database",
        publicationYear: null,
        dateChecked: knowledgeSourceDate
      };
      const claims = entry[1]
        .slice()
        .sort((a, b) =>
          (functionDisplayPriority.indexOf(a) < 0 ? 99 : functionDisplayPriority.indexOf(a)) -
          (functionDisplayPriority.indexOf(b) < 0 ? 99 : functionDisplayPriority.indexOf(b))
        )
        .map(name => makeClaim(name, source));
      const mainClaim = claims[0];
      const standardName = inciName === "Mallow Leaf Extract" ? "Malva Sylvestris Leaf Extract" : inciName;
      const synonyms = inciName === "Mallow Leaf Extract"
        ? [...entry[2], "Mallow Leaf Extract"]
        : entry[2];
      const additionalFunctions = [...new Set(claims.map(claim => claim.function))];
      return [key, {
        inciName: standardName,
        name: standardName,
        synonyms,
        otherNames: synonyms,
        functions: additionalFunctions,
        description: `${standardName} is listed in the European Commission CosIng database with ${additionalFunctions.join(", ").toLocaleLowerCase()} function${additionalFunctions.length === 1 ? "" : "s"}.`,
        simpleExplanation: `${standardName} is a cosmetic ingredient with a registry-listed role in a formula. Its exact purpose in a specific product is not known from the ingredient name alone.`,
        function: claims.map(claim => `${claim.function}: ${claim.explanation}`).join(" "),
        reasons: `A formulator may include it for one or more of its listed cosmetic functions (${additionalFunctions.join(", ")}). The specific reason and contribution in a particular formula cannot be determined from the list alone.`,
        whyFormulatorsIncludeIt: `Formulators may use it for its CosIng-listed function${additionalFunctions.length === 1 ? "" : "s"}: ${additionalFunctions.join(", ")}.`,
        whatItIs: "A cosmetic ingredient identified by this INCI name. A more specific material description has not yet been independently curated for this ingredient.",
        whatItIsSources: [],
        commonApplications: [],
        cosmeticClaims: claims,
        skinBenefitClaims: [],
        hairBenefitClaims: [],
        hairBenefitEvidence: "Insufficient",
        sensitivityInformation: [],
        sensitivityAssessmentStatus: "not-assessed",
        ingredientCombinations: { commonlyUsed: [], considerations: [], evidenceGaps: [] },
        combinationEvidenceStatus: "not-researched",
        scientificInformation: [],
        scientificInformationStatus: "not-researched",
        safetyAssessments: [],
        safetyAssessmentStatus: "not-assessed",
        limitations: generalLimitations,
        sources: [source],
        evidence: "Strong",
        evidenceCategory: "Strong",
        evidenceDetail: mainClaim.evidenceDetail,
        skinBenefitEvidence: "Insufficient",
        presence: "The ingredient list alone cannot show its amount, its exact role in this formula, a clinical skin benefit, the finished product's performance, or whether it suits an individual.",
        researchStatus: "official-function-reference",
        dateChecked: knowledgeSourceDate
      }];
    })
  );

  const synonymToInci = new Map();
  for (const [ingredientKey, reference] of ingredientKnowledge) {
    synonymToInci.set(normalizeIngredientName(reference.inciName), ingredientKey);
    for (const synonym of reference.synonyms) {
      synonymToInci.set(normalizeIngredientName(synonym), ingredientKey);
    }
  }

  const exactIngredientMatches = createExactIngredientIndex();
  function indexIngredientIdentity(name, canonicalName, established) {
    indexIdentity(exactIngredientMatches, name, canonicalName, established);
  }
  const cosingIdentityKeys = new Set(Object.keys(cosingEntries).map(normalizeIngredientName));
  for (const [key, reference] of ingredientKnowledge) {
    const established = cosingIdentityKeys.has(key);
    indexIngredientIdentity(reference.inciName, reference.inciName, established);
    if (established) {
      for (const synonym of reference.synonyms) indexIngredientIdentity(synonym, reference.inciName, true);
    }
  }
  for (const record of ingredientLibraryData.records) {
    const verifiedSourceIds = new Set(record.sources.filter(source =>
      source.verificationStatus === "verified").map(source => source.id));
    const hasVerifiedSources = item => Array.isArray(item.sourceIds) &&
      item.sourceIds.length > 0 && item.sourceIds.every(id => verifiedSourceIds.has(id));
    const identityEstablished = ["verified", "partially-verified"].includes(record.verificationStatus) &&
      record.id === `inci:${normalizeIngredientMatchName(record.inciName)}` &&
      record.identityNotes.some(note => hasVerifiedSources(note) &&
        normalizeIngredientMatchName(note.text).includes(normalizeIngredientMatchName(record.inciName)));
    indexIngredientIdentity(record.inciName, record.inciName, identityEstablished);
    for (const alternative of record.alternativeNames) {
      if (identityEstablished && hasVerifiedSources(alternative)) {
        indexIngredientIdentity(alternative.name, record.inciName, true);
      }
    }
  }
  const maxIngredientMatchLength = Math.max(0, ...Array.from(exactIngredientMatches.keys(), key => key.length));

  const reviewedResearch = {
    glycerin: {
      source: {
        name: "PubMed: Glycerol and the skin: holistic approach to its origin and functions",
        title: "Glycerol and the skin: holistic approach to its origin and functions",
        publisher: "British Journal of Dermatology",
        url: "https://pubmed.ncbi.nlm.nih.gov/18510666/",
        type: "Peer-reviewed narrative review",
        publicationYear: 2008,
        dateChecked: pilotReviewedDate,
        accessLimitations: "Abstract reviewed; full text was not reviewed. Study-level details and risk of bias cannot be independently assessed from the abstract."
      },
      scientificInformation: [{
        topic: "Topical use and skin hydration",
        summary: "A peer-reviewed review describes topical glycerol-containing preparations and summarizes reported effects on stratum-corneum hydration, skin-barrier function, and mechanical properties. It also discusses endogenous glycerol pathways; those mechanisms are not proof of a particular product effect.",
        evidenceCategory: "Limited",
        evidenceRationale: "The abstract of a narrative review describes reported findings, but the underlying studies and their risk of bias were not independently assessed.",
        dateChecked: knowledgeSourceDate,
        sources: []
      }],
      skinBenefitClaims: [{
        claim: "Topical glycerol-containing preparations may improve hydration and barrier-related properties in xerosis or impaired-barrier contexts.",
        evidenceCategory: "Limited",
        evidenceRationale: "A narrative review abstract reports findings across preparations and dry-skin contexts, but does not permit independent appraisal of the underlying studies.",
        evidenceDetail: "The abstract of a 2008 review reports topical findings in dry-skin and impaired-barrier contexts. It does not establish a specific concentration, finished product, or individual response.",
        limitations: "Only the abstract was reviewed; study populations, formulations and risk of bias were not independently assessed. It does not determine the performance of glycerin in a particular product.",
        sources: []
      }],
      commonApplications: [{
        application: "Topical preparations discussed for xerosis and impaired skin-barrier contexts; the review does not establish a specific product's performance.",
        evidenceCategory: "Limited",
        sources: []
      }],
      skinBenefitEvidence: "Limited"
    },
    "sodium hyaluronate": {
      source: {
        name: "PubMed: Benefits of topical hyaluronic acid for skin quality and signs of skin aging",
        title: "Benefits of topical hyaluronic acid for skin quality and signs of skin aging: From literature review to clinical evidence",
        publisher: "Dermatologic Therapy",
        url: "https://pubmed.ncbi.nlm.nih.gov/36200921/",
        type: "Peer-reviewed narrative review",
        publicationYear: 2022,
        dateChecked: knowledgeSourceDate
      },
      scientificInformation: [{
        topic: "Topical hyaluronic-acid formulations",
        summary: "A 2022 review discusses topical hyaluronic-acid cosmeceuticals and clinical literature. It includes a trial of a hyaluronic-acid serum used after botulinum-toxin treatment; that combination design cannot isolate the serum's contribution. The authors disclose industry affiliations related to the formulation discussed.",
        evidenceCategory: "Limited",
        evidenceRationale: "The review describes heterogeneous topical formulations, and its highlighted trial combines the serum with botulinum-toxin treatment. It cannot isolate sodium hyaluronate's effect or establish performance for a different finished product.",
        dateChecked: knowledgeSourceDate,
        sources: []
      }],
      skinBenefitClaims: [{
        claim: "Topical hyaluronic-acid-containing formulations may support skin hydration and skin-quality outcomes.",
        evidenceCategory: "Limited",
        evidenceRationale: "A narrative review summarizes clinical literature, but formulation differences and a highlighted combination-treatment trial limit ingredient-specific attribution. The authors also report relevant industry affiliations.",
        evidenceDetail: "A peer-reviewed review summarizes clinical literature, but formulations and study contexts vary. One highlighted trial combined a serum with botulinum-toxin treatment, so it cannot establish an effect from sodium hyaluronate alone. The paper reports relevant industry affiliations.",
        limitations: "The reviewed evidence concerns topical hyaluronic-acid formulations, not necessarily sodium hyaluronate as a standalone ingredient and not the amount or performance of any product in this app.",
        sources: []
      }],
      commonApplications: [{
        application: "Topical hyaluronic-acid cosmeceuticals discussed for hydration and skin quality; the reviewed evidence is formulation-specific and does not establish a particular product's performance.",
        evidenceCategory: "Limited",
        sources: []
      }],
      skinBenefitEvidence: "Limited"
    }
  };
  for (const [ingredientKey, research] of Object.entries(reviewedResearch)) {
    const reference = ingredientKnowledge.get(ingredientKey);
    if (!reference) throw new Error(`Curated research has no matching ingredient reference for ${ingredientKey}.`);
    reference.sources.push(research.source);
    reference.scientificInformation = research.scientificInformation.map(item => ({
      ...item,
      sources: [research.source]
    }));
    reference.scientificInformationStatus = "curated";
    reference.skinBenefitClaims = research.skinBenefitClaims.map(claim => ({
      ...claim,
      sources: [research.source]
    }));
    reference.commonApplications = research.commonApplications.map(application => ({
      ...application,
      sources: [research.source]
    }));
    reference.skinBenefitEvidence = research.skinBenefitEvidence;
    reference.whatItIs = ingredientKey === "glycerin"
      ? "Glycerin (glycerol) is a trihydroxy alcohol used in topical preparations; the cited review also discusses glycerol naturally present in skin."
      : "Sodium hyaluronate is the INCI name used here for a topical hyaluronic-acid ingredient. The cited review discusses hyaluronic-acid formulations broadly and does not establish the performance of a particular sodium hyaluronate product.";
    reference.whatItIsSources = [research.source];
    reference.hairBenefitClaims = [];
    reference.hairBenefitEvidence = "Insufficient";
    reference.sensitivityInformation = [];
    reference.sensitivityAssessmentStatus = "not-assessed";
    reference.ingredientCombinations = {
      commonlyUsed: [],
      considerations: [],
      evidenceGaps: [
        "No ingredient-specific combination claim has been verified in this reference.",
        "Ingredient co-presence in a saved formula or routine does not establish compatibility, incompatibility, interaction, or a combined benefit."
      ]
    };
    reference.combinationEvidenceStatus = "insufficient";
    for (const claim of [...reference.skinBenefitClaims, ...reference.scientificInformation]) {
      if (!claim.evidenceRationale || !claim.sources?.length) {
        throw new Error(`Research record for ${ingredientKey} is missing an evidence rationale or source.`);
      }
    }
  }

  const glycerinProfile = structuredIngredientReferences.get("glycerin");
  const glycerinReference = ingredientKnowledge.get("glycerin");
  glycerinReference.libraryProfile = glycerinProfile.libraryProfile;
  glycerinReference.libraryRecordVersion = glycerinProfile.libraryRecordVersion;
  glycerinReference.referenceVerificationStatus = glycerinProfile.referenceVerificationStatus;
  glycerinReference.identityNotes = glycerinProfile.identityNotes;
  glycerinReference.unknowns = glycerinProfile.unknowns;
  glycerinReference.safetyAssessments = glycerinProfile.safetyAssessments;
  glycerinReference.safetyAssessmentStatus = glycerinProfile.safetyAssessmentStatus;
  glycerinReference.researchClaims = glycerinProfile.researchClaims;
  glycerinReference.skinBenefitClaims = glycerinProfile.skinBenefitClaims;
  glycerinReference.skinBenefitEvidence = glycerinProfile.skinBenefitEvidence;
  glycerinReference.scientificInformation = glycerinProfile.scientificInformation;
  glycerinReference.scientificInformationStatus = glycerinProfile.scientificInformationStatus;
  glycerinReference.commonApplications = glycerinProfile.commonApplications;

  function ingredientReferenceFor(name, references = {}) {
    const displayName = displayIngredientName(name);
    const identity = matchIngredientName(name);
    const key = normalizeIngredientName(name);
    const fallback = identityStatus => ({
      inciName: displayName,
      name: displayName,
      synonyms: [],
      otherNames: [],
      functions: [],
      description: "A specific plain-English reference has not yet been verified for this ingredient.",
      function: "Insufficient information to confirm a cosmetic function for this exact name.",
      reasons: "A formulation reason has not been verified for this exact ingredient name.",
      presence: "Its presence alone does not establish an exact identity, amount, purpose, finished-product result, or individual suitability.",
      simpleExplanation: "An exact matching ingredient reference has not been verified.",
      whyFormulatorsIncludeIt: "Insufficiently researched in this knowledge base.",
      whatItIs: "The identity and material description for this name have not been verified in the current ingredient reference.",
      whatItIsSources: [],
      commonApplications: [],
      cosmeticClaims: [],
      skinBenefitClaims: [],
      hairBenefitClaims: [],
      hairBenefitEvidence: "Insufficient",
      sensitivityInformation: [],
      sensitivityAssessmentStatus: "not-assessed",
      ingredientCombinations: { commonlyUsed: [], considerations: [], evidenceGaps: [] },
      combinationEvidenceStatus: "not-researched",
      scientificInformation: [],
      scientificInformationStatus: "not-researched",
      safetyAssessments: [],
      safetyAssessmentStatus: "not-assessed",
      limitations: generalLimitations,
      sources: [],
      evidence: "Insufficient",
      evidenceCategory: "Insufficient",
      evidenceDetail: "There is not enough verified, claim-specific information here to describe this ingredient's cosmetic function or assess related claims.",
      skinBenefitEvidence: "Insufficient",
      researchStatus: "insufficient",
      dateChecked: knowledgeSourceDate,
      identityStatus
    });

    if (["matched_canonical", "matched_alias"].includes(identity.status)) {
      const canonicalKey = normalizeIngredientName(identity.matchedCanonicalName);
      if (Object.hasOwn(references, key)) return references[key];
      if (Object.hasOwn(references, canonicalKey)) return references[canonicalKey];
      const legacyKey = synonymToInci.get(canonicalKey) || synonymToInci.get(key) || canonicalKey;
      if (ingredientKnowledge.has(legacyKey)) return ingredientKnowledge.get(legacyKey);
      if (structuredIngredientReferences.has(canonicalKey)) {
        return structuredIngredientReferences.get(canonicalKey);
      }
      return fallback("unresolved");
    }

    if (identity.status === "reference_unverified") {
      if (Object.hasOwn(references, key)) return references[key];
      if (ingredientKnowledge.has(key)) return ingredientKnowledge.get(key);
      if (structuredIngredientReferences.has(key)) return structuredIngredientReferences.get(key);
    }

    if (identity.status === "ambiguous") return fallback("ambiguous");
    if (identity.status === "unmatched" && Object.hasOwn(references, key)) return references[key];
    return fallback(identity.status === "unmatched" ? "unresolved"
      : identity.status === "malformed" ? "malformed"
      : "unresolved");
  }

  function normalizeIngredientMatchName(value) {
    return normalizeIdentityName(value);
  }

  function malformedIngredientSegment(value) {
    return isMalformedIngredientSegment(value);
  }

  function matchIngredientName(value) {
    return matchIndexedIngredient(exactIngredientMatches, value);
  }

  function splitIngredientText(originalText) {
    if (!originalText) return [];
    const segments = [];
    let start = 0;
    let stack = [];
    const pairs = { ")": "(", "]": "[", "}": "{" };
    for (let index = 0; index < originalText.length; index += 1) {
      const character = originalText[index];
      if ("([{".includes(character)) stack.push(character);
      else if (Object.hasOwn(pairs, character)) {
        if (stack.at(-1) === pairs[character]) stack.pop();
      }
      if (stack.length || !",;\r\n".includes(character)) continue;
      if (character === "," && /\d/.test(originalText[index - 1] || "") &&
          /\d/.test(originalText[index + 1] || "")) continue;
      if (character === ",") {
        let longest = -1;
        for (let end = index + 1; end <= originalText.length; end += 1) {
          if (end < originalText.length && !",;\r\n".includes(originalText[end])) continue;
          const candidate = originalText.slice(start, end).trim();
          if (normalizeIngredientMatchName(candidate).length > maxIngredientMatchLength) break;
          const match = matchIngredientName(candidate);
          if (["matched_canonical", "matched_alias", "reference_unverified", "ambiguous"].includes(match.status)) {
            longest = end;
          }
          if (end === originalText.length || ";\r\n".includes(originalText[end])) break;
        }
        if (longest > index) {
          index = longest - 1;
          continue;
        }
      }
      const delimiter = character === "\r" && originalText[index + 1] === "\n" ? "\r\n" : character;
      segments.push({ rawText: originalText.slice(start, index), delimiter });
      index += delimiter.length - 1;
      start = index + 1;
      stack = [];
    }
    segments.push({ rawText: originalText.slice(start), delimiter: "" });
    return segments;
  }

  function parseIngredientsLossAware(value) {
    const originalText = typeof value === "string" ? value : String(value ?? "");
    const rawSegments = originalText !== "" && originalText.trim() === ""
      ? [{ rawText: originalText, delimiter: "" }]
      : splitIngredientText(originalText);
    const segments = rawSegments.map(({ rawText, delimiter }, index) => {
      const displayValue = rawText.trim();
      const match = matchIngredientName(displayValue);
      const isEmptySegment = !displayValue;
      return {
        index,
        rawText,
        delimiter,
        displayValue,
        normalizedValue: match.normalizedValue,
        parsingStatus: isEmptySegment ? "empty_segment"
          : match.status === "malformed" ? "malformed"
          : match.status === "ambiguous" || (match.status === "unmatched" && displayValue.includes(","))
            ? "ambiguous" : "parsed",
        matchingStatus: match.status,
        matchedCanonicalName: match.matchedCanonicalName,
        isDuplicate: false,
        duplicateOf: null
      };
    });

    for (let index = 0; index < segments.length - 1; index += 1) {
      const left = segments[index];
      const right = segments[index + 1];
      if (left.delimiter !== "," || !left.displayValue || !right.displayValue) continue;
      const resolved = segment => ["matched_canonical", "matched_alias"].includes(segment.matchingStatus);
      if (!resolved(left) || !resolved(right)) {
        if (left.parsingStatus === "parsed") left.parsingStatus = "ambiguous";
        if (right.parsingStatus === "parsed") right.parsingStatus = "ambiguous";
      }
    }

    const firstOccurrence = new Map();
    for (const segment of segments) {
      if (!segment.normalizedValue) continue;
      const duplicateKey = segment.matchedCanonicalName
        ? `canonical:${normalizeIngredientMatchName(segment.matchedCanonicalName)}`
        : `supplied:${segment.normalizedValue}`;
      if (firstOccurrence.has(duplicateKey)) {
        segment.isDuplicate = true;
        segment.duplicateOf = firstOccurrence.get(duplicateKey);
      } else {
        firstOccurrence.set(duplicateKey, segment.index);
      }
    }

    const listStatus = originalText === ""
      ? "empty"
      : originalText.trim() === "" ? "whitespace_only" : "parsed";
    return {
      originalText,
      listStatus,
      completenessStatus: "not_assessed",
      segments
    };
  }

  const formulaDNAMethodVersion = "2";
  const formulaDNAReferenceVersion = "ingredient-identities-2026-12-08-v1";

  function deriveFormulaDNA(product) {
    if (!product || typeof product !== "object" || Array.isArray(product)) {
      throw new TypeError("Formula DNA requires a saved product object.");
    }
    if (product.ingredients != null && typeof product.ingredients !== "string") {
      throw new TypeError("Product ingredients must be text when provided.");
    }
    const parsed = parseIngredientsLossAware(product.ingredients);
    const provenanceFields = [
      "ingredientStatus", "ingredientSource", "ingredientDateChecked", "ingredientCapture",
      "source", "sourceUrl", "dateChecked", "verificationStatus"
    ];
    const provenance = Object.fromEntries(provenanceFields
      .filter(field => Object.hasOwn(product, field))
      .map(field => [field, product[field]]));
    const capture = product.ingredientCapture;
    const captureApplicability = capture == null ? "not_recorded"
      : capture.extractionMethod !== "ai_vision" || typeof capture.originalExtractedText !== "string" ||
          typeof capture.correctedText !== "string" ? "unrecognized"
        : typeof product.ingredients === "string" && capture.correctedText === product.ingredients
          ? "applicable" : "stale";
    const resolvedIdentities = new Map();
    const segments = parsed.segments.map(segment => {
      const canonical = segment.parsingStatus === "parsed" &&
        ["matched_canonical", "matched_alias"].includes(segment.matchingStatus)
        ? segment.matchedCanonicalName : null;
      const confirmedDuplicateOf = canonical ? resolvedIdentities.get(canonical) : undefined;
      if (canonical && confirmedDuplicateOf === undefined) resolvedIdentities.set(canonical, segment.index);
      return {
        ...segment,
        matchedCanonicalName: canonical,
        duplicateRelationship: confirmedDuplicateOf !== undefined
          ? { status: "confirmed_identity", duplicateOf: confirmedDuplicateOf }
          : segment.isDuplicate ? { status: "uncertain", duplicateOf: segment.duplicateOf }
            : { status: "none", duplicateOf: null }
      };
    });
    return {
      methodVersion: formulaDNAMethodVersion,
      referenceDataVersion: formulaDNAReferenceVersion,
      ingredientTextRecorded: typeof product.ingredients === "string",
      originalText: parsed.originalText,
      listStatus: parsed.listStatus,
      completenessStatus: parsed.completenessStatus,
      provenance: JSON.parse(JSON.stringify(provenance)),
      captureApplicability,
      segments
    };
  }

  function compareFormulaDNA(formulaA, formulaB) {
    for (const formula of [formulaA, formulaB]) {
      if (!formula || !Array.isArray(formula.segments) || typeof formula.originalText !== "string" ||
          typeof formula.methodVersion !== "string" || !formula.methodVersion ||
          typeof formula.referenceDataVersion !== "string" || !formula.referenceDataVersion ||
          !formula.provenance || typeof formula.provenance !== "object") {
        throw new TypeError("Formula DNA comparison requires two derived Formula DNA representations.");
      }
    }
    if (formulaA.methodVersion !== formulaB.methodVersion ||
        formulaA.referenceDataVersion !== formulaB.referenceDataVersion) {
      throw new Error("Formula DNA comparison requires matching method and reference-data versions.");
    }

    function summarize(formula) {
      const fingerprint = JSON.parse(JSON.stringify(formula));
      const identities = new Map();
      const unresolvedEntries = [];
      const ambiguousEntries = [];
      for (const segment of fingerprint.segments) {
        if (segment.parsingStatus === "parsed" &&
            ["matched_canonical", "matched_alias"].includes(segment.matchingStatus) &&
            typeof segment.matchedCanonicalName === "string" && segment.matchedCanonicalName) {
          if (!identities.has(segment.matchedCanonicalName)) identities.set(segment.matchedCanonicalName, []);
          identities.get(segment.matchedCanonicalName).push(segment.index);
        } else if (segment.parsingStatus === "ambiguous" || segment.matchingStatus === "ambiguous") {
          ambiguousEntries.push(segment);
        } else {
          unresolvedEntries.push(segment);
        }
      }
      const resolvedIdentities = Array.from(identities, ([canonicalName, segmentIndices]) => ({ canonicalName, segmentIndices }));
      return {
        fingerprint,
        resolvedIdentities,
        unresolvedEntries,
        ambiguousEntries,
        coverage: {
          totalEntries: fingerprint.segments.length,
          resolvedOccurrences: resolvedIdentities.reduce((count, identity) => count + identity.segmentIndices.length, 0),
          uniqueResolvedIdentities: resolvedIdentities.length,
          unresolvedEntries: unresolvedEntries.length,
          ambiguousEntries: ambiguousEntries.length
        }
      };
    }

    const a = summarize(formulaA);
    const b = summarize(formulaB);
    const aByName = new Map(a.resolvedIdentities.map(identity => [identity.canonicalName, identity]));
    const bByName = new Map(b.resolvedIdentities.map(identity => [identity.canonicalName, identity]));
    const shared = a.resolvedIdentities.filter(identity => bByName.has(identity.canonicalName)).map(identity => ({
      canonicalName: identity.canonicalName,
      formulaAIndices: [...identity.segmentIndices],
      formulaBIndices: [...bByName.get(identity.canonicalName).segmentIndices]
    }));
    const onlyInA = a.resolvedIdentities.filter(identity => !bByName.has(identity.canonicalName));
    const onlyInB = b.resolvedIdentities.filter(identity => !aByName.has(identity.canonicalName));
    const unionSize = shared.length + onlyInA.length + onlyInB.length;
    return {
      formulaA: a,
      formulaB: b,
      shared,
      onlyInA,
      onlyInB,
      limitation: "Only-in identities are not resolved in the other list; unresolved or missing entries could contain them. Order does not establish concentration or effectiveness.",
      similarity: a.resolvedIdentities.length && b.resolvedIdentities.length ? {
        label: "Similarity of resolved recorded ingredient names",
        sharedUniqueIdentities: shared.length,
        unionUniqueIdentities: unionSize,
        percentage: shared.length / unionSize * 100,
        limitation: "Excludes unresolved and ambiguous entries and may reflect incomplete lists; it is not overall formula similarity."
      } : null
    };
  }

  function compareFormulaDNAGroup(formulas) {
    if (!Array.isArray(formulas) || formulas.length < 2 || formulas.length > 3) {
      throw new TypeError("Formula DNA group comparison requires two or three derived representations.");
    }
    const comparisonAB = compareFormulaDNA(formulas[0], formulas[1]);
    const products = [comparisonAB.formulaA, comparisonAB.formulaB];
    if (formulas.length === 3) products.push(compareFormulaDNA(formulas[0], formulas[2]).formulaB);
    const rows = new Map();
    products.forEach((product, productIndex) => {
      for (const identity of product.resolvedIdentities) {
        if (!rows.has(identity.canonicalName)) {
          rows.set(identity.canonicalName, {
            canonicalName: identity.canonicalName,
            segmentIndicesByProduct: Array(products.length).fill(null)
          });
        }
        rows.get(identity.canonicalName).segmentIndicesByProduct[productIndex] = [...identity.segmentIndices];
      }
    });
    return { products, matrix: [...rows.values()], comparisonAB };
  }

  function searchIngredientKnowledge(query) {
    const searchTerm = normalizeIngredientName(query);
    if (!searchTerm) return [];
    const references = [
      ...ingredientKnowledge.values(),
      ...[...structuredIngredientReferences.entries()]
        .filter(([key]) => !ingredientKnowledge.has(key))
        .map(([, reference]) => reference)
    ];
    const identity = matchIngredientName(query);
    if (["matched_canonical", "matched_alias"].includes(identity.status)) {
      const canonicalKey = normalizeIngredientName(identity.matchedCanonicalName);
      const exactReference = references.find(reference =>
        normalizeIngredientName(reference.inciName) === canonicalKey);
      return exactReference ? [exactReference] : [];
    }
    if (identity.status !== "unmatched") return [];

    return references
      .filter(reference => [reference.inciName, ...reference.synonyms]
        .some(name => normalizeIngredientName(name).includes(searchTerm)))
      .sort((a, b) => normalizeIngredientName(a.inciName).localeCompare(normalizeIngredientName(b.inciName)));
  }

  function relatedIngredientsFor(name) {
    const reference = ingredientReferenceFor(name);
    const functions = new Set(reference.cosmeticClaims.map(claim => claim.cosingFunction));
    if (!functions.size) return [];
    return [...ingredientKnowledge.values()]
      .filter(candidate => candidate !== reference)
      .map(candidate => ({
        ingredient: candidate,
        sharedFunctions: candidate.cosmeticClaims
          .filter(claim => functions.has(claim.cosingFunction))
          .map(claim => claim.function)
      }))
      .filter(candidate => candidate.sharedFunctions.length)
      .sort((a, b) =>
        b.sharedFunctions.length - a.sharedFunctions.length ||
        normalizeIngredientName(a.ingredient.inciName).localeCompare(normalizeIngredientName(b.ingredient.inciName))
      )
      .slice(0, 6);
  }

  function ingredientsInProduct(product) {
    const parsed = parseIngredientsLossAware(product?.ingredients);
    const identities = parsed.segments
      .map(segment => {
        if (!segment.displayValue) return null;
        if (["matched_canonical", "matched_alias"].includes(segment.matchingStatus)) {
          return normalizeIngredientName(segment.matchedCanonicalName);
        }
        return normalizeIngredientName(segment.displayValue);
      })
      .filter(key => key && key.length > 1);
    return [...new Set(identities)];
  }

  function ingredientStatusForProduct(product) {
    if (!ingredientsInProduct(product).length) return "incomplete";
    if (product?.ingredientStatus === "verified") {
      return String(product.ingredientSource || "").trim() ? "verified" : "incomplete";
    }
    return product?.ingredientStatus === "unverified" ? "unverified" : "incomplete";
  }

  function hasCompleteIngredientList(product) {
    return ["verified", "unverified"].includes(ingredientStatusForProduct(product));
  }

  function buildIngredientConnections(products, { includeIncomplete = false } = {}) {
    const connections = new Map();
    for (const product of products) {
      if (!includeIncomplete && !hasCompleteIngredientList(product)) continue;
      for (const key of ingredientsInProduct(product)) {
        const identity = matchIngredientName(key);
        if (!includeIncomplete && !["matched_canonical", "matched_alias"].includes(identity.status)) continue;
        if (!connections.has(key)) {
          connections.set(key, { key, name: displayIngredientName(key), products: [] });
        }
        connections.get(key).products.push(product);
      }
    }
    return [...connections.values()].sort((a, b) =>
      b.products.length - a.products.length || a.key.localeCompare(b.key)
    );
  }

  function findExactProductMatches(products) {
    const groups = new Map();
    for (const product of products) {
      const identity = [
        product?.name,
        product?.brand,
        product?.category
      ].map(value => String(value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase());
      if (!identity[0]) continue;
      const key = JSON.stringify(identity);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(product);
    }
    return [...groups.values()].filter(group => group.length > 1);
  }

  function buildProductIntelligence(product, products, references = {}) {
    const ingredientKeys = ingredientsInProduct(product);
    const connections = new Map((hasCompleteIngredientList(product) ? buildIngredientConnections(products) : [])
      .map(connection => [connection.key, connection]));
    const ingredients = ingredientKeys.map(key => {
      const reference = ingredientReferenceFor(key, references);
      const connection = connections.get(key);
      const cosmeticFunctions = reference.cosmeticClaims?.length
        ? reference.cosmeticClaims
        : reference.function
          ? [{
              function: reference.group || "Cosmetic function",
              explanation: reference.function,
              evidence: reference.evidence || "Insufficient",
              evidenceCategory: reference.evidenceCategory || reference.evidence || "Insufficient",
              evidenceDetail: reference.evidenceDetail || "No claim-specific source has been verified for this reference.",
              sources: reference.sources || []
            }]
          : [];
      const group = cosmeticFunctions[0]?.function || "Function not yet researched";
      return {
        key,
        name: reference.inciName || reference.name || displayIngredientName(key),
        group,
        synonyms: reference.synonyms || [],
        otherNames: reference.otherNames || reference.synonyms || [],
        simpleExplanation: reference.simpleExplanation || reference.description || "A plain-language explanation is not yet available.",
        whatItIs: reference.whatItIs || "The identity and material description for this name have not been independently verified.",
        functions: cosmeticFunctions,
        function: reference.function || "Insufficient information to confirm a cosmetic function.",
        whyFormulatorsIncludeIt: reference.whyFormulatorsIncludeIt || reference.reasons || "Insufficiently researched in this knowledge base.",
        whatItIsSources: reference.whatItIsSources || [],
        commonApplications: reference.commonApplications || [],
        skinBenefitClaims: reference.skinBenefitClaims || [],
        hairBenefitClaims: reference.hairBenefitClaims || [],
        hairBenefitEvidence: reference.hairBenefitEvidence || "Insufficient",
        sensitivityInformation: reference.sensitivityInformation || [],
        sensitivityAssessmentStatus: reference.sensitivityAssessmentStatus || "not-assessed",
        ingredientCombinations: reference.ingredientCombinations || { commonlyUsed: [], considerations: [], evidenceGaps: [] },
        combinationEvidenceStatus: reference.combinationEvidenceStatus || "not-researched",
        scientificInformation: reference.scientificInformation || [],
        scientificInformationStatus: reference.scientificInformationStatus || "not-researched",
        safetyAssessments: reference.safetyAssessments || [],
        safetyAssessmentStatus: reference.safetyAssessmentStatus || "not-assessed",
        limitations: reference.limitations || "The ingredient list alone cannot establish concentration, finished-product results, or individual suitability.",
        sources: reference.sources || [],
        evidence: reference.evidence || "Insufficient",
        evidenceCategory: reference.evidenceCategory || reference.evidence || "Insufficient",
        evidenceDetail: reference.evidenceDetail || "No claim-specific source has been verified for this ingredient.",
        skinBenefitEvidence: reference.skinBenefitEvidence || (reference.skinBenefitClaims?.length ? "Limited" : "Insufficient"),
        researchStatus: reference.researchStatus || "insufficient",
        libraryProfile: reference.libraryProfile || null,
        dateChecked: reference.dateChecked || knowledgeSourceDate,
        relatedIngredients: relatedIngredientsFor(reference.inciName),
        otherProducts: connection
          ? connection.products.filter(other => other !== product && other.id !== product.id)
          : []
      };
    });
    const knownGroups = [...new Set(
      ingredients.filter(ingredient => ingredient.evidence !== "Insufficient").flatMap(ingredient =>
        ingredient.functions.length ? ingredient.functions.map(claim => claim.function) : [ingredient.group]
      )
    )];
    const category = String(product?.category || "").trim();
    const formulaGlance = `${category ? `Saved category: “${category}.”` : "No product category is saved."} ${
      knownGroups.length
        ? `CosIng-listed functions among the named ingredients include ${knownGroups.join(", ")}.`
        : "No listed ingredient function has been verified in the current reference."
    } These are cosmetic formulation roles, not confirmation of brand claims or finished-product results.`;
    const sharedIngredients = ingredients
      .filter(ingredient => ingredient.otherProducts.length)
      .map(ingredient => ({ key: ingredient.key, name: ingredient.name, products: ingredient.otherProducts }));
    const knownCount = ingredients.filter(ingredient => ingredient.evidence !== "Insufficient").length;
    const unknownCount = ingredients.length - knownCount;
    const summary = !ingredientKeys.length
      ? "No ingredient list is saved, so this report cannot describe the formula or compare its ingredients with other products."
      : !hasCompleteIngredientList(product)
        ? `${ingredients.length} ingredient names are saved, but this list is marked incomplete or has no recorded completeness status. No collection overlap comparison is made.`
        : `${ingredients.length} distinct ingredient names are listed. CosIng cosmetic-function records were verified for ${knownCount}; ${unknownCount} ${unknownCount === 1 ? "name has" : "names have"} no verified cosmetic-function record here. Text matches with other saved products describe overlap only, not product outcomes.`;

    return {
      ingredients, sharedIngredients, formulaGlance, summary,
      ingredientParsing: parseIngredientsLossAware(product?.ingredients),
      ingredientListSaved: ingredientKeys.length > 0,
      ingredientCount: ingredientKeys.length, knownCount, unknownCount,
      source: String(product?.source || "").trim(),
      verificationStatus: String(product?.verificationStatus || "").trim(),
      dateChecked: String(product?.dateChecked || "").trim(),
      ingredientStatus: ingredientStatusForProduct(product),
      ingredientSource: String(product?.ingredientSource || "").trim(),
      ingredientDateChecked: String(product?.ingredientDateChecked || "").trim(),
      brandClaims: "No brand claims are saved for this product."
    };
  }

  root.BeautyChemistryIngredients = {
    buildIngredientConnections,
    buildProductIntelligence,
    compareFormulaDNA,
    compareFormulaDNAGroup,
    deriveFormulaDNA,
    evidenceCategories,
    findExactProductMatches,
    formulaCoverage,
    hasCompleteIngredientList,
    ingredientLibraryData,
    ingredientKnowledge,
    ingredientReferenceFor,
    ingredientsInProduct,
    matchIngredientName,
    normalizeIngredientMatchName,
    parseIngredientsLossAware,
    relatedIngredientsFor,
    searchIngredientKnowledge
  };
})(typeof window === "undefined" ? globalThis : window);
