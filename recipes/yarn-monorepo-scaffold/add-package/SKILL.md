---
name: add-package
description: "Adds a shared library under packages by copying an existing package. Part of yarn-monorepo-scaffold. Use when apps need a workspace library with injected config."
---

# Add a package

This is the package step of [yarn-monorepo-scaffold](../RECIPE.md). It is not a loaded Blitz skill. The workspace contract it follows is [scaffold-monorepo](../scaffold-monorepo/SKILL.md).

Copy a sibling package from the repo you are in. Do not design a new library layout.

If this repo has no package yet, the canonical source is the canonical reference repo: copy one plain TypeScript library, `packages/logger`. Do not copy that repo's full package list. Keep this repo's npm scope (`@<scope>/<name>`).

Full checklist: [references/package-checklist.md](references/package-checklist.md).

## Order

1. Copy `packages/logger/package.json` and `packages/logger/tsconfig.json` to `packages/<name>/`.
2. Export from `packages/<name>/src/index.ts`. Types point at `src`. Runtime points at `dist`.
3. Add `paths` in `tsconfig.base.json`.
4. Depend from the app with `"@<scope>/<name>": "workspace:*"`.
5. Add the Docker `COPY packages/<name>/package.json` line to every install stage.
6. Add the package to the root `test` / `build` script (and `scripts/ensure-workspace-dists.mjs` when the repo has it).
7. Run `yarn` at the repo root.

## Rules to follow, not rewrite

Follow the workspace contract in this plugin. If the repo you are editing already has its own, follow that file and do not add a second one.

- Yarn workspaces, section "Checklist: new `packages/<name>`": [../scaffold-monorepo/references/yarn-workspaces.md](../scaffold-monorepo/references/yarn-workspaces.md)
- Packages and `process.env`: [packages-no-process-env](../../../rules/packages-no-process-env.mdc)

## Sources

- `packages/logger/package.json`
- `packages/logger/tsconfig.json`
- `tsconfig.base.json`
- One app Dockerfile COPY block: `apps/<app>/Dockerfile` (the lines that copy `packages/*/package.json`)
