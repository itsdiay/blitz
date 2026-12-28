# Recipe: Grafana Cloud observability (OTel + Faro RUM + SLOs + k6)

One-time setup for full-stack **performance observability and load testing** on Grafana Cloud: OpenTelemetry OTLP metrics & traces (with native log-trace correlation), Grafana Faro Real User Monitoring (isolated from DEV perf tooling), Terraform dashboards-as-code & multi-window SLO alerts, and a `k6` open-model load-testing starter.

> **Prerequisite:** This recipe composes on top of [`grafana-logging`](../grafana-logging/RECIPE.md). Complete `grafana-logging` first — do **not** duplicate `packages/logger`, `AsyncLocalStorage` log context, or the read-only `logs` CLI here.

```text
Browser (prod / staging only — isolated from DEV src/perf/)
  Grafana Faro RUM (CWV p75, normalized routes, PII scrubbed)
  injects W3C traceparent on API fetches
        │
        ▼
Web Proxy / SSR (apps/web) ──forwards traceparent──▶ API & Worker (apps/api)
  OTel OTLP HTTP (/v1/metrics, /v1/traces)             OTel OTLP HTTP (/v1/metrics, /v1/traces)
  + packages/logger (native traceId/spanId)            + packages/logger (native traceId/spanId)
        │                                                    │
        └──────────────────────┬─────────────────────────────┘
                               ▼
                 Grafana Cloud (Mimir · Tempo · Loki · Faro)
                   ▲                                 │
                   │ Prometheus RW + annotations      │ Terraform (dashboards, SLOs, burn-rate alerts)
                   │                                 ▼
              k6 Harness (staging)                 Slack (#alerts-critical, #alerts-warn)
```

## What it sets up

1. **Backend OTel metrics & traces + native log correlation** — OTLP HTTP export (`/v1/metrics`, `/v1/traces`), strict low-cardinality `http.route` + canonical `route_class` + reconciled 14-bucket latency histogram, Node.js runtime & dependency USE metrics (event loop lag, ELU, heap/GC, Postgres pool, Redis + fail-open counter, external upstreams), W3C trace propagation across CORS & web proxy, and native `traceId`/`spanId` on existing `packages/logger` OTLP log records.
2. **Frontend Grafana Faro RUM** — prod/staging-only RUM bootstrap completely isolated from DEV-only `src/perf/` (`/web-perf-investigate`), strict `normalizeRoute()` (`UNMATCHED` fallback), `beforeSend` PII scrubbing, W3C `traceparent` propagation, and a zero-leak DCE check for the DEV perf stack.
3. **Dashboards-as-code, SLOs & burn-rate alerts** — `observability/grafana/` containing three Grafana dashboards (`01-executive-red`, `02-use-saturation`, `03-frontend-rum`), 30d symptom-first SLOs + 7d RUM CWV SLOs, multi-window burn-rate alerts, and high-signal USE saturation alerts managed with Terraform (`grafana/grafana` provider) routing to Slack.
4. **`k6` open-model load-testing starter** — `perf/k6/` (`smoke`, `load`, `stress`, `soak` profiles), production safety guard, staging-only synthetic client rate-limit bucketing + `rl_check`, and in-VPC `$0.00` LLM/external-API mock stub integration.

## Prerequisites

- [`grafana-logging`](../grafana-logging/RECIPE.md) already installed (`packages/logger`, `GRAFANA_OTLP_*` in Infisical, read-only `logs` CLI).
- Node.js 22+, TypeScript 5+, Terraform 1.7+, and `k6` (for Step D).
- Grafana Cloud stack with:
  - OTLP Access Policy token granting **`logs:write`, `metrics:write`, and `traces:write`** (verify existing `grafana-logging` token scopes; add `metrics:write` + `traces:write` if missing).
  - Faro Web App collector URL provisioned for `prod` and `staging`.
  - Grafana Service Account token for Terraform (`dashboards`, `alerting`, `slos`).
  - Prometheus Remote Write credentials for `k6` (`metrics:write`).

## Secrets and where they live (names only)

Never print, log, or commit secret values.

| Name | Lives in | Purpose |
| --- | --- | --- |
| `GRAFANA_OTLP_URL`, `GRAFANA_OTLP_INSTANCE_ID`, `GRAFANA_OTLP_TOKEN` | App Infisical (`dev`, `staging`, `prod`, path `/`) for **every** backend/web service | Existing OTLP gateway creds; confirm token grants `logs:write`, `metrics:write`, `traces:write` |
| `VITE_FARO_COLLECTOR_URL`, `VITE_FARO_APP_NAME` (or framework public env) | Web app build/runtime config (`staging`, `prod`) | Public Faro collector endpoint & app name (not secret; leave unset in local DEV) |
| `GRAFANA_URL`, `GRAFANA_SA_TOKEN` | CI / operator Terraform env (Infisical) | Terraform `grafana/grafana` provider authentication |
| `K6_PROMETHEUS_RW_SERVER_URL`, `K6_PROMETHEUS_RW_USERNAME`, `K6_PROMETHEUS_RW_PASSWORD` | Operator / CI staging env (Infisical) | Streaming `k6` metrics to Grafana Cloud Mimir |
| `LOADTEST_KEY` | **Staging Infisical only** (never `prod`) | Constant-time header secret for staging synthetic rate-limit client bucketing |

