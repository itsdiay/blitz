#!/usr/bin/env node
/**
 * Decide whether Checks must run on a pull_request or push to the default branch.
 *
 * Skip (emit "skip=true" and "reason=...") when either holds:
 * A. On pull_request (or push with CI_GATE_BEFORE_SHA), CI_GATE_SKIP_PATHS is
 *    configured and every changed file (including rename previous_filename)
 *    matches those globs without truncation.
 * B. On push to the default branch:
 *    1. This commit is associated with a merged PR into the default branch.
 *    2. The pushed commit's tree SHA equals that PR head's tree SHA
 *       (squash/rebase happy path; merge commits usually differ → run).
 *    3. The pre-push default-branch tip (first parent) is an ancestor of the PR head
 *       (PR was up to date, so PR CI's merge ref matched the head tree).
 *    4. A successful pull_request run of the Checks workflow exists for that head SHA.
 *
 * Any lookup failure or uncertainty → skip=false (run everything).
 *
 * Env: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_EVENT_NAME,
 *      GITHUB_API_URL (default https://api.github.com),
 *      GITHUB_OUTPUT (optional; also prints skip= to stdout),
 *      CI_GATE_WORKFLOW (workflow file under .github/workflows/, default ci.yml),
 *      CI_GATE_BASE_BRANCH (default main),
 *      CI_GATE_PR_NUMBER (numeric PR number for pull_request),
 *      CI_GATE_BEFORE_SHA (pre-push SHA for push),
 *      CI_GATE_SKIP_PATHS (newline- or comma-separated path globs).
 */
import { appendFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ZERO_SHA_RE = /^0+$/;
const FULL_SHA_RE = /^[0-9a-f]{40}$/i;
const MAX_PR_FILES = 3000;
const PR_FILES_PER_PAGE = 100;
const MAX_PR_FILE_PAGES = MAX_PR_FILES / PR_FILES_PER_PAGE;
const COMPARE_FILES_CAP = 300;

function sanitizeOutputValue(value) {
  return String(value).replace(/[\r\n]+/g, " ").trim();
}

function normalizePath(value) {
  return value.replace(/^(?:\.\/)+/, "");
}

export function parseSkipPaths(raw) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return [];
  }
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith("#")) {
      continue;
    }
    for (const part of trimmedLine.split(",")) {
      const pattern = part.trim();
      if (pattern && !pattern.startsWith("#")) {
        out.push(pattern);
      }
    }
  }
  return out;
}

export function globToRegExp(pattern) {
  const normalized = normalizePath(pattern.trim());
  let source = "^";
  let i = 0;

  while (i < normalized.length) {
    if (normalized.startsWith("**/", i)) {
      source += "(?:.*/)?";
      i += 3;
      continue;
    }
    if (normalized.slice(i) === "/**" && i > 0) {
      source += "/.*";
      i += 3;
      continue;
    }
    if (normalized.startsWith("**", i)) {
      source += ".*";
      i += 2;
      continue;
    }
    const ch = normalized[i];
    if (ch === "*") {
      source += "[^/]*";
    } else if (ch === "?") {
      source += "[^/]";
    } else if (/[\\^$.*+?()[\]{}|]/.test(ch)) {
      source += `\\${ch}`;
    } else {
      source += ch;
    }
    i += 1;
  }

  source += "$";
  return new RegExp(source);
}

export function matchesSkipPaths(filePath, patterns) {
  if (typeof filePath !== "string" || filePath === "" || !Array.isArray(patterns)) {
    return false;
  }
  const normalized = normalizePath(filePath);
  return patterns.some((pattern) => {
    const re = pattern instanceof RegExp ? pattern : globToRegExp(pattern);
    return re.test(normalized);
  });
}

export function allFilesMatchSkipPaths(files, patterns) {
  if (
    !Array.isArray(files) ||
    files.length === 0 ||
    !Array.isArray(patterns) ||
    patterns.length === 0
  ) {
    return { matched: false };
  }
  const compiled = patterns.map((pattern) =>
    pattern instanceof RegExp ? pattern : globToRegExp(pattern),
  );
  for (const file of files) {
    const filename = file?.filename;
    if (typeof filename !== "string" || filename === "") {
      return { matched: false, firstMismatch: "<missing filename>" };
    }
    if (!matchesSkipPaths(filename, compiled)) {
      return { matched: false, firstMismatch: filename };
    }
    const previous = file?.previous_filename;
    if (typeof previous === "string" && previous !== "" && !matchesSkipPaths(previous, compiled)) {
      return { matched: false, firstMismatch: previous };
    }
  }
  return { matched: true };
}

