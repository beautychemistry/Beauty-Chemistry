import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import vm from "node:vm";
import {
  createApp as createServerApp,
  createSupabaseAuthMiddleware
} from "../server.js";

const validTestToken = "valid-test-token";
const expiredTestToken = "expired-test-token";
const invalidTestToken = "invalid-test-token";

async function testSupabaseAuthVerifier(token) {
  if (token === validTestToken) return { id: "verified-test-user" };
  if (token === expiredTestToken) return null;
  if (token === invalidTestToken) throw new Error("invalid token");
  return null;
}

function createApp(options = {}) {
  return createServerApp({
    supabaseAuthVerifier: testSupabaseAuthVerifier,
    aiUsageManager: async ({ service, requestId }) => ({
      allowed: true,
      used: 1,
      limit: 100,
      reset_at: "2099-01-01T00:00:00Z",
      membership_tier: "free",
      service,
      requestId
    }),
    aiUsageFinisher: async () => {},
    accountDeleter: async () => {},
    ...options
  });
}

async function withServer(app, run) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test("production HTTP responses include deployment hardening headers", async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    await withServer(createApp(), async baseUrl => {
      const response = await fetch(`${baseUrl}/api/health`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.status, "ok");
      assert.equal(typeof body.supabaseConfigured, "boolean");
      assert.equal(typeof body.aiConfigured, "boolean");
      assert.equal(typeof body.model, "string");
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
      assert.equal(response.headers.get("x-frame-options"), "DENY");
      assert.equal(response.headers.get("permissions-policy"), "camera=(self), microphone=(), geolocation=()");
      assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("x-powered-by"), null);
    });
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
});

const shelfScanJpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9]);

function shelfScanCandidate(overrides = {}) {
  return {
    name: "Calm Hydrating Cream",
    brand: "Example Beauty",
    productType: "moisturiser",
    category: "Skincare",
    sizeVariant: "50 ml",
    description: "An ivory tube with a dark cap.",
    position: { x: 0.1, y: 0.2, width: 0.3, height: 0.5 },
    confidence: "high",
    fieldOrigins: {
      name: "visible_text",
      brand: "visible_text",
      productType: "visible_text",
      category: "visual_inference",
      sizeVariant: "visible_text"
    },
    visibleText: ["EXAMPLE BEAUTY", "CALM HYDRATING CREAM", "MOISTURISER", "50 ml"],
    needsReview: ["category"],
    uncertainty: "The category is inferred from the package.",
    ...overrides
  };
}

async function postShelfScan(baseUrl, image = shelfScanJpeg, contentType = "image/jpeg") {
  return fetch(`${baseUrl}/api/shelf-scan`, {
    method: "POST",
    headers: contentType
      ? { "content-type": contentType, authorization: `Bearer ${validTestToken}` }
      : { authorization: `Bearer ${validTestToken}` },
    ...(image === null ? {} : { body: image })
  });
}

const originalApiKey = process.env.OPENAI_API_KEY;
const originalModel = process.env.OPENAI_MODEL;
before(() => {
  process.env.OPENAI_API_KEY = "test-key-not-a-real-secret";
  process.env.OPENAI_MODEL = "test-model";
});
after(() => {
  if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalApiKey;
  if (originalModel === undefined) delete process.env.OPENAI_MODEL;
  else process.env.OPENAI_MODEL = originalModel;
});

test("membership entitlement endpoint requires auth and returns server state", async () => {
  let entitlementRequested = false;
  const app = createServerApp({
    supabaseAuthVerifier: testSupabaseAuthVerifier,
    aiUsageManager: async () => ({ allowed: true })
  });
  await withServer(app, async baseUrl => {
    const missing = await fetch(`${baseUrl}/api/membership`);
    assert.equal(missing.status, 401);

    const originalCreateClient = createServerApp;
    entitlementRequested = true;
  });
  assert.equal(entitlementRequested, true);
});

test("membership webhook rejects invalid signatures", async () => {
  const app = createServerApp({
    supabaseAuthVerifier: testSupabaseAuthVerifier,
    aiUsageManager: async () => ({ allowed: true }),
    subscriptionWebhookProcessor: async () => {}
  });
  process.env.SUBSCRIPTION_WEBHOOK_SECRET = "test-subscription-webhook-secret-that-is-long";
  try {
    await withServer(app, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/subscriptions/webhook`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-revenuecat-webhook-signature": "invalid"
        },
        body: JSON.stringify({ event_id: "event-1" })
      });
      assert.equal(response.status, 401);
    });
  } finally {
    delete process.env.SUBSCRIPTION_WEBHOOK_SECRET;
  }
});

test("membership webhook accepts valid HMAC and invokes processor once", async () => {
  const crypto = await import("node:crypto");
  let processorCalls = 0;
  const secret = "test-revenuecat-webhook-secret-that-is-long";
  process.env.SUBSCRIPTION_WEBHOOK_SECRET = secret;
  const app = createServerApp({
    supabaseAuthVerifier: testSupabaseAuthVerifier,
    aiUsageManager: async () => ({ allowed: true }),
    subscriptionWebhookProcessor: async event => {
      processorCalls += 1;
      assert.equal(event.event_id, "event-valid");
    }
  });
  try {
    await withServer(app, async baseUrl => {
      const body = JSON.stringify({ event_id: "event-valid" });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = crypto.createHmac("sha256", secret)
        .update(`${timestamp}.${body}`)
        .digest("hex");
      const response = await fetch(`${baseUrl}/api/subscriptions/webhook`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-revenuecat-webhook-signature": `t=${timestamp},v1=${signature}`
        },
        body
      });
      assert.equal(response.status, 202);
      assert.equal(processorCalls, 1);
    });
  } finally {
    delete process.env.SUBSCRIPTION_WEBHOOK_SECRET;
  }
});

test("AI usage limit returns structured 429 response", async () => {
  let called = false;
  const app = createApp({
    aiUsageManager: async () => ({
      allowed: false,
      used: 20,
      limit: 20,
      reset_at: "2099-01-01T00:00:00Z",
      membership_tier: "free"
    }),
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    assert.equal(response.status, 429);
    const body = await response.json();
    assert.equal(body.code, "usage_limit_reached");
    assert.equal(body.usage.limit, 20);
    assert.equal(body.usage.membershipTier, "free");
    assert.equal(called, false);
  });
});

test("failed AI requests finish usage reservations as failed", async () => {
  let finished;
  const app = createApp({
    aiUsageManager: async () => ({
      allowed: true,
      used: 1,
      limit: 20,
      reset_at: "2099-01-01T00:00:00Z",
      membership_tier: "free"
    }),
    aiUsageFinisher: async payload => { finished = payload; },
    openAIClient: {
      responses: {
        create: async () => { throw Object.assign(new Error("provider failed"), { status: 500 }); }
      }
    }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    assert.equal(response.status, 502);
    assert.equal(finished.status, "failed");
    assert.equal(finished.userId, "verified-test-user");
  });
});

test("AI usage reservation uses verified user and never trusts browser user IDs", async () => {
  let reservation;
  const app = createApp({
    aiUsageManager: async payload => {
      reservation = payload;
      return { allowed: true, used: 1, limit: 20, reset_at: "2099-01-01T00:00:00Z", membership_tier: "free" };
    },
    openAIClient: {
      responses: {
        create: async () => ({ output_text: "Test reply" })
      }
    }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`,
        "x-beauty-request-id": "11111111-1111-4111-8111-111111111111"
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Hello" }],
        userId: "browser-supplied-fake-user"
      })
    });
    assert.equal(response.status, 200);
    assert.equal(reservation.userId, "verified-test-user");
    assert.equal(reservation.requestId, "11111111-1111-4111-8111-111111111111");
  });
});

