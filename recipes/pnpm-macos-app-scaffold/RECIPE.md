# Recipe: pnpm macOS app scaffold

Set up a **pnpm 10 + Turborepo workspace with a Swift macOS app**, plus GitHub Actions checks for TypeScript and Swift. Use it for a new repository or to migrate an existing npm workspace while keeping its folder layout. For a web or server monorepo deployed to Railway or GCP, use [pnpm-monorepo-scaffold](../pnpm-monorepo-scaffold/RECIPE.md).

```text
pnpm-workspace.yaml + turbo.json
        │
        ├── TypeScript workspaces ── Ubuntu: CSS tokens, typecheck, test, build
        │
        └── macos-app/ (SwiftPM) ─── macOS: swift build, when native files change
```

## What it sets up

1. A pnpm 10 workspace with a pinned `packageManager` and a committed `pnpm-lock.yaml`.
2. Turborepo tasks that run in parallel and cache results.
3. `.github/workflows/ci.yml`, which runs on every pull request and every push to `main`.
4. A CSS token check for application stylesheets.
5. `.agents/rules/local-dev.md`, linked from `.cursor/rules/local-dev.mdc`.

## Templates

| Template | Destination in the app repo |
| --- | --- |
| [`templates/pnpm-workspace.yaml`](templates/pnpm-workspace.yaml) | `pnpm-workspace.yaml` |
| [`templates/turbo.json`](templates/turbo.json) | `turbo.json` |
| [`templates/ci.yml`](templates/ci.yml) | `.github/workflows/ci.yml` |
| [`templates/ci-gate.mjs`](templates/ci-gate.mjs) | `.github/scripts/ci-gate.mjs` |
| [`templates/macos-changes.mjs`](templates/macos-changes.mjs) | `.github/scripts/macos-changes.mjs` |
| [`templates/check-css.mjs`](templates/check-css.mjs) | `scripts/check-css.mjs` |
| [`templates/check-css-tokens.mjs`](templates/check-css-tokens.mjs) | `scripts/check-css-tokens.mjs` |
| [`templates/local-dev.md`](templates/local-dev.md) | `.agents/rules/local-dev.md` |

## Prerequisites

- Node.js 24+ and Corepack. Set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` in non-interactive shells.
- A Swift package in `macos-app/Package.swift`, or another native project with a build script.
- GitHub Actions enabled for the repository. The checks use only the built-in `GITHUB_TOKEN`.

## Ordered steps

### 1. Configure pnpm

On a feature branch, list every TypeScript workspace in `pnpm-workspace.yaml`. Keep existing directories when migrating. Remove the `workspaces` field from the root `package.json`.

Set the root package to `"private": true` and pin `"packageManager": "pnpm@10.33.4"`. Set `engines.node` to `>=24` and write `24` to `.nvmrc`, or preserve the newer Node version the app already requires.

In each workspace, declare every package it imports. pnpm does not expose undeclared workspace packages through hoisting. Use `"workspace:*"` for sibling packages.

If the repository has an npm lockfile, preserve its resolved versions:

```bash
corepack enable pnpm
pnpm import
git rm package-lock.json
```

Install dependencies and add Turborepo:

```bash
pnpm add -D -w turbo@^2
```

If pnpm reports ignored dependency build scripts, add only the required packages to `onlyBuiltDependencies` in `pnpm-workspace.yaml`, then run `pnpm install`. Commit `pnpm-lock.yaml`.

### 2. Configure tasks

Copy `templates/turbo.json` to the repository root. Add shared build inputs, such as `assets/**`, to `globalDependencies`. For each workspace that reads files outside its own directory, add those files to that task's `inputs` using `$TURBO_ROOT$/...`. Add any build outputs outside `dist/` to `outputs`.

Merge these scripts into the root `package.json`:

```json
{
  "scripts": {
    "build": "turbo run build",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "lint": "node scripts/check-css.mjs",
    "verify": "pnpm run lint && pnpm run typecheck && pnpm run test && pnpm run build"
  }
}
```

Keep any existing asset-generation step at the beginning of `build`. If the repository already has a linter, run it together with the CSS token check. Add `.turbo/` and `node_modules/` to `.gitignore`.

Copy both CSS scripts to `scripts/`. The check scans application CSS and HTML and excludes `.design/`, which contains design reference files.

### 3. Configure the macOS build

Create `scripts/build-macos.sh`, or keep the existing script. A minimal SwiftPM script is:

```bash
#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/macos-app"
swift build -c release
```

Update local build and install scripts, the README, and documentation to use `pnpm install --frozen-lockfile` and `pnpm run ...`. Search for remaining npm or Yarn commands:

```bash
git grep -n -E '\b(npm|npx|yarn)\b|package-lock\.json|yarn\.lock'
```

### 4. Install CI

Copy the workflow and the two CI scripts to the destinations listed above.

- If the default branch is not `main`, change `on.push.branches` and `CI_GATE_BASE_BRANCH`.
- Adjust `MACOS_PATHS` to include every file that affects the native build. The Ubuntu gate decides whether to start the macOS runner. If it cannot determine the changed files, it starts the macOS build.
- Adjust `CI_GATE_SKIP_PATHS` if tests read design files. Keep design fixtures out of the skip list when tests depend on them.
- Choose a macOS runner that supports the app's minimum macOS version and Swift version.
- Add any system packages required by the build to the TypeScript job before `pnpm run build`. For example, SVG rasterization with `rsvg-convert` requires the Ubuntu package `librsvg2-bin`.
- If the repository has Swift tests, add `swift test --package-path macos-app` to the macOS job.

The TypeScript job always reports a result, including when the gate skips heavy checks. The macOS job is skipped when no native files change, so do not make **macOS build** a required branch-protection check unless it is changed to run on every pull request.

If the app uses [grok-claude-design-handoff](../grok-claude-design-handoff/RECIPE.md), optionally copy its [design screenshots workflow](../grok-claude-design-handoff/templates/design-screenshots.yml) to `.github/workflows/design-screenshots.yml` and set `DEFAULT_THEME`. Its [UI and design guard](../grok-claude-design-handoff/templates/ui-design-guard.yml) is also optional and requires the guard scripts described in that recipe.

### 5. Document local development

Create `.agents/rules/local-dev.md` from the template, or update the existing file. Follow [repo rules](../../rules/repo-rules.mdc):

```bash
mkdir -p .agents/rules .cursor/rules
ln -s ../../.agents/rules/local-dev.md .cursor/rules/local-dev.mdc
```

## How to verify it works

- [ ] `pnpm install --frozen-lockfile` succeeds, and `pnpm-lock.yaml` is the only JavaScript lockfile.
- [ ] `pnpm run verify` passes, including type checking, tests, CSS tokens, and builds.
- [ ] Running `pnpm run build` again reports cached tasks, and deleting a build output and rerunning restores it.
- [ ] `bash scripts/build-macos.sh` succeeds on macOS.
- [ ] A pull request runs the **TypeScript** job. A change under `macos-app/` also runs **macOS build**.
- [ ] The build leaves tracked files unchanged.

## How to undo it

Revert the setup commits on a feature branch and open a pull request. To return to npm manually, restore the root `workspaces` field and npm scripts, run `npm install` to create `package-lock.json`, remove `pnpm-lock.yaml` and `pnpm-workspace.yaml`, and update or remove the CI workflow and local development rule.
