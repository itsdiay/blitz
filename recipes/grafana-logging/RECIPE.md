# Recipe: Grafana Cloud logging

One-time setup for structured **Grafana Cloud OTLP logging** in a monorepo: a zero-env `packages/logger` library, app-boundary logger + `AsyncLocalStorage` request/worker context + HTTP error middleware (`ERR-XXXX-XXXX` references), Infisical secret provisioning, and a read-only `logs` CLI with agent skill & triage rule.

```text
App / Worker (Hono or Express)
  env.ts reads GRAFANA_OTLP_* from Infisical
  log-context.ts tracks requestId / flow / entity IDs (AsyncLocalStorage)
        │
        ▼
packages/logger (@<scope>/logger)
  Logger + scrubber + errorDetails + GrafanaLogTransport (no process.env)
        │ batched OTLP JSON POST (/v1/logs, Basic auth)
        ▼
Grafana Cloud Loki (service.name, deployment.environment, product)
        ▲ GET /loki/api/v1/query_range (read-only token)
        │
Agent / Operator: pnpm logs (or yarn logs)
  .agents/skills/grafana-logs/scripts/logs.mjs
```

## What it sets up

1. **`packages/logger` (`@<scope>/logger`)** — structured console + batched Grafana Cloud OTLP JSON transport, secret/PII scrubber, `Error.cause` extractor, reserved-key sanitizer, and `LOG_FLOWS` taxonomy. Never reads `process.env`.
2. **App-boundary logging (`apps/<app>/src/lib/`)**:
   - `server-logger.ts` — reads `GRAFANA_OTLP_*` / `LOG_LEVEL`, validates required fields, exposes domain loggers (`logger`, `workerLogger`, etc.).
   - `log-context.ts` — `AsyncLocalStorage` ambient context (`requestId`, `flow`, `flowId`, `errorRef`, `release`, `route`, entity IDs) + `withLogContext` / `patchLogContext`.
   - HTTP request & error middleware (Hono or Express) logging `request_started`, `request_completed`, and `request_error` with `statusCode` and `ERR-XXXX-XXXX` support refs.