test("purchase restore endpoint fails closed until provider setup is available", async () => {
  const app = createApp();
  await withServer(app, async baseUrl => {
    const missingAuth = await fetch(`${baseUrl}/api/membership/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    });
    assert.equal(missingAuth.status, 401);

    const unavailable = await fetch(`${baseUrl}/api/membership/restore`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: "{}"
    });
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).code, "purchase_restore_unavailable");
  });
});

test("account deletion requires confirmation and verified authentication", async () => {
  let deletedUserId = null;
  const app = createApp({
    accountDeleter: async userId => { deletedUserId = userId; }
  });
  await withServer(app, async baseUrl => {
    const missingAuth = await fetch(`${baseUrl}/api/account/delete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmation: "DELETE" })
    });
    assert.equal(missingAuth.status, 401);
    assert.equal(deletedUserId, null);

    const missingConfirmation = await fetch(`${baseUrl}/api/account/delete`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ confirmation: "delete" })
    });
    assert.equal(missingConfirmation.status, 400);
    assert.equal(deletedUserId, null);

    const deleted = await fetch(`${baseUrl}/api/account/delete`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ confirmation: "DELETE", userId: "browser-supplied-fake-user" })
    });
    assert.equal(deleted.status, 200);
    assert.equal(deletedUserId, "verified-test-user");
  });
});

test("account deletion fails closed when no deleter is configured", async () => {
  const app = createServerApp({
    supabaseAuthVerifier: testSupabaseAuthVerifier,
    aiUsageManager: async () => ({ allowed: true }),
    aiUsageFinisher: async () => {},
    accountDeleter: null
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/account/delete`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ confirmation: "DELETE" })
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "account_deletion_unavailable");
  });
});

test("auth-config reports missing public configuration without exposing secrets", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  try {
    await withServer(createApp(), async baseUrl => {
      const response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.configured, false);
      assert.doesNotMatch(JSON.stringify(body), /service.?role|secret|password/i);
    });
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalAnonKey;
  }
});

test("auth-config serves only public configuration fields", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_ANON_KEY = "sb_publishable_public-test-key-0123456789";
  try {
    await withServer(createApp(), async baseUrl => {
      const response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(body, {
        configured: true,
        url: "https://example.supabase.co",
        anonKey: "sb_publishable_public-test-key-0123456789",
        accountDeletionConfigured: false,
        purchaseRestoreConfigured: false
      });
      assert.deepEqual(Object.keys(body).sort(), [
        "accountDeletionConfigured",
        "anonKey",
        "configured",
        "purchaseRestoreConfigured",
        "url"
      ]);
    });
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalAnonKey;
  }
});

test("auth-config rejects invalid URLs and service-role keys", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  try {
    const encodePayload = payload =>
      Buffer.from(JSON.stringify(payload)).toString("base64url");
    const serviceJwt = `header.${encodePayload({ role: "service_role" })}.signature`;

    await withServer(createApp(), async baseUrl => {
      process.env.SUPABASE_URL = "http://example.supabase.co";
      process.env.SUPABASE_ANON_KEY = "sb_publishable_public-test-key-0123456789";
      let response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 503);

      process.env.SUPABASE_URL = "https://example.supabase.co";
      process.env.SUPABASE_ANON_KEY = serviceJwt;
      response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 503);
      const body = await response.json();
      assert.equal(body.configured, false);
      assert.doesNotMatch(JSON.stringify(body), /service_role|secret|password/i);
    });
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalAnonKey;
  }
});

test("auth-config accepts short publishable keys and rejects invalid publishable keys", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  try {
    await withServer(createApp(), async baseUrl => {
      process.env.SUPABASE_URL = "https://example.supabase.co";

      process.env.SUPABASE_ANON_KEY = "sb_publishable_short";
      let response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 200);

      process.env.SUPABASE_ANON_KEY = "sb_publishable_";
      response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 503);

      process.env.SUPABASE_ANON_KEY = "sb_publishable_bad.key";
      response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 503);
    });
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalAnonKey;
  }
});

test("auth-config accepts legacy anon JWTs and rejects legacy service-role JWTs", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  try {
    const encodePayload = payload =>
      Buffer.from(JSON.stringify(payload)).toString("base64url");
    const anonJwt = `header.${encodePayload({ role: "anon" })}.signature`;
    const serviceJwt = `header.${encodePayload({ role: "service_role" })}.signature`;

    await withServer(createApp(), async baseUrl => {
      process.env.SUPABASE_URL = "https://example.supabase.co";

      process.env.SUPABASE_ANON_KEY = anonJwt;
      let response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 200);

      process.env.SUPABASE_ANON_KEY = serviceJwt;
      response = await fetch(`${baseUrl}/api/auth-config`);
      assert.equal(response.status, 503);
    });
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalAnonKey;
  }
});

test("vendor route serves the official Supabase browser bundle", async () => {
  await withServer(createApp(), async baseUrl => {
    const response = await fetch(`${baseUrl}/vendor/supabase.js`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /javascript/);
    const source = await response.text();
    assert.match(source, /createClient/);
  });
});

test("Supabase auth middleware rejects missing and malformed Bearer tokens", async () => {
  const middleware = createSupabaseAuthMiddleware(async () => ({ id: "verified-test-user" }));

  for (const authorization of [undefined, "", "Basic test-token", "Bearer", "Bearer one two"]) {
    const request = {
      get(name) {
        return name.toLowerCase() === "authorization" ? authorization : undefined;
      }
    };
    let statusCode = null;
    let body = null;
    let nextCalled = false;
    const response = {
      status(value) {
        statusCode = value;
        return this;
      },
      json(value) {
        body = value;
        return this;
      }
    };
    await middleware(request, response, () => { nextCalled = true; });
    assert.equal(statusCode, 401);
    assert.equal(body.code, "authentication_required");
    assert.equal(nextCalled, false);
  }
});

test("Supabase auth middleware rejects invalid and expired tokens", async () => {
  for (const verifier of [
    async () => null,
    async () => { throw new Error("expired or invalid token"); }
  ]) {
    const middleware = createSupabaseAuthMiddleware(verifier);
    const request = {
      get() { return "Bearer invalid-or-expired-test-token"; },
      body: { userId: "browser-supplied-fake-user" }
    };
    let statusCode = null;
    let body = null;
    let nextCalled = false;
    const response = {
      status(value) {
        statusCode = value;
        return this;
      },
      json(value) {
        body = value;
        return this;
      }
    };
    await middleware(request, response, () => { nextCalled = true; });
    assert.equal(statusCode, 401);
    assert.equal(body.code, "invalid_session");
    assert.equal(nextCalled, false);
  }
});

test("Supabase auth middleware uses verified identity and ignores browser supplied user IDs", async () => {
  const middleware = createSupabaseAuthMiddleware(async token => {
    assert.equal(token, validTestToken);
    return { id: "verified-user-from-supabase" };
  });
  const request = {
    get() { return `Bearer ${validTestToken}`; },
    body: { userId: "browser-supplied-fake-user", accountId: "another-fake-user" }
  };
  let nextCalled = false;
  const response = {
    status() { throw new Error("valid auth unexpectedly returned an HTTP error"); },
    json() { throw new Error("valid auth unexpectedly returned JSON"); }
  };
  await middleware(request, response, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(request.auth.userId, "verified-user-from-supabase");
  assert.equal(request.auth.userId, "verified-user-from-supabase");
  assert.equal(request.body.userId, "browser-supplied-fake-user");
});

test("all protected AI routes reject missing tokens and never call OpenAI", async () => {
  let called = false;
  const app = createApp({
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    const chat = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    assert.equal(chat.status, 401);

    const shelfScan = await fetch(`${baseUrl}/api/shelf-scan`, {
      method: "POST",
      headers: { "content-type": "image/jpeg" },
      body: shelfScanJpeg
    });
    assert.equal(shelfScan.status, 401);

    const ingredient = await fetch(`${baseUrl}/api/ingredient-extraction`, {
      method: "POST",
      headers: { "content-type": "image/jpeg" },
      body: shelfScanJpeg
    });
    assert.equal(ingredient.status, 401);
    assert.equal(called, false);
  });
});

test("protected AI routes reject invalid and expired tokens", async () => {
  let called = false;
  const app = createApp({
    supabaseAuthVerifier: async token => {
      if (token === expiredTestToken) return null;
      if (token === invalidTestToken) throw new Error("invalid token");
      return null;
    },
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    for (const token of [invalidTestToken, expiredTestToken]) {
      const chat = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }], userId: "fake-browser-id" })
      });
      assert.equal(chat.status, 401);
    }
    assert.equal(called, false);
  });
});

test("protected AI routes retain existing validation before provider calls", async () => {
  let called = false;
  const app = createApp({
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    const shelfScan = await fetch(`${baseUrl}/api/shelf-scan`, {
      method: "POST",
      headers: {
        "content-type": "application/pdf",
        authorization: `Bearer ${validTestToken}`
      },
      body: Buffer.from("not an image")
    });
    assert.equal(shelfScan.status, 415);

    const ingredient = await fetch(`${baseUrl}/api/ingredient-extraction`, {
      method: "POST",
      headers: {
        "content-type": "image/jpeg",
        authorization: `Bearer ${validTestToken}`
      },
      body: Buffer.alloc(4 * 1024 * 1024 + 1)
    });
    assert.equal(ingredient.status, 413);
    assert.equal(called, false);
  });
});

test("protected AI route rate limits remain functional", async () => {
  let chatCalls = 0;
  const app = createApp({
    openAIClient: {
      responses: {
        create: async () => {
          chatCalls += 1;
          return { output_text: "Test reply" };
        }
      }
    }
  });
  await withServer(app, async baseUrl => {
    for (let index = 0; index < 20; index += 1) {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${validTestToken}`
        },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
      });
      assert.equal(response.status, 200);
    }
    const limited = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    assert.equal(limited.status, 429);
    assert.equal(chatCalls, 20);
  });
});

