#!/usr/bin/env node
/**
 * Local stand-in for CI Checks plus PR-body / migration gates.
 *
 *   yarn verify
 *   yarn verify:changed
 *   yarn verify --body-file /tmp/pr-body.md
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, runCommandFor } from "../../agent-efficiency/scripts/lib/config.mjs";
import { hasScript, readPackageJson } from "../../agent-efficiency/scripts/lib/package-json.mjs";
import { findRepoRoot } from "../../agent-efficiency/scripts/lib/root.mjs";
import { changedFiles, resolveBase } from "./check-pr-body.mjs";

export function parseArgs(argv) {
  const out = { changed: false, bodyFile: null, base: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--changed") out.changed = true;
    else if (arg === "--body-file") out.bodyFile = argv[++i];
    else if (arg === "--base") out.base = argv[++i];
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

export function workspaceFor(file, workspaces) {
  const normalized = file.replace(/\\/g, "/");
  for (const workspace of workspaces || []) {
    if (normalized.startsWith(workspace.pathPrefix)) return workspace.id;
  }
  if (normalized.startsWith("packages/")) return "packages";
  return "other";
}

function run(root, label, command) {
  console.log(`\nverify: ${label}\n  ${command}`);
  const result = spawnSync(command, {
    cwd: root,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (result.status !== 0) {
    throw new Error(`${label} failed (exit ${result.status ?? 1})`);
  }
}

function maybeRun(root, pkg, pm, scriptName, label) {
  if (!scriptName || !hasScript(pkg, scriptName)) {
    console.log(`verify: skip ${label} (no ${scriptName || "script"} in package.json)`);
    return;
  }
  run(root, label, runCommandFor(pm, scriptName));
}

function runPrBody(root, base, bodyFile) {
  const installed = path.join(root, ".cursor/skills/verify/scripts/check-pr-body.mjs");
  const fallback = fileURLToPath(new URL("./check-pr-body.mjs", import.meta.url));
  const script = fs.existsSync(installed) ? installed : fallback;
  const args = ["node", script, "--base", base];
  if (bodyFile) args.push("--body-file", bodyFile);
  run(root, "PR body / schema gate", args.map((part) => JSON.stringify(part)).join(" "));
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log("Usage: verify [--changed] [--body-file FILE] [--base SHA]");
    return 0;
  }
  const root = process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot();
  const config = loadConfig(root);
  const pkg = readPackageJson(root);
  const pm = config.packageManager;
  const base = resolveBase(root, args.base);

  if (args.changed) {
    const files = changedFiles(root, base);
    const workspaces = new Set(files.map((file) => workspaceFor(file, config.workspaces)));
    console.log(`verify:changed ${files.length} files vs ${base}: ${[...workspaces].join(", ") || "(none)"}`);
    if (files.length && !workspaces.has("other") && workspaces.size > 0) {
      maybeRun(root, pkg, pm, config.checks.typecheck, "typecheck");
      maybeRun(root, pkg, pm, config.checks.test, "test");
      for (const extra of config.checks.extra || []) maybeRun(root, pkg, pm, extra, extra);
      runPrBody(root, base, args.bodyFile);
      console.log("\nverify:changed ok");
      return 0;
    }
    console.log("verify:changed falling back to full verify");
  }

  for (const extra of config.checks.extra || []) maybeRun(root, pkg, pm, extra, extra);
  maybeRun(root, pkg, pm, config.checks.typecheck, "typecheck");
  maybeRun(root, pkg, pm, config.checks.lint, "lint");
  maybeRun(root, pkg, pm, config.checks.test, "test");
  maybeRun(root, pkg, pm, config.checks.build, "build");
  runPrBody(root, base, args.bodyFile);
  console.log("\nverify: ok");
  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    process.exit(main());
  } catch (error) {
    console.error(`verify: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}