3. **Infisical secrets** — `GRAFANA_OTLP_*` write credentials in each app's Infisical project (`dev`, `staging`, `prod`), and `GRAFANA_LOKI_*` read credentials in the shared `infra` project (`/grafana`).
4. **Read-only log triage tooling** — `.agents/skills/grafana-logs/SKILL.md` and `.agents/rules/prod-debugging-and-logging.md` so humans and agents query logs first before speculating from code.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/logger/grafana-transport.ts`](templates/logger/grafana-transport.ts) | Batched OTLP JSON transport for Grafana Cloud Loki |
| [`templates/logger/logger.ts`](templates/logger/logger.ts) | `Logger` class implementing `LoggerType` with `spawn`, `flush`, `onLog`, `contextProvider` |
| [`templates/logger/logger.types.ts`](templates/logger/logger.types.ts) | Shared `LoggerType` and `LogLevel` contract |
| [`templates/logger/levels.ts`](templates/logger/levels.ts) | Numeric level ordering and OTLP severity mapping |
| [`templates/logger/errorDetails.ts`](templates/logger/errorDetails.ts) | Normalizes `Error` (including Postgres/Drizzle `Error.cause`) into log fields |
| [`templates/logger/scrubber.ts`](templates/logger/scrubber.ts) | Secret/PII scrubber with cycle and depth protection |
| [`templates/app/server-logger.ts`](templates/app/server-logger.ts) | App-boundary env loader, `errorMeta`, and `createServerLogger` factory |
| [`templates/app/log-context.ts`](templates/app/log-context.ts) | `AsyncLocalStorage` ambient log context, `ERR-XXXX-XXXX` refs, and route sanitization |
| [`templates/agent/SKILL.md`](templates/agent/SKILL.md) | Copy to `.agents/skills/grafana-logs/SKILL.md` |
| [`templates/agent/prod-debugging-and-logging.md`](templates/agent/prod-debugging-and-logging.md) | Copy to `.agents/rules/prod-debugging-and-logging.md` |

## Prerequisites

- Monorepo with `apps/<app>` and `packages/` (see [`pnpm-monorepo-scaffold`](../pnpm-monorepo-scaffold/RECIPE.md) or [`yarn-monorepo-scaffold`](../yarn-monorepo-scaffold/RECIPE.md)).
- Node.js 22+ and TypeScript 5+.
- A Grafana Cloud stack with an Access Policy token granting `logs:write` (for app shipping) and a separate read-only token granting `logs:read` (for `logs` CLI).
- Infisical project for the app (`apps/<app>/.infisical.json`).

## Secrets and where they live (names only)

Never print, log, or commit secret values.

| Name | Lives in | Purpose |
| --- | --- | --- |
| `GRAFANA_OTLP_URL` | App Infisical (`dev`, `staging`, `prod`, path `/`) | OTLP gateway base URL (trailing `/v1/logs` stripped automatically) |
| `GRAFANA_OTLP_INSTANCE_ID` | App Infisical (`dev`, `staging`, `prod`, path `/`) | Grafana Cloud instance ID (Basic auth user) |
| `GRAFANA_OTLP_TOKEN` | App Infisical (`dev`, `staging`, `prod`, path `/`) | `logs:write` token (Basic auth password) |
| `GRAFANA_LOKI_URL` | Shared `infra` Infisical (`prod`, path `/grafana`) | Loki query base URL |
| `GRAFANA_LOKI_INSTANCE_ID` | Shared `infra` Infisical (`prod`, path `/grafana`) | Loki query instance ID |
| `GRAFANA_LOKI_READ_TOKEN` | Shared `infra` Infisical (`prod`, path `/grafana`) | Read-only `logs:read` token for CLI triage |
| `LOG_LEVEL`, `GRAFANA_LOG_MIN_LEVEL`, `LOG_STACKS`, `LOG_REQUEST_START`, `LOG_REQUEST_COMPLETED` | Optional env vars | Runtime verbosity controls (defaults: `info`, stacks off in prod) |

## Ordered steps

### A. Add `packages/logger`

1. Create `packages/logger/` with `package.json`, `tsconfig.json`, and `src/`.
2. Copy the files from [`templates/logger/`](templates/logger/) into `packages/logger/src/`. Fill `<scope>` and `<product>`.
3. Add `reservedContext.ts` (moves reserved intake keys like `status`, `level`, `message`, `service`, `host`, `timestamp` onto `ctx_*`), `flows.ts` (low-cardinality `LOG_FLOWS` tuple for your product), and `index.ts` re-exports.
4. Keep **zero `process.env` reads** inside `packages/logger`. All credentials and options are injected by the host app.
5. Update **every** workspace Dockerfile (`apps/api/Dockerfile`, `apps/web/Dockerfile`, etc.) to add:

   ```dockerfile
   COPY packages/logger/package.json packages/logger/package.json
   ```

   before the frozen-lockfile install step.

### B. Wire the logger interface in `apps/<app>`

1. Add `"@<scope>/logger": "workspace:*"` to `apps/<app>/package.json`.
2. Add optional Zod fields in `apps/<app>/src/env.ts` for `INFISICAL_ENVIRONMENT`, `RAILWAY_GIT_COMMIT_SHA`, `GIT_COMMIT_SHA`, `GRAFANA_OTLP_URL`, `GRAFANA_OTLP_INSTANCE_ID`, `GRAFANA_OTLP_TOKEN`, `GRAFANA_LOG_MIN_LEVEL`, `LOG_LEVEL`, `LOG_STACKS`, `LOG_REQUEST_START`, and `LOG_REQUEST_COMPLETED`. Document blank/commented keys in `apps/<app>/.env.local.example`.
3. Copy [`templates/app/log-context.ts`](templates/app/log-context.ts) and [`templates/app/server-logger.ts`](templates/app/server-logger.ts) to `apps/<app>/src/lib/`. Replace `<scope>`, `<product>`, `<service>`, and fill `inferFlowFromPath` / entity extractors for your routes.
4. Add HTTP request & error middleware (`request-logger.ts`):
   - **Hono**: mount `logRequestContextMiddleware` and `requestLoggerMiddleware` with `app.use("*", ...)`, and pass `handleApiError` to `app.onError(handleApiError)`. Expose `X-Request-Id` and `X-Error-Ref` (or `X-<Product>-Error-Ref`) in CORS.
   - **Express**: mount `logRequestContext` after request-id assignment, `attachRequestLogger` before routes, and `requestErrorHandler` last.
   - Preserve `event: "request_error"` and `statusCode` on 5xx error logs so alert rules remain intact.
5. Call `setDefaultProcessRole(env.PROCESS_ROLE)` at startup, replace raw `console.log` / `console.warn` / `console.error` calls with domain loggers (`logger`, `workerLogger`, `ingestLogger`, etc.), wrap background jobs in `withLogContext({ flow: "..." }, ...)`, and call `flushAllGrafanaTransports()` during graceful shutdown (and before CLI scripts exit).

### C. Provision Grafana OTLP env vars in Infisical

Set `GRAFANA_OTLP_URL`, `GRAFANA_OTLP_INSTANCE_ID`, and `GRAFANA_OTLP_TOKEN` in the app's Infisical project for `dev`, `staging`, and `prod` (path `/`).

When copying from an existing app project, write extracted values into a `chmod 600` temp file (removed via `trap`), run `infisical secrets set --file="$TMP_FILE" --projectId=... --env=... --path=/ --silent`, and verify **presence and length only** — never print secret values.

### D. Install read-only `logs` CLI and agent rules

1. Copy [`templates/agent/SKILL.md`](templates/agent/SKILL.md) to `.agents/skills/grafana-logs/SKILL.md` and [`templates/agent/prod-debugging-and-logging.md`](templates/agent/prod-debugging-and-logging.md) to `.agents/rules/prod-debugging-and-logging.md`. Fill `<product>`, `<service>`, and `<pm>` (`pnpm` or `yarn`).
2. Add `.agents/skills/grafana-logs/scripts/loki-client.mjs` and `logs.mjs` enforcing:
   - `GET`-only requests against `/loki/api/v1/query_range` (or `query`/`labels`).
   - Safe LogQL string escaping and bounded lookback windows (capped at 14d).
   - Credential lookup order: `process.env` → app Infisical → shared `infra` Infisical (`prod`, path `/grafana`).
3. Add `"logs": "node .agents/skills/grafana-logs/scripts/logs.mjs"` to the root `package.json`, plus unit tests in `scripts/lib/grafana-logs.test.mjs`.

## Verify

1. Unit tests pass for `packages/logger` (level filtering, context merging, secret scrubbing, `Error.cause` extraction, OTLP batching & error swallowing).
2. Unit tests pass for `server-logger`, `log-context`, `request-logger`, and `scripts/lib/grafana-logs.test.mjs`.
3. `packages/logger` contains zero `process.env` references.
4. All workspace Dockerfiles include `COPY packages/logger/package.json packages/logger/package.json`.
5. `GRAFANA_OTLP_URL`, `GRAFANA_OTLP_INSTANCE_ID`, and `GRAFANA_OTLP_TOKEN` are present in `dev`, `staging`, and `prod` in the app's Infisical project (presence check only, never print values).
6. Smoke-test one log line via Infisical exec + `flushAllGrafanaTransports()` and verify no `[GrafanaLogTransport]` error is logged.

## Undo

1. Remove `@<scope>/logger` imports and `requestLoggerMiddleware` / `logRequestContextMiddleware` from `apps/<app>`, restoring previous error handling.
2. Delete `packages/logger/`, `.agents/skills/grafana-logs/`, `.agents/rules/prod-debugging-and-logging.md`, and `scripts/lib/grafana-logs.test.mjs`.
3. Remove the `COPY packages/logger/package.json` line from each Dockerfile and the `"logs"` script from root `package.json`.
4. Delete `GRAFANA_OTLP_*` from the app's Infisical project if no longer used (keep the shared `infra` `/grafana` read credentials untouched).