## Ordered steps

### A. Backend OTel metrics & traces + native log-trace correlation

1. **Keep `packages/*` env-free.** Create `packages/telemetry` (or app-boundary `src/lib/telemetry.ts`) that accepts explicit config (`otlpUrl`, `otlpInstanceId`, `otlpToken`, `serviceName`, `environment`, `release`) from `apps/<app>/src/env.ts` — never read `process.env` inside `packages/*`. Update every workspace Dockerfile `COPY` block if adding a new package.
2. **Configure OTLP HTTP exporters** for `/v1/metrics` (30s export interval, cumulative or delta per Mimir config) and `/v1/traces` (parent-based head sampling, e.g., 10% in prod / 100% in staging, dropping `GET /health` from Tempo traces while **keeping `/health` 503 metrics and process restart metrics**).
3. **Enforce low-cardinality routes and canonical `route_class`:**
   - Record `http.route` strictly from the matched framework route template (e.g., `/api/v1/tasks/:id/page`). Map every 404 or unmatched pathname to **`UNMATCHED`** — never record raw URL paths.
   - Define one canonical `route_class` enum shared across OTel metrics, Dashboards, SLOs, and `k6` (e.g., `fast_read`, `ssr_proxy`, `db_read`, `share_write`, `rank`, `og_render`, `admin`, `unmatched`). Do not classify uncached multi-query DB routes as `fast_read`.
   - Configure the HTTP server duration histogram with **exact 14-bucket boundaries (seconds)** aligned to SLO `le` thresholds:

     ```ts
     export const HTTP_DURATION_BUCKETS_SECONDS = [
       0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.0, 3.0, 5.0, 8.0, 12.0, 25.0,
     ];
     ```

4. **Emit Node.js & dependency USE metrics:**
   - Node.js runtime: `nodejs_eventloop_lag_p50_seconds`, `nodejs_eventloop_lag_p99_seconds`, Event Loop Utilization (ELU), V8 heap used vs limit, RSS, GC pause duration by kind.
   - Postgres pool: `active`, `idle`, `pending` connections, pool acquire wait, query duration, DB timeout/error count.
   - Redis & caches: command duration, cache hit/miss counters, and **`rate_limit_fallback_total`** (catches silent Redis fail-open outages).
   - External upstreams (LLM, object storage, third-party APIs): request duration, error rate, and timeout rate labeled by low-cardinality `upstream`.
5. **Correlate existing `packages/logger` logs natively with OTel traces:**
   - In `packages/logger`'s OTLP JSON transport (`grafana-transport.ts`), attach native OTLP `traceId` and `spanId` fields on each `logRecord` from the active OTel span context (keep existing `requestId`/`flow` attributes intact).
   - Add a fetch timeout and bounded queue/buffer cap on the OTLP log transport so observability hiccups never stall or OOM the app.
6. **Wire W3C trace propagation across CORS & web proxy:**
   - Add `traceparent`, `tracestate`, and `baggage` to API CORS `allowHeaders` (alongside existing `Server-Timing` / `Timing-Allow-Origin` in `exposeHeaders`).
   - In the web proxy (`apps/web/server.mjs` or equivalent), forward `traceparent`, `tracestate`, and `baggage` upstream. In **staging only**, also forward `x-loadtest-key`, `x-loadtest-client-id`, and `x-loadtest-run-id`.
   - Ensure `sowhichai-web` (or your web server) also has `GRAFANA_OTLP_*` provisioned in Infisical so web-proxy spans and metrics are visible.

**Falsifiable verification gate (Step A):**
- Query Mimir API: `http_server_request_duration_seconds_bucket{service_name="<api>"}` and `nodejs_eventloop_lag_p99_seconds{service_name="<api>"}` return non-empty series, and `count(count by (http_route) (http_server_request_duration_seconds_count{service_name="<api>"}))` is **`< 50`** (proving zero cardinality explosion).
- Take 1 live `trace_id` from a Loki `request_completed` log line and query Tempo API (`GET /api/traces/<trace_id>`): returns **HTTP 200** with a multi-span trace (`web → api → pg/redis`).

---

### B. Frontend Grafana Faro RUM (isolated from DEV `perf/` stack)

