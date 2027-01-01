import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), "utf8");
}

test("pull-request skill owns the workflow and the rule is a stub", () => {
  const skill = read("skills/pull-request/SKILL.md");
  const rule = read("rules/pull-requests.mdc");
  const evidence = read("skills/pull-request/references/visual-evidence.md");

  assert.match(skill, /^name: pull-request$/m);
  assert.match(skill, /committing\s+or pushing to a PR/i);
  assert.match(skill, /references\/visual-evidence\.md/);
  assert.match(skill, /yarn typecheck/);
  assert.match(skill, /Push and open or update the PR before local typecheck or lint/);
  assert.match(skill, /fixup commit/);
  assert.doesNotMatch(skill, /Before `git push`, `gh pr create`/);
  assert.match(skill, /gh pr view --json state,headRefName,url,title/);
  assert.match(skill, /git push -u origin HEAD/);
  assert.match(skill, /ManagePullRequest/);
  assert.match(skill, /<repo> -> <PR title> #<PR number>/);
  assert.match(skill, /references\/states\//);
  assert.match(skill, /\/feature-map/);
  assert.match(skill, /\/data-map/);
  assert.match(skill, /\/state-map/);
  assert.doesNotMatch(skill, /states\.md/);
  assert.doesNotMatch(skill, /git worktree add --orphan/);

  for (const phrase of [
    "pr-screenshots",
    "?raw=true",
    "raw.githubusercontent.com",
    "local-dev.md",
    "/setup-local-dev",
    "yarn shot",
    "/visual-qa",
    "## Before vs After",
    "/web-perf-investigate",
    "page.screenshot()",
    "visible plain-text line directly above every screenshot",
    "GitHub does not display",
    "[Cursor](…) · [GitHub](…)",
  ]) {
    assert.match(evidence, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), phrase);
  }

  assert.match(skill, /visible plain-text line/);
  assert.match(skill, /recipes\/pr-screenshots-guard\/RECIPE\.md/);
  assert.match(skill, /Accept: application\/vnd\.github\.html\+json/);
  assert.match(skill, /\[Cursor\]\(…\) · \[GitHub\]\(…\)/);

  const ruleLines = rule.trimEnd().split("\n").length;
  assert.ok(ruleLines <= 16, `stub is ${ruleLines} lines`);
  assert.match(rule, /skills\/pull-request\/SKILL\.md/);
  assert.match(rule, /yarn typecheck/);
  assert.match(rule, /Push and open or update the PR first/);
  assert.doesNotMatch(rule, /Before `git push` or opening or updating a PR, run `yarn typecheck`/);
  assert.match(rule, /Never push directly to `main`/);
  assert.match(rule, /explicitly asks to merge in that turn/);
  assert.doesNotMatch(rule, /§\d/);
  assert.doesNotMatch(rule, /## \d/);
  assert.doesNotMatch(rule, /states\.md/);
  assert.doesNotMatch(rule, /pr-screenshots/);
});
