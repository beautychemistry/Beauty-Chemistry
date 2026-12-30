import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { createApp } from "../server.js";

let server;
let browser;
let baseUrl;

const searchProduct = {
  name: "Hydrating Facial Cleanser",
  brand: "Example Beauty",
  barcode: "123456789012",
  image: "",
  category: "Skincare",
  ingredients: "Aqua, Glycerin"
};

before(async () => {
  const app = createApp({
    fetchImpl: async url => {
      const parsed = new URL(url);
      if (parsed.pathname === "/cgi/search.pl") {
        const query = parsed.searchParams.get("search_terms") || "";
        if (query.toLocaleLowerCase().includes("empty")) {
          return new Response(JSON.stringify({ count: 0, products: [] }), {
            status: 200,
            headers: { "content-type": "application/json" }
          });
        }
        const completeQuery = query.toLocaleLowerCase().includes("complete");
        const unresolvedQuery = query.toLocaleLowerCase().includes("unresolved");
        const missingQuery = query.toLocaleLowerCase().includes("missing");
        return new Response(JSON.stringify({
          count: 1,
          products: [{
            code: missingQuery ? "999999999999" : searchProduct.barcode,
            product_name: completeQuery ? "Complete Candidate Cream" :
              unresolvedQuery ? "Unresolved Candidate Serum" :
                missingQuery ? "Missing Ingredient Cream" : searchProduct.name,
            brands: "Example Beauty",
            categories: "Skincare",
            ingredients_text: completeQuery
              ? "Aqua, Glycerol, Dimethicone, Niacinamide, Retinol, Salicylic Acid, Sodium Hyaluronate, Tocopherol, Allantoin, Citric Acid, Panthenol, Arginine, Ceramide NP, Mystery Extract"
              :
              unresolvedQuery ? "Unknown Botanical Blend, ???" :
                missingQuery ? "" : searchProduct.ingredients,
            quantity: completeQuery ? "50 ml" : "",
            image_front_url: ""
          }]
        }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }
      if (parsed.pathname === "/api/v2/product/123456789012.json") {
        return new Response(JSON.stringify({
          status: 1,
          product: {
            product_name: "Hydrating Facial Cleanser",
            brands: "Example Beauty",
            categories: "Skincare",
            ingredients_text: "Aqua, Glycerin",
            quantity: "200 ml",
            image_front_url: ""
          }
        }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }
      return new Response(JSON.stringify({ status: 0 }), {
        status: 404,
        headers: { "content-type": "application/json" }
      });
    }
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]
  });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
});

async function newPage() {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(baseUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  return { context, page };
}

async function openAddProduct(page) {
  await page.locator("[data-open-product]:visible").first().click();
  await page.locator("#product-dialog").waitFor({ state: "visible" });
}

async function savedProducts(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("beautyChemistryData") || "{}").products || []);
}

async function seedSavedData(page, products, preferences = "", routines = []) {
  await page.evaluate(({ products, preferences, routines }) => {
    localStorage.setItem("beautyChemistryData", JSON.stringify({
      schemaVersion: 2,
      products,
      routines,
      preferences,
      chatMessages: []
    }));
  }, { products, preferences, routines });
  await page.reload();
}

test("search, review and save imports a product without verified ingredients or unintended duplicates", async () => {
  const { context, page } = await newPage();
  try {
    assert.equal(await page.locator("#ai-status").textContent(), "AI service · setup needed");
    assert.match(await page.locator(".footer").textContent(), /ACCOUNT SYNC STATUS IS SHOWN ABOVE/i);
    await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
    await openAddProduct(page);
    await page.locator("#product-search").fill("Example Beauty Cleanser");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();

    const result = page.locator(".catalog-search-result");
    await assert.doesNotReject(() => result.waitFor());
    assert.match(await result.textContent(), /Hydrating Facial Cleanser/);
    assert.match(await result.textContent(), /Example Beauty/);
    assert.match(await result.textContent(), /123456789012/);

    await result.getByRole("button", { name: /Review Hydrating Facial Cleanser/ }).click();
    assert.equal(await page.locator("#product-name").inputValue(), searchProduct.name);
    assert.equal(await page.locator("#product-brand").inputValue(), searchProduct.brand);
    assert.equal(await page.locator("#product-ingredients").inputValue(), searchProduct.ingredients);
    assert.equal(await page.locator("#product-ingredient-status").inputValue(), "incomplete");
    assert.equal(await page.locator("#product-verified").isChecked(), false);
    assert.equal(await page.locator("#product-source").inputValue(), "Open Beauty Facts");

    await page.getByRole("button", { name: "Save to My Shelf", exact: true }).click();
    await page.locator("#product-dialog").waitFor({ state: "hidden" });

    let products = await savedProducts(page);
    assert.equal(products.length, 1);
    assert.equal(products[0].name, searchProduct.name);
    assert.equal(products[0].ingredientStatus, "incomplete");
    assert.equal(products[0].verificationStatus, "database_unverified");

    await page.getByRole("button", { name: "My Shelf", exact: true }).click();
    await page.locator("#page-shelf").waitFor({ state: "visible" });
    const shelfCard = page.locator('#page-shelf [data-product-card]').filter({ hasText: searchProduct.name });
    await shelfCard.waitFor();
    assert.match(await shelfCard.textContent(), /Incomplete \/ not recorded/);
    assert.match(await shelfCard.textContent(), /database_unverified|manually entered|not independently verified/i);

    await openAddProduct(page);
    await page.locator("#product-search").fill(searchProduct.name);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();
    await page.locator(".catalog-search-result").getByRole("button", { name: /Review Hydrating Facial Cleanser/ }).click();
    page.once("dialog", async dialog => {
      assert.match(dialog.message(), /already on My Shelf/i);
      await dialog.dismiss();
    });
    await page.getByRole("button", { name: "Save to My Shelf", exact: true }).click();
    products = await savedProducts(page);
    assert.equal(products.length, 1);
  } finally {
    await context.close();
  }
});

test("Before You Buy compares complete identities and unresolved entries without saving", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [
      {
        id: "owned-glycerin",
        name: "Owned Glycerin Cream",
        brand: "Owned Brand",
        category: "Skincare",
        ingredients: "Aqua, Glycerin",
        ingredientStatus: "verified",
        ingredientSource: "Product packaging"
      },
      {
        id: "owned-hyaluronic",
        name: "Owned Hydration Serum",
        brand: "Owned Brand",
        category: "Skincare",
        ingredients: "Sodium Hyaluronate",
        ingredientStatus: "verified",
        ingredientSource: "Product packaging"
      },
      {
        id: "owned-incomplete",
        name: "Owned Incomplete Cream",
        brand: "Owned Brand",
        category: "Skincare",
        ingredients: "Ceramide NP",
        ingredientStatus: "incomplete"
      }
    ], "I prefer fragrance-free products.");

    await openAddProduct(page);
    await page.locator("#product-search").fill("complete candidate");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();
    await page.getByRole("button", { name: /Evaluate Complete Candidate Cream/ }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "visible" });

    const evaluation = await page.locator("#before-you-buy-content").textContent();
    assert.match(evaluation, /Worth checking/);
    assert.match(evaluation, /Resolved ingredients appearing in both lists/);
    assert.match(evaluation, /glycerin/i);
    assert.match(evaluation, /Resolved ingredients appearing only in the candidate/);
    assert.match(evaluation, /dimethicone/i);
    assert.match(evaluation, /Resolved ingredients appearing only in your complete saved lists/);
    assert.match(evaluation, /Sodium Hyaluronate/i);
    assert.match(evaluation, /Ceramide NP/);
    assert.match(evaluation, /recognised ingredient names and recorded aliases/i);
    assert.match(evaluation, /do not verify the ingredients against the physical package/i);
    assert.match(evaluation, /Glycerol and the skin|Fluhr|Narrative review|Source/i);
    const sharedLine = evaluation.match(/Resolved ingredients appearing in both lists:[^\n]+/)?.[0] || "";
    assert.doesNotMatch(sharedLine, /Ceramide NP/);
    assert.match(evaluation, /No separate research-backed ingredient-specific|No separate ingredient-specific skin-benefit claim|No source is recorded for this cosmetic-function claim/i);
    assert.match(evaluation, /Unresolved or unconfirmed entries/);
    assert.match(evaluation, /Mystery Extract/i);
    assert.match(evaluation, /I prefer fragrance-free products/);
    assert.match(evaluation, /not interpreted as a medical condition/i);
    assert.match(evaluation, /completeness has not been independently established/i);
    assert.match(evaluation, /Showing 8 of 14 catalogue ingredient names/i);
    assert.equal(await page.locator("#before-you-buy-content .before-you-buy-ingredient-list li:visible").count(), 8);
    await page.getByRole("button", { name: "Show all 14 ingredients", exact: true }).click();
    assert.equal(await page.locator("#before-you-buy-content .before-you-buy-ingredient-list li:visible").count(), 14);
    await page.getByRole("button", { name: "Show fewer ingredients", exact: true }).click();
    assert.equal(await page.locator("#before-you-buy-content .before-you-buy-ingredient-list li:visible").count(), 8);
    assert.equal(await savedProducts(page).then(products => products.length), 3);

    await page.getByRole("button", { name: "Return to catalogue", exact: true }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "hidden" });
    await page.locator("#product-dialog").waitFor({ state: "visible" });
    assert.equal(await savedProducts(page).then(products => products.length), 3);

    await page.getByRole("button", { name: /Evaluate Complete Candidate Cream/ }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Review and add", exact: true }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "hidden" });
    assert.equal(await page.locator("#product-name").inputValue(), "Complete Candidate Cream");
    assert.equal(await page.locator("#product-verified").isChecked(), false);
    assert.equal(await page.locator("#product-ingredient-status").inputValue(), "incomplete");
    assert.equal(await savedProducts(page).then(products => products.length), 3);
  } finally {
    await context.close();
  }
});

