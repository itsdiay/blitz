#!/usr/bin/env node
/**
 * Proves that the animations of a design handoff made it into the app. No AI, no video.
 *
 *   record <folder>            Play the design and save what moves into <folder>/motion.json.
 *   check  <folder…>           Play the app the same way and compare. Exits 1 on any difference.
 *   check  --changed <sha>     Same, for the updates this branch marks as built since <sha>.
 *
 * Options: --url <app>  --start "<command that serves the app>"  --app-dir <dir>  --updates <dir>
 *          --verbose 1 prints every measurement  --list 1 only names the updates it would check
 * MOTION_BROWSER=/path/to/chrome uses that browser instead of the installed Chrome.
 *
 * Both sides are played on a stepped clock, so a slow machine gives the same result as a fast one.
 * The app side needs <app-dir>/<folder>.json: { "mocks": [{ url, method, match, file }], "selectors": {} }.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { compareMotion, mergeTracks, summarizeTrack, updatesToCheck } from "./lib/motion.mjs";

// Two frames of the stepped clock, which draws every 16 ms.
const STEP = 32;
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
};
const run = (file, params) => execFileSync(file, params, { encoding: "utf8" }).trim();
// The repo you are in, so a copy of this script kept elsewhere can record a design too.
const root = run("git", ["rev-parse", "--show-toplevel"]);

const args = process.argv.slice(2);
const command = args.shift();
const options = {
  updates: ".design/handoff/updates",
  "app-dir": "apps/web/motion",
  url: "http://localhost:5199",
};
const folders = [];
while (args.length > 0) {
  const arg = args.shift();
  if (arg.startsWith("--")) options[arg.slice(2)] = args.shift();
  else folders.push(path.basename(arg));
}
const updatesDir = path.resolve(root, options.updates);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const recordingOf = (folder) => path.join(updatesDir, folder, "motion.json");

/** Runs in the page: moves every CSS and script animation on by one step, then looks at each target. */
function stepAndLook({ step, targets }) {
  window.__motion ??= new WeakMap();
  const known = window.__motion;
  if (step > 0) {
    for (const animation of document.getAnimations()) {
      const isNew = !known.has(animation);
      if (animation.playState === "paused" && isNew) {
        known.set(animation, "left alone");
        continue;
      }
      if (known.get(animation) === "left alone") continue;
      const time = isNew ? 0 : known.get(animation) + step * animation.playbackRate;
      const end = animation.effect?.getComputedTiming().endTime ?? 0;
      if (animation.playState !== "paused") animation.pause();
      known.set(animation, time);
      if (time >= end && Number.isFinite(end)) animation.finish();
      else animation.currentTime = time;
    }
  }

  const look = (element, stateOnly) => {
    if (stateOnly) return { x: 0, y: 0, w: 1, h: 1, o: 1, k: "" };
    let o = 1;
    for (let node = element; node instanceof Element; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") return null;
      o *= Number(style.opacity);
    }
    const box = element.getBoundingClientRect();
    if (o < 0.15 || box.width + box.height < 2) return null;
    const style = getComputedStyle(element);
    let k = [
      style.transform,
      style.backgroundColor,
      style.strokeDashoffset,
      element.getAttribute("d"),
      element.textContent.slice(0, 80),
    ].join("|");
    if (element instanceof HTMLCanvasElement) {
      // Drawn effects have no elements to measure, so compare a tiny copy of the picture.
      if (element.width === 0 || element.height === 0) return null;
      window.__thumb ??= new OffscreenCanvas(48, 27).getContext("2d", { willReadFrequently: true });
      const thumb = window.__thumb;
      thumb.clearRect(0, 0, 48, 27);
      thumb.drawImage(element, 0, 0, 48, 27);
      const { data } = thumb.getImageData(0, 0, 48, 27);
      let ink = 0;
      k = "";
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 20) ink++;
        k += String.fromCharCode(
          48 + ((data[i] + data[i + 1] + data[i + 2]) >> 5) + (data[i + 3] >> 6),
        );
      }
      if (ink === 0) return null;
    }
    return { x: box.x, y: box.y, w: box.width, h: box.height, o, k };
  };

  return targets.map(({ selector, state, each, key, cover }) => {
    if (cover && [...document.querySelectorAll(cover)].some((el) => look(el))) {
      return { "": null };
    }
    const found = [...document.querySelectorAll(selector)];
    if (!each) return { "": found[0] ? look(found[0], state) : null };
    return Object.fromEntries(
      found.map((element, i) => [element.getAttribute(key ?? "") ?? String(i), look(element)]),
    );
  });
}

