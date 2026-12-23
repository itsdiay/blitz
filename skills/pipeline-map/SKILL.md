---
name: pipeline-map
description: >-
  Build or update a living Pipeline Map of the AI pipelines in the app you are
  working in (sibling of feature-map, data-map, and state-map): one folder per
  pipeline with YAML `globs:` ownership, a Mermaid decision-tree flowchart,
  Tier 0–4 model/step tables, inputs/outputs/invariants, design/eval `artifacts/`
  (such as 500-case corpora and failure casebooks), and CI diff-guard
  enforcement so pipeline logic changes cannot ship without updating the
  pipeline doc. Use for /pipeline-map, /pipeline-map init,
  /pipeline-map <pipeline-id>, or when adding/modifying tiered AI pipelines.
---

# Pipeline map

A Pipeline Map is a living, agent-friendly architectural reference for every tiered deterministic + LLM inference pipeline in the **app you are working in**: what it is for, how decisions branch, which models/tiers run at each step, what goes in and out, and where the source design/eval corpora live.

This skill ships in Blitz. It does **not** map Blitz. The map belongs in the target app repo, default:

`.agents/skills/pipeline-map/references/pipelines/`

`README.md` in that directory is the index. One folder per pipeline sits beside it (`<pipeline-id>/README.md` + `<pipeline-id>/artifacts/`). It sits next to `feature-map`, `data-map`, and `state-map`. If the repo already keeps a pipeline map somewhere else, update that map instead of starting a second one. Never write a Pipeline Map into this plugin repo. Do not copy this `SKILL.md` into the app if it would shadow Blitz.

## Modes

- **Initial.** `/pipeline-map init`, or `/pipeline-map` when no map exists yet. Inventory every tiered AI pipeline, create `references/pipelines/README.md` and one `<pipeline-id>/` folder per pipeline (doc + `artifacts/`), and install the lint/CI checks from [references/enforcement.md](references/enforcement.md).
- **Scoped.** `/pipeline-map <pipeline-id>` when adding or changing a single pipeline. Update only that pipeline's `README.md` (and `artifacts/` if design corpora or casebooks changed) and its index row in `references/pipelines/README.md` in the same PR.
- **Full.** `/pipeline-map` with no argument when a map already exists. Re-verify every pipeline doc's `globs:`, decision-tree Mermaid flowchart, model/tier table, and index row against the live code.

Reruns are idempotent: the same `<pipeline-id>` overwrites the same `<pipeline-id>/README.md`. Do not create `foo-2/README.md`.

## Folder layout

```text
.agents/skills/pipeline-map/references/pipelines/
├── README.md                          # Index table of all pipelines
└── <pipeline-id>/
    ├── README.md                      # In-depth explainer + required frontmatter & sections
    └── artifacts/                     # Design/eval corpora (e.g., 500-case catalog, failure casebooks)
        └── README.md
```

## Required YAML frontmatter (`<pipeline-id>/README.md`)

```yaml
---
pipeline_id: expression-builder
version: v1
status: production # production | dark-launch | design | deprecated
feature_flags:
  - expression_pipeline_v1
globs:
  - packages/ai/src/expressionPipeline/expressionBuilderV1.ts
  - packages/ai/src/expressionPipeline/staticData/**
---
```

- `pipeline_id` must match the folder name `<pipeline-id>`.
- `status` must be one of `production`, `dark-launch`, `design`, or `deprecated`.
- Every pattern in `globs` must match at least one real file in the repo (catches dead or typoed globs).
- Exclude `*.test.*`, `*.spec.*`, `__tests__/**`, and `__evals__/**` from diff-enforcement noise (the checker automatically skips test/eval files).

## Required sections (`<pipeline-id>/README.md`)

Every pipeline doc must include these exact `##` headings:

