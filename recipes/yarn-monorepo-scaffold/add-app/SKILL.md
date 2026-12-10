---
name: add-app
description: "Adds a deployable app under apps by copying an existing app. Part of yarn-monorepo-scaffold. Use when adding a service or UI to the Yarn monorepo."
---

# Add an app

This is the app step of [yarn-monorepo-scaffold](../RECIPE.md). It is not a loaded Blitz skill. The workspace contract it follows is [scaffold-monorepo](../scaffold-monorepo/SKILL.md).

Copy a sibling app from the repo you are in. Do not invent a new app layout.

If this repo has no app yet, the canonical source is the canonical reference repo: copy one app (`apps/<app>/`), not that repo's full app list. Keep this repo's npm scope (`@<scope>/<name>`).

Pick the closest sibling (an API server, a web app, or a worker) and copy its files. The file list is in [references/app-checklist.md](references/app-checklist.md). Local and pod Infisical injection is [references/infisical.md](references/infisical.md). Copy those scripts. Do not write a new injector.

## Order

1. Copy `apps/<sibling>/` structure into `apps/<name>/` (package.json, tsconfig, env examples, `.infisical.json`, Dockerfile, `src/env.ts`, start and migrate scripts). Wire `dev` through `scripts/infisical-dev.sh` the way the sibling does. Pod start stays `start.sh`. See [references/infisical.md](references/infisical.md).
2. Add gitignored `apps/<name>/.env.local`. Commit `apps/<name>/.env.local.example` with the override keys only (no secrets). The existing inject path applies `.env.local` after the stage file. Keys it sets win. See [references/env-files.md](references/env-files.md) and [references/infisical.md](references/infisical.md).
3. Set `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`.
4. Depend on shared libraries with `"@<scope>/<pkg>": "workspace:*"`.
5. Add root `package.json` scripts: `dev:<name>`, `build` / `typecheck` / `env:check` entries. Give the app `typecheck` and `test` scripts so the check workflow runs them. Add the app glob to the root `biome.json` `files.includes` allowlist. See [references/biome.md](references/biome.md) and [references/ci-checks.md](references/ci-checks.md).
6. Write or update `.cursor/rules/local-dev.mdc` with `alwaysApply: true` (path: [repo-rules](../../../rules/repo-rules.mdc). State how to run this app locally. The statements are in [references/infisical.md](references/infisical.md) and [references/env-files.md](references/env-files.md). Copy that inject behavior. Do not invent a second injector.
7. Add `COPY apps/<name>/package.json ./apps/<name>/` to every Dockerfile that copies workspace package.json files before `yarn install`. Stages and what stays out of the image: [references/docker.md](references/docker.md).
8. Run `yarn` at the repo root.

## Rules to follow, not rewrite

Follow the workspace contract in this plugin. If the repo you are editing already has its own, follow that file and do not add a second one.

- Env files: [references/env-files.md](references/env-files.md)
- Yarn workspaces, section "Checklist: new `apps/<name>`": [../scaffold-monorepo/references/yarn-workspaces.md](../scaffold-monorepo/references/yarn-workspaces.md)

Packages still must not read `process.env`. The rule is [packages-no-process-env](../../../rules/packages-no-process-env.mdc). The app reads env in `src/env.ts` and passes config in.

## Sources

One app in the canonical source, as path shapes:

- `apps/<app>/package.json`
- `apps/<app>/tsconfig.json`
- `apps/<app>/.infisical.json`
- `apps/<app>/.env.dev.example` (and the other `*.example` stage files that app already ships)
- `apps/<app>/.env.local.example` (override keys only; the live `.env.local` stays gitignored)
- `apps/<app>/Dockerfile`. Stages and workspace COPY: [references/docker.md](references/docker.md).
- Root `biome.json` and `yarn lint:errors`: [references/biome.md](references/biome.md).
- `.github/workflows/ci.yml` (typecheck, lint, test): [references/ci-checks.md](references/ci-checks.md).
- `apps/<app>/src/env.ts`
- Infisical inject: `scripts/infisical-dev.sh`, `scripts/strip-empty-env.sh`, `apps/<app>/start.sh`, `apps/<app>/migrate.sh`. Detail: [references/infisical.md](references/infisical.md).
- Repo `.cursor/rules/local-dev.mdc` for local dev (`alwaysApply: true`). Required statements: [references/infisical.md](references/infisical.md) and [references/env-files.md](references/env-files.md). Path: [repo-rules](../../../rules/repo-rules.mdc).
