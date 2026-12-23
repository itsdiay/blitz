# Recipe: pnpm monorepo scaffold

End-to-end setup for a **pnpm 10 + Turborepo workspace**: one repo root, deployable apps in `apps/*`, shared libraries in `packages/*`. Use it to create the monorepo, then to add the next app or package. Deploy that repo on [Railway](../railway-infra/RECIPE.md) or [GCP/GKE](../gcp-gke-infra/RECIPE.md). Cloud-agent tooling for the same repo is [grok-cloud-agent-toolkit](../grok-cloud-agent-toolkit/RECIPE.md).

```text
pnpm-workspace.yaml + turbo.json + biome.json
        │ apps/*, packages/*
        ▼
apps/<app>/          packages/<name>/
  env + Infisical      no process.env
  Dockerfile           workspace:*
        │
        ▼
pnpm install --frozen-lockfile · pnpm-lock.yaml committed
```

## What it sets up

1. **Repo root** with `pnpm-workspace.yaml`, `package.json` (`packageManager: "pnpm@10.6.5"`), `.nvmrc`, `tsconfig.base.json`, `turbo.json`, `biome.json`, `docker-compose.yml`, `.github/workflows/ci.yml`, `.github/scripts/ci-gate.mjs`, `AGENTS.md`, and `README.md`.
2. **Apps** under `apps/<name>` (e.g. `apps/api`, `apps/web`) wired with `workspace:*` dependencies, `src/env.ts`, `Dockerfile`, `start.sh`/`migrate.sh`, and `.env.local.example`.
3. **Shared packages** under `packages/<name>` (e.g. `packages/contracts`, `packages/db`) exporting from `src/index.ts` → `dist/`, with zero `process.env` reads.
4. **Checks** (`pnpm verify`: Biome lint, Turbo `typecheck`, Turbo `test`) and the CI gate script. Production deploy stays in the infra recipe, not in the check workflow.

This file is the runbook. The step files keep the checklists:

| Step | File |
| --- | --- |
| Root | [scaffold-monorepo/SKILL.md](scaffold-monorepo/SKILL.md) |
| Root file list | [scaffold-monorepo/references/root-files.md](scaffold-monorepo/references/root-files.md) |
| Workspace contract | [scaffold-monorepo/references/pnpm-workspaces.md](scaffold-monorepo/references/pnpm-workspaces.md) |
| App | [add-app/SKILL.md](add-app/SKILL.md) |
| Package | [add-package/SKILL.md](add-package/SKILL.md) |

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/ci-gate.mjs`](templates/ci-gate.mjs) | Copy to `.github/scripts/ci-gate.mjs` for the CI gate job |

## Prerequisites

- Node 22+ and Corepack (`COREPACK_ENABLE_DOWNLOAD_PROMPT=0` in non-interactive shells).
- An npm scope string for the repo (`@<scope>/<name>`). Do not invent a second scope.
- Owner approval before creating Infisical projects or applying live infra.

## Secrets and where they live (names only)

Never print values. Never commit `.env.local`, Infisical client secrets, or live credentials.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| App secrets (`DATABASE_URL`, `REDIS_URL`, and the rest of the stage) | Infisical, per app project | `scripts/infisical-dev.sh` locally; `start.sh` in a container |
| `<APP>_INFISICAL_CLIENT_ID` / `<APP>_INFISICAL_CLIENT_SECRET` / `<APP>_INFISICAL_SITE_URL` | Cloud-agent environment only | Universal-auth when there is no TTY |
| `apps/<name>/.env.local` | Gitignored, laptop only | Local dev overrides |

`<APP>` is the git repo name in `SCREAMING_SNAKE_CASE`.

## Ordered steps

### A. Create the monorepo root

Follow [scaffold-monorepo/SKILL.md](scaffold-monorepo/SKILL.md).

1. Create the root files listed in [scaffold-monorepo/references/root-files.md](scaffold-monorepo/references/root-files.md): `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `.gitignore`, `tsconfig.base.json`, `turbo.json`, `biome.json`, `docker-compose.yml`, `scripts/infisical-dev.sh`, `.github/workflows/ci.yml`, `.github/scripts/ci-gate.mjs`, `AGENTS.md`, `README.md`.
2. Pin `packageManager` to `pnpm@10.6.5`, `engines.node` to `>=22.13`, and `NodeNext` in `tsconfig.base.json`.
3. Enable Corepack and run `pnpm install` at the repo root. Commit `pnpm-lock.yaml`.
4. Copy [`templates/ci-gate.mjs`](templates/ci-gate.mjs) to `.github/scripts/ci-gate.mjs`.