function setSkip(value, reason) {
  const skip = value ? "true" : "false";
  const cleanReason = sanitizeOutputValue(reason);
  console.log(`ci-gate: skip=${skip} (${cleanReason})`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `skip=${skip}\nreason=${cleanReason}\n`);
  }
  process.exit(0);
}

function getApiBase() {
  const raw = process.env.GITHUB_API_URL || "https://api.github.com";
  return raw.replace(/\/+$/, "");
}

async function gh(apiPath, token) {
  const res = await fetch(`${getApiBase()}${apiPath}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ci-gate",
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${apiPath} -> ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function handlePullRequest({ owner, name, token, skipPatterns }) {
  if (skipPatterns.length === 0) {
    setSkip(false, "event is pull_request and CI_GATE_SKIP_PATHS is unset");
  }

  const rawPrNumber = (process.env.CI_GATE_PR_NUMBER || "").trim();
  const prNumber = Number(rawPrNumber);
  if (!token || !owner || !name || !Number.isInteger(prNumber) || prNumber <= 0) {
    setSkip(false, "missing GITHUB_TOKEN, GITHUB_REPOSITORY, or valid CI_GATE_PR_NUMBER");
  }

  let pr;
  try {
    pr = await gh(`/repos/${owner}/${name}/pulls/${prNumber}`, token);
  } catch (err) {
    setSkip(false, `PR #${prNumber} lookup failed: ${err.message}`);
  }

  const changedFiles = pr?.changed_files;
  if (!Number.isInteger(changedFiles) || changedFiles <= 0 || changedFiles > MAX_PR_FILES) {
    setSkip(false, `PR #${prNumber} changed_files=${changedFiles} outside 1..${MAX_PR_FILES}`);
  }

  const files = [];
  for (let page = 1; page <= MAX_PR_FILE_PAGES; page += 1) {
    let batch;
    try {
      batch = await gh(
        `/repos/${owner}/${name}/pulls/${prNumber}/files?per_page=${PR_FILES_PER_PAGE}&page=${page}`,
        token,
      );
    } catch (err) {
      setSkip(false, `PR #${prNumber} files lookup failed on page ${page}: ${err.message}`);
    }

    if (!Array.isArray(batch)) {
      setSkip(false, `PR #${prNumber} files response on page ${page} was not an array`);
    }

    files.push(...batch);
    if (batch.length < PR_FILES_PER_PAGE || files.length >= changedFiles) {
      break;
    }
  }

  if (files.length !== changedFiles) {
    setSkip(
      false,
      `PR #${prNumber} incomplete file list (got ${files.length}, expected ${changedFiles})`,
    );
  }

  const result = allFilesMatchSkipPaths(files, skipPatterns);
  if (result.matched) {
    setSkip(true, `PR #${prNumber}: all ${files.length} changed files match CI_GATE_SKIP_PATHS`);
  }
  setSkip(false, `PR #${prNumber}: ${result.firstMismatch} requires CI`);
}

