# Pipeline Technical Implementation Guide

Concrete architecture and runtime patterns for implementing tiered deterministic + LLM pipelines (LangChain, LangGraph, Decisions API, caching, telemetry, and testing seams). Keep app-specific paths in each repo's own `.agents/rules/langchain.md`.

## 1. Package boundary & isolation

Keep all `@langchain/*` imports inside **one** dedicated AI/LLM workspace package (for example `packages/ai` or `packages/llm`), enforced by dependency-cruiser or workspace lint rules.

- **App runtimes (`apps/api`, `apps/worker`, `apps/server`)** call typed pipeline entry points and pass injectable ports (`StructuredInvoker`, `DecisionsClient`, cache, DB/sandbox adapters). They never import `@langchain/*` directly.
- **No LangChain leakage in contracts or storage:** Keep conversation history and API payloads in plain serializable objects (`{ role, text }`, Zod DTOs). Convert to/from LangChain `SystemMessage` / `HumanMessage` / `AIMessage` / `ToolMessage` strictly at the AI package boundary.
- **No environment sniffing inside pure helpers:** Inject API keys, fetch implementations, and clocks through options so Layer 1 tests run offline with zero globals.

## 2. How to use LangChain (`@langchain/openrouter` + `@langchain/core`)

Treat LangChain as the **provider chat transport**, not as an app-wide agent runtime.

### Chat transport (`ChatOpenRouter`)
- Instantiate `ChatOpenRouter` with **`maxRetries: 0`** so your own wrapper owns retries, timeouts, rate limits, Spend attribution, and OpenTelemetry spans.
- Pass app attribution headers (`HTTP-Referer` / `X-Title`) and request usage metadata (`usage: { include: true }`) so cost accounting works per step.
- Route by **logical model roles** (e.g. `triage_fallback`, `extractor_fast`, `builder_assisted`, `judge_critic`) mapped in one model registry — never scatter vendor model IDs across pipeline steps.

### Structured outputs (`withStructuredOutput`)
- Use `model.withStructuredOutput(zodSchema, { method: "jsonSchema" })` validated through Zod for every Tier 2–4 step that returns structured data.
- Do **not** rely on free-text JSON + `JSON.parse` (or `response_format: { type: "json_object" }`) when a schema exists.
- **Make schemas provider-safe for strict mode:** Inline/flatten `$ref` (`$defs` / `definitions`), emit explicit `required` arrays covering every object property, and set `additionalProperties: false` before handing the schema to OpenRouter providers.
- Re-parse or coerce outputs behind the model call with deterministic code guards before feeding them downstream.

### Tool calling (`bindTools`)
- **Separate tool turns from structured-output turns.** Do not combine `bindTools` / `tools` with `withStructuredOutput` on the same turn when the final payload must be schema-validated:
  1. Run intermediate tool-calling turns on plain chat (`bindTools(tools)`), executing tool handlers inside your own registry with Zod input validation.
  2. When the model stops calling tools, run a final separate turn with `withStructuredOutput(schema)` (or a single validated terminal tool call).
- Normalize provider tool-call shapes inside the AI package boundary (LangChain uses `{ name, args, id, type: "tool_call" }`; OpenAI-style callers expect `{ type: "function", function: { name, arguments } }`).

### Reasoning-token headroom & independent critics
- For reasoning models (Tier 3–4), set explicit `reasoning: { effort }` per step and ensure **`max_tokens` leaves generous headroom above internal `reasoning_tokens`**, or structured JSON will truncate mid-object.
- When a pipeline includes an adversarial verifier / judge / critic step, pin it to a **distinct model family** from the author model at `temperature: 0`.

## 3. When to use LangGraph vs. plain async TypeScript

Pick the simplest control-flow primitive that satisfies the pipeline's real requirements:

| Use case | Recommended runtime | Why |
| --- | --- | --- |
| Fast request-response triage, batched classifiers, Tier 0 compiler, bounded 1× repair | **Plain TypeScript** (`async`/`await`, `Promise.all`) | Minimal latency, zero checkpointer overhead, trivial stack traces and unit tests. |
| Cyclic multi-node audit/retry workflows or **human-in-the-loop (HITL) approval gates** | **LangGraph** (`StateGraph` + `interrupt()` / `Command({ resume })`) | First-class pause/resume semantics so AI proposals never auto-commit sensitive mutations or live actions without explicit human confirmation. |
| Standard chat history / multi-turn threads | **Primary database** (Postgres) | Do **not** adopt `createAgent` or LangGraph checkpointers/memory just to persist chat messages. |

