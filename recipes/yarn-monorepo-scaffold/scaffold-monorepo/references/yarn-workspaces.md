# Yarn workspaces

Yarn 4 workspaces are `apps/*` and `packages/*`. Adding a workspace is not only a new folder. Docker install stages list each workspace `package.json` explicitly. A missing `COPY` fails install with `YN0001: @<scope>/<name>@workspace:*: Workspace not found`.

Copied from the canonical reference repo file `.cursor/rules/conventions/yarn-workspaces.mdc`. The new-app checklist also uses an app B repo file `.cursor/rules/conventions/monorepo.mdc`. The procedure in this file is what to follow. Image stages are [the app Dockerfile reference](../../add-app/references/docker.md). Env files are [the env-files reference](../../add-app/references/env-files.md).

## Layout

| Path | Role |
| --- | --- |
| `apps/<app>` | Deployable service or UI. Owns env, migrations, and SQL. |
| `packages/<name>` | Shared library. Injected config only. No env read, no SQL. |

Root `package.json` `workspaces` already includes `apps/*` and `packages/*`. Do not add a one-off path unless the folder sits outside those globs.

## Package boundaries

1. Never read `process.env` or `Deno.env` inside `packages/**`. Apps inject config. The rule is [packages-no-process-env](../../../../rules/packages-no-process-env.mdc).
2. Never depend on Prisma, `pg`, a raw SQL driver, or a database pool inside `packages/**`.
3. Persistence goes through a type the package defines and the app implements.
4. Apps own migrations, upserts, and secrets.

```typescript
export type TokenPriceStore = {
  upsertSpot(row: TokenPriceSpot): Promise<void>
}
```

## Why Docker lists every workspace

Each app Dockerfile copies only `package.json` files before `yarn install --immutable` so the dependency layer caches. Yarn still needs every workspace in `yarn.lock` on disk, including packages the image does not import, because the lockfile is monorepo-wide.

The build stage must keep that graph. Copy `.yarn/` from the install stage and stub every `apps/*/package.json` even when only one app's sources are copied. Otherwise Yarn Berry rebuilds a partial install state and scripts fail with `command not found: prisma` (or another bin) even though `node_modules` was copied.

Apply the `COPY` lines in every Dockerfile that lists workspace `package.json` files before install. A Dockerfile that uses a full `COPY . .` and has no per-workspace list does not get a new line. Do not assume a fixed set of apps.

## Checklist: new `packages/<name>`

1. Scaffold
   - `packages/<name>/package.json` with `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`
   - `packages/<name>/tsconfig.json` with `build` and `typecheck` scripts like a sibling package
   - Source under `packages/<name>/src/`, exported from `src/index.ts`
   - Types point at source. Runtime points at `dist`. With `moduleResolution: "NodeNext"`, types that point at `dist/*.d.ts` make the language service open `dist/` instead of source. Keep `import` and `main` on `dist/` for production and Docker.

     ```json
     "main": "./dist/index.js",
     "types": "./src/index.ts",
     "exports": {
       ".": {
         "types": "./src/index.ts",
         "import": "./dist/index.js",
         "default": "./dist/index.js"
       }
     }
     ```

2. Wire the monorepo
   - Path aliases in `tsconfig.base.json`:
     - `"@<scope>/<name>": ["./packages/<name>/src/index.ts"]`
     - `"@<scope>/<name>/*": ["./packages/<name>/src/*"]`
   - Depend from the consuming app: `"@<scope>/<name>": "workspace:*"`
   - Run `yarn` at the repo root so `yarn.lock` updates

3. Docker
   - Add this line with the other `packages/*/package.json` copies, before `RUN yarn install`, in every install stage that lists workspace package.json files:

     ```dockerfile
     COPY packages/<name>/package.json ./packages/<name>/
     ```

   - After `COPY . .` in a build or runtime stage, restore nested `node_modules` Yarn did not hoist, the way a sibling Dockerfile already copies a package `node_modules` tree.

4. Root scripts
   - When root `yarn test` or `yarn build` builds packages that export `dist/` before `yarn workspaces foreach`, add `yarn workspace @<scope>/<name> build` next to the sibling builds.
   - When `scripts/ensure-workspace-dists.mjs` exists, add the package to `STEPS` in dependency order. Root `postinstall` runs that script. Docker install stages set `SKIP_ENSURE_WORKSPACE_DISTS=1` because sources are not in the image yet.

5. Vitest
   - `exports.import` points at `dist/`. A fresh tree fails with `Failed to resolve entry for package "@<scope>/<name>"` until something builds `dist/` or aliases the package.
   - Alias `@<scope>/<name>` to `packages/<name>/src/index.ts` in the consuming app's `vitest.config.ts`, the way a sibling app already does. That keeps unit tests off `dist/`.
   - Keep the root `yarn test` builds. Node, and any package that imports a sibling by package name without an alias, still needs `dist/`.

6. Verify

   ```bash
   yarn workspace @<scope>/<name> build
   yarn workspace @<scope>/<app> typecheck
   rg 'COPY packages/.*/package.json' apps/*/Dockerfile
   ls packages/*/package.json
   ```

   Every `packages/*/package.json` directory must appear in each Dockerfile that lists workspaces explicitly.

## Checklist: new `apps/<name>`

1. Scaffold
   - `apps/<name>/package.json` with `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`
   - `apps/<name>/tsconfig.json`
   - Stage examples and `.infisical.json`. See [env files](../../add-app/references/env-files.md).
   - `typecheck` and `test` scripts so the check workflow runs them

2. Env
   - Validate required vars in `apps/<name>/src/env.ts`
   - Do not add a monorepo-root `.env` for this app
   - Wire `dev` through `scripts/infisical-dev.sh` the way the sibling does

3. Docker
   - Add `apps/<name>/Dockerfile` from the closest sibling. Stages: [the app Dockerfile reference](../../add-app/references/docker.md).
   - In every Dockerfile that lists workspace `package.json` files, add `COPY apps/<name>/package.json ./apps/<name>/` in the install stage and in the build stage that stubs apps whose sources are not fully copied.

4. Workspace deps
   - `"@<scope>/<pkg>": "workspace:*"` for shared libraries
   - SQL and process role stay in the app

5. Root `package.json`
   - `dev:<name>`, and the `build` / `typecheck` / `env:check` entries the sibling pattern uses

6. Verify

   ```bash
   rg 'COPY apps/.*/package.json' apps/*/Dockerfile
   ls apps/*/package.json
   ```

   Every `apps/*/package.json` directory must appear in each Dockerfile that lists workspaces explicitly.

## Anti-patterns

```dockerfile
# BAD - lockfile references a workspace the image never copies
COPY packages/shared/package.json ./packages/shared/
RUN yarn install --immutable
```

```dockerfile
# GOOD - every workspace package.json is copied before install
COPY packages/shared/package.json ./packages/shared/
COPY packages/workers/package.json ./packages/workers/
RUN yarn install --immutable
```

```typescript
// BAD - package reads env or opens SQL
constructor() {
  this.db = new Pool({ connectionString: process.env.DATABASE_URL })
}

// GOOD - app injects config and a port
constructor(opts: { apiKey: string; store: TokenPriceStore }) {}
```

```json
// BAD - types point at dist
"types": "./dist/index.d.ts",
"exports": { ".": { "types": "./dist/index.d.ts", "import": "./dist/index.js" } }
```

```json
// GOOD - types point at src, import points at dist
"types": "./src/index.ts",
"exports": {
  ".": {
    "types": "./src/index.ts",
    "import": "./dist/index.js",
    "default": "./dist/index.js"
  }
}
```
