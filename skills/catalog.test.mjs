import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const skillsDir = path.dirname(fileURLToPath(import.meta.url));
const readme = fs.readFileSync(path.join(skillsDir, "..", "README.md"), "utf8");

function skillNames() {
  return fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(skillsDir, name, "SKILL.md")))
    .sort();
}

test("every skill is named in the README table and its frontmatter", () => {
  const names = skillNames();
  assert.ok(names.length >= 21);
  for (const name of names) {
    const body = fs.readFileSync(path.join(skillsDir, name, "SKILL.md"), "utf8");
    assert.match(body, new RegExp(`^name: ${name}$`, "m"), `${name} frontmatter`);
    assert.match(readme, new RegExp(`^\\| \`${name}\` \\|`, "m"), `${name} README row`);
  }
});
