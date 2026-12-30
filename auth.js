(function attachBeautyChemistryAuth(root) {
  "use strict";

  function normalizeAuthError(error) {
    if (!error) return "Authentication could not be completed.";
    const status = typeof error.status === "number" ? error.status : null;
    const code = typeof error.code === "string" ? error.code : "";
    const message = typeof error.message === "string" ? error.message.trim() : "";
    if (message === "Supabase authentication is not configured.") {
      return message;
    }
    if (message === "Authentication configuration could not be read.") {
      return message;
    }
    if (message === "The Supabase browser client could not be loaded.") {
      return message;
    }
    if (message === "Invalid login credentials") {
      return "Email or password was not accepted.";
    }
    if (message === "Signup unavailable") {
      return "Account signup is not available right now.";
    }
    if (code === "invalid_credentials" || status === 400) return "Email or password was not accepted.";
    if (code === "email_not_confirmed") return "Confirm your email address before signing in.";
    if (code === "signup_disabled") return "Account signup is not available right now.";
    if (code === "over_request_rate_limit" || status === 429) return "Too many attempts. Please wait and try again.";
    if (status >= 500) return "Authentication service is temporarily unavailable.";
    return "Authentication could not be completed.";
  }

  function createAuthenticatedFetch({
    getAccessToken,
    getAccessTokenState,
    fetchImpl = (...args) => globalThis.fetch(...args)
  } = {}) {
    return async function authenticatedFetch(url, options = {}) {
      let accessToken = null;
      if (typeof getAccessTokenState === "function") {
        const state = await getAccessTokenState();
        if (state?.status === "signed_out") {
          throw Object.assign(new Error("Sign in is required."), { code: "authentication_required" });
        }
        if (state?.status === "expired") {
          throw Object.assign(new Error("Your session has expired. Sign in again."), { code: "session_expired", status: 401 });
        }
        if (state?.status === "auth_unavailable") {
          throw Object.assign(new Error("Authentication is temporarily unavailable."), { code: "authentication_unavailable", status: 503 });
        }
        accessToken = state?.accessToken || null;
      } else if (typeof getAccessToken === "function") {
        accessToken = await getAccessToken();
      }
      if (!accessToken) {
        throw Object.assign(new Error("Sign in is required."), { code: "authentication_required" });
      }

      const headers = {};
      if (options.headers) {
        if (typeof options.headers.forEach === "function") {
          options.headers.forEach((value, name) => {
            headers[name.toLowerCase()] = value;
          });
        } else {
          Object.entries(options.headers).forEach(([name, value]) => {
            headers[name.toLowerCase()] = value;
          });
        }
      }
      headers.authorization = `Bearer ${accessToken}`;
      let response;
      try {
        response = await fetchImpl(url, { ...options, headers });
      } catch {
        throw Object.assign(
          new Error("The authentication or network service could not be reached."),
          { code: "authentication_network_error", status: null }
        );
      }
      if (response.status === 401) {
        let body = null;
        try {
          body = await response.clone().json();
        } catch {}
        if (body?.code === "authentication_required") {
          throw Object.assign(
            new Error("Sign in is required."),
            { code: "authentication_required", status: 401 }
          );
        }
        throw Object.assign(
          new Error("Your session has expired. Sign in again."),
          { code: "session_expired", status: 401 }
        );
      }
      if (response.status === 503) {
        let body = null;
        try {
          body = await response.clone().json();
        } catch {}
        if (body?.code === "auth_unavailable") {
          throw Object.assign(
            new Error("Authentication is temporarily unavailable."),
            { code: "authentication_unavailable", status: 503 }
          );
        }
      }
      return response;
    };
  }

  function validatePassword(passwordValue) {
    const password = String(passwordValue || "");
    if (password.length < 8) {
      return "Use at least 8 characters.";
    }
    if (password.length > 128) {
      return "Use no more than 128 characters.";
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return "Use at least one letter and one number.";
    }
    return "";
  }

  async function bootstrapAuthenticatedProfiles({ supabase, user }) {
    if (!supabase || !user?.id) {
      return {
        status: "signed_out",
        profile: null,
        beautyProfile: null,
        error: null
      };
    }

    try {
      const profileResult = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (profileResult.error) throw profileResult.error;

      let profile = profileResult.data;
      if (!profile) {
        const createProfile = await supabase
          .from("profiles")
          .insert({ id: user.id })
          .select("*")
          .maybeSingle();
        if (createProfile.error) {
          if (createProfile.error.code !== "23505") throw createProfile.error;
          const existingProfile = await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .maybeSingle();
          if (existingProfile.error) throw existingProfile.error;
          profile = existingProfile.data;
        } else {
          profile = createProfile.data;
        }
        if (!profile || profile.id !== user.id) {
          throw new Error("The profile record could not be created.");
        }
      } else if (profile.id !== user.id) {
        throw new Error("The profile record does not belong to the authenticated user.");
      }

      const beautyProfileResult = await supabase
        .from("beauty_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (beautyProfileResult.error) throw beautyProfileResult.error;

      let beautyProfile = beautyProfileResult.data;
      if (!beautyProfile) {
        const createBeautyProfile = await supabase
          .from("beauty_profiles")
          .insert({ onboarding_completed: false })
          .select("*")
          .maybeSingle();
        if (createBeautyProfile.error) {
          if (createBeautyProfile.error.code !== "23505") throw createBeautyProfile.error;
          const existingBeautyProfile = await supabase
            .from("beauty_profiles")
            .select("*")
            .eq("user_id", user.id)
            .maybeSingle();
          if (existingBeautyProfile.error) throw existingBeautyProfile.error;
          beautyProfile = existingBeautyProfile.data;
        } else {
          beautyProfile = createBeautyProfile.data;
        }
        if (!beautyProfile || beautyProfile.user_id !== user.id) {
          throw new Error("The beauty profile record could not be created.");
        }
      } else if (beautyProfile.user_id !== user.id) {
        throw new Error("The beauty profile record does not belong to the authenticated user.");
      }

      return {
        status: "ready",
        profile,
        beautyProfile,
        error: null
      };
    } catch (error) {
      return {
        status: "error",
        profile: null,
        beautyProfile: null,
        error
      };
    }
  }

  function createAuthController({
    fetchImpl = (...args) => globalThis.fetch(...args),
    supabaseGlobal = null,
    elements = {}
  } = {}) {
    let supabase = null;
    let mode = "signin";
    let sessionUser = null;
    let loading = false;
    let profileBootstrapStatus = "signed_out";
    let profileBootstrapResult = null;
    let profileBootstrapUserId = null;
    let profileBootstrapPromise = null;
    let profileBootstrapGeneration = 0;
    let authSubscription = null;
    let configurationGeneration = 0;
    let authenticationStatus = "signed_out";

    const dialog = elements.dialog;
    const openButton = elements.openButton;
    const closeButton = elements.closeButton;
    const status = elements.status;
    const form = elements.form;
    const email = elements.email;
    const password = elements.password;
    const passwordConfirm = elements.passwordConfirm;
    const forgotPassword = elements.forgotPassword;
    const deleteAccount = elements.deleteAccount;
    const deleteConfirmCopy = elements.deleteConfirmCopy;
    const deleteConfirm = elements.deleteConfirm;
    const submit = elements.submit;
    const loadingText = elements.loadingText;
    const errorText = elements.errorText;
    const successText = elements.successText;
    const signinMode = elements.signinMode;
    const signupMode = elements.signupMode;
    const signedIn = elements.signedIn;
    const signedInEmail = elements.signedInEmail;
    const membershipStatus = elements.membershipStatus;
    const startTrial = elements.startTrial;
    const restorePurchasesButton = elements.restorePurchases;
    const signoutButton = elements.signoutButton;
    const dialogTitle = elements.dialogTitle;
    const dialogCopy = elements.dialogCopy;

    function setLoading(value) {
      loading = value;
      if (loadingText) loadingText.textContent = value ? "Please wait…" : "";
      if (submit) submit.disabled = value;
      if (signinMode) signinMode.disabled = value;
      if (signupMode) signupMode.disabled = value;
      if (signoutButton) signoutButton.disabled = value;
    }

    function setError(message = "") {
      if (errorText) errorText.textContent = message;
      if (successText && message) successText.textContent = "";
    }

    function setSuccess(message = "") {
      if (successText) successText.textContent = message;
      if (errorText && message) errorText.textContent = "";
    }

    function clearPassword() {
      if (password) password.value = "";
      if (passwordConfirm) passwordConfirm.value = "";
    }

    function setMode(nextMode) {
      mode = nextMode;
      setError("");
      setSuccess("");
      if (signinMode) signinMode.classList.toggle("active", mode === "signin");
      if (signupMode) signupMode.classList.toggle("active", mode === "signup");
      if (signinMode) signinMode.classList.toggle("secondary", mode !== "signin");
      if (signupMode) signupMode.classList.toggle("secondary", mode !== "signup");
      if (submit) submit.textContent = mode === "signup"
        ? "Create account"
        : mode === "forgot"
          ? "Send reset link"
          : mode === "update"
            ? "Update password"
            : "Sign in";
      if (password) {
        password.autocomplete = mode === "signup" || mode === "update" ? "new-password" : "current-password";
        password.hidden = mode === "forgot";
        if (password.closest) {
          const passwordGroup = password.closest(".form-group");
          if (passwordGroup) passwordGroup.hidden = mode === "forgot";
        }
      }
      if (passwordConfirm) {
        passwordConfirm.hidden = mode !== "update";
        if (passwordConfirm.closest) {
          const confirmGroup = passwordConfirm.closest(".form-group");
          if (confirmGroup) confirmGroup.hidden = mode !== "update";
        }
      }
      if (forgotPassword) forgotPassword.hidden = mode === "forgot" || mode === "update";
      if (dialogTitle) dialogTitle.textContent = mode === "signup"
        ? "Create an account"
        : mode === "forgot"
          ? "Reset password"
          : mode === "update"
            ? "Choose a new password"
            : "Sign in";
      if (dialogCopy) dialogCopy.textContent = "Create or sign in to an account for your profile and account session. Account-sync status is shown at the top.";
    }

    function renderUser(user) {
      sessionUser = user || null;
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("beautychemistry:auth-change", {
          detail: { userId: sessionUser?.id || null }
        }));
      }
      if (status) {
        status.textContent = sessionUser ? `Signed in · ${sessionUser.email || "Account"}` : "Account · not signed in";
        status.classList.toggle("auth-status-signed-in", Boolean(sessionUser));
      }
      if (openButton) openButton.textContent = sessionUser ? "Account" : "Sign in";
      if (signedIn) signedIn.hidden = !sessionUser;
      if (form) form.hidden = Boolean(sessionUser);
      if (signedInEmail) signedInEmail.textContent = sessionUser?.email ? `Signed in as ${sessionUser.email}` : "";
    }

    function invalidateProfileBootstrap() {
      profileBootstrapGeneration += 1;
      profileBootstrapStatus = "signed_out";
      profileBootstrapResult = null;
      profileBootstrapUserId = null;
      profileBootstrapPromise = null;
    }

    function clearAccountBrowserState(deletedUserId) {
      if (typeof window === "undefined" || !window.localStorage) return;
      if (!deletedUserId) return;
      const encodedUserId = encodeURIComponent(deletedUserId);
      const accountPrefix = `beautyChemistryAccount:${encodedUserId}:`;
      const syncPrefix = `beautyChemistrySync:${encodedUserId}:`;
      try {
        for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
          const key = window.localStorage.key(index);
          if (!key) continue;
          if (key.startsWith(accountPrefix) || key.startsWith(syncPrefix)) {
            window.localStorage.removeItem(key);
          }
        }
        window.localStorage.removeItem("beautyChemistryData");
        window.localStorage.removeItem("beautyChemistryProducts");
        window.localStorage.removeItem("beautyChemistryClub");
      } catch {}
    }

    function clearSessionState(options = {}) {
      if (options.deletedUserId) {
        clearAccountBrowserState(options.deletedUserId);
      }
      invalidateProfileBootstrap();
      authenticationStatus = "signed_out";
      renderUser(null);
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("beautychemistry:auth-change", {
          detail: { userId: null, deletedUserId: options.deletedUserId || null }
        }));
      }
      setError("");
      setSuccess("");
      if (loadingText) loadingText.textContent = "";
    }

    async function bootstrapCurrentUser(user) {
      if (!supabase || !user?.id) {
        invalidateProfileBootstrap();
        return {
          status: "signed_out",
          profile: null,
          beautyProfile: null,
          error: null
        };
      }

      if (profileBootstrapUserId === user.id && profileBootstrapPromise) {
        return profileBootstrapPromise;
      }

      profileBootstrapGeneration += 1;
      const generation = profileBootstrapGeneration;
      const userId = user.id;
      profileBootstrapStatus = "loading";
      profileBootstrapUserId = userId;
      const operation = bootstrapAuthenticatedProfiles({
        supabase,
        user
      }).then(result => {
        if (generation === profileBootstrapGeneration && profileBootstrapUserId === userId) {
          profileBootstrapStatus = result.status;
          profileBootstrapResult = result;
        }
        return result;
      }).finally(() => {
        if (generation === profileBootstrapGeneration && profileBootstrapPromise === operation) {
          profileBootstrapPromise = null;
        }
      });
      profileBootstrapPromise = operation;
      return operation;
    }

    function renderSessionError(error) {
      invalidateProfileBootstrap();
      authenticationStatus = "auth_unavailable";
      renderUser(null);
      setError("Your saved session could not be restored. Sign in to continue.");
      if (status) status.textContent = "Account · session unavailable";
      if (loadingText) loadingText.textContent = "";
    }

    async function configure() {
      const generation = ++configurationGeneration;
      setLoading(true);
      setError("");
      setSuccess("");
      invalidateProfileBootstrap();
      if (authSubscription?.unsubscribe) {
        authSubscription.unsubscribe();
        authSubscription = null;
      }
      try {
        const response = await fetchImpl("/api/auth-config");
        if (generation !== configurationGeneration) return false;
        let config;
        try {
          config = await response.json();
        } catch {
          throw new Error("Authentication configuration could not be read.");
        }
        if (!response.ok || !config?.configured) {
          throw new Error(typeof config?.error === "string"
            ? config.error
            : "Authentication is not configured.");
        }
        if (!supabaseGlobal?.createClient) {
          throw new Error("The Supabase browser client could not be loaded.");
        }
        const configuredSupabase = supabaseGlobal.createClient(config.url, config.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        });
        if (generation !== configurationGeneration) return false;
        supabase = configuredSupabase;
        if (deleteAccount) {
          deleteAccount.hidden = config.accountDeletionConfigured !== true;
        }
        if (restorePurchasesButton) {
          restorePurchasesButton.hidden = config.purchaseRestoreConfigured !== true;
        }

        const { data, error } = await configuredSupabase.auth.getSession();
        if (generation !== configurationGeneration) return false;
        if (error) {
          renderSessionError(error);
          return false;
        }
        renderUser(data?.session?.user || null);
        if (data?.session?.user) {
          authenticationStatus = "signed_in";
          await bootstrapCurrentUser(data.session.user);
          if (membershipStatus || startTrial) void getMembership();
        } else {
          authenticationStatus = "signed_out";
          invalidateProfileBootstrap();
        }

        if (generation !== configurationGeneration) return false;
        const subscriptionResult = configuredSupabase.auth.onAuthStateChange((_event, session) => {
          if (generation !== configurationGeneration) return;
          if (_event === "PASSWORD_RECOVERY" && session?.user) {
            authenticationStatus = "signed_in";
            renderUser(session.user);
            setMode("update");
            if (dialog?.showModal) dialog.showModal();
            setSuccess("Recovery link verified. Choose a new password.");
            return;
          }
          renderUser(session?.user || null);
          if (session?.user) {
            authenticationStatus = "signed_in";
            void bootstrapCurrentUser(session.user);
            if (membershipStatus || startTrial) void getMembership();
          } else {
            authenticationStatus = "signed_out";
            invalidateProfileBootstrap();
          }
        });
        authSubscription = subscriptionResult?.data?.subscription
          || subscriptionResult?.subscription
          || null;
        return true;
      } catch (error) {
        if (generation !== configurationGeneration) return false;
        authenticationStatus = "auth_unavailable";
        renderUser(null);
        setError(normalizeAuthError(error));
        return false;
      } finally {
        if (generation === configurationGeneration) setLoading(false);
      }
    }

    async function submitAuth(event) {
      event?.preventDefault();
      if (!supabase) {
        setError("Authentication is not configured.");
        return;
      }
      const emailValue = String(email?.value || "").trim();
      const passwordValue = String(password?.value || "");
      if (mode === "forgot") {
        if (!emailValue) {
          setError("Enter your email address.");
          return;
        }
        setLoading(true);
        setError("");
        try {
          const { error } = await supabase.auth.resetPasswordForEmail(emailValue, {
            redirectTo: `${window.location.origin}/`
          });
          if (error) throw error;
          setSuccess("Password reset instructions were sent if that email is registered.");
        } catch (error) {
          setError(normalizeAuthError(error));
        } finally {
          clearPassword();
          setLoading(false);
        }
        return;
      }
      if (mode === "update") {
        const confirmation = String(passwordConfirm?.value || "");
        const passwordError = validatePassword(passwordValue);
        if (passwordError) {
          setError(passwordError);
          return;
        }
        if (passwordValue !== confirmation) {
          setError("The passwords do not match.");
          return;
        }
        setLoading(true);
        setError("");
        try {
          const { error } = await supabase.auth.updateUser({ password: passwordValue });
          if (error) throw error;
          clearPassword();
          if (passwordConfirm) passwordConfirm.value = "";
          setMode("signin");
          renderUser(sessionUser);
          setSuccess("Password updated successfully.");
        } catch (error) {
          setError(normalizeAuthError(error));
        } finally {
          clearPassword();
          if (passwordConfirm) passwordConfirm.value = "";
          setLoading(false);
        }
        return;
      }
      if (!emailValue || !passwordValue) {
        setError("Enter both email and password.");
        return;
      }
      setLoading(true);
      setError("");
      try {
        const result = mode === "signup"
          ? await supabase.auth.signUp({
              email: emailValue,
              password: passwordValue,
              options: {
                emailRedirectTo: `${window.location.origin}/`
              }
            })
          : await supabase.auth.signInWithPassword({ email: emailValue, password: passwordValue });
        if (result.error) throw result.error;

        if (mode === "signup" && !result.data?.session) {
          setSuccess("Account created. Check your email to confirm your address.");
        } else {
          const sessionUser = result.data?.session?.user || null;
          if (!sessionUser) {
            throw new Error("The sign-in result did not include a session.");
          }
          renderUser(sessionUser);
          authenticationStatus = "signed_in";
          void bootstrapCurrentUser(sessionUser);
          clearPassword();
          if (dialog?.open) dialog.close();
        }
      } catch (error) {
        setError(normalizeAuthError(error));
      } finally {
        clearPassword();
        setLoading(false);
      }
    }

    async function getMembership() {
      if (!supabase) {
        if (membershipStatus) membershipStatus.textContent = "Sign in to view membership.";
        if (startTrial) startTrial.hidden = true;
        return null;
      }
      const { data, error } = await supabase.auth.getSession();
      if (error || !data?.session?.access_token) {
        if (membershipStatus) membershipStatus.textContent = "Sign in to view membership.";
        if (startTrial) startTrial.hidden = true;
        return null;
      }
      const accessToken = data.session.access_token;
      try {
        const response = await fetchImpl("/api/membership", {
          headers: { authorization: `Bearer ${accessToken}` }
        });
        const membership = await response.json().catch(() => null);
        if (!response.ok || !membership) throw new Error("Membership unavailable.");
        if (membershipStatus) {
          membershipStatus.textContent = membership.trialActive
            ? "Premium trial active."
            : membership.premium
              ? "Premium membership active."
              : "Free membership.";
        }
        if (startTrial) startTrial.hidden = membership.premium;
        return membership;
      } catch {
        if (membershipStatus) membershipStatus.textContent = "Membership status unavailable.";
        if (startTrial) startTrial.hidden = true;
        return null;
      }
    }

    async function restorePurchases() {
      if (!supabase) {
        setError("Sign in again before restoring purchases.");
        return;
      }
      const { data, error } = await supabase.auth.getSession();
      if (error || !data?.session?.access_token) {
        setError("Sign in again before restoring purchases.");
        return;
      }
      setLoading(true);
      setError("");
      setSuccess("");
      try {
        const response = await fetchImpl("/api/membership/restore", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${data.session.access_token}`
          },
          body: "{}"
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 503 && result.code === "purchase_restore_unavailable") {
            setError("Restore purchases is not available yet. It will be enabled after the approved store integration is live.");
            return null;
          }
          throw new Error(result.error || "Purchases could not be restored.");
        }
        setSuccess("Purchases restored.");
        await getMembership();
      } catch (error) {
        setError(normalizeAuthError(error));
      } finally {
        setLoading(false);
      }
    }

    async function startPremiumTrial() {
      if (!supabase) {
        setError("Sign in again before starting a trial.");
        return null;
      }
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data?.session?.access_token) {
        setError("Sign in again before starting a trial.");
        return null;
      }
      const accessToken = data.session.access_token;
      setLoading(true);
      setError("");
      setSuccess("");
      try {
        const response = await fetchImpl("/api/membership/trial", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${accessToken}`
          },
          body: "{}"
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Trial could not be started.");
        setSuccess(result.started
          ? "Your 14-day Premium trial is active."
          : "This account is not eligible for another trial.");
        await getMembership();
        return result;
      } catch (error) {
        setError(normalizeAuthError(error));
        return null;
      } finally {
        setLoading(false);
      }
    }

    async function signOut() {
      if (!supabase || loading) return;
      setLoading(true);
      setError("");
      try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        renderUser(null);
        authenticationStatus = "signed_out";
        invalidateProfileBootstrap();
      } catch (error) {
        setError(normalizeAuthError(error));
      } finally {
        clearPassword();
        setLoading(false);
      }
    }

    if (openButton) openButton.addEventListener("click", () => {
      if (sessionUser) {
        renderUser(sessionUser);
      } else {
        renderUser(null);
        setMode("signin");
      }
      setError("");
      if (dialog?.showModal) dialog.showModal();
    });
    if (closeButton) closeButton.addEventListener("click", () => dialog?.close());
    if (dialog) dialog.addEventListener("close", () => {
      clearPassword();
      setError("");
      setSuccess("");
      if (deleteConfirmCopy) deleteConfirmCopy.hidden = true;
      if (deleteConfirm) deleteConfirm.hidden = true;
      if (deleteAccount) deleteAccount.disabled = false;
    });
    if (signinMode) signinMode.addEventListener("click", () => setMode("signin"));
    if (signupMode) signupMode.addEventListener("click", () => setMode("signup"));
    if (forgotPassword) forgotPassword.addEventListener("click", () => setMode("forgot"));
    if (form) form.addEventListener("submit", submitAuth);
    if (signoutButton) signoutButton.addEventListener("click", signOut);
    if (startTrial) startTrial.addEventListener("click", () => {
      void startPremiumTrial();
    });
    if (restorePurchasesButton) restorePurchasesButton.addEventListener("click", () => {
      void restorePurchases();
    });
    if (deleteAccount) deleteAccount.addEventListener("click", async () => {
      if (!deleteConfirm || !deleteConfirmCopy) return;
      deleteConfirmCopy.hidden = false;
      deleteConfirm.hidden = false;
      deleteAccount.disabled = true;
    });
    if (deleteConfirm) deleteConfirm.addEventListener("click", async () => {
      if (!supabase || loading) return;
      setLoading(true);
      setError("");
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        const accessToken = data?.session?.access_token;
        if (sessionError || !accessToken) {
          throw Object.assign(new Error("Sign in again before deleting your account."), { code: "invalid_session" });
        }
        const response = await fetch("/api/account/delete", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${accessToken}`
          },
          body: JSON.stringify({ confirmation: "DELETE" })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw Object.assign(new Error(result.error || "Account deletion is unavailable."), {
          code: result.code || "account_deletion_unavailable",
          status: response.status
        });
        clearSessionState({ deletedUserId: sessionUser?.id || null });
        try {
          await supabase.auth.signOut();
        } catch {}
        setSuccess("Account deletion request completed.");
      } catch (error) {
        setError(normalizeAuthError(error));
      } finally {
        setLoading(false);
      }
    });
    if (dialog) dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });

    return {
      configure,
      setMode,
      submitAuth,
      signOut,
      renderUser,
      bootstrapCurrentUser,
      async getAccessTokenState() {
        if (!supabase) {
          authenticationStatus = "auth_unavailable";
          return { status: "auth_unavailable", accessToken: null };
        }
        try {
          const { data, error } = await supabase.auth.getSession();
          if (error) {
            authenticationStatus = "auth_unavailable";
            return { status: "auth_unavailable", accessToken: null };
          }
          if (!data?.session) {
            authenticationStatus = "signed_out";
            return { status: "signed_out", accessToken: null };
          }

          const accessToken = data.session.access_token;
          if (typeof accessToken !== "string" || !accessToken) {
            authenticationStatus = "signed_out";
            return { status: "signed_out", accessToken: null };
          }

          const expiresAt = Number(data.session.expires_at);
          if (Number.isFinite(expiresAt) && expiresAt <= Date.now() / 1000) {
            try {
              const refreshed = await supabase.auth.refreshSession();
              if (refreshed.error) {
                const message = String(refreshed.error.message || "").toLowerCase();
                const unavailable = refreshed.error.status >= 500
                  || /network|fetch|timeout|unavailable/i.test(message);
                if (unavailable) {
                  authenticationStatus = "auth_unavailable";
                  return { status: "auth_unavailable", accessToken: null };
                }
                authenticationStatus = "expired";
                return { status: "expired", accessToken: null };
              }
              const refreshedToken = refreshed.data?.session?.access_token;
              if (typeof refreshedToken === "string" && refreshedToken) {
                authenticationStatus = "signed_in";
                return { status: "signed_in", accessToken: refreshedToken };
              }
              authenticationStatus = "expired";
              return { status: "expired", accessToken: null };
            } catch {
              authenticationStatus = "auth_unavailable";
              return { status: "auth_unavailable", accessToken: null };
            }
          }

          authenticationStatus = "signed_in";
          return { status: "signed_in", accessToken };
        } catch {
          authenticationStatus = "auth_unavailable";
          return { status: "auth_unavailable", accessToken: null };
        }
      },
      async getAccessToken() {
        const state = await this.getAccessTokenState();
        return state.status === "signed_in" ? state.accessToken : null;
      },
      async getMembership() {
        const state = await this.getAccessTokenState();
        if (state.status !== "signed_in") {
          if (membershipStatus) membershipStatus.textContent = "Sign in to view membership.";
          if (startTrial) startTrial.hidden = true;
          return null;
        }
        try {
          const response = await fetchImpl("/api/membership", {
            headers: { authorization: `Bearer ${state.accessToken}` }
          });
          const membership = await response.json().catch(() => null);
          if (!response.ok || !membership) throw new Error("Membership unavailable.");
          if (membershipStatus) {
            membershipStatus.textContent = membership.trialActive
              ? "Premium trial active."
              : membership.premium
                ? "Premium membership active."
                : "Free membership.";
          }
          if (startTrial) startTrial.hidden = membership.premium;
          return membership;
        } catch {
          if (membershipStatus) membershipStatus.textContent = "Membership status unavailable.";
          if (startTrial) startTrial.hidden = true;
          return null;
        }
      },
      async startPremiumTrial() {
        const state = await this.getAccessTokenState();
        if (state.status !== "signed_in") {
          setError("Sign in again before starting a trial.");
          return null;
        }
        setLoading(true);
        setError("");
        setSuccess("");
        try {
          const response = await fetchImpl("/api/membership/trial", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${state.accessToken}`
            },
            body: "{}"
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "Trial could not be started.");
          if (result.started) {
            setSuccess("Your 14-day Premium trial is active.");
          } else {
            setSuccess("This account is not eligible for another trial.");
          }
          await this.getMembership();
          return result;
        } catch (error) {
          setError(normalizeAuthError(error));
          return null;
        } finally {
          setLoading(false);
        }
      },
      restorePurchases,
      clearSessionState,
      get authenticationStatus() {
        return authenticationStatus;
      },
      get sessionUser() {
        return sessionUser;
      },
      get supabase() {
        return supabase;
      },
      get profileBootstrapStatus() {
        return profileBootstrapStatus;
      },
      get profileBootstrapResult() {
        return profileBootstrapResult;
      }
    };
  }

  async function initialize() {
    const dialog = document.getElementById("auth-dialog");
    if (!dialog) return;
    const controller = createAuthController({
      supabaseGlobal: root.supabase,
      elements: {
        dialog,
        openButton: document.getElementById("auth-open"),
        closeButton: document.getElementById("auth-close"),
        status: document.getElementById("auth-status"),
        form: document.getElementById("auth-form"),
        email: document.getElementById("auth-email"),
        password: document.getElementById("auth-password"),
        passwordConfirm: document.getElementById("auth-password-confirm"),
        forgotPassword: document.getElementById("auth-forgot-password"),
        deleteAccount: document.getElementById("auth-delete-account"),
        deleteConfirmCopy: document.getElementById("auth-delete-confirm-copy"),
        deleteConfirm: document.getElementById("auth-delete-confirm"),
        submit: document.getElementById("auth-submit"),
        loadingText: document.getElementById("auth-loading"),
        errorText: document.getElementById("auth-error"),
        successText: document.getElementById("auth-success"),
        signinMode: document.getElementById("auth-mode-signin"),
        signupMode: document.getElementById("auth-mode-signup"),
        signedIn: document.getElementById("auth-signed-in"),
        signedInEmail: document.getElementById("auth-signed-in-email"),
        membershipStatus: document.getElementById("auth-membership-status"),
        startTrial: document.getElementById("auth-start-trial"),
        restorePurchases: document.getElementById("auth-restore-purchases"),
        signoutButton: document.getElementById("auth-signout"),
        dialogTitle: document.getElementById("auth-dialog-title"),
        dialogCopy: document.getElementById("auth-dialog-copy")
      }
    });
    controller.renderUser(null);
    controller.setMode("signin");
    root.BeautyChemistryAuth.getAccessToken = () => controller.getAccessToken();
    root.BeautyChemistryAuth.getAccessTokenState = () => controller.getAccessTokenState();
    root.BeautyChemistryAuth.clearSessionState = () => controller.clearSessionState();
    root.BeautyChemistryAuth.getSupabase = () => controller.supabase || null;
    root.BeautyChemistryAuth.getSessionUser = () => controller.sessionUser || null;
    Object.defineProperty(root.BeautyChemistryAuth, "authenticationStatus", {
      configurable: true,
      get: () => controller.authenticationStatus
    });
    await controller.configure();
  }

  root.BeautyChemistryAuth = {
    normalizeAuthError,
    createAuthController,
    createAuthenticatedFetch,
    bootstrapAuthenticatedProfiles
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})(typeof window === "undefined" ? globalThis : window);