test("Before You Buy handles missing and unresolved ingredient text conservatively", async () => {
  const { context, page } = await newPage();
  try {
    await openAddProduct(page);
    await page.locator("#product-search").fill("missing ingredients");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();
    await page.getByRole("button", { name: /Evaluate Missing Ingredient Cream/ }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "visible" });
    let evaluation = await page.locator("#before-you-buy-content").textContent();
    assert.match(evaluation, /More information needed/);
    assert.match(evaluation, /No ingredient list is available/);
    assert.doesNotMatch(evaluation, /The product is safe|The product is unsafe|marked suitable|recommended for/i);

    await page.getByRole("button", { name: "Return to catalogue", exact: true }).click();
    await page.locator("#product-search").fill("unresolved ingredients");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();
    await page.getByRole("button", { name: /Evaluate Unresolved Candidate Serum/ }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "visible" });
    evaluation = await page.locator("#before-you-buy-content").textContent();
    assert.match(evaluation, /More information needed/);
    assert.match(evaluation, /Ambiguous or uncertain entries/);
    assert.match(evaluation, /Unresolved or unconfirmed entries/);
    assert.match(evaluation, /Unknown Botanical Blend|\?\?\?/i);
  } finally {
    await context.close();
  }
});

test("Product Intelligence distinguishes cosmetic functions, research evidence and missing sources", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [
      {
        id: "glycerin-product",
        name: "Glycerin Test Cream",
        brand: "Example Brand",
        category: "Skincare",
        ingredients: "Glycerin",
        ingredientStatus: "verified",
        ingredientSource: "Product packaging"
      },
      {
        id: "mystery-product",
        name: "Mystery Test Cream",
        brand: "Example Brand",
        category: "Skincare",
        ingredients: "Mystery Extract",
        ingredientStatus: "verified",
        ingredientSource: "Product packaging"
      }
    ]);

    await page.getByRole("button", { name: "My Shelf", exact: true }).click();
    const glycerinCard = page.locator('#page-shelf [data-product-card]').filter({ hasText: "Glycerin Test Cream" });
    await glycerinCard.getByRole("button", { name: "Explore Product Intelligence", exact: true }).click();
    await page.locator("#product-intelligence-dialog").waitFor({ state: "visible" });
    let intelligence = await page.locator("#product-intelligence-content").textContent();
    assert.match(intelligence, /cosmetic-function evidence/i);
    assert.match(intelligence, /Humectant/);
    assert.match(intelligence, /Skin-benefit evidence/);
    assert.match(intelligence, /Limited/);
    assert.match(intelligence, /Glycerol and the skin|PubMed|Narrative review|PMID|18510666/i);
    assert.match(intelligence, /No source is recorded|Source|PubMed/i);

    await page.getByRole("button", { name: "Close Product Intelligence", exact: true }).click();
    await page.locator("#product-intelligence-dialog").waitFor({ state: "hidden" });
    const mysteryCard = page.locator('#page-shelf [data-product-card]').filter({ hasText: "Mystery Test Cream" });
    await mysteryCard.getByRole("button", { name: "Explore Product Intelligence", exact: true }).click();
    await page.locator("#product-intelligence-dialog").waitFor({ state: "visible" });
    intelligence = await page.locator("#product-intelligence-content").textContent();
    assert.match(intelligence, /Insufficient information to confirm for this exact name|No exact cosmetic-function record|Unverified/i);
    assert.match(intelligence, /No source is recorded|No inspectable source|No source has been verified/i);
  } finally {
    await context.close();
  }
});

