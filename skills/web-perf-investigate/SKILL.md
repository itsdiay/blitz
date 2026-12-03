---
name: web-perf-investigate
description: >-
  Investigate and fix UI click/interaction lag with a DEV-only four-layer
  stack (web-vitals onINP attribution, LoAF / long-task observers, React
  Profiler, fetch observer, Server-Timing) and a reproducible Playwright/CDP
  harness. Use for /web-perf-investigate, click lag, INP, interaction jank,
  or before/after perf traces.
---

# Web perf investigate

A playbook for investigating UI click lag in the **app you are working in**: instrument in DEV only, reproduce with `perf:trace`, split main-thread jank from network waterfall, fix the dominant layer, then prove it with a Before vs After table.

This skill ships in Blitz. It does **not** instrument Blitz. The stack belongs in the target app. Do not copy this `SKILL.md` into the app; a local copy would shadow this skill.

Framework-agnostic procedure. Concrete templates are React + Express + Vite. Adapt the DEV gate and the HTTP middleware; keep the four questions and the harness contract.

## When to use

- A click, tab, toggle, or save feels slow.
- INP, Event Timing, LoAF, or "the button didn't move until the API came back".
- You need a reproducible before/after, not a Lighthouse score.

Do not use this skill for RUM, Lighthouse CI, or Grafana/OTLP. Do not ship observers to production.

## Modes

- **Install.** No DEV perf stack yet. Copy [references/templates/](references/templates/), wire the DEV boot and Server-Timing, add `perf:trace`, write one scenario for the laggy flow. Then Investigate.
- **Investigate.** `/web-perf-investigate <scope>` where `<scope>` is a page, route, or control. Default when the user names a slow click. Reuse an existing stack (`src/perf/`, `window.__PERF__`, `yarn perf:trace`). Do not install a second buffer.
- **Full.** `/web-perf-investigate` with no argument only when the user asked to stand up the stack and run the named flow. Do not add scenarios for every page.

