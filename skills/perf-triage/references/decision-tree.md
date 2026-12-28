# Performance Triage Decision Tree (< 5 min)

Reference for `/perf-triage`. Follow top-to-bottom; stop as soon as a single saturating resource or handoff target is proven with telemetry.

## Visual decision tree

```mermaid
flowchart TD
    A["T+0:00 Dashboard 1 (RED)<br/>Scope env, route_class, deploy git_sha"] --> B{"Pure 5xx / crash spike<br/>with normal latency?"}
    B -- Yes --> PD["Hand off to /prod-debug<br/>(pass trace_id + UTC window)"]
    B -- No --> C["T+0:45 Dashboard 3 (Faro) + Dashboard 1<br/>Compare Browser vs Origin"]

    C --> D{"Origin RED flat while<br/>Faro TTFB/net errors up?"}
    D -- Yes --> EDGE["Edge / DNS / TLS / CORS / CDN<br/>Check proxy status & CORS headers"]
    D -- No --> E{"Faro TTFB normal but<br/>INP / CLS / LCP regressed?"}

    E -- Yes --> FE["T+3:45 Frontend RUM<br/>INP > 200ms -> /web-perf-investigate<br/>CLS > 0.1 -> /visual-qa layout-shift"]
    E -- No --> F["T+1:30 Web Proxy vs API<br/>Compare web_p95 - api_p95"]

    F --> G{"web_p95 - api_p95 > 50ms<br/>or web EL lag > 50ms?"}
    G -- Yes --> PROXY["Web Proxy Bottleneck<br/>Check body buffering, SSR meta waterfall,<br/>sync fs, 502/504 timeouts"]
    G -- No --> H["T+2:15 Dashboard 2 (USE)<br/>Check API eventloop_lag_p99 & GC"]

    H --> I{"EL lag p99 > 50ms<br/>or GC pause > 100ms?"}
    I -- Yes --> CPU["API CPU / GC Saturation<br/>Check canvas/image renders, JSON encode,<br/>heap used vs limit, leaks"]
    I -- No --> J["I/O Wait — Open slow Tempo Exemplar<br/>Corroborate with USE panels"]

    J --> K{"Dominant span / USE queue"}
    K -- "DB pool pending > 0<br/>or slow SQL" --> DB["Postgres / Pool Exhaustion<br/>Check pool_used/max, slow queries,<br/>locks, /health 503s"]
    K -- "Redis p99 spike or<br/>fallback_total > 0" --> REDIS["Redis Saturation / Outage<br/>Check fail-open rate limits & cache miss storm"]
    K -- "Upstream HTTP span<br/>dominates" --> EXT["External Upstream (LLM / R2 / 3P)<br/>Check provider 429/5xx, AbortSignal timeouts,<br/>correlate trace_id in Loki"]
```

## Symptom → Cause → Action matrix

| Layer | Observable signal | Likely root cause | Immediate action / handoff |
| --- | --- | --- | --- |
| **Deploy** | Step-change right at `git_sha` annotation | Regressed query, bundle, or middleware | Diff commits at `git_sha`; rollback if SLO burning fast |
| **Edge / CORS** | Faro TTFB/network errors up; origin flat | CDN/edge outage, TLS/DNS, or missing CORS header (`traceparent`) | Check hosting edge status & preflight `OPTIONS` responses |
| **Web Proxy** | `web_p95 - api_p95 > 50ms`, `502`/`504` | Full req/res buffering, sequential SSR meta fetch, sync I/O | Inspect proxy timeouts, stream bodies, parallelize or cache SSR metadata |
| **API CPU / GC** | `nodejs_eventloop_lag_p99 > 50ms`, ELU > 80%, GC > 100ms | Heavy sync compute (OG/image render, large JSON), memory leak | Bound heavy-route concurrency, offload/cache renders, heap snapshot |
| **Postgres** | `pool_used == max` & `pool_pending > 0`, `/health` 503s | Slow query/lock (Little's Law), N+1 queries, pool too small | Identify slow query via Tempo span/DB stats; cache hot reads; fix query before raising `max` |
| **Redis** | Command p99 spike or `rate_limit_fallback_total > 0` | Redis memory/CPU saturation or network blip causing fail-open | Check Redis eviction/connections; verify cache-miss fallback does not stampede DB |
| **Upstream HTTP** | External span > 70% of trace duration | LLM/external provider latency or 429 throttling | Correlate `trace_id` in Loki; verify `AbortSignal` timeouts, circuit breaker, cache hit ratio |
| **Frontend INP** | Faro `INP p75 > 200ms`, TTFB normal | Main-thread JS jank, heavy renders, network waterfall blocking UI | Hand off to `/web-perf-investigate <route>` |
| **Frontend CLS** | Faro `CLS p75 > 0.1`, TTFB normal | Unsized media/skeletons, font swap, dynamic shifts | Hand off to `/visual-qa layout-shift <route>` |

## Starter queries (adapt service & env labels)

### Mimir (PromQL)

```promql
# 1. RPS by route_class (Dashboard 1)
sum by (route_class) (rate(http_server_request_duration_seconds_count{deployment_environment="prod", service_name=~".*-api"}[5m]))

# 2. p95 latency by route_class (exact histogram buckets)
histogram_quantile(0.95, sum by (le, route_class) (rate(http_server_request_duration_seconds_bucket{deployment_environment="prod", service_name=~".*-api"}[5m])))

# 3. 5xx error ratio
sum(rate(http_server_request_duration_seconds_count{deployment_environment="prod", http_response_status_code=~"5.."}[5m]))
/
sum(rate(http_server_request_duration_seconds_count{deployment_environment="prod"}[5m]))

# 4. Web proxy overhead (web p95 minus api p95)
histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket{service_name=~".*-web"}[5m])))
-
histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket{service_name=~".*-api"}[5m])))

# 5. Event loop lag p99 & Postgres pool pending (Dashboard 2 USE)
max by (service_name) (nodejs_eventloop_lag_p99_seconds{deployment_environment="prod"})
max by (service_name) (db_client_connections_pending_requests{deployment_environment="prod"})
```

### Tempo (TraceQL)

```traceql
# Slow API traces (> 1s) excluding health checks
{ resource.service.name =~ ".*-api" && duration > 1s && name != "GET /health" }

# Traces with errors or slow DB spans
{ resource.service.name =~ ".*-api" && (status = error || (span.db.system = "postgresql" && duration > 250ms)) }
```

### Loki (LogQL — pivot by `trace_id`)

```logql
{deployment_environment="prod"} | json | trace_id="<trace_id_from_tempo>"
```
