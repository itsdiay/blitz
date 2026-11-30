#!/usr/bin/env node
/**
 * Reproducible local INP / LoAF / React / network harness.
 *
 *   yarn perf:trace
 *   yarn perf:trace --scenario=<flow> --label=before
 *   yarn perf:trace --scenario=<flow> --label=after --headed
 *
 * Requires the live app (PERF_ORIGIN / FEATURE_MAP_ORIGIN / local-dev URL).
 * Does not print secret values.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  ROOT,
  ORIGIN,
  loadChromium,
  newPage,
  signIn,
  summarize,
  markdownTable,
} from "./lib.mjs";
import { runExample } from "./scenarios/example.mjs";

const args = new Map();
for (const raw of process.argv.slice(2)) {
  const [key, value = "true"] = raw.replace(/^--/, "").split("=");
  args.set(key, value);
}

const scenarios = {
  example: runExample,
};

const scenario = args.get("scenario") || "example";
const label = args.get("label") || "run";
const headed = args.has("headed");
const defaultOut = existsSync(path.join(ROOT, "planning/scratch"))
  ? "planning/scratch/perf"
  : ".cursor/scratch/perf";
const outDir = path.resolve(ROOT, args.get("out") || defaultOut);
const artifactsDir = "/opt/cursor/artifacts/perf";

async function screenshot(page, file) {
  await mkdir(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
}

async function main() {
  const run = scenarios[scenario];
  if (!run) {
    throw new Error(`Unknown scenario: ${scenario}. Known: ${Object.keys(scenarios).join(", ")}`);
  }
  const chromium = await loadChromium();
  const browser = await chromium.launch({
    headless: !headed,
    args: process.env.CI ? ["--no-sandbox"] : [],
  });
  const { context, page } = await newPage(browser, { headed });
  const started = new Date().toISOString();
  try {
    await signIn(page);
    const result = await run(page);
    const summary = summarize(result.rows);
    await mkdir(outDir, { recursive: true });
    await mkdir(artifactsDir, { recursive: true }).catch(() => {});
    const jsonPath = path.join(outDir, `${scenario}-${label}.json`);
    const mdPath = path.join(outDir, `${scenario}-${label}.md`);
    const shotPath = path.join(outDir, `${scenario}-${label}.png`);
    await screenshot(page, shotPath);
    const payload = {
      scenario,
      label,
      origin: ORIGIN,
      started,
      finished: new Date().toISOString(),
      fixtureId: result.fixtureId || null,
      summary,
      inp: result.snapshot?.inp || null,
      rows: result.rows,
    };
    await writeFile(jsonPath, `${JSON.stringify(payload, null, 2)}\n`);
    const md = [
      `# ${scenario} (${label})`,
      "",
      `Origin: ${ORIGIN}`,
      result.fixtureId ? `Fixture: \`${result.fixtureId}\`` : "",
      `INP: ${payload.inp ? `${payload.inp.valueMs}ms ${payload.inp.rating}` : "n/a"}`,
      "",
      markdownTable(summary),
      "",
    ].filter((line, i, arr) => line !== "" || arr[i - 1] !== "").join("\n");
    await writeFile(mdPath, md);
    await writeFile(path.join(artifactsDir, `${scenario}-${label}.json`), `${JSON.stringify(payload, null, 2)}\n`).catch(() => {});
    await writeFile(path.join(artifactsDir, `${scenario}-${label}.md`), md).catch(() => {});
    console.log(md);
    console.log(`wrote ${jsonPath}`);
    console.log(`wrote ${mdPath}`);
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
