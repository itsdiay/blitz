# Package checklist

Copy `packages/logger` from the repo you are in. If this repo has no logger package, copy it from the canonical source named in the skill. Match that `package.json`.

## `packages/<name>/package.json`

```json
{
  "name": "@<scope>/<name>",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./src/index.ts",
  "exports": {
    ".": {
      "types": "./src/index.ts",
      "import": "./dist/index.js",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "../../node_modules/.bin/tsc -b --force",
    "typecheck": "../../node_modules/.bin/tsc --noEmit -p tsconfig.json",
    "test": "../../node_modules/.bin/vitest run --passWithNoTests"
  }
}
```

`<scope>` is this repo's npm scope. Do not invent a second scope. Do not point `types` or `exports.types` at `./dist/index.d.ts`. With `moduleResolution: "NodeNext"`, that sends Go to Definition into `dist/`.

A package that must not regen generated artifacts in CI is the exception an existing rule already names: root `yarn test` calls that package's special build script. Copy that only when you are copying that package.

## `packages/<name>/tsconfig.json`

Copy `packages/logger/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "composite": true,
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "declarationMap": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts"]
}
```

Source lives in `packages/<name>/src/`. Re-export the public API from `src/index.ts`.

## Wire the monorepo

`workspaces` already includes `packages/*`.

In `tsconfig.base.json` `paths` (copy the logger lines):

```json
"@<scope>/<name>": ["./packages/<name>/src/index.ts"],
"@<scope>/<name>/*": ["./packages/<name>/src/*"]
```

In the consuming app `package.json`:

```json
"@<scope>/<name>": "workspace:*"
```

Run `yarn` at the repo root so `yarn.lock` records the workspace.

## Config injection

Do not call `process.env` or `Deno.env` inside `packages/**`. Do not add `getXFromEnv()` helpers. Constructors and functions take config. A pure parser may accept `string | undefined`; the app passes the env string.

```typescript
export function createClient(config: { url: string }) {
  return { url: config.url }
}
```

Packages do not open Prisma, `pg`, or raw SQL. Persistence goes through a type the package defines and the app implements. That boundary is in [yarn workspaces](../../scaffold-monorepo/references/yarn-workspaces.md). Packages never read `process.env`: [packages-no-process-env](../../../../rules/packages-no-process-env.mdc).

Before merge, `rg 'process\.env' packages/` must be empty in runtime source.

## Docker

`yarn.lock` is monorepo-wide. Each app image copies every `packages/*/package.json` before `yarn install --immutable`, including packages that image does not import.

Add the COPY line to every install stage that lists workspace package.json files, in every `apps/<app>/Dockerfile`. After `COPY . .` in a build stage, also restore nested installs Yarn did not hoist, the way an existing Dockerfile in this repo already copies a package `node_modules` tree.

```dockerfile
COPY packages/<name>/package.json ./packages/<name>/
```

Place it with the other `packages/*/package.json` lines, before `RUN yarn install`.

```bash
rg 'COPY packages/.*/package.json' apps/*/Dockerfile
ls packages/*/package.json
```

Every `packages/*/package.json` directory must appear in each of those COPY lists.

## Root scripts and Vitest

Root `package.json` `test` and `build` call `yarn workspace @<scope>/<name> build` before `yarn workspaces foreach`. Add the new package to that list. If the repo has `scripts/ensure-workspace-dists.mjs`, add the package to `STEPS` in dependency order. `postinstall` runs that script when it exists. Docker deps stages set `SKIP_ENSURE_WORKSPACE_DISTS=1` when that script exists.

`exports.import` points at `dist/`. Vitest on a fresh tree fails with `Failed to resolve entry for package "@<scope>/<name>"` until something builds or aliases it. Copy the alias from one app's `apps/<app>/vitest.config.ts`:

```typescript
resolve: {
  alias: {
    "@<scope>/<name>": path.resolve(__dirname, "../../packages/<name>/src/index.ts"),
  },
}
```

Keep the root `yarn test` builds. Node and any package that imports a sibling by package name still need `dist/`.

## Verify

```bash
yarn workspace @<scope>/<name> build
yarn workspace @<scope>/<app> typecheck
```

## Anti-patterns

- `types` or `exports.types` pointing at `dist/*.d.ts`.
- A package that reads `process.env` or opens Postgres.
- A Dockerfile that copies some `packages/*/package.json` files and then runs `yarn install --immutable`.
- A second lockfile (`package-lock.json`). This repo uses `yarn.lock`.
