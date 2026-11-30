# Diagnosis

Split **main-thread jank** from **network / waterfall perceived lag**. The harness Dominant column is the first fork. Do not memoize a network problem. Do not add a fetch cache for a 200ms YouTube iframe.

## How to read a click

For each interaction:

| Column | Meaning | Fix here |
| --- | --- | --- |
| **Input delay** | Main thread was busy before the event handler ran. | Work already in flight: long tasks, hydration, eager embeds on the current tree. |
| **Processing** | Handlers + React work until the next paint. | Heavy render, wide context, layout-thrashing CSS, synchronous compute in the click path. |
| **Presentation** | Style / layout / paint after processing. LoAF `styleAndLayout` belongs here. | Universal descendant selectors, large DOM inserts, iframe/embed paint. |
| **Network** | `fetch` calls started by that click, with `Server-Timing` `total` vs `db`. | Extra round-trips, sequential queries, UI blocked on the response. |

The **dominant** column is the largest of those (see `client/buffer.ts`). A 400ms PATCH with a 20ms React commit is a network/optimistic-UI bug, not a memoization bug.

INP budgets (Chrome): good ≤ 200ms, needs improvement ≤ 500ms, poor > 500ms.

Click→paint is wall time including an ~80ms harness wait (double rAF + timeout). **INP event** is Chrome Event Timing (input + processing + presentation). Chip clicks at 16–24ms Event Timing with 200ms+ click→paint means the handler was cheap and something else (iframe mount, waiting on PATCH+GET) is what the user felt.

## Main-thread jank

True jank: the click handler, React commit, style/layout, or a long task delayed paint.

Common causes:

- **Eager heavy embeds / iframes.** YouTube, maps, rich media mounted on first paint of a tab or row. Click-to-play: thumbnail until Play. Keep eager only on surfaces that must autoplay (public player, in-progress editor).
- **Universal CSS descendant selectors.** e.g. `[&_*]:no-scrollbar` on a page root. Every node pays style invalidation. Scope the rule to the scroller that needs it.
- **Unnecessary context subscriptions.** A layout that reads `useContext` for a value it never renders. Every provider update re-renders the subtree. Read the value in the child that needs it, or split the context.
- **Synchronous heavy renders.** Large lists, derived data, or markdown on the click path. `useTransition` for tab switches and non-urgent tree swaps so the clicked control can paint first.
- **Long tasks / LoAF scripts.** Attribution `scripts[].source` points at the file. Look there before guessing.

If Event Timing processing is already ≤ 16ms and Dominant is still `processing` / `presentation`, the cost is in paint of what the click *mounted*, not in the handler.

## Network / waterfall perceived lag

The control did not move until a round-trip settled. Event Timing can look "good" (16–32ms) while the user waited 200ms+.

Common causes:

- **Redundant PATCH then GET.** Mutation returns 204 / `{ ok: true }`, then the client refetches the resource. Return the updated JSON from the PATCH and merge it. One request.
- **Sequential DB queries.** Independent reads in a `loadX` path awaited one after another. `Promise.all`. Mark the batch with `measurePerf("db", ...)`.
- **Blocking UI on the network.** Toggle / tab / primary-action waits for the response before updating local state. Optimistic update; reconcile from the JSON. `useTransition` when the next view is allowed to be pending.
- **Waterfall of client fetches.** Click → A → then B. If B does not need A's body, fire together.

`Server-Timing` `total` vs `db`: if `db` ≈ `total`, the API handler is waiting on queries. If `total` ≫ `db`, the gap is app code, auth, or serialization — not Postgres.

## Fix order

1. Dominant layer only. One cause at a time when you can, so the after table is attributable.
2. Measure again with the same scenario before stacking a second fix, unless two causes are on the same click and you already have the baseline.
3. Re-read Dominant. If it flipped from `network` to `processing`, stop celebrating the PATCH and look at what the click now mounts.

## Anti-patterns

- `React.memo` / `useMemo` everywhere because a click felt slow.
- A DEV overlay (`react-scan`) left in `boot.ts` without `import.meta.env.DEV` (or the webpack equivalent).
- Logging INP to the product logger or analytics. This stack is not RUM.
- Treating Lighthouse TBT / LCP as a substitute for the interaction table.
- Changing the scenario selectors between `--label=before` and `--label=after`.
