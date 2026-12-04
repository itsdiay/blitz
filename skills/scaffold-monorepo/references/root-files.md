# Root files to copy

Copy each file from the tree named in the skill (the canonical reference repo for a new monorepo). Replace the product name with this repo's name. Do not paste live URLs, passwords, or Infisical ids from that checkout into the new repo.

## `package.json`

Copy the source `package.json`. Keep this shape:

```json
{
  "name": "<product>",
  "private": true,
  "packageManager": "yarn@4.9.1",
  "workspaces": ["apps/*", "packages/*"],
  "engines": { "node": ">=20" },
  "scripts": {
    "infisical:login": "infisical login",
    "dev": "yarn workspace @<scope>/<default-app> dev",
    "build": "yarn workspace @<scope>/<pkg> build",
    "typecheck": "yarn workspaces foreach -A run typecheck",
    "test": "yarn workspace @<scope>/<pkg> build && yarn workspaces foreach -A run test",
    "lint": "biome lint --config-path ./biome.json apps packages"
  }
}
```

`<scope>` is the scope from the tree you copied.

Root scripts that must exist once apps exist (copy the script line from the source `package.json`, do not invent a second runner):

- `dev:<app>` and `dev:<app>:dotenv` for each app that boots locally
- `build` that builds workspace packages before apps, in dependency order
- `test` that builds packages which export `dist/` before `yarn workspaces foreach -A run test`
- `typecheck` via `yarn workspaces foreach -A run typecheck`
- `lint` / `lint:errors` / `lint:fix` through Biome
- `env:check` that calls each app's `env:check`
- `db:migrate` and `db:up` delegated to the app that owns Prisma
- `infisical:login`

One source also runs `scripts/ensure-workspace-dists.mjs` from `postinstall` (skipped when `SKIP_ENSURE_WORKSPACE_DISTS=1`). Copy that script when the source has it. Another source builds each `@<scope>/*` package inline in the root `test` script. Copy that list and append new packages there.

Dev scripts call `scripts/infisical-dev.sh`. Copy that script with the app. Root script names are `dev:<app>` for the apps you copied, not a fixed set of app names.

## `.nvmrc` and Yarn

- `.nvmrc` contents: `24.2`.
- `.yarnrc.yml`: copy the whole file.
  - The source sets `nodeLinker: node-modules`.
  - When the source also sets `afterInstall: yarn run postinstall` and pins `.yarn/plugins/@yarnpkg/plugin-after-install.cjs`, copy the plugin file and the checksum. Do not write a new Yarn plugin. Do not add that plugin to a tree whose `.yarnrc.yml` is only the node linker.
- Enable Corepack so `yarn` resolves to 4.9.1 from `packageManager`. CI does this in `.github/workflows/ci.yml` (`corepack enable`, then `actions/setup-node` with `node-version-file: .nvmrc`, then `yarn install --immutable`).
- Do not set `cache: yarn` on `setup-node`. The source CI comments that a Yarn cache hit skips install and breaks Post Setup Node. Copy the `actions/cache` key that hashes `.nvmrc`, `yarn.lock`, and `patches/**`, and caches `node_modules`, `apps/*/node_modules`, `packages/*/node_modules`, and `.yarn/install-state.gz`.

## `tsconfig.base.json`

Copy the source `tsconfig.base.json`.

Required compiler options already in the file:

- `target` / `lib`: `ES2022`
- `module` / `moduleResolution`: `NodeNext`
- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`
- `esModuleInterop`, `forceConsistentCasingInFileNames`, `resolveJsonModule`, `skipLibCheck`

`paths` map each package to source, not `dist/`:

```json
"@<scope>/<name>": ["./packages/<name>/src/index.ts"],
"@<scope>/<name>/*": ["./packages/<name>/src/*"]
```

App `tsconfig.json` files extend `../../tsconfig.base.json`. One app's `apps/<app>/tsconfig.json` repeats the paths with `../../packages/...` because that app typechecks with `noEmit`. Copy the sibling app tsconfig. Do not point paths at `dist/*.d.ts`.

## Local data and CI

- `docker-compose.yml`: copy it. Copy the services the apps you copied actually use. One source publishes Redis `6379` and Postgres on host `5433` (image `postgres:16-alpine`) so Homebrew Postgres can stay on `5432`. Another publishes Postgres on `5432`, a second Postgres on `5433`, Redis `6379`, and extra brokers those apps use. Do not add a service no copied app uses.
- Root scripts `db:up` / `redis:up` must match the compose file you copied (`docker compose up -d ...`).
- `biome.json`: copy it. Root `lint` uses `--config-path ./biome.json`.
- `.github/workflows/ci.yml`: copy the source workflow from that checkout (CI gate, typecheck with folded lint, test; thin aliases only if required names demand them). Also copy `.github/scripts/ci-gate.mjs` when the source has it, or from [../../add-app/references/ci-gate.mjs](../../add-app/references/ci-gate.mjs). Do not open workflows on the GitHub website. Job commands and minute-saving patterns: [../../add-app/references/ci-checks.md](../../add-app/references/ci-checks.md). The pattern is Corepack + `.nvmrc` + `yarn install --immutable` + node_modules cache.
- `AGENTS.md` and root `README.md`: copy the setup section (Corepack, Node from `.nvmrc`, Infisical, per-app env files, `yarn dev:<app>`). Local login is `yarn infisical:login` (`infisical login`). Local inject is `scripts/infisical-dev.sh`. Do not add a monorepo-root `.env` for app config.
- `.gitignore`: ignore `.env`, `.env.dev`, `.env.staging`, `.env.prod`, and keep `*.example` committable. Ignore Terraform `*.tfvars` and `*.tfstate` when infra is added later.

## What does not go at the root

- App secrets and ports live in `apps/<name>/.env*.example`, not a root `.env`. See the `add-app` skill.
- `packages/*` never call `process.env`. The rule is [packages-no-process-env](../../../rules/packages-no-process-env.mdc). Workspace wiring is [yarn-workspaces.md](yarn-workspaces.md).
