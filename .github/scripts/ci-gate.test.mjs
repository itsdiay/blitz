import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  allFilesMatchSkipPaths,
  matchesSkipPaths,
  parseSkipPaths,
} from "./ci-gate.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, "ci-gate.mjs");
const templateScript = path.resolve(
  here,
  "../../recipes/yarn-monorepo-scaffold/templates/ci-gate.mjs",
);

const DEFAULT_SKIP_PATHS = [
  ".design/**",
  "planning/scratch/**",
  "docs/**/*.md",
  "README.md",
  "AGENTS.md",
  "CLAUDE.md",
].join("\n");

function runGate(env, target = script) {
  return spawnSync(process.execPath, [target], {
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

function runGateAgainstServer(env, target = script) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, [target], {
      env: { ...process.env, ...env },
    });
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    proc.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    proc.on("error", reject);
    proc.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function parseOutput(filePath) {
  const out = {};
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx > 0) {
      out[line.slice(0, idx)] = line.slice(idx + 1);
    }
  }
  return out;
}

async function withMockServer(handler, fn) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const response = handler(url.pathname, url.searchParams, req);
    const status = response?.status ?? 404;
    const body = response?.body ?? { message: "not found" };
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "blitz-ci-gate-"));
  const outputPath = path.join(tmpDir, "github_output");
  try {
    await fn({ baseUrl, outputPath });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

test("ci-gate falls open on pull_request when CI_GATE_SKIP_PATHS is unset", () => {
  const result = runGate({
    GITHUB_EVENT_NAME: "pull_request",
    GITHUB_SHA: "abc",
    GITHUB_REPOSITORY: "owner/repo",
    GITHUB_TOKEN: "unused",
    GITHUB_OUTPUT: "",
    CI_GATE_SKIP_PATHS: "",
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
    CI_GATE_SKIP_PATHS: "",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /skip=false/);
});

test("parseSkipPaths ignores blanks and comments and splits commas/newlines", () => {
  const parsed = parseSkipPaths(`
    # Design handoffs
    .design/**, planning/scratch/**

    README.md
  `);
  assert.deepEqual(parsed, [".design/**", "planning/scratch/**", "README.md"]);
});

test("matchesSkipPaths matches allowed paths and rejects non-matching paths", () => {
  const patterns = parseSkipPaths(DEFAULT_SKIP_PATHS);

  const positive = [
    ".design/handoff/updates/README.md",
    ".design/a/b/c.dc.html",
    "./.design/a/b/c.dc.html",
    "planning/scratch/notes.txt",
    "docs/guide.md",
    "docs/a/b/guide.md",
    "README.md",
    "AGENTS.md",
    "CLAUDE.md",
  ];
  for (const file of positive) {
    assert.equal(matchesSkipPaths(file, patterns), true, `expected match: ${file}`);
  }

  const negative = [
    ".design-other/foo.ts",
    "apps/web/README.md",
    "docs/script.js",
    ".agents/skills/data-map/references/domains/core-trading.md",
    "packages/db/src/schema.ts",
  ];
  for (const file of negative) {
    assert.equal(matchesSkipPaths(file, patterns), false, `expected mismatch: ${file}`);
  }
});

test("allFilesMatchSkipPaths checks empty lists, mixed lists, and renames", () => {
  const patterns = parseSkipPaths(DEFAULT_SKIP_PATHS);

  assert.deepEqual(allFilesMatchSkipPaths([], patterns), { matched: false });
  assert.deepEqual(
    allFilesMatchSkipPaths(
      [{ filename: ".design/handoff/updates/README.md" }, { filename: "docs/a/b.md" }],
      patterns,
    ),
    { matched: true },
  );
  assert.deepEqual(
    allFilesMatchSkipPaths(
      [{ filename: ".design/a.md" }, { filename: "apps/web/src/App.tsx" }],
      patterns,
    ),
    { matched: false, firstMismatch: "apps/web/src/App.tsx" },
  );
  assert.deepEqual(
    allFilesMatchSkipPaths(
      [{ filename: ".design/App.tsx", previous_filename: "apps/web/src/App.tsx" }],
      patterns,
    ),
    { matched: false, firstMismatch: "apps/web/src/App.tsx" },
  );
});

test("ci-gate skips pull_request when paginated files all match CI_GATE_SKIP_PATHS", async () => {
  const page1 = Array.from({ length: 100 }, (_, i) => ({
    filename: `.design/handoff/file-${i}.dc.html`,
  }));
  const page2 = [
    { filename: ".design/handoff/README.md" },
    { filename: "docs/notes/overview.md" },
  ];

  await withMockServer(
    (pathname, searchParams) => {
      if (pathname === "/repos/owner/repo/pulls/30") {
        return { status: 200, body: { changed_files: 102 } };
      }
      if (pathname === "/repos/owner/repo/pulls/30/files") {
        const page = Number(searchParams.get("page"));
        if (page === 1) return { status: 200, body: page1 };
        if (page === 2) return { status: 200, body: page2 };
      }
      return { status: 404, body: {} };
    },
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer({
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_API_URL: baseUrl,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: outputPath,
        CI_GATE_PR_NUMBER: "30",
        CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
      });
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "true");
      assert.match(output.reason, /PR #30: all 102 changed files match CI_GATE_SKIP_PATHS/);
    },
  );
});

test("ci-gate template also skips pull_request when all files match CI_GATE_SKIP_PATHS", async () => {
  await withMockServer(
    (pathname) => {
      if (pathname === "/repos/owner/repo/pulls/42") {
        return { status: 200, body: { changed_files: 1 } };
      }
      if (pathname === "/repos/owner/repo/pulls/42/files") {
        return { status: 200, body: [{ filename: ".design/handoff/updates/README.md" }] };
      }
      return { status: 404, body: {} };
    },
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer(
        {
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_API_URL: baseUrl,
          GITHUB_REPOSITORY: "owner/repo",
          GITHUB_TOKEN: "test-token",
          GITHUB_OUTPUT: outputPath,
          CI_GATE_PR_NUMBER: "42",
          CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
        },
        templateScript,
      );
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "true");
      assert.match(output.reason, /PR #42: all 1 changed files match CI_GATE_SKIP_PATHS/);
    },
  );
});

