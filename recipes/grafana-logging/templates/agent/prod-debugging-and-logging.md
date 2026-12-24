# Production Debugging & Structured Logging

## Triage rule (logs first)

Whenever investigating a production or staging issue, 5xx error, or `ERR-XXXX-XXXX` reference / `requestId`:

1. Load `.agents/skills/grafana-logs/SKILL.md` and run `<pm> logs` before speculating from code alone.
2. Cite exact log evidence: `timestamp`, `requestId`, `flow`, `event`, and `release` SHA (plus `errorRef` / `statusCode` when present).

## Instrumentation rule

1. Use the structured logger from `apps/<app>/src/lib/server-logger.ts`. Do not add raw `console.log` / `console.error` for operational events.
2. Never read `process.env` inside `packages/*` (including `@<scope>/logger`). Inject configuration from `apps/<app>`.
3. Use a valid `LOG_FLOWS` value and call `patchLogContext(...)` when resolving canonical domain IDs mid-request.
4. Never log secrets, tokens, API keys, cookies, or PII.
5. Preserve alert compatibility: never remove `event: "request_error"` or `statusCode` from 5xx error handlers.