async function handlePush({ owner, name, token, skipPatterns }) {
  const sha = process.env.GITHUB_SHA;
  if (!token || !owner || !name || !sha) {
    setSkip(false, "missing GITHUB_TOKEN, GITHUB_REPOSITORY, or GITHUB_SHA");
  }

  const workflow = process.env.CI_GATE_WORKFLOW || "ci.yml";
  const baseBranch = process.env.CI_GATE_BASE_BRANCH || "main";

  let pushCommit;
  try {
    pushCommit = await gh(`/repos/${owner}/${name}/commits/${sha}`, token);
  } catch (err) {
    setSkip(false, `commit lookup failed: ${err.message}`);
  }

  const pushTree = pushCommit?.commit?.tree?.sha;
  const mainBefore = pushCommit?.parents?.[0]?.sha;
  if (!pushTree || !mainBefore) {
    setSkip(false, "missing push tree or first parent");
  }

  const beforeSha = (process.env.CI_GATE_BEFORE_SHA || "").trim();
  if (skipPatterns.length > 0 && FULL_SHA_RE.test(beforeSha) && !ZERO_SHA_RE.test(beforeSha)) {
    try {
      const compare = await gh(`/repos/${owner}/${name}/compare/${beforeSha}...${sha}`, token);
      const files = compare?.files;
      if (Array.isArray(files) && files.length > 0 && files.length < COMPARE_FILES_CAP) {
        const result = allFilesMatchSkipPaths(files, skipPatterns);
        if (result.matched) {
          setSkip(
            true,
            `push ${sha.slice(0, 7)}: all ${files.length} changed files match CI_GATE_SKIP_PATHS`,
          );
        } else {
          console.log(`ci-gate: push ${sha.slice(0, 7)}: ${result.firstMismatch} requires CI`);
        }
      } else {
        console.log(
          `ci-gate: push ${sha.slice(0, 7)} compare files unavailable or capped (count=${Array.isArray(files) ? files.length : "n/a"})`,
        );
      }
    } catch (err) {
      console.warn(`ci-gate: push compare failed: ${err.message}`);
    }
  }

  let prs;
  try {
    prs = await gh(`/repos/${owner}/${name}/commits/${sha}/pulls?per_page=10`, token);
  } catch (err) {
    setSkip(false, `associated PR lookup failed: ${err.message}`);
  }

  const merged = (Array.isArray(prs) ? prs : []).filter(
    (pr) => pr?.merged_at && pr?.base?.ref === baseBranch && pr?.head?.sha,
  );
  if (merged.length === 0) {
    setSkip(false, `no associated merged PR into ${baseBranch}`);
  }

  for (const pr of merged) {
    const headSha = pr.head.sha;
    let headCommit;
    try {
      headCommit = await gh(`/repos/${owner}/${name}/commits/${headSha}`, token);
    } catch (err) {
      console.warn(`ci-gate: PR #${pr.number} head lookup failed: ${err.message}`);
      continue;
    }

    const headTree = headCommit?.commit?.tree?.sha;
    if (!headTree || headTree !== pushTree) {
      console.log(`ci-gate: PR #${pr.number} tree mismatch (push=${pushTree} head=${headTree})`);
      continue;
    }

    let compare;
    try {
      compare = await gh(`/repos/${owner}/${name}/compare/${mainBefore}...${headSha}`, token);
    } catch (err) {
      console.warn(`ci-gate: compare failed for PR #${pr.number}: ${err.message}`);
      continue;
    }

    // mainBefore is an ancestor of head when status is ahead or identical.
    if (compare?.status !== "ahead" && compare?.status !== "identical") {
      console.log(
        `ci-gate: PR #${pr.number} head not based on pre-push ${baseBranch} (status=${compare?.status})`,
      );
      continue;
    }

    let runs;
    try {
      runs = await gh(
        `/repos/${owner}/${name}/actions/workflows/${encodeURIComponent(workflow)}/runs?head_sha=${headSha}&event=pull_request&status=completed&per_page=20`,
        token,
      );
    } catch (err) {
      console.warn(`ci-gate: workflow runs lookup failed: ${err.message}`);
      continue;
    }

    const success = (runs?.workflow_runs || []).some((run) => run?.conclusion === "success");
    if (!success) {
      console.log(
        `ci-gate: PR #${pr.number} has no successful ${workflow} pull_request run on ${headSha}`,
      );
      continue;
    }

    setSkip(
      true,
      `PR #${pr.number} head ${headSha} same tree and ${workflow} already passed`,
    );
  }

  setSkip(false, `no associated PR satisfied tree + ancestor + green ${workflow}`);
}

async function main() {
  const event = process.env.GITHUB_EVENT_NAME || "";
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY || "";
  const [owner, name] = repo.split("/");
  const skipPatterns = parseSkipPaths(process.env.CI_GATE_SKIP_PATHS || "");

  if (event === "pull_request") {
    await handlePullRequest({ owner, name, token, skipPatterns });
    return;
  }

  if (event === "push") {
    await handlePush({ owner, name, token, skipPatterns });
    return;
  }

  setSkip(false, `event is ${event || "unknown"}, running CI`);
}

const isEntrypoint =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    console.error(`ci-gate: unexpected error: ${err?.stack || err}`);
    setSkip(false, `unexpected error: ${err?.message || err}`);
  });
}
