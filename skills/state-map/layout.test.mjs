import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), "utf8");
}

test("state map is a directory of scope files plus an index", () => {
  const skill = read("skills/state-map/SKILL.md");
  assert.match(skill, /references\/states\//);
  assert.match(skill, /README\.md` in that directory is the index/);
  assert.match(skill, /## How to scope/);
  assert.match(skill, /## When to split/);
  assert.match(skill, /crosses files is a row in \*\*both\*\* tables/);
  assert.doesNotMatch(skill, /one living file/);

  const readmeRow = read("README.md").split("\n").find((line) => line.startsWith("| `state-map` |"));
  assert.ok(readmeRow, "README row");
  assert.match(readmeRow, /one file per domain or feature area/);
  assert.doesNotMatch(readmeRow, /one living file/);

  const repoRules = read("rules/repo-rules.mdc");
  assert.match(repoRules, /references\/states\//);
  assert.doesNotMatch(repoRules, /states\.md/);
  assert.doesNotMatch(repoRules, /one file at/);

  const prSkill = read("skills/pull-request/SKILL.md");
  assert.match(prSkill, /references\/states\//);
  assert.doesNotMatch(prSkill, /states\.md/);

  const prRule = read("rules/pull-requests.mdc");
  assert.match(prRule, /skills\/pull-request\/SKILL\.md/);
  assert.doesNotMatch(prRule, /states\.md/);
});
