---
name: scaffold-monorepo
description: "Scaffolds a pnpm 10 + Turborepo workspace monorepo with Biome and Vitest. Part of pnpm-monorepo-scaffold. Use when creating a repo with apps and shared packages."
---

# Scaffold a pnpm monorepo

This is the root step of [pnpm-monorepo-scaffold](../RECIPE.md). It is not a loaded Blitz skill.

The shape is one pnpm 10 workspace monorepo orchestrated by Turborepo. Deployable apps live in `apps/*`. Shared libraries live in `packages/*`.

Use one npm scope across the repo (`@<scope>/<name>`).

## Order

1. Create the root files listed in [references/root-files.md](references/root-files.md).
2. Enable Corepack (`COREPACK_ENABLE_DOWNLOAD_PROMPT=0` if non-interactive), run `pnpm install` at the repo root, and commit `pnpm-lock.yaml`.
3. Add apps with [add-app](../add-app/SKILL.md) and shared libraries with [add-package](../add-package/SKILL.md).
4. Follow the workspace contract in [references/pnpm-workspaces.md](references/pnpm-workspaces.md).

## Hard settings

- `packageManager`: `pnpm@10.6.5`
- `pnpm-workspace.yaml`: `apps/*` and `packages/*`
- `engines.node`: `>=22.13`
- `.nvmrc`: `22.15.1`
- `tsconfig.base.json`: `target`/`lib` `ES2023`, `module` and `moduleResolution` `NodeNext`, `strict: true`, `noUncheckedIndexedAccess: true`
- `turbo.json`: `build`, `typecheck`, and `test` all declare `"dependsOn": ["^build"]`
- App dependencies on sibling packages: `workspace:*`
- Packages do not read `process.env`. Apps own env files, `src/env.ts`, and `.infisical.json`.

## Root files

`package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `.gitignore`, `tsconfig.base.json`, `turbo.json`, `biome.json`, `docker-compose.yml`, `scripts/infisical-dev.sh`, `.github/workflows/ci.yml`, `.github/scripts/ci-gate.mjs`, `AGENTS.md`, `README.md`.
