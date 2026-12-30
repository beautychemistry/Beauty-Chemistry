import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";

const migrationDirectory = new URL("../supabase/migrations/", import.meta.url);
const manifestUrl = new URL("../supabase/migration-manifest.json", import.meta.url);
const canonicalMigration = "20261209122000_sprint_a_foundation.sql";

let failed = false;
let liveVerificationAvailable = false;

function classifyPresent(name) {
  return typeof process.env[name] === "string" && process.env[name].trim().length > 0;
}

function validSupabaseUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      Boolean(url.hostname) &&
      !url.hostname.includes("localhost");
  } catch {
    return false;
  }
}

function validPublicKey(value) {
  if (!value) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  const parts = value.split(".");
  if (parts.length !== 3 || value.toLowerCase().includes("service_role")) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    return payload?.role === "anon";
  } catch {
    return false;
  }
}

console.log("Beauty Chemistry Supabase deployment readiness");
console.log("Remote database access: not performed");
console.log("Live verification completed: no");
console.log("");

const files = (await readdir(migrationDirectory)).filter(file => file.endsWith(".sql")).sort();
let manifest = null;
try {
  manifest = JSON.parse(await readFile(manifestUrl, "utf8"));
  console.log("PASS migration manifest present");
} catch {
  console.log("FAIL migration manifest missing");
  failed = true;
}

if (manifest) {
  const manifestNames = Array.isArray(manifest.migrations) ? manifest.migrations.map(item => item.file) : [];
  if (JSON.stringify(manifestNames) !== JSON.stringify(files)) {
    console.log("FAIL migration manifest does not match the migration directory");
    failed = true;
  } else {
    console.log("PASS migration manifest matches migration directory");
  }

  for (const entry of manifest.migrations || []) {
    const data = await readFile(new URL(entry.file, migrationDirectory));
    const hash = createHash("sha256").update(data).digest("hex");
    if (hash !== entry.sha256) {
      console.log(`FAIL migration SHA-256: ${entry.file}`);
      failed = true;
    } else {
      console.log(`PASS migration SHA-256: ${entry.file}`);
    }
  }
}

if (!files.includes(canonicalMigration) || files.indexOf(canonicalMigration) !== 0) {
  console.log("FAIL canonical Sprint A migration is absent or not first");
  failed = true;
} else {
  console.log("PASS canonical Sprint A migration is first");
}

for (const file of files) {
  await stat(new URL(file, migrationDirectory));
  console.log(`PASS migration present: ${file}`);
}

const urlPresent = classifyPresent("SUPABASE_URL");
const publicKeyPresent = classifyPresent("SUPABASE_ANON_KEY");
const openAiPresent = classifyPresent("OPENAI_API_KEY");

if (!urlPresent) console.log("MISSING SUPABASE_URL");
else if (!validSupabaseUrl(process.env.SUPABASE_URL)) {
  console.log("FAIL SUPABASE_URL format");
  failed = true;
} else {
  console.log("PASS SUPABASE_URL format; live Supabase access unverified");
}

if (!publicKeyPresent) console.log("MISSING SUPABASE_ANON_KEY");
else if (!validPublicKey(process.env.SUPABASE_ANON_KEY)) {
  console.log("FAIL SUPABASE_ANON_KEY format or role");
  failed = true;
} else {
  console.log("PASS SUPABASE_ANON_KEY format; live key validity unverified");
}

if (!openAiPresent) console.log("MISSING OPENAI_API_KEY");
else console.log("PASS OPENAI_API_KEY present; live provider access unverified");

for (const name of ["SUPABASE_SERVICE_ROLE_KEY", "SUBSCRIPTION_WEBHOOK_SECRET"]) {
  if (!classifyPresent(name)) {
    console.log(`OPTIONAL/MISSING ${name}`);
  } else {
    console.log(`PASS ${name} present only as server configuration`);
  }
}

console.log("");
console.log("LOCAL CHECKS: migration order, manifest and environment formats");
console.log("LIVE VERIFICATION: not performed");

if (!urlPresent || !publicKeyPresent || !openAiPresent) failed = true;
if (failed) process.exitCode = 1;
