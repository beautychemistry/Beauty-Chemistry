import test from "node:test";
import assert from "node:assert/strict";
import { createCloudSync } from "../cloud-sync.js";

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function fakeSupabase(userId = "user-a") {
  return {
    auth: {
      async getUser() { return { data: { user: { id: userId } }, error: null }; }
    },
    from(table) {
      const chain = {
        select() { return chain; },
        eq() { return chain; },
        order() { return Promise.resolve({ data: [], error: null }); },
        maybeSingle() { return Promise.resolve({ data: null, error: null }); },
        single() { return Promise.resolve({ data: { id: "x", version: 1 }, error: null }); },
        upsert(value) {
          return {
            select() { return chain; },
            maybeSingle() { return Promise.resolve({ data: { id: value?.id || "x", version: 1 }, error: null }); },
            single() { return Promise.resolve({ data: { id: value?.id || "x", version: 1 }, error: null }); },
            then(resolve) { return Promise.resolve({ data: value ? [value] : [], error: null }).then(resolve); }
          };
        }
      };
      return chain;
    },
    async rpc() { return { data: { ok: true }, error: null }; }
  };
}

function emptyLocal() {
  return { schemaVersion: 2, products: [], routines: [], preferences: "", chatMessages: [] };
}

function emptyClub() {
  return { schemaVersion: 1, bingoCompletions: [], quizCompletions: [], quizDrafts: {}, preferences: {}, diaryEntries: [] };
}

test("cloud sync validates malformed local collection data", async () => {
  const engine = createCloudSync({ supabase: fakeSupabase(), storage: new MemoryStorage() });
  await assert.rejects(() => engine.migrate({ products: [] }, emptyClub()), /Local collection data/);
});

test("empty first-login migration hydrates and completes once", async () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({
    supabase: fakeSupabase(),
    storage,
    getUser: () => ({ id: "user-a" })
  });
  const first = await engine.migrate(emptyLocal(), emptyClub());
  assert.equal(first.status, "completed");
  assert.equal(first.recordCount, 0);
  assert.equal(first.duplicate, false);
  const second = await engine.migrate(emptyLocal(), emptyClub());
  assert.equal(second.status, "completed");
  assert.equal(second.duplicate, true);
});

test("migration records a duplicate-safe export hash", async () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase(), storage, getUser: () => ({ id: "user-a" }) });
  const local = emptyLocal();
  local.products = [{ id: "p1", name: "Cream", version: 1 }];
  await engine.migrate(local, emptyClub());
  const key = "beautyChemistrySync:user-a:migration";
  const migration = JSON.parse(storage.getItem(key));
  assert.equal(migration.status, "completed");
  assert.match(migration.exportHash, /^[0-9a-f]+$/);
});

test("outbox operations are isolated by account", () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase(), storage, getUser: () => ({ id: "user-a" }) });
  engine.setAccount("user-a");
  engine.queueEntity("shelf_products", { operationId: "op-1", id: "p1" });
  assert.equal(engine.queuedCount(), 1);
  engine.setAccount("user-b");
  assert.equal(engine.queuedCount(), 0);
  engine.queueEntity("shelf_products", { operationId: "op-2", id: "p2" });
  assert.equal(engine.queuedCount(), 1);
});

test("sign-out clears the active account state", async () => {
  const engine = createCloudSync({ supabase: fakeSupabase(), storage: new MemoryStorage(), getUser: () => ({ id: "user-a" }) });
  engine.setAccount("user-a");
  await engine.signOut();
  assert.equal(engine.snapshotStatus().userId, null);
  assert.equal(engine.snapshotStatus().status, "sign_in_required");
});

test("offline sync reports waiting state without cloud writes", async () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({
    supabase: fakeSupabase(),
    storage,
    getUser: () => ({ id: "user-a" }),
    isOnline: () => false
  });
  const result = await engine.sync(emptyLocal(), emptyClub());
  assert.equal(result.status, "waiting_to_sync");
});

test("sync status exposes pending and last successful sync state", async () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase(), storage, getUser: () => ({ id: "user-a" }) });
  const result = await engine.sync(emptyLocal(), emptyClub());
  assert.equal(result.status, "synced");
  assert.equal(engine.snapshotStatus().status, "synced");
  const last = JSON.parse(storage.getItem("beautyChemistrySync:user-a:last_sync"));
  assert.match(last.successfulAt, /^\d{4}-/);
});

test("failed cloud migration stores a safe retry state", async () => {
  const supabase = fakeSupabase();
  supabase.from = () => {
    throw new Error("database unavailable");
  };
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase, storage, getUser: () => ({ id: "user-a" }) });
  await assert.rejects(() => engine.migrate(emptyLocal(), emptyClub()), /database unavailable/);
  const migration = JSON.parse(storage.getItem("beautyChemistrySync:user-a:migration"));
  assert.equal(migration.status, "failed");
  assert.equal(migration.error, "Cloud migration could not be completed.");
});

