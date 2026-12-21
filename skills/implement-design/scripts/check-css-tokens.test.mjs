import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { checkCssTokens } from "./check-css-tokens.mjs";

function makeFixture(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "css-tokens-"));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return dir;
}

test("checkCssTokens passes when all tokens are defined across tokens.css and app.css", () => {
  const dir = makeFixture({
    "styles/tokens.css":
      ":root { --ui-bg: #111; --ui-ink: #eee; --ui-text: #bbb; --ui-accent: #d83; }",
    "styles/app.css":
      ":root { --ui-accent-soft: color-mix(in srgb, var(--ui-accent) 16%, transparent); }\nbody { background: var(--ui-bg); color: var(--ui-text); }",
    "components/Card.tsx":
      'export const Card = () => <div style={{ color: "var(--ui-ink)", background: "var(--ui-accent-soft)" }} />;',
  });
  try {
    const res = checkCssTokens({
      cwd: dir,
      tokens: ["styles/tokens.css"],
      src: ["."],
    });
    assert.equal(res.ok, true);
    assert.deepEqual(res.errors, []);
    assert.deepEqual(res.prefixes, ["--ui-"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("checkCssTokens flags undefined tokens in CSS and TSX with line numbers and suggestions", () => {
  const dir = makeFixture({
    "styles/tokens.css":
      ":root { --ui-bg: #111; --ui-ink: #eee; --ui-text: #bbb; --ui-line: #333; }",
    "styles/app.css": ".note {\n  color: var(--ui-ink-sof);\n}\n",
    "components/Badge.tsx":
      'export const Badge = () => <span style={{ color: "var(--ui-missing)" }} />;\n',
  });
  try {
    const res = checkCssTokens({
      cwd: dir,
      tokens: ["styles/tokens.css"],
      src: ["."],
      prefixes: ["--ui-"],
    });
    assert.equal(res.ok, false);
    assert.equal(res.errors.length, 2);
    assert.equal(res.errors[0].file, "components/Badge.tsx");
    assert.equal(res.errors[0].line, 1);
    assert.equal(res.errors[0].token, "--ui-missing");
    assert.equal(res.errors[1].file, "styles/app.css");
    assert.equal(res.errors[1].line, 2);
    assert.equal(res.errors[1].token, "--ui-ink-sof");
    assert.equal(res.errors[1].suggestion, "--ui-ink");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("checkCssTokens ignores unrelated prefixes and honours --allow-fallback", () => {
  const dir = makeFixture({
    "styles/tokens.css": ":root { --ui-bg: #111; --ui-ink: #eee; --ui-text: #bbb; }",
    "styles/app.css": [
      ".x { width: var(--radix-popover-trigger-width); }",
      ".y { color: var(--ui-soft, #999); }",
      ".z { background: var(--ui-nope); }",
    ].join("\n"),
  });
  try {
    const strict = checkCssTokens({
      cwd: dir,
      tokens: ["styles/tokens.css"],
      src: ["."],
      prefixes: ["--ui-"],
    });
    assert.equal(strict.ok, false);
    assert.deepEqual(
      strict.errors.map((e) => e.token),
      ["--ui-soft", "--ui-nope"],
    );

    const lenient = checkCssTokens({
      cwd: dir,
      tokens: ["styles/tokens.css"],
      src: ["."],
      prefixes: ["--ui-"],
      allowFallback: true,
    });
    assert.equal(lenient.ok, false);
    assert.deepEqual(
      lenient.errors.map((e) => e.token),
      ["--ui-nope"],
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
