import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

async function loadAuthModule(localStorage = null) {
  const source = await readFile(new URL("../auth.js", import.meta.url), "utf8");
  const context = {
    document: {
      readyState: "complete",
      getElementById() { return null; },
      addEventListener() {}
    },
    location: { origin: "https://example.test" }
  };
  if (localStorage) context.localStorage = localStorage;
  context.window = context;
  vm.runInNewContext(source, context);
  return context.BeautyChemistryAuth;
}

function elements() {
  const classes = new Set();
  return {
    dialog: { open: false, showModal() { this.open = true; }, close() { this.open = false; }, addEventListener() {} },
    openButton: { textContent: "", addEventListener() {} },
    closeButton: { addEventListener() {} },
    status: { textContent: "", classList: { toggle(_name, value) { if (value) classes.add("auth-status-signed-in"); else classes.delete("auth-status-signed-in"); } } },
    form: { hidden: false, addEventListener() {} },
    email: { value: "" },
    password: { value: "", autocomplete: "" },
    passwordConfirm: { value: "", hidden: true, closest: () => null },
    forgotPassword: { hidden: false, addEventListener() {} },
    deleteAccount: { addEventListener() {} },
    deleteConfirmCopy: { hidden: true },
    deleteConfirm: { hidden: true, addEventListener() {} },
    submit: { textContent: "", disabled: false, addEventListener() {} },
    loadingText: { textContent: "" },
    errorText: { textContent: "" },
    successText: { textContent: "" },
    signinMode: { disabled: false, classList: { toggle() {} }, addEventListener() {} },
    signupMode: { disabled: false, classList: { toggle() {} }, addEventListener() {} },
    signedIn: { hidden: true },
    signedInEmail: { textContent: "" },
    membershipStatus: { textContent: "" },
    startTrial: { hidden: true, addEventListener() {}, disabled: false },
    restorePurchases: { addEventListener() {}, disabled: false },
    signoutButton: { addEventListener() {} },
    dialogTitle: { textContent: "" },
    dialogCopy: { textContent: "" }
  };
}

test("password reset email sends a redirect to the current origin", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  ui.email.value = "person@example.com";
  let resetPayload;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {},
      async resetPasswordForEmail(email, payload) {
        resetPayload = { email, payload };
        return { error: null };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  controller.setMode("forgot");
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(resetPayload.email, "person@example.com");
  assert.equal(resetPayload.payload.redirectTo, "https://example.test/");
  assert.match(ui.successText.textContent, /reset instructions/i);
});

test("password recovery validates confirmation and updates the password", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let updatePayload;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: { user: { id: "recovery-user", email: "person@example.com" } } }, error: null }; },
      onAuthStateChange() {},
      async updateUser(payload) {
        updatePayload = payload;
        return { error: null };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  controller.setMode("update");
  ui.password.value = "short";
  ui.passwordConfirm.value = "short";
  await controller.submitAuth({ preventDefault() {} });
  assert.match(ui.errorText.textContent, /at least 8/i);

  ui.password.value = "Strong123";
  ui.passwordConfirm.value = "Different123";
  await controller.submitAuth({ preventDefault() {} });
  assert.match(ui.errorText.textContent, /do not match/i);

  ui.passwordConfirm.value = "Strong123";
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(updatePayload.password, "Strong123");
  assert.match(ui.successText.textContent, /Password updated/i);
});

test("password recovery callback switches to password update mode", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let stateChange;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange(callback) { stateChange = callback; }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  stateChange("PASSWORD_RECOVERY", { user: { id: "recovery-user", email: "person@example.com" } });
  assert.equal(ui.dialogTitle.textContent, "Choose a new password");
  assert.equal(ui.passwordConfirm.hidden, false);
});

test("password recovery network and expired-session failures stay safe", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  ui.email.value = "person@example.com";
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {},
      async resetPasswordForEmail() { throw new Error("network unavailable"); }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  controller.setMode("forgot");
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(ui.errorText.textContent, "Authentication could not be completed.");

  ui.password.value = "Strong123";
  ui.passwordConfirm.value = "Strong123";
  supabase.auth.updateUser = async () => ({
    error: { message: "Session from recovery link is expired", status: 401 }
  });
  controller.setMode("update");
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(ui.errorText.textContent, "Authentication could not be completed.");
});

test("normalizeAuthError presents safe fallback text", async () => {
  const auth = await loadAuthModule();
  assert.equal(auth.normalizeAuthError(), "Authentication could not be completed.");
  assert.equal(auth.normalizeAuthError({ message: "Invalid login credentials" }), "Email or password was not accepted.");
});

test("auth module does not expose a global controller handle", async () => {
  const source = await readFile(new URL("../auth.js", import.meta.url), "utf8");
  const context = {
    document: {
      readyState: "complete",
      getElementById() { return null; },
      addEventListener() {}
    },
    location: { origin: "https://example.test" }
  };
  context.window = context;
  vm.runInNewContext(source, context);
  assert.equal(context.BeautyChemistryAuthController, undefined);
});

