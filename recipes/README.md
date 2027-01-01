# Recipes

A **recipe** is a one-time setup runbook. It covers two kinds of setup:

- A **flow** wires several tools together (who talks to whom): create the folders or apps, deploy the relays, fill the placeholders, wire the webhooks, install the skills or rules the agent needs, verify, done.
- A **stack** stands up one platform or repo shape: a Yarn monorepo, GCP/GKE, Railway, or the cloud-agent toolkit installed into an app repo.

It is not a skill. Skills are loaded often and apply broadly; recipes are followed once (or rarely) to stand a system up. A recipe is not “a technology” with no steps. The steps, the templates, and the verify checklist are the recipe.

Each recipe lives at `recipes/<name>/RECIPE.md`. Templates it deploys sit next to that file under `templates/`. Long notes sit under `references/`. Scripts that the recipe runs stay next to the component they belong to.

Names describe the flow or the stack. Flow names say who talks to whom (`grok-linear-slack-agent`, `grok-claude-design-handoff`). Stack names say the setup (`yarn-monorepo-scaffold`, `gcp-gke-infra`, `railway-infra`). Agent tooling that follows the `grok-*` convention keeps that prefix (`grok-cloud-agent-toolkit`). Example: `grok-claude-design-handoff` is Claude Design → app-repo `.design/handoff/updates/` → Grok coding agent, not “install a Claude plugin” alone.

## How to use a recipe

1. Open `recipes/<name>/RECIPE.md`.
2. Fill every placeholder (`<agent>`, `<team key>`, `<owner>`, …) for your project. Never leave a production id or secret in the templates you commit elsewhere.
3. Follow the ordered steps end to end (infra, product config, agent host, and the skills/rules the agent needs). Do not skip verify.
4. Use the undo section if you need to tear it down.

When someone asks to "set up" Slack↔Linear, a design handoff, a relay Worker, a Yarn monorepo, GCP/GKE, Railway, cloud-agent tooling, or similar one-shot wiring, read [skills/recipes/SKILL.md](../skills/recipes/SKILL.md), then this index, then the matching recipe.

## Index

| Recipe | Flow or stack |
| --- | --- |
| [`grok-linear-slack-agent`](grok-linear-slack-agent/RECIPE.md) | Slack ↔ Grok ↔ Linear: agent Slack app, Cloudflare relay Workers, ticket-from-Slack, Linear pipeline routines, locks, PR review, Slack thread updates |
| [`grok-claude-design-handoff`](grok-claude-design-handoff/RECIPE.md) | Claude Design → (on request) in-repo `.design/handoff/updates/` sync/section folders + ledger (branch + docs-only PR; revise that PR in place only while it is unmerged) → Grok `implement-design`: Claude plugin, repo access for design sync PRs, local clone for triage, agent skill/rule so coding agents pick up updates |
| [`grok-cloud-agent-toolkit`](grok-cloud-agent-toolkit/RECIPE.md) | Install cloud-agent bootstrap, `verify`, seed/login, `shot`, DB guards, and a secrets wrapper into an app repo (`.cursor/environment.json`, `.agents/skills/`, `.agents/rules/cloud-agent.md`) |
| [`yarn-monorepo-scaffold`](yarn-monorepo-scaffold/RECIPE.md) | Yarn 4 workspace: repo root, then apps under `apps/` and libraries under `packages/` |
| [`pnpm-monorepo-scaffold`](pnpm-monorepo-scaffold/RECIPE.md) | pnpm 10 + Turborepo workspace: repo root, apps under `apps/`, and libraries under `packages/` |
| [`pnpm-macos-app-scaffold`](pnpm-macos-app-scaffold/RECIPE.md) | pnpm 10 + Turborepo workspace with a Swift macOS app: migrate or create the workspace, TypeScript checks, and conditional macOS builds in GitHub Actions |
| [`gcp-gke-infra`](gcp-gke-infra/RECIPE.md) | GCP Terraform, Cloud SQL, Memorystore, GKE Autopilot, Infisical, and the GitHub Actions deploy |
| [`railway-infra`](railway-infra/RECIPE.md) | Railway from GitHub plus `.railway/railway.ts`. App secrets stay in Infisical. Only the five bootstrap vars and non-secret flags sit on the service |
| [`pr-maps-guard`](pr-maps-guard/RECIPE.md) | One fast GitHub Actions job that fails a pull request when screens or state machines change and the feature map or state map does not. `/feature-map` and `/state-map` install it |
| [`pr-screenshots-guard`](pr-screenshots-guard/RECIPE.md) | One fast GitHub Actions job that fails a pull request when a screenshot in its description has no title, no link for phones, or does not show. `/pull-request` installs it |
| [`grafana-logging`](grafana-logging/RECIPE.md) | Structured Grafana Cloud OTLP logging: zero-env `packages/logger`, `AsyncLocalStorage` request/worker context, Infisical `GRAFANA_OTLP_*` secrets, read-only `logs` CLI, and agent skill/rule |
| [`grafana-observability`](grafana-observability/RECIPE.md) | Full-stack Grafana Cloud performance observability composing on `grafana-logging`: OTel OTLP metrics/traces + native log-trace correlation, Grafana Faro RUM (isolated from DEV `perf/`), Terraform dashboards/SLOs/burn-rate alerts, and `k6` open-model load-testing starter |