const css = (target, side, selectors = {}) => {
  if (side === "app" && target.name && selectors[target.name]) return selectors[target.name];
  if (side === "design" && target.design) return target.design;
  return target.selector ?? target.state ?? `[data-testid="${target.testid}"]`;
};

async function act(page, step, side, selectors) {
  if (step.do === "wait") return page.waitForTimeout(step.ms);
  const locator = page.locator(css(step, side, selectors)).first();
  if (step.do === "fill") return locator.fill(step.text, { timeout: 20_000 });
  if (step.do === "waitfor") return locator.waitFor({ timeout: 20_000 });
  // Dispatched, because a real click waits for the button to stop moving.
  if (step.do === "click") return locator.dispatchEvent("click");
  throw new Error(`Unknown step "${step.do}". Use fill, click, waitfor or wait.`);
}

/** What the page complained about, shown only when a sequence can't be played. */
const pageErrors = [];

/** Plays one sequence and returns { name: { shows, moves, travels, jumps, loops } }. */
async function play(browser, { url, sequence, side, mocks = [], selectors = {} }) {
  pageErrors.length = 0;
  const context = await browser.newContext({
    viewport: VIEWPORTS[sequence.viewport ?? "desktop"],
    reducedMotion: sequence.reducedMotion ? "reduce" : "no-preference",
    colorScheme: sequence.theme === "dark" ? "dark" : "light",
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      const frame = window.requestAnimationFrame.bind(window);
      window.__realFrame = () => new Promise((resolve) => frame(resolve));
    });
    await page.clock.install();
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 500) pageErrors.push(`${response.status()} ${response.url()}`);
    });
    const pending = new Set();
    page.on("request", (request) => pending.add(request));
    page.on("requestfinished", (request) => pending.delete(request));
    page.on("requestfailed", (request) => pending.delete(request));
    // Later routes win, so the catch-all comes first.
    if (side === "app") {
      await page.route(/\/api\//, (route) => route.fulfill({ status: 404, json: {} }));
    }
    for (const mock of mocks) {
      await page.route(mock.url, (route) =>
        (mock.method && route.request().method() !== mock.method) ||
        (mock.match && !(route.request().postData() ?? "").includes(mock.match))
          ? route.fallback()
          : route.fulfill({ contentType: "application/json", path: mock.path }),
      );
    }
    await page.goto(url);
    for (const step of sequence.setup ?? []) await act(page, step, side, selectors);
    await page.waitForTimeout(500);

    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 100));
    const targets = sequence.watch.map((item) => ({
      selector: css(item, side, selectors),
      state: Boolean(item.state),
      each: Boolean(item.each),
      key: item.key,
      cover: item.hiddenBy,
    }));
    await page.evaluate(stepAndLook, { step: STEP, targets });
    for (const step of sequence.steps) await act(page, step, side, selectors);

    const frames = [];
    const total = Math.round(sequence.ms / STEP);
    for (let i = 0; i < total; i++) {
      // Time stands still while a request is on its way, so its speed cannot change the result.
      for (let waited = 0; pending.size > 0 && waited < 400; waited++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      await page.evaluate(() => window.__realFrame());
      frames.push(await page.evaluate(stepAndLook, { step: STEP, targets }));
      await page.clock.runFor(STEP);
    }
    return Object.fromEntries(
      sequence.watch.map((item, n) => {
        const keys = new Set(frames.flatMap((frame) => Object.keys(frame[n])));
        const tracks = [...keys].map((key) =>
          summarizeTrack(
            frames.map((frame) => frame[n][key] ?? null),
            STEP,
          ),
        );
        return [item.name, roundTrack(item.each ? mergeTracks(tracks) : tracks[0])];
      }),
    );
  } finally {
    await context.close();
  }
}

const roundTrack = (track) =>
  Object.fromEntries(
    Object.entries(track).map(([k, v]) => [k, typeof v === "number" ? Math.round(v) : v]),
  );

/** From the repo if it has it, otherwise from the machine. */
function loadPlaywright() {
  const places = [
    () => path.join(root, "package.json"),
    () => path.join(run("npm", ["root", "-g"]), "x"),
  ];
  for (const place of places) {
    const require = createRequire(place());
    for (const name of ["playwright-core", "playwright"]) {
      try {
        return require(name);
      } catch {
        // Try the next one.
      }
    }
  }
  throw new Error("Playwright is missing. Run: pnpm add -Dw playwright-core");
}