test("auth controller getAccessToken returns only the access token", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const supabase = {
    auth: {
      async getSession() {
        return {
          data: {
            session: {
              access_token: "access-test-token",
              refresh_token: "refresh-test-token",
              user: { id: "verified-test-user" }
            }
          },
          error: null
        };
      },
      onAuthStateChange() {}
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  assert.equal(await controller.getAccessToken(), "access-test-token");
});

test("auth controller getAccessToken handles missing sessions and retrieval errors", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const missingSupabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {}
    }
  };
  const missingController = auth.createAuthController({
    supabaseGlobal: { createClient: () => missingSupabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await missingController.configure();
  assert.equal(await missingController.getAccessToken(), null);

  const errorUi = elements();
  const errorSupabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: { message: "session unavailable" } }; },
      onAuthStateChange() {}
    }
  };
  const errorController = auth.createAuthController({
    supabaseGlobal: { createClient: () => errorSupabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: errorUi
  });
  await errorController.configure();
  assert.equal(await errorController.getAccessToken(), null);
});

test("authenticated fetch adds Bearer token and preserves headers", async () => {
  const auth = await loadAuthModule();
  let received;
  const authenticatedFetch = auth.createAuthenticatedFetch({
    getAccessToken: async () => "access-test-token",
    fetchImpl: async (url, options) => {
      received = { url, options };
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  });
  const response = await authenticatedFetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}"
  });
  assert.equal(response.status, 200);
  assert.equal(received.options.headers.authorization, "Bearer access-test-token");
  assert.equal(received.options.headers["content-type"], "application/json");
  assert.equal(received.options.body, "{}");
});

test("getAccessTokenState distinguishes signed-out, expired and unavailable sessions", async () => {
  const auth = await loadAuthModule();

  const signedOut = auth.createAuthController({
    supabaseGlobal: { createClient: () => ({
      auth: {
        async getSession() { return { data: { session: null }, error: null }; },
        onAuthStateChange() {}
      }
    }) },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: elements()
  });
  await signedOut.configure();
  assert.equal((await signedOut.getAccessTokenState()).status, "signed_out");

  const unavailable = auth.createAuthController({
    supabaseGlobal: { createClient: () => ({
      auth: {
        async getSession() { throw new Error("network unavailable"); },
        onAuthStateChange() {}
      }
    }) },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: elements()
  });
  await unavailable.configure();
  assert.equal((await unavailable.getAccessTokenState()).status, "auth_unavailable");

  const expired = auth.createAuthController({
    supabaseGlobal: { createClient: () => ({
      auth: {
        async getSession() {
          return {
            data: {
              session: {
                access_token: "expired-token",
                expires_at: 1
              }
            },
            error: null
          };
        },
        async refreshSession() {
          return { data: { session: null }, error: { message: "invalid refresh token" } };
        },
        onAuthStateChange() {}
      }
    }) },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: elements()
  });
  await expired.configure();
  assert.equal((await expired.getAccessTokenState()).status, "expired");

  const refreshed = auth.createAuthController({
    supabaseGlobal: { createClient: () => ({
      auth: {
        async getSession() {
          return {
            data: {
              session: {
                access_token: "expired-token",
                expires_at: 1
              }
            },
            error: null
          };
        },
        async refreshSession() {
          return {
            data: {
              session: {
                access_token: "refreshed-test-token",
                expires_at: 9999999999
              }
            },
            error: null
          };
        },
        onAuthStateChange() {}
      }
    }) },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: elements()
  });
  await refreshed.configure();
  const refreshedState = await refreshed.getAccessTokenState();
  assert.equal(refreshedState.status, "signed_in");
  assert.equal(refreshedState.accessToken, "refreshed-test-token");
});

test("authenticated fetch distinguishes signed-out, unavailable and network failures", async () => {
  const auth = await loadAuthModule();

  const signedOutFetch = auth.createAuthenticatedFetch({
    getAccessTokenState: async () => ({ status: "signed_out", accessToken: null })
  });
  await assert.rejects(
    () => signedOutFetch("/api/chat"),
    error => error.code === "authentication_required"
  );

  const unavailableFetch = auth.createAuthenticatedFetch({
    getAccessTokenState: async () => ({ status: "auth_unavailable", accessToken: null })
  });
  await assert.rejects(
    () => unavailableFetch("/api/chat"),
    error => error.code === "authentication_unavailable"
  );

  const networkFetch = auth.createAuthenticatedFetch({
    getAccessToken: async () => "access-test-token",
    fetchImpl: async () => { throw new Error("network unavailable"); }
  });
  await assert.rejects(
    () => networkFetch("/api/chat"),
    error => error.code === "authentication_network_error"
  );
});