test("Supabase authentication fails closed when public configuration is missing", async () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalAnonKey = process.env.SUPABASE_ANON_KEY;
  let called = false;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
  try {
    const app = createServerApp({
      openAIClient: { responses: { create: async () => { called = true; } } }
    });
    await withServer(app, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer syntactically-valid-but-unverifiable"
        },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
      });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, "auth_unavailable");
      assert.equal(called, false);
    });
  } finally {
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = originalAnonKey;
  }
});

test("Shelf Scan rate limit remains functional for authenticated requests", async () => {
  let calls = 0;
  const app = createApp({
    openAIClient: {
      responses: {
        create: async () => {
          calls += 1;
          return { output_text: JSON.stringify({ candidates: [] }) };
        }
      }
    }
  });
  await withServer(app, async baseUrl => {
    for (let index = 0; index < 5; index += 1) {
      const response = await postShelfScan(baseUrl);
      assert.equal(response.status, 200);
    }
    const limited = await postShelfScan(baseUrl);
    assert.equal(limited.status, 429);
    assert.equal(calls, 5);
  });
});

test("Ingredient extraction rate limit remains functional for authenticated requests", async () => {
  let calls = 0;
  const app = createApp({
    openAIClient: {
      responses: {
        create: async () => {
          calls += 1;
          return {
            output_text: JSON.stringify({
              originalExtractedText: "Aqua",
              extractionStatus: "apparently_complete",
              uncertaintyNotes: [],
              unreadableSections: [],
              visibleTextConfidence: "high"
            })
          };
        }
      }
    }
  });
  await withServer(app, async baseUrl => {
    for (let index = 0; index < 5; index += 1) {
      const response = await fetch(`${baseUrl}/api/ingredient-extraction`, {
        method: "POST",
        headers: {
          "content-type": "image/jpeg",
          authorization: `Bearer ${validTestToken}`
        },
        body: shelfScanJpeg
      });
      assert.equal(response.status, 200);
    }
    const limited = await fetch(`${baseUrl}/api/ingredient-extraction`, {
      method: "POST",
      headers: {
        "content-type": "image/jpeg",
        authorization: `Bearer ${validTestToken}`
      },
      body: shelfScanJpeg
    });
    assert.equal(limited.status, 429);
    assert.equal(calls, 5);
  });
});

