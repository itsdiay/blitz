---
name: design-pipeline
description: >-
  Interactive walkthrough to decompose a slow, flaky, or complex AI task into
  a tiered deterministic + LLM inference pipeline (pure code, Decisions API /
  Jev classifiers, LangChain/LangGraph boundaries, tiered Low/Medium/High
  models, explicit refusals, multi-pod caches, versioning seams, live probes,
  and evals). Use for /design-pipeline, breaking down an overloaded prompt, or
  designing a multi-step AI pipeline.
---

# Design a pipeline (interactive)

Use this skill when a single AI prompt is doing too much work — mixing classification, validation, deterministic math, refusals, tool calls, and prose generation in one slow or flaky call. It sits upstream of **`design-prompt`** (which crafts each individual LLM step's prompt) and **`llm-inference-testing`** (which runs mocked unit tests and live evals).

## How to run this skill

- Work **one stage at a time**. Propose concrete tables and diagrams, call out open trade-offs, and **stop for owner sign-off** before building.
- Never silently invent domain defaults, refusal policies, or capability limits the owner has not confirmed.
- Keep **two separate artifacts**: freeze the **logic spec** first; write the **PR rollout plan** only after the logic spec is approved.

## Monolith vs. Pipeline check

Before decomposing, check whether a single call is enough:

- **Use `design-prompt` directly** when the task has one input contract, one output format, no branching into refusal/clarification flows, and runs reliably within the latency/cost budget on a small model.
- **Use `design-pipeline`** when any of these holds:
  - A monolithic prompt is slow, times out, or fails schema validation under real inputs.
  - The task mixes classification/routing, deterministic math/policy enforcement, and prose/code generation.
  - You need a fast front-door triage (clarify or intercept before building) or explicit unsupported-capability refusals with alternatives.

## Stage 1 — Taxonomy & refusal buckets (before picking models)

Enumerate real input buckets **before** choosing any model or prompt:

1. **Happy paths:** Every distinct archetype the system actually supports (do not sample only the easiest bucket).
2. **Ambiguous / missing-input paths:** Bare requests that need structured input widgets or clarifying questions instead of premature generation — include an anti-fatigue cap (cooldowns, dismiss tracking, never interrogating on every turn).
3. **Direct structured-input bypasses:** Inputs coming from forms, widgets, drawings, or explicit slash/command payloads that already carry authoritative context and should skip redundant triage classifiers.
4. **Unsupported-capability refusals:** Requests that rely on missing data feeds, tools, or permissions. Refuse explicitly with 2–3 actionable alternatives (never hallucinate a proxy silently).

Pause and confirm the bucket taxonomy and refusal policy with the owner.

## Stage 2 — 5-tier step assignment

Push every step as far **down** the tier stack as it can safely go:

| Tier | Mechanism | Use for | Guardrails |
| --- | --- | --- | --- |
| **Tier 0** | Pure code / math | Compilers, schema validation, risk/sizing math, policy clamping, checked-in static calendars | Zero LLM calls. Never use flat placeholder defaults when domain math exists; avoid overfit historical parameter sweeps. |
| **Tier 1** | Decisions API (e.g. Jev) | Batched `choice` / `noul` classification and routing (`<150 ms`) | Always threshold **calibrated `selectedProbability`** (`probabilities[choice]`), never raw top-2/binary margin (`confidence`). Configure a structured-output fallback on error/timeout. |
| **Tier 2** | Low non-reasoning LLM | Narrow parameter extraction, short UI copy, refusal wording | Strict JSON schema / structured outputs, small token budget, code guards behind output. |
| **Tier 3** | Medium reasoning LLM | Tool calls, assisted generation, bounded 1× repair | Cap retries at 1×; verify outputs with Tier 0/Tier 1 gates after repair. |
| **Tier 4** | High reasoning LLM | Explicit escape hatch only | Never on the hot path or bare/ambiguous inputs; log spend separately. |

## Stage 3 — Explicit decision trees & one unified flow diagram

Do not hide branching logic inside a single prompt. Write separate, orthogonal decision trees for:

- **Build readiness / front-door triage** (when to clarify, when to refuse, when to build, when to pass to general chat)
- **Evaluation mode** (e.g., whether a build runs backtest/simulation, scenario math, or static validation)
- **Default sizing / parameter math** (derived formulas vs. user-supplied inputs, plus policy clamps)
- **Modular output / UI composition** (which result cards/components render for each archetype)

Draw **one** unified Mermaid flowchart showing every entry point (free-text chat, widget/form inputs, drawings/uploads, direct bypasses) through every tier to every terminal outcome.

## Stage 4 — Latency/cost budget, multi-pod state & versioning seams

1. **Parallel vs. sequential DAG:** Mark which steps run in `Promise.all` batches vs. sequentially, and estimate rough p50/p95 latency and dollar ranges per path.
2. **Multi-pod shared state & caches:** Put shared cross-request caches and rate/cooldown state in Redis or a typed shared cache — never in per-pod in-memory `Map`s. Prefer checked-in static constants and cached API lookups; **defer RAG / vector DBs** until concrete retrieval gaps prove them necessary.
3. **Thin versioning seams from day one:** Tag every step, telemetry span, and spend row with `(pipelineId, pipelineVersion, stepId)` and expose a single resolver seam so future pipeline versions or admin prompt/model overrides drop in without rewriting callers.

## Stage 5 — Mandatory 1-call live provider probe (before full build)

Before writing mocked suites or full orchestration, run **one** live request against every new external model or endpoint with a realistic payload and verify:

- Exact model slug (rolling alias prefixes, provider routing).
- JSON schema / structured-output support and `$ref` handling.
- Reasoning-token headroom (`max_tokens` must leave room beyond internal reasoning tokens so JSON isn't truncated).
- Probability / calibration semantics (verify whether any returned `confidence` field is a probability or a top-2/binary margin).

Capture the observed raw shape and latency directly in your fixtures.

## Stage 6 — Dark launch, evals & rollout

1. **Individual prompts:** Hand off each Tier 2–4 step prompt to **`design-prompt`**.
2. **Two-layer evaluation:** Follow **`llm-inference-testing`** — deterministic mocked CI eval matrix covering every bucket (including refusals and bypasses) **plus** a live representative benchmark before enabling for users.
3. **Feature-flag dark launch:** Ship behind a DB feature flag (default off), verify telemetry/spend aggregation per `(pipelineId, pipelineVersion, stepId)`, run a small live smoke check, flip to everyone only once live accuracy and latency meet budget, and keep 1-click rollback intact.

## Technical implementation (LangChain, LangGraph & Decisions API)

Full implementation reference: [references/implementation.md](references/implementation.md).

- **LangChain (strictly inside one AI/LLM package):** Use `ChatOpenRouter` with `maxRetries: 0` as the chat transport (your wrapper owns retries, Spend, and OTel). Use `withStructuredOutput` + Zod (provider-safe JSON Schema: inline `$ref`, explicit `required`, `additionalProperties: false`) for Tier 2–4 JSON steps. Separate `bindTools` tool turns from `withStructuredOutput` final turns.
- **Plain TS vs. LangGraph:** Default to plain `async`/`await` + `Promise.all` for fast request-response pipelines. Use LangGraph (`StateGraph` + `interrupt()` / `Command({ resume })`) only for cyclic audit/retry graphs or HITL approval gates — never add `createAgent` or checkpointers just for standard chat history.
- **Off LangChain (Tier 0 & Tier 1):** Call Decisions API / Jev models via raw `fetch` (`decisionsClient`), never `ChatOpenRouter`. Batch `choice` + `noul` questions, set tight timeouts with Tier 2 fallback, and split `selectedProbability` from raw `margin` in the type system. Keep Tier 0 compilers/validators pure and fuzz-tested, and normalize every LLM/sandbox callback at the host boundary.
- **Seams & plumbing:** Expose injectable ports (`decisionsClient`, `structuredInvoker`, `cache`, `clock`), tag every span and spend row with `(pipelineId, pipelineVersion, stepId)`, put shared caches/cooldowns in fail-open Redis, and separate eager pub/sub Redis clients from lazy fail-fast KV stores.

## Two-artifact gate

- **Artifact 1 — Logic Spec (freeze first):** Bucket taxonomy, refusal policy, 5-tier assignment table, orthogonal decision trees, unified Mermaid diagram, latency/cost envelope, cache & versioning seams, and eval case catalog. Wait for explicit owner approval.
- **Artifact 2 — Rollout Plan (after spec approval):** PR-by-PR breakdown, migration/flag plan, live probe step, dark-launch criteria, and rollback trigger.