test("authenticated fetch blocks signed-out requests and normalizes 401", async () => {
  const auth = await loadAuthModule();
  let calls = 0;
  const signedOutFetch = auth.createAuthenticatedFetch({
    getAccessToken: async () => null,
    fetchImpl: async () => { calls += 1; }
  });
  await assert.rejects(
    () => signedOutFetch("/api/chat", { method: "POST" }),
    error => error.code === "authentication_required"
  );
  assert.equal(calls, 0);

  const expiredFetch = auth.createAuthenticatedFetch({
    getAccessToken: async () => "expired-token",
    fetchImpl: async () => new Response(JSON.stringify({ error: "expired" }), { status: 401 })
  });
  await assert.rejects(
    () => expiredFetch("/api/chat", { method: "POST" }),
    error => error.code === "session_expired" && error.status === 401
  );
});

test("auth controller restores a persistent session", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let stateChange;
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: { user: { email: "person@example.com" } } }, error: null };
      },
      onAuthStateChange(callback) {
        stateChange = callback;
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200, headers: { "content-type": "application/json" } }),
    elements: ui
  });
  assert.equal(await controller.configure(), true);
  assert.equal(controller.sessionUser.email, "person@example.com");
  assert.equal(ui.status.textContent, "Signed in · person@example.com");
  assert.equal(ui.signedIn.hidden, false);
  assert.equal(ui.form.hidden, true);
  assert.equal(typeof stateChange, "function");
});

test("auth controller handles missing configuration", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const controller = auth.createAuthController({
    supabaseGlobal: null,
    fetchImpl: async () => new Response(JSON.stringify({
      configured: false,
      error: "Supabase authentication is not configured."
    }), { status: 503, headers: { "content-type": "application/json" } }),
    elements: ui
  });
  assert.equal(await controller.configure(), false);
  assert.match(ui.errorText.textContent, /not configured/);
  assert.equal(controller.sessionUser, null);
});

test("auth controller reports signup and login failures", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  ui.email.value = "person@example.com";
  ui.password.value = "secret-test-password";
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: null }, error: null };
      },
      onAuthStateChange() {},
      async signInWithPassword() {
        return { data: null, error: { message: "Invalid login credentials" } };
      },
      async signUp() {
        return { data: null, error: { message: "Signup unavailable" } };
      },
      async signOut() {
        return { error: null };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(ui.errorText.textContent, "Email or password was not accepted.");
  controller.setMode("signup");
  ui.password.value = "test-password";
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(ui.errorText.textContent, "Account signup is not available right now.");
});

test("auth signout clears the rendered signed-in user", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: { user: { email: "person@example.com" } } }, error: null };
      },
      onAuthStateChange() {},
      async signOut() {
        return { error: null };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  await controller.signOut();
  assert.equal(controller.sessionUser, null);
  assert.equal(ui.status.textContent, "Account · not signed in");
  assert.equal(ui.signedIn.hidden, true);
});

test("auth initial and open-dialog state is reconciled for signed-out and signed-in users", async () => {
  const auth = await loadAuthModule();

  const signedOutUi = elements();
  const signedOutController = auth.createAuthController({
    elements: signedOutUi
  });
  signedOutController.renderUser(null);
  signedOutController.setMode("signin");
  assert.equal(signedOutUi.status.textContent, "Account · not signed in");
  assert.equal(signedOutUi.openButton.textContent, "Sign in");
  assert.equal(signedOutUi.signedIn.hidden, true);
  assert.equal(signedOutUi.form.hidden, false);

  const signedInUi = elements();
  const signedInController = auth.createAuthController({
    elements: signedInUi
  });
  signedInController.renderUser({ email: "person@example.com" });
  assert.equal(signedInUi.status.textContent, "Signed in · person@example.com");
  assert.equal(signedInUi.openButton.textContent, "Account");
  assert.equal(signedInUi.signedIn.hidden, false);
  assert.equal(signedInUi.form.hidden, true);
});

test("auth login success restores session and clears password", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  ui.email.value = "person@example.com";
  ui.password.value = "test-password";
  let stateChange;
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: null }, error: null };
      },
      onAuthStateChange(callback) {
        stateChange = callback;
      },
      async signInWithPassword() {
        return {
          data: { session: { user: { email: "person@example.com" } }, user: null },
          error: null
        };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(controller.sessionUser.email, "person@example.com");
  assert.equal(ui.password.value, "");
  assert.equal(ui.dialog.open, false);
  assert.equal(typeof stateChange, "function");
});

test("auth signup success with confirmation stays signed out and clears password", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  ui.email.value = "person@example.com";
  ui.password.value = "test-password";
  let signupPayload;
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: null }, error: null };
      },
      onAuthStateChange() {},
      async signUp(payload) {
        signupPayload = payload;
        return { data: { session: null, user: { email: "person@example.com" } }, error: null };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  controller.setMode("signup");
  await controller.submitAuth({ preventDefault() {} });
  assert.equal(controller.sessionUser, null);
  assert.equal(ui.password.value, "");
  assert.match(ui.successText.textContent, /Check your email/i);
  assert.equal(signupPayload.options.emailRedirectTo, "https://example.test/");
});

