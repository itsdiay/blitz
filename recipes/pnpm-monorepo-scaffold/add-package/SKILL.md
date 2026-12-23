---
name: add-package
description: "Adds a shared library under packages/ to a pnpm 10 + Turborepo monorepo. Part of pnpm-monorepo-scaffold. Use when apps need a workspace library with injected config."
---

# Add a package (pnpm)

This is the package step of [pnpm-monorepo-scaffold](../RECIPE.md). It is not a loaded Blitz skill. The workspace contract is [scaffold-monorepo](../scaffold-monorepo/SKILL.md).

Copy a sibling package if one exists. Keep the repo's npm scope (`@<scope>/<name>`).

## Order

1. Create `packages/<name>/package.json` with `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`, `"main": "./dist/index.js"`, `"types": "./src/index.ts"`, and `"exports"` mapping `types` → `./src/index.ts` and `import` → `./dist/index.js`.
2. Create `packages/<name>/tsconfig.json` extending `../../tsconfig.base.json` with `"rootDir": "src"` and `"outDir": "dist"`.
3. Add `build`, `typecheck`, and `test` scripts.
4. Export the public API from `packages/<name>/src/index.ts`.
5. Depend from consuming apps with `"@<scope>/<name>": "workspace:*"`.
6. Add `COPY packages/<name>/package.json packages/<name>/package.json` to every Dockerfile that installs workspaces before `pnpm install --frozen-lockfile`.
7. Run `pnpm install` at the repo root and commit `pnpm-lock.yaml`.

## Rules

- Never read `process.env` inside `packages/<name>/` ([packages-no-process-env](../../../rules/packages-no-process-env.mdc)). Accept configuration and connection strings as function parameters.
- See [../scaffold-monorepo/references/pnpm-workspaces.md](../scaffold-monorepo/references/pnpm-workspaces.md).
