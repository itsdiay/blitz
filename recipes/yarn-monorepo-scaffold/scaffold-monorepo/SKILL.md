---
name: scaffold-monorepo
description: "Scaffolds a Yarn 4 workspace monorepo by copying an existing root. Part of yarn-monorepo-scaffold. Use when creating a repo with apps and shared packages."
---

# Scaffold a monorepo

This is the root step of [yarn-monorepo-scaffold](../RECIPE.md). It is not a loaded Blitz skill.

Copy the root of the monorepo you are extending. For a new monorepo, the canonical source is the canonical reference repo root. If the target already has its own scope and layout, copy that root. Do not design a new workspace layout.

The shape is one Yarn 4 workspace monorepo. Deployable apps live in `apps/*`. Shared libraries live in `packages/*`. A non-Yarn tree that already sits beside the workspace is not a Yarn workspace. Do not add a workspace type that is not already in the tree you copy.

Keep the scope string from the tree you copy (`@<scope>/<name>`).

## Order

1. Copy the root files in [references/root-files.md](references/root-files.md).
2. Run `corepack enable`, then `yarn` at the repo root, and commit `yarn.lock`.
3. Add the first app with [add-app](../add-app/SKILL.md) and the first library with [add-package](../add-package/SKILL.md).
4. Follow the workspace contract below. Do not invent a second one.

## Contract

Follow the workspace contract in this plugin. If the repo you are editing already has its own, follow that file and do not add a second one.

- [references/yarn-workspaces.md](references/yarn-workspaces.md)
- [../add-app/references/env-files.md](../add-app/references/env-files.md)
- [packages-no-process-env](../../../rules/packages-no-process-env.mdc)

## Hard settings

These values are already in the files you copy. Leave them:

- `packageManager`: `yarn@4.9.1`
- `workspaces`: `apps/*` and `packages/*`
- `engines.node`: `>=20`
- `.nvmrc`: `24.2`
- `.yarnrc.yml`: `nodeLinker: node-modules`
- `tsconfig.base.json`: `module` and `moduleResolution` `NodeNext`, `paths` pointing at `packages/<name>/src/index.ts`
- App dependencies on sibling packages: `workspace:*`
- Packages do not read `process.env`. Apps own env files and `.infisical.json`.

## Sources

From the canonical source, or from the target repo when it already has a root: `package.json`, `.nvmrc`, `.yarnrc.yml`, `tsconfig.base.json`, `docker-compose.yml`, `.github/workflows/ci.yml`, `AGENTS.md`, `README.md`.