test("auth session transition callback updates signed-in state", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let stateChange;
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: null }, error: null };
      },
      onAuthStateChange(callback) {
        stateChange = callback;
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  stateChange("SIGNED_IN", { user: { email: "person@example.com" } });
  assert.equal(controller.sessionUser.email, "person@example.com");
  stateChange("SIGNED_OUT", null);
  assert.equal(controller.sessionUser, null);
});

test("account capabilities hide unavailable account deletion and purchase restore", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  ui.deleteAccount.hidden = false;
  ui.restorePurchases.hidden = false;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {},
      async signOut() { return { error: null }; }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key",
      accountDeletionConfigured: false,
      purchaseRestoreConfigured: false
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  assert.equal(ui.deleteAccount.hidden, true);
  assert.equal(ui.restorePurchases.hidden, true);
});

test("restore purchases explains that store integration is unavailable", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: { access_token: "valid-test-token", user: { id: "user-1", email: "person@example.com" } } }, error: null };
      },
      onAuthStateChange() {},
      async signOut() { return { error: null }; }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async url => {
      if (url === "/api/auth-config") {
        return new Response(JSON.stringify({
          configured: true,
          url: "https://example.supabase.co",
          anonKey: "public-test-key"
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        error: "Purchase restoration is not configured.",
        code: "purchase_restore_unavailable"
      }), { status: 503 });
    },
    elements: ui
  });
  await controller.configure();
  await controller.restorePurchases();
  assert.match(ui.errorText.textContent, /not available yet/i);
  assert.doesNotMatch(ui.errorText.textContent, /authentication could not be completed/i);
});

test("clearing deleted account state removes account and general browser data", async () => {
  const values = new Map([
    ["beautyChemistryData", "private-data"],
    ["beautyChemistryProducts", "legacy-data"],
    ["beautyChemistryClub", "private-club"],
    ["beautyChemistryAccount:deleted-user:collection", "account-data"],
    ["beautyChemistryAccount:deleted-user:club", "account-club"],
    ["beautyChemistrySync:deleted-user:migration", "{}"],
    ["beautyChemistrySync:deleted-user:outbox", "[]"],
    ["beautyChemistrySync:other-user:migration", "{}"]
  ]);
  const storage = {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    removeItem(key) { values.delete(key); },
    setItem(key, value) { values.set(key, value); }
  };
  const auth = await loadAuthModule(storage);
  const ui = elements();
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {},
      async signOut() { return { error: null }; }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  controller.clearSessionState({ deletedUserId: "deleted-user" });
  assert.equal(values.has("beautyChemistryData"), false);
  assert.equal(values.has("beautyChemistryProducts"), false);
  assert.equal(values.has("beautyChemistryClub"), false);
  assert.equal(values.has("beautyChemistryAccount:deleted-user:collection"), false);
  assert.equal(values.has("beautyChemistryAccount:deleted-user:club"), false);
  assert.equal(values.has("beautyChemistrySync:deleted-user:migration"), false);
  assert.equal(values.has("beautyChemistrySync:deleted-user:outbox"), false);
  assert.equal(values.has("beautyChemistrySync:other-user:migration"), true);
});

test("auth signout is protected against repeated clicks", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let resolveSignOut;
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: { user: { email: "person@example.com" } } }, error: null };
      },
      onAuthStateChange() {},
      signOut() {
        return new Promise(resolve => {
          resolveSignOut = resolve;
        });
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  const first = controller.signOut();
  const second = controller.signOut();
  assert.equal(ui.signoutButton.disabled, true);
  resolveSignOut({ error: null });
  await Promise.all([first, second]);
  assert.equal(controller.sessionUser, null);
});

