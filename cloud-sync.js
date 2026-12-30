export function createCloudSync({
  supabase,
  storage,
  getUser,
  now = () => new Date(),
  onStatus = () => {},
  isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false
} = {}) {
  if (!storage) throw new TypeError("Cloud sync storage is required.");

  let currentUserId = null;
  let status = "sign_in_required";
  let syncTimer = null;
  let accountGeneration = 0;
  let backoffMs = 900;
  let activeSync = null;
  let lastError = null;
  let conflictCount = 0;
  let signedOut = false;

  function emit(nextStatus, detail = {}) {
    status = nextStatus;
    if (nextStatus === "sync_failed") {
      lastError = detail.errorCode === "auth"
        ? "sign in required"
        : detail.errorCode === "network"
          ? "network unavailable"
          : "cloud operation failed";
    } else if (nextStatus === "synced" || nextStatus === "waiting_to_sync") {
      lastError = null;
    }
    if (nextStatus === "conflict" && currentUserId) {
      const key = accountKey(currentUserId, "conflicts");
      const conflicts = readJson(key, {});
      const conflictId = `${detail.entityType}:${detail.entityId || "profile"}`;
      conflicts[conflictId] = {
        ...detail,
        status: "pending",
        detectedAt: now().toISOString()
      };
      writeJson(key, conflicts);
    }
    onStatus({ status, ...detail });
  }

  function accountKey(userId, suffix) {
    return `beautyChemistrySync:${encodeURIComponent(userId)}:${suffix}`;
  }

  function storageGet(key) {
    return storage.getItem(key);
  }

  function storageSet(key, value) {
    storage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  }

  function storageRemove(key) {
    storage.removeItem(key);
  }

  function readJson(key, fallback) {
    const raw = storageGet(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    storageSet(key, JSON.stringify(value));
  }

  function makeId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function stableHash(value) {
    const text = JSON.stringify(value);
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  function deterministicUuid(value) {
    const first = stableHash(value);
    const second = stableHash(`${value}:beauty-chemistry`);
    return `${first.padStart(8, "0").slice(0, 8)}-${second.padStart(8, "0").slice(0, 4)}-4${second.slice(1, 4)}-8${second.slice(5, 8)}-${stableHash(`${value}:tail`).padStart(12, "0").slice(0, 12)}`;
  }

  function validateLocalData(localState, clubState) {
    if (!localState || !Array.isArray(localState.products) || !Array.isArray(localState.routines)) {
      throw new TypeError("Local collection data could not be validated.");
    }
    if (!clubState || typeof clubState !== "object") {
      throw new TypeError("Beauty Club data could not be validated.");
    }
    return true;
  }

  async function resolveUser() {
    if (!supabase) throw new Error("Cloud configuration is unavailable.");
    if (typeof getUser === "function") {
      const user = await getUser();
      if (user?.id) return user;
    }
    const result = await supabase.auth.getUser();
    if (result.error) throw result.error;
    if (!result.data?.user?.id) throw new Error("Sign in is required.");
    return result.data.user;
  }

  function setAccount(userId) {
    signedOut = false;
    if (currentUserId && currentUserId !== userId) {
      clearTimer();
      status = "sign_in_required";
      accountGeneration += 1;
    }
    currentUserId = userId;
  }

  function clearTimer() {
    if (syncTimer) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
  }

  function queueEntity(entityType, operation) {
    if (!currentUserId) throw new Error("Sign in is required.");
    const key = accountKey(currentUserId, "outbox");
    const queue = readJson(key, []);
    const stableKey = `${entityType}:${operation.operationId || stableHash(operation)}`;
    const next = queue.filter(item => item.stableKey !== stableKey);
    next.push({
      stableKey,
      entityType,
      accountId: currentUserId,
      generation: accountGeneration,
      operation,
      queuedAt: now().toISOString()
    });
    writeJson(key, next);
    emit("waiting_to_sync", { queuedCount: next.length });
  }

  function queuedCount() {
    if (!currentUserId) return 0;
    return readJson(accountKey(currentUserId, "outbox"), []).length;
  }

  async function withConflictCheck(table, id, localVersion) {
    const existing = await supabase
      .from(table)
      .select("id,version,updated_at,deleted_at")
      .eq("id", id)
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (!existing.data) return null;
    const cloudVersion = Number(existing.data.version || 1);
    const local = Number(localVersion || 1);
    if (cloudVersion > local) {
      return existing.data;
    }
    return null;
  }

  function shelfRow(product) {
    return {
      id: product.id,
      client_id: product.clientId || product.id,
      name: String(product.name || "").slice(0, 500),
      brand: product.brand ? String(product.brand).slice(0, 500) : null,
      category: product.category ? String(product.category).slice(0, 500) : null,
      product_type: product.productType ? String(product.productType).slice(0, 500) : null,
      quantity: product.quantity ? String(product.quantity).slice(0, 500) : null,
      barcode: product.barcode ? String(product.barcode).slice(0, 500) : null,
      image_url: product.image ? String(product.image).slice(0, 2000) : null,
      identification_method: product.identificationMethod === "shelf_scan" ? "shelf_scan" : "manual",
      identification_origins: product.identificationFieldOrigins && typeof product.identificationFieldOrigins === "object"
        ? product.identificationFieldOrigins
        : {},
      product_verification_status: ["database_unverified", "user_checked", "manual"].includes(product.verificationStatus)
        ? product.verificationStatus
        : "manual",
      product_source: product.source ? String(product.source).slice(0, 500) : null,
      product_source_url: product.sourceUrl ? String(product.sourceUrl).slice(0, 2000) : null,
      product_checked_at: product.dateChecked || null,
      deleted_at: product.deletedAt || null
    };
  }

  async function pushShelves(products) {
    for (const product of products) {
      const conflict = await withConflictCheck("shelf_products", product.id, product.version);
      if (conflict) {
        conflictCount += 1;
        emit("conflict", { entityType: "shelf_products", entityId: product.id });
        continue;
      }
      const result = await supabase
        .from("shelf_products")
        .upsert(shelfRow(product), { onConflict: "id" })
        .select("id,version,updated_at,deleted_at")
        .single();
      if (result.error) throw result.error;
    }

    for (const product of products.filter(item => item.deletedAt)) {
      const result = await supabase.rpc("soft_delete_shelf_product", {
        p_shelf_product_id: product.id,
        p_expected_version: Number(product.version || 1),
        p_operation_id: product.deleteOperationId || makeId(),
        p_client_id: product.clientId || product.id
      });
      if (result.error && result.error.message !== "shelf_product_already_deleted") throw result.error;
    }
  }

  async function pushBeautyProfile(localState) {
    const profile = localState.beautyProfile;
    if (!profile) return;
    const values = {
      ritual_pace: profile.ritualPace || profile.ritual_pace || null,
      texture: profile.texture || null,
      beauty_mood: profile.beautyMood || profile.beauty_mood || null,
      discovery_style: profile.discoveryStyle || profile.discovery_style || null,
      routine_style: profile.routineStyle || profile.routine_style || null,
      preferred_edit_type: profile.preferredEditType || profile.preferred_edit_type || null,
      free_text_preferences: profile.freeTextPreferences || profile.free_text_preferences || null,
      onboarding_completed: Boolean(profile.onboardingCompleted ?? profile.onboarding_completed)
    };
    const existing = await supabase
      .from("beauty_profiles")
      .select("id,version,updated_at")
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data && Number(existing.data.version || 1) > Number(profile.version || 1)) {
      conflictCount += 1;
      emit("conflict", { entityType: "beauty_profiles" });
      return;
    }
    if (existing.data) values.id = existing.data.id;
    const result = await supabase
      .from("beauty_profiles")
      .upsert(values, existing.data ? { onConflict: "id" } : undefined)
      .select("id,version,updated_at")
      .maybeSingle();
    if (result.error) throw result.error;
  }

  async function pushRoutines(routines) {
    for (const routine of routines) {
      if (routine.deletedAt) {
        const result = await supabase.rpc("soft_delete_routine", {
          p_routine_id: routine.id,
          p_expected_version: Number(routine.version || 1),
          p_operation_id: routine.deleteOperationId || makeId(),
          p_client_id: routine.clientId || routine.id
        });
        if (result.error && result.error.message !== "routine_already_deleted") throw result.error;
        continue;
      }
      const result = await supabase.rpc("replace_routine_product_order", {
        p_routine_id: routine.id,
        p_name: routine.name,
        p_time: routine.time || "Anytime",
        p_expected_version: routine.version == null ? null : Number(routine.version),
        p_shelf_product_ids: (routine.productIds || []).map(String),
        p_operation_id: routine.operationId || makeId(),
        p_client_id: routine.clientId || routine.id
      });
      if (result.error) {
        if (result.error.message === "routine_version_conflict") {
          conflictCount += 1;
          emit("conflict", { entityType: "routines", entityId: routine.id });
          continue;
        }
        throw result.error;
      }
    }
  }

  async function pushClub(clubState) {
    if (!clubState) return;
    const bingo = (clubState.bingoCompletions || []).map(item => ({
      id: item.id || deterministicUuid(`bingo:${item.challengeId}:${item.week}:${item.completedAt}`),
      challenge_id: item.challengeId,
      week: item.week,
      completed_at: item.completedAt
    }));
    if (bingo.length) {
      const result = await supabase.from("club_bingo_completions").upsert(bingo, { onConflict: "id" });
      if (result.error) throw result.error;
    }
    const drafts = Object.entries(clubState.quizDrafts || {}).map(([quizId, answers]) => ({
      id: clubState.quizDraftIds?.[quizId] || deterministicUuid(`quiz-draft:${quizId}`),
      quiz_id: quizId,
      answers
    }));
    if (drafts.length) {
      const result = await supabase.from("club_quiz_drafts").upsert(drafts, { onConflict: "id" });
      if (result.error) throw result.error;
    }
    const results = (clubState.quizCompletions || []).map(item => ({
      id: item.id || deterministicUuid(`quiz-result:${item.quizId}:${item.completedAt}`),
      client_id: item.id || deterministicUuid(`quiz-result:${item.quizId}:${item.completedAt}`),
      quiz_id: item.quizId,
      result_id: item.resultId,
      answers: item.answers || {},
      completed_at: item.completedAt
    }));
    if (results.length) {
      const result = await supabase.from("club_quiz_results").upsert(results, { onConflict: "id" });
      if (result.error) throw result.error;
    }
  }

  async function pushDiary(entries) {
    for (const entry of entries || []) {
      const row = {
        id: entry.id,
        client_id: entry.clientId || entry.id,
        kind: entry.kind,
        title: entry.title,
        notes: entry.notes || null,
        shelf_product_id: entry.shelfProductId || null,
        product_name_snapshot: entry.productNameSnapshot || null,
        rating: entry.rating ?? null,
        deleted_at: entry.deletedAt || null
      };
      const conflict = await withConflictCheck("beauty_diary_entries", entry.id, entry.version);
      if (conflict) {
        conflictCount += 1;
        emit("conflict", { entityType: "beauty_diary_entries", entityId: entry.id });
        continue;
      }
      const result = await supabase.from("beauty_diary_entries").upsert(row, { onConflict: "id" }).select("id").maybeSingle();
      if (result.error) throw result.error;
    }
  }

  async function pullShelves() {
    const result = await supabase
      .from("shelf_products")
      .select("*")
      .order("updated_at", { ascending: true });
    if (result.error) throw result.error;
    return (result.data || []).map(row => ({
      id: row.id,
      clientId: row.client_id,
      name: row.name,
      brand: row.brand || "",
      category: row.category || "",
      productType: row.product_type || "",
      quantity: row.quantity || "",
      barcode: row.barcode || "",
      image: row.image_url || "",
      identificationMethod: row.identification_method === "shelf_scan" ? "shelf_scan" : "",
      identificationFieldOrigins: row.identification_origins || {},
      verificationStatus: row.product_verification_status || "manual",
      source: row.product_source || "",
      sourceUrl: row.product_source_url || "",
      dateChecked: row.product_checked_at || "",
      createdAt: row.created_at || "",
      updatedAt: row.updated_at || "",
      version: row.version || 1,
      deletedAt: row.deleted_at || null
    }));
  }

  async function pullRoutines() {
    const result = await supabase
      .from("routines")
      .select("*,routine_products(shelf_product_id,position,deleted_at)")
      .order("updated_at", { ascending: true });
    if (result.error) throw result.error;
    return (result.data || []).map(row => ({
      id: row.id,
      clientId: row.client_id,
      name: row.name,
      time: row.time,
      version: row.version || 1,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      productIds: (row.routine_products || [])
        .filter(item => !item.deleted_at)
        .sort((left, right) => (left.position || 0) - (right.position || 0))
        .map(item => item.shelf_product_id)
    }));
  }

  async function pullBeautyProfile() {
    const result = await supabase.from("beauty_profiles").select("*").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return null;
    const row = result.data;
    return {
      id: row.id,
      ritualPace: row.ritual_pace,
      texture: row.texture,
      beautyMood: row.beauty_mood,
      discoveryStyle: row.discovery_style,
      routineStyle: row.routine_style,
      preferredEditType: row.preferred_edit_type,
      freeTextPreferences: row.free_text_preferences,
      onboardingCompleted: row.onboarding_completed,
      version: row.version,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    };
  }

  async function pullClub() {
    const [bingo, drafts, results] = await Promise.all([
      supabase.from("club_bingo_completions").select("*").order("completed_at", { ascending: true }),
      supabase.from("club_quiz_drafts").select("*").order("updated_at", { ascending: true }),
      supabase.from("club_quiz_results").select("*").order("completed_at", { ascending: true })
    ]);
    if (bingo.error) throw bingo.error;
    if (drafts.error) throw drafts.error;
    if (results.error) throw results.error;
    const draftMap = {};
    for (const row of drafts.data || []) draftMap[row.quiz_id] = row.answers || {};
    return {
      bingoCompletions: (bingo.data || []).map(row => ({
        id: row.id,
        challengeId: row.challenge_id,
        week: row.week,
        completedAt: row.completed_at,
        version: row.version || 1,
        updatedAt: row.updated_at,
        deletedAt: row.deleted_at
      })),
      quizDrafts: draftMap,
      quizCompletions: (results.data || []).map(row => ({
        id: row.id,
        quizId: row.quiz_id,
        resultId: row.result_id,
        answers: row.answers || {},
        completedAt: row.completed_at,
        version: row.version || 1,
        updatedAt: row.updated_at,
        deletedAt: row.deleted_at
      }))
    };
  }

  async function hydrate() {
    emit("syncing");
    const [products, routines, beautyProfile, club] = await Promise.all([
      pullShelves(),
      pullRoutines(),
      pullBeautyProfile(),
      pullClub()
    ]);
    const diaryResult = await supabase
      .from("beauty_diary_entries")
      .select("*")
      .order("updated_at", { ascending: true });
    if (diaryResult.error) throw diaryResult.error;
    return {
      products,
      routines,
      beautyProfile,
      club,
      preferences: "",
      chatMessages: [],
      diaryEntries: (diaryResult.data || []).map(row => ({
        id: row.id,
        clientId: row.client_id,
        kind: row.kind,
        title: row.title,
        notes: row.notes,
        shelfProductId: row.shelf_product_id,
        productNameSnapshot: row.product_name_snapshot,
        rating: row.rating,
        version: row.version,
        deletedAt: row.deleted_at
      }))
    };
  }

  async function migrate(localState, clubState) {
    conflictCount = 0;
    validateLocalData(localState, clubState);
    const startGeneration = accountGeneration;
    const user = await resolveUser();
    if (startGeneration !== accountGeneration || signedOut) {
      return { status: "cancelled", reason: "sign_in_required" };
    }
    setAccount(user.id);
    if (signedOut) return { status: "cancelled", reason: "sign_in_required" };
    const migrationKey = accountKey(user.id, "migration");
    const existing = readJson(migrationKey, null);
    if (existing?.status === "completed") {
      const hydrated = await hydrate();
      return { status: "completed", duplicate: true, recordCount: existing.recordCount, hydrated };
    }

    const migrationId = makeId();
    const exportHash = stableHash({ localState, clubState });
    const recordCount =
      (localState.products?.length || 0) +
      (localState.routines?.length || 0) +
      (clubState.bingoCompletions?.length || 0) +
      (clubState.quizCompletions?.length || 0) +
      (clubState.diaryEntries?.length || 0);

    writeJson(migrationKey, {
      migrationId,
      exportHash,
      status: "uploading",
      recordCount,
      progress: { shelves: 0, routines: 0, beautyProfile: 0, club: 0, diary: 0 },
      startedAt: now().toISOString()
    });
    emit("syncing", { migration: true });

    try {
      await pushShelves(localState.products || []);
      writeJson(migrationKey, { ...readJson(migrationKey, {}), progress: { ...readJson(migrationKey, {}).progress, shelves: localState.products?.length || 0 } });
      await pushRoutines(localState.routines || []);
      writeJson(migrationKey, { ...readJson(migrationKey, {}), progress: { ...readJson(migrationKey, {}).progress, routines: localState.routines?.length || 0 } });
      await pushBeautyProfile(localState);
      writeJson(migrationKey, { ...readJson(migrationKey, {}), progress: { ...readJson(migrationKey, {}).progress, beautyProfile: localState.beautyProfile ? 1 : 0 } });
      await pushClub(clubState);
      writeJson(migrationKey, { ...readJson(migrationKey, {}), progress: { ...readJson(migrationKey, {}).progress, club: (clubState.bingoCompletions?.length || 0) + (clubState.quizCompletions?.length || 0) + Object.keys(clubState.quizDrafts || {}).length } });
      await pushDiary(localState.diaryEntries || clubState.diaryEntries || []);
      if (signedOut || conflictCount > 0) {
        if (conflictCount > 0) {
          writeJson(migrationKey, {
            migrationId,
            exportHash,
            status: "conflict",
            recordCount,
            detectedAt: now().toISOString()
          });
          return { status: "conflict", recordCount, hydrated: null };
        }
        return { status: "cancelled", reason: "sign_in_required", hydrated: null };
      }
      const hydrated = await hydrate();
      writeJson(migrationKey, {
        migrationId,
        exportHash,
        status: "completed",
        recordCount,
        confirmedAt: now().toISOString()
      });
      emit("synced", { migration: true, lastSuccessfulSyncAt: now().toISOString() });
      return { status: "completed", duplicate: false, recordCount, hydrated };
    } catch (error) {
      writeJson(migrationKey, {
        migrationId,
        exportHash,
        status: "failed",
        recordCount,
        failedAt: now().toISOString(),
        error: "Cloud migration could not be completed."
      });
      emit("sync_failed", { migration: true });
      throw error;
    }
  }

  async function syncInternal(localState, clubState = null) {
    conflictCount = 0;
    if (signedOut) return { status: "cancelled", reason: "sign_in_required" };
    const startGeneration = accountGeneration;
    const user = await resolveUser();
    if (startGeneration !== accountGeneration || signedOut) {
      return { status: "cancelled", reason: "account_changed" };
    }
    setAccount(user.id);
    const operationGeneration = accountGeneration;
    const operationUserId = user.id;
    if (!isOnline()) {
      emit("waiting_to_sync", { queuedCount: queuedCount() });
      return { status: "waiting_to_sync", queuedCount: queuedCount() };
    }
    validateLocalData(localState, clubState || { schemaVersion: 1 });
    emit("syncing");
    try {
      if (operationGeneration !== accountGeneration || operationUserId !== currentUserId) {
        return { status: "cancelled", reason: "account_changed" };
      }
      await pushShelves(localState.products || []);
      if (operationGeneration !== accountGeneration || operationUserId !== currentUserId) {
        return { status: "cancelled", reason: "account_changed" };
      }
      await pushRoutines(localState.routines || []);
      await pushBeautyProfile(localState);
      await pushClub(clubState);
      await pushDiary(localState.diaryEntries || clubState?.diaryEntries || []);
      if (signedOut || operationGeneration !== accountGeneration || operationUserId !== currentUserId) {
        return { status: "cancelled", reason: "account_changed" };
      }
      if (conflictCount > 0) {
        return { status: "conflict", conflictCount };
      }
      if (operationGeneration !== accountGeneration || operationUserId !== currentUserId) {
        return { status: "cancelled", reason: "account_changed" };
      }
      storageRemove(accountKey(user.id, "outbox"));
      writeJson(accountKey(user.id, "last_sync"), {
        successfulAt: now().toISOString()
      });
      emit("synced", { lastSuccessfulSyncAt: now().toISOString() });
      return { status: "synced" };
    } catch (error) {
      backoffMs = Math.min(backoffMs * 2, 30000);
      emit("sync_failed", {
        errorCode: typeof error?.code === "string" ? error.code : null,
        transient: true
      });
      throw error;
    }
  }

  async function sync(localState, clubState = null) {
    if (activeSync) return activeSync;
    activeSync = syncInternal(localState, clubState);
    try {
      return await activeSync;
    } finally {
      activeSync = null;
    }
  }

  function schedule(localState, clubState) {
    clearTimer();
    if (signedOut) {
      emit("sign_in_required");
      return;
    }
    if (currentUserId) {
      try {
        queueEntity("collection", { operationId: stableHash({ localState, clubState, accountId: currentUserId }), snapshot: true });
      } catch {}
    }
    const attemptKey = currentUserId ? accountKey(currentUserId, "retry") : null;
    const attempt = attemptKey ? readJson(attemptKey, { count: 0 }) : { count: 0 };
    if (attempt.count >= 10) {
      emit("sync_failed", { retryLimitReached: true });
      return;
    }
    syncTimer = setTimeout(async () => {
      try {
        await sync(localState, clubState);
        backoffMs = 900;
        if (attemptKey) storageRemove(attemptKey);
      } catch {
        syncTimer = setTimeout(() => schedule(localState, clubState), backoffMs);
      }
    }, backoffMs);
    if (attemptKey) writeJson(attemptKey, { count: attempt.count + 1, scheduledAt: now().toISOString() });
  }

  async function signOut() {
    clearTimer();
    signedOut = true;
    accountGeneration += 1;
    currentUserId = null;
    emit("sign_in_required");
  }

  function snapshotStatus() {
    return {
      status,
      userId: currentUserId,
      queuedCount: queuedCount(),
      lastError
    };
  }

  function listConflicts() {
    if (!currentUserId) return [];
    const conflicts = readJson(accountKey(currentUserId, "conflicts"), {});
    return Object.entries(conflicts)
      .filter(([, conflict]) => conflict.status === "pending")
      .map(([id, conflict]) => ({ id, ...conflict }));
  }

  function resolveConflict(conflictId, resolution) {
    if (!currentUserId) throw new Error("Sign in is required.");
    if (!["keep_local", "keep_cloud"].includes(resolution)) {
      throw new TypeError("A valid conflict resolution is required.");
    }
    const key = accountKey(currentUserId, "conflicts");
    const conflicts = readJson(key, {});
    if (!conflicts[conflictId]) throw new Error("Conflict could not be found.");
    conflicts[conflictId] = {
      ...conflicts[conflictId],
      status: "resolved",
      resolution,
      resolvedAt: now().toISOString()
    };
    writeJson(key, conflicts);
    emit("waiting_to_sync", {
      conflictResolution: resolution,
      conflictCount: 0
    });
    return conflicts[conflictId];
  }

  return {
    migrate,
    hydrate,
    sync,
    schedule,
    hydrate,
    queueEntity,
    queuedCount,
    signOut,
    snapshotStatus,
    listConflicts,
    resolveConflict,
    setAccount,
    resolveUser
  };
}

if (globalThis && typeof globalThis === "object") {
  globalThis.BeautyChemistryCloudSync = {
    createCloudSync
  };
}
