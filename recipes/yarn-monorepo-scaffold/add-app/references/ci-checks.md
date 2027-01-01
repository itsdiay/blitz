# Check workflow

Canonical source, named once: the canonical reference repo. The file is `.github/workflows/ci.yml`. Read that file in the repo. This is the pull-request check workflow. The GKE production deploy workflow is [gcp-gke-infra](../../../gcp-gke-infra/references/ci.md). Railway deploys follow [railway-infra](../../../railway-infra/RECIPE.md). Do not add deploy jobs here.

Copy [templates/ci-gate.mjs](../../templates/ci-gate.mjs) to `.github/scripts/ci-gate.mjs` when adding or updating Checks. Prefer the canonical repo's live `ci.yml` when it already has these minute-saving patterns.

## Trigger

```yaml
name: Checks

on:
  push:
    branches: [main, master]
    paths-ignore:
      # Only paths that never need Checks. Do not ignore paths that cover a
      # required check — a skipped required check fails branch protection.
      - "planning/scratch/**"
      - ".design/**"
  pull_request:
    paths-ignore:
      - "planning/scratch/**"
      - ".design/**"

concurrency:
  group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true

permissions:
  actions: read
  contents: read
  pull-requests: read
```

`paths-ignore` is optional and only for scratch/design trees when Checks are **not** required branch-protection checks. When Checks **are** required (or you want every PR to stay green without skipped-check warnings), keep the workflow firing on every PR and pass `CI_GATE_SKIP_PATHS` to `ci-gate` below instead.

## CI gate (skip docs/design-only diffs and redundant main-push reruns)

Skip heavy Checks when either:

- A `pull_request` (or `push` with `CI_GATE_BEFORE_SHA`) only changes files matching `CI_GATE_SKIP_PATHS` (for example `.design/**`, `planning/scratch/**`, and root/docs markdown), checking rename `previous_filename` entries and failing open on any API error or truncation.
- A push to `main`/`master` matches an associated merged PR that already passed the same workflow on the same git tree (squash/rebase happy path).

Heavy jobs must still **start** (do not put `if: skip` on the job) so required check names report success. Short-circuit inside each job when `needs.ci-gate.outputs.skip == 'true'`.

```yaml
jobs:
  ci-gate:
    name: CI gate
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    outputs:
      skip: ${{ steps.result.outputs.skip }}
      reason: ${{ steps.result.outputs.reason }}
    steps:
      - uses: actions/checkout@v4
        with:
          sparse-checkout: |
            .github/scripts/ci-gate.mjs
          sparse-checkout-cone-mode: false
      - name: Decide whether to skip heavy Checks
        id: result
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          CI_GATE_WORKFLOW: ci.yml
          CI_GATE_BASE_BRANCH: main
          CI_GATE_PR_NUMBER: ${{ github.event.pull_request.number }}
          CI_GATE_BEFORE_SHA: ${{ github.event.before }}
          CI_GATE_SKIP_PATHS: |
            .design/**
            planning/scratch/**
            docs/**/*.md
            README.md
            AGENTS.md
            CLAUDE.md
        run: node .github/scripts/ci-gate.mjs
```

Set `CI_GATE_WORKFLOW` to the Checks workflow filename. Set `CI_GATE_BASE_BRANCH` when the default branch is not `main`.

## Jobs

Fold tiny lint / compliance-style steps into the Typecheck job so you do not pay a separate 1-minute rounding bill per job. Keep thin alias jobs only while branch protection still requires the old names.

| Job id | `name` | Command |
| --- | --- | --- |
| `ci-gate` | CI gate | `node .github/scripts/ci-gate.mjs` (`CI_GATE_SKIP_PATHS` + main-push PR reuse) |
| `TypeChecks` | Typecheck | `yarn typecheck` + `yarn lint:errors` (+ any tiny always-on node checks) |
| `LintCheck` | Lint | alias only — `echo` success after Typecheck; delete once branch protection drops **Lint** |
| `Tests` | Test | `yarn test` |

Each heavy job: `needs: ci-gate`, `timeout-minutes: 20` (or lower when the job is always short), then every real step guarded with `if: needs.ci-gate.outputs.skip != 'true'`. First step when skipping:

```yaml
- name: Skip heavy job (CI gate)
  if: needs.ci-gate.outputs.skip == 'true'
  env:
    SKIP_REASON: ${{ needs.ci-gate.outputs.reason }}
  run: 'echo "Skipped by CI gate: ${SKIP_REASON}"'
```

Setup for a heavy job when not skipping: `actions/checkout@v4`, `corepack enable`, `actions/setup-node@v4` with `node-version-file: .nvmrc`, then an `actions/cache` of `node_modules`, `apps/*/node_modules`, `packages/*/node_modules`, and `.yarn/install-state.gz`. The cache key hashes `.nvmrc`, `yarn.lock`, and `patches/**`. Do not set `cache: yarn` on `setup-node`. A Yarn cache hit skips install and then fails because the Yarn cache directory was never created.

