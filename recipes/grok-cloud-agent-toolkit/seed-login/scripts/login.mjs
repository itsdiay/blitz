#!/usr/bin/env node
/**
 * Sign in a seeded local user and write Playwright storageState.
 * Never prints passwords, JWTs, or cookies.
 *
 *   yarn login --as admin
 *   yarn login --as member --dry-run
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../agent-efficiency/scripts/lib/config.mjs";
import { findRepoRoot } from "../../agent-efficiency/scripts/lib/root.mjs";
import { fixturePassword, userByKey } from "./users.mjs";

export function parseArgs(argv) {
  const out = { as: "admin", json: false, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--as") out.as = argv[++i];
    else if (arg === "--json") out.json = true;
    else if (arg === "--dry-run") out.dryRun = true;
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

export function planLogin(config, key) {
  const fixture = userByKey(config, key);
  const login = config.login || {};
  const api = config.apiOrigin.replace(/\/$/, "");
  const web = config.webOrigin.replace(/\/$/, "");
  const kind = login.kind || "http-password";
  const requests = [];
  if (kind === "verify-code") {
    requests.push({ method: "POST", url: `${api}${login.startPath || "/api/auth/start"}`, body: { email: fixture.email } });
    requests.push({ method: "POST", url: `${api}${login.verifyPath || "/api/auth/verify-code"}`, body: { email: fixture.email, code: "<debugCode>" } });
  } else if (kind === "hook") {
    requests.push({ hook: path.join(".cursor/skills/seed-login/scripts/hooks/login.mjs"), as: fixture.key });
  } else {
    requests.push({
      method: "POST",
      url: `${api}${login.passwordPath || "/api/auth/login"}`,
      body: { email: fixture.email, password: "<redacted>" },
    });
  }
  return {
    as: fixture.key,
    email: fixture.email,
    kind,
    origin: web,
    storageState: path.join(login.authDir || "/tmp/app-auth", `${fixture.key}.json`),
    requests,
  };
}

async function api(url, { method = "GET", body } = {}) {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const message = data?.message || data?.error || res.statusText;
    throw new Error(`${method} ${url} ${res.status}: ${message}`);
  }
  return { data, headers: res.headers };
}

function writeStorageState({ web, authDir, key, session, cookies }) {
  fs.mkdirSync(authDir, { recursive: true, mode: 0o700 });
  const statePath = path.join(authDir, `${key}.json`);
  const storageState = {
    cookies: cookies || [],
    origins: [
      {
        origin: web,
        localStorage: session
          ? [{ name: "auth-session", value: JSON.stringify(session) }]
          : [],
      },
    ],
  };
  fs.writeFileSync(statePath, JSON.stringify(storageState, null, 2), { mode: 0o600 });
  return statePath;
}

export async function loginAs({ root, as, dryRun = false } = {}) {
  const repo = root || process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot();
  const config = loadConfig(repo);
  const plan = planLogin(config, as);
  if (dryRun) return plan;
  if (plan.kind === "hook") {
    const hook = path.join(repo, ".cursor/skills/seed-login/scripts/hooks/login.mjs");
    if (!fs.existsSync(hook)) throw new Error(`login.kind is hook but ${hook} is missing.`);
    const mod = await import(hook);
    return mod.login({ config, as, password: fixturePassword() });
  }
  const fixture = userByKey(config, as);
  const password = fixturePassword();
  const apiOrigin = config.apiOrigin.replace(/\/$/, "");
  const login = config.login || {};
  let session = null;
  if (plan.kind === "verify-code") {
    const start = await api(`${apiOrigin}${login.startPath || "/api/auth/start"}`, {
      method: "POST",
      body: { email: fixture.email },
    });
    if (start.data?.next === "verify") {
      const code = start.data.debugCode;
      if (!code) throw new Error("Auth debug code is off; cannot complete first-time register.");
      await api(`${apiOrigin}${login.verifyPath || "/api/auth/verify-code"}`, {
        method: "POST",
        body: { email: fixture.email, code },
      });
    }
  }
  const signed = await api(`${apiOrigin}${login.passwordPath || "/api/auth/login"}`, {
    method: "POST",
    body: { email: fixture.email, password },
  });
  session = signed.data?.session || signed.data?.token || signed.data;
  const statePath = writeStorageState({
    web: config.webOrigin.replace(/\/$/, ""),
    authDir: login.authDir || "/tmp/app-auth",
    key: fixture.key,
    session,
  });
  return { as: fixture.key, email: fixture.email, storageState: statePath, origin: config.webOrigin };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: login --as admin|member|viewer [--json] [--dry-run]");
    process.exit(0);
  }
  loginAs({ as: args.as, dryRun: args.dryRun })
    .then((result) => {
      if (args.json || args.dryRun) {
        console.log(JSON.stringify(result, null, 2));
        return;
      }
      console.log(`login: ${result.email} storageState=${result.storageState}`);
    })
    .catch((error) => {
      console.error(`login: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    });
}