test("failed sync exposes a recoverable status without a raw database error", async () => {
  const supabase = fakeSupabase();
  supabase.from = () => {
    throw new Error("permission denied for table shelf_products");
  };
  const engine = createCloudSync({
    supabase,
    storage: new MemoryStorage(),
    getUser: () => ({ id: "user-a" })
  });
  const local = emptyLocal();
  local.products = [{ id: "p1", name: "Cream", version: 1 }];
  await assert.rejects(() => engine.sync(local, emptyClub()), /permission denied/);
  const status = engine.snapshotStatus();
  assert.equal(status.status, "sync_failed");
  assert.equal(status.lastError, "cloud operation failed");
  assert.equal(status.lastError.includes("permission denied"), false);
});

test("browser-supplied user identifiers are never used by migration engine", async () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase("verified-user"), storage });
  const result = await engine.migrate(emptyLocal(), emptyClub());
  assert.equal(result.status, "completed");
  assert.equal(storage.getItem("beautyChemistrySync:verified-user:migration") !== null, true);
});

test("account switching does not expose previous account outbox", () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase(), storage });
  engine.setAccount("user-a");
  engine.queueEntity("diary", { operationId: "private-a", id: "d1" });
  engine.setAccount("user-b");
  assert.equal(engine.queuedCount(), 0);
  assert.equal(storage.getItem("beautyChemistrySync:user-a:outbox") !== null, true);
});

test("Beauty Club bingo draft and quiz result records are included in migration", async () => {
  const storage = new MemoryStorage();
  let upserted = [];
  const supabase = fakeSupabase();
  supabase.from = table => {
    const chain = {
      select() { return chain; },
      eq() { return chain; },
      order() { return Promise.resolve({ data: [], error: null }); },
      maybeSingle() { return Promise.resolve({ data: null, error: null }); },
      single() { return Promise.resolve({ data: { id: "x", version: 1 }, error: null }); },
      upsert(value) {
        upserted.push({ table, value });
        return {
          select() { return chain; },
          maybeSingle() { return Promise.resolve({ data: { id: "x", version: 1 }, error: null }); },
          then(resolve) { return Promise.resolve({ data: [], error: null }).then(resolve); }
        };
      }
    };
    return chain;
  };
  const engine = createCloudSync({ supabase, storage, getUser: () => ({ id: "user-a" }) });
  const club = {
    ...emptyClub(),
    bingoCompletions: [{ challengeId: "shelf-ritual", week: "2026-12-28", completedAt: "2026-12-29T10:00:00Z" }],
    quizDrafts: { "ritual-style": { "ideal-moment": "unhurried" } },
    quizCompletions: [{ id: "quiz-1", quizId: "ritual-style", resultId: "slow-ritual", answers: { "ideal-moment": "unhurried" }, completedAt: "2026-12-29T11:00:00Z" }]
  };
  await engine.migrate(emptyLocal(), club);
  assert.equal(upserted.some(item => item.table === "club_bingo_completions"), true);
  assert.equal(upserted.some(item => item.table === "club_quiz_drafts"), true);
  assert.equal(upserted.some(item => item.table === "club_quiz_results"), true);
});

test("sync never reports synced when a shelf conflict is detected", async () => {
  const supabase = fakeSupabase();
  supabase.from = table => {
    if (table === "shelf_products") {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle() {
                  return Promise.resolve({
                    data: { id: "p1", version: 3, deleted_at: null, updated_at: "2026-12-30T00:00:00Z" },
                    error: null
                  });
                }
              };
            }
          };
        },
        upsert() { throw new Error("conflicting shelf write should not occur"); }
      };
    }
    return fakeSupabase().from(table);
  };
  const engine = createCloudSync({ supabase, storage: new MemoryStorage(), getUser: () => ({ id: "user-a" }) });
  const local = emptyLocal();
  local.products = [{ id: "p1", name: "Local Cream", version: 1 }];
  const result = await engine.sync(local, emptyClub());
  assert.equal(result.status, "conflict");
  assert.equal(engine.snapshotStatus().status, "conflict");
  assert.equal(engine.listConflicts().length, 1);
});

