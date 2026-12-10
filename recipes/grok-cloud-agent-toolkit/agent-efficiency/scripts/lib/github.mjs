import { spawnSync } from "node:child_process";

export function git(root, args, { allowFail = false } = {}) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0 && !allowFail) {
    throw new Error((result.stderr || result.stdout || "git failed").trim());
  }
  return (result.stdout || "").trim();
}

export function parseGitHubRemote(remote) {
  const value = String(remote || "").trim();
  const ssh = value.match(/github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?$/i);
  if (ssh) return { owner: ssh[1], repo: ssh[2] };
  try {
    const url = new URL(value);
    if (!/github\.com$/i.test(url.hostname)) return null;
    const parts = url.pathname.replace(/^\//, "").replace(/\.git$/, "").split("/");
    if (parts.length >= 2) return { owner: parts[0], repo: parts[1] };
  } catch {
    return null;
  }
  return null;
}

export function detectGitHub(root) {
  const remote = git(root, ["remote", "get-url", "origin"], { allowFail: true });
  return parseGitHubRemote(remote) || { owner: "", repo: "" };
}

export function blobBase(github) {
  if (!github?.owner || !github?.repo) return "";
  return `https://github.com/${github.owner}/${github.repo}/blob/pr-screenshots`;
}
