#!/usr/bin/env node
/**
 * CI / local Pipeline Map check.
 *
 * Default: validates Pipeline Map index, frontmatter, required headings,
 * Mermaid decision trees, and that every `globs:` entry matches >= 1 real file.
 *
 * `--diff`: also checks that whenever any non-test, non-`__evals__` file matching
 * a pipeline's `globs:` changes between `--base` (or BASE_SHA) and `--head`
 * (or HEAD_SHA, default HEAD), that pipeline's README.md is updated in the same diff.
 */
import { execFileSync } from "node:child_process";
import { REPO_ROOT, checkPipelineMapDiff, validatePipelineMap } from "./lib/pipeline-map.mjs";

function fail(errors) {
  const prefix = process.env.GITHUB_ACTIONS === "true" ? "::error::" : "";
  for (const error of errors) {
    console.error(`${prefix}pipeline-map:check: ${error}`);
  }
  process.exit(1);
}

function getArg(args, flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 ? args[idx + 1] : "";
}

const structural = validatePipelineMap({ repoRoot: REPO_ROOT });
if (!structural.ok) fail(structural.errors);

const args = process.argv.slice(2);
const runDiff = args.includes("--diff");

if (!runDiff) {
  console.log(
    `pipeline-map:check passed (${structural.checkedPipelines} pipeline doc(s) validated).`,
  );
  process.exit(0);
}

const baseSha = process.env.BASE_SHA || getArg(args, "--base");
const headSha = process.env.HEAD_SHA || getArg(args, "--head") || "HEAD";
if (!baseSha) {
  fail(["--diff requires BASE_SHA or --base <sha>."]);
}

let diffOut = "";
try {
  diffOut = execFileSync("git", ["diff", "--name-only", baseSha, headSha], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
} catch (error) {
  fail([`git diff failed for ${baseSha}..${headSha}: ${error.message}`]);
}

const changedFiles = diffOut
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);

const diffCheck = checkPipelineMapDiff({ repoRoot: REPO_ROOT, changedFiles });
if (!diffCheck.ok) fail(diffCheck.errors);

console.log(
  `pipeline-map:check --diff passed (${diffCheck.matchedPipelines.length} touched pipeline(s) documented).`,
);
