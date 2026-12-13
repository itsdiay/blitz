#!/usr/bin/env bash
# Apply this repo's migrations on local Postgres with the project's real runner.
# Refuses any URL that is not 127.0.0.1 or localhost. Does not read Infisical.
# Does not use a hosted database. Does not print the URL.
#
# Fill these before the job runs (env, or export them in the workflow):
#   MIGRATE_CMD                  the project's migration command
#   CI_MIGRATE_FRESH_MARK        a line the first run prints when it starts empty
#   CI_MIGRATE_NOOP_MARK         a line the second run prints when the ledger skips
#
# scripts/ci-migrate-prelude.sql, when present, runs only after the URL check.
# It is not a migration. Use it for roles or tables the numbered files assume
# and never CREATE. Do not point it at a hosted database.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
url="${DATABASE_URL:-}"

refuse() {
  echo "ci-migrate-fresh: refusing a database URL that is not local Postgres (127.0.0.1 or localhost)." >&2
  exit 1
}

if [[ -z "$url" ]]; then
  echo "ci-migrate-fresh: DATABASE_URL is required and must point at local Postgres." >&2
  exit 1
fi

export DATABASE_URL="$url"
if ! node --input-type=module <<'EOF'
const raw = process.env.DATABASE_URL || "";
if (/supabase\.(co|com)|neon\.tech|render\.com|railway\.app|amazonaws\.com|cloudsql|googleapis\.com/i.test(raw)) {
  process.exit(2);
}
let parsed;
try {
  parsed = new URL(raw);
} catch {
  process.exit(2);
}
const host = parsed.hostname;
const proto = parsed.protocol;
if (proto !== "postgres:" && proto !== "postgresql:") process.exit(2);
if (host !== "127.0.0.1" && host !== "localhost") process.exit(2);
if (parsed.username.includes("://") || parsed.password.includes("://")) process.exit(2);
process.exit(0);
EOF
then
  refuse
fi

migrate_cmd="${MIGRATE_CMD:-}"
fresh_mark="${CI_MIGRATE_FRESH_MARK:-}"
noop_mark="${CI_MIGRATE_NOOP_MARK:-}"
if [[ -z "$migrate_cmd" || -z "$fresh_mark" || -z "$noop_mark" ]]; then
  echo "ci-migrate-fresh: set MIGRATE_CMD, CI_MIGRATE_FRESH_MARK, and CI_MIGRATE_NOOP_MARK to this repo's runner." >&2
  exit 1
fi

export DATABASE_DIRECT_URL="$url"
cd "$root"

prelude="$root/scripts/ci-migrate-prelude.sql"
if [[ -f "$prelude" ]]; then
  if ! node --input-type=module <<'EOF'
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const raw = process.env.DATABASE_URL || "";
const parsed = new URL(raw);
const preludePath = `${process.cwd()}/scripts/ci-migrate-prelude.sql`;
const sql = fs.readFileSync(preludePath, "utf8");

function fail(message) {
  if (message && !message.includes("://") && !message.includes("@")) {
    console.error(`ci-migrate-fresh: ${message}`);
  } else {
    console.error("ci-migrate-fresh: could not prepare local Postgres.");
  }
  process.exit(1);
}

let applied = false;
try {
  const pg = await import("pg");
  const Client = pg.default?.Client || pg.Client;
  const client = new Client({ connectionString: raw });
  try {
    await client.connect();
    await client.query(sql);
    applied = true;
  } finally {
    try {
      await client.end();
    } catch {
      /* already closing */
    }
  }
} catch (error) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "";
  if (code !== "ERR_MODULE_NOT_FOUND") {
    fail(error instanceof Error ? error.message : String(error));
  }
}

if (!applied) {
  const result = spawnSync(
    "psql",
    ["-h", parsed.hostname, "-p", parsed.port || "5432", "-U", decodeURIComponent(parsed.username), "-d", parsed.pathname.replace(/^\//, ""), "-v", "ON_ERROR_STOP=1", "-f", preludePath],
    {
      env: { ...process.env, PGPASSWORD: decodeURIComponent(parsed.password) },
      encoding: "utf8",
    },
  );
  if (result.error || result.status !== 0) {
    const message = `${result.stderr || ""} ${result.stdout || ""}`.trim();
    fail(message || "prelude failed");
  }
}
EOF
  then
    exit 1
  fi
fi

run_migrate() {
  bash -lc "$migrate_cmd"
}

log1=$(mktemp)
log2=$(mktemp)
trap 'rm -f "$log1" "$log2"' EXIT

run_migrate | tee "$log1"
if ! grep -q -F -- "$fresh_mark" "$log1"; then
  echo "ci-migrate-fresh: first run did not start from an empty database." >&2
  exit 1
fi
if grep -q -F -- "$noop_mark" "$log1"; then
  echo "ci-migrate-fresh: first run applied no files." >&2
  exit 1
fi

run_migrate | tee "$log2"
if ! grep -q -F -- "$noop_mark" "$log2"; then
  echo "ci-migrate-fresh: second run was not a ledger no-op." >&2
  exit 1
fi

echo "ci-migrate-fresh: applied from scratch; second run skipped already-applied files."
