/**
 * Shared Playwright helpers for the local perf harness.
 * Does not print secret values.
 *
 * Fill `signIn` from `.cursor/rules/local-dev.mdc` / the feature-map harness.
 * Reuse FEATURE_MAP_ORIGIN / FEATURE_MAP_EMAIL / FEATURE_MAP_PASSWORD when they exist.
 */
import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ORIGIN = process.env.PERF_ORIGIN || process.env.FEATURE_MAP_ORIGIN || "http://localhost:5173";

export function findNpxPlaywright() {
  const npxRoot = path.join(os.homedir(), ".npm/_npx");
  if (!existsSync(npxRoot)) return [];
  const hits = [];
  for (const entry of readdirSync(npxRoot)) {
    const index = path.join(npxRoot, entry, "node_modules/playwright/index.mjs");
    if (existsSync(index)) hits.push(index);
  }
  return hits;
}

export async function loadChromium() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    "playwright",
    ...findNpxPlaywright(),
  ].filter(Boolean);
  const errors = [];
  for (const spec of candidates) {
    try {
      const href = spec.includes("/") ? pathToFileURL(spec).href : spec;
      const mod = await import(href);
      if (mod.chromium) return mod.chromium;
    } catch (error) {
      errors.push(`${spec}: ${error instanceof Error ? error.message : error}`);
    }
  }
  throw new Error(`playwright not found. Set PLAYWRIGHT_MODULE.\n${errors.join("\n")}`);
}

export async function goto(page, route, waitFor) {
  await page.goto(`${ORIGIN}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  if (waitFor) await page.locator(waitFor).first().waitFor({ timeout: 20000 });
  else await page.waitForTimeout(250);
}

export async function newPage(browser, { width = 1440, height = 900, headed = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  void headed;
  return { context, page };
}

/**
 * Sign in the harness user. Replace the body with this app's local-dev auth.
 * Public pages: set PERF_SKIP_AUTH=true.
 */
export async function signIn(page) {
  if (process.env.PERF_SKIP_AUTH === "true") return;
  const ready = process.env.PERF_READY_SELECTOR;
  if (ready) {
    await goto(page, process.env.PERF_START_PATH || "/", ready);
    return;
  }
  throw new Error(
    "Implement signIn() in scripts/perf/lib.mjs from local-dev / feature-map auth, or set PERF_SKIP_AUTH=true / PERF_READY_SELECTOR.",
  );
}

export async function measureClick(page, name, locator, { waitForResponse = null } = {}) {
  try {
    await locator.first().waitFor({ state: "visible", timeout: 15000 });
  } catch (error) {
    const shot = `/tmp/perf-fail-${name}.png`;
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    console.error(`measureClick ${name} locator not visible; url=${page.url()} shot=${shot}`);
    throw error;
  }
  await page.evaluate((label) => window.__PERF__?.beginInteraction(label), name);
  const pending = waitForResponse
    ? page.waitForResponse(waitForResponse, { timeout: 15000 }).catch(() => null)
    : Promise.resolve(null);
  const started = Date.now();
  await locator.first().click();
  const response = await pending;
  const interaction = await page.evaluate(async () => {
    const buffer = window.__PERF__;
    if (!buffer) return null;
    return buffer.endInteraction();
  });
  const network = [];
  if (response) {
    const timing = response.headers()["server-timing"] || "";
    network.push({
      url: response.url(),
      status: response.status(),
      durationMs: Date.now() - started,
      serverTiming: timing,
    });
  }
  return {
    name,
    wallClockMs: Date.now() - started,
    interaction,
    network,
  };
}

export function round(value) {
  if (value == null || Number.isNaN(Number(value))) return null;
  return Math.round(Number(value) * 10) / 10;
}

export function summarize(rows) {
  return rows.map((row) => {
    const event = row.interaction?.event;
    const commits = row.interaction?.reactCommits || [];
    const fetches = row.interaction?.fetches || [];
    const loafs = row.interaction?.loafs || [];
    const longTasks = row.interaction?.longTasks || [];
    return {
      name: row.name,
      dominant: row.interaction?.dominant || "unknown",
      clickToPaintMs: round(row.interaction?.clickToPaintMs ?? row.wallClockMs),
      eventDurationMs: round(event?.durationMs),
      inputDelayMs: round(event?.inputDelayMs),
      processingMs: round(event?.processingMs),
      presentationMs: round(event?.presentationMs),
      reactCommitMs: round(commits.reduce((sum, item) => sum + (item.actualDurationMs || 0), 0)),
      reactCommits: commits.length,
      longTaskMs: round(longTasks.reduce((sum, item) => sum + (item.durationMs || 0), 0)),
      loafMs: round(loafs.reduce((sum, item) => sum + (item.durationMs || 0), 0)),
      networkCount: fetches.length || row.network.length,
      networkMs: round(
        fetches.reduce((sum, item) => sum + (item.durationMs || 0), 0)
        || row.network.reduce((sum, item) => sum + (item.durationMs || 0), 0),
      ),
      serverTiming: fetches[0]?.serverTiming || row.network[0]?.serverTiming || null,
    };
  });
}

export function markdownTable(rows) {
  const header = [
    "Interaction",
    "Dominant",
    "Click→paint (ms)",
    "INP event (ms)",
    "Input",
    "Processing",
    "Presentation",
    "React commit (ms)",
    "Network (n / ms)",
  ];
  const lines = [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
  ];
  for (const row of rows) {
    const network = row.networkCount
      ? `${row.networkCount} / ${row.networkMs ?? "—"}`
      : "0 / 0";
    lines.push(`| ${[
      row.name,
      row.dominant,
      row.clickToPaintMs ?? "—",
      row.eventDurationMs ?? "—",
      row.inputDelayMs ?? "—",
      row.processingMs ?? "—",
      row.presentationMs ?? "—",
      row.reactCommitMs ?? "—",
      network,
    ].join(" | ")} |`);
  }
  return lines.join("\n");
}