function profileSupabaseMock({ profileResult, beautyProfileResult, profileInsertResult, beautyProfileInsertResult, reselectProfileResult, reselectBeautyProfileResult }) {
  return {
    from(table) {
      return {
        select() {
          return {
            eq(_column, _value) {
              return {
                async maybeSingle() {
                  if (table === "profiles") return reselectProfileResult || profileResult;
                  if (table === "beauty_profiles") return reselectBeautyProfileResult || beautyProfileResult;
                  return { data: null, error: null };
                }
              };
            }
          };
        },
        insert(payload) {
          return {
            select() {
              return {
                async maybeSingle() {
                  if (table === "profiles") return profileInsertResult || { data: payload, error: null };
                  if (table === "beauty_profiles") return beautyProfileInsertResult || { data: { onboarding_completed: false, ...payload }, error: null };
                  return { data: null, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
}

test("profile bootstrap returns signed-out state without database calls", async () => {
  const auth = await loadAuthModule();
  let calls = 0;
  const supabase = {
    from() {
      calls += 1;
      throw new Error("Database should not be accessed");
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({ supabase, user: null });
  assert.equal(result.status, "signed_out");
  assert.equal(result.profile, null);
  assert.equal(result.beautyProfile, null);
  assert.equal(calls, 0);
});

test("profile bootstrap reads existing profile and beauty profile", async () => {
  const auth = await loadAuthModule();
  const profile = { id: "b8000000-0000-4000-8000-000000000001", display_name: "Existing" };
  const beautyProfile = { id: "b8000000-0000-4000-8000-000000000002", user_id: profile.id, onboarding_completed: true };
  const supabase = profileSupabaseMock({
    profileResult: { data: profile, error: null },
    beautyProfileResult: { data: beautyProfile, error: null }
  });
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: profile.id }
  });
  assert.equal(result.status, "ready");
  assert.equal(result.profile.id, profile.id);
  assert.equal(result.beautyProfile.id, beautyProfile.id);
  assert.equal(result.error, null);
});

test("profile bootstrap creates missing profile and beauty profile safely", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000003";
  let profilePayload;
  let beautyPayload;
  const supabase = {
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: null, error: null };
                }
              };
            }
          };
        },
        insert(payload) {
          if (table === "profiles") profilePayload = payload;
          if (table === "beauty_profiles") beautyPayload = payload;
          return {
            select() {
              return {
                async maybeSingle() {
                  if (table === "profiles") return { data: { id: userId, ...payload }, error: null };
                  if (table === "beauty_profiles") return { data: { user_id: userId, ...payload }, error: null };
                  return { data: null, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: userId }
  });
  assert.equal(result.status, "ready");
  assert.equal(profilePayload.id, userId);
  assert.equal(beautyPayload.onboarding_completed, false);
  assert.equal(result.profile.id, userId);
  assert.equal(result.beautyProfile.user_id, userId);
});

test("profile bootstrap duplicate insert re-fetches existing profile", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000004";
  const existing = { id: userId, display_name: "Existing profile" };
  let profileSelectCalls = 0;
  const supabase = {
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return {
              eq() {
                return {
                  async maybeSingle() {
                    profileSelectCalls += 1;
                    if (profileSelectCalls === 1) return { data: null, error: null };
                    return { data: existing, error: null };
                  }
                };
              }
            };
          },
          insert() {
            return {
              select() {
                return {
                  async maybeSingle() {
                    return { data: null, error: { code: "23505", message: "duplicate key" } };
                  }
                };
              }
            };
          }
        };
      }
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: userId }
  });
  assert.equal(result.status, "ready");
  assert.equal(result.profile.id, userId);
  assert.equal(result.profile.display_name, "Existing profile");
  assert.equal(profileSelectCalls, 2);
});

test("profile bootstrap returns error state for database failures", async () => {
  const auth = await loadAuthModule();
  const supabase = {
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: null, error: { code: "PGRST000", message: "database unavailable" } };
                }
              };
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: "b8000000-0000-4000-8000-000000000005" }
  });
  assert.equal(result.status, "error");
  assert.equal(result.profile, null);
  assert.equal(result.beautyProfile, null);
  assert.equal(result.error.message, "database unavailable");
});

