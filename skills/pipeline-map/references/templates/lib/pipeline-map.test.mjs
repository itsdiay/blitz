import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  PIPELINES_REL_DIR,
  checkPipelineMapDiff,
  isTestOrEvalFile,
  matchesGlob,
  parsePipelineFrontmatter,
  validatePipelineMap,
} from "./pipeline-map.mjs";

function makeTempRepo() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "blitz-pipeline-map-test-"));
}

function writeFile(root, rel, content) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
}

function validDoc({
  id = "sample-pipe",
  status = "production",
  globs = ["packages/ai/src/sample.ts"],
  includeMermaid = true,
  omitHeading = null,
} = {}) {
  const mermaid = includeMermaid ? "```mermaid\nflowchart TD\n  A --> B\n```" : "No diagram yet.";
  const sections = [
    ["## Purpose & Scope", "Sample pipeline."],
    ["## Decision Tree", mermaid],
    ["## Models & Tiers", "Tier 0 only."],
    ["## Inputs & Outputs", "In -> Out."],
    ["## Artifacts & Evals", "See artifacts."],
  ]
    .filter(([h]) => h !== omitHeading)
    .map(([h, b]) => `${h}\n\n${b}`)
    .join("\n\n");

  return [
    "---",
    `pipeline_id: ${id}`,
    "version: v1",
    `status: ${status}`,
    "feature_flags:",
    "  - sample_flag",
    "globs:",
    ...globs.map((g) => `  - ${g}`),
    "---",
    "",
    "# Sample",
    "",
    sections,
    "",
  ].join("\n");
}

test("parses scalar and list YAML frontmatter", () => {
  const parsed = parsePipelineFrontmatter(
    validDoc({ globs: ["packages/ai/src/a.ts", "packages/ai/src/sub/**"] }),
  );
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.data, {
    pipeline_id: "sample-pipe",
    version: "v1",
    status: "production",
    feature_flags: ["sample_flag"],
    globs: ["packages/ai/src/a.ts", "packages/ai/src/sub/**"],
  });
});

test("matches exact, single-star, and globstar patterns", () => {
  assert.equal(matchesGlob("packages/ai/src/a.ts", "packages/ai/src/a.ts"), true);
  assert.equal(matchesGlob("packages/ai/src/b.ts", "packages/ai/src/a.ts"), false);
  assert.equal(matchesGlob("packages/ai/src/foo.ts", "packages/ai/src/*.ts"), true);
  assert.equal(matchesGlob("packages/ai/src/nested/foo.ts", "packages/ai/src/*.ts"), false);
  assert.equal(matchesGlob("packages/ai/src/nested/deep/foo.ts", "packages/ai/src/**"), true);
});

test("identifies test and eval files to exclude from doc-update enforcement", () => {
  assert.equal(isTestOrEvalFile("packages/ai/src/foo.test.ts"), true);
  assert.equal(isTestOrEvalFile("packages/ai/src/foo.spec.mjs"), true);
  assert.equal(isTestOrEvalFile("packages/ai/src/__evals__/evalCases.ts"), true);
  assert.equal(isTestOrEvalFile("packages/ai/src/foo.ts"), false);
});

test("validates a well-formed pipeline map repo", () => {
  const root = makeTempRepo();
  try {
    writeFile(root, "packages/ai/src/sample.ts", "export const ok = true;\n");
    writeFile(root, `${PIPELINES_REL_DIR}/README.md`, "# Index\n- sample-pipe\n");
    writeFile(root, `${PIPELINES_REL_DIR}/sample-pipe/README.md`, validDoc());
    const res = validatePipelineMap({ repoRoot: root });
    assert.equal(res.ok, true);
    assert.equal(res.checkedPipelines, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("flags missing headings, missing mermaid diagram, and unmatched globs", () => {
  const root = makeTempRepo();
  try {
    writeFile(root, `${PIPELINES_REL_DIR}/README.md`, "# Index\n- sample-pipe\n");
    writeFile(
      root,
      `${PIPELINES_REL_DIR}/sample-pipe/README.md`,
      validDoc({
        globs: ["packages/ai/src/does-not-exist.ts"],
        includeMermaid: false,
        omitHeading: "## Inputs & Outputs",
      }),
    );
    const res = validatePipelineMap({ repoRoot: root });
    assert.equal(res.ok, false);
    assert.equal(
      res.errors.some((e) => e.includes("matches zero files")),
      true,
    );
    assert.equal(
      res.errors.some((e) => e.includes("## Inputs & Outputs")),
      true,
    );
    assert.equal(
      res.errors.some((e) => e.includes("```mermaid")),
      true,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("fails diff guard when pipeline logic changes without updating its README", () => {
  const root = makeTempRepo();
  try {
    writeFile(root, "packages/ai/src/sample.ts", "export const ok = true;\n");
    writeFile(root, `${PIPELINES_REL_DIR}/sample-pipe/README.md`, validDoc());
    const res = checkPipelineMapDiff({
      repoRoot: root,
      changedFiles: ["packages/ai/src/sample.ts"],
    });
    assert.equal(res.ok, false);
    assert.ok(res.errors[0].includes("sample-pipe"));
    assert.ok(res.errors[0].includes(`${PIPELINES_REL_DIR}/sample-pipe/README.md`));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("passes diff guard when pipeline README is updated or only test/eval files changed", () => {
  const root = makeTempRepo();
  try {
    writeFile(root, "packages/ai/src/sample.ts", "export const ok = true;\n");
    writeFile(
      root,
      `${PIPELINES_REL_DIR}/sample-pipe/README.md`,
      validDoc({ globs: ["packages/ai/src/**"] }),
    );
    const updated = checkPipelineMapDiff({
      repoRoot: root,
      changedFiles: ["packages/ai/src/sample.ts", `${PIPELINES_REL_DIR}/sample-pipe/README.md`],
    });
    assert.equal(updated.ok, true);

    const testsOnly = checkPipelineMapDiff({
      repoRoot: root,
      changedFiles: ["packages/ai/src/sample.test.ts", "packages/ai/src/__evals__/evalCases.ts"],
    });
    assert.equal(testsOnly.ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
