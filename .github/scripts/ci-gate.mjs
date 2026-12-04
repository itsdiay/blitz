#!/usr/bin/env node
/**
 * Decide whether Checks must run on a push to the default branch.
 *
 * Skip (print "skip=true") only when all of these hold:
 * 1. This commit is associated with a merged PR into the default branch.
 * 2. The pushed commit's tree SHA equals that PR head's tree SHA
 *    (squash/rebase happy path; merge commits usually differ → run).
 * 3. The pre-push default-branch tip (first parent) is an ancestor of the PR head
 *    (PR was up to date, so PR CI's merge ref matched the head tree).
 * 4. A successful pull_request run of the Checks workflow exists for that head SHA.
 *
 * Any lookup failure or uncertainty → skip=false (run everything).
 *
 * Env: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_EVENT_NAME,
 *      GITHUB_OUTPUT (optional; also prints skip= to stdout),
 *      CI_GATE_WORKFLOW (workflow file under .github/workflows/, default ci.yml),
 *      CI_GATE_BASE_BRANCH (default main).
 */
import { appendFileSync } from "node:fs";

function setSkip(value, reason) {
  const skip = value ? "true" : "false";
  console.log(`ci-gate: skip=${skip} (${reason})`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `skip=${skip}\n`);
  }
  process.exit(0);
}

async function gh(path, token) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ci-gate",
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${path} → ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function main() {
  const event = process.env.GITHUB_EVENT_NAME || "";
  if (event !== "push") {
    setSkip(false, `event is ${event || "unknown"}, not push`);
  }

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  const sha = process.env.GITHUB_SHA;
  if (!token || !repo || !sha) {
    setSkip(false, "missing GITHUB_TOKEN, GITHUB_REPOSITORY, or GITHUB_SHA");
  }

  const [owner, name] = repo.split("/");
  if (!owner || !name) {
    setSkip(false, `bad GITHUB_REPOSITORY=${repo}`);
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

  let prs;
  try {
    prs = await gh(
      `/repos/${owner}/${name}/commits/${sha}/pulls?per_page=10`,
      token,
    );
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
      headCommit = await gh(
        `/repos/${owner}/${name}/commits/${headSha}`,
        token,
      );
    } catch (err) {
      console.warn(`ci-gate: PR #${pr.number} head lookup failed: ${err.message}`);
      continue;
    }

    const headTree = headCommit?.commit?.tree?.sha;
    if (!headTree || headTree !== pushTree) {
      console.log(
        `ci-gate: PR #${pr.number} tree mismatch (push=${pushTree} head=${headTree})`,
      );
      continue;
    }

    let compare;
    try {
      compare = await gh(
        `/repos/${owner}/${name}/compare/${mainBefore}...${headSha}`,
        token,
      );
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

    const success = (runs?.workflow_runs || []).some(
      (run) => run?.conclusion === "success",
    );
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

  setSkip(
    false,
    `no associated PR satisfied tree + ancestor + green ${workflow}`,
  );
}

main().catch((err) => {
  console.error(`ci-gate: unexpected error: ${err?.stack || err}`);
  setSkip(false, `unexpected error: ${err?.message || err}`);
});
