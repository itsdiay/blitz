# blitz

Personal Cursor plugin. This repo is the plugin. Cursor loads it from `~/.cursor/plugins/local/blitz`.

## Layout

```text
blitz/
├── .cursor-plugin/plugin.json
├── .claude-plugin/                   # plugin.json + marketplace.json, so Claude can install Blitz
├── rules/*.mdc                       # principles every turn; other rules by glob or description
├── rules/technologies/**/*.mdc       # technology rules, by glob or description
├── skills/<skill-name>/SKILL.md
├── skills/<skill-name>/references/   # long notes the skill points at
├── recipes/<name>/RECIPE.md          # one-time setup: flows and stack setups + templates/
└── upgrades/<name>/UPGRADE.md        # opt-in infra/build/CI upgrades + playbooks
```

Cursor discovers rules and skills on its own. A rule applies on its own. A skill is a workflow the agent follows. The skill name is the slash name. Long reference notes sit next to the skill that uses them, one level deep. **Recipes** are one-time setup runbooks (not loaded every turn); see [recipes/README.md](recipes/README.md). **Upgrades** are opt-in runbooks for improving or migrating existing repo, build, or CI infrastructure; see [upgrades/README.md](upgrades/README.md). Commands are not shipped yet.

The rules live in [rules/README.md](rules/README.md).

## Use Blitz in Claude

The same `skills/` folder installs as a Claude plugin. Rules stay Cursor-only.

