---
name: state-map
description: >-
  Find the explicit and implicit state machines in the app you are working
  in, and keep one living file of states, invariants, and transitions next
  to the feature map and the data map. Confirm illegal states with a trace,
  test, or repro, including retries and concurrency, then fix them with
  regression tests. Use for /state-map, /state-map <scope>, status enums,
  workflow flags, or a screen whose flags disagree.
---

# State map

A State Map is one living file of every state machine in the **app you are working in**: explicit machines and the implicit ones made of flags. It records states, invariants, and transitions, plus the illegal ones the code can actually reach.

This skill ships in Blitz. It does **not** map Blitz. The file belongs in the target app repo, default:

`.cursor/skills/state-map/references/states.md`

That path sits next to the feature map (`.cursor/skills/feature-map/references/features/`) and the data map (`.cursor/skills/data-map/references/domains/`). If the repo already keeps a state map somewhere else, update that file instead of starting a second one. Never write a State Map into this plugin repo. Do not copy this `SKILL.md` into the app; a local copy would shadow this skill.

## Modes

- **Full.** `/state-map` with no argument. Find every machine. Rewrite the file. Remove machines whose code is gone. If an older map is split across files, fold it into this one file and delete the extras in the same PR.
- **Scoped.** `/state-map <scope>` where `<scope>` is a machine, feature, route, or path. Update only those machines and their index lines. Leave every other machine alone. Do not fold a split map on a scoped run.

Reruns are idempotent: the same machine id overwrites the same `##` section. Do not create `order-status-2`.

## What counts as a machine

**Explicit.** xstate (`createMachine`, `setup`), reducers (`useReducer`, a `switch` on an action type), status enums (a union, a Prisma enum, a check constraint), and job or workflow flags (`pending`, `running`, `failed`, a step column).

**Implicit.** A cluster of ad-hoc booleans, a derived UI status (`error ? "error" : isLoading ? "loading" : ...`), and retry or error flags (`retryCount`, `lastError`, `canRetry`). The cluster is one machine when the screen's meaning depends on more than one flag. Document the combinations the code can reach. Do not write out the 2^n space.

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop.
2. **Find the file.** Default path above. Read the code. Do not open `DATABASE_URL`. Do not invent a machine you did not see.
3. **Write the machines** using the contract below. Link the feature-map file and the data-map table from `Where` when they exist.
4. **Confirm bugs.** An illegal state or transition goes in `Confirmed bugs` only with evidence: a trace you captured, a test, or a repro you ran. Follow a real caller, test, or UI event. A `catch` counts when something invokes it. Retries and overlapping requests are in scope. A sentence that starts with "if a user maybe" is not a bug.
5. **Prioritize and group.** Rank confirmed bugs by impact: wrong money or data, a stuck job, a user who cannot continue, then cosmetic. Group related bugs into one issue per shared cause (the same machine, the same invariant, or the same retry or concurrency path). Use the tracker the repo already uses. Do not open a second tracker. Do not file one issue per state.
6. **Fix.** Each cluster is one PR: a regression test that fails on the current code and passes after the fix, plus this file updated in that same PR. Write the test first, run it, see it fail. If it passes, it is not a bug; take it out of `Confirmed bugs`. Then fix the cause and see the test pass. A scoped run fixes bugs only in the machines it touched. Use the app's test runner. If `yarn verify` exists, run it (`/verify`). Do not add a second harness.
7. **Start the app only for a repro.** Follow `.cursor/rules/local-dev.mdc` (path: [repo-rules](../../rules/repo-rules.mdc)). If it is missing, follow `/setup-local-dev` first. Inventory itself does not need a running app.
8. **PR body.** When this PR changes the state map, `/pull-request` adds `## State map`: one or two sentences, plus a markdown link to the file on the PR branch. The test plan names the regression test. If the map was not changed, that section is omitted.
9. **Report.** Machines written or updated, confirmed bugs, issues opened, tests that failed then passed, and every skip with the blocker.

Leave a confirmed bug unfixed only when the user asked to document, or the fix needs a product decision. Then the issue stays open and `Confirmed bugs` keeps the evidence and the issue link.

## File contract

The file is the map. No sibling README. Top to bottom:

1. One short paragraph: how to read the file, and links to the feature-map README and the data-map README when those maps exist.
2. `## Index` — one bullet per machine: the id in backticks, and what it decides.
3. One `## <machine-id>` per machine, kebab-case, stable (`orderStatus` → `order-status`). These H3s, in order:
   1. `Where` — explicit or implicit, the file paths, the feature-map link, the data-map table.
   2. `States` — the states, or the flag combinations, the code can actually be in.
   3. `Invariants` — what must hold. Name the regression test here once it exists.
   4. `Transitions` — one table: `From`, `Event`, `To`, `Where`.
   5. `Confirmed bugs` — omit this heading when there is nothing confirmed. Each entry: what is reachable, the evidence (trace, test name, or repro), the impact, and the issue link.

When a fix lands, delete that bug entry. Keep the invariant, and name the test, so the rule stays.

```markdown
| From | Event | To | Where |
| --- | --- | --- | --- |
| failed | retry | placed | `retryOrder` |
```

Concurrency evidence is two overlapping results (a test that lets both finish, or a trace where the slower one lands last). Two calls in sequence are not a concurrency proof. Retry evidence is a failure and then a retry, asserting the failure flag is not still set in the next state.

## Do not

- Document a transition you cannot reach.
- Fix a symptom flag and leave a second writer of the same status.
- Ship the test only on the green side. The failing run is part of the proof.
- Paste a column dump or a feature-map screenshot into this file.
- Start a second state map beside one the repo already has.
