# Enforcement

Install these on **Initial** only. Scoped and Full runs reuse them. Copy the files in [templates/](templates/) directly into the target app repo — they are pure Node with zero external dependencies.

Do not add a path-filtered workflow as a required check on branch protection (GitHub treats skipped required checks as failures). The job must still **fail** when drift exists, with an error that names the changed file(s) and the exact pipeline doc to update.

## Scripts

Copy into the app:

| Template | App path |
| --- | --- |
| `templates/lib/pipeline-map.mjs` | `scripts/lib/pipeline-map.mjs` |
| `templates/check-pipeline-map.mjs` | `scripts/check-pipeline-map.mjs` |
| `templates/lib/pipeline-map.test.mjs` | `scripts/lib/pipeline-map.test.mjs` *(optional; uses `node:test`, adapt to Vitest if the repo runs `vitest`)* |

In `package.json`, add `pipeline-map:check` and wire it into `verify`:

```json
"pipeline-map:check": "node scripts/check-pipeline-map.mjs",
"verify": "... && pnpm pipeline-map:check && ..."
```

Use `yarn` instead of `pnpm` if the repo uses Yarn. Do not introduce a second package manager.

### What `check-pipeline-map.mjs` validates

1. **Structural check (default mode, no git diff required):**
   - `.agents/skills/pipeline-map/references/pipelines/README.md` exists and references every discovered `<pipeline-id>`.
   - Every `<pipeline-id>/README.md` has valid YAML frontmatter with `pipeline_id` matching the folder name, non-empty `version`, `status` in `production | dark-launch | design | deprecated`, and non-empty `globs`.
   - Every glob in `globs` matches **at least one real file** in the repo (catches stale or typoed ownership patterns).
   - All 5 required headings exist: `## Purpose & Scope`, `## Decision Tree`, `## Models & Tiers`, `## Inputs & Outputs`, `## Artifacts & Evals`.
   - `## Decision Tree` contains a fenced ` ```mermaid ` diagram.
2. **Diff guard (`--diff --base <sha> --head <sha>`):**
   - Lists changed files via `git diff --name-only <base> <head>`.
   - Automatically ignores `*.test.*`, `*.spec.*`, `__tests__/**`, and `__evals__/**`.
   - For each pipeline doc, if **any** remaining changed file matches one of its `globs:`, asserts that `<pipeline-id>/README.md` is also in the changed files.
   - Fails loudly with `::error::` (when `GITHUB_ACTIONS=true`) naming the touched pipeline, the changed files, and the exact README path to update.

## CI workflow

Copy `templates/ci.yml` to `.github/workflows/pipeline-map.yml` — or fold the `node scripts/check-pipeline-map.mjs --diff --base "$BASE_SHA" --head "$HEAD_SHA"` step into an existing path-filtered `pr-maps-guard.yml` job so there is only one maps row on PRs. That job ([recipe](../../../recipes/pr-maps-guard/RECIPE.md)) downloads only the maps and scripts, so add the folders in your `globs:` to its `sparse-checkout`, and pass `--base HEAD^1 --head HEAD`.

Key properties:

- **Zero package install:** plain `node` with `actions/checkout@v4` (`fetch-depth: 0` so `git diff "$BASE_SHA" "$HEAD_SHA"` always works).
- **Path-filtered `on.pull_request.paths`:** include your AI pipeline source roots (e.g., `packages/ai/src/**`) and `.agents/skills/pipeline-map/**`.
- **`concurrency` + `timeout-minutes: 5`**, `permissions: { contents: read, pull-requests: read }`.
- **Self-teaching errors:** prefix with `::error::` when `GITHUB_ACTIONS=true`, print the exact touched files and README path.
- **PR-body reminder (warning only):** emit `::warning::` when `.agents/skills/pipeline-map/` changed and the PR body lacks `## Pipeline map`.

## PR template

If `.github/PULL_REQUEST_TEMPLATE.md` (or `pull_request_template.md`) exists, append the HTML comment from `templates/pull_request_template.md`. Keep it inside an HTML comment so non-pipeline PRs stay clean.

## `AGENTS.md` pointer and rule-enforcement row

1. Add a navigation bullet pointing to `.agents/skills/pipeline-map/references/pipelines/README.md` (`pipeline-map:check`).
2. Add a rule row stating that any AI pipeline logic change (matched by `globs:` frontmatter) must update its pipeline `README.md` in the same PR, enforced by `scripts/check-pipeline-map.mjs --diff` in CI.
3. Add a one-line `pipeline-map` entry to the repo's skills index rule.

## What CI must not do

- No live LLM calls, API keys, OpenRouter tokens, or database connections.
- No failing on pure `*.test.*`, `*.spec.*`, `__tests__/**`, or `__evals__/**` edits.
- No adding the path-filtered workflow to required branch-protection checks.
- No shallow `actions/checkout` without `fetch-depth: 0` when running `--diff`.
