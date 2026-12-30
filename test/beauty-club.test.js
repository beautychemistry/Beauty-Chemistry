import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import "../ingredient-identity.js";

const clubScript = await readFile(new URL("../beauty-club.js", import.meta.url), "utf8");
const ingredientScript = await readFile(new URL("../ingredient-connections.js", import.meta.url), "utf8");
const identityAPI = globalThis.BeautyChemistryIngredientIdentity;
const runnableIngredientScript = source => source.replace(
  /import \{[\s\S]*?\} from "\.\/ingredient-identity\.js";/,
  "const { createExactIngredientIndex, indexIngredientIdentity: indexIdentity, malformedIngredientSegment: isMalformedIngredientSegment, matchIndexedIngredient, normalizeIngredientMatchName: normalizeIdentityName } = window.BeautyChemistryIngredientIdentity;"
);
const clubWindow = {};
const ingredientWindow = { BeautyChemistryIngredientIdentity: identityAPI };
vm.runInNewContext(clubScript, { window: clubWindow, Date, Map, Math, String, Number, Object, Array, RegExp, TypeError });
vm.runInNewContext(runnableIngredientScript(ingredientScript), { window: ingredientWindow, Object, Map, Set, String });
const club = clubWindow.BeautyChemistryClub;

test("Beauty Bingo rotates weekly and presents five distinct self-completable challenges", () => {
  const firstWeek = club.challengesForWeek(new Date(2026, 11, 7, 12));
  const sameWeek = club.challengesForWeek(new Date(2026, 11, 12, 12));
  const nextWeek = club.challengesForWeek(new Date(2026, 11, 14, 12));
  assert.equal(firstWeek.week, "2026-12-07");
  assert.deepEqual(Array.from(firstWeek.challenges, item => item.id), Array.from(sameWeek.challenges, item => item.id));
  assert.equal(firstWeek.challenges.length, 5);
  assert.equal(new Set(firstWeek.challenges.map(item => item.id)).size, 5);
  assert.notDeepEqual(Array.from(firstWeek.challenges, item => item.id), Array.from(nextWeek.challenges, item => item.id));
});

test("The Beauty Edit labels a sourced CosIng function separately from opinion and trend notes", () => {
  const knowledge = ingredientWindow.BeautyChemistryIngredients.ingredientKnowledge;
  const edit = club.dailyEditFor(new Date(2026, 11, 7, 12), knowledge);
  assert.match(edit.fact.kind, /Educational fact/);
  assert.ok(edit.fact.source.url.startsWith("https://ec.europa.eu/growth/tools-databases/cosing/details/"));
  assert.match(edit.fact.text, /not clinical evidence/);
  assert.match(edit.opinion.kind, /opinion/);
  assert.match(edit.trend.kind, /not evidence/);
  assert.match(edit.tip.kind, /tip/);
  assert.ok(edit.tip.text);
});

test("personality quiz results follow saved answers and incomplete quizzes have no result", () => {
  assert.equal(club.evaluateQuiz("ritual-style", {
    "ideal-moment": "unhurried",
    "shelf-feel": "calm",
    "new-product": "try-a-look"
  }).id, "slow-ritual");
  assert.equal(club.evaluateQuiz("discovery-style", {
    "first-look": "newness",
    "beauty-note": "inspiration",
    edit: "room-to-play"
  }).id, "trend-scout");
  assert.equal(club.evaluateQuiz("ritual-style", { "ideal-moment": "unhurried" }), null);
  assert.equal(club.evaluateQuiz("unknown-quiz", {}), null);
});

test("monthly Beauty Wrapped counts only dated activity in the selected month", () => {
  const recap = club.monthSummary("2026-08", {
    products: [
      { name: "Saved in August", createdAt: "2026-08-02T10:00:00.000Z" },
      { name: "No saved date" },
      { name: "Saved in July", createdAt: "2026-07-28T10:00:00.000Z" }
    ],
    routines: [{ name: "Evening", createdAt: "2026-08-03T10:00:00.000Z" }],
    diaryEntries: [{ title: "A favourite", createdAt: "2026-08-04T10:00:00.000Z" }],
    bingoCompletions: [{ challengeId: "texture-note", completedAt: "2026-08-05T10:00:00.000Z" }],
    quizCompletions: [{ quizId: "ritual-style", completedAt: "2026-08-06T10:00:00.000Z" }]
  });
  assert.deepEqual(
    [recap.productsAdded, recap.routinesCreated, recap.diaryEntries, recap.challengesCompleted, recap.quizzesCompleted, recap.total],
    [1, 1, 1, 1, 1, 5]
  );
  assert.equal(recap.events.length, 5);
  assert.equal(club.monthSummary("2026-09", {}).total, 0);
  assert.throws(() => club.monthSummary("2026-13", {}), /YYYY-MM/);
});

