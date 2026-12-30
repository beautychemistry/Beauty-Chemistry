(function attachBeautyClub(root) {
  const challengeDeck = [
    { id: "shelf-ritual", title: "Make a moment of a product you already own", detail: "Choose something from your shelf and enjoy using it as part of a ritual you already like." },
    { id: "texture-note", title: "Notice a texture you enjoy", detail: "Take a moment to notice the feel of a product, without needing to change your routine." },
    { id: "beauty-diary", title: "Save a beauty diary moment", detail: "Write down a look, favourite, or small discovery from this week." },
    { id: "ingredient-curiosity", title: "Explore one ingredient on your shelf", detail: "Open an ingredient profile and see what is known, and what is still uncertain." },
    { id: "routine-kindness", title: "Keep one routine delightfully simple", detail: "Choose a routine you already enjoy and give yourself permission to keep it simple." },
    { id: "shelf-edit", title: "Give your shelf a little edit", detail: "Take a few minutes to tidy or organise the products you already have." },
    { id: "look-play", title: "Play with a look using what you own", detail: "Try a familiar look in a slightly different way, using products already on your shelf." },
    { id: "packaging-pause", title: "Take a closer look at one label", detail: "Read a product's own directions or ingredient list, with no need to draw conclusions beyond it." },
    { id: "favourite-reflection", title: "Remember why a product became a favourite", detail: "Think about what you enjoy about something you already own, or note it in your diary." },
    { id: "routine-review", title: "Revisit a routine you have saved", detail: "Open one of your saved routines and decide whether it still feels right for you." },
    { id: "colour-detail", title: "Notice a colour that makes you smile", detail: "Find a shade or detail in your beauty collection that you simply enjoy." },
    { id: "restful-ritual", title: "Make room for a no-pressure beauty moment", detail: "Take a pause from adding to your routine; enjoying what you have is enough." }
  ];

  const quizzes = [
    {
      id: "ritual-style",
      title: "What is your beauty ritual style?",
      intro: "A little reflection on how you like your beauty moments to feel.",
      results: [
        { id: "slow-ritual", title: "The Slow Ritualist", description: "You enjoy making space for a considered, unhurried moment. Let your routine feel like a pleasure, not a checklist." },
        { id: "thoughtful-curator", title: "The Thoughtful Curator", description: "You like a routine with a clear point of view. A few well-loved choices can feel more personal than a crowded shelf." },
        { id: "playful-explorer", title: "The Playful Explorer", description: "You enjoy a little variation and self-expression. Your beauty ritual can be a creative outlet, at your own pace." }
      ],
      questions: [
        {
          id: "ideal-moment", prompt: "Your ideal beauty moment feels…",
          options: [
            { id: "unhurried", label: "Unhurried and soothing", result: "slow-ritual" },
            { id: "considered", label: "Simple and considered", result: "thoughtful-curator" },
            { id: "expressive", label: "Playful and expressive", result: "playful-explorer" }
          ]
        },
        {
          id: "shelf-feel", prompt: "Your shelf is at its best when it feels…",
          options: [
            { id: "calm", label: "Calm and inviting", result: "slow-ritual" },
            { id: "edited", label: "Edited to my favourites", result: "thoughtful-curator" },
            { id: "inspiring", label: "Full of room to experiment", result: "playful-explorer" }
          ]
        },
        {
          id: "new-product", prompt: "When you find something new, you tend to…",
          options: [
            { id: "take-time", label: "Take my time and enjoy the ritual", result: "slow-ritual" },
            { id: "consider-fit", label: "Consider whether it fits my routine", result: "thoughtful-curator" },
            { id: "try-a-look", label: "Imagine the looks I could create", result: "playful-explorer" }
          ]
        }
      ]
    },
    {
      id: "discovery-style",
      title: "How do you love to discover beauty?",
      intro: "There is no right answer; this is just a snapshot of your curiosity.",
      results: [
        { id: "ingredient-curious", title: "The Ingredient Curious", description: "You like to look beneath the label. Keep asking what is verified, what is a cosmetic function, and what remains unknown." },
        { id: "tried-true", title: "The Tried-and-True Keeper", description: "You value familiar favourites and personal experience. Your diary can help you remember what you enjoy." },
        { id: "trend-scout", title: "The Trend Scout", description: "You enjoy seeing what is new and expressive. Treat a trend as inspiration, not proof of a product result." }
      ],
      questions: [
        {
          id: "first-look", prompt: "The first thing that catches your attention is…",
          options: [
            { id: "label", label: "The ingredient list or product details", result: "ingredient-curious" },
            { id: "favourite", label: "Whether it feels like an old favourite", result: "tried-true" },
            { id: "newness", label: "A fresh idea or look", result: "trend-scout" }
          ]
        },
        {
          id: "beauty-note", prompt: "The note you would most like to keep is…",
          options: [
            { id: "fact", label: "A useful detail I learned", result: "ingredient-curious" },
            { id: "memory", label: "How a product worked for me personally", result: "tried-true" },
            { id: "inspiration", label: "A look I want to try", result: "trend-scout" }
          ]
        },
        {
          id: "edit", prompt: "Your ideal beauty edit includes…",
          options: [
            { id: "clear-labels", label: "Clear, thoughtful information", result: "ingredient-curious" },
            { id: "reliable-favourites", label: "Reliable, well-loved products", result: "tried-true" },
            { id: "room-to-play", label: "Room to play with new ideas", result: "trend-scout" }
          ]
        }
      ]
    }
  ];

  const preferencePrompts = [
    { id: "ritual-pace", prompt: "Your ritual pace", choices: [{ id: "slow", label: "Slow & unhurried" }, { id: "quick", label: "Quick & simple" }] },
    { id: "texture", prompt: "Textures you reach for", choices: [{ id: "light", label: "Light & fresh" }, { id: "rich", label: "Rich & cocooning" }] },
    { id: "beauty-mood", prompt: "Your beauty mood", choices: [{ id: "natural", label: "Soft & natural" }, { id: "expressive", label: "Colourful & expressive" }] },
    { id: "discovery", prompt: "How you like to discover", choices: [{ id: "research", label: "Learn the details" }, { id: "play", label: "Try a new look" }] },
    { id: "routine", prompt: "Your ideal routine", choices: [{ id: "edited", label: "A few favourites" }, { id: "layered", label: "A little more ritual" }] },
    { id: "beauty-edit", prompt: "The edit you would open first", choices: [{ id: "education", label: "An ingredient fact" }, { id: "inspiration", label: "A look or trend" }] }
  ];

  const editOpinions = [
    "A favourite does not need a complicated reason. Sometimes it simply feels like you.",
    "A beauty routine can be a small pleasure, not another task to perfect.",
    "There is something lovely about knowing the story behind the products you already own.",
    "Your personal beauty edit is allowed to change with your mood.",
    "A quiet evening ritual can be just as special as a bold new look.",
    "The best beauty shelf is the one that feels personal to you."
  ];

  const editTrends = [
    "Trend watch: 'skinimalism' is a beauty conversation, not a clinical recommendation or a promise of results.",
    "Trend watch: expressive blush placement is a look to play with, not a rule about what suits everyone.",
    "Trend watch: glossy finishes come and go; the finish you enjoy is the one that matters.",
    "Trend watch: beauty routines are often shared as aesthetics online; a trend does not establish product performance.",
    "Trend watch: multi-step rituals are a style choice, not a requirement for everyone.",
    "Trend watch: monochrome makeup is an easy look to interpret in your own way, not a prescription."
  ];

  const editTips = [
    "Keep a note of what you enjoy about a product. Your diary is a record of your experience, not a clinical result.",
    "A product you already own can be a lovely place to start when you want to play with a new look.",
    "Try giving a favourite a little space in your routine; more steps are not automatically more personal.",
    "Use your Beauty Diary to remember the small details you might otherwise forget, like a shade or texture you loved.",
    "Before adding something new to your shelf, take a look at the favourites you have already saved.",
    "Beauty preferences can change. Let your saved routine and personal notes evolve with you."
  ];

  const achievements = [
    { id: "bingo-first", title: "First Little Win", detail: "Complete your first Beauty Bingo challenge.", target: 1, metric: "challenges" },
    { id: "bingo-five", title: "Bingo Darling", detail: "Complete five Beauty Bingo challenges.", target: 5, metric: "challenges" },
    { id: "quiz-curious", title: "Curiosity Club", detail: "Complete a Beauty Personality Quiz.", target: 1, metric: "quizzes" },
    { id: "diary-first", title: "Dear Diary", detail: "Save your first Beauty Diary entry.", target: 1, metric: "diary" },
    { id: "review-three", title: "Thoughtful Reviewer", detail: "Rate three products from your own shelf.", target: 3, metric: "reviews" },
    { id: "routine-first", title: "Ritual Maker", detail: "Build a routine with products on your shelf.", target: 1, metric: "routines" },
    { id: "shelf-five", title: "Shelf Curator", detail: "Keep five products in your saved collection.", target: 5, metric: "products" },
    { id: "profile-four", title: "Getting to Know You", detail: "Choose four This or That preferences.", target: 4, metric: "preferences" }
  ];

  function validDate(value) {
    const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (Number.isNaN(date.getTime())) throw new TypeError("A valid date is required.");
    return date;
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function startOfWeek(value = new Date()) {
    const date = validDate(value);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return date;
  }

  function challengesForWeek(value = new Date()) {
    const monday = startOfWeek(value);
    const week = dateKey(monday);
    const weekNumber = Math.floor((Date.UTC(monday.getFullYear(), monday.getMonth(), monday.getDate()) - Date.UTC(2020, 0, 6)) / 604800000);
    const start = ((weekNumber % challengeDeck.length) + challengeDeck.length) % challengeDeck.length;
    const challenges = Array.from({ length: 5 }, (_, index) => challengeDeck[(start + index) % challengeDeck.length]);
    return { week, challenges };
  }

  function dailyEditFor(value = new Date(), ingredientKnowledge = new Map()) {
    const date = validDate(value);
    const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    const references = Array.from(ingredientKnowledge.values())
      .filter(reference => reference.cosmeticClaims?.length && reference.cosmeticClaims[0].sources?.[0]?.url);
    let fact;
    if (references.length) {
      const reference = references[day % references.length];
      const claim = reference.cosmeticClaims[0];
      fact = {
        kind: "Educational fact · CosIng",
        title: `A function in focus: ${claim.function}`,
        text: `The European Commission CosIng database lists ${claim.function.toLocaleLowerCase()} as a cosmetic function for ${reference.inciName}. A registry listing is not clinical evidence of a skin benefit or a result from a finished product.`,
        source: claim.sources[0]
      };
    } else {
      fact = {
        kind: "Knowledge note",
        title: "A careful little reminder",
        text: "An ingredient list can identify names, but it does not reveal the concentration or finished-product performance.",
        source: null
      };
    }
    return {
      fact,
      opinion: { kind: "Editor's note · opinion", text: editOpinions[day % editOpinions.length] },
      trend: { kind: "Trend watch · inspiration, not evidence", text: editTrends[day % editTrends.length] },
      tip: { kind: "A gentle beauty tip", title: "A little note for your own edit", text: editTips[day % editTips.length] }
    };
  }

  function quizFor(id) {
    return quizzes.find(quiz => quiz.id === id) || null;
  }

  function evaluateQuiz(id, answers) {
    const quiz = quizFor(id);
    if (!quiz || !answers || typeof answers !== "object") return null;
    const scores = new Map(quiz.results.map(result => [result.id, 0]));
    for (const question of quiz.questions) {
      const option = question.options.find(item => item.id === answers[question.id]);
      if (!option) return null;
      scores.set(option.result, scores.get(option.result) + 1);
    }
    let winner = quiz.results[0];
    for (const result of quiz.results.slice(1)) {
      if (scores.get(result.id) > scores.get(winner.id)) winner = result;
    }
    return winner;
  }

  function emptyClubData() {
    return { schemaVersion: 1, bingoCompletions: [], quizCompletions: [], quizDrafts: {}, preferences: {}, diaryEntries: [] };
  }

  function normalizeClubData(value) {
    const data = emptyClubData();
    if (!value || typeof value !== "object" || Array.isArray(value)) return data;
    data.bingoCompletions = Array.isArray(value.bingoCompletions)
      ? value.bingoCompletions.filter(item => item && typeof item === "object" && challengeDeck.some(challenge => challenge.id === item.challengeId) && /^\d{4}-\d{2}-\d{2}$/.test(item.week) && typeof item.completedAt === "string" && !Number.isNaN(Date.parse(item.completedAt))).slice(-520).map(item => ({ id: String(item.id || ""), challengeId: item.challengeId, week: item.week, completedAt: item.completedAt }))
      : [];
    data.quizCompletions = Array.isArray(value.quizCompletions)
      ? value.quizCompletions.filter(item => item && typeof item === "object" && quizFor(item.quizId) && quizFor(item.quizId).results.some(result => result.id === item.resultId) && typeof item.completedAt === "string" && !Number.isNaN(Date.parse(item.completedAt)) && evaluateQuiz(item.quizId, item.answers)?.id === item.resultId).slice(-200).map(item => ({
        id: String(item.id || ""),
        quizId: item.quizId,
        resultId: item.resultId,
        answers: Object.fromEntries(Object.entries(item.answers)),
        completedAt: item.completedAt
      }))
      : [];
    if (value.quizDrafts && typeof value.quizDrafts === "object" && !Array.isArray(value.quizDrafts)) {
      for (const quiz of quizzes) {
        const draft = value.quizDrafts[quiz.id];
        if (!draft || typeof draft !== "object" || Array.isArray(draft)) continue;
        const validAnswers = {};
        for (const question of quiz.questions) {
          if (question.options.some(option => option.id === draft[question.id])) validAnswers[question.id] = draft[question.id];
        }
        data.quizDrafts[quiz.id] = validAnswers;
      }
    }
    if (value.preferences && typeof value.preferences === "object" && !Array.isArray(value.preferences)) {
      for (const prompt of preferencePrompts) {
        const choice = prompt.choices.find(item => item.id === value.preferences[prompt.id]);
        if (choice) data.preferences[prompt.id] = choice.id;
      }
    }
    data.diaryEntries = Array.isArray(value.diaryEntries)
      ? value.diaryEntries.filter(item => item && typeof item === "object" && ["favourite", "look", "experience", "review"].includes(item.kind) && typeof item.title === "string" && typeof item.createdAt === "string" && !Number.isNaN(Date.parse(item.createdAt)) && (item.rating === null || item.rating === undefined || (Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5))).slice(-500).map(item => ({
        id: String(item.id || ""),
        kind: item.kind,
        title: item.title.slice(0, 80),
        notes: String(item.notes || "").slice(0, 800),
        productId: String(item.productId || ""),
        productName: String(item.productName || "").slice(0, 120),
        rating: Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5 ? item.rating : null,
        createdAt: item.createdAt
      }))
      : [];
    return data;
  }

  function monthKeyFor(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function monthSummary(month, { products = [], routines = [], diaryEntries = [], bingoCompletions = [], quizCompletions = [] } = {}) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new TypeError("A month in YYYY-MM format is required.");
    const events = [];
    const addEvents = (items, dateField, type, labelFor) => {
      for (const item of items) {
        if (typeof item?.[dateField] !== "string") continue;
        const date = new Date(item[dateField]);
        if (Number.isNaN(date.getTime()) || monthKeyFor(date) !== month) continue;
        events.push({ type, label: labelFor(item), occurredAt: item[dateField] });
      }
    };
    addEvents(products, "createdAt", "Product added", item => item.name || "Saved product");
    addEvents(routines, "createdAt", "Routine created", item => item.name || "Saved routine");
    addEvents(diaryEntries, "createdAt", "Diary entry", item => item.title || "Beauty Diary");
    addEvents(bingoCompletions, "completedAt", "Bingo challenge", item => challengeDeck.find(challenge => challenge.id === item.challengeId)?.title || "Beauty Bingo");
    addEvents(quizCompletions, "completedAt", "Quiz completed", item => quizFor(item.quizId)?.title || "Beauty quiz");
    events.sort((left, right) => new Date(left.occurredAt) - new Date(right.occurredAt));
    const count = type => events.filter(event => event.type === type).length;
    return {
      month,
      events,
      total: events.length,
      productsAdded: count("Product added"),
      routinesCreated: count("Routine created"),
      diaryEntries: count("Diary entry"),
      challengesCompleted: count("Bingo challenge"),
      quizzesCompleted: count("Quiz completed")
    };
  }

  function achievementProgress({ products = [], routines = [], diaryEntries = [], bingoCompletions = [], quizCompletions = [], preferences = {} } = {}) {
    const reviews = diaryEntries.filter(entry => entry.kind === "review" && Number.isInteger(entry.rating) && entry.rating >= 1 && entry.productId).length;
    const metrics = {
      challenges: bingoCompletions.length,
      quizzes: quizCompletions.length,
      diary: diaryEntries.length,
      reviews,
      routines: routines.length,
      products: products.length,
      preferences: Object.keys(preferences).length
    };
    return achievements.map(badge => {
      const progress = metrics[badge.metric] || 0;
      return { ...badge, progress: Math.min(progress, badge.target), unlocked: progress >= badge.target };
    });
  }

  root.BeautyChemistryClub = {
    achievements: achievements.map(item => ({ ...item })),
    achievementProgress,
    challengesForWeek,
    dailyEditFor,
    emptyClubData,
    evaluateQuiz,
    monthSummary,
    normalizeClubData,
    preferencePrompts: preferencePrompts.map(item => ({ ...item, choices: item.choices.map(choice => ({ ...choice })) })),
    quizzes: quizzes.map(quiz => ({
      ...quiz,
      results: quiz.results.map(result => ({ ...result })),
      questions: quiz.questions.map(question => ({ ...question, options: question.options.map(option => ({ ...option })) }))
    }))
  };
})(typeof window === "undefined" ? globalThis : window);
