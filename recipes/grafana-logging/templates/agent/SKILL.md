---
name: grafana-logs
description: Query read-only production and staging logs across <product>-api, <product>-worker, and <product>-web in Grafana Cloud Loki via <pm> logs.
---

# Grafana Logs (read-only)

Query `<product>` logs across `<product>-api`, `<product>-worker`, and `<product>-web` via `<pm> logs`.
The CLI reads `GRAFANA_LOKI_URL`, `GRAFANA_LOKI_INSTANCE_ID`, and `GRAFANA_LOKI_READ_TOKEN` from `process.env`, falling back to app Infisical and then the shared `infra` Infisical project (`/grafana`). It enforces `GET`-only requests against `/loki/api/v1/query_range` and never prints tokens.

## Command Cookbook

```bash
<pm> logs trace ERR-7F3K-2Q9M --since 6h
<pm> logs trace <requestId> --since 2h
<pm> logs errors --since 1h --service api
<pm> logs flow <flow> --since 1h --errors-only
<pm> logs query '{product="<product>", deployment_environment="prod"} | event="request_error"' --since 1h --limit 50
```

## Safety Guardrails

1. **Read-only only:** HTTP `GET` on `/loki/api/v1/query_range` (or `query`/`labels`).
2. **No secrets or PII:** Never log or query API keys, tokens, emails, or cookies.
3. **Bounded windows:** Start with `--since 30m` or `1h` and `--limit 100`.
4. **Cite evidence:** Report exact `timestamp`, `requestId`, `flow`, `event`, and `release` SHA.
