---
name: add-app
description: "Adds a deployable app under apps/ to a pnpm 10 + Turborepo monorepo. Part of pnpm-monorepo-scaffold. Use when adding an API service, worker, or web app."
---

# Add an app (pnpm)

This is the app step of [pnpm-monorepo-scaffold](../RECIPE.md). It is not a loaded Blitz skill. The workspace contract is [scaffold-monorepo](../scaffold-monorepo/SKILL.md).

Copy the closest sibling app in the repo (API server, worker, or Vite/React web app). Keep the repo's npm scope (`@<scope>/<name>`).

## Order

1. Create `apps/<name>/` with `package.json`, `tsconfig.json`, `src/env.ts`, `.env.local.example`, `Dockerfile`, and `start.sh`/`migrate.sh` (for backend services deployed with Infisical bootstrap).
2. Keep `apps/<name>/.env.local` gitignored. Commit only `.env.local.example` with non-secret placeholder keys.
3. Set `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`.
4. Depend on shared libraries with `"@<scope>/<pkg>": "workspace:*"`.
5. Give the app `dev`, `build`, `typecheck`, and `test` scripts so Turbo and CI run them. For Vite web apps, set `"build": "vite build"` (not `"tsc --noEmit && vite build"`) because `typecheck` is its own Turbo task. Add `dev:<name>` to the root `package.json`.
6. Write or update `.agents/rules/local-dev.md` with `alwaysApply: true` explaining how to run the app locally and naming env vars (no values).
7. Add `COPY apps/<name>/package.json apps/<name>/package.json` to every Dockerfile that copies workspace manifests before `pnpm install --frozen-lockfile`.
8. Run `pnpm install` at the repo root and commit `pnpm-lock.yaml`.

## Rules

- Apps validate environment variables in `apps/<name>/src/env.ts` and pass config into `packages/*`.
- Packages never read `process.env` ([packages-no-process-env](../../../rules/packages-no-process-env.mdc)).
- Services expose `/health` (and `/api/health`) and listen on `0.0.0.0` and `PORT`.
- Do not add `railway.json` or `railway.toml`; Railway uses `.railway/railway.ts` (see [railway-infra](../../railway-infra/RECIPE.md)).
