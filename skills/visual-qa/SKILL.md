---
name: visual-qa
description: >-
  Browser visual QA for the app you are working in. layout-shift loads
  in-scope pages with a slow network and cache disabled, at mobile and
  desktop, records every layout shift (including after clicks), and fixes
  the cause. responsive checks several widths with touch and throttled 3G.
  Evidence goes through shot and pr-screenshots. Use for /visual-qa,
  /visual-qa layout-shift, /visual-qa responsive, layout shift, CLS, or a
  layout that breaks at a width. Interaction lag is /web-perf-investigate.
---

# Visual QA

Check the **app you are working in** for layout shift and for layouts that break across widths. Fix the cause. Prove each fix with before and after evidence on the orphan `pr-screenshots` branch.

This skill ships in Blitz. It does **not** QA Blitz. Do not copy this `SKILL.md` into the app. Do not install a second Playwright, a visual-QA framework, or a CI job. Use the Playwright the repo already has (the app's installed `shot` at `.cursor/skills/shot` loads it). If `shot` is not installed yet, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) first. Scratch captures go to `planning/scratch/visual-qa/` when that tree exists, otherwise `.cursor/scratch/visual-qa/` (gitignored).

A control that is slow to respond, with nothing moving, is `/web-perf-investigate`. Do not copy the INP/LoAF stack, `perf:trace`, or the Before vs After table into this skill. If a page both shifts and lags, fix the shift here and point the lag at that skill.

## Modes

- **layout-shift.** `/visual-qa layout-shift` or `/visual-qa layout-shift <scope>`. `<scope>` is a route, area, or flow. Load every in-scope page with cache disabled and DevTools Slow 3G, at mobile and desktop. Record every layout shift, then click the main flow and record shifts after the click too.
- **responsive.** `/visual-qa responsive` or `/visual-qa responsive <scope>`. Several widths, touch on phone widths, same Slow 3G. Fix anything that looks broken or feels off: overflow, clipped text, overlapping controls, a sticky bar covering the primary control, a dialog past the viewport, a tap target a person would miss. A control that is slow, with nothing out of place, is `/web-perf-investigate`.
- **Both.** `/visual-qa` with no mode runs both. With a scope, only that scope. With no scope, the main reachable pages from the feature map (or the routes you can open). Skip logout, delete, deploy, and anything that needs unpaid external APIs.

Reruns overwrite the same artifact name. Do not create `foo-2`.

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop.
2. **Start from local-dev.** If `.cursor/rules/local-dev.mdc` exists, follow it (path: [repo-rules](../../rules/repo-rules.mdc)). If it is missing, follow `/setup-local-dev` first. Cloud agent: tmux. Desktop: the user's terminal when the long-running-dev-servers rule applies. One listener per port. Wait until the UI is usable. Auth is the seed-login storage state the app's installed `shot` already uses (`.cursor/skills/shot`). If that skill is not installed yet, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md). Do not add a preview login.
3. **Pages.** Prefer the feature map's routes and driving steps (`/feature-map`). If the map has no file for this scope, use the routes you can open. Dynamic routes wait for a concrete fixture.
4. **Drive.** Playwright already in the repo, cache off, Slow 3G, the widths for this mode. If Playwright is missing, install `shot` from [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) first; that brings the same dependency. Do not add a second copy. Attach the shift observer before navigation. Click the main flow after load on layout-shift. Write findings to scratch. Do not commit scratch.
5. **Fix the cause.** Reserve the box. See [Causes](#causes). Leave a sub-pixel twitch that moves no control, and say so in the report.
6. **Evidence.** Layout-shift: a before video and an after video of every fix, plus a list of what changed and why. Responsive: a before screenshot and an after screenshot of every fix, plus a short summary. Stills go through the app's installed `shot` (`yarn shot`, `.cursor/skills/shot`, real address bar). If it is not installed yet, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md). Videos use the orphan-branch upload in [visual evidence](../pull-request/references/visual-evidence.md) and are linked, not inlined. See [Evidence](#evidence).
7. **PR.** Follow `/pull-request`. A fix that does not add, change, or remove a feature skips `/feature-map`. `## Evidence` is required when a fix shipped. Omit it when you found nothing to fix.
8. **Report.** Pages opened, shifts fixed, widths fixed, evidence names, and every skip with the blocker.

## Conditions

Same throttle for both modes. DevTools Slow 3G: latency 400ms, download 50_000 bytes/s, upload 50_000 bytes/s.

```js
const client = await context.newCDPSession(page);
await client.send("Network.setCacheDisabled", { cacheDisabled: true });
await client.send("Network.emulateNetworkConditions", {
  offline: false,
  latency: 400,
  downloadThroughput: 50_000,
  uploadThroughput: 50_000,
});
```

Block service workers (`serviceWorkers: "block"`) so a worker does not serve a warm cache. If the page is blank without its worker, allow the worker and say so.

Widths:

- **layout-shift:** mobile `390×844` (`hasTouch: true`, `isMobile: true`) and desktop `1440×900`. Those match the installed `shot` defaults.
- **responsive:** the breakpoints the stylesheet actually uses, plus 390 and 1440 when they are missing. Touch on widths below the app's first desktop breakpoint (else below 768). Do not invent a width the CSS never mentions beyond those two anchors.

## What to record

Install this with `addInitScript` before `goto`. Keep it running through the clicks.

```js
window.__shifts = [];
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    window.__shifts.push({
      value: entry.value,
      startTime: entry.startTime,
      hadRecentInput: entry.hadRecentInput,
      sources: [...(entry.sources || [])].map((source) => {
        const node = source.node;
        const label = node
          ? `${node.tagName}${node.id ? "#" + node.id : ""} ${(node.innerText || "").slice(0, 40)}`
          : "";
        return { node: label, previous: source.previousRect, current: source.currentRect };
      }),
    });
  }
}).observe({ type: "layout-shift", buffered: true });
```

CLS drops entries with `hadRecentInput`. This skill keeps them. A button that moves as the pointer arrives is the bug. Also keep shifts from fonts swapping, images arriving, data replacing a skeleton, and text changing width when a number updates.

Do not wait for `networkidle` or `document.fonts.ready` before you start recording. Those waits hide the shift.

## Causes

- The image or media has `width` and `height`, or `aspect-ratio`, before the bytes arrive.
- The skeleton is the same box as the content it stands in for.
- Text that updates (counts, money, timers) uses `font-variant-numeric: tabular-nums`.
- The fallback font and the final font share a line box (metric overrides, or a reserved block). A blank swap is not a fix.
- The button's label, icon, and width are reserved before the click handler runs.

## Evidence

Fixes on the same page and the same flow may share one before and one after when every fix is visible in that pair. The list still has one line per fix.

| Mode | Required proof | How it is captured |
| --- | --- | --- |
| layout-shift | Before video, after video, and one line per fix: what changed and why | Playwright `recordVideo` into scratch, then the [visual evidence](../pull-request/references/visual-evidence.md) upload onto `pr-screenshots/<folder>/`. Link the file. GitHub will not play it inline. |
| responsive | Before screenshot, after screenshot, and a short summary | `yarn shot` (`--mobile` on a phone width) so the address bar is real |

Name files `<slug>-layout-shift-before.webm` and `<slug>-responsive-before.png` (and `-after`). Copy a file to `/opt/cursor/artifacts/` when that directory exists so the `[Cursor]` fallback has a real URL. Do not use an artifact path as an `![](...)` src. Do not push videos through `shot`'s PNG-only pusher. Do not ship a headless `page.screenshot()` as the PR still.

Caption contract is [visual evidence](../pull-request/references/visual-evidence.md): a visible plain-text line directly above the image (what it is of, and what to look out for). GitHub does not display alt text. Keep `[Cursor](…) · [GitHub](…)` under the image.

## Do not

- Clip the jump with `overflow: hidden`, or delay first paint until every asset arrives so the shift happens off-screen.
- Treat a slow click with no movement as a layout bug. Follow `/web-perf-investigate`.
- Composite a fake address bar, or commit scratch captures onto the PR branch.
- Add this pass as a required branch-protection check.