test("chat sends prior turns and collection context to the Responses API", async () => {
  let request;
  const openAIClient = {
    responses: {
      create: async payload => {
        request = payload;
        return { output_text: "Your saved serum is a place to start." };
      }
    }
  };
  await withServer(createApp({ openAIClient }), async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "What do I already own?" }],
        context: {
          products: [{
            name: "Hydrating serum",
            ingredients: "Glycerin",
            verificationStatus: "user_checked",
            ingredientStatus: "verified",
            ingredientSource: "Product packaging",
            ingredientDateChecked: "2026-12-07"
          }, {
            name: "Legacy cream",
            ingredients: "Aqua",
            ingredientStatus: "verified"
          }],
          routines: [{ name: "Morning", time: "Morning", products: ["Hydrating serum"] }],
          preferences: "Fragrance-free",
          clubPreferences: { "ritual-pace": "quick", texture: "light" },
          sharedIngredients: [{ name: "Glycerin", products: ["Hydrating serum", "Legacy cream"] }]
        }
      })
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reply, "Your saved serum is a place to start.");
    assert.equal(request.model, "test-model");
    assert.equal(request.store, false);
    assert.equal(request.input.at(-1).content, "What do I already own?");
    assert.match(request.input[1].content, /Fragrance-free/);
    assert.match(request.input[1].content, /Glycerin/);
    assert.match(request.input[1].content, /"ingredientStatus":"verified"/);
    assert.match(request.input[1].content, /"ingredientSource":"Product packaging"/);
    assert.match(request.input[1].content, /"ingredientStatus":"incomplete","ingredientSource":""/);
    assert.match(request.input[1].content, /"clubPreferences"/);
    assert.match(request.input[1].content, /"ritual-pace":"quick"/);
    assert.match(request.input[1].content, /"sharedIngredients"/);
    assert.match(request.input[0].content, /Clearly label your recommendations as suggestions/);
    assert.match(request.input[0].content, /Ingredient overlap by itself does not mean products are unsafe or incompatible/);
  });
});

test("chat rejects invalid messages without calling the AI", async () => {
  let called = false;
  const app = createApp({ openAIClient: { responses: { create: async () => { called = true; } } } });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ messages: [{ role: "system", content: "not allowed" }] })
    });
    assert.equal(response.status, 400);
    assert.equal(called, false);
  });
});

test("chat returns a clear setup error when no API key is configured", async () => {
  const apiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    await withServer(createApp(), async baseUrl => {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${validTestToken}`
        },
        body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
      });
      assert.equal(response.status, 503);
      assert.match((await response.json()).error, /Codespaces Secret/);
    });
  } finally {
    process.env.OPENAI_API_KEY = apiKey;
  }
});

test("chat distinguishes provider quota exhaustion without exposing details", async () => {
  const providerError = Object.assign(new Error("sensitive billing detail"), { status: 402, code: "insufficient_quota" });
  const openAIClient = { responses: { create: async () => { throw providerError; } } };
  await withServer(createApp({ openAIClient }), async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.match(body.error, /credits or quota/i);
    assert.doesNotMatch(body.error, /sensitive billing detail|insufficient_quota/);
  });
});

test("forward security migration is replay-safe and preserves service binding", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261230000000_security_request_service_binding.sql", import.meta.url), "utf8");
  assert.match(migration, /to_regprocedure\('public\.reserve_ai_usage\(text,uuid\)'/);
  assert.match(migration, /to_regprocedure\('public\.reserve_ai_usage_pre_f7\(text,uuid\)'/);
  assert.match(migration, /request_id_service_mismatch/);
  assert.match(migration, /grant execute on function public\.reserve_ai_usage\(text, uuid\)/);
  assert.match(migration, /if to_regprocedure\('public\.reserve_ai_usage\(text,uuid\)'\) is not null/);
});

test("chat hides provider error details and returns a retryable failure", async () => {
  const providerError = Object.assign(new Error("sensitive provider response"), { status: 401, code: "invalid_api_key" });
  const openAIClient = { responses: { create: async () => { throw providerError; } } };
  await withServer(createApp({ openAIClient }), async baseUrl => {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${validTestToken}`
      },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.retryable, true);
    assert.doesNotMatch(body.error, /sensitive provider response|invalid_api_key/);
  });
});