## 4. What stays off LangChain

### Tier 1 — Decisions API / Jev (raw `fetch`, never `ChatOpenRouter`)
- Call the Decisions endpoint directly through a typed `DecisionsClient` using `fetch`. Do **not** route decision models through LangChain chat wrappers.
- **Batch independent questions** (`choice` + `noul`) into a single request per stage to keep latency around `<150 ms` warm.
- **Enforce a tight timeout** (e.g. `~800 ms`) with automatic fallback to a Tier 2 structured-output call when the Decisions API errors, times out, or returns invalid option keys.
- **Split calibrated probability from raw margin in the type system:**
  - `selectedProbability: number` — `probabilities[choice]` (in `[0, 1]`). **Always threshold on this field.**
  - `margin: number` — raw top-2 / binary margin (often labeled `confidence` by the API, e.g. `|p_yes - p_no|`). Keep for diagnostics only; never threshold on it.
  - For `noul` predicates, expose `noul` (raw `p(true)`), `value` (`noul >= 0.5`), and `selectedProbability` (`Math.max(noul, 1 - noul)`).

### Tier 0 — Pure deterministic code & boundary normalization
- Compilers, schema validators, sizing/risk math, policy clamps, and checked-in static calendars run as pure, side-effect-free TypeScript functions over a typed Intermediate Representation (`IR`).
- Cover Tier 0 invariants with property-based fuzz tests (e.g. `fast-check`) so edge inputs cannot crash or produce illegal states.
- **Normalize at every LLM/sandbox → host boundary:** Never assume model-generated code or sandbox callbacks emit exact enum spellings (`"skip"` vs `"skipped"`). Sanitize and validate at the single host ingestion boundary, and isolate per-item worker loops with `try/catch` so one bad item cannot starve siblings or drop health heartbeats.

## 5. Production pipeline plumbing

### Versioning & override seam
- Tag every step definition and resolver call with `(pipelineId, pipelineVersion, stepId)`.
- Route prompt and model selection through one resolver function so `v1` → `v2` migrations and admin overrides work without changing callers.

### Telemetry & Spend attribution
- Emit an OpenTelemetry span and structured log per step with: `pipelineId`, `pipelineVersion`, `stepId`, `provider`, `model`, `latencyMs`, `tokensIn`, `tokensOut`, `costUsd`, `fallbackUsed`, and `fallbackReason`.
- **Never** log raw prompts, completions, PII/PHI, or API keys in spans or structured logs.

### Multi-pod caching & Redis lifecycle
- Store cross-request caches (e.g. resolved external lookups, market stats) and triage anti-fatigue/cooldown state in a typed **Redis-backed cache** (fail-open on disconnect so Redis blips degrade gracefully instead of crashing requests).
- Separate Redis client lifecycles explicitly:
  - **Pub/sub & event buses:** eager connect (`lazyConnect: false`), offline queueing enabled (`enableOfflineQueue: true`), capped infinite reconnect backoff, and resubscribe on `ready`.
  - **Managed KV/cache wrappers (`RedisStore`):** keep `lazyConnect: true` + `enableOfflineQueue: false` internal to the wrapper that manages `.connect()` safely.

### Progressive streaming & graceful fallback
- Emit step-level progress and structured widget events over SSE/WebSocket as stages complete.
- If live data hydration for an interactive widget fails, fall back cleanly to words-only output and **do not** burn the user's triage cooldown.

### Injectable ports for deterministic CI evals
- Give every pipeline function a single `deps` bag:
  ```ts
  export interface PipelineDeps {
    decisionsClient?: DecisionsClient;
    structuredInvoker?: StructuredInvoker;
    cache?: SchemaCachePort;
    clock?: () => Date;
  }
  ```
- Layer 1 mocked CI evals (per `llm-inference-testing`) inject deterministic fakes for every port and test all buckets — happy paths, ambiguous/missing inputs, direct bypasses, refusals, fallback timeouts, and low-probability escalation paths — with zero network calls.