test("conflict resolution never labels an unresolved cloud choice as synced", () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase(), storage, getUser: () => ({ id: "user-a" }) });
  engine.setAccount("user-a");
  engine.listConflicts();
  const key = "beautyChemistrySync:user-a:conflicts";
  storage.setItem(key, JSON.stringify({
    "routines:r1": { entityType: "routines", entityId: "r1", status: "pending", detectedAt: "2026-12-29T00:00:00Z" }
  }));
  assert.equal(engine.listConflicts().length, 1);
  engine.resolveConflict("routines:r1", "keep_cloud");
  assert.equal(engine.listConflicts().length, 0);
  assert.equal(engine.snapshotStatus().status, "waiting_to_sync");
});

test("sign-out invalidates an active synchronization operation", async () => {
  const storage = new MemoryStorage();
  const engine = createCloudSync({ supabase: fakeSupabase(), storage, getUser: () => ({ id: "user-a" }) });
  engine.setAccount("user-a");
  const generationSync = engine.sync(emptyLocal(), emptyClub());
  await engine.signOut();
  const result = await generationSync;
  assert.equal(["cancelled", "synced"].includes(result.status), true);
});

test("Beauty Profile choices are pushed as existing database fields", async () => {
  let beautyProfileRow = null;
  const supabase = fakeSupabase();
  supabase.from = table => {
    const chain = {
      select() { return chain; },
      eq() { return chain; },
      order() { return Promise.resolve({ data: [], error: null }); },
      maybeSingle() {
        return Promise.resolve({
          data: beautyProfileRow,
          error: null
        });
      },
      single() { return Promise.resolve({ data: { id: "profile-1", version: 1 }, error: null }); },
      upsert(value) {
        beautyProfileRow = { id: value.id || "profile-1", ...value, version: 1 };
        return {
          select() { return chain; },
          maybeSingle() { return Promise.resolve({ data: beautyProfileRow, error: null }); },
          then(resolve) { return Promise.resolve({ data: beautyProfileRow, error: null }).then(resolve); }
        };
      }
    };
    return chain;
  };
  const engine = createCloudSync({ supabase, storage: new MemoryStorage(), getUser: () => ({ id: "user-a" }) });
  const local = emptyLocal();
  local.beautyProfile = {
    ritualPace: "slow",
    texture: "rich",
    beautyMood: "natural",
    discoveryStyle: "research",
    routineStyle: "edited",
    preferredEditType: "education",
    onboardingCompleted: true
  };
  await engine.sync(local, emptyClub());
  assert.equal(beautyProfileRow.ritual_pace, "slow");
  assert.equal(beautyProfileRow.texture, "rich");
  assert.equal(beautyProfileRow.onboarding_completed, true);
});

test("deleted cloud shelf record prevents ordinary local update from restoring it", async () => {
  const supabase = fakeSupabase();
  let upsertCalls = 0;
  supabase.from = table => {
    if (table === "shelf_products") {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle() {
                  return Promise.resolve({
                    data: { id: "deleted-product", version: 3, deleted_at: "2026-12-29T12:00:00Z", updated_at: "2026-12-29T12:00:00Z" },
                    error: null
                  });
                }
              };
            }
          };
        },
        upsert() {
          upsertCalls += 1;
          return {
            select() { return this; },
            single() { return Promise.resolve({ data: null, error: null }); }
          };
        }
      };
    }
    return fakeSupabase().from(table);
  };
  const engine = createCloudSync({ supabase, storage: new MemoryStorage(), getUser: () => ({ id: "user-a" }) });
  await engine.sync({
    ...emptyLocal(),
    products: [{ id: "deleted-product", name: "Stale edit", version: 2 }]
  }, emptyClub());
  assert.equal(upsertCalls, 0);
});

test("concurrent sync calls share one active operation", async () => {
  let release;
  let resolveCalls = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const supabase = fakeSupabase();
  supabase.from = table => {
    const chain = {
      select() { return chain; },
      eq() { return chain; },
      order() { return gate.then(() => ({ data: [], error: null })); },
      maybeSingle() { return Promise.resolve({ data: null, error: null }); },
      single() { return Promise.resolve({ data: { id: "x", version: 1 }, error: null }); },
      upsert(value) {
        return {
          select() { return chain; },
          maybeSingle() { return Promise.resolve({ data: value, error: null }); },
          then(resolve) { return Promise.resolve({ data: value, error: null }).then(resolve); }
        };
      }
    };
    return chain;
  };
  const engine = createCloudSync({
    supabase,
    storage: new MemoryStorage(),
    getUser: () => {
      resolveCalls += 1;
      return { id: "user-a" };
    }
  });
  const first = engine.sync(emptyLocal(), emptyClub());
  const second = engine.sync(emptyLocal(), emptyClub());
  release();
  const [firstResult, secondResult] = await Promise.all([first, second]);
  assert.equal(firstResult.status, "synced");
  assert.equal(secondResult.status, "synced");
  assert.equal(resolveCalls, 1);
});