Install only misses the node_modules cache:

```yaml
- name: Install dependencies
  if: needs.ci-gate.outputs.skip != 'true' && steps.cache-node-modules.outputs.cache-hit != 'true'
  run: yarn install --immutable

- name: Check types
  if: needs.ci-gate.outputs.skip != 'true'
  run: yarn typecheck

- name: Lint
  if: needs.ci-gate.outputs.skip != 'true'
  run: yarn lint:errors

- name: Test
  if: needs.ci-gate.outputs.skip != 'true'
  run: yarn test
```

Lint alias (keep until required checks are updated):

```yaml
LintCheck:
  name: Lint
  needs: [ci-gate, TypeChecks]
  if: always() && needs.ci-gate.result == 'success' && needs.TypeChecks.result == 'success'
  runs-on: ubuntu-24.04
  timeout-minutes: 5
  steps:
    - run: echo "Lint ran inside Typecheck (or reused PR Checks)."
```

Root scripts those commands call:

- `typecheck`: `node scripts/ensure-workspace-dists.mjs && yarn workspaces foreach -A run typecheck`
- `lint:errors`: `biome lint --config-path ./biome.json --diagnostic-level=error apps packages`
- `test`: build the workspace packages the root script already builds, then `yarn workspaces foreach -A run test`

## Guard / body-reading workflows

Workflows triggered on `pull_request` `edited`:

- Drop `edited` unless a job actually reads the PR body.
- Put checks that read the body in a small workflow of their own, and run all of it on `edited`. Do not skip the job or a step there: the newest run for a commit is the one people see, so a skipped run hides a failed one.
- Always set `concurrency` with `cancel-in-progress: true` keyed on PR number or ref, and `timeout-minutes` on each job.

Path-filtered guard workflows must not be required branch-protection checks (a skipped required check fails the merge).

### Collapse guards into one job per domain

Avoid creating separate workflows/jobs for every sub-rule (duplicate runner boot, duplicate checkouts, 1-minute billing minimums, and noisy PR check lists). Use **one single-job workflow per domain**:

- **1 UI & design guard** (`.github/workflows/ui-design-guard.yml`, template: [`ui-design-guard.yml`](../../../grok-claude-design-handoff/templates/ui-design-guard.yml)) combining screenshot and design-fidelity PR-body checks. In a repo without it, the [`pr-screenshots-guard`](../../../pr-screenshots-guard/RECIPE.md) checks screenshots alone.
- **1 Database guard** (`.github/workflows/database-guard.yml`, template: [`ci.yml`](../../../../skills/data-map/references/templates/ci.yml), guide: [`enforcement.md`](../../../../skills/data-map/references/enforcement.md)) combining schema SQL, immutability checksums, data-map coverage, PR-body checks, and optional conditional throwaway Postgres apply (`docker run ... -p 127.0.0.1:5433:5432`, never `services: postgres:`).
- **1 Maps guard** (`.github/workflows/pr-maps-guard.yml`, guide: [`pr-maps-guard`](../../../pr-maps-guard/RECIPE.md)) combining the feature map and state map checks.

Run guard scripts with plain `node` / `bash` (no package install) and keep their unit tests in the main CI workflow so PR-body checks finish in ~10s. Emit `::error::` annotations when `GITHUB_ACTIONS=true` so individual failing steps remain obvious on the PR, and have every failure message point directly to the repo's rule doc, how-to skill, and exact fix command so humans and agents know where to go without guessing.

## What a new app is included in

- A `typecheck` script and a `test` script on `apps/<name>/package.json`, copied from the sibling. `workspaces foreach` runs those scripts. An app without them is skipped and the check stays green.
- The root `biome.json` `files.includes` allowlist, or `yarn lint:errors` does not see the new files. See [biome.md](biome.md).
- Not a workflow `paths` list. There is not one on the always-on Checks jobs.
- Not the deploy workflow.

A protocol Forge job may already be in the same file. It runs only when the pull request touches `protocol/contracts/` (on a push to `main` it runs). Do not add `apps/<name>` to that job.

## Required checks (owner follow-up)

While alias jobs remain, branch protection can keep the old names. Preferred end state: require only the real jobs (for example **Typecheck**, **Test**, **Build**), then delete the alias jobs to unlock the fold savings (~1 billed minute per dropped parallel job per run).

## App B deviations

- Install always runs `yarn install --immutable`. The cache key does not hash `patches/**` and does not cache `.yarn/install-state.gz`.
- Typecheck sets `DATABASE_URL` and runs `prisma generate` in the job before `yarn typecheck`.
- Lint also runs `yarn workspace @<scope>/web lint:errors` because that app has its own Biome config.
- Test starts Postgres and Redis service containers and copies an env example before `yarn test`.