- **Chat (web, desktop, mobile), Cowork, and Claude Code:** open [Customize > Plugins](https://claude.ai/customize/plugins), choose **Add marketplace**, enter `itsdiay/blitz`, install **blitz**, and turn on **Sync automatically**. An install on the account also reaches Claude Code at the next session start.
- **Claude Code on one machine only:** `/plugin install blitz --marketplace itsdiay/blitz`

In Claude Code the slash name carries the plugin name, such as `/blitz:go-deeper`. The manifest has no `version`, so each merge to `main` counts as an update.

## Skills

| Skill | Use it when |
| --- | --- |
| `recipes` | setting something up once (Grok Linear↔Slack, Grok↔Claude design handoff, Yarn or pnpm monorepo, GCP/GKE, Railway, cloud-agent toolkit, …); opens the recipes index |
| `upgrades` | improving or migrating existing repo, build, compiler, caching, or CI infrastructure (speeding up typechecks, CI builds, adopting `tsgo`, parallel CI jobs); opens the Upgrade Book |
| `feature-map` | building or updating a Feature Map of the app you are working in, with the CI check that keeps it current |
| `data-map` | building or updating a Data Map of the app you are working in (sibling of the feature map), with the CI check that keeps it current |
| `state-map` | states, invariants, and transitions next to the feature map and data map: one file per domain or feature area, related machines together, plus an index and the CI check that keeps it current |
| `pipeline-map` | living map of tiered AI pipelines (YAML `globs:` ownership, Mermaid decision trees, model/tier tables, `artifacts/` corpora) with zero-dep CI diff-guard enforcement |
| `pull-request` | committing, pushing, and opening or updating a PR right away (branch safety, emoji title, plain opening summary, conditional Feature map / Database changes / State map / Evidence; typecheck, lint, and CI after the push; screenshots in `references/visual-evidence.md`) |
| `setup-local-dev` | getting an app repo running locally and writing `.agents/rules/local-dev.md` |
| `settle-review` | settling a review |
| `product-events` | structured logging and Slack notifications for a business/product event |
| `prod-debug` | investigating staging/prod errors, screenshots, 5xxs, or entity/request IDs logs-first (Grafana Loki via org `infra` Infisical `/grafana`, platform log fallbacks, read-only DB, deploy correlation) |
| `perf-triage` | staging/prod `< 5 min` performance & saturation triage using Grafana Cloud RED/USE metrics, Tempo trace exemplars, and Faro RUM (hands off 5xx to `prod-debug`, INP to `web-perf-investigate`, CLS to `visual-qa`) |
| `perf-load-test` | reproducible staging `k6` open-model arrival-rate load testing (`smoke`, `load`, `stress`, `soak`), rate-limit & `$0.00` LLM mock hygiene, production safety guard, and synchronized Grafana USE knee-finding |
| `web-perf-investigate` | investigating UI click/interaction lag with a DEV-only INP/LoAF stack and a before/after `perf:trace` harness |
| `visual-qa` | layout shift (slow network, cache off, mobile and desktop, including after clicks) and responsive breakage; evidence via `shot` / `pr-screenshots` |
| `implement-design` | a `.design/handoff/updates/` section folder (`README.md` ledger, `prompt.md`, `changes.md`, `boards/`, `shots.json`, `previews/`) into the existing React app (build from `boards/`; full-size design\|build stitch, control audit, and colour samples vs `previews/`; pixel fidelity by default). Full designer↔repo↔agent setup: [recipes/grok-claude-design-handoff](recipes/grok-claude-design-handoff/RECIPE.md) |
| `design-pipeline` | decomposing a slow, flaky, or overloaded AI task into a tiered deterministic + LLM pipeline (Tier 0 code/math, Decisions API / Jev, Low/Medium/High models, refusals, caches, versioning seams, live probes, evals) |
| `design-prompt` | interactive walkthrough to design or rewrite an AI job prompt with the owner |
| `llm-inference-testing` | two-layer testing for AI jobs (mocked CI unit tests + live eval harness) |
| `bro` | explaining anything bottom-up in plain English so it lands in one read |
| `reframe` | stopping a negative iteration or oscillating fix loop by tracing git/PR history, mapping every competing goal, naming the conflated boundary, and waiting for alignment before editing |
| `reflect` | after a session, picking a durable fix (structure, types, lint, test, then a rule or skill) and waiting for approval |
| `go-deeper` | raising a task's standard of evidence before doing it, then waiting for the rewritten prompt to be accepted |
| `scope-and-ship` | taking a task from request to open PR in one run: scope it, define a testable "done", build and verify each unit, open the PR, and get its checks passing (never merges) |
| `architect` | choosing the structure of a change before writing it: trace what it touches, sketch two shapes, pick one, and hold the code to it |
| `in-your-own-words` | saying back what the user wants and why, before any work, so a misreading costs one message |
| `shop-talk` | how professionals in the field talk and think about what the user is describing: the terms, the framing, and expert guidance, for a question or thinking out loud |
| `human-copywriting` | writing or rewriting copy (posts, landing pages, emails, articles) so it reads like a person wrote it: structure before wording, facts locked, nothing invented |
| `prototype` | exploring a design as a few clearly different, clickable versions side by side, then narrowing in rounds until the user approves one; one agent, no fan-out |
| `mobile-design` | designing an iPhone or Android app: which parts stay native, which carry the brand, and which are worth making custom, decided per platform |

## Skills index in app repos

Consuming repos should keep a tiny **always-on** agent rule (one line per installed Blitz skill: when to read it). That nudges the agent to consider skills without loading every `SKILL.md` body each turn. Example lines: `recipes` — one-time setup (Grok Linear↔Slack, Grok↔Claude design handoff, Yarn monorepo, GCP/GKE, Railway, cloud-agent toolkit); `upgrades` — opt-in repo/build/CI upgrades (typecheck speed, Turbo caching, `tsgo`, parallel CI jobs); `implement-design` — `.design/handoff/updates/README.md` ledger, section folder, `.dc.html` boards, or UI that must match a spec (build from `boards/`; full-size design|build stitch, control audit, colour samples vs `previews/`); `shot` — the app's installed screenshot skill from `grok-cloud-agent-toolkit` (PR screenshots with a real address bar); `design-pipeline / design-prompt / llm-inference-testing` — AI pipelines, job prompts, models, guards, or evals; `visual-qa` — layout shift or a layout that breaks at a width; `state-map` — states, invariants, and transitions; `pipeline-map` — living AI pipeline docs, `globs:` ownership, Mermaid decision trees, `artifacts/` corpora, and CI diff-guard checks; `bro` — a bottom-up explanation; `prod-debug` — staging/prod error, screenshot, or entity-ID triage (logs first; Loki creds in org `infra` `/grafana`); `perf-triage` — staging/prod `< 5 min` latency, saturation, or SLO burn triage via Grafana Cloud RED/USE, Tempo exemplars, and Faro RUM; `perf-load-test` — staging `k6` open-model load/stress/soak testing and saturation knee-finding; `reframe` — stop a negative iteration or oscillating fix loop and redesign the conflated boundary; `reflect` — durable lessons after a session; `go-deeper` — raise the standard of evidence before doing the task; `scope-and-ship` — scope a task, build all of it, and get it to an open PR in one run; `architect` — choose the structure of a change before writing it; `in-your-own-words` — say back the goal and the guesses before starting; `shop-talk` — how professionals name and think about what the user is describing; `human-copywriting` — write or rewrite copy so it reads like a person wrote it; `prototype` — explore a design as clickable versions before anything is approved; `mobile-design` — choose native, branded, or custom parts for an iPhone or Android design.

## Recipes

One-time setup runbooks live under [recipes/](recipes/README.md). A recipe is a multi-tool flow or a stack setup. Unlike skills, you follow a recipe to stand a system up, then stop. The `recipes` skill only points agents at that index.

| Recipe | Use it when |
| --- | --- |
| [`grok-linear-slack-agent`](recipes/grok-linear-slack-agent/RECIPE.md) | Slack ↔ Grok ↔ Linear (relay Workers, ticket pipeline, Slack thread updates) |
| [`grok-claude-design-handoff`](recipes/grok-claude-design-handoff/RECIPE.md) | Claude Design → in-repo handoff folders → Grok `implement-design` |
| [`grok-cloud-agent-toolkit`](recipes/grok-cloud-agent-toolkit/RECIPE.md) | installing cloud-agent bootstrap, `verify`, seed/login, `shot`, DB guards, and a secrets wrapper into an app repo |
| [`yarn-monorepo-scaffold`](recipes/yarn-monorepo-scaffold/RECIPE.md) | creating a Yarn 4 workspace, then adding an app or a package |
| [`pnpm-monorepo-scaffold`](recipes/pnpm-monorepo-scaffold/RECIPE.md) | creating a pnpm 10 + Turborepo workspace, then adding an app or a package |
| [`pnpm-macos-app-scaffold`](recipes/pnpm-macos-app-scaffold/RECIPE.md) | setting up a pnpm workspace with a Swift macOS app and GitHub Actions checks, or migrating an existing one from npm |
| [`gcp-gke-infra`](recipes/gcp-gke-infra/RECIPE.md) | provisioning GCP Terraform, Cloud SQL, Memorystore, GKE, and the deploy workflow |
| [`railway-infra`](recipes/railway-infra/RECIPE.md) | Railway from GitHub, Infisical bootstrap (five vars only), private networking, and custom domains |
| [`pr-maps-guard`](recipes/pr-maps-guard/RECIPE.md) | keeping the feature map and state map current with one fast CI job; `/feature-map` and `/state-map` install it |
| [`pr-screenshots-guard`](recipes/pr-screenshots-guard/RECIPE.md) | failing a pull request whose screenshots have no title, no link for phones, or do not show; `/pull-request` installs it |
| [`grafana-logging`](recipes/grafana-logging/RECIPE.md) | Grafana Cloud OTLP structured logging (`packages/logger`, `AsyncLocalStorage` context, Infisical `GRAFANA_OTLP_*` secrets, read-only `logs` CLI) |
| [`grafana-observability`](recipes/grafana-observability/RECIPE.md) | Grafana Cloud performance observability composing on `grafana-logging` (OTel OTLP metrics/traces, Faro RUM, Terraform dashboards/SLOs/alerts, `k6` starter) |

## Upgrades

Opt-in runbooks for improving or migrating existing repo, build, compiler, caching, and CI infrastructure live under [upgrades/](upgrades/README.md). The `upgrades` skill points agents at that index.

| Upgrade | Use it when |
| --- | --- |
| [`ts-typecheck-ci`](upgrades/ts-typecheck-ci/UPGRADE.md) | speeding up TypeScript monorepo typechecks & CI builds (deduped `tsc`/build passes, `.turbo/cache`, opt-in `tsgo`, Project References, parallel CI jobs) |

## Add a skill

Create `skills/<skill-name>/SKILL.md`:

```markdown
---
name: skill-name
description: What it does and when to use it.
---

# Skill name

Steps the agent should follow.
```

## Add a command

Commands are not shipped yet, so this repo has no `commands/` folder. A command is a `/` action, and the command name is the slash name. To add one, create the folder and `commands/<command-name>.md`:

```markdown
---
name: command-name
description: What the command does.
---

# Command name

Steps to run when the user invokes /command-name.
```

Restart Cursor or reload plugins after adding a skill or command if it does not show up.

## Tests

Skill scripts use Node's test runner (no package.json in this plugin):

```bash
node --test $(find skills recipes upgrades .github/scripts -name '*.test.mjs')
```
