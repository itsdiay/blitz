import assert from "node:assert/strict";
import test from "node:test";
import { markdownFor, parseArgs } from "./shot.mjs";

test("parseArgs parses Xvfb/design-audit flags cleanly", () => {
  const parsed = parseArgs([
    "--pr",
    "42",
    "--name",
    "landing-l4",
    "--url",
    "/#/landing",
    "--logged-out",
    "--mobile-only",
    "--click",
    "[data-testid='open']",
    "--step",
    "fill::#email::a@b.co",
    "--scroll-selector",
    "#watch",
    "--scroll-y",
    "1200",
    "--viewport-out",
    "/tmp/vp.png",
    "--storage",
    "prime-colour=tide",
    "--theme",
    "light,dark",
  ]);
  assert.equal(parsed.pr, "42");
  assert.equal(parsed.loggedOut, true);
  assert.equal(parsed.mobile, true);
  assert.equal(parsed.mobileOnly, true);
  assert.deepEqual(parsed.clicks, ["[data-testid='open']"]);
  assert.deepEqual(parsed.steps, ["fill::#email::a@b.co"]);
  assert.equal(parsed.scrollSelector, "#watch");
  assert.equal(parsed.scrollY, 1200);
  assert.equal(parsed.viewportOut, "/tmp/vp.png");
  assert.deepEqual(parsed.storage, { "prime-colour": "tide" });
  assert.deepEqual(parsed.theme, ["light", "dark"]);
});

test("markdownFor emits private-repo-safe blob/pr-screenshots URLs and never raw.githubusercontent.com", () => {
  const md = markdownFor({
    github: { owner: "acme", repo: "app" },
    pr: "12",
    fileName: "home-dark",
    caption: "Home desktop dark",
  });
  assert.ok(md.includes("https://github.com/acme/app/blob/pr-screenshots/pr-12/home-dark.png?raw=true"));
  assert.ok(md.includes("[GitHub](https://github.com/acme/app/blob/pr-screenshots/pr-12/home-dark.png)"));
  assert.ok(!md.includes("raw.githubusercontent.com"));
  assert.ok(md.startsWith("Home desktop dark\n"));
});
