#!/usr/bin/env node
/**
 * Headed-browser PR screenshots with a real address bar (scrot of the window).
 * Auto-spawns an ephemeral Xvfb display when DISPLAY is unset/unreachable.
 * No composited chrome. No Playwright page.screenshot for PR-body embeds.
 *
 * Always emits private-repo-safe GitHub blob URLs (`blob/pr-screenshots/...?raw=true`)
 * with a visible plain-text label above the image and `[GitHub](...)` below.
 * Never emits `raw.githubusercontent.com`.
 *
 *   yarn shot --pr 12 --name settings --url /settings --as admin --theme light,dark
 */
import { spawn, spawnSync } from "node:child_process";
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
    mobileOnly: false,
    loggedOut: false,
    mockApi: null,
    clicks: [],
    steps: [],
    scrollY: null,
    scrollSelector: null,
    viewportOut: null,
    storage: {},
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
    else if (arg === "--mobile-only") {
      out.mobile = true;
      out.mobileOnly = true;
    } else if (arg === "--logged-out") out.loggedOut = true;
    else if (arg === "--mock-api") out.mockApi = argv[++i];
    else if (arg === "--click") out.clicks.push(argv[++i]);
    else if (arg === "--step") out.steps.push(argv[++i]);
    else if (arg === "--scroll-y") out.scrollY = Number(argv[++i] || 0);
    else if (arg === "--scroll-selector") out.scrollSelector = argv[++i];
    else if (arg === "--viewport-out") out.viewportOut = argv[++i];
    else if (arg === "--storage") {
      const pair = String(argv[++i] || "");
      const eq = pair.indexOf("=");
      if (eq > 0) {
        out.storage[pair.slice(0, eq)] = pair.slice(eq + 1);
      }
    } else if (arg === "--no-push") out.push = false;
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
    throw new Error("Set github.owner and github.repo in .agents/agent-efficiency.json (or add an origin remote).");
  }
  if (base.includes("raw.githubusercontent.com")) {
    throw new Error("Refusing to emit raw.githubusercontent.com URL; use github.com/<owner>/<repo>/blob/pr-screenshots.");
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

function pickFreeDisplay() {
  for (let d = 99; d < 140; d += 1) {
    if (!fs.existsSync(`/tmp/.X${d}-lock`)) return `:${d}`;
  }
  return `:${100 + (process.pid % 50)}`;
}

async function waitForFile(filePath, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fs.existsSync(filePath)) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

async function ensureDisplay(root) {
  if (process.env.DISPLAY) {
    const check = spawnSync("xdpyinfo", ["-display", process.env.DISPLAY], { stdio: "ignore" });
    if (check.status === 0) return { display: process.env.DISPLAY, stop: async () => {} };
  }
  if (!commandExists(root, "Xvfb")) {
    throw new Error("DISPLAY is unset/unreachable and Xvfb is not installed. Run bash scripts/cloud-agent-install.sh.");
  }
  const display = pickFreeDisplay();
  const proc = spawn("Xvfb", [display, "-screen", "0", "1600x1120x24", "-nolisten", "tcp"], {
    stdio: "ignore",
  });
  const displayNum = display.slice(1);
  const ready = await waitForFile(`/tmp/.X11-unix/X${displayNum}`, 4000);
  if (!ready) {
    proc.kill("SIGTERM");
    throw new Error(`Xvfb failed to start on ${display}`);
  }
  return {
    display,
    stop: async () => {
      try {
        proc.kill("SIGTERM");
      } catch {
        // ignore
      }
    },
  };
}

async function ensureLogin(root, as) {
  const config = loadConfig(root);
  const authDir = config.login?.authDir || "/tmp/app-auth";
  const statePath = path.join(authDir, `${as}.json`);
  if (fs.existsSync(statePath)) return statePath;
  const login = path.join(root, ".agents/skills/seed-login/scripts/login.mjs");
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

async function launchBrowser(chromium, display) {
  const args = ["--no-sandbox", "--disable-dev-shm-usage", "--window-position=40,40", "--window-size=1480,980"];
  const env = { ...process.env, DISPLAY: display };
  try {
    return await chromium.launch({ headless: false, channel: "chrome", args, env });
  } catch {
    return await chromium.launch({ headless: false, args, env });
  }
}

function focusBrowser(root, display) {
  const env = { DISPLAY: display };
  run(root, "xdotool", ["search", "--onlyvisible", "--class", "Chromium", "windowactivate", "--sync"], { allowFail: true, env });
  run(root, "xdotool", ["search", "--onlyvisible", "--class", "Google-chrome", "windowactivate", "--sync"], { allowFail: true, env });
  run(root, "xdotool", ["search", "--onlyvisible", "--name", "localhost", "windowactivate", "--sync"], { allowFail: true, env });
}

function captureWindow(root, outFile, display) {
  if (!commandExists(root, "scrot")) {
    throw new Error("scrot is not installed. Run bash scripts/cloud-agent-install.sh. Do not composite a fake address bar.");
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  focusBrowser(root, display);
  run(root, "bash", ["-lc", "sleep 0.4"], { allowFail: true });
  const env = { DISPLAY: display };
  let result = run(root, "scrot", ["-u", "-o", outFile], { allowFail: true, env });
  if (result.status !== 0 || !fs.existsSync(outFile) || fs.statSync(outFile).size < 1000) {
    // Fallback to root capture on WM-less Xvfb displays without focus hints.
    result = run(root, "scrot", ["-o", outFile], { allowFail: true, env });
  }
  if (result.status !== 0 || !fs.existsSync(outFile) || fs.statSync(outFile).size < 1000) {
    throw new Error(`scrot did not capture the browser window on ${display}.`);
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
    console.log("Usage: shot --pr <n> --name <slug> --url /path [--as admin] [--logged-out] [--theme light,dark] [--mobile|--mobile-only] [--click sel] [--step kind::sel::val] [--scroll-y n|--scroll-selector sel] [--storage k=v] [--viewport-out path] [--caption '...'] [--mock-api fixtures.json] [--no-push]");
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
  const storageState = args.mockApi || args.loggedOut ? undefined : await ensureLogin(root, args.as);
  const mocks = loadMockApi(args.mockApi);
  const variants = [];
  if (!args.mobileOnly) {
    for (const theme of args.theme) {
      variants.push({ theme, mobile: false, suffix: args.theme.length > 1 || args.mobile ? `-${theme}` : "" });
    }
  }
  if (args.mobile) {
    for (const theme of args.theme) {
      variants.push({ theme, mobile: true, suffix: `-mobile-${theme}` });
    }
  }

  const { chromium } = await loadPlaywright(root);
  const displaySession = await ensureDisplay(root);
  const browser = await launchBrowser(chromium, displaySession.display);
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
      await context.addInitScript(({ key, mode, storage }) => {
        if (key) localStorage.setItem(key, mode);
        for (const [k, v] of Object.entries(storage || {})) {
          localStorage.setItem(k, v);
        }
      }, { key: config.shot?.themeStorageKey, mode: variant.theme, storage: args.storage });
      const page = await context.newPage();
      page.on("pageerror", (err) => {
        console.error(`shot: [pageerror] ${err.message}`);
      });
      for (const mock of mocks) {
        await page.route(mock.url || mock.pattern, async (route) => {
          await route.fulfill({
            status: mock.status || 200,
            contentType: mock.contentType || "application/json",
            body: typeof mock.body === "string" ? mock.body : JSON.stringify(mock.body ?? {}),
          });
        });
      }
      await page.goto(target, { waitUntil: "networkidle", timeout: 45000 }).catch(async () => {
        await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
      });
      const ready = config.shot?.signedInReady;
      if (!args.mockApi && !args.loggedOut && ready?.includes) {
        await page.waitForFunction((needles) => {
          const text = document.body?.innerText || "";
          return needles.includes.every((part) => text.includes(part))
            && (needles.excludes || []).every((part) => !text.includes(part));
        }, ready, { timeout: 25000 });
      }
      await page.waitForTimeout(args.waitMs);
      for (const sel of args.clicks) {
        await page.locator(sel).first().click({ timeout: 8000 });
        await page.waitForTimeout(250);
      }
      for (const step of args.steps) {
        const [kind, a, b] = String(step).split("::");
        if (kind === "click" && a) await page.locator(a).first().click({ timeout: 8000 });
        else if (kind === "fill" && a) await page.locator(a).first().fill(b ?? "");
        else if (kind === "hover" && a) await page.locator(a).first().hover();
        else if (kind === "wait" && a) await page.waitForTimeout(Number(a));
        else if (kind === "scroll" && a) {
          await page.evaluate((sel) => {
            const el = document.querySelector(sel);
            if (el) el.scrollIntoView({ behavior: "instant", block: "start" });
          }, a);
        }
        await page.waitForTimeout(180);
      }
      if (args.scrollSelector) {
        await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (el) el.scrollIntoView({ behavior: "instant", block: "start" });
        }, args.scrollSelector);
        await page.waitForTimeout(450);
      } else if (typeof args.scrollY === "number") {
        await page.evaluate((y) => window.scrollTo(0, y), args.scrollY);
        await page.waitForTimeout(350);
      }
      if (args.viewportOut) {
        fs.mkdirSync(path.dirname(args.viewportOut), { recursive: true });
        await page.screenshot({ path: args.viewportOut });
      }
      await page.mouse.move(8, 8);
      await page.bringToFront();
      await page.evaluate(() => window.focus()).catch(() => {});
      const fileName = slug(`${args.name}${variant.suffix}`);
      const abs = path.join(artifacts, `${fileName}.png`);
      captureWindow(root, abs, displaySession.display);
      const host = new URL(config.webOrigin).host;
      const caption = args.caption
        || `${args.name}${variant.mobile ? " (390×844)" : ""} ${variant.theme} at ${target}. Check the address bar shows ${host}.`;
      outputs.push({ fileName, abs, caption, theme: variant.theme, mobile: variant.mobile });
      await context.close();
    }
  } finally {
    await browser.close();
    await displaySession.stop();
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
