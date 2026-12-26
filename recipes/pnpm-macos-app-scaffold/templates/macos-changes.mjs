import { appendFileSync } from "node:fs";
import { matchesSkipPaths } from "./ci-gate.mjs";

const patterns = (process.env.MACOS_PATHS || "")
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean);

function output(run, reason) {
  console.log(`macos: run=${run} (${reason})`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`);
  }
}

async function api(route) {
  const base = process.env.GITHUB_API_URL || "https://api.github.com";
  const response = await fetch(`${base}/repos/${process.env.GITHUB_REPOSITORY}${route}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) throw new Error(`GitHub API returned ${response.status} for ${route}`);
  return response.json();
}

async function changedFiles() {
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    const number = process.env.CI_GATE_PR_NUMBER;
    const pr = await api(`/pulls/${number}`);
    if (pr.changed_files > 3000) return null;
    const files = [];
    for (let page = 1; page <= 30; page++) {
      const batch = await api(`/pulls/${number}/files?per_page=100&page=${page}`);
      files.push(...batch);
      if (batch.length < 100) break;
    }
    return files.length === pr.changed_files ? files : null;
  }
  if (process.env.GITHUB_EVENT_NAME === "push") {
    const before = process.env.CI_GATE_BEFORE_SHA;
    if (!before || /^0+$/.test(before)) return null;
    const comparison = await api(`/compare/${before}...${process.env.GITHUB_SHA}`);
    const files = comparison.files;
    return Array.isArray(files) && files.length < 300 ? files : null;
  }
  return null;
}

try {
  if (process.env.CI_SKIP === "true") {
    output(false, "CI gate skipped checks");
  } else {
    const files = await changedFiles();
    if (!files || patterns.length === 0) {
      output(true, "changed files are unknown");
    } else {
      const match = files.find((file) =>
        [file.filename, file.previous_filename].some(
          (name) => name && matchesSkipPaths(name, patterns),
        ),
      );
      output(Boolean(match), match ? `${match.filename} affects the macOS build` : "no macOS changes");
    }
  }
} catch (error) {
  console.warn(error.message);
  output(true, "could not determine changed files");
}
