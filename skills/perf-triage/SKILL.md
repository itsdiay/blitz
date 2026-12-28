---
name: perf-triage
description: >-
  Investigate staging or production latency spikes, saturation, SLO burn-rate
  alerts, and slow user experiences in under 5 minutes using Grafana Cloud
  RED/USE metrics (Mimir), Tempo trace exemplars, and Faro RUM. Routes 5xx/crash
  bugs to /prod-debug, Faro INP regressions to /web-perf-investigate, and Faro
  CLS regressions to /visual-qa. Use for /perf-triage, latency spikes, SLO burn,
  pool exhaustion, event loop lag, or production slowness.
---

# Perf triage

Isolate the root cause of a staging or production performance degradation in **under 5 minutes** using top-down telemetry: **RED metrics → RUM vs Origin → Web Proxy vs API → USE saturation + Tempo trace exemplars**. Keep every step strictly read-only until you have proven the bottleneck and the user asks to mitigate or edit code.

This skill ships in Blitz. It does **not** triage Blitz.

## Boundaries and handoffs (zero overlap)

Use `/perf-triage` for **staging/production latency, throughput, saturation, and SLO burn**. Hand off immediately when the signal belongs to a sibling skill:

| Signal | Hand off to | Why |
| --- | --- | --- |
| 5xx error spike, crash, stack trace, or specific entity/request ID bug | `/prod-debug` | Logs-first functional debugging; pass the `trace_id`, UTC window, and affected `route_class`. |
| Faro RUM **INP p75 > 200ms** (TTFB normal, client main-thread lag) | `/web-perf-investigate <route>` | Reproducible local DEV-only INP/LoAF/React Profiler diagnosis (`perf:trace`). |
| Faro RUM **CLS p75 > 0.1** (visual jumping on load or click) | `/visual-qa layout-shift <route>` | Reproducible local Playwright Slow-3G layout-shift capture and fix. |
| Need to reproduce saturation or validate capacity fix under load | `/perf-load-test` | Staging `k6` open-model load/stress/soak testing with synchronized USE graphs. |
| Target repo lacks OTel metrics/traces, Faro RUM, or Grafana dashboards | `recipes/grafana-observability` | One-time observability setup composing on top of `recipes/grafana-logging`. |

## Safety rules

- Never print, log, or commit secret values, API keys, tokens, JWTs, or PII. When checking Infisical, print key **names** only.
- Read-only queries only (`GET` against Mimir/Tempo/Loki/Grafana APIs, read-only DB transactions if explicitly needed).
- Do not speculate from code before checking RED, USE, and at least one slow Tempo exemplar.

## Ordered < 5 min triage workflow

Full branching tree, starter PromQL/TraceQL/LogQL queries, and symptom→cause→action matrix: [references/decision-tree.md](references/decision-tree.md).

1. **T+0:00 — Scope & Deploy Check (Dashboard 1: Executive RED).**
   - Anchor: environment (`prod` vs `staging`), UTC window, affected `route_class` (single class vs global), and whether the inflection aligns with a deploy `git_sha` annotation or `k6` load-test annotation.
   - Separate **error spike** (`5xx` / `429`) from **latency spike** (`p95`/`p99`). If it is purely a `5xx` crash with normal latency, grab a `trace_id` and hand off to `/prod-debug`.

2. **T+0:45 — Edge / Browser vs Origin (Dashboard 3: Faro RUM + Dashboard 1: RED).**
   - Faro shows elevated **TTFB** or browser network errors while origin (`web`/`api`) RPS and latency are flat → **Edge / DNS / TLS / CORS / CDN** issue.
   - Faro **TTFB** is normal, but **INP p75 > 200ms**, **CLS p75 > 0.1**, or **LCP render delay** regressed → jump straight to **Step 5 (Frontend RUM)**.
   - Origin RED metrics show the spike → proceed to **Step 3**.

3. **T+1:30 — Web Proxy vs API (`web` vs `api`).**
   - Compare `web_p95 - api_p95` and check proxy `502`/`504` timeout counts.
   - If the delta exceeds `50ms` or the web server's `nodejs_eventloop_lag_p99 > 50ms` → **Web proxy bottleneck** (body buffering, SSR metadata waterfall, sync I/O, keep-alive/private DNS).
   - If `api_p95 ≈ web_p95` → proceed to **Step 4**.