Packages never read `process.env`. The rule is [packages-no-process-env](../../rules/packages-no-process-env.mdc).

### B. Add an app

Follow [add-app/SKILL.md](add-app/SKILL.md).

1. Create `apps/<name>/` (`package.json`, `tsconfig.json`, `.env.local.example`, `Dockerfile`, `src/env.ts`, and `start.sh`/`migrate.sh` for services with Infisical bootstrap).
2. Keep `apps/<name>/.env.local` gitignored; commit only `.env.local.example` with non-secret placeholder keys.
3. Set `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`. Depend on shared libraries with `"workspace:*"`.
4. Add root scripts (`dev:<name>`). Give the app `build`, `typecheck`, and `test` scripts so Turbo and CI run them.
5. Write or update `.agents/rules/local-dev.md` with `alwaysApply: true`.
6. Copy `pnpm-lock.yaml`, `pnpm-workspace.yaml`, and every workspace `package.json` into every Dockerfile before `pnpm install --frozen-lockfile`.
7. Run `pnpm install` at the repo root.

### C. Add a package

Follow [add-package/SKILL.md](add-package/SKILL.md).

1. Create `packages/<name>/` (`package.json`, `tsconfig.json`, `src/index.ts`).
2. Export from `src/index.ts`; point `types` at `src/index.ts` and runtime `main`/`exports.import` at `dist/index.js`.
3. Depend from consuming apps with `"@<scope>/<name>": "workspace:*"`.
4. Add `COPY packages/<name>/package.json ./packages/<name>/` to every Dockerfile that installs workspaces before `pnpm install --frozen-lockfile`.
5. Ensure `packages/<name>` has zero `process.env` reads. Pass config or connection strings in from the app.
6. Run `pnpm install` at the repo root.

## How to verify it works

- [ ] `pnpm-workspace.yaml` lists `apps/*` and `packages/*`, `package.json` sets `"packageManager": "pnpm@10.6.5"`, and `pnpm-lock.yaml` is committed.
- [ ] `pnpm install --frozen-lockfile` succeeds cleanly.
- [ ] `pnpm verify` (Biome lint, Turbo `typecheck`, Turbo `test`) exits 0.
- [ ] `apps/<name>` and `packages/<name>` use `@<scope>/…`. Workspace deps use `workspace:*`.
- [ ] `rg 'process\.env' packages/` finds no runtime reads.
- [ ] `apps/<name>/.env.local` is gitignored; `.env.local.example` contains placeholder keys only.
- [ ] `.agents/rules/local-dev.md` states how to run the app and names secrets, not values.
- [ ] Every Dockerfile that installs workspaces copies `pnpm-lock.yaml`, `pnpm-workspace.yaml`, and all workspace `package.json` manifests before `pnpm install --frozen-lockfile`.
- [ ] The CI workflow runs `pnpm install --frozen-lockfile` and `pnpm verify` (no deploy job).

## How to undo it

1. An app or package that was never shipped: delete `apps/<name>` or `packages/<name>`, the root script entries, and the Dockerfile `COPY` lines. Run `pnpm install` and commit `pnpm-lock.yaml`.
2. A root that was never pushed: delete the working tree.
3. Do not delete `pnpm-lock.yaml` in a shared repo; update it with `pnpm install` after removing a workspace.
