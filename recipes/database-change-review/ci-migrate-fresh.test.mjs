import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "templates",
  "ci-migrate-fresh.sh",
);

function run(url) {
  return execFileSync("bash", [script], {
    env: {
      ...process.env,
      DATABASE_URL: url,
      DATABASE_DIRECT_URL: url,
      MIGRATE_CMD: "false",
      CI_MIGRATE_FRESH_MARK: "fresh",
      CI_MIGRATE_NOOP_MARK: "noop",
    },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

test("ci-migrate-fresh refuses a hosted database URL and does not print it", () => {
  const secret = "super-secret-value";
  const url = `postgres://postgres:${secret}@db.example.supabase.co:5432/postgres`;
  let stderr = "";
  let failed = false;
  try {
    run(url);
  } catch (error) {
    failed = true;
    stderr = `${error.stdout || ""}\n${error.stderr || ""}`;
  }
  assert.equal(failed, true);
  assert.match(stderr, /refusing/i);
  assert.equal(stderr.includes(secret), false);
  assert.equal(stderr.includes("db.example.supabase.co"), false);
  assert.equal(stderr.includes(url), false);
});

test("ci-migrate-fresh refuses a non-local host and does not print it", () => {
  const secret = "another-secret-value";
  const url = `postgresql://app:${secret}@db.internal:5432/app`;
  let stderr = "";
  let failed = false;
  try {
    run(url);
  } catch (error) {
    failed = true;
    stderr = `${error.stdout || ""}\n${error.stderr || ""}`;
  }
  assert.equal(failed, true);
  assert.match(stderr, /refusing/i);
  assert.equal(stderr.includes(secret), false);
  assert.equal(stderr.includes("db.internal"), false);
});