test("account A bootstrap cannot overwrite account B profile state", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let resolveA;
  const accountA = "b8000000-0000-4000-8000-000000000010";
  const accountB = "b8000000-0000-4000-8000-000000000011";
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {}
    },
    from(table) {
      return {
        select() {
          return {
            eq(_column, userId) {
              return {
                async maybeSingle() {
                  if (table === "profiles" && userId === accountA) {
                    return await new Promise(resolve => { resolveA = resolve; });
                  }
                  if (table === "profiles") return { data: { id: accountB }, error: null };
                  return { data: { user_id: accountB, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();

  const bootstrapA = controller.bootstrapCurrentUser({ id: accountA });
  const bootstrapB = controller.bootstrapCurrentUser({ id: accountB });
  await bootstrapB;
  resolveA({ data: { id: accountA }, error: null });
  await bootstrapA;

  assert.equal(controller.profileBootstrapResult.profile.id, accountB);
  assert.equal(controller.profileBootstrapResult.beautyProfile.user_id, accountB);
  assert.equal(controller.profileBootstrapStatus, "ready");
});

test("sign-out invalidates an in-flight bootstrap", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let resolveProfile;
  const userId = "b8000000-0000-4000-8000-000000000012";
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {},
      async signOut() { return { error: null }; }
    },
    from(table) {
      return {
        select() {
          return {
            eq(_column, _value) {
              return {
                async maybeSingle() {
                  if (table === "profiles") {
                    return await new Promise(resolve => { resolveProfile = resolve; });
                  }
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  const pending = controller.bootstrapCurrentUser({ id: userId });
  await controller.signOut();
  resolveProfile({ data: { id: userId }, error: null });
  await pending;

  assert.equal(controller.sessionUser, null);
  assert.equal(controller.profileBootstrapStatus, "signed_out");
  assert.equal(controller.profileBootstrapResult, null);
});

test("stale finally does not clear a newer bootstrap promise", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let resolveA;
  let resolveBeautyB;
  let beautyBCalls = 0;
  const accountA = "b8000000-0000-4000-8000-000000000013";
  const accountB = "b8000000-0000-4000-8000-000000000014";
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {}
    },
    from(table) {
      return {
        select() {
          return {
            eq(_column, userId) {
              return {
                async maybeSingle() {
                  if (table === "profiles" && userId === accountA) {
                    return await new Promise(resolve => { resolveA = resolve; });
                  }
                  if (table === "profiles") return { data: { id: accountB }, error: null };
                  if (userId === accountA) {
                    return { data: { user_id: accountA, onboarding_completed: true }, error: null };
                  }
                  beautyBCalls += 1;
                  return await new Promise(resolve => { resolveBeautyB = resolve; });
                }
              };
            }
          };
        }
      };
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();

  const bootstrapA = controller.bootstrapCurrentUser({ id: accountA });
  const bootstrapB = controller.bootstrapCurrentUser({ id: accountB });
  resolveA({ data: { id: accountA }, error: null });
  await bootstrapA;
  const repeatedBootstrapB = controller.bootstrapCurrentUser({ id: accountB });
  assert.equal(beautyBCalls, 1);

  resolveBeautyB({ data: { user_id: accountB, onboarding_completed: true }, error: null });
  await Promise.all([bootstrapB, repeatedBootstrapB]);
});

test("duplicate beauty-profile insert re-fetches the existing record", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000015";
  let beautySelectCalls = 0;
  const existingBeautyProfile = { id: "b8000000-0000-4000-8000-000000000016", user_id: userId, onboarding_completed: true };
  const supabase = {
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return { eq() { return { async maybeSingle() { return { data: { id: userId }, error: null }; } }; } }
          }
        };
      }
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  beautySelectCalls += 1;
                  if (beautySelectCalls === 1) return { data: null, error: null };
                  return { data: existingBeautyProfile, error: null };
                }
              };
            }
          };
        },
        insert() {
          return {
            select() {
              return { async maybeSingle() { return { data: null, error: { code: "23505", message: "duplicate key" } }; } }
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({ supabase, user: { id: userId } });
  assert.equal(result.status, "ready");
  assert.equal(result.beautyProfile.id, existingBeautyProfile.id);
  assert.equal(beautySelectCalls, 2);
});

test("missing profile after insert is an error", async () => {
  const auth = await loadAuthModule();
  const supabase = {
    from(table) {
      return {
        select() {
          return { eq() { return { async maybeSingle() { return { data: null, error: null }; } }; } }
        },
        insert() {
          return { select() { return { async maybeSingle() { return { data: null, error: null }; } }; } }
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: "b8000000-0000-4000-8000-000000000017" }
  });
  assert.equal(result.status, "error");
  assert.equal(result.profile, null);
  assert.match(result.error.message, /profile record could not be created/i);
});

test("missing beauty profile after insert is an error", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000018";
  const supabase = {
    from(table) {
      if (table === "profiles") {
        return {
          select() { return { eq() { return { async maybeSingle() { return { data: { id: userId }, error: null }; } }; } } }
        };
      }
      return {
        select() { return { eq() { return { async maybeSingle() { return { data: null, error: null }; } }; } } },
        insert() { return { select() { return { async maybeSingle() { return { data: null, error: null }; } }; } } }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({ supabase, user: { id: userId } });
  assert.equal(result.status, "error");
  assert.equal(result.beautyProfile, null);
  assert.match(result.error.message, /beauty profile record could not be created/i);
});

test("missing row after duplicate recovery is an error", async () => {
  const auth = await loadAuthModule();
  const supabase = {
    from(table) {
      return {
        select() {
          return { eq() { return { async maybeSingle() { return { data: null, error: null }; } }; } }
        },
        insert() {
          return { select() { return { async maybeSingle() { return { data: null, error: { code: "23505", message: "duplicate key" } }; } }; } }
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: "b8000000-0000-4000-8000-000000000019" }
  });
  assert.equal(result.status, "error");
  assert.match(result.error.message, /profile record could not be created/i);
});

test("repeated same-user auth events deduplicate bootstrap", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const userId = "b8000000-0000-4000-8000-000000000020";
  let profileCalls = 0;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {}
    },
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") profileCalls += 1;
                  if (table === "profiles") return { data: { id: userId }, error: null };
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  await Promise.all([
    controller.bootstrapCurrentUser({ id: userId }),
    controller.bootstrapCurrentUser({ id: userId }),
    controller.bootstrapCurrentUser({ id: userId })
  ]);
  assert.equal(profileCalls, 1);
});

test("initial session restoration and login trigger profile bootstrap", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const userId = "b8000000-0000-4000-8000-000000000021";
  let profileCalls = 0;
  let stateChange;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: { user: { id: userId, email: "person@example.com" } } }, error: null }; },
      onAuthStateChange(callback) { stateChange = callback; },
      async signInWithPassword() {
        return { data: { session: { user: { id: userId, email: "person@example.com" } } }, error: null };
      }
    },
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") profileCalls += 1;
                  if (table === "profiles") return { data: { id: userId }, error: null };
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  ui.email.value = "person@example.com";
  ui.password.value = "test-password";
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  assert.equal(profileCalls, 1);
  assert.equal(typeof stateChange, "function");

  const loginUi = elements();
  loginUi.email.value = "person@example.com";
  loginUi.password.value = "test-password";
  let loginProfileCalls = 0;
  const loginSupabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {},
      async signInWithPassword() {
        return { data: { session: { user: { id: userId, email: "person@example.com" } } }, error: null };
      }
    },
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") loginProfileCalls += 1;
                  if (table === "profiles") return { data: { id: userId }, error: null };
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const loginController = auth.createAuthController({
    supabaseGlobal: { createClient: () => loginSupabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: loginUi
  });
  await loginController.configure();
  await loginController.submitAuth({ preventDefault() {} });
  assert.equal(loginProfileCalls, 1);
});

test("stale finally preserves the newer operation and profile result", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let resolveA;
  let resolveB;
  const accountA = "b8000000-0000-4000-8000-000000000022";
  const accountB = "b8000000-0000-4000-8000-000000000023";
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {}
    },
    from(table) {
      return {
        select() {
          return {
            eq(_column, userId) {
              return {
                async maybeSingle() {
                  if (table === "profiles" && userId === accountA) {
                    return await new Promise(resolve => { resolveA = resolve; });
                  }
                  if (table === "profiles") return { data: { id: accountB }, error: null };
                  if (userId === accountB) {
                    return await new Promise(resolve => { resolveB = resolve; });
                  }
                  return { data: { user_id: accountA, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();

  const operationA = controller.bootstrapCurrentUser({ id: accountA });
  const operationB = controller.bootstrapCurrentUser({ id: accountB });
  resolveA({ data: { id: accountA }, error: null });
  await operationA;
  assert.equal(controller.profileBootstrapStatus, "loading");

  resolveB({ data: { user_id: accountB, onboarding_completed: true }, error: null });
  await operationB;
  assert.equal(controller.profileBootstrapStatus, "ready");
  assert.equal(controller.profileBootstrapResult.profile.id, accountB);
  assert.equal(controller.profileBootstrapResult.beautyProfile.user_id, accountB);
});

test("duplicate beauty-profile recovery with no row is an error", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000024";
  let beautySelectCalls = 0;
  const supabase = {
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return { eq() { return { async maybeSingle() { return { data: { id: userId }, error: null }; } }; } }
          }
        };
      }
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  beautySelectCalls += 1;
                  return { data: null, error: null };
                }
              };
            }
          };
        },
        insert() {
          return {
            select() {
              return {
                async maybeSingle() {
                  return { data: null, error: { code: "23505", message: "duplicate key" } };
                }
              };
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: userId }
  });
  assert.equal(result.status, "error");
  assert.equal(result.beautyProfile, null);
  assert.equal(beautySelectCalls, 2);
  assert.match(result.error.message, /beauty profile record could not be created/i);
});

test("getSession error invalidates stale profile state", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const supabase = {
    auth: {
      async getSession() {
        return { data: { session: null }, error: { message: "session unavailable" } };
      },
      onAuthStateChange() {}
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.bootstrapCurrentUser({ id: "b8000000-0000-4000-8000-000000000025" });
  assert.equal(await controller.configure(), false);
  assert.equal(controller.sessionUser, null);
  assert.equal(controller.profileBootstrapStatus, "signed_out");
  assert.equal(controller.profileBootstrapResult, null);
  assert.match(ui.errorText.textContent, /saved session could not be restored/i);
});

test("getSession thrown network exception returns signed-out configuration error", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const supabase = {
    auth: {
      async getSession() {
        throw new Error("network unavailable");
      },
      onAuthStateChange() {}
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  assert.equal(await controller.configure(), false);
  assert.equal(controller.sessionUser, null);
  assert.equal(controller.profileBootstrapStatus, "signed_out");
  assert.equal(controller.profileBootstrapResult, null);
  assert.equal(ui.errorText.textContent, "Authentication could not be completed.");
});

test("auth-config network exception leaves the app signed out", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  const controller = auth.createAuthController({
    fetchImpl: async () => {
      throw new Error("network unavailable");
    },
    elements: ui
  });
  assert.equal(await controller.configure(), false);
  assert.equal(controller.sessionUser, null);
  assert.equal(controller.profileBootstrapStatus, "signed_out");
  assert.equal(controller.profileBootstrapResult, null);
  assert.equal(ui.errorText.textContent, "Authentication could not be completed.");
});

test("SIGNED_OUT auth event invalidates an in-flight bootstrap", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let stateChange;
  let resolveProfile;
  const userId = "b8000000-0000-4000-8000-000000000026";
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange(callback) { stateChange = callback; }
    },
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") {
                    return await new Promise(resolve => { resolveProfile = resolve; });
                  }
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });
  await controller.configure();
  const pending = controller.bootstrapCurrentUser({ id: userId });
  stateChange("SIGNED_OUT", null);
  resolveProfile({ data: { id: userId }, error: null });
  await pending;

  assert.equal(controller.sessionUser, null);
  assert.equal(controller.profileBootstrapStatus, "signed_out");
  assert.equal(controller.profileBootstrapResult, null);
  assert.equal(ui.signedIn.hidden, true);
  assert.equal(ui.form.hidden, false);
});

