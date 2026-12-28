---
name: perf-load-test
description: >-
  Run reproducible staging k6 open-model arrival-rate load tests (smoke, load,
  stress, soak) with rate-limit and $0.00 LLM/API mock hygiene, production
  safety guards, and synchronized Grafana USE knee-finding. Use for
  /perf-load-test, burst load testing, stress/breakpoint testing, soak testing,
  or proving capacity fixes.
---

# Perf load test

Prove backend and web-proxy concurrency capacity in **staging** using reproducible **`k6` open-model arrival-rate** tests correlated against Grafana Cloud USE dashboards. Find the exact first saturation knee, fix the bottleneck, and re-run the same profile to prove the knee moved past target burst capacity.

This skill ships in Blitz. It does **not** load-test Blitz.

## When to use (and when not to)

- **Use** for staging throughput, burst/breakpoint (`stress`), endurance (`soak`), post-deploy staging `smoke`, or proving a backend/proxy performance fix raised capacity.
- **Do not use** to stress-test production (hard-aborted by the guard).
- **Do not use** for live production incident triage (`/perf-triage`), UI click lag (`/web-perf-investigate`), or layout shifts (`/visual-qa`).
- **One-time setup:** if the repo does not have `perf/k6/` or Grafana Cloud OTel/USE dashboards yet, follow [recipes/grafana-observability](../../recipes/grafana-observability/RECIPE.md) first.

## Safety rules (non-negotiable)

1. **Production safety guard (`perf/k6/lib/guard.js`).** Every scenario MUST call the guard in `setup()` (or module init) and hard-abort if `TARGET_URL` matches any production hostname, unless `ALLOW_PROD_SMOKE=1` **and** the profile is read-only `smoke` at `≤ 2 req/s`.
2. **`$0.00` external LLM / paid API spend.** Never fire `load`, `stress`, or `soak` against live paid LLM or third-party APIs. Point staging upstream base URLs (e.g., `OPENROUTER_BASE_URL`, `JEV_API_URL`) at an in-VPC mock stub that returns schema-valid payloads with **log-normal latency injection** and a small synthetic error/timeout rate (`~0.5%`). This exercises real HTTP sockets, connection pools, and `AbortSignal` timeouts at `$0.00` cost.
3. **Never disable rate limiting globally.** Load generators run from 1–4 IPs, which would trip IP rate limits in `< 1s`. Instead, use **staging-only synthetic client bucketing**:
   - Strictly gated on `NODE_ENV !== "production"` + staging environment + constant-time check on `X-Loadtest-Key` (stored only in staging Infisical).
   - When valid, bucket rate limits by `X-Loadtest-Client-Id` (e.g., `k6-vu-${__VU}-${__ITER % 100}`) instead of skipping Redis — preserving real Redis `INCR` load without false IP `429`s.
   - Always run a dedicated 1-VU **`rl_check` scenario** (without `X-Loadtest-Key`) alongside `smoke`/`load` to prove `429` + `Retry-After` still enforce normally.
   - If traffic goes through a web proxy, forward `x-loadtest-key`, `x-loadtest-client-id`, and `x-loadtest-run-id` **in staging only**.
4. **Never print or commit secrets** (`LOADTEST_KEY`, `K6_PROMETHEUS_RW_PASSWORD`, tokens).

## Open-model arrival rate (avoiding coordinated omission)

Always use **`constant-arrival-rate`** or **`ramping-arrival-rate`** executors — never fixed-VU closed loops (`vus` + `sleep`) for latency/capacity testing.

- **Why:** In a closed-model loop, when the server slows down, each VU waits longer before sending the next request, so the load generator politely slows down too (**coordinated omission**). That hides queuing collapse and makes p99 look artificially calm.
- **Open model:** `k6` starts iterations at the target RPS regardless of response time, up to `maxVUs`.
- **Mandatory validity gate:** `dropped_iterations: ['count==0']`. If `dropped_iterations > 0`, the load generator ran out of VUs or CPU — raise `preAllocatedVUs`/`maxVUs` or scale the runner before trusting any latency number.

## Four standard profiles

