---
name: prod-debug
description: "Investigate staging or production errors, error screenshots, 5xx responses, crashes, or entity/request IDs logs-first. Covers Grafana Cloud Loki lookup (shared org infra Infisical project at /grafana), label checks, platform log fallbacks, read-only DB inspection, and deploy/code root-cause tracing."
---

# Prod debug

Investigate staging and production issues **logs first**, before speculating from code alone. Keep every step strictly read-only unless the user asks you to apply a fix.

## Safety rules

- Never print, log, or commit secret values, API keys, tokens, JWTs, private keys, or PII. When inspecting Infisical, print key **names** only.
- Use read-only queries only: HTTP `GET` against log APIs, `gcloud logging read` / platform read commands, and `BEGIN TRANSACTION READ ONLY` for database checks.

## Ordered triage workflow

1. **Extract concrete anchors first.**
   From the user message, screenshot, or ticket, pull:
   - environment and host/URL (`prod` vs `staging`),
   - opaque entity or request IDs (e.g., conversation, order, job, trace, or error IDs),
   - approximate timestamp (convert local time to UTC),
   - user action / input that triggered the failure,
   - exact error text and shape (e.g., serialized validation error, HTTP status, timeout).

2. **Check repo triage rules and log CLIs first.**
   Look for the repo's `.agents/rules/` (especially any prod-debugging, logging, or Infisical rule), `.agents/skills/grafana-logs/SKILL.md`, and log scripts (e.g., `pnpm logs` / `yarn logs`). Check `git status` and recent commits (`git log -n 5 --oneline`) to know what just shipped.

3. **Look in the right Infisical project for Grafana Cloud Loki credentials.**
   - Individual app Infisical projects typically carry **OTLP push** variables (`GRAFANA_OTLP_*`), **not** Loki **read** variables.
   - Shared Loki read credentials (`GRAFANA_LOKI_URL`, `GRAFANA_LOKI_INSTANCE_ID`, `GRAFANA_LOKI_READ_TOKEN`) live in the org **`infra`** Infisical project under folder path **`/grafana`** — not inside each product's Infisical project.
   - Look up the `infra` project ID and machine identity from the local/VM Infisical rule or the `infra` repo config, then inject with `--path=/grafana` when running the log query CLI. Do not stop when an app project lacks `GRAFANA_LOKI_*`.

4. **Check indexed Loki labels and fall back to platform logs.**
   - If a Loki query returns empty results, query `/loki/api/v1/labels` and `/loki/api/v1/label/service_name/values` before concluding there are no logs.
   - If the affected service does not ship logs to Loki yet, fall back to the host platform's native read-only logs around the failure timestamp (e.g., `gcloud logging read` for GKE or Cloud Run, Render logs, Railway logs, or equivalent). Check deploy manifests/workflows in the repo to confirm the service name, namespace, or project.

5. **Pull the full surrounding timeline, deploy history, and read-only DB state.**
   - Query the window leading up to the error (not just the single error line) across all involved services so retries, timeouts, latencies, and silent fallbacks are visible.
   - Check whether the same error happened earlier and whether recent deploys changed behavior (`git log` / `git show` around the timestamp).
   - Only when logs leave state questions open (e.g., runtime config overrides, persisted rows, audit logs), run a strictly read-only database query (`BEGIN TRANSACTION READ ONLY` / `ROLLBACK`). If direct DB access times out behind a private network or firewall, note it and continue with logs + code.

6. **Trace to root cause in code (including dependencies).**
   - Follow the exact failing call path from route/handler through orchestration, SDK/library calls, and error handling.
   - When an error message looks surprisingly generic or empty (e.g., `Expected object, received null`), inspect the installed dependency source (`node_modules/` or equivalent) to see whether a wrapper swallows parse errors or returns a fallback value.
   - Check both sides of error propagation: why the failure happened **and** why the raw/internal message reached the user (e.g., sanitizer thresholds or missed error classes).

7. **Report findings clearly (stay read-only unless asked to edit).**
   Include:
   - the verified log timeline (UTC timestamps, service, event, latency, IDs),
   - root cause separated from symptoms and regressions,
   - any observability or credential-wiring gaps discovered during triage,
   - concrete root-cause fix recommendations (and note whether you did **not** edit code yet).
