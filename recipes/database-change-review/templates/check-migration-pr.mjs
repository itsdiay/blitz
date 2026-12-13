#!/usr/bin/env node
/**
 * CI / local check. No DATABASE_URL and no hosted database.
 *
 * When the PR diff adds or edits <migrations-dir>/*.sql, require
 * ## Database change with the headings in .cursor/rules/pull-request-body.mdc.
 *
 * Reads PR_BODY, BASE_SHA or --base, and optional --body-file.
 * Fill MIGRATIONS_DIR in ./lib/migration-pr.mjs before copying this file to
 * scripts/check-migration-pr.mjs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addedSqlFromUnifiedDiff,
  checkMigrationPrBody,
  sqlMigrationFiles,
} from "./lib/migration-pr.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fail(errors) {
  for (const error of errors) {
    console.error(`migration-pr: ${error}`);
  }
  process.exit(1);
}

function git(args) {
  return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
}

const args = process.argv.slice(2);
const bodyFileIdx = args.indexOf("--body-file");
const bodyFile = bodyFileIdx >= 0 ? args[bodyFileIdx + 1] : null;
const baseIdx = args.indexOf("--base");
const baseSha = process.env.BASE_SHA || (baseIdx >= 0 ? args[baseIdx + 1] : "") || "";

const body = bodyFile
  ? fs.readFileSync(bodyFile, "utf8")
  : process.env.PR_BODY || "";

if (!baseSha) {
  fail(["migration-pr needs BASE_SHA or --base <sha> for the PR diff."]);
}

const changedFiles = git(["diff", "--name-only", `${baseSha}...HEAD`])
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean);
const sqlFiles = sqlMigrationFiles(changedFiles);
let addedSql = "";
if (sqlFiles.length) {
  const diff = git(["diff", "--unified=0", `${baseSha}...HEAD`, "--", ...sqlFiles]);
  addedSql = addedSqlFromUnifiedDiff(diff);
}

const gate = checkMigrationPrBody({ body, changedFiles, addedSql });
if (gate.skipped) {
  console.log("migration-pr: no migration SQL changed; omit ## Database change.");
  process.exit(0);
}
if (!gate.ok) fail(gate.errors);
console.log(`migration-pr: ## Database change matches a ${gate.tier} migration.`);