test("My Shelf supports category filtering, editing and confirmed removal", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [
      { id: "skin-one", name: "Hydrating Cream", brand: "Example", category: "Skincare", ingredients: "Glycerin", ingredientStatus: "verified", ingredientSource: "Packaging" },
      { id: "makeup-one", name: "Berry Lipstick", brand: "Example", category: "Makeup", ingredients: "", ingredientStatus: "incomplete" }
    ]);
    await page.getByRole("button", { name: "My Shelf", exact: true }).click();
    await page.locator("#shelf-category").selectOption("Makeup");
    assert.equal(await page.locator('#page-shelf [data-product-card]').count(), 1);
    assert.match(await page.locator('#page-shelf [data-product-card]').textContent(), /Berry Lipstick/);

    await page.locator("#shelf-category").selectOption("");
    const card = page.locator('#page-shelf [data-product-card]').filter({ hasText: "Hydrating Cream" });
    await card.getByRole("button", { name: "Edit", exact: true }).click();
    await page.locator("#product-dialog").waitFor({ state: "visible" });
    await page.locator("#product-name").fill("Hydrating Cream Updated");
    await page.getByRole("button", { name: "Save to My Shelf", exact: true }).click();
    await page.locator("#product-dialog").waitFor({ state: "hidden" });
    let products = await savedProducts(page);
    assert.equal(products.find(product => product.id === "skin-one").name, "Hydrating Cream Updated");

    const updatedCard = page.locator('#page-shelf [data-product-card]').filter({ hasText: "Hydrating Cream Updated" });
    page.once("dialog", dialog => dialog.accept());
    await updatedCard.getByRole("button", { name: "Remove", exact: true }).click();
    products = await savedProducts(page);
    assert.equal(products.some(product => product.id === "skin-one"), false);
  } finally {
    await context.close();
  }
});