4. **T+2:15 — API Runtime CPU/GC vs Downstream I/O (Dashboard 2: USE + Tempo Exemplars).**
   - **Check the Node.js event loop first:**
     - `nodejs_eventloop_lag_p99 > 50ms`, ELU > 80%, or GC pauses > 100ms → **CPU / GC saturation** inside the process (synchronous rendering/canvas/image encoding, huge JSON serialization, unbounded heap growth).
     - Event loop lag < 20ms while request p99 is high → **I/O wait**, not CPU.
   - **Click a slow Tempo Trace Exemplar** on Dashboard 1 (or query Tempo by `service.name` + `duration > p95`) and corroborate on Dashboard 2 USE panels:
     - **Postgres:** `pool_used == pool_max` and `pool_pending > 0` → connection pool exhaustion or slow query/lock amplification (see Little's Law below). Also check `/health` 503s and process restart spikes.
     - **Redis:** command p99 spike or `rate_limit_fallback_total > 0` → Redis saturation or silent fail-open outage.
     - **External upstreams (LLM, R2, third-party APIs):** upstream span dominates trace duration → provider latency, throttling, or missing `AbortSignal` timeout; pivot via `trace_id` into Loki structured logs for provider status/retry details.

5. **T+3:45 — Frontend Main Thread (Dashboard 3: Faro RUM).**
   - Check CWV p75 by normalized route and device (`mobile` vs `desktop`), plus JS exceptions grouped by `git_sha`.
   - **INP p75 > 200ms** → hand off to `/web-perf-investigate <route>`.
   - **CLS p75 > 0.1** → hand off to `/visual-qa layout-shift <route>`.
   - **LCP > 2.5s with normal TTFB** → inspect render-blocking assets, hero image priority, or client hydration waterfall.

6. **T+4:30 — Mitigate, Hand Off, or Report.**
   - State the proven bottleneck, the exact UTC window, the corroborating RED + USE metrics, and at least one `trace_id`.
   - Recommend the smallest safe mitigation (rollback bad `git_sha`, scale replicas, shed non-critical load, raise/fix pool or timeout) or execute the appropriate skill handoff (`/prod-debug`, `/web-perf-investigate`, `/visual-qa`, `/perf-load-test`).

## Mental models (why this order works)

Keep these five models in mind so you do not chase the wrong layer:

1. **RED vs USE.**
   - **RED** (**R**ate, **E**rrors, **D**uration) measures **request-driven symptoms** users experience (Dashboard 1).
   - **USE** (**U**tilization, **S**aturation, **E**rrors) measures **bounded resources** (connection pools, event loop, heap, Redis, upstream sockets — Dashboard 2).
   - Always start with RED to confirm user impact, then jump to USE to find which bounded resource is queuing. Never alert on raw CPU % when event-loop lag or queue depth is the real saturation signal.

2. **Little's Law ($L = \lambda W$).**
   - Concurrent in-flight work ($L$) equals arrival rate ($\lambda$) times average service time ($W$).
   - With a fixed Postgres pool of `max = 10` connections: at `20ms` average query time it sustains `500 queries/s`. If a lock or unindexed query slows $W$ to `200ms`, capacity drops 10× to `50 queries/s`; requests queue (`pool_pending > 0`), $W$ climbs further, and timeouts cascade. Fixing the slow query or reducing queries per request beats blindly raising `max`.

3. **Event Loop vs I/O Wait.**
   - Node.js is single-threaded for JS execution. **High event-loop lag** means JS/GC/sync work is blocking every concurrent request on that process. **Low event-loop lag with high p99** means the process is idle waiting on a socket (DB, Redis, upstream HTTP). Checking event-loop lag first prevents wasting time profiling JS when Postgres is the bottleneck (and vice versa).

4. **Tail Latency Amplification.**
   - If a single call has a 1% chance of being slow (`p99`), a request that makes $N$ sequential or parallel fan-out calls sees a tail-latency probability of $1 - (1 - 0.01)^N$ (e.g., 10 calls ≈ 9.6% slow requests). Eliminating unnecessary fan-out, caching hot reads, and enforcing strict per-upstream timeouts shrink p99 dramatically even when p50 barely moves.

5. **Field INP p75 vs Lab Scores.**
   - Lighthouse runs once on a synthetic desktop/emulated device with no real user clicks. **Faro RUM CWV p75** measures real users across low-end mobile CPUs, warm/cold caches, and actual interactions. Treat Faro p75 as ground truth for whether a regression exists, then use `/web-perf-investigate` locally to isolate and prove the fix.

## Report format

When reporting triage findings (stay read-only unless asked to edit), include:

- **Scope & timeline:** environment, UTC window, affected `route_class` / routes, deploy correlation.
- **RED evidence:** RPS, error rate (`5xx` / `429`), p50/p95/p99 before vs during incident.
- **USE + Trace evidence:** saturating resource metric(s) and at least one verified `trace_id` span breakdown.
- **Root cause vs symptoms:** single primary bottleneck separated from downstream cascades.
- **Next step / handoff:** concrete mitigation or exact command for `/prod-debug`, `/web-perf-investigate`, `/visual-qa`, or `/perf-load-test`.
