---
name: state-map
description: >-
  Find the explicit and implicit state machines in the app you are working
  in, and keep a living map of states, invariants, and transitions next to
  the feature map and the data map: one file per domain or feature area,
  related machines together, plus a small index. Confirm illegal states
  with a trace, test, or repro, including retries and concurrency, then
  fix them with regression tests. Use for /state-map, /state-map <scope>,
  status enums, workflow flags, or a screen whose flags disagree.
---

# State map

A State Map is a set of living files for every state machine in the **app you are working in**: explicit machines and the implicit ones made of flags. Each file is one scope. It records states, invariants, and transitions, plus the illegal ones the code can actually reach.

This skill ships in Blitz. It does **not** map Blitz. The map belongs in the target app repo, default:

`.agents/skills/state-map/references/states/`

`README.md` in that directory is the index. One markdown file per scope sits beside it. The directory sits next to the feature map (`.agents/skills/feature-map/references/features/`) and the data map (`.agents/skills/data-map/references/domains/`). If the repo already keeps a state map somewhere else, update that map instead of starting a second one. Never write a State Map into this plugin repo. Do not copy this `SKILL.md` into the app; a local copy would shadow this skill.

## Modes

- **Full.** `/state-map` with no argument. Find every machine. Assign each to a scope. Write every scope file. Rebuild the index. Remove files whose machines are gone, after moving any that remain. If the map is still a single `states.md`, split it into this directory and delete `states.md`.
- **Scoped.** `/state-map <scope>` where `<scope>` is a machine, feature, route, domain, or path. Update only the scope file(s) those machines live in. When a cross-file transition or invariant changes, update the other file too. Rewrite the index rows for the files you touched. Leave every other scope file and every other index row alone. If the map is still a single `states.md`, extract only the in-scope machines into the right scope file, delete those sections from `states.md`, and point the index at both. Delete `states.md` once it has no machines left.

Reruns are idempotent: the same scope overwrites the same markdown file, and the same machine id overwrites the same `##` section. Do not create `orders-2.md` or `order-status-2`.

## How to scope

One machine belongs to exactly one file. Assign it with the first rule that fits. If two machines share an invariant or a transition and those rules put them in different files, rule 4 puts them in one file.

1. **Data-map domain.** The authoritative status lives on a table. The file is that domain (`orders.md` for the orders domain). Same domain, same file, matching `references/domains/<domain>.md`.
2. **Feature-map area.** The machine is UI-only (no table). The file is that feature area, matching `references/features/<area>.md`.
3. **Code area.** Neither map exists yet. One file per directory that owns the reducer, the xstate machine, or the status enum (the app or package area). Implicit flags that only read that status join the file.
4. **Shared edge.** If steps 1 and 2 name different files, and the machines share an invariant or a transition, they go together. Prefer the domain file when a table owns the status. The scope line names the feature too.

Name the file after the scope, kebab-case, stable.

## When to split

A file should be readable in one sitting. Split when it has more than about 8 machines, or a reader has to scroll past an unrelated machine to follow one transition.

Split along the next boundary that already exists: a feature-map file, a data-map domain, or the directory that owns the code. Do not split two machines that share an invariant or a transition. Split a different cluster out. Do not give a lone boolean its own file when it already belongs to a cluster. After the split, update the index and write any edge that now crosses files on both sides, in the same PR.

## What counts as a machine

**Explicit.** xstate (`createMachine`, `setup`), reducers (`useReducer`, a `switch` on an action type), status enums (a union, a Prisma enum, a check constraint), and job or workflow flags (`pending`, `running`, `failed`, a step column).

