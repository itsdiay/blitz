import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel) {
  return fs.readFileSync(path.join(repo, rel), "utf8");
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

test("implement-design coverage status words are matches / differs / not checked, never paired", () => {
  const skill = read("skills/implement-design/SKILL.md");
  const checklist = read("skills/implement-design/references/checklist.md");
  const rule = read("rules/implement-design.mdc");

  for (const [name, body] of [
    ["skill", skill],
    ["checklist", checklist],
    ["rule", rule],
  ]) {
    assert.match(body, /`matches`/, `${name} names matches`);
    assert.match(body, /differs:/, `${name} names differs:`);
    assert.match(body, /not checked/, `${name} names not checked`);
    assert.match(body, /never `paired`/i, `${name} forbids paired`);
    assert.doesNotMatch(body, /\|\s*paired\s*\|/i, `${name} table status paired`);
    assert.doesNotMatch(body, /status `paired`/i, `${name} status paired`);
    assert.doesNotMatch(body, /\bverified\b/, `${name} leftover verified status`);
  }

  assert.match(checklist, /Control-by-control audit/i);
  assert.match(checklist, /primary vs secondary vs ghost/i);
  assert.match(checklist, /gradient vs solid/i);
  assert.match(checklist, /full size/i);
  assert.match(checklist, /never.*thumbnail/i);
  assert.match(checklist, /fidelity-compare\.py/);
  assert.match(checklist, /--tolerance/);
  assert.match(skill, /fidelity-compare\.py/);
  assert.match(skill, /check-css-tokens\.mjs/);
  assert.match(skill, /Zero Undefined CSS Tokens/i);
  assert.match(skill, /Viewport-Pinning/i);
  assert.match(skill, /Repo-Local Skill Sync/i);
  assert.match(checklist, /check-css-tokens\.mjs/);
  assert.match(checklist, /Transient & empty states/i);
  assert.match(checklist, /Viewport pinning, focus hygiene/i);
  assert.match(rule, /check-css-tokens\.mjs/);
  assert.match(skill, /scripts\//);
});

test("implement-design stays app-agnostic", () => {
  const leak = /\breha\b|rehahealth|lagoon|clinician|patient|--acc-|\bprime\b|--p-/i;
  const hits = [];
  for (const file of walk(path.join(repo, "skills/implement-design"))) {
    if (file.endsWith(".test.mjs")) continue;
    const rel = path.relative(repo, file);
    if (leak.test(fs.readFileSync(file, "utf8"))) hits.push(rel);
  }
  const rule = read("rules/implement-design.mdc");
  if (leak.test(rule)) hits.push("rules/implement-design.mdc");
  assert.deepEqual(hits, []);
});

test("implement-design specifies parallel processes and one PR per update", () => {
  const skill = read("skills/implement-design/SKILL.md");
  const rule = read("rules/implement-design.mdc");
  const checklist = read("skills/implement-design/references/checklist.md");

  for (const [name, body] of [
    ["skill", skill],
    ["rule", rule],
    ["checklist", checklist],
  ]) {
    assert.match(body, /one PR per update/i, `${name} specifies one PR per update`);
    assert.match(body, /isolated (?:git )?worktrees?/i, `${name} specifies isolated worktrees`);
    assert.match(body, /pr-<update-id>/i, `${name} specifies update-scoped screenshot prefix`);
  }
  assert.match(rule, /spin off parallel subagents/i);
  assert.match(skill, /spin off parallel subagents/i);
});

test("animations are proven by the script, never by review or by hand", () => {
  const skill = read("skills/implement-design/SKILL.md");
  const rule = read("rules/implement-design.mdc");
  const motion = read("skills/implement-design/references/motion.md");
  const sync = read("recipes/grok-claude-design-handoff/templates/skills/design-sync/SKILL.md");
  const guard = read("recipes/grok-claude-design-handoff/templates/motion-guard.yml");

  for (const body of [skill, rule, motion, guard]) assert.match(body, /motion:check/);
  assert.match(sync, /motion-check\.mjs record/);
  assert.match(motion, /no AI and no video/);
  assert.match(guard, /check --changed/);
});
