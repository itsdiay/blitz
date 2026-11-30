import { goto, measureClick } from "../lib.mjs";

/**
 * Skeleton scenario. Rename this file to the laggy flow and drive real ARIA /
 * data-testid locators. Wrap every measured click in measureClick.
 *
 * Pass waitForResponse only for clicks that are supposed to hit the API.
 */
export async function runExample(page) {
  const startPath = process.env.PERF_START_PATH || "/";
  await goto(page, startPath, process.env.PERF_READY_SELECTOR || "h1");
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__PERF__?.reset());

  const rows = [];
  const click = async (name, locator, opts) => {
    rows.push(await measureClick(page, name, locator, opts));
  };

  await click("primary-action", page.getByRole("button").first());

  const snapshot = await page.evaluate(() => window.__PERF__?.snapshot() || null);
  return { rows, snapshot };
}