test("Routines create, edit, reorder, remove products and persist", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [
      { id: "one", name: "Cleanser", brand: "Example", category: "Skincare", ingredients: "Aqua", ingredientStatus: "verified", ingredientSource: "Packaging" },
      { id: "two", name: "Cream", brand: "Example", category: "Skincare", ingredients: "Glycerin", ingredientStatus: "verified", ingredientSource: "Packaging" }
    ], "", []);

    await page.getByRole("button", { name: "Routines", exact: true }).click();
    await page.locator("#routine-name").fill("Morning reset");
    await page.locator("#routine-time").selectOption("Morning");
    await page.locator('input[name="routine-product"][value="one"]').check();
    await page.locator('input[name="routine-product"][value="two"]').check();
    await page.getByRole("button", { name: "Save this routine", exact: true }).click();

    let card = page.locator('[data-routine-card]').filter({ hasText: "Morning reset" });
    await card.waitFor();
    assert.equal(await card.locator('[data-routine-product]').count(), 2);
    assert.match(await card.textContent(), /Morning/);

    await card.getByRole("button", { name: "Move Cleanser later", exact: true }).click();
    card = page.locator('[data-routine-card]').filter({ hasText: "Morning reset" });
    assert.match(await card.textContent(), /1\. Cream/);

    await card.getByRole("button", { name: "Edit routine", exact: true }).click();
    await page.locator("#routine-name").fill("Morning edited");
    await page.locator("#routine-time").selectOption("Morning");
    await page.getByRole("button", { name: "Save routine changes", exact: true }).click();

    card = page.locator('[data-routine-card]').filter({ hasText: "Morning edited" });
    await card.waitFor();
    page.once("dialog", dialog => dialog.accept());
    await card.getByRole("button", { name: "Remove Cream from Morning edited", exact: true }).click();
    assert.equal(await card.locator('[data-routine-product]').count(), 1);

    await page.reload();
    await page.getByRole("button", { name: "Routines", exact: true }).click();
    card = page.locator('[data-routine-card]').filter({ hasText: "Morning edited" });
    await card.waitFor();
    assert.equal(await card.locator('[data-routine-product]').count(), 1);

    page.once("dialog", dialog => dialog.accept());
    await card.getByRole("button", { name: "Delete routine", exact: true }).click();
    await page.getByText("No routines just yet", { exact: true }).waitFor();
  } finally {
    await context.close();
  }
});

test("Ingredient Library supports role filtering, search feedback and preference context", async () => {
  const { context, page } = await newPage();
  await seedSavedData(page, [
    { id: "glycerin-profile", name: "Hydrating Cream", brand: "Example", category: "Skincare",
      ingredients: "Aqua, Glycerin", ingredientStatus: "verified", ingredientSource: "Packaging" }
  ], "I prefer hydration and fragrance-free products.", []);
  await page.reload();
  await page.getByRole("button", { name: "Ingredients", exact: true }).click();
  await page.locator("#ingredient-search").fill("Niacinamide");
  await page.waitForTimeout(180);
  const niacinamideCard = page.locator("#ingredient-search-results .ingredient-search-result").first();
  assert.match(await niacinamideCard.textContent(), /Niacinamide|Primary role|Brightening|Evidence/i);
  await page.locator("#ingredient-search").fill("");
  await page.waitForTimeout(180);
  await page.locator("#ingredient-category-filter").selectOption({ label: "Hydrating" });
  await page.locator("#ingredient-search-results").waitFor({ state: "visible" });
  assert.match(await page.locator("#ingredient-search-results").textContent(), /Hydrating|Glycerin|Hyaluronic/i);

  await page.locator("#ingredient-search").fill("Glycerin");
  await page.waitForTimeout(180);
  assert.match(await page.locator("#ingredient-search-results").textContent(), /1 ingredient.*matching|Glycerin|Hydrating/i);
  await page.locator("#ingredient-search-results .ingredient-search-result").filter({ hasText: "Glycerin" }).click();
  await page.locator("#ingredient-dialog").waitFor({ state: "visible" });
  assert.match(await page.locator("#ingredient-dialog-content").textContent(), /saved preference context|hydration|not a diagnosis|No ingredient-specific/i);
  await context.close();
});

