# pnpm workspaces

pnpm workspaces are declared in `pnpm-workspace.yaml` as `apps/*` and `packages/*`. Adding a workspace requires updating every Dockerfile that lists workspace manifests explicitly before `pnpm install --frozen-lockfile`.

## Layout

| Path | Role |
| --- | --- |
| `apps/<app>` | Deployable service or UI. Owns env validation (`src/env.ts`), migrations entrypoint, and runtime config. |
| `packages/<name>` | Shared library. Receives config/connection strings as parameters. Zero `process.env` reads. |

## Package boundaries

1. Never read `process.env` or `Deno.env` inside `packages/**`. Apps validate env in `src/env.ts` and pass values in.
2. Export types from `src/index.ts` and runtime code from `dist/index.js`.
3. Depend on sibling packages with `"workspace:*"` so pnpm links locally and locks cleanly.

## Why Docker copies every workspace manifest

`pnpm install --frozen-lockfile` verifies the entire monorepo lockfile. To keep dependency layers cached, every app Dockerfile copies the root manifests plus every `apps/*/package.json` and `packages/*/package.json` before running install:

```dockerfile
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/db/package.json packages/db/package.json
RUN corepack enable \
  && pnpm install --frozen-lockfile
```

Build only the target app and its transitive workspace dependencies using the ellipsis filter:

```dockerfile
RUN pnpm --filter @<scope>/<app>... build
```

## Checklist: new `packages/<name>`

1. Create `packages/<name>/package.json` (`"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`, `"main": "./dist/index.js"`, `"types": "./src/index.ts"`, `"exports"` mapping `types` → `./src/index.ts` and `import` → `./dist/index.js`).
2. Add `packages/<name>/tsconfig.json` extending `../../tsconfig.base.json`.
3. Add `build`, `typecheck`, and `test` scripts.
4. Reference from consuming apps with `"@<scope>/<name>": "workspace:*"`.
5. Add `COPY packages/<name>/package.json packages/<name>/package.json` to every Dockerfile before `pnpm install --frozen-lockfile`.
6. Run `pnpm install` at the repo root and commit `pnpm-lock.yaml`.
7. Verify `rg 'process\.env' packages/` returns zero runtime reads.

## Checklist: new `apps/<name>`

1. Create `apps/<name>/package.json` (`"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`, scripts `dev`, `build`, `typecheck`, `test`).
2. Add `apps/<name>/tsconfig.json` extending `../../tsconfig.base.json`.
3. Validate env in `apps/<name>/src/env.ts`; commit `apps/<name>/.env.local.example` (keys/placeholders only) and keep `.env.local` gitignored.
4. Add `apps/<name>/Dockerfile` (and `start.sh`/`migrate.sh` for services using Infisical bootstrap).
5. Add `COPY apps/<name>/package.json apps/<name>/package.json` to every Dockerfile before `pnpm install --frozen-lockfile`.
6. Add `dev:<name>` to root `package.json` and update `.agents/rules/local-dev.md`.
7. Run `pnpm install` at the repo root and commit `pnpm-lock.yaml`.
