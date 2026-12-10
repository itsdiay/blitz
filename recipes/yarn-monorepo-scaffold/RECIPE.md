# Recipe: Yarn monorepo scaffold

End-to-end setup for a **Yarn 4 workspace**: one repo root, deployable apps in `apps/*`, shared libraries in `packages/*`. Use it to create the monorepo, then to add the next app or package. Deploy that repo on [GCP/GKE](../gcp-gke-infra/RECIPE.md) or [Railway](../railway-infra/RECIPE.md). Cloud-agent tooling for the same repo is [grok-cloud-agent-toolkit](../grok-cloud-agent-toolkit/RECIPE.md).

```text
canonical root (or the target repo's own root)
        │ copy package.json, yarn, tsconfig, CI
        ▼
apps/<app>/          packages/<name>/
  env + Infisical      no process.env
  Dockerfile           workspace:*
        │
        ▼
yarn install · yarn.lock committed
```

## What it sets up

1. **Repo root** copied from the canonical reference repo (or from the target when it already has a scope and layout). Do not design a new workspace.
2. **First app** under `apps/<name>` by copying the closest sibling (or one app from the canonical tree when this repo has none).
3. **First shared package** under `packages/<name>` by copying `packages/logger` when this repo has no package yet.
4. **Checks** (typecheck, lint, test) and the CI gate script. Production deploy stays in the infra recipe, not in the check workflow.

This file is the runbook. The step files keep the checklists:

| Step | File |
| --- | --- |
| Root | [scaffold-monorepo/SKILL.md](scaffold-monorepo/SKILL.md) |
| Root file list | [scaffold-monorepo/references/root-files.md](scaffold-monorepo/references/root-files.md) |
| Workspace contract | [scaffold-monorepo/references/yarn-workspaces.md](scaffold-monorepo/references/yarn-workspaces.md) |
| App | [add-app/SKILL.md](add-app/SKILL.md) |
| App checklist | [add-app/references/app-checklist.md](add-app/references/app-checklist.md) |
| Env files | [add-app/references/env-files.md](add-app/references/env-files.md) |
| Infisical inject | [add-app/references/infisical.md](add-app/references/infisical.md) |
| Dockerfile stages | [add-app/references/docker.md](add-app/references/docker.md) |
| Biome | [add-app/references/biome.md](add-app/references/biome.md) |
| Pull-request checks | [add-app/references/ci-checks.md](add-app/references/ci-checks.md) |
| Package | [add-package/SKILL.md](add-package/SKILL.md) |
| Package checklist | [add-package/references/package-checklist.md](add-package/references/package-checklist.md) |

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/ci-gate.mjs`](templates/ci-gate.mjs) | Copy to `.github/scripts/ci-gate.mjs` when the canonical workflow is not already in the tree |

## Prerequisites

- Node 20+ and Corepack (the copied root pins Yarn and the Node version).
- A source tree to copy: the canonical reference repo, or this repo when it already has `apps/` and `packages/`.
- An npm scope string taken from that tree (`@<scope>/<name>`). Do not invent a second scope.
- Owner approval before creating Infisical projects or committing a new repo.

## Secrets and where they live (names only)

Never print values. Never commit `.env.local`, Infisical client secrets, or a real `workspaceId` into a rule file.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| App secrets (`DATABASE_URL`, and the rest of the stage) | Infisical, per app project | `scripts/infisical-dev.sh` locally; `start.sh` in a pod or container |
| `<APP>_INFISICAL_CLIENT_ID` / `<APP>_INFISICAL_CLIENT_SECRET` / `<APP>_INFISICAL_SITE_URL` | Cloud-agent environment only | Universal-auth when there is no TTY |
| `apps/<name>/.env.local` | Gitignored, laptop only | Overrides applied after the stage file |

`<APP>` is the git repo name in `SCREAMING_SNAKE_CASE`. Flags and overlay order: [add-app/references/infisical.md](add-app/references/infisical.md).

## Ordered steps

### A. Create the monorepo root

Follow [scaffold-monorepo/SKILL.md](scaffold-monorepo/SKILL.md).

1. Copy the root files in [scaffold-monorepo/references/root-files.md](scaffold-monorepo/references/root-files.md): `package.json`, `.nvmrc`, `.yarnrc.yml`, `tsconfig.base.json`, `docker-compose.yml`, `.github/workflows/ci.yml`, `AGENTS.md`, `README.md`.
2. Leave the hard settings those files already have: `packageManager` `yarn@4.9.1`, workspaces `apps/*` and `packages/*`, `engines.node` `>=20`, `.nvmrc` `24.2`, `nodeLinker: node-modules`, `NodeNext` in `tsconfig.base.json`.
3. `corepack enable`, then `yarn` at the repo root. Commit `yarn.lock`.
4. Copy `.github/scripts/ci-gate.mjs` from the source checkout, or from [`templates/ci-gate.mjs`](templates/ci-gate.mjs). Check commands: [add-app/references/ci-checks.md](add-app/references/ci-checks.md).

Packages never read `process.env`. The rule is [packages-no-process-env](../../rules/packages-no-process-env.mdc).

### B. Add an app

Follow [add-app/SKILL.md](add-app/SKILL.md). Copy the closest sibling. If this repo has no app yet, copy one app from the canonical tree, not that repo's full app list. Keep this repo's scope.

1. Copy `apps/<sibling>/` into `apps/<name>/` (package.json, tsconfig, env examples, `.infisical.json`, Dockerfile, `src/env.ts`, start and migrate scripts). Wire `dev` through `scripts/infisical-dev.sh`. Pod start stays `start.sh`.
2. Commit `apps/<name>/.env.local.example` (override keys only). Keep `apps/<name>/.env.local` gitignored.
3. Set `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`. Depend on shared libraries with `"workspace:*"`.
4. Add root scripts (`dev:<name>`, and the `build` / `typecheck` / `env:check` entries). Give the app `typecheck` and `test` so Checks run them. Add the app glob to `biome.json`.
5. Write `.cursor/rules/local-dev.mdc` with `alwaysApply: true` ([repo-rules](../../rules/repo-rules.mdc)).
6. Add `COPY apps/<name>/package.json ./apps/<name>/` to every Dockerfile that copies workspace manifests before `yarn install`.
7. `yarn` at the repo root.

### C. Add a package

Follow [add-package/SKILL.md](add-package/SKILL.md). Copy a sibling package. If this repo has none, copy `packages/logger` only.

1. Copy `package.json` and `tsconfig.json` to `packages/<name>/`.
2. Export from `packages/<name>/src/index.ts`. Types point at `src`. Runtime points at `dist`.
3. Add `paths` in `tsconfig.base.json`.
4. Depend from the app with `"@<scope>/<name>": "workspace:*"`.
5. Add the Docker `COPY packages/<name>/package.json` line to every install stage.
6. Add the package to the root `test` / `build` script (and `scripts/ensure-workspace-dists.mjs` when the repo has it).
7. `yarn` at the repo root.

Persistence goes through a type the package defines and the app implements. The package does not open Prisma, `pg`, or raw SQL. Checklist: [add-package/references/package-checklist.md](add-package/references/package-checklist.md).

## How to verify it works

- [ ] `package.json` `workspaces` is `apps/*` and `packages/*`, `packageManager` is `yarn@4.9.1`, and `yarn.lock` is committed.
- [ ] `corepack enable && yarn` at the root succeeds with `--immutable` on a second run.
- [ ] `apps/<name>` and `packages/<name>` use `@<scope>/…`. App dependencies on packages are `workspace:*`.
- [ ] `rg 'process\.env' packages/` finds no runtime reads.
- [ ] `apps/<name>/.env.local` is gitignored. The example file has keys only.
- [ ] `.cursor/rules/local-dev.mdc` states how to run the app and names secrets, not values.
- [ ] The check workflow runs the app's `typecheck` and `test`. Deploy jobs are not in that workflow.
- [ ] Every Dockerfile that installs workspaces copies the new app and package `package.json` before `yarn install`.

## How to undo it

1. An app or package that was never shipped: delete `apps/<name>` or `packages/<name>`, the root script entries, the Biome include, the `tsconfig` path, and the Dockerfile `COPY` lines. Run `yarn` and commit the lockfile.
2. A root that was copied and never pushed: delete the working tree.
3. Do not delete `yarn.lock` in a repo other people already install from. Update it with `yarn` after the remove.