test("ci-gate runs CI on pull_request with rename from code into skip path", async () => {
  await withMockServer(
    (pathname) => {
      if (pathname === "/repos/owner/repo/pulls/32") {
        return { status: 200, body: { changed_files: 1 } };
      }
      if (pathname === "/repos/owner/repo/pulls/32/files") {
        return {
          status: 200,
          body: [{ filename: ".design/App.tsx", previous_filename: "apps/web/src/App.tsx" }],
        };
      }
      return { status: 404, body: {} };
    },
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer({
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_API_URL: baseUrl,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: outputPath,
        CI_GATE_PR_NUMBER: "32",
        CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
      });
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "false");
      assert.match(output.reason, /apps\/web\/src\/App\.tsx requires CI/);
    },
  );
});

test("ci-gate fails open on pull_request when file list is truncated", async () => {
  await withMockServer(
    (pathname) => {
      if (pathname === "/repos/owner/repo/pulls/33") {
        return { status: 200, body: { changed_files: 5 } };
      }
      if (pathname === "/repos/owner/repo/pulls/33/files") {
        return { status: 200, body: [{ filename: ".design/a.md" }] };
      }
      return { status: 404, body: {} };
    },
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer({
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_API_URL: baseUrl,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: outputPath,
        CI_GATE_PR_NUMBER: "33",
        CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
      });
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "false");
      assert.match(output.reason, /incomplete file list/);
    },
  );
});

test("ci-gate fails open on pull_request when API returns HTTP 500", async () => {
  await withMockServer(
    () => ({ status: 500, body: { message: "boom" } }),
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer({
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_API_URL: baseUrl,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: outputPath,
        CI_GATE_PR_NUMBER: "34",
        CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
      });
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "false");
      assert.match(output.reason, /lookup failed/);
    },
  );
});

test("ci-gate skips push when compare files all match CI_GATE_SKIP_PATHS", async () => {
  const beforeSha = "1".repeat(40);
  const headSha = "2".repeat(40);
  await withMockServer(
    (pathname) => {
      if (pathname === `/repos/owner/repo/commits/${headSha}`) {
        return {
          status: 200,
          body: { commit: { tree: { sha: "tree1" } }, parents: [{ sha: beforeSha }] },
        };
      }
      if (pathname === `/repos/owner/repo/compare/${beforeSha}...${headSha}`) {
        return {
          status: 200,
          body: { files: [{ filename: ".design/handoff/updates/README.md" }] },
        };
      }
      return { status: 404, body: {} };
    },
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer({
        GITHUB_EVENT_NAME: "push",
        GITHUB_API_URL: baseUrl,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_SHA: headSha,
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: outputPath,
        CI_GATE_BEFORE_SHA: beforeSha,
        CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
      });
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "true");
      assert.match(output.reason, /all 1 changed files match CI_GATE_SKIP_PATHS/);
    },
  );
});

test("ci-gate falls through on push when compare files are capped at 300", async () => {
  const beforeSha = "3".repeat(40);
  const headSha = "4".repeat(40);
  const cappedFiles = Array.from({ length: 300 }, (_, i) => ({
    filename: `.design/handoff/file-${i}.md`,
  }));

  await withMockServer(
    (pathname) => {
      if (pathname === `/repos/owner/repo/commits/${headSha}`) {
        return {
          status: 200,
          body: { commit: { tree: { sha: "tree2" } }, parents: [{ sha: beforeSha }] },
        };
      }
      if (pathname === `/repos/owner/repo/compare/${beforeSha}...${headSha}`) {
        return { status: 200, body: { files: cappedFiles } };
      }
      if (pathname === `/repos/owner/repo/commits/${headSha}/pulls`) {
        return { status: 200, body: [] };
      }
      return { status: 404, body: {} };
    },
    async ({ baseUrl, outputPath }) => {
      const result = await runGateAgainstServer({
        GITHUB_EVENT_NAME: "push",
        GITHUB_API_URL: baseUrl,
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_SHA: headSha,
        GITHUB_TOKEN: "test-token",
        GITHUB_OUTPUT: outputPath,
        CI_GATE_BEFORE_SHA: beforeSha,
        CI_GATE_SKIP_PATHS: DEFAULT_SKIP_PATHS,
      });
      assert.equal(result.status, 0, result.stderr);
      const output = parseOutput(outputPath);
      assert.equal(output.skip, "false");
      assert.match(output.reason, /no associated merged PR into main/);
    },
  );
});