| Profile | Purpose | Shape (example baseline) | Validity & pass gates |
| --- | --- | --- | --- |
| **`smoke`** | Post-deploy staging sanity gate | `3 req/s` × `60s` (`preAllocatedVUs: 10, maxVUs: 20`) + `rl_check` | `dropped_iterations == 0`, `checks > 0.999`, `http_req_failed{expected_response:true} < 0.001` |
| **`load`** | Target steady state + 2× burst | Ramp `0 → 100 req/s` (2m) → hold `100` (10m) → burst `200` (2m) → ramp down (1m) + `rl_check` | `dropped_iterations == 0`, `http_req_failed < 0.001`, per-`route_class` p95/p99 within SLO |
| **`stress`** | Breakpoint / saturation knee finder | Stepped `50 → 100 → 200 → 300 → 400 → 500 req/s` (2m/step) + 30s peak spikes | `dropped_iterations == 0`, `http_req_failed < 0.01`; record exact RPS where p95/p99 inflects |
| **`soak`** | Endurance & leak detection | Constant `100 req/s` × `60m` (or `4h` nightly) | `dropped_iterations == 0`, flat V8 heap RSS, flat DB/Redis pool usage, no GC pause drift |

Use a **weighted traffic mix** tagged by the repo's canonical `route_class` enum (e.g., `fast_read`, `ssr_proxy`, `db_read`, `share_write`, `rank`, `og_render`), configurable via `K6_WEIGHTS_JSON` so weights match production traffic. Pre-seed deterministic cache fixtures before `load`/`stress`/`soak` to hold a realistic cache-hit ratio.

## Ordered workflow: find and prove the saturation knee

1. **Check prerequisites.** Confirm staging target URL, `perf/k6/` harness, in-VPC mock stub (`$0.00` spend), staging `X-Loadtest-Key` wiring, and Grafana Cloud Prometheus RW credentials (names only).
2. **Run `smoke` first.** Never jump straight to `stress` against a broken staging deploy. Verify `dropped_iterations == 0`, `checks > 0.999`, and `rl_check` confirms `429` enforcement.
3. **Stream metrics and annotations to Grafana Cloud.**
   Run `k6` with Prometheus remote write and correlation tags (`test_run_id`, `profile`, `git_sha`):

   ```bash
   K6_PROMETHEUS_RW_SERVER_URL="$GRAFANA_PROM_RW_URL" \
   K6_PROMETHEUS_RW_USERNAME="$GRAFANA_PROM_RW_USER" \
   K6_PROMETHEUS_RW_PASSWORD="$GRAFANA_PROM_RW_TOKEN" \
   k6 run \
     --out experimental-prometheus-rw \
     --tag test_run_id="$(date -u +%Y%m%dT%H%M%SZ)-stress" \
     --tag profile="stress" \
     --tag git_sha="$(git rev-parse --short HEAD)" \
     perf/k6/scenarios/stress.js
   ```

   - Emit Grafana HTTP API annotations at each `stress` step transition (`50`, `100`, `200`, `300`, `400`, `500 req/s`).
   - Attach W3C `traceparent` (sampled 1–5% during `stress` so Tempo is not flooded) and `X-Loadtest-Run-Id` on requests.

4. **Identify the first saturation knee.**
   Overlay `k6` achieved RPS and per-`route_class` p95/p99 against **Dashboard 2 (USE & Dependency Saturation)** over the exact `test_run_id` window:
   - Confirm `dropped_iterations == 0` first.
   - Locate the **first RPS step** where p95/p99 bends sharply upward or error rate rises.
   - Name the **exact first USE metric** that inflects at that step (e.g., Postgres `pool_pending > 0` at `max = 10`, Node `nodejs_eventloop_lag_p99 > 50ms`, web proxy `web_p95 - api_p95` delta, or Redis latency).
   - Pull 1–2 slow Tempo traces from that step to confirm the span breakdown.

5. **Fix and prove the knee moved (Before vs After).**
   - Apply the targeted fix for the proven bottleneck (e.g., cache hot `db_read` queries, bound `og_render` concurrency, stream proxy responses, tune pool/query).
   - Re-run the **exact same `stress` profile** with the same weights, seeded data, and staging sizing.
   - Produce a Before vs After table comparing: max sustainable RPS before knee, `dropped_iterations`, error rate, per-`route_class` p95/p99 at target burst RPS, and the USE metric that previously saturated.

## What not to do

- Do not run `load`, `stress`, or `soak` against production.
- Do not use closed-model VU loops (`vus` + `sleep`) to report p95/p99 latency under load.
- Do not trust a run where `dropped_iterations > 0`.
- Do not disable rate limiting in code to make `k6` pass — use staging-only synthetic client bucketing + `rl_check`.
- Do not burn paid LLM/API credits during load tests — use an in-VPC latency-injected mock stub.
- Do not guess which resource saturated — prove it with synchronized `k6` + Grafana USE graphs and a Tempo trace.
