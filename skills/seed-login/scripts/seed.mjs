#!/usr/bin/env node
/**
 * Seed one local user per role. Localhost DATABASE_URL only.
 *
 *   yarn seed:local
 *   yarn seed:local --dry-run
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../agent-efficiency/scripts/lib/config.mjs";
import { assertLocalDatabaseUrl } from "../../agent-efficiency/scripts/lib/db-url.mjs";
import { findRepoRoot } from "../../agent-efficiency/scripts/lib/root.mjs";
import { seedFixtures } from "./fixtures.mjs";
import { fixturePassword, usersFromConfig } from "./users.mjs";

export function quoteIdent(name) {
  return `"${String(name).replaceAll("\"", "\"\"")}"`;
}

export function quoteLiteral(value) {
  if (value == null) return "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

export function buildUserInsertSql(users, seed) {
  const table = quoteIdent(seed.usersTable || "users");
  const emailCol = quoteIdent(seed.emailColumn || "email");
  const roleCol = seed.roleColumn ? quoteIdent(seed.roleColumn) : null;
  const firstCol = seed.firstNameColumn ? quoteIdent(seed.firstNameColumn) : null;
  const lastCol = seed.lastNameColumn ? quoteIdent(seed.lastNameColumn) : null;
  const statements = [];
  for (const user of Object.values(users)) {
    const columns = [emailCol];
    const values = [quoteLiteral(user.email)];
    if (roleCol) {
      columns.push(roleCol);
      values.push(quoteLiteral(user.role));
    }
    if (firstCol) {
      columns.push(firstCol);
      values.push(quoteLiteral(user.firstName || user.key));
    }
    if (lastCol) {
      columns.push(lastCol);
      values.push(quoteLiteral(user.lastName || "Local"));
    }
    const update = roleCol ? `${roleCol} = EXCLUDED.${roleCol}` : `${emailCol} = EXCLUDED.${emailCol}`;
    statements.push(
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${values.join(", ")}) ON CONFLICT (${emailCol}) DO UPDATE SET ${update};`,
    );
  }
  return statements.join("\n");
}

function runPsql(url, sql) {
  const result = spawnSync("psql", [url, "-v", "ON_ERROR_STOP=1", "-q"], {
    input: sql,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "psql failed").trim());
  }
}

export async function seedLocal({ root, dryRun = false, url } = {}) {
  const repo = root || process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot();
  const config = loadConfig(repo);
  const resolved = assertLocalDatabaseUrl(
    url || process.env.DATABASE_URL || config.database.localUrl,
    config.database.productionHosts,
  );
  const users = usersFromConfig(config);
  const sql = config.seed?.usersTable ? buildUserInsertSql(users, config.seed) : "";
  if (dryRun) {
    return { users: Object.keys(users), sql, passwordSet: Boolean(fixturePassword()) };
  }
  if (sql) runPsql(resolved, sql);
  const extra = await seedFixtures({ url: resolved, users, config, dryRun: false });
  return { users: Object.keys(users), extra };
}

function parseArgs(argv) {
  const out = { dryRun: false, help: false };
  for (const arg of argv) {
    if (arg === "--dry-run") out.dryRun = true;
    if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: seed:local [--dry-run]");
    process.exit(0);
  }
  seedLocal({ dryRun: args.dryRun })
    .then((result) => {
      if (args.dryRun) {
        console.log(JSON.stringify({ ok: true, dryRun: true, users: result.users }, null, 2));
        return;
      }
      console.log(`seed:local ok (${result.users.join(", ")})`);
    })
    .catch((error) => {
      console.error(`seed:local: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    });
}