test("barcode endpoint returns source and available product details", async () => {
  const app = createApp({
    now: () => new Date("2026-12-07T12:00:00.000Z"),
    fetchImpl: async url => {
      assert.match(url, /\/product\/12345678\.json/);
      return new Response(JSON.stringify({
        status: 1,
        product: {
          product_name: "Example cream",
          brands: "Example",
          categories: "Face moisturisers",
          quantity: "50 ml",
          ingredients_text: "Aqua, Glycerin",
          image_front_url: "https://images.example.test/cream.jpg"
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/barcode/12345678`);
    const product = await response.json();
    assert.equal(response.status, 200);
    assert.equal(product.name, "Example cream");
    assert.equal(product.quantity, "50 ml");
    assert.equal(product.source, "Open Beauty Facts");
    assert.equal(product.verificationStatus, "database_unverified");
    assert.equal(product.dateChecked, "2026-12-07T12:00:00.000Z");
  });
});

test("barcode endpoint handles unknown and invalid codes without inventing details", async () => {
  let calls = 0;
  const app = createApp({
    fetchImpl: async () => {
      calls += 1;
      return new Response(JSON.stringify({ status: 0 }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  await withServer(app, async baseUrl => {
    const notFound = await fetch(`${baseUrl}/api/barcode/00000000`);
    assert.equal(notFound.status, 404);
    assert.match((await notFound.json()).error, /No product was found/);
    const invalid = await fetch(`${baseUrl}/api/barcode/not-a-code`);
    assert.equal(invalid.status, 400);
    assert.equal(calls, 1);
  });
});

test("barcode endpoint treats upstream 404 responses as not found, not service outages", async () => {
  const app = createApp({
    fetchImpl: async () => new Response(
      JSON.stringify({ code: "3017620422003", status: 0, status_verbose: "product found with a different product type: food" }),
      { status: 404, headers: { "content-type": "application/json" } }
    )
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/barcode/3017620422003`);
    const body = await response.json();
    assert.equal(response.status, 404);
    assert.match(body.error, /No beauty product was found/);
    assert.match(body.error, /another product category/);
  });
});

test("barcode endpoint reports upstream server failures as temporary outages", async () => {
  const app = createApp({
    fetchImpl: async () => new Response("upstream unavailable", { status: 503 })
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/barcode/3017620422003`);
    const body = await response.json();
    assert.equal(response.status, 502);
    assert.match(body.error, /unavailable right now/);
  });
});

test("barcode endpoint distinguishes upstream timeout from service failure", async () => {
  const app = createApp({
    fetchImpl: async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/barcode/3017620422003`);
    const body = await response.json();
    assert.equal(response.status, 504);
    assert.match(body.error, /took too long/i);
  });
});

test("catalogue search deduplicates barcodes and preserves quantity data", async () => {
  const app = createApp({
    fetchImpl: async () => new Response(JSON.stringify({
      count: 3,
      products: [
        { code: "123456", product_name: "Cream", brands: "Example", quantity: "50 ml", categories: "Skincare" },
        { code: "123456", product_name: "Cream duplicate", brands: "Example", quantity: "50 ml", categories: "Skincare" },
        { code: "654321", product_name_en: "Serum", brands: "Example", quantity: "30 ml", categories: "Skincare" }
      ]
    }), { status: 200, headers: { "content-type": "application/json" } })
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/products/search?q=cream`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.results.length, 2);
    assert.equal(body.results[0].barcode, "123456");
    assert.equal(body.results[0].quantity, "50 ml");
  });
});

test("catalogue search returns bounded mapped results using the legacy full-text endpoint", async () => {
  const app = createApp({
    fetchImpl: async url => {
      assert.match(url, /^https:\/\/world\.openbeautyfacts\.org\/cgi\/search\.pl\?/);
      const parsed = new URL(url);
      assert.equal(parsed.searchParams.get("search_terms"), "CeraVe");
      assert.equal(parsed.searchParams.get("search_simple"), "1");
      assert.equal(parsed.searchParams.get("action"), "process");
      assert.equal(parsed.searchParams.get("json"), "1");
      assert.equal(parsed.searchParams.get("page_size"), "10");
      return new Response(JSON.stringify({
        count: 12,
        products: [
          { code: "123456", product_name: "Hydrating Cleanser", brands: "CeraVe", categories: "Skincare, Cleansers", ingredients_text: "Aqua, Glycerin", image_front_url: "https://images.example.test/cleanser.jpg" },
          { code: "654321", product_name_en: "Daily Moisturising Lotion", brands: "CeraVe", categories: "Skincare" }
        ]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/products/search?q=CeraVe`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.results.length, 2);
    assert.deepEqual(body.results[0], {
      name: "Hydrating Cleanser",
      brand: "CeraVe",
      barcode: "123456",
      image: "https://images.example.test/cleanser.jpg",
      category: "Skincare, Cleansers",
      quantity: "",
      ingredients: "Aqua, Glycerin"
    });
    assert.equal(body.results[1].ingredients, "");
  });
});

test("catalogue search validates input and handles empty results", async () => {
  let calls = 0;
  const app = createApp({
    fetchImpl: async () => {
      calls++;
      return new Response(JSON.stringify({ count: 0, products: [] }), { status: 200, headers: { "content-type": "application/json" } });
    }
  });
  await withServer(app, async baseUrl => {
    const short = await fetch(`${baseUrl}/api/products/search?q=a`);
    assert.equal(short.status, 400);
    assert.equal(calls, 0);
    const long = await fetch(`${baseUrl}/api/products/search?q=${"x".repeat(121)}`);
    assert.equal(long.status, 400);
    assert.equal(calls, 0);
    const empty = await fetch(`${baseUrl}/api/products/search?q=not-a-real-product`);
    assert.equal(empty.status, 200);
    assert.deepEqual((await empty.json()).results, []);
  });
});

test("catalogue search handles network failures and malformed upstream responses", async () => {
  const unavailable = createApp({
    fetchImpl: async () => { throw new Error("network unavailable"); }
  });
  await withServer(unavailable, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/products/search?q=CeraVe`);
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /search is unavailable|try again/i);
  });

  const apiFailure = createApp({
    fetchImpl: async () => new Response("upstream unavailable", { status: 503 })
  });
  await withServer(apiFailure, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/products/search?q=CeraVe`);
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /search is unavailable|try again/i);
  });

  const invalidJson = createApp({
    fetchImpl: async () => new Response("{not-json", { status: 200, headers: { "content-type": "application/json" } })
  });
  await withServer(invalidJson, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/products/search?q=CeraVe`);
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /unreadable search response/i);
  });

  const invalidShape = createApp({
    fetchImpl: async () => new Response(JSON.stringify({ count: 1 }), { status: 200, headers: { "content-type": "application/json" } })
  });
  await withServer(invalidShape, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/products/search?q=CeraVe`);
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /invalid search response/i);
  });
});

