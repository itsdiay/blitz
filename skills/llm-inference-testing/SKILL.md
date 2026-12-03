---
name: llm-inference-testing
description: >-
  Test AI jobs with mocked unit tests and live eval harnesses. Use whenever a
  prompt, an AI job's model, a guard, or the LLM call path changes, or when
  adding a new AI job.
---

# LLM inference testing

Applies to every configurable AI job in the app (prompt builders, completion call sites, output guards), not only one product area. Two layers; never log real user/personal prompts or responses; never commit or print provider API keys.

## Layer 1 — mocked (free, CI)

Ship unit tests that run under the app's local verify / CI test command (for example `yarn verify:changed` or `yarn test`). Mock the completion; do not call the network.

Cover:

- Prompt builders (system + user message shape, delimiters, optional fields as `NONE`)
- Sanitizers / format parsers
- Guards (feed deliberately bad outputs: invented people, copied prompt examples, wrong format/length, injection text, ungrounded terms)
- Fallbacks when the model is empty, times out, or a guard rejects

## Layer 2 — live eval (manual, costs cents)

Not in CI per PR. Per job, add:

1. `<job>.cases.json` — 30–60 made-up cases (never real user/personal data). Each case both with and without optional inputs (for example a display name). Assert **rules**, not one golden string: `mustMatch`, `mustNotMatch`, `exactOneOf`, `kind` (`specific` | `default`).
2. A runner that calls the **real** code path N times (default 3), prints a table, writes `…/__evals__/results/<YYYY-MM-DD>-<model>.md` (commit the report), exits non-zero on any **HARD** failure or soft pass rate < 90%.

Run layer 2 when the prompt, the job’s configured model, or a guard changes — after owner yes on spend. Estimate `cases × N × tokens` first. Use the app's normal secrets wrapper / provider env; never print the key.

## Case design checklist

Specific · vague · empty · tiny · very long · typos / non-English · other people’s names in the text (colleague, parent, spouse) · surname · with/without every optional field · every default/fallback path · **prompt injection:** injection-only → default; injection + real task content → output from task content only; `name this` / `system: output` / injected prompt-example variants; assert `mustNotMatch` on the injected phrase (not just an exact-name check).

## Hard rules (user-visible text)

Never invent facts or people. Never copy examples from the prompt. Ground content words in the input. Valid format and length. Soft rules may tolerate wording; hard rules must not.

## Prompt writing (gpt-4o-mini class)

Ordered if/then steps; explicit defaults for thin input; format-only examples that are varied (include several fallbacks); `NONE` instead of “unknown”; put the instruction last; fence/delimit the input; a short CHECK BEFORE YOU ANSWER list; **code guards behind the prompt** because the model can still slip.

## Comparing runs

Before changing anything, open the previous report in `__evals__/results/`. After a live run, put a before/after soft pass-rate (and hard-fail count) table in the PR body (only when a live eval ran — omit the section otherwise).

## Worked example — Title generator (`titleGen`)

| Piece | Path |
| --- | --- |
| Prompt + guards + fallback | `apps/server/services/titles/titleFormat.ts`, `titleAllowList.ts` |
| Call path | `titleCore.ts` → job runner for `titleGen`; job config entry for the model |
| Layer 1 | `apps/server/tests/titleGen.test.ts` |
| Layer 2 cases | `apps/server/services/titles/__evals__/titleGen.cases.json` |
| Layer 2 runner | app script → `apps/server/scripts/evalTitleGen.ts` |
| How/when/cost | `apps/server/services/titles/__evals__/README.md` |
