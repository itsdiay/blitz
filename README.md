# blitz

Personal Cursor plugin. This repo is the plugin. Cursor loads it from `~/.cursor/plugins/local/blitz`.

## Layout

```text
blitz/
├── .cursor-plugin/plugin.json
├── rules/*.mdc                       # principles every turn; other rules by glob or description
├── rules/technologies/**/*.mdc       # technology rules, by glob or description
├── skills/<skill-name>/SKILL.md
├── skills/<skill-name>/references/   # long notes the skill points at
└── recipes/<name>/RECIPE.md          # one-time setup runbooks + templates/
```

Cursor discovers rules and skills on its own. A rule applies on its own. A skill is a workflow the agent follows. The skill name is the slash name. Long reference notes sit next to the skill that uses them, one level deep. **Recipes** are one-time setup runbooks (not loaded every turn); see [recipes/README.md](recipes/README.md). Commands are not shipped yet.

The rules live in [rules/README.md](rules/README.md).

## Skills

| Skill | Use it when |
| --- | --- |
| `recipes` | setting something up once (Grok Linear↔Slack, Grok↔Claude design handoff, Grok GitHub read token, …); opens the recipes index |
| `agent-efficiency` | installing cloud-agent bootstrap, `verify`, seed/login, `shot`, DB guards, and a secrets wrapper into an app repo |
| `cloud-agent-env` | wiring `.cursor/environment.json` plus install/start scripts and snapshot notes |
| `verify` | installing a local typecheck/lint/test/build + PR-body gate so agents do not poll GitHub Actions |
| `seed-login` | installing one local user per role and `login --as <role>` |
| `shot` | installing headed-browser PR screenshots (real address bar, orphan `pr-screenshots` branch) |
| `db-safety` | refusing production DB writes; `db:readonly` for SELECT-only hosted queries |
| `secrets-exec` | one secrets-manager login per session (Infisical machine identity or dotenv) |
| `feature-map` | building or updating a Feature Map of the app you are working in |
| `data-map` | building or updating a Data Map of the app you are working in (sibling of the feature map) |
| `state-map` | states, invariants, and transitions next to the feature map and data map: one file per domain or feature area, related machines together, plus an index |
| `pull-request` | opening or updating a PR (title, plain opening summary, conditional Feature map / Database changes / State map / Evidence, inline screenshots on `pr-screenshots`) |
| `setup-local-dev` | getting an app repo running locally and writing `.cursor/rules/local-dev.mdc` |
| `settle-review` | settling a review |
| `scaffold-monorepo` | creating a Yarn 4 workspace monorepo |
| `add-app` | adding an app under `apps/` |
| `add-package` | adding a shared library under `packages/` |
| `product-events` | structured logging and Slack notifications for a business/product event |
| `web-perf-investigate` | investigating UI click/interaction lag with a DEV-only INP/LoAF stack and a before/after `perf:trace` harness |
| `visual-qa` | layout shift (slow network, cache off, mobile and desktop, including after clicks) and responsive breakage; evidence via `shot` / `pr-screenshots` |
| `implement-design` | a shared handoff folder update (`README.md` ledger, `prompt.md`, `boards/`, `shots.json`, `previews/`) into the existing React app (build from `boards/`; side-by-side vs `previews/`; pixel fidelity by default). Full designer↔Drive↔agent setup: [recipes/grok-claude-design-handoff](recipes/grok-claude-design-handoff/RECIPE.md) |
| `design-prompt` | interactive walkthrough to design or rewrite an AI job prompt with the owner |
| `llm-inference-testing` | two-layer testing for AI jobs (mocked CI unit tests + live eval harness) |
| `setup-infra` | provisioning Cloud SQL, Memorystore, or GKE |
| `bro` | explaining anything bottom-up in plain English so it lands in one read |
| `reflect` | after a session, picking a durable fix (structure, types, lint, test, then a rule or skill) and waiting for approval |
| `go-deeper` | raising a task's standard of evidence before doing it, then waiting for the rewritten prompt to be accepted |

## Skills index in app repos

Consuming repos should keep a tiny **always-on** Cursor rule (one line per installed Blitz skill: when to read it). That nudges the agent to consider skills without loading every `SKILL.md` body each turn. Example lines: `recipes` — one-time setup (Grok Linear↔Slack, Grok↔Claude design handoff, Grok GitHub read token); `implement-design` — handoff ledger `README.md`, update folder, `.dc.html` boards, or UI that must match a spec (build from `boards/`; side-by-side vs `previews/`); `shot` — PR screenshots with real address bar; `design-prompt` / `llm-inference-testing` — AI job prompts, models, guards, or evals; `visual-qa` — layout shift or a layout that breaks at a width; `state-map` — states, invariants, and transitions; `bro` — a bottom-up explanation; `reflect` — durable lessons after a session; `go-deeper` — raise the standard of evidence before doing the task.

## Recipes

One-time setup runbooks live under [recipes/](recipes/README.md). Unlike skills, you follow a recipe to stand a system up, then stop. The `recipes` skill only points agents at that index.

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
node --test $(find skills -name '*.test.mjs')
```
