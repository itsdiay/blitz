#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../agent-efficiency/scripts/lib/config.mjs";
import { git } from "../../agent-efficiency/scripts/lib/github.mjs";
import { findRepoRoot } from "../../agent-efficiency/scripts/lib/root.mjs";

const DATA_MAP_UPDATED = /data-map:\s+updated\s+\S+/i;
const DATA_MAP_ANY = /data-map:\s+/i;

export function schemaFilesChanged(files, schemaPaths) {
  const globs = (schemaPaths || []).map((row) => row.replace(/\\/g, "/"));
  return files.some((file) => {
    const normalized = file.replace(/\\/g, "/");
    return globs.some((pattern) => {
      if (pattern.endsWith("/**") || pattern.endsWith("/**/*")) {
        const prefix = pattern.replace(/\/\*\*$/, "").replace(/\/\*\*\/\*$/, "");
        return normalized === prefix || normalized.startsWith(`${prefix}/`);
      }
      if (pattern.includes("**")) {
        const prefix = pattern.split("**")[0].replace(/\/$/, "");
        return normalized.startsWith(prefix);
      }
      return normalized === pattern || normalized.startsWith(`${pattern}/`);
    });
  });
}

export function checkPrBody(body, { schemaChanged, requireDataMap }) {
  const text = body || "";
  const heading = /^## Database changes\s*$/m;
  if (!schemaChanged) {
    return { ok: true, required: false };
  }
  if (!heading.test(text)) {
    return {
      ok: false,
      required: true,
      error:
        "PR body missing `## Database changes`.\nFix: add that heading (schema/migration PRs only) with tables changed and, if the data map was updated, `data-map: updated <domain>`.",
    };
  }
  if (!requireDataMap) return { ok: true, required: true };
  const after = text.split(/^## Database changes\s*$/m)[1] ?? "";
  const section = after.split(/^## /m)[0];
  if (DATA_MAP_ANY.test(section) && !DATA_MAP_UPDATED.test(section)) {
    return {
      ok: false,
      required: true,
      error:
        "PR body `## Database changes` has a malformed `data-map:` line.\nFix: use `data-map: updated <domain(s)>` when the map changed, or omit the line when it did not.",
    };
  }
  return { ok: true, required: true };
}

export function readPrBody({ bodyFile, stdin } = {}) {
  if (bodyFile) return fs.readFileSync(bodyFile, "utf8");
  if (process.env.PR_BODY) return process.env.PR_BODY;
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (eventPath && fs.existsSync(eventPath)) {
    const event = JSON.parse(fs.readFileSync(eventPath, "utf8"));
    return event.pull_request?.body ?? event.issue?.body ?? "";
  }
  if (stdin) return fs.readFileSync(0, "utf8");
  return null;
}

export function changedFiles(root, base) {
  const committed = git(root, ["diff", "--name-only", `${base}...HEAD`], { allowFail: true });
  const unstaged = git(root, ["diff", "--name-only"], { allowFail: true });
  const staged = git(root, ["diff", "--name-only", "--cached"], { allowFail: true });
  return [...new Set(`${committed}\n${unstaged}\n${staged}`
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean))];
}

export function resolveBase(root, explicit) {
  if (explicit) return explicit;
  if (process.env.BASE_SHA) return process.env.BASE_SHA;
  const originMain = git(root, ["rev-parse", "--verify", "origin/main"], { allowFail: true });
  if (originMain) return originMain;
  const main = git(root, ["rev-parse", "--verify", "main"], { allowFail: true });
  return main || "HEAD";
}

function main() {
  const argv = process.argv.slice(2);
  const args = { bodyFile: null, base: null, root: process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot() };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--body-file") args.bodyFile = argv[++i];
    else if (argv[i] === "--base") args.base = argv[++i];
    else if (argv[i] === "--root") args.root = argv[++i];
  }
  const config = loadConfig(args.root);
  const base = resolveBase(args.root, args.base);
  const files = changedFiles(args.root, base);
  const schemaChanged = schemaFilesChanged(files, config.schemaPaths);
  const body = readPrBody({ bodyFile: args.bodyFile });
  if (body == null) {
    if (schemaChanged) {
      console.log("verify: schema/migrations changed; pass --body-file <pr-body> to lint the Database changes section.");
      process.exit(0);
    }
    console.log("verify: no schema/migrations change; omit the PR body Database changes section.");
    process.exit(0);
  }
  const requireDataMap = fs.existsSync(path.join(args.root, ".cursor/skills/data-map"))
    || Boolean(config.checks.extra?.includes("data-map:check"));
  const result = checkPrBody(body, { schemaChanged, requireDataMap });
  if (!result.ok) {
    console.error(result.error);
    process.exit(1);
  }
  console.log(result.required ? "verify: PR body Database changes section ok" : "verify: PR body Database changes section omitted (no schema change)");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
