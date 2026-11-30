# Sample PR body (before vs after)

Labeled example. Numbers and interaction names here are generic (`details-tab`, `primary-action`) so a click-lag PR is easy to picture. Copy the **shape**. A real PR uses this app's scenario names and the two harness runs.

The web-perf-investigate skill writes this. `/pull-request` still owns title, feature-map, and evidence.

Click→paint includes an ~80ms harness wait (double rAF + timeout). **INP event** is the Chrome Event Timing duration (input + processing + presentation).

## When the harness ran

```markdown
## Before vs After

Same harness, same fixture, `http://localhost:<port>`. Click→paint includes an ~80ms harness wait; **INP event** is Chrome Event Timing (input + processing + presentation).

| Interaction | Before INP event | After INP event | Before network | After network | Before click→paint | After click→paint |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| details-tab | 16ms | 16ms | 0 | 0 | 141ms | 124ms |
| settings-tab | 24ms | 24ms | 0 | 0 | **238ms** | **163ms** |
| primary-action | 32ms | 16ms | **2 / 67ms** | **1 / 30ms** | 182ms | 178ms |
| Page INP | 32ms good | **24ms good** | | | | |

Chip clicks were already 16–24ms Event Timing. The lag people felt was **tab switches mounting a heavy embed** and **primary-action waiting on PATCH+GET before the control moved**.

Production client bundle: no `__PERF__`, no `web-vitals`, no `long-animation-frame`, no `PerfRoot`.
```

Bold the rows that moved. One sentence under the table: what the user felt vs what Event Timing already said.

If a row was skipped (control missing, auth, fixture), write `—` and say why in that sentence. Do not invent an after number.

## What not to write

- Do not paste the full JSON dump. The table is the evidence; JSON lives in scratch / artifacts.
- Do not mix a different scenario or origin between before and after.
- Do not claim INP improved when only click→paint moved (or the reverse) without saying which column.
- Do not skip the prod-bundle line when the PR added the DEV stack.
