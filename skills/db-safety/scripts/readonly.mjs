#!/usr/bin/env node
/**
 * Read-only query against DATABASE_URL.
 * Parses SQL and refuses writes, then BEGIN READ ONLY.
 * Never prints the URL, passwords, or JWTs.
 *
 *   yarn db:readonly --sql 'select count(*) from users'
 *   yarn db:readonly --migrations
 *   yarn db:readonly --counts
 */
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../agent-efficiency/scripts/lib/config.mjs";
import { hostnameFromDatabaseUrl, resolveDatabaseUrl } from "../../agent-efficiency/scripts/lib/db-url.mjs";
import { findRepoRoot } from "../../agent-efficiency/scripts/lib/root.mjs";
import { assertReadOnlySql } from "../../agent-efficiency/scripts/lib/sql-readonly.mjs";

export function parseArgs(argv) {
  const out = { env: "prod", sql: "", migrations: false, counts: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--env") out.env = argv[++i];
    else if (arg === "--sql") out.sql = argv[++i];
    else if (arg === "--migrations") out.migrations = true;
    else if (arg === "--counts") out.counts = true;
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

export function countsSql(tables) {
  const names = tables?.length ? tables : ["users"];
  return names
    .map((table, index) => {
      const ident = table.replace(/[^a-zA-Z0-9_]/g, "");
      const prefix = index === 0 ? "" : "UNION ALL ";
      return `${prefix}SELECT '${ident}' AS table, count(*)::int AS n FROM ${ident}`;
    })
    .join("\n") + "\nORDER BY 1";
}

export function migrationsSql(table) {
  const ident = (table || "schema_migrations").replace(/[^a-zA-Z0-9_]/g, "");
  return `SELECT * FROM ${ident} ORDER BY 1`;
}

function runViaPsql(url, statements) {
  const results = [];
  for (const statement of statements) {
    const result = spawnSync(
      "psql",
      [url, "-v", "ON_ERROR_STOP=1", "-A", "-t", "-c", "BEGIN READ ONLY", "-c", statement, "-c", "COMMIT"],
      { encoding: "utf8" },
    );
    if (result.status !== 0) {
      throw new Error((result.stderr || result.stdout || "psql failed").trim().slice(0, 200));
    }
    results.push({ command: "SELECT", stdout: (result.stdout || "").trim() });
  }
  return results;
}

export async function runReadOnly({ sql, url }) {
  const statements = assertReadOnlySql(sql);
  const resolved = resolveDatabaseUrl(url);
  if (!resolved) throw new Error("DATABASE_URL is missing.");
  return { host: hostnameFromDatabaseUrl(resolved), results: runViaPsql(resolved, statements) };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: db:readonly [--env prod|staging|dev] [--sql SELECT...] [--migrations] [--counts]");
    process.exit(0);
  }
  const root = process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot();
  const config = loadConfig(root);
  if (!process.env.AGENT_EFFICIENCY_READONLY_INJECTED && config.secrets?.kind === "infisical") {
    const wrapper = path.join(root, ".cursor/skills/secrets-exec/scripts/secrets-exec.sh");
    const child = spawn(
      "bash",
      [wrapper, config.secrets.appDir || ".", "--env", args.env, "--", "node", fileURLToPath(import.meta.url), ...process.argv.slice(2)],
      {
        cwd: root,
        stdio: "inherit",
        env: { ...process.env, AGENT_EFFICIENCY_READONLY_INJECTED: "1", INFISICAL_REMOTE_OPS: "1" },
      },
    );
    child.on("exit", (code) => process.exit(code ?? 1));
    return;
  }

  const jobs = [];
  if (args.migrations) jobs.push(["migrations", migrationsSql(config.database.migrationsTable)]);
  if (args.counts) jobs.push(["counts", countsSql(config.database.countsTables)]);
  if (args.sql) jobs.push(["sql", args.sql]);
  if (!jobs.length) throw new Error("Pass --sql, --migrations, and/or --counts.");

  for (const [label, sql] of jobs) {
    const result = await runReadOnly({ sql });
    console.log(JSON.stringify({ ok: true, label, rowCount: result.results.length }, null, 2));
    for (const row of result.results) {
      if (row.stdout) console.log(row.stdout);
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`db:readonly: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
