# Check workflow

Canonical source, named once: the canonical reference repo. The file is `.github/workflows/ci.yml`. Read that file in the repo. This is the pull-request check workflow. The production deploy workflow is [../../setup-infra/references/ci.md](../../setup-infra/references/ci.md). Do not add deploy jobs here.

## Trigger

```yaml
name: Checks

on:
  push:
    branches: [main, master]
  pull_request:

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read
  pull-requests: read
```

There is no `paths` filter. Typecheck, lint, and test run on every pull request and on every push to `main` or `master`.

## Jobs

| Job id | `name` | Command |
| --- | --- | --- |
| `TypeChecks` | Typecheck | `yarn typecheck` |
| `LintCheck` | Lint | `yarn lint:errors` |
| `Tests` | Test | `yarn test` |

Each job: `actions/checkout@v4`, `corepack enable`, `actions/setup-node@v4` with `node-version-file: .nvmrc`, then an `actions/cache` of `node_modules`, `apps/*/node_modules`, `packages/*/node_modules`, and `.yarn/install-state.gz`. The cache key hashes `.nvmrc`, `yarn.lock`, and `patches/**`. Do not set `cache: yarn` on `setup-node`. A Yarn cache hit skips install and then fails because the Yarn cache directory was never created.

Install only misses the node_modules cache:

```yaml
- name: Install dependencies
  if: steps.cache-node-modules.outputs.cache-hit != 'true'
  run: yarn install --immutable

- name: Check types
  run: yarn typecheck

- name: Lint
  run: yarn lint:errors

- name: Test
  run: yarn test
```

Put each command on its own job, matching the file. The install step is the one that is easy to drop when the cache step is copied without the `if`.

Root scripts those commands call:

- `typecheck`: `node scripts/ensure-workspace-dists.mjs && yarn workspaces foreach -A run typecheck`
- `lint:errors`: `biome lint --config-path ./biome.json --diagnostic-level=error apps packages`
- `test`: build the workspace packages the root script already builds, then `yarn workspaces foreach -A run test`

## What a new app is included in

- A `typecheck` script and a `test` script on `apps/<name>/package.json`, copied from the sibling. `workspaces foreach` runs those scripts. An app without them is skipped and the check stays green.
- The root `biome.json` `files.includes` allowlist, or `yarn lint:errors` does not see the new files. See [biome.md](biome.md).
- Not a workflow `paths` list. There is not one.
- Not the deploy workflow.

A protocol Forge job may already be in the same file. It runs only when the pull request touches `protocol/contracts/` (on a push to `main` it runs). Do not add `apps/<name>` to that job.

## App B deviations

- Install always runs `yarn install --immutable`. The cache key does not hash `patches/**` and does not cache `.yarn/install-state.gz`.
- Typecheck sets `DATABASE_URL` and runs `prisma generate` in the job before `yarn typecheck`.
- Lint also runs `yarn workspace @<scope>/web lint:errors` because that app has its own Biome config.
- Test starts Postgres and Redis service containers and copies an env example before `yarn test`.