Reruns are idempotent: the same scenario name overwrites the same `*-before.json` / `*-after.json`. Do not create `foo-2.mjs`.

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop.
2. **Start from local-dev.** If `.cursor/rules/local-dev.mdc` exists, follow it (path: [repo-rules](../../rules/repo-rules.mdc)). If it is missing, follow `/setup-local-dev` first. Cloud agent: tmux. Desktop: the user's terminal when the long-running-dev-servers rule applies. One listener per port. Wait until the UI is actually usable.
3. **Find or install the stack.** If the app already has the four layers, reuse them. Otherwise Install (copy table below). Add `web-vitals` to the web app. Do not add `react-scan` as a dependency; it is optional, local, and DEV-only. Do not add `perf:trace` as a required CI check.
4. **Baseline.** Capture numbers **before** touching product logic. `yarn perf:trace --label=before` (or the repo's equivalent) against the live local app. Same origin, same scenario, same fixture.
5. **Diagnose.** Read the Dominant column. Fix that layer first. Details: [references/diagnosis.md](references/diagnosis.md). A 400ms PATCH with a 20ms React commit is a network/optimistic-UI bug, not a memoization bug.
6. **Fix at the cause.** Targeted changes only: click-to-play embeds, optimistic UI plus JSON that replaces a follow-up GET, `Promise.all` for independent queries, narrower context subscriptions, `useTransition` for tab switches. Do not sprinkle `React.memo` across the tree because a click felt slow.
7. **After.** Re-run the **exact** same harness: `yarn perf:trace --label=after`. Same scenario file, same fixture, same origin.
8. **Verify production ships zero observers.** Production-build the web app. The client bundle must not contain `__PERF__`, `web-vitals`, `long-animation-frame`, or `PerfRoot`. Server-Timing headers may stay; they are cheap.

   ```bash
   yarn build
   rg -l '__PERF__|web-vitals|long-animation-frame|PerfRoot' apps/web/dist dist build .next/static || true
   ```

   A match is a failed DEV gate. Fix the entry import so the bundler can dead-code-eliminate it.
9. **PR body.** Write `## Before vs After` from the two markdown tables (omit the section if the harness did not run). Shape: [references/examples/pr-body.md](references/examples/pr-body.md). Follow `/pull-request` for title, conditional Feature map / Evidence, and the plain opening summary.
10. **Report.** Stack reused or installed, scenario, dominant layer, what you changed, before/after numbers, and the prod-bundle grep result.

## Layers

Four layers, four questions. They share one in-memory buffer in DEV (`window.__PERF__`) and one local harness (`yarn perf:trace`). Production ships none of the client instrumentation.

| Layer | Question | Template | Production |
| --- | --- | --- | --- |
| **1. INP + LoAF** | Input delay, JS processing, or presentation? Which long animation frame / long task blocked paint? | `client/inp.ts`, `client/loaf.ts` via `web-vitals/attribution` `onINP` | Not shipped. Entry dynamic-imports `perf/boot` only when the bundler's DEV flag is true. |
| **2. React commits** | Which React commit ran during the click, and how long did it take? | `client/react.tsx` `<Profiler>` | React disables `Profiler` in the production build. `onRender` is also DEV-gated. Non-React apps skip this layer. |
| **3. Network** | Was the click waiting on the API? Was that time DB, or total request? | Express `server/serverTiming.ts` + DEV `client/fetch.ts` | Header is cheap and always on. Client observer is DEV-only. |
| **4. Harness** | Can anyone reproduce the same clicks and get a before/after table? | `harness/trace.mjs` | Local only. Not a CI required check. |

Do not add ad-hoc `console.time` in product UI. Add a scenario under `scripts/perf/scenarios/` and record into the buffer.

### DEV gate (dead-code eliminated)

Vite / Vite-like:

```ts
if (import.meta.env.DEV) {
  void import("./perf/boot");
}
```

Next.js / webpack: `process.env.NODE_ENV !== "production"` (compile-time). Wrap the tree with `<PerfRoot>` from the React template. Never a runtime feature flag, never a `feature_flags` row, never `localStorage`.

### Server-Timing

`serverTimingMiddleware` always sets `Server-Timing: total;dur=…` and `Timing-Allow-Origin: *`. Route code can add named marks:

```ts
import { measurePerf } from "../lib/perf/serverTiming.js";

const payload = await measurePerf("db", () => loadPage(...), "loadPage");
```

CORS must expose `Server-Timing` (and `Timing-Allow-Origin`) so the DEV fetch observer can parse the header when the web app talks to a sibling origin. Fastify/Hono: set the same two headers; copy the Express helper's `measurePerf` ALS if you want named `db` marks.

## Install

Copy into the app if missing. Fill origin, auth, and the scenario; do not invent a second buffer.

| Template | App path |
| --- | --- |
| `references/templates/client/*` | `apps/web/src/perf/` (or `src/perf/` if the app is not a workspace) |
| `references/templates/server/serverTiming.ts` | `apps/server/lib/perf/serverTiming.ts` (or `src/lib/perf/`) |
| `references/templates/server/serverTiming.test.ts` | next to that file, in the server test runner |
| `references/templates/harness/trace.mjs` | `scripts/perf/trace.mjs` |
| `references/templates/harness/lib.mjs` | `scripts/perf/lib.mjs` |
| `references/templates/harness/scenarios/example.mjs` | `scripts/perf/scenarios/<flow>.mjs` — rename to the laggy flow |

If the app has `package.json`, add (Yarn if the repo is Yarn):

```json
"perf:trace": "node scripts/perf/trace.mjs"
```

Add `web-vitals` to the web app. Wrap the tree with `<PerfRoot>` in the entry file (`main.tsx` or the root layout). Wire `serverTimingMiddleware` early on the API and CORS-expose `Server-Timing`. Implement `signIn` in `lib.mjs` from `.cursor/rules/local-dev.mdc` / the feature-map harness; reuse `FEATURE_MAP_ORIGIN` / `FEATURE_MAP_EMAIL` / `FEATURE_MAP_PASSWORD` when they already exist. Never print secret values. Copy the client tests (`buffer.test.ts`, `fetch.test.ts`) next to the modules. Use the Playwright already in the repo; do not add a second copy.

## Harness

App must already be running. Origin: `PERF_ORIGIN` or `FEATURE_MAP_ORIGIN` or the local-dev URL.

```bash
yarn perf:trace
yarn perf:trace --scenario=<flow> --label=before
yarn perf:trace --scenario=<flow> --label=after --headed
```

Writes JSON + markdown to `planning/scratch/perf/` when that tree exists, otherwise `.cursor/scratch/perf/` (gitignored), and `/opt/cursor/artifacts/perf/` when present. Do not commit harness output.

Adding a scenario:

1. Drive the live page in `scripts/perf/scenarios/<name>.mjs` with ARIA / `data-testid` selectors.
2. Wrap each click in `measureClick(page, "name", locator)`.
3. Pass `waitForResponse` only for clicks that are supposed to hit the API.
4. Register the scenario in `scripts/perf/trace.mjs`.

Click→paint includes an ~80ms harness wait (double rAF + timeout). **INP event** is the Chrome Event Timing duration (input + processing + presentation). Report both; do not treat click→paint as INP.

INP budgets (Chrome): good ≤ 200ms, needs improvement ≤ 500ms, poor > 500ms.

## Diagnosis

For each interaction the harness reports input delay, processing, presentation, and network (`fetch` + `Server-Timing` `total` vs `db`). The **dominant** column is the largest of those. Fix that layer first.

**Main-thread jank:** eager heavy embeds/iframes, universal CSS descendant selectors, unnecessary context subscriptions, synchronous heavy renders, tab switches that block paint.

**Network / waterfall perceived lag:** redundant PATCH then GET, sequential DB queries, UI that waits for the network before the control moves (optimistic update / `useTransition` missing).

Full split, budgets, and anti-patterns: [references/diagnosis.md](references/diagnosis.md).

## What not to do

- Do not ship observers, `web-vitals`, LoAF, the fetch monkey-patch, or `<Profiler onRender>` in the production client bundle.
- Do not add RUM, Lighthouse CI, or a product feature flag for this stack.
- Do not `console.time` in product UI.
- Do not fix a network waterfall with memoization.
- Do not change product logic before a `--label=before` run when the stack can already measure.
- Do not install a second buffer beside one the app already has.
- Do not make `perf:trace` a required branch-protection check.
