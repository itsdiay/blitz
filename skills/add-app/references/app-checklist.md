# App checklist

Copy these from the sibling app. Paths are repo-relative. If this repo has no sibling, use one app from the canonical source named in the skill.

## Files

| File | What to keep |
| --- | --- |
| `apps/<name>/package.json` | `"name": "@<scope>/<name>"`, `"private": true`, `"type": "module"`, `"engines": { "node": ">=20" }` if the sibling has it. Scripts: `dev`, `dev:dotenv`, `build`, `start`, `typecheck`, `test`, `env:check`. One app delegates `dev` to `../../scripts/infisical-dev.sh apps/<app>`. Another builds workspace deps then runs `tsx watch src/server.ts`. Copy the sibling. |
| `apps/<name>/tsconfig.json` | `"extends": "../../tsconfig.base.json"`. Copy include/exclude and any repeated `paths` from the sibling (`apps/<app>/tsconfig.json`). |
| `apps/<name>/.infisical.json` | Committed. Shape only: `{ "workspaceId": "<infisical-project-id>", "defaultEnvironment": "dev", "gitBranchToEnvironmentMapping": null }`. Do not copy a real workspace id. Each app has its own file. Do not point a new app at another app's Infisical project. |
| `apps/<name>/.env.dev.example` | Slim bootstrap: `INFISICAL_ENVIRONMENT`, `USE_INTERNAL_NETWORK=false`, `PORT`, local `DATABASE_URL` / `REDIS_URL` with placeholders. Secrets stay in Infisical. Copy the other stage examples the sibling already ships (`.env.staging.example`, `.env.prod.example`, `.env.example`, `.env.head.example`). Overlay order: [infisical.md](infisical.md). |
| `apps/<name>/.env.local` | Gitignored per-machine override. Create it when you add the app. The existing inject path applies it after the stage file. Keys it sets win. No secrets. |
| `apps/<name>/.env.local.example` | Committed. Same override keys as `.env.local`, with local defaults. No secrets. |
| `apps/<name>/src/env.ts` | Boot validation. `yarn workspace @<scope>/<name> env:check` must import it. |
| `apps/<name>/Dockerfile` | Copy the sibling Dockerfile. Context is the monorepo root. Stages, workspace COPY, and what stays out of the image: [docker.md](docker.md). |
| `apps/<name>/start.sh` and `migrate.sh` | Copy when the sibling has them. GKE runs `start.sh` so Infisical injects at pod start. The migrate Job runs `migrate.sh`. Do not bake secrets into the image. Script shape: [infisical.md](infisical.md). |

Example slim env (placeholders):

```bash
INFISICAL_ENVIRONMENT=dev
USE_INTERNAL_NETWORK=false
PORT=4000
DATABASE_URL=postgresql://<user>@127.0.0.1:5432/<db>
REDIS_URL=redis://127.0.0.1:6379
```

`USE_INTERNAL_NETWORK=false` on a laptop selects `*_PUBLIC_URL` when that twin is set. In-cluster pods set `USE_INTERNAL_NETWORK=true` and use the private URL. Copy this flag from `apps/<app>/.env.dev.example` and from one in-cluster Deployment (`infra/<root>/k8s/<deployment>/deployment.yaml`). Do not put `ADMIN_ACCOUNTS`, signing keys, or Grafana tokens in the slim example.

## Per-machine override

When you add the app:

- Add gitignored `apps/<name>/.env.local`.
- Commit `apps/<name>/.env.local.example` with the override keys only (no secrets).
- The existing inject path applies `.env.local` after the stage file. Keys it sets win.

Detail: [env-files.md](env-files.md) and [infisical.md](infisical.md). Do not add a second injector.

## Root wiring

In root `package.json` (copy an existing script line and rename it):

- `"dev:<name>": "yarn workspace @<scope>/<name> dev"` or the `scripts/infisical-dev.sh apps/<name> ...` form the sibling uses. See [infisical.md](infisical.md).
- Add the app to `env:check` and, if it ships, `build` / `start`
- `postinstall` / `scripts/ensure-workspace-dists.mjs`, when the repo has them, stays about packages, not apps

`workspaces` already includes `apps/*`. Do not add a one-off workspace path unless the folder is outside `apps/`.

## Cursor rules

Write or update a repo `.cursor/rules` file with `alwaysApply: true` so the next person can boot the app. Required statements are in [infisical.md](infisical.md) and [env-files.md](env-files.md):

- the root `dev:<name>` command and `yarn infisical:login`
- local inject is `scripts/infisical-dev.sh` with the user CLI session and that app's `.infisical.json`
- pod start is `start.sh` universal-auth with the five bootstrap env vars
- which slim stage files exist and that they override only keys they set
- `.env.local` is the gitignored per-machine override, applied after the stage file. Keys it sets win. Commit `.env.local.example` only
- never commit live env files or secret values

Copy that inject behavior. Do not invent a second injector.

## Docker COPY

Full image pattern: [docker.md](docker.md).

Every install stage that runs `yarn install --immutable` against the monorepo lockfile must copy every workspace `package.json` first, including apps this image does not build.

Add the line to every `deps` stage, and to every `build` or `prod-deps` stage, of each `apps/<app>/Dockerfile` that lists workspace package.json files. The build stage stubs apps whose sources are not fully copied, and it copies `.yarn/` from `deps`. A Dockerfile that uses a full `COPY . .` and has no per-workspace COPY list does not get this line.

```dockerfile
COPY apps/<name>/package.json ./apps/<name>/
```

Place it with the other `apps/*/package.json` lines, before `RUN yarn install`.

Verify:

```bash
rg 'COPY apps/.*/package.json' apps/*/Dockerfile
ls apps/*/package.json
```

Every `apps/*/package.json` directory must appear in each Dockerfile that lists workspaces explicitly.

## Biome and checks

One root `biome.json`. Add `apps/<name>/**` to `files.includes`. Do not add a second Biome config. Scripts and the CI command (`yarn lint:errors`): [biome.md](biome.md).

The pull-request check workflow is `.github/workflows/ci.yml` (CI gate on main push, folded lint inside Typecheck, concurrency + timeouts). The app is included through its `typecheck` and `test` scripts and through that includes list. Job names, gate script, and the install step: [ci-checks.md](ci-checks.md). Deploy CI is a different workflow.

## App owns I/O

SQL, Prisma, Kafka, and process role (`PROCESS_ROLE`) stay in the app. Do not put them in `packages/`. Copy the sibling's start scripts. `PROCESS_ROLE` values are the ones that sibling already uses (an API process, a worker, or a combined local process). Do not add roles the sibling does not have.

## Anti-patterns

- A monorepo-root `.env` for this app's config.
- `EXPO_PUBLIC_*` or a new `*_ENABLED` env var for a product rollout. Gate product behavior with DB feature flags. Env is for secrets, ports, and per-instance ops.
- Reading `process.env` inside `packages/` from the new app "for convenience".
- Skipping the Dockerfile COPY and expecting `yarn install --immutable` to succeed. The error is `YN0001: @<scope>/<name>@workspace:*: Workspace not found`.
- Copying real `.env` values, Infisical client ids, or client secrets into examples or git.