test("saved Beauty Club data is normalized without accepting unsupported quiz answers", () => {
  const normalized = club.normalizeClubData({
    preferences: { texture: "rich", unsupported: "value" },
    quizDrafts: { "ritual-style": { "ideal-moment": "unhurried", "shelf-feel": "made-up" } },
    diaryEntries: [
      { id: "valid", kind: "review", title: "A review", rating: 5, productId: "product-1", createdAt: "2026-08-04T10:00:00.000Z" },
      { id: "invalid", kind: "review", title: "No date", rating: 6, createdAt: "not a date" }
    ]
  });
  assert.deepEqual(JSON.parse(JSON.stringify(normalized.preferences)), { texture: "rich" });
  assert.deepEqual(JSON.parse(JSON.stringify(normalized.quizDrafts)), { "ritual-style": { "ideal-moment": "unhurried" } });
  assert.deepEqual(Array.from(normalized.diaryEntries, item => item.id), ["valid"]);
});

test("achievements unlock only after their saved activity thresholds are reached", () => {
  const locked = club.achievementProgress({});
  assert.equal(locked.find(badge => badge.id === "bingo-first").unlocked, false);
  const unlocked = club.achievementProgress({
    products: Array.from({ length: 5 }, (_, id) => ({ id: String(id) })),
    routines: [{ id: "routine" }],
    bingoCompletions: [{}, {}],
    quizCompletions: [{ quizId: "ritual-style" }],
    diaryEntries: [
      { kind: "review", rating: 4, productId: "a" },
      { kind: "review", rating: 5, productId: "b" },
      { kind: "review", rating: 3, productId: "c" },
      { kind: "favourite" }
    ],
    preferences: { texture: "rich", discovery: "play", routine: "edited", "beauty-mood": "natural" }
  });
  assert.equal(unlocked.find(badge => badge.id === "shelf-five").unlocked, true);
  assert.equal(unlocked.find(badge => badge.id === "review-three").unlocked, true);
  assert.equal(unlocked.find(badge => badge.id === "bingo-five").unlocked, false);
  assert.equal(unlocked.find(badge => badge.id === "diary-first").unlocked, true);
});

test("Beauty Club navigation, separate persistence, shelf links, and mobile layouts are present", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /data-page-link="club">Beauty Club<\/button>/);
  assert.match(html, /id="page-club" class="page"/);
  assert.match(html, /id="club-diary-form"/);
  assert.match(html, /id="club-wrapped-month" class="field" type="month"/);
  assert.match(html, /id="club-bingo-progress" class="club-bingo-progress-track" role="progressbar"/);
  assert.match(html, /data-club-review-product="\$\{escapeHTML\(product\.id\)\}"/);
  assert.match(html, /const CLUB_STORAGE_KEY = "beautyChemistryClub"/);
  assert.match(html, /localStorage\.setItem\(CLUB_STORAGE_KEY, JSON\.stringify\(clubState\)\)/);
  assert.match(html, /localStorage\.setItem\(STORAGE_KEY, JSON\.stringify\(data\)\)/);
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /\.nav-button \{ min-height: 44px/);
  assert.match(html, /@keyframes club-soft-pop/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(html, /club-achievement-newly-unlocked/);
  assert.match(html, /club-bingo-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(html, /@media \(max-width: 430px\)[\s\S]*?\.club-bingo-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
  assert.match(html, /\.club-quiz-grid, \.club-card-grid, \.club-preference-grid, \.club-diary-layout \{ grid-template-columns: 1fr; \}/);
  assert.match(html, /No dated activity saved for this month/);
});

test("mobile quiz cards stack and incomplete result requests explain which questions remain", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /@media \(max-width: 430px\)[\s\S]*?#club-quizzes\.club-quiz-grid \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(html, /data-club-finish-quiz="\$\{escapeHTML\(quiz\.id\)\}">Reveal my result/);
  assert.match(html, /data-club-quiz-validation="\$\{escapeHTML\(quiz\.id\)\}"/);
  assert.match(html, /Please answer the remaining \$\{unanswered\.length === 1/);
  assert.match(html, /event\.preventDefault\(\);\s*finishClubQuiz\(target\.dataset\.clubFinishQuiz\)/);
});

test("phone dashboard cards use one full-width column with a responsive brand header", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const phoneStyles = html.match(/@media \(max-width: 430px\) \{([\s\S]*?)\n    \}/)?.[1];
  assert.ok(phoneStyles);
  assert.match(phoneStyles, /\.stats-grid \{ grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(phoneStyles, /\.product-grid \{ grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(phoneStyles, /\.product-name, \.product-brand, \.stat-label \{ overflow-wrap: break-word; word-break: normal; \}/);
  assert.match(html, /\.brand > span:last-child \{ min-width: 0; \}/);
  assert.match(html, /\.layout \{ min-width: 0;/);
  assert.match(html, /\.product-grid \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
});