test("ingredient detail exposes beginner profile, compatibility and formulation cautions", async () => {
  const { context, page } = await newPage();
  await seedSavedData(page, [
    { id: "retinol-profile", name: "Retinol Cream", brand: "Example", category: "Skincare",
      ingredients: "Aqua, Retinol, Ceramide NP", ingredientStatus: "verified", ingredientSource: "Packaging" }
  ], "I am interested in hydration and barrier comfort.", []);
  await page.reload();
  await page.getByRole("button", { name: "Ingredients", exact: true }).click();
  await page.locator("#ingredient-search").fill("Retinol");
  await page.waitForTimeout(180);
  await page.locator("#ingredient-search-results .ingredient-search-result").first().click();
  await page.locator("#ingredient-dialog").waitFor({ state: "visible" });
  const content = await page.locator("#ingredient-dialog-content").textContent();
  assert.match(content, /In simple terms/i);
  assert.match(content, /Primary role/i);
  assert.match(content, /Why formulators use it/i);
  assert.match(content, /What to know/i);
  assert.match(content, /Ingredient combinations/i);
  assert.match(content, /careful introduction|generally complementary/i);
  assert.match(content, /Concentration|delivery system|formulation/i);
  assert.match(content, /diagnosis|allergy|individual recommendation|no recorded preference/i);
  await context.close();
});

test("Ingredient search remains relevant and fits a narrow iPhone viewport", async () => {
  const { context, page } = await newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ingredients", exact: true }).click();

  await page.locator("#ingredient-search").fill("Nia");
  await page.waitForTimeout(180);
  const cards = page.locator("#ingredient-search-results .ingredient-search-result");
  assert.ok(await cards.count() > 0);
  assert.match(await cards.first().textContent(), /Niacinamide/);

  await page.locator("#ingredient-search").fill("not-a-real-ingredient-xyz");
  await page.waitForTimeout(180);
  assert.match(await page.locator("#ingredient-search-results").textContent(), /No verified library match|insufficient verified information/i);

  await page.locator("#ingredient-search").fill("");
  await page.waitForTimeout(180);
  assert.match(await page.locator("#ingredient-search-results").textContent(), /Search or choose a role/i);

  await page.locator("#ingredient-category-filter").selectOption({ label: "Hydrating" });
  await page.locator("#ingredient-search").fill("Nia");
  await page.waitForTimeout(180);
  assert.match(await page.locator("#ingredient-search-results").textContent(), /No curated ingredients|No verified library match|Niacinamide/i);

  await page.locator("#ingredient-category-filter").selectOption({ label: "All roles" });
  await page.locator("#ingredient-search").fill("Glycerol");
  await page.waitForTimeout(180);
  const card = page.locator("#ingredient-search-results .ingredient-search-result").first();
  assert.match(await card.textContent(), /Glycerin|Recognised alternative name|Primary role|Open full explanation/i);
  const box = await card.boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= 390);
  const horizontalOverflow = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(horizontalOverflow, false);
  await context.close();
});

test("Beauty Assistant provides suggested local context answers and safe navigation", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [
      { id: "glycerin-one", name: "Glycerin Cream", brand: "Example", category: "Skincare",
        ingredients: "Aqua, Glycerin", ingredientStatus: "verified", ingredientSource: "Product packaging" },
      { id: "serum-one", name: "Hydrating Serum", brand: "Example", category: "Skincare",
        ingredients: "Aqua, Sodium Hyaluronate", ingredientStatus: "verified", ingredientSource: "Product packaging" }
    ], "I prefer fragrance-free products.", [
      { id: "morning-one", name: "Morning", time: "Morning", productIds: ["glycerin-one", "serum-one"] }
    ]);
    await page.evaluate(() => {
      localStorage.setItem("beautyChemistryClub", JSON.stringify({
        schemaVersion: 1, bingoCompletions: [], quizCompletions: [], quizDrafts: {},
        preferences: { "ritual-pace": "quick", texture: "light" }, diaryEntries: []
      }));
    });
    await page.reload();
    await page.getByRole("button", { name: "Beauty Assistant", exact: true }).click();
    await page.locator("#assistant-prompts").waitFor({ state: "visible" });
    assert.equal(await page.locator("[data-assistant-prompt]").count(), 4);

    await page.getByRole("button", { name: "Understand Glycerin", exact: true }).click();
    let chat = await page.locator("#chat-log").textContent();
    assert.match(chat, /Glycerin/);
    assert.match(chat, /Humectant|cosmetic function|registered/i);
    assert.match(await page.locator("#assistant-actions").textContent(), /ingredient profile|Ingredients/i);

    await page.locator("#chat-input").fill("Compare Glycerin Cream and Hydrating Serum");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    chat = await page.locator("#chat-log").textContent();
    assert.match(chat, /text comparison|Shared|saved lists|not establish concentrations/i);

    await page.locator("#chat-input").fill("What is Mystery Extract?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    chat = await page.locator("#chat-log").textContent();
    assert.match(chat, /unresolved|ambiguous|not treated as known ingredient identities/i);

    await page.locator("#chat-input").fill("Is this product safe for an allergy?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    chat = await page.locator("#chat-log").textContent();
    assert.match(chat, /cannot diagnose|cannot conclude|healthcare professional/i);
    assert.doesNotMatch(chat, /is safe for you|is unsafe for you|definitely suitable|guaranteed safe|will not cause/i);

    await page.locator("#chat-input").fill("What is shared in my morning routine?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    chat = await page.locator("#chat-log").textContent();
    assert.match(chat, /Morning|shared names|No complete saved ingredient overlap|text match/i);

    await page.getByRole("button", { name: "Open Routines", exact: true }).click();
    await page.locator("#page-routines").waitFor({ state: "visible" });
  } finally {
    await context.close();
  }
});