test("profile record with wrong owner ID is an error", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000027";
  const supabase = {
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") {
                    return { data: { id: "b8000000-0000-4000-8000-000000000028" }, error: null };
                  }
                  return { data: { user_id: userId, onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: userId }
  });
  assert.equal(result.status, "error");
  assert.equal(result.profile, null);
  assert.match(result.error.message, /does not belong to the authenticated user/i);
});

test("beauty profile record with wrong owner ID is an error", async () => {
  const auth = await loadAuthModule();
  const userId = "b8000000-0000-4000-8000-000000000029";
  const supabase = {
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") {
                    return { data: { id: userId }, error: null };
                  }
                  return { data: { user_id: "b8000000-0000-4000-8000-000000000030", onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const result = await auth.bootstrapAuthenticatedProfiles({
    supabase,
    user: { id: userId }
  });
  assert.equal(result.status, "error");
  assert.equal(result.beautyProfile, null);
  assert.match(result.error.message, /does not belong to the authenticated user/i);
});

test("repeated configure calls unsubscribe prior auth subscription", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let subscriptionCalls = 0;
  let unsubscribeCalls = 0;
  const supabase = {
    auth: {
      async getSession() { return { data: { session: null }, error: null }; },
      onAuthStateChange() {
        subscriptionCalls += 1;
        return {
          data: {
            subscription: {
              unsubscribe() {
                unsubscribeCalls += 1;
              }
            }
          }
        };
      }
    }
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl: async () => new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }),
    elements: ui
  });

  assert.equal(await controller.configure(), true);
  assert.equal(await controller.configure(), true);
  assert.equal(subscriptionCalls, 2);
  assert.equal(unsubscribeCalls, 1);
  assert.equal(controller.profileBootstrapStatus, "signed_out");
  assert.equal(controller.profileBootstrapResult, null);
});

