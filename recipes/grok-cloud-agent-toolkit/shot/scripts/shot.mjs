#!/usr/bin/env node
/**
 * Headed-browser PR screenshots with a real address bar (scrot of the window).
 * No composited chrome. No Playwright page.screenshot for PR-body embeds.
 *
 *   yarn shot --pr 12 --name settings --url /settings --as admin --theme light,dark
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../agent-efficiency/scripts/lib/config.mjs";
import { blobBase, git } from "../../agent-efficiency/scripts/lib/github.mjs";
import { findRepoRoot } from "../../agent-efficiency/scripts/lib/root.mjs";

export function parseArgs(argv) {
  const out = {
    pr: process.env.PR_NUMBER || "",
    name: "",
    url: "/",
    as: "admin",
    theme: ["dark"],
    mobile: false,
    mockApi: null,
    push: true,
    caption: "",
    bc: process.env.CURSOR_CLOUD_BC_ID || process.env.CURSOR_AGENT_BC_ID || "",
    waitMs: 800,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--pr") out.pr = String(argv[++i] || "");
    else if (arg === "--name") out.name = argv[++i];
    else if (arg === "--url") out.url = argv[++i];
    else if (arg === "--as") out.as = argv[++i];
    else if (arg === "--theme") {
      out.theme = String(argv[++i] || "dark").split(",").map((value) => value.trim()).filter(Boolean);
    } else if (arg === "--mobile") out.mobile = true;
    else if (arg === "--mock-api") out.mockApi = argv[++i];
    else if (arg === "--no-push") out.push = false;
    else if (arg === "--caption") out.caption = argv[++i];
    else if (arg === "--bc") out.bc = argv[++i];
    else if (arg === "--wait") out.waitMs = Number(argv[++i] || 800);
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

export function absUrl(origin, url) {
  if (/^https?:\/\//i.test(url)) return url;
  const base = String(origin || "").replace(/\/$/, "");
  return `${base}${url.startsWith("/") ? url : `/${url}`}`;
}

export function slug(name) {
  return String(name || "shot").replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
}

export function markdownFor({ github, pr, fileName, caption, bc }) {
  const folder = `pr-${pr}`;
  const base = blobBase(github);
  if (!base) {
    throw new Error("Set github.owner and github.repo in .cursor/agent-efficiency.json (or add an origin remote).");
  }
  const image = `${base}/${folder}/${fileName}.png?raw=true`;
  const blob = `${base}/${folder}/${fileName}.png`;
  const cursor = bc
    ? `https://cursor.com/agents/${bc}/artifacts?path=%2Fopt%2Fcursor%2Fartifacts%2F${fileName}.png`
    : null;
  const fallback = cursor ? `[Cursor](${cursor}) · [GitHub](${blob})` : `[GitHub](${blob})`;
  const visible = caption || "Screenshot. Check the change described in the PR.";
  return [visible, "", `![${visible}](${image})`, fallback].join("\n");
}

function run(root, command, args, opts = {}) {
  const result = spawnSync(command, args, {
    cwd: opts.cwd || root,
    encoding: "utf8",
    env: { ...process.env, ...(opts.env || {}) },
  });
  if (result.status !== 0 && !opts.allowFail) {
    throw new Error((result.stderr || result.stdout || `${command} failed`).trim());
  }
  return result;
}

function commandExists(root, name) {
  return run(root, "bash", ["-lc", `command -v ${name}`], { allowFail: true }).status === 0;
}

async function ensureLogin(root, as) {
  const config = loadConfig(root);
  const authDir = config.login?.authDir || "/tmp/app-auth";
  const statePath = path.join(authDir, `${as}.json`);
  if (fs.existsSync(statePath)) return statePath;
  const login = path.join(root, ".cursor/skills/seed-login/scripts/login.mjs");
  const fallback = fileURLToPath(new URL("../../seed-login/scripts/login.mjs", import.meta.url));
  run(root, "node", [fs.existsSync(login) ? login : fallback, "--as", as]);
  if (!fs.existsSync(statePath)) throw new Error(`login did not write ${statePath}`);
  return statePath;
}

function loadMockApi(filePath) {
  if (!filePath) return [];
  const abs = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  const raw = JSON.parse(fs.readFileSync(abs, "utf8"));
  return Array.isArray(raw) ? raw : raw.routes || [];
}

async function loadPlaywright(root) {
  const require = createRequire(path.join(root, "package.json"));
  try {
    return require("playwright");
  } catch {
    try {
      return require("playwright-core");
    } catch {
      throw new Error("playwright is not installed. Add it as a dependency, or run bash scripts/cloud-agent-install.sh.");
    }
  }
}

async function launchBrowser(root, chromium) {
  if (!process.env.DISPLAY) process.env.DISPLAY = ":1";
  const args = ["--no-sandbox", "--disable-dev-shm-usage", "--window-position=40,40", "--window-size=1480,980"];
  try {
    return await chromium.launch({ headless: false, channel: "chrome", args });
  } catch {
    return await chromium.launch({ headless: false, args });
  }
}

function focusBrowser(root) {
  run(root, "xdotool", ["search", "--onlyvisible", "--class", "Chromium", "windowactivate", "--sync"], { allowFail: true });
  run(root, "xdotool", ["search", "--onlyvisible", "--class", "Google-chrome", "windowactivate", "--sync"], { allowFail: true });
  run(root, "xdotool", ["search", "--onlyvisible", "--name", "localhost", "windowactivate", "--sync"], { allowFail: true });
}

function captureWindow(root, outFile) {
  if (!commandExists(root, "scrot")) {
    throw new Error("scrot is not installed. Run bash scripts/cloud-agent-install.sh. Do not composite a fake address bar.");
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  focusBrowser(root);
  run(root, "bash", ["-lc", "sleep 0.4"], { allowFail: true });
  const result = run(root, "scrot", ["-u", "-o", outFile], { allowFail: true });
  if (result.status !== 0 || !fs.existsSync(outFile) || fs.statSync(outFile).size < 1000) {
    throw new Error("scrot did not capture the browser window. Is DISPLAY=:1 headed Chromium visible?");
  }
}

export function pushPngs(root, pr, files) {
  const remote = git(root, ["ls-remote", "--exit-code", "origin", "refs/heads/pr-screenshots"], { allowFail: true });
  const hasRemote = Boolean(remote);
  if (hasRemote) git(root, ["fetch", "origin", "pr-screenshots"]);
  const parent = hasRemote
    ? git(root, ["rev-parse", "origin/pr-screenshots"])
    : "";
  const index = `/tmp/pr-screenshots-${process.pid}.index`;
  const env = { GIT_INDEX_FILE: index, GIT_DIR: path.join(root, ".git") };
  try {
    fs.rmSync(index, { force: true });
    if (parent) run(root, "git", ["read-tree", parent], { env });
    else run(root, "git", ["read-tree", "--empty"], { env });
    for (const file of files) {
      const blob = run(root, "git", ["hash-object", "-w", file.abs]).stdout.trim();
      const dest = `pr-${pr}/${file.fileName}.png`;
      run(root, "git", ["update-index", "--add", "--cacheinfo", "100644", blob, dest], { env });
    }
    const tree = run(root, "git", ["write-tree"], { env }).stdout.trim();
    const commitArgs = ["commit-tree", tree, "-m", `PR ${pr} screenshots (${files.map((file) => file.fileName).join(", ")})`];
    if (parent) commitArgs.splice(2, 0, "-p", parent);
    const commit = run(root, "git", commitArgs, { env }).stdout.trim();
    run(root, "git", ["push", "origin", `${commit}:refs/heads/pr-screenshots`]);
    return commit;
  } finally {
    fs.rmSync(index, { force: true });
  }
}

export async function shot(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help || !args.name) {
    console.log("Usage: shot --pr <n> --name <slug> --url /path [--as admin] [--theme light,dark] [--mobile] [--caption '...'] [--mock-api fixtures.json] [--no-push]");
    if (!args.help && !args.name) process.exitCode = 2;
    return null;
  }
  const root = process.env.AGENT_EFFICIENCY_ROOT || findRepoRoot();
  const config = loadConfig(root);
  if (args.push && !args.pr) {
    throw new Error("Pass --pr <number> (or --no-push). Screenshots go to pr-screenshots/pr-<n>/.");
  }
  const artifacts = config.shot?.artifactsDir || "/opt/cursor/artifacts";
  fs.mkdirSync(artifacts, { recursive: true });
  const target = absUrl(config.webOrigin, args.url);
  const storageState = args.mockApi ? undefined : await ensureLogin(root, args.as);
  const mocks = loadMockApi(args.mockApi);
  const variants = [];
  for (const theme of args.theme) {
    variants.push({ theme, mobile: false, suffix: args.theme.length > 1 || args.mobile ? `-${theme}` : "" });
  }
  if (args.mobile) {
    for (const theme of args.theme) {
      variants.push({ theme, mobile: true, suffix: `-mobile-${theme}` });
    }
  }

  const { chromium } = await loadPlaywright(root);
  const browser = await launchBrowser(root, chromium);
  const outputs = [];
  try {
    for (const variant of variants) {
      const viewport = variant.mobile
        ? (config.shot?.mobile || { width: 390, height: 844 })
        : (config.shot?.desktop || { width: 1440, height: 900 });
      const context = await browser.newContext({
        viewport,
        storageState,
        colorScheme: variant.theme === "light" ? "light" : "dark",
      });
      if (config.shot?.themeStorageKey) {
        await context.addInitScript((key, mode) => {
          localStorage.setItem(key, mode);
        }, config.shot.themeStorageKey, variant.theme);
      }
      const page = await context.newPage();
      for (const mock of mocks) {
        await page.route(mock.url || mock.pattern, async (route) => {
          await route.fulfill({
            status: mock.status || 200,
            contentType: "application/json",
            body: JSON.stringify(mock.body ?? {}),
          });
        });
      }
      await page.goto(target, { waitUntil: "networkidle", timeout: 45000 }).catch(async () => {
        await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
      });
      const ready = config.shot?.signedInReady;
      if (!args.mockApi && ready?.includes) {
        await page.waitForFunction((needles) => {
          const text = document.body?.innerText || "";
          return needles.includes.every((part) => text.includes(part))
            && (needles.excludes || []).every((part) => !text.includes(part));
        }, ready, { timeout: 25000 });
      }
      await page.waitForTimeout(args.waitMs);
      await page.mouse.move(8, 8);
      await page.bringToFront();
      await page.evaluate(() => window.focus());
      const fileName = slug(`${args.name}${variant.suffix}`);
      const abs = path.join(artifacts, `${fileName}.png`);
      captureWindow(root, abs);
      const host = new URL(config.webOrigin).host;
      const caption = args.caption
        || `${args.name}${variant.mobile ? " (390×844)" : ""} ${variant.theme} at ${target}. Check the address bar shows ${host}.`;
      outputs.push({ fileName, abs, caption, theme: variant.theme, mobile: variant.mobile });
      await context.close();
    }
  } finally {
    await browser.close();
  }

  let commit = null;
  if (args.push) commit = pushPngs(root, args.pr, outputs);
  console.log("shot: wrote");
  for (const file of outputs) console.log(`  ${file.abs}`);
  if (commit) console.log(`shot: pushed ${commit} to pr-screenshots`);
  console.log("\n--- PR markdown ---\n");
  for (const file of outputs) {
    console.log(markdownFor({ github: config.github, pr: args.pr || "N", fileName: file.fileName, caption: file.caption, bc: args.bc }));
    console.log("");
  }
  return outputs;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  shot().catch((error) => {
    console.error(`shot: ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  });
}