test("Beauty profile onboarding and editing persist and appear in routines", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [], "");
    await page.getByRole("button", { name: "Set up your profile", exact: true }).click();
    await page.getByRole("button", { name: "Slow & unhurried", exact: true }).click();
    await page.getByRole("button", { name: "Light & fresh", exact: true }).click();
    await page.getByRole("button", { name: "Soft & natural", exact: true }).click();

    await page.getByRole("button", { name: "Beauty Assistant", exact: true }).click();
    await page.locator("#preferences-form").scrollIntoViewIfNeeded();
    await page.locator("#user-preferences").fill("I prefer fragrance-free products.");
    await page.getByRole("button", { name: "Save preferences", exact: true }).click();
    await page.reload();
    await page.getByRole("button", { name: "Beauty Assistant", exact: true }).click();
    assert.equal(await page.locator("#user-preferences").inputValue(), "I prefer fragrance-free products.");
    await page.getByRole("button", { name: "Beauty Club", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Slow & unhurried", exact: true }).getAttribute("aria-pressed"), "true");

    await page.getByRole("button", { name: "Quick & simple", exact: true }).click();
    await page.getByRole("button", { name: "Rich & cocooning", exact: true }).click();
    await page.getByRole("button", { name: "Routines", exact: true }).click();
    await page.locator("#routine-personalisation").waitFor({ state: "visible" });
    assert.match(await page.locator("#routine-personalisation").textContent(), /quick, simple routines/i);
    assert.match(await page.locator("#routine-personalisation").textContent(), /rich and cocooning/i);
    assert.match(await page.locator("#routine-personalisation").textContent(), /fragrance-free/);
  } finally {
    await context.close();
  }
});

test("connected journey from profile through discovery, Before You Buy, My Shelf and routines", async () => {
  const { context, page } = await newPage();
  try {
    await seedSavedData(page, [], "I prefer fragrance-free products.", []);
    await page.evaluate(() => {
      localStorage.setItem("beautyChemistryClub", JSON.stringify({
        schemaVersion: 1,
        bingoCompletions: [],
        quizCompletions: [],
        quizDrafts: {},
        preferences: { "ritual-pace": "quick", texture: "light", "beauty-mood": "natural" },
        diaryEntries: []
      }));
    });
    await page.reload();

    await page.getByRole("button", { name: "Edit your profile", exact: true }).click();
    await page.getByRole("button", { name: "Beauty Club", exact: true }).click();
    await page.getByRole("button", { name: "Quick & simple", exact: true }).waitFor();

    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await openAddProduct(page);
    await page.locator("#product-search").fill("complete candidate");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();
    await page.getByRole("button", { name: /Evaluate Complete Candidate Cream/ }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "visible" });
    assert.match(await page.locator("#before-you-buy-content").textContent(), /Catalogue-sourced from Open Beauty Facts/);
    await page.getByRole("button", { name: "Review and add", exact: true }).click();
    await page.locator("#before-you-buy-dialog").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Save to My Shelf", exact: true }).click();
    await page.locator("#product-dialog").waitFor({ state: "hidden" });

    await page.getByRole("button", { name: "My Shelf", exact: true }).click();
    const card = page.locator('#page-shelf [data-product-card]').filter({ hasText: "Complete Candidate Cream" });
    await card.waitFor();
    await card.getByRole("button", { name: "Explore Product Intelligence", exact: true }).click();
    await page.locator("#product-intelligence-dialog").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "Close Product Intelligence", exact: true }).click();

    await page.getByRole("button", { name: "Routines", exact: true }).click();
    await page.locator("#routine-name").fill("Connected Morning");
    await page.locator("#routine-time").selectOption("Morning");
    const candidateCard = await savedProducts(page).then(products =>
      products.find(product => product.name === "Complete Candidate Cream"));
    assert.ok(candidateCard);
    await page.locator(`input[name="routine-product"][value="${candidateCard.id}"]`).check();
    await page.getByRole("button", { name: "Save this routine", exact: true }).click();
    const routineCard = page.locator('[data-routine-card]').filter({ hasText: "Connected Morning" });
    await routineCard.waitFor();
    assert.match(await routineCard.textContent(), /Complete Candidate Cream/);
    assert.match(await page.locator("#routine-personalisation").textContent(), /quick, simple routines/i);
  } finally {
    await context.close();
  }
});

