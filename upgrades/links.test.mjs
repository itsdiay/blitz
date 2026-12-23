import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const upgradesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)));

function markdownFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownFiles(full));
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

function stripFences(text) {
  return text.replace(/```[\s\S]*?```/g, "");
}

test("upgrade markdown links resolve", () => {
  const missing = [];
  for (const file of markdownFiles(upgradesDir)) {
    const body = stripFences(fs.readFileSync(file, "utf8"));
    for (const match of body.matchAll(/\]\(([^)\s]+)\)/g)) {
      const raw = match[1];
      if (
        raw.startsWith("http://") ||
        raw.startsWith("https://") ||
        raw.startsWith("mailto:") ||
        raw.startsWith("#") ||
        raw.includes("<")
      ) {
        continue;
      }
      const target = raw.split("#")[0];
      if (!target) continue;
      const resolved = path.resolve(path.dirname(file), target);
      if (!fs.existsSync(resolved)) {
        missing.push(`${path.relative(upgradesDir, file)} -> ${raw}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});