1. `## Purpose & Scope` — what problem the pipeline solves, its terminal outcomes, and where orchestration (e.g., LangGraph `StateGraph` / `interrupt()`) stops versus plain `async`/`await` inside.
2. `## Decision Tree` — must include a fenced ` ```mermaid ` flowchart depicting every branch, fast path, refusal gate, retry cap, and fallback.
3. `## Models & Tiers` — every Tier 0 deterministic module and every Tier 1–4 step ID (matching the pipeline registry), with default primary/backup models, thinking levels, token caps, timeouts, and latency/cost targets.
4. `## Inputs & Outputs` — input envelope, key intermediate IR/artifacts, terminal output schemas, non-negotiable safety invariants, and telemetry tags (`pipelineId`, `pipelineVersion`, `pipelineStepId`).
5. `## Artifacts & Evals` — links to `./artifacts/` corpora/casebooks and checked-in unit, fuzz, and live-eval suites.

## Artifacts contract (`<pipeline-id>/artifacts/`)

Store any source dataset, example corpus, or failure-mode casebook used to design or evaluate the pipeline inside `<pipeline-id>/artifacts/` rather than scattering them across scratch notes:

- Example: a 500-idea catalog broken down by domain (e.g., Mechanical/TA, Fundamental, Catalyst/Macro, Sentiment, Unsupported Feeds) plus an `artifacts/README.md` indexing it and linking to the checked-in eval suites.
- When a second pipeline reuses the same corpus (e.g., Lens/Judge reusing the Expression 500-idea catalog and adding verification expectations), link across to it rather than duplicating large tables.

## Enforcement & checks

Follow [references/enforcement.md](references/enforcement.md) to copy the zero-dependency checker and CI workflow from [references/templates/](references/templates/):

- `scripts/lib/pipeline-map.mjs` — frontmatter parser, glob matcher, structural validator, and diff guard.
- `scripts/check-pipeline-map.mjs` — CLI (`pnpm pipeline-map:check` / `yarn pipeline-map:check` and `--diff --base <sha> --head <sha>`).
- `.github/workflows/pipeline-map.yml` (or integrated into `pr-maps-guard.yml`) — fails CI whenever any non-test, non-`__evals__` file matching a pipeline's `globs:` changes without updating that pipeline's `README.md` in the same PR.

## Order

1. **Stop if this is Blitz.** If the current workspace is this plugin (no product app), stop.
2. **Find or create the map.** Default directory above. Never start a second map beside an existing one.
3. **Inventory pipelines & registries.** Inspect the repo's pipeline registry, step IDs, model ladder, feature flags, and runtime files. Do not invent steps or models you did not see in code.
4. **Place corpora in `artifacts/`.** Move or link any existing design catalogs, eval corpora, and failure casebooks into `<pipeline-id>/artifacts/` with an `artifacts/README.md`.
5. **Write `<pipeline-id>/README.md` and `README.md` index** matching the frontmatter and 5-heading contracts above.
6. **Install checks (Initial only).** Copy templates from [references/templates/](references/templates/), add the `pipeline-map:check` script to `package.json` / `verify`, wire the path-filtered CI workflow, add the PR-template comment, and add a pointer in `AGENTS.md` (details: [references/enforcement.md](references/enforcement.md)).
7. **Check.** Run `node scripts/check-pipeline-map.mjs` and `node scripts/check-pipeline-map.mjs --diff --base origin/main --head HEAD`.
8. **PR body.** When `.agents/skills/pipeline-map/**` changes, add `## Pipeline map` with a short summary and links to changed files.

## What not to do

- Do not leave dead/typoed entries in `globs:`.
- Do not omit the fenced `mermaid` flowchart under `## Decision Tree`.
- Do not require doc updates for pure `*.test.*`, `*.spec.*`, `__tests__/**`, or `__evals__/**` edits.
- Do not run live LLM calls, require API keys, or connect to a database in the pipeline-map check.
- Do not add a path-filtered workflow as a required branch-protection check (GitHub treats skipped required checks as failures).