test("catalogue search supports category filtering and shows quantity and source details", async () => {
  const { context, page } = await newPage();
  try {
    await openAddProduct(page);
    await page.locator("#product-search").fill("complete candidate");
    await page.locator("#product-category-filter").selectOption("Makeup");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("No matching products were found.", { exact: false }).waitFor();
    assert.equal(await page.locator(".catalog-search-result").count(), 0);

    await page.locator("#product-category-filter").selectOption("Skincare");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("1 matching product found.", { exact: false }).waitFor();
    const result = await page.locator(".catalog-search-result").textContent();
    assert.match(result, /50 ml/);
    assert.match(result, /not independently verified/i);
  } finally {
    await context.close();
  }
});

test("barcode camera denial and cancellation stop streams and preserve manual entry", async () => {
  const deniedContext = await browser.newContext();
  await deniedContext.addInitScript(() => {
    HTMLMediaElement.prototype.play = async () => {};
    window.BarcodeDetector = class { async detect() { return []; } };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => { throw new DOMException("Permission denied", "NotAllowedError"); }
      }
    });
  });
  const deniedPage = await deniedContext.newPage();
  await deniedPage.goto(baseUrl);
  await deniedPage.locator("[data-open-product]:visible").first().click();
  await deniedPage.locator("#scan-button").click();
  await deniedPage.getByText("Camera scanning is unavailable or permission was declined.", { exact: false }).waitFor();
  assert.equal(await deniedPage.locator("#barcode-camera").getAttribute("class"), "barcode-camera hidden");
  await deniedContext.close();

  const cancellationContext = await browser.newContext();
  await cancellationContext.addInitScript(() => {
    HTMLMediaElement.prototype.play = async () => {};
    window.__cameraStopped = 0;
    window.BarcodeDetector = class {
      async detect() { return []; }
    };
    const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      const stream = await originalGetUserMedia(constraints);
      stream.getTracks().forEach(track => {
        const stop = track.stop.bind(track);
        track.stop = () => {
          window.__cameraStopped += 1;
          stop();
        };
      });
      return stream;
    };
  });
  const cancellationPage = await cancellationContext.newPage();
  await cancellationPage.goto(baseUrl);
  await cancellationPage.locator("[data-open-product]:visible").first().click();
  await cancellationPage.locator("#scan-button").click();
  await cancellationPage.getByText("Point your camera at the product barcode.", { exact: false }).waitFor();
  await cancellationPage.locator("#scan-button").click();
  assert.equal(await cancellationPage.evaluate(() => window.__cameraStopped), 1);
  await cancellationPage.locator("#barcode").fill("123456789012");
  await cancellationPage.getByRole("button", { name: "Look up", exact: true }).click();
  await cancellationPage.getByText("Found in Open Beauty Facts.", { exact: false }).waitFor();
  assert.equal(await cancellationPage.locator("#product-name").inputValue(), "Hydrating Facial Cleanser");
  await cancellationContext.close();
});

test("empty search and manual product entry remain usable", async () => {
  const { context, page } = await newPage();
  try {
    await openAddProduct(page);
    await page.locator("#product-search").fill("empty search");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByText("No matching products were found.", { exact: false }).waitFor();
    assert.equal(await page.locator(".catalog-search-result").count(), 0);

    await page.locator("#product-name").fill("Manual Test Cream");
    await page.locator("#product-brand").fill("Manual Brand");
    await page.locator("#product-category").selectOption("Skincare");
    await page.getByRole("button", { name: "Save to My Shelf", exact: true }).click();
    await page.locator("#product-dialog").waitFor({ state: "hidden" });

    const products = await savedProducts(page);
    assert.equal(products.length, 1);
    assert.equal(products[0].name, "Manual Test Cream");
    assert.equal(products[0].brand, "Manual Brand");
    assert.equal(products[0].ingredientStatus, "incomplete");
  } finally {
    await context.close();
  }
});

test("existing barcode lookup still populates the product review form", async () => {
  const { context, page } = await newPage();
  try {
    await openAddProduct(page);
    await page.locator("#barcode").fill("123456789012");
    await page.getByRole("button", { name: "Look up", exact: true }).click();
    await page.getByText("Found in Open Beauty Facts.", { exact: false }).waitFor();

    assert.equal(await page.locator("#product-name").inputValue(), "Hydrating Facial Cleanser");
    assert.equal(await page.locator("#product-brand").inputValue(), "Example Beauty");
    assert.equal(await page.locator("#product-category").inputValue(), "Skincare");
    assert.equal(await page.locator("#product-ingredients").inputValue(), "Aqua, Glycerin");
    assert.equal(await page.locator("#product-ingredient-status").inputValue(), "incomplete");
    assert.equal(await page.locator("#product-verified").isChecked(), false);
  } finally {
    await context.close();
  }
});