1. **Keep Faro strictly separate from DEV `src/perf/` (`/web-perf-investigate`).**
   - Create a dedicated prod/staging bootstrap (e.g., `apps/web/src/lib/faro.ts`) gated on `!import.meta.env.DEV && Boolean(import.meta.env.VITE_FARO_COLLECTOR_URL)`.
   - Never import Faro inside `src/perf/` and never import `src/perf/` (`window.__PERF__`, `PerfRoot`, LoAF observers) in production builds.
2. **Enforce route normalization & PII scrubbing:**
   - Implement `normalizeRoute(pathname)` mapping known dynamic routes to templates (`/r/:id`, `/t/:id`, `/e/:id`) and **all unknown paths to `UNMATCHED`**.
   - Configure `beforeSend` to scrub query parameters, authorization tokens, raw user prompts/inputs, and any `<meta name="description">` or DOM text containing user-submitted prompts.
3. **Propagate W3C `traceparent` to your API:**
   - Enable `@grafana/faro-web-tracing` with `propagateTraceHeaderCorsUrls` scoped strictly to your own web/API origins (never third-party origins).
4. **Respect bundle budget & dead-code elimination:**
   - Lazy-load Faro after initial hydration (or dynamic import) so it does not regress LCP/INP.

**Falsifiable verification gate (Step B):**
- Build the production web bundle and run:
  ```bash
  rg -l '__PERF__|long-animation-frame|PerfRoot' apps/web/dist || true
  ```
  Must return **0 matches** (DEV perf stack stays dead-code eliminated).
- Visit staging in Playwright, trigger a user flow with a synthetic canary prompt string, and inspect the intercepted Faro beacon: returns **2xx** and contains **zero** occurrences of the raw prompt string or unnormalized dynamic IDs.
- Query Tempo by the `trace_id` captured from a browser `fetch` request: returns a single connected trace linking **browser `fetch` span → web proxy span → API span**.

---

### C. Dashboards-as-code, symptom-first SLOs & burn-rate alerts (Terraform)

1. **Create `observability/grafana/`:**
   - `dashboards/01-executive-red.json` — SLO compliance & error budget burn, RPS/errors/latency by `route_class` with **Tempo trace exemplars** (`exemplar: true`), `web_p95 - api_p95` proxy overhead, `/health` 503s & restarts, top routes, Loki `request_error` panel with `trace_id → Tempo` link.
   - `dashboards/02-use-saturation.json` — Node.js runtime (event loop lag p50/p99, ELU, V8 heap/RSS, GC pause), Postgres pool (`active`/`idle`/`pending`, acquire wait, query p95/p99), Redis (latency, `rate_limit_fallback_total`, cache hit ratio), external upstreams (latency/errors/timeouts by `upstream`), and worker job freshness/duration.
   - `dashboards/03-frontend-rum.json` — Faro CWV p75 scorecard (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1, TTFB ≤ 800ms) by normalized route & device, Good/NI/Poor trends, soft-nav & browser `fetch` errors by `route_class`, JS exceptions by `git_sha`, and `trace_id → Tempo` table.
   - `terraform/{main,variables,dashboards,slos,alerts}.tf` using the `grafana/grafana` provider. Add CI validation (`terraform validate` + JSON/PromQL lint) and apply on merge/manual workflow.
2. **Define symptom-first SLOs (aligned with the 14-bucket `le` values):**
   - **Availability (30d rolling):** `99.9%` non-5xx across non-4xx requests (`43.2m` budget/30d).
   - **Latency (30d rolling):** per-`route_class` targets whose thresholds are **exact `le` buckets** (e.g., `99%` `fast_read < 0.1s`, `95%` `ssr_proxy < 0.25s`, `95%` `db_read / share_write < 0.5s`, `95%` `rank_cached < 0.25s`, `95%` `rank_llm < 3.0s`).
   - **Frontend RUM (7d rolling, min ≥ 100 sessions):** p75 LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1.
   - **Worker freshness:** scheduled ingest/cron succeeds within `2×` its expected interval.
3. **Configure multi-window burn-rate & high-signal USE alerts → Slack:**
   - **Page (`#alerts-critical`):** Fast burn (`1h > 14.4x AND 5m > 14.4x`) or Medium burn (`6h > 6x AND 30m > 6x`), gated on minimum traffic (`sum(rate(...[5m])) > 0.5`) to avoid low-traffic noise.
   - **Ticket (`#alerts-warn`):** Slow burn (`24h > 3x AND 2h > 3x`) or RUM CWV p75 breach for `6h`.
   - **High-signal USE saturation alerts (NO noisy raw CPU % alerts):**
     - Event loop lag `p99 > 100ms` for `5m` (warn) / `> 250ms` for `3m` (page).
     - Postgres pool `pending > 0` or `used / max > 0.85` for `3m` (page).
     - Redis fail-open `increase(rate_limit_fallback_total[5m]) > 0` for `2m` (warn).
     - V8 heap `> 85%` of limit for `10m` (warn).
     - Upstream error rate `> 5%` or timeout rate `> 3%` for `5m` (warn).
     - Process restart spike / `/health` 503 burst (page).
   - Every alert MUST include a `for` duration, `/perf-triage` runbook anchor, and direct Dashboard 1/2/3 deep links.