async function launch() {
  const { chromium } = loadPlaywright();
  const executablePath = process.env.MOTION_BROWSER;
  return chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
}

async function startApp() {
  if (!options.start) return () => {};
  const child = spawn(options.start, { shell: true, detached: true, stdio: "ignore", cwd: root });
  const stop = () => {
    try {
      process.kill(-child.pid);
    } catch {
      // Already stopped.
    }
  };
  for (let i = 0; i < 360; i++) {
    const up = await fetch(options.url).then(
      (response) => response.ok,
      () => false,
    );
    if (up) return stop;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  stop();
  throw new Error(`The app did not start at ${options.url}.`);
}

async function record(folder) {
  const file = recordingOf(folder);
  const motion = readJson(file);
  const browser = await launch();
  try {
    for (const sequence of motion.sequences) {
      const page = path.join(updatesDir, folder, sequence.design ?? motion.design);
      sequence.recorded = await play(browser, {
        url: pathToFileURL(page).href,
        sequence,
        side: "design",
      });
      const missing = Object.entries(sequence.recorded).filter(([, track]) => track.shows == null);
      console.log(`${sequence.id} ${sequence.title}`);
      console.table(sequence.recorded);
      for (const [name] of missing) console.warn(`  "${name}" never shows in the design.`);
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(file, `${JSON.stringify(motion, null, 2)}\n`);
}

function changedUpdates(base) {
  const git = (...params) => execFileSync("git", params, { cwd: root, encoding: "utf8" });
  const ledger = `${options.updates}/README.md`;
  const from = git("merge-base", base, "HEAD").trim();
  const recorded = fs
    .readdirSync(updatesDir)
    .filter((folder) => fs.existsSync(recordingOf(folder)));
  let before = "";
  try {
    before = git("show", `${from}:${ledger}`);
  } catch {
    // No ledger yet.
  }
  return updatesToCheck({
    changedFiles: git("diff", "--name-only", from, "HEAD").split("\n").filter(Boolean),
    before,
    after: fs.readFileSync(path.resolve(root, ledger), "utf8"),
    recorded,
  });
}

async function check(updates) {
  const report = [];
  let failed = false;
  const say = (line) => {
    console.log(line);
    report.push(line);
  };
  const appFileOf = (folder) => path.resolve(root, options["app-dir"], `${folder}.json`);
  const ready = updates.filter((folder) => {
    if (fs.existsSync(appFileOf(folder))) return true;
    failed = true;
    say(`❌ ${folder}: its animations were not checked. Add ${options["app-dir"]}/${folder}.json.`);
    return false;
  });
  if (ready.length > 0) {
    const stop = await startApp();
    const browser = await launch();
    try {
      for (const folder of ready) {
        const app = readJson(appFileOf(folder));
        const mocks = (app.mocks ?? []).map((mock) => ({
          ...mock,
          path: path.resolve(path.dirname(appFileOf(folder)), mock.file),
        }));
        for (const sequence of readJson(recordingOf(folder)).sequences) {
          if (!sequence.recorded) throw new Error(`${folder} ${sequence.id} has no recording.`);
          const played = await play(browser, {
            url: new URL(sequence.route ?? "/", options.url).href,
            sequence,
            side: "app",
            mocks,
            selectors: app.selectors,
          }).catch((error) => error);
          if (options.verbose) console.table(played);
          const problems =
            played instanceof Error
              ? [
                  `It could not be played. ${played.message.split("\n").slice(0, 3).join(" ")}`,
                  ...pageErrors.map((error) => `Page error: ${error}`),
                ]
              : compareMotion(sequence.recorded, played);
          say(`${problems.length > 0 ? "❌" : "✅"} ${folder} ${sequence.id} ${sequence.title}`);
          for (const problem of problems) say(`   - ${problem}`);
          if (problems.length > 0) failed = true;
        }
      }
    } finally {
      await browser.close();
      stop();
    }
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Animations\n\n${report.join("\n\n")}\n`);
  }
  if (failed) process.exitCode = 1;
}

if (command === "record" && folders.length > 0) {
  for (const folder of folders) await record(folder);
} else if (command === "check") {
  const updates = options.changed ? changedUpdates(options.changed) : folders;
  if (options.list) console.log(updates.join(" "));
  else if (updates.length === 0) console.log("No animated design was built here.");
  else await check(updates);
} else {
  console.error(
    "Usage: motion-check.mjs record <folder…> | check <folder…> | check --changed <sha>",
  );
  process.exitCode = 2;
}