**Implicit.** A cluster of ad-hoc booleans, a derived UI status (`error ? "error" : isLoading ? "loading" : ...`), and retry or error flags (`retryCount`, `lastError`, `canRetry`). The cluster is one machine when the screen's meaning depends on more than one flag. Document the combinations the code can reach. Do not write out the 2^n space.

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop.
2. **Find the map.** Default directory above. Read the code. Do not open `DATABASE_URL`. Do not invent a machine you did not see.
3. **Write the scopes** using the contracts below. Link the feature-map file and the data-map table from `Where` when they exist.
4. **Confirm bugs.** An illegal state or transition goes in `Confirmed bugs` only with evidence: a trace you captured, a test, or a repro you ran. Follow a real caller, test, or UI event. A `catch` counts when something invokes it. Retries and overlapping requests are in scope. A sentence that starts with "if a user maybe" is not a bug.
5. **Prioritize and group.** Rank confirmed bugs by impact: wrong money or data, a stuck job, a user who cannot continue, then cosmetic. Group related bugs into one issue per shared cause (the same machine, the same invariant, or the same retry or concurrency path). Use the tracker the repo already uses. Do not open a second tracker. Do not file one issue per state.
6. **Fix.** Each cluster is one PR: a regression test that fails on the current code and passes after the fix, plus the affected scope file(s) and the index updated in that same PR. A cross-file edge the fix changes is updated on both sides. Write the test first, run it, see it fail. If it passes, it is not a bug; take it out of `Confirmed bugs`. Then fix the cause and see the test pass. A scoped run fixes bugs only in the machines it touched. Use the app's test runner. If `yarn verify` exists, run it (the app's installed `verify` at `.agents/skills/verify`). If it does not, follow [grok-cloud-agent-toolkit](../../recipes/grok-cloud-agent-toolkit/RECIPE.md) before adding a second harness.
7. **Start the app only for a repro.** Follow `.agents/rules/local-dev.md` (path: [repo-rules](../../rules/repo-rules.mdc)). If it is missing, follow `/setup-local-dev` first. Inventory itself does not need a running app.
8. **Install the check.** In every mode, look for `scripts/check-pr-maps.mjs`, or another CI job that already checks this map. If there is none, follow [recipes/pr-maps-guard](../../recipes/pr-maps-guard/RECIPE.md) in this same PR. It is part of this skill, so do it without being asked, and do not design another workflow. If the script exists but `state.globs` is empty, fill it and the workflow `paths:`. Then run `node scripts/check-pr-maps.mjs` and fix what it names.
9. **PR body.** When this PR changes state-map files, `/pull-request` adds `## State map`: one or two sentences, plus a markdown link to every changed file on the PR branch (the index and each scope file). The test plan names the regression test. If the map was not changed, that section is omitted. If machine code changed but no state, invariant or transition did, write `State map not needed: <why>` instead, with the real reason.
10. **Report.** Scopes written or updated, the check result, machines moved, confirmed bugs, issues opened, tests that failed then passed, and every skip with the blocker.

Leave a confirmed bug unfixed only when the user asked to document, or the fix needs a product decision. Then the issue stays open and `Confirmed bugs` keeps the evidence and the issue link.

## Index

`states/README.md` is the index. It has a one-line note on how to read the map, links to the feature-map README and the data-map README when those maps exist, and a table. No transition tables and no machine bodies.

| File | Scope | Machines |
| --- | --- | --- |
| [orders](orders.md) | Orders domain. Checkout reads `order-status`. | `order-status`, `pay-button` |

One row per scope file. Scoped runs rewrite the rows they touched and leave the other rows alone. Full runs rebuild the table.

## Scope file contract

Every scope file starts with one short paragraph: the scope, the feature-map area, and the data-map domain. Then one `## <machine-id>` per machine, kebab-case, stable (`orderStatus` → `order-status`). These H3s, in order:

1. `Where` — explicit or implicit, the file paths, the feature-map link, the data-map table. Write each source file that holds the machine's status or transitions as a full path from the repo root, in backticks (`` `apps/server/src/orders/status.ts` ``). CI reads these: when one changes, this file must change too. Leave out files that only display the state.
2. `States` — the states, or the flag combinations, the code can actually be in.
3. `Invariants` — what must hold. Name the regression test here once it exists.
4. `Transitions` — one table: `From`, `Event`, `To`, `Where`.
5. `Confirmed bugs` — omit this heading when there is nothing confirmed. Each entry: what is reachable, the evidence (trace, test name, or repro), the impact, and the issue link.

When a fix lands, delete that bug entry. Keep the invariant, and name the test, so the rule stays.

A transition that crosses files is a row in **both** tables. `Where` links to the other file's machine heading. An invariant has one owner: the file whose machine would be wrong if it broke. That file has the full wording. The other file lists a link under `Invariants`, not a second wording.

```markdown
| From | Event | To | Where |
| --- | --- | --- | --- |
| placed | fulfill | shipped | [shipping](shipping.md#shipment-status) `markShipped` |
```

The shipping file has the same row, with `Where` pointing back at `orders.md#order-status`. Its `Invariants` line is `Shared with [orders](orders.md#order-status): a shipment exists only after placed.`

Concurrency evidence is two overlapping results (a test that lets both finish, or a trace where the slower one lands last). Two calls in sequence are not a concurrency proof. Retry evidence is a failure and then a retry, asserting the failure flag is not still set in the next state.

## Do not

- Put every machine in one file.
- Split two machines that share an invariant or a transition.
- Write a shared invariant twice. One owner, one link from the other side.
- Leave a cross-file edge on only one side.
- Document a transition you cannot reach.
- Fix a symptom flag and leave a second writer of the same status.
- Ship the test only on the green side. The failing run is part of the proof.
- Paste a column dump or a feature-map screenshot into a scope file.
- Put machine bodies in the index.
- Start a second state map beside one the repo already has.
