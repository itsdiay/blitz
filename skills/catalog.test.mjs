import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = path.join(repoRoot, "skills");
const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
const recipesReadme = fs.readFileSync(path.join(repoRoot, "recipes", "README.md"), "utf8");
const upgradesReadme = fs.readFileSync(path.join(repoRoot, "upgrades", "README.md"), "utf8");

function skillNames() {
  return fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(skillsDir, name, "SKILL.md")))
    .sort();
}

function recipeNames() {
  const recipesDir = path.join(repoRoot, "recipes");
  return fs
    .readdirSync(recipesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(recipesDir, name, "RECIPE.md")))
    .sort();
}

function upgradeNames() {
  const upgradesDir = path.join(repoRoot, "upgrades");
  return fs
    .readdirSync(upgradesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(upgradesDir, name, "UPGRADE.md")))
    .sort();
}

test("every skill is named in the README table and its frontmatter", () => {
  const names = skillNames();
  assert.ok(names.length >= 16);
  const skillsSection = readme.split("## Skills index")[0];
  const tableNames = [...skillsSection.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1]).sort();
  assert.deepEqual(tableNames, names);
  for (const name of names) {
    const body = fs.readFileSync(path.join(skillsDir, name, "SKILL.md"), "utf8");
    assert.match(body, new RegExp(`^name: ${name}$`, "m"), `${name} frontmatter`);
  }
});

test("every recipe is named in both indexes", () => {
  const names = recipeNames();
  assert.ok(names.includes("yarn-monorepo-scaffold"));
  assert.ok(names.includes("gcp-gke-infra"));
  assert.ok(names.includes("railway-infra"));
  assert.ok(names.includes("grok-cloud-agent-toolkit"));
  for (const name of names) {
    assert.match(recipesReadme, new RegExp(`\\[\\\`${name}\\\`\\]\\(${name}/RECIPE\\.md\\)`), `${name} recipes index`);
    assert.match(readme, new RegExp(`recipes/${name}/RECIPE\\.md`), `${name} README`);
  }
});

test("every upgrade is named in both indexes", () => {
  const names = upgradeNames();
  assert.ok(names.includes("ts-typecheck-ci"));
  for (const name of names) {
    assert.match(upgradesReadme, new RegExp(`\\[\\\`${name}\\\`\\]\\(${name}/UPGRADE\\.md\\)`), `${name} upgrades index`);
    assert.match(readme, new RegExp(`upgrades/${name}/UPGRADE\\.md`), `${name} README`);
  }
});