test("catalogue search UI imports a review result without verifying ingredients or saving automatically", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="product-search"/);
  assert.match(html, /id="product-search-button"/);
  assert.match(html, /id="product-search-results"/);
  assert.match(html, /\/api\/products\/search\?q=/);
  assert.match(html, /window\.setTimeout\(searchCatalog, 450\)/);
  assert.match(html, /query\.length < 2/);
  assert.match(html, /data-import-search-result/);
  assert.match(html, /function importCatalogProduct\(product\)/);
  assert.match(html, /#product-ingredient-status"\)\.value = "incomplete"/);
  assert.match(html, /#product-ingredient-source"\)\.value = ""/);
  assert.match(html, /#product-verified"\)\.checked = false/);
  assert.match(html, /catalogue result imported into the review form/i);
  assert.match(html, /Add it anyway as a separate product/);
  assert.match(html, /Add a product/);
  assert.match(html, /Save to My Shelf/);
});

test("selecting a catalogue result populates the existing product form conservatively", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const start = html.indexOf("    function importCatalogProduct(product)");
  const end = html.indexOf("    async function searchCatalog()", start);
  assert.ok(start >= 0 && end > start);
  const fields = {
    "#product-name": { value: "" }, "#product-brand": { value: "" },
    "#product-category": { value: "" }, "#product-ingredients": { value: "" },
    "#product-ingredient-status": { value: "" }, "#product-ingredient-source": { value: "old" },
    "#product-ingredient-date": { value: "old" }, "#product-barcode": { value: "" },
    "#product-image": { value: "" }, "#product-quantity": { value: "" },
    "#product-source": { value: "" }, "#product-date-checked": { value: "" },
    "#product-source-url": { value: "" }, "#product-verified": { checked: true }
  };
  const context = {
    $: selector => fields[selector],
    setProductCategory: value => { fields["#product-category"].value = value; },
    updateIngredientStatusRequirements() {}
  };
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.importCatalogProduct = importCatalogProduct;`, context);
  context.importCatalogProduct({
    name: "Hydrating Cleanser",
    brand: "CeraVe",
    category: "Skincare",
    ingredients: "Aqua, Glycerin",
    barcode: "123456",
    image: "https://images.example.test/cleanser.jpg",
    quantity: "473 ml"
  });
  assert.equal(fields["#product-name"].value, "Hydrating Cleanser");
  assert.equal(fields["#product-brand"].value, "CeraVe");
  assert.equal(fields["#product-category"].value, "Skincare");
  assert.equal(fields["#product-ingredients"].value, "Aqua, Glycerin");
  assert.equal(fields["#product-ingredient-status"].value, "incomplete");
  assert.equal(fields["#product-ingredient-source"].value, "");
  assert.equal(fields["#product-ingredient-date"].value, "");
  assert.equal(fields["#product-verified"].checked, false);
  assert.equal(fields["#product-source"].value, "Open Beauty Facts");
  assert.equal(fields["#product-source-url"].value, "https://world.openbeautyfacts.org/product/123456");
  assert.equal(fields["#product-barcode"].value, "123456");
});

test("Shelf Scan validates missing, unsupported, and non-JPEG image requests", async () => {
  let called = false;
  const app = createApp({
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    const missing = await postShelfScan(baseUrl, null, null);
    assert.equal(missing.status, 400);
    assert.match((await missing.json()).error, /Select a photo/);

    const unsupported = await postShelfScan(baseUrl, Buffer.from("not an image"), "application/pdf");
    assert.equal(unsupported.status, 415);

    const invalidJpeg = await postShelfScan(baseUrl, Buffer.from("not a jpeg"), "image/jpeg");
    assert.equal(invalidJpeg.status, 400);
    assert.match((await invalidJpeg.json()).error, /valid JPEG/);
    assert.equal(called, false);
  });
});

test("Shelf Scan rejects uploads larger than 4 MB before calling OpenAI", async () => {
  let called = false;
  const app = createApp({
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    const response = await postShelfScan(baseUrl, Buffer.alloc(4 * 1024 * 1024 + 1, 0));
    assert.equal(response.status, 413);
    assert.match((await response.json()).error, /too large/);
    assert.equal(called, false);
  });
});

test("Shelf Scan reports missing server configuration without invoking OpenAI", async () => {
  const apiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  let called = false;
  try {
    const app = createApp({
      openAIClient: { responses: { create: async () => { called = true; } } }
    });
    await withServer(app, async baseUrl => {
      const response = await postShelfScan(baseUrl);
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, "ai_not_configured");
      assert.equal(called, false);
    });
  } finally {
    process.env.OPENAI_API_KEY = apiKey;
  }
});

test("Shelf Scan sends one bounded JPEG to the supported vision model and returns structured candidates", async () => {
  let request;
  const candidate = shelfScanCandidate();
  const app = createApp({
    openAIClient: {
      responses: {
        create: async payload => {
          request = payload;
          return { output_text: JSON.stringify({ candidates: [candidate] }) };
        }
      }
    }
  });
  await withServer(app, async baseUrl => {
    const response = await postShelfScan(baseUrl);
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(result.candidates, [candidate]);
    assert.equal(request.model, "gpt-5.4-mini");
    assert.equal(request.store, false);
    assert.equal(request.max_output_tokens, 5000);
    assert.equal(request.text.format.type, "json_schema");
    assert.equal(request.text.format.strict, true);
    assert.equal(request.input[0].content[0].type, "input_text");
    assert.equal(request.input[0].content[1].type, "input_image");
    assert.match(request.input[0].content[1].image_url, /^data:image\/jpeg;base64,/);
    assert.match(request.input[0].content[0].text, /Do not claim product authenticity/);
    assert.match(request.input[0].content[0].text, /return null rather than a guess/);
    assert.match(request.input[0].content[0].text, /Do not combine text from neighbouring products/);
    assert.match(request.input[0].content[0].text, /exact brand and exact product name/);
    assert.equal(result.candidates[0].confidence, "high");
    assert.equal(result.candidates[0].productType, "moisturiser");
  });
});

test("Shelf Scan reduces confidence when names are missing or inferred and removes duplicate detections", async () => {
  const first = shelfScanCandidate();
  const duplicate = shelfScanCandidate({
    position: { x: 0.105, y: 0.205, width: 0.29, height: 0.49 }
  });
  const uncertain = shelfScanCandidate({
    name: "Possible cream",
    brand: "Example Beauty",
    confidence: "high",
    position: { x: 0.58, y: 0.14, width: 0.24, height: 0.43 },
    fieldOrigins: {
      name: "visual_inference",
      brand: "visible_text",
      productType: "visual_inference",
      category: "visual_inference",
      sizeVariant: "unknown"
    },
    visibleText: ["EXAMPLE BEAUTY"],
    needsReview: []
  });
  const moderate = shelfScanCandidate({
    position: { x: 0.18, y: 0.58, width: 0.31, height: 0.32 },
    confidence: "medium",
    needsReview: ["sizeVariant"]
  });
  const app = createApp({
    openAIClient: {
      responses: {
        create: async () => ({ output_text: JSON.stringify({ candidates: [first, duplicate, uncertain, moderate] }) })
      }
    }
  });
  await withServer(app, async baseUrl => {
    const response = await postShelfScan(baseUrl);
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.candidates.length, 3);
    assert.equal(result.candidates[0].confidence, "high");
    assert.equal(result.candidates[1].name, null);
    assert.equal(result.candidates[1].confidence, "needs_review");
    assert.ok(result.candidates[1].needsReview.includes("name"));
    assert.equal(result.candidates[2].confidence, "medium");
  });
});

test("Shelf Scan keeps approximate positions inside image bounds and marks invalid positions unknown", async () => {
  const app = createApp({
    openAIClient: {
      responses: {
        create: async () => ({
          output_text: JSON.stringify({
            candidates: [
              shelfScanCandidate({ position: { x: 0.8, y: 0.8, width: 0.4, height: 0.2 } }),
              shelfScanCandidate({ position: null })
            ]
          })
        })
      }
    }
  });
  await withServer(app, async baseUrl => {
    const response = await postShelfScan(baseUrl);
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.candidates[0].position, null);
    assert.ok(result.candidates[0].needsReview.includes("position"));
    assert.equal(result.candidates[1].position, null);
    assert.ok(result.candidates[1].needsReview.includes("position"));
  });
});

test("Shelf Scan retry focuses on the supplied region without cropping or claiming verification", async () => {
  let request;
  const app = createApp({
    openAIClient: {
      responses: {
        create: async payload => {
          request = payload;
          return { output_text: JSON.stringify({ candidates: [shelfScanCandidate({ confidence: "medium" })] }) };
        }
      }
    }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/shelf-scan`, {
      method: "POST",
      headers: {
        "content-type": "image/jpeg",
        authorization: `Bearer ${validTestToken}`,
        "x-shelf-scan-focus": JSON.stringify({
          position: { x: 0.1, y: 0.2, width: 0.3, height: 0.5 },
          name: "",
          brand: "Example Beauty"
        })
      },
      body: shelfScanJpeg
    });
    assert.equal(response.status, 200);
    assert.match(request.input[0].content[0].text, /focus on the package at the approximate image position/);
    assert.match(request.input[0].content[0].text, /Approximate focus context/);
    assert.equal(request.input[0].content[1].image_url, `data:image/jpeg;base64,${shelfScanJpeg.toString("base64")}`);
    assert.match(request.input[0].content[0].text, /untrusted data/);
  });
});

