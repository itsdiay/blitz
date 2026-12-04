import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "ci-gate.mjs",
);

function runGate(env) {
  return spawnSync(process.execPath, [script], {
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

test("ci-gate falls open on pull_request", () => {
  const result = runGate({
    GITHUB_EVENT_NAME: "pull_request",
    GITHUB_SHA: "abc",
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_TOKEN: "unused",
    GITHUB_OUTPUT: "",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /skip=false/);
});

test("ci-gate falls open when push env is incomplete", () => {
  const result = runGate({
    GITHUB_EVENT_NAME: "push",
    GITHUB_SHA: "",
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_TOKEN: "unused",
    GITHUB_OUTPUT: "",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /skip=false/);
});