**Falsifiable verification gate (Step C):**
- `terraform plan` reports **0 drift** immediately after `terraform apply`.
- Grafana API confirms all 3 dashboards load with **0 panel errors**.
- Trigger a synthetic staging alert breach: Slack receives the alert with runbook + dashboard deep link in **`< 2 min`** and auto-resolves cleanly when cleared.

---

### D. `k6` open-model load-testing starter

1. **Create `perf/k6/`:**
   - `scenarios/{smoke,load,stress,soak}.js` using `constant-arrival-rate` / `ramping-arrival-rate` executors and `dropped_iterations: ['count==0']`.
   - `lib/guard.js` — hard-aborts if `TARGET_URL` matches production hostnames unless `ALLOW_PROD_SMOKE=1` and profile is read-only `smoke` (`≤ 2 req/s`).
   - `lib/routes.js` — weighted traffic mix tagged with the canonical `route_class` enum (overridable via `K6_WEIGHTS_JSON`).
   - `lib/headers.js` — attaches `X-Loadtest-Key`, `X-Loadtest-Client-Id`, `X-Loadtest-Run-Id`, and sampled W3C `traceparent`.
   - `lib/annotations.js` — posts Grafana HTTP API annotations at each `stress` step transition.
2. **Wire staging-only hygiene in the API:**
   - Add staging-only synthetic client bucketing in rate-limit middleware (`NODE_ENV !== "production" && INFISICAL_ENVIRONMENT === "staging"` + constant-time `X-Loadtest-Key` check → bucket on `X-Loadtest-Client-Id`), plus a 1-VU `rl_check` scenario (no key) verifying `429` + `Retry-After`.
   - Add an in-VPC mock HTTP stub for paid LLM/external APIs with log-normal latency injection and `~0.5%` synthetic error/timeout rate (`$0.00` spend at `500 req/s`).
3. **Use `/perf-load-test`** for day-to-day execution, saturation knee finding, and Before vs After capacity proofs.

**Falsifiable verification gate (Step D):**
- `smoke` and `load` exit `0` against staging with `dropped_iterations == 0`, `$0.00` external LLM spend, and `rl_check` confirming `429` enforcement.
- `stress` produces a Grafana snapshot + `k6` summary naming the exact RPS saturation knee and saturating USE metric, followed by a post-fix rerun proving the knee moved past target burst capacity.

## Verify

All four gates must pass before considering observability setup done:

1. **Backend OTel:** Mimir returns HTTP duration buckets & event-loop lag with `< 50` distinct `http_route` values; 1 Loki `trace_id` resolves to a multi-span Tempo trace (`HTTP 200`).
2. **Frontend Faro:** `rg -l '__PERF__|long-animation-frame|PerfRoot' apps/web/dist` returns `0` matches; staging Playwright run emits a 2xx PII-free Faro beacon; Tempo links `browser → web → api`.
3. **Dashboards & Alerts:** `terraform plan` shows `0` drift; all 3 dashboards render with `0` panel errors; synthetic staging breach alerts Slack in `< 2 min` and auto-resolves.
4. **Load Testing:** `smoke`/`load` exit `0` with `dropped_iterations == 0`, `$0.00` LLM spend, and `rl_check` passing; `stress` identifies a concrete USE saturation knee on Dashboard 2.

## Undo

1. Run `terraform destroy` inside `observability/grafana/terraform/` to remove dashboards, SLOs, and alert rules (leave `grafana-logging` Loki config untouched).
2. Remove `perf/k6/` and the staging-only `X-Loadtest-Key` synthetic client bucketing branch from the API and web proxy.
3. Remove `apps/web/src/lib/faro.ts` and `VITE_FARO_*` variables (leave DEV `src/perf/` untouched).
4. Remove OTel SDK initialization (`packages/telemetry` or `src/lib/telemetry.ts`) and revert native `traceId`/`spanId` enrichment in `packages/logger` if unused; remove `COPY packages/telemetry/package.json` from Dockerfiles.
5. Delete `LOADTEST_KEY`, `K6_PROMETHEUS_RW_*`, and `GRAFANA_SA_TOKEN` from Infisical/CI (keep `GRAFANA_OTLP_*` if `grafana-logging` remains active).