test("overlapping configure calls ignore the older getSession result", async () => {
  const auth = await loadAuthModule();
  const ui = elements();
  let fetchCalls = 0;
  let resolveFirstFetch;
  let subscriptionCalls = 0;
  let getSessionCalls = 0;
  const supabase = {
    auth: {
      async getSession() {
        getSessionCalls += 1;
        return { data: { session: { user: { id: "b8000000-0000-4000-8000-000000000031", email: "current@example.com" } } }, error: null };
      },
      onAuthStateChange() {
        subscriptionCalls += 1;
        return { data: { subscription: { unsubscribe() {} } } };
      }
    },
    from(table) {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  if (table === "profiles") return { data: { id: "b8000000-0000-4000-8000-000000000031" }, error: null };
                  return { data: { user_id: "b8000000-0000-4000-8000-000000000031", onboarding_completed: true }, error: null };
                }
              };
            }
          };
        }
      };
    }
  };
  const fetchImpl = () => {
    fetchCalls += 1;
    if (fetchCalls === 1) {
      return new Promise(resolve => { resolveFirstFetch = resolve; });
    }
    return Promise.resolve(new Response(JSON.stringify({
      configured: true,
      url: "https://example.supabase.co",
      anonKey: "public-test-key"
    }), { status: 200 }));
  };
  const controller = auth.createAuthController({
    supabaseGlobal: { createClient: () => supabase },
    fetchImpl,
    elements: ui
  });

  const olderConfigure = controller.configure();
  assert.equal(await controller.configure(), true);
  resolveFirstFetch(new Response(JSON.stringify({
    configured: true,
    url: "https://example.supabase.co",
    anonKey: "public-test-key"
  }), { status: 200 }));
  assert.equal(await olderConfigure, false);
  assert.equal(getSessionCalls, 2);
  assert.equal(subscriptionCalls, 1);
  assert.equal(controller.sessionUser.id, "b8000000-0000-4000-8000-000000000031");
});