test("Assistant request code uses browser-safe crypto and not global", async () => {
  const source = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(source, /"x-beauty-request-id":\s*global\./);
  assert.match(source, /window\.crypto\?\.randomUUID/);
});

test("barcode input is numeric and narrow mobile header keeps sync retry usable", async () => {
  const { context, page } = await newPage();
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAddProduct(page);
    const barcode = page.locator("#barcode");
    assert.equal(await barcode.getAttribute("inputmode"), "numeric");
    assert.equal(await barcode.getAttribute("pattern"), "[0-9]*");
    assert.equal(await barcode.getAttribute("maxlength"), "14");
    await barcode.fill("12-34abc567890");
    await page.getByRole("button", { name: "Look up", exact: true }).click();
    assert.match(await page.locator("#lookup-status").textContent(), /8–14 digits|Searching|No beauty product was found/i);
  } finally {
    await context.close();
  }
});

test("authentication dialog reconciles signed-out and signed-in visibility", async () => {
  const { context, page } = await newPage();
  try {
    await page.waitForFunction(() => {
      const status = document.querySelector("#auth-status");
      return status && status.textContent.includes("not signed in");
    });

    await page.locator("#auth-open").click();
    await page.locator("#auth-dialog").waitFor({ state: "visible" });

    assert.equal(await page.locator("#auth-signed-in").isHidden(), true);
    assert.equal(await page.locator("#auth-signout").isHidden(), true);
    assert.equal(await page.locator("#auth-form").isVisible(), true);
    assert.equal(await page.locator("#auth-mode-signin").isVisible(), true);
    assert.equal(await page.locator("#auth-mode-signup").isVisible(), true);

    await page.evaluate(() => {
      const auth = window.BeautyChemistryAuth;
      const controller = auth.createAuthController({
        elements: {
          dialog: document.querySelector("#auth-dialog"),
          openButton: document.querySelector("#auth-open"),
          status: document.querySelector("#auth-status"),
          form: document.querySelector("#auth-form"),
          email: document.querySelector("#auth-email"),
          password: document.querySelector("#auth-password"),
          submit: document.querySelector("#auth-submit"),
          loadingText: document.querySelector("#auth-loading"),
          errorText: document.querySelector("#auth-error"),
          successText: document.querySelector("#auth-success"),
          signinMode: document.querySelector("#auth-mode-signin"),
          signupMode: document.querySelector("#auth-mode-signup"),
          signedIn: document.querySelector("#auth-signed-in"),
          signedInEmail: document.querySelector("#auth-signed-in-email"),
          signoutButton: document.querySelector("#auth-signout"),
          dialogTitle: document.querySelector("#auth-dialog-title"),
          dialogCopy: document.querySelector("#auth-dialog-copy")
        }
      });
      controller.renderUser({ email: "person@example.com" });
    });

    assert.equal(await page.locator("#auth-signed-in").isVisible(), true);
    assert.equal(await page.locator("#auth-signout").isVisible(), true);
    assert.equal(await page.locator("#auth-form").isHidden(), true);

    await page.evaluate(() => {
      const auth = window.BeautyChemistryAuth;
      const controller = auth.createAuthController({
        elements: {
          dialog: document.querySelector("#auth-dialog"),
          openButton: document.querySelector("#auth-open"),
          status: document.querySelector("#auth-status"),
          form: document.querySelector("#auth-form"),
          email: document.querySelector("#auth-email"),
          password: document.querySelector("#auth-password"),
          submit: document.querySelector("#auth-submit"),
          loadingText: document.querySelector("#auth-loading"),
          errorText: document.querySelector("#auth-error"),
          successText: document.querySelector("#auth-success"),
          signinMode: document.querySelector("#auth-mode-signin"),
          signupMode: document.querySelector("#auth-mode-signup"),
          signedIn: document.querySelector("#auth-signed-in"),
          signedInEmail: document.querySelector("#auth-signed-in-email"),
          signoutButton: document.querySelector("#auth-signout"),
          dialogTitle: document.querySelector("#auth-dialog-title"),
          dialogCopy: document.querySelector("#auth-dialog-copy")
        }
      });
      controller.renderUser(null);
    });

    assert.equal(await page.locator("#auth-signed-in").isHidden(), true);
    assert.equal(await page.locator("#auth-signout").isHidden(), true);
    assert.equal(await page.locator("#auth-form").isVisible(), true);
  } finally {
    await context.close();
  }
});