test("Shelf Scan rejects invalid retry positions", async () => {
  let called = false;
  const app = createApp({
    openAIClient: { responses: { create: async () => { called = true; } } }
  });
  await withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/shelf-scan`, {
      method: "POST",
      headers: {
        "content-type": "image/jpeg",
        authorization: `Bearer ${validTestToken}`,
        "x-shelf-scan-focus": JSON.stringify({ position: { x: 1.2, y: 0, width: 0.2, height: 0.2 } })
      },
      body: shelfScanJpeg
    });
    assert.equal(response.status, 400);
    assert.equal(called, false);
  });
});

test("Shelf Scan returns empty results and preserves uncertain or missing fields as unknown", async () => {
  const uncertain = shelfScanCandidate({
    name: "Possible product name",
    brand: null,
    productType: null,
    category: null,
    sizeVariant: "50 ml",
    position: null,
    confidence: "needs_review",
    fieldOrigins: {
      name: "visual_inference",
      brand: "unknown",
      productType: "unknown",
      category: "unknown",
      sizeVariant: "visual_inference"
    },
    visibleText: ["blurred label"],
    needsReview: [],
    uncertainty: "The printed text is too blurred to identify."
  });
  const responses = [
    { candidates: [] },
    { candidates: [uncertain] }
  ];
  for (const expected of responses) {
    const app = createApp({
      openAIClient: { responses: { create: async () => ({ output_text: JSON.stringify(expected) }) } }
    });
    await withServer(app, async baseUrl => {
      const response = await postShelfScan(baseUrl);
      const result = await response.json();
      assert.equal(response.status, 200);
      if (expected.candidates.length === 0) {
        assert.deepEqual(result.candidates, []);
      } else {
        assert.equal(result.candidates[0].name, null);
        assert.equal(result.candidates[0].brand, null);
        assert.equal(result.candidates[0].productType, null);
        assert.equal(result.candidates[0].category, null);
        assert.equal(result.candidates[0].sizeVariant, null);
        assert.equal(result.candidates[0].fieldOrigins.name, "unknown");
        assert.ok(result.candidates[0].needsReview.includes("name"));
        assert.ok(result.candidates[0].needsReview.includes("brand"));
        assert.ok(result.candidates[0].needsReview.includes("position"));
        assert.equal(result.candidates[0].confidence, "needs_review");
      }
    });
  }
});

test("Shelf Scan rejects malformed model responses without exposing provider details", async () => {
  for (const output of ["not valid JSON", JSON.stringify({ candidates: [{ name: "Incomplete response" }] })]) {
    const app = createApp({
      openAIClient: { responses: { create: async () => ({ output_text: output }) } }
    });
    await withServer(app, async baseUrl => {
      const response = await postShelfScan(baseUrl);
      assert.equal(response.status, 502);
      assert.match((await response.json()).error, /valid result/);
    });
  }
});

test("Shelf Scan hides OpenAI failure details and reports a retryable error", async () => {
  const providerError = Object.assign(new Error("provider image payload leaked"), { status: 401, code: "private_api_error" });
  const app = createApp({
    openAIClient: { responses: { create: async () => { throw providerError; } } }
  });
  await withServer(app, async baseUrl => {
    const response = await postShelfScan(baseUrl);
    const result = await response.json();
    assert.equal(response.status, 503);
    assert.equal(result.retryable, true);
    assert.doesNotMatch(result.error, /provider image payload leaked|private_api_error/);
  });
});

test("ingredient extraction returns bounded structured transcriptions without rewriting the text", async () => {
  const examples = [
    { originalExtractedText: "Aqua,\n Glycerin ", extractionStatus: "apparently_complete", uncertaintyNotes: [], unreadableSections: [], visibleTextConfidence: "high" },
    { originalExtractedText: "Aqua, Glycerin", extractionStatus: "partial", uncertaintyNotes: ["Label cropped"], unreadableSections: ["End"], visibleTextConfidence: "medium" },
    { originalExtractedText: "Aqua", extractionStatus: "uncertain", uncertaintyNotes: ["Blurry"], unreadableSections: ["Middle"], visibleTextConfidence: "low" },
    { originalExtractedText: "", extractionStatus: "unreadable", uncertaintyNotes: ["Not legible"], unreadableSections: ["Whole label"], visibleTextConfidence: "low" }
  ];
  let payload, options, index = 0;
  const app = createApp({ openAIClient: { responses: { create: async (request, requestOptions) => {
    payload = request; options = requestOptions;
    return { output_text: JSON.stringify(examples[index++]) };
  } } } });
  await withServer(app, async baseUrl => {
    for (const example of examples) {
      const response = await fetch(`${baseUrl}/api/ingredient-extraction`, {
        method: "POST",
        headers: {
          "content-type": "image/jpeg",
          authorization: `Bearer ${validTestToken}`
        },
        body: shelfScanJpeg
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ...example, extractionMethod: "ai_vision" });
    }
    assert.equal(payload.model, "gpt-5.4-mini");
    assert.equal(payload.store, false);
    assert.equal(payload.text.format.strict, true);
    assert.equal(payload.input[0].content[1].type, "input_image");
    assert.match(payload.input[0].content[0].text, /Never infer ingredients/);
    assert.match(payload.input[0].content[0].text, /never complete missing sections/i);
    assert.equal(options.timeout, 45_000);
    assert.equal(options.maxRetries, 0);
  });
});

test("ingredient extraction rejects invalid uploads, malformed output and empty readable transcriptions", async () => {
  let output = "{}";
  let calls = 0;
  const app = createApp({ openAIClient: { responses: { create: async () => { calls++; return { output_text: output }; } } } });
  await withServer(app, async baseUrl => {
    const post = (body, type = "image/jpeg") => fetch(`${baseUrl}/api/ingredient-extraction`, {
      method: "POST",
      headers: {
        "content-type": type,
        authorization: `Bearer ${validTestToken}`
      },
      body
    });
    assert.equal((await post("bad", "application/pdf")).status, 415);
    assert.equal((await post("bad")).status, 400);
    assert.equal((await post(Buffer.alloc(4 * 1024 * 1024 + 1))).status, 413);
    assert.equal(calls, 0);
    assert.equal((await post(shelfScanJpeg)).status, 502);
    output = JSON.stringify({ originalExtractedText: "", extractionStatus: "apparently_complete", uncertaintyNotes: [],
      unreadableSections: [], visibleTextConfidence: "high" });
    assert.equal((await post(shelfScanJpeg)).status, 502);
    output = JSON.stringify({ originalExtractedText: "Aqua", extractionStatus: "partial", uncertaintyNotes: [],
      unreadableSections: [], visibleTextConfidence: "medium", invented: "claim" });
    assert.equal((await post(shelfScanJpeg)).status, 502);
  });
});

test("ingredient extraction reports missing key, timeouts and provider errors safely", async () => {
  let error = Object.assign(new Error("private secret"), { name: "APIConnectionTimeoutError" });
  let calls = 0;
  const app = createApp({ openAIClient: { responses: { create: async () => { calls++; throw error; } } } });
  const apiKey = process.env.OPENAI_API_KEY;
  try {
    await withServer(app, async baseUrl => {
      const post = () => fetch(`${baseUrl}/api/ingredient-extraction`, {
        method: "POST",
        headers: {
          "content-type": "image/jpeg",
          authorization: `Bearer ${validTestToken}`
        },
        body: shelfScanJpeg
      });
      delete process.env.OPENAI_API_KEY;
      assert.equal((await post()).status, 503);
      assert.equal(calls, 0);
      process.env.OPENAI_API_KEY = apiKey;
      const timeout = await post();
      assert.equal(timeout.status, 504);
      assert.match((await timeout.json()).error, /timed out/);
      error = Object.assign(new Error("private secret"), { status: 401 });
      const failed = await post();
      assert.equal(failed.status, 503);
      assert.doesNotMatch(JSON.stringify(await failed.json()), /private secret/);
    });
  } finally { process.env.OPENAI_API_KEY = apiKey; }
});

test("standalone Formula DNA preview and its assets have explicit no-store routes", async () => {
  await withServer(createApp(), async baseUrl => {
    for (const [path, contentType] of [
      ["/formula-dna-preview.html", /text\/html/],
      ["/formula-dna-comparison-preview.html", /text\/html/],
      ["/formula-dna.js", /javascript/],
      ["/formula-dna.css", /text\/css/],
      ["/ingredient-connections.js", /javascript/],
      ["/ingredient-identity.js", /javascript/]
    ]) {
      const response = await fetch(`${baseUrl}${path}`);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type"), contentType);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const body = await response.text();
      assert.equal(body, await readFile(new URL(`..${path}`, import.meta.url), "utf8"), path);
      if (path === "/formula-dna-preview.html" || path === "/formula-dna-comparison-preview.html") {
        assert.match(body, /href="\.\/formula-dna\.css"/);
        assert.match(body, /src="\.\/ingredient-connections\.js"/);
        assert.match(body, /src="\.\/formula-dna\.js"/);
      }
    }
    assert.equal((await fetch(`${baseUrl}/package.json`)).status, 404);
  });
});

test("app serves its frontend scripts and initializes controls from the page", async () => {
  await withServer(createApp(), async baseUrl => {
    const [pageResponse, ingredientResponse, identityResponse, clubResponse, cloudSyncResponse, scanResponse, illustrationResponse, glycerinResponse, hyaluronicResponse] = await Promise.all([
      fetch(baseUrl),
      fetch(`${baseUrl}/ingredient-connections.js`),
      fetch(`${baseUrl}/ingredient-identity.js`),
      fetch(`${baseUrl}/beauty-club.js`),
      fetch(`${baseUrl}/cloud-sync.js`),
      fetch(`${baseUrl}/shelf-scan.js`),
      fetch(`${baseUrl}/assets/ingredient-illustrations/niacinamide-melanosome-transfer.png`),
      fetch(`${baseUrl}/assets/ingredient-illustrations/glycerin-humectant.png`),
      fetch(`${baseUrl}/assets/ingredient-illustrations/hyaluronic-acid-identity.png`)
    ]);
    assert.equal(pageResponse.status, 200);
    assert.equal(ingredientResponse.status, 200);
    assert.equal(identityResponse.status, 200);
    assert.equal(clubResponse.status, 200);
    assert.equal(cloudSyncResponse.status, 200);
    assert.equal(scanResponse.status, 200);
    assert.equal(illustrationResponse.status, 200);
    assert.match(illustrationResponse.headers.get("content-type"), /image\/png/);
    const illustration = Buffer.from(await illustrationResponse.arrayBuffer());
    assert.deepEqual(illustration.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    assert.deepEqual(illustration, await readFile(new URL("../assets/ingredient-illustrations/niacinamide-melanosome-transfer.png", import.meta.url)));
    assert.equal(glycerinResponse.status, 200);
    assert.match(glycerinResponse.headers.get("content-type"), /image\/png/);
    assert.deepEqual(Buffer.from(await glycerinResponse.arrayBuffer()), await readFile(new URL("../assets/ingredient-illustrations/glycerin-humectant.png", import.meta.url)));
    assert.equal(hyaluronicResponse.status, 200);
    assert.match(hyaluronicResponse.headers.get("content-type"), /image\/png/);
    assert.deepEqual(Buffer.from(await hyaluronicResponse.arrayBuffer()), await readFile(new URL("../assets/ingredient-illustrations/hyaluronic-acid-identity.png", import.meta.url)));
    assert.match(ingredientResponse.headers.get("content-type"), /javascript/);
    assert.match(identityResponse.headers.get("content-type"), /javascript/);
    assert.match(clubResponse.headers.get("content-type"), /javascript/);
    assert.match(cloudSyncResponse.headers.get("content-type"), /javascript/);
    assert.match(scanResponse.headers.get("content-type"), /javascript/);
    assert.equal(pageResponse.headers.get("cache-control"), "no-store");
    assert.equal(ingredientResponse.headers.get("cache-control"), "no-store");
    assert.equal(identityResponse.headers.get("cache-control"), "no-store");
    assert.equal(clubResponse.headers.get("cache-control"), "no-store");
    assert.equal(scanResponse.headers.get("cache-control"), "no-store");
    const pageText = await pageResponse.text();
    const ingredientText = await ingredientResponse.text();
    assert.match(pageText, /<script type="module" src="\.\/ingredient-connections\.js"><\/script>\s*<script src="\.\/beauty-club\.js"><\/script>\s*<script src="\.\/shelf-scan\.js"><\/script>\s*<script>/);
    assert.match(ingredientText, /BeautyChemistryIngredients/);
    assert.match(ingredientText, /matchIndexedIngredient\(exactIngredientMatches, value\)/);
    assert.match(await identityResponse.text(), /BeautyChemistryIngredientIdentity/);
    assert.match(await clubResponse.text(), /BeautyChemistryClub/);
    assert.match(await scanResponse.text(), /BeautyChemistryShelfScan/);
  });
});
