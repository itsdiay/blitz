---
name: design-prompt
description: >-
  Use when designing or rewriting an AI job prompt (new job, prompt change,
  model change, or when outputs look hallucinated). Interactive walkthrough
  from requirements to evals with the owner.
---

# Design a prompt (interactive)

For **every** configurable AI job (prompt + completion call path + guards), not only one product area. The owner is often a domain expert or founder — ask in plain language. Testing mechanics live in **`llm-inference-testing`**; this skill is the conversation that gets to a shippable prompt.

> If the job is overloaded (mixing classification, deterministic math, explicit refusals, or multi-stage orchestration in one shot), start with **`design-pipeline`** first, then return here for each individual inference step.

## How to run this skill

- Work **one phase at a time**. Ask a short question set, then **stop and wait** for answers.
- Never invent requirements, hard rules, defaults, or cases the user has not confirmed.
- Never ship prompt text the user has not seen and approved.
- Never run a live eval (or re-run) without a fresh owner yes on spend.
- Never edit an eval case just to make it pass without telling the user and getting OK.
- Keep messages short: a few bullets or numbered questions, then pause. Do not dump the whole checklist at once.
- If the user is unsure, offer 2–3 concrete options instead of guessing.

## When to use

- New AI job
- Prompt rewrite or material wording change
- Job model change in app/job config
- Outputs look invented, copy prompt examples, or ignore missing inputs

## Phase 1 — Gather requirements (interview)

Ask, then wait:

1. What does the job decide or produce, and who sees it?
2. Every input — which can be missing / empty?
3. Exact output format and length limits
4. User-visible **hard** rules (must never happen: invented people, copied examples, ungrounded facts, …)
5. Soft preferences (tone, specificity, style)
6. Default output for **each** missing-input case
7. Target model and cost / latency limit (small models like `gpt-4o-mini` need ordered steps and code guards)
8. Safety / privacy: no real user/personal data in prompts, logs, fixtures, or eval cases

Write a one-page `REQUIREMENTS.md` next to the job (or under its `__evals__/`), show it, and get an **explicit OK** before Phase 2. The file is the contract: if the prompt or cases later disagree with it, stop and ask which to change.

## Phase 2 — Failure-first case list

Together list how it can go wrong. Use the case checklist in `llm-inference-testing` (thin / missing optional / other people’s names / injection / off-topic / long / typos / with-and-without optional fields / every fallback / injection-only vs injection+task content).

Draft **made-up** cases (never real user/personal data) with **rules** (`mustMatch`, `mustNotMatch`, `exactOneOf`, `kind`) — not one golden string. Aim for both with and without each optional input. Show the list; wait for approval before Phase 3.

## Phase 3 — Draft prompt + guards

Draft in small-model style (see `llm-inference-testing`):

- Ordered if/then steps; explicit defaults; `NONE` not “unknown”
- Format-only, varied examples (include fallbacks); instruction last; fenced input; CHECK list
- Code guards and fallbacks **behind** the prompt (model can still slip)

Show the **full** prompt to the user. Get OK **before** writing production code. Mirror the approved text into the layout in Phase 6.

## Phase 4 — Build the tests

Follow **`llm-inference-testing`**:

- Layer 1: mocked unit tests (prompt builder, sanitizer, guards with deliberately bad outputs, fallbacks) — free, CI via the app's verify/test command
- Layer 2: `<job>.cases.json` + eval runner (N=3, report under `__evals__/results/`, hard fail or soft < 90% → non-zero). Not in CI per PR.

## Phase 5 — Run and interpret WITH the user

1. Estimate `cases × N × tokens` / cents; get owner yes to spend.
2. Run once; commit the Markdown report.
3. Walk results **with** the user: inputs and exact outputs; **hard failures first**; then soft/style; then anything that passed for the wrong reason (weak rule).
4. Propose fixes (prompt / guards / cases). User chooses. Change only what they pick. Re-run only with a **fresh** yes.
5. Never silent-weaken a case to green without saying so.

## Phase 6 — Organize and record

Prescribe one layout per job under its service folder (adapt names to the job key):

```text
apps/server/services/<area>/
  prompts/<job>.md                 # current approved prompt (mirrored from code)
  __evals__/
    <job>.cases.json
    README.md                      # how / when / cost
    DECISIONS.md                   # date, change, why, before/after pass rates, who approved
    results/<YYYY-MM-DD>-<model>.md
```

**Title generator (`titleGen`) reference layout** (follow it; call out differences if you diverge):

| Piece | Path |
| --- | --- |
| Approved prompt mirror | `apps/server/services/titles/prompts/titleGen.md` (also the system prompt string in `titleFormat.ts`) |
| Cases / README / results | `apps/server/services/titles/__evals__/` |
| Runner | app script → `apps/server/scripts/evalTitleGen.ts` |
| Layer 1 | `apps/server/tests/titleGen.test.ts` |
| Testing skill | `llm-inference-testing` |

New jobs should prefer `prompts/<job>.md` + `__evals__/DECISIONS.md`. If you match a different existing layout instead, say so in the PR.

`DECISIONS.md` entries: date · what changed · why · before/after soft % and hard-fail count · who approved the spend / prompt.

## Phase 7 — Close-out checklist

- [ ] User approved requirements, prompt, and case list
- [ ] Layer 1 mocked tests green (app verify/test command)
- [ ] One live run recorded; before/after table in the PR body (omit that section if no live run)
- [ ] `DECISIONS.md` updated
- [ ] No secrets, provider keys, or real user/personal data in prompts / fixtures / logs / reports
- [ ] PR body links the committed `__evals__/results/…` report when a report was committed

## Worked example — Title generator (`titleGen`)

Owner-approved `prompts/titleGen.md` → guards in `titleFormat.ts` → mocked `titleGen.test.ts` → live eval with `__evals__/titleGen.cases.json`. When designing another job, copy that conversation shape; when testing, open `llm-inference-testing`.

## Hard rules for the agent

- Talk to the user; do not skip phases.
- Link to `llm-inference-testing` for mechanics; do not paste that skill here.
- Prefer small default models with handholding over silent model upgrades.
- Prefer code guards + defaults over hoping the model obeys.
- After a live run, put a before/after pass-rate table in the PR body before calling the work done (omit the table section when no live run happened).
