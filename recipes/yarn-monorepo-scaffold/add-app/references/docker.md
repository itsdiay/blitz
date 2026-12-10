# App Dockerfile

Canonical source, named once: the canonical reference repo. Full file: `apps/server/Dockerfile`. Copy that shape. There is no root Dockerfile.

Build context is the monorepo root:

```bash
docker build -f apps/<app>/Dockerfile .
```

A new app gets `apps/<name>/Dockerfile` copied from the closest sibling. Every other Dockerfile that lists workspace `package.json` files before `yarn install` also gains a line for the new app. The lockfile is monorepo-wide. A missing workspace fails install with `YN0001: @<scope>/<name>@workspace:*: Workspace not found`.

## Stages

`node:24-slim`. Three stages: `base`, `deps`, `build`, then a final runtime stage `FROM base`.

`base` runs `corepack enable` and installs the Infisical CLI (curl the Infisical apt setup, then `apt-get install infisical`). A server image also installs `tini`. Set `INFISICAL_DISABLE_UPDATE_CHECK=true` and `INFISICAL_DISABLE_MIGRATION_NOTICE=true`.

`deps` installs a native toolchain (`python3`, `python3-setuptools`, `make`, `g++`), then copies the workspace graph and runs:

```dockerfile
COPY package.json yarn.lock .yarnrc.yml ./
COPY apps/<app>/package.json ./apps/<app>/
COPY packages/<pkg>/package.json ./packages/<pkg>/
COPY patches ./patches
RUN SKIP_ENSURE_WORKSPACE_DISTS=1 yarn install --immutable
```

Repeat the `COPY apps/<app>/package.json` and `COPY packages/<pkg>/package.json` lines for every workspace in the lockfile, including apps this image does not build. `patches/` must exist before install because `postinstall` runs `patch-package`. `SKIP_ENSURE_WORKSPACE_DISTS=1` is required: this stage has `package.json` only, and the root `postinstall` would try to build sources that are not here yet.

`build` restores install state, stubs every app, and copies the one app it compiles:

```dockerfile
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/.yarn ./.yarn
COPY --from=deps /app/package.json /app/yarn.lock /app/.yarnrc.yml ./
COPY tsconfig.base.json ./
COPY apps/<app>/package.json ./apps/<app>/
COPY apps/<name> ./apps/<name>
COPY packages ./packages
ENV NODE_ENV=production
RUN yarn workspace @<scope>/<name> build
```

The `apps/<app>/package.json` list in `build` is the same full list as `deps`. Yarn Berry rebuilds install state from the workspaces on disk. A missing stub drops bins (`command not found: prisma`) even when `node_modules` was copied. `.yarn/` from `deps` is that install state. `tsconfig.base.json` must be present because packages extend it.

A Prisma app sets a placeholder at build time so `prisma generate` can run. It is not a real database:

```dockerfile
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"
```

A Next app does not use `yarn workspace ... build` in the image. Its build stage runs `apps/<app>/docker-build.sh`. Copy that script from the sibling Next app. When `INFISICAL_TOKEN` and `INFISICAL_CLIENT_ID` are both unset, the script builds with empty public env (the GKE path). Infisical machine-identity values on that stage are `ARG`, not `ENV`, so they are not stored in the layer. Do not add that script to an app that is not Next.

Runtime:

```dockerfile
FROM base
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
RUN chmod +x ./apps/<app>/start.sh
CMD ["./apps/<app>/start.sh"]
```

Copy the sibling's `EXPOSE`, `PORT`, and `ENTRYPOINT`. A server image uses `ENTRYPOINT ["/usr/bin/tini", "--"]` and keeps `WORKDIR /app`. The command stays `./apps/<app>/start.sh`. `migrate.sh` is not the image default. The migrate Job overrides the command.

## What stays out of the image

Root `.dockerignore` is the context filter. It drops `.git`, `.github`, `.cursor`, `**/node_modules`, `**/dist`, `**/.next`, and live env files, and it keeps examples:

```dockerignore
**/.env
**/.env.*
!**/.env.*.example
!**/.env.dev.example
!**/.env.staging.example
!**/.env.prod.example
```

Do not `COPY` a live `.env`. Do not `ENV` database URLs, client secrets, or signing keys. `start.sh` injects at process start: `infisical login` (universal-auth), then `infisical run`. Local dev injects through `scripts/infisical-dev.sh`. Commands and flags: [infisical.md](infisical.md).

## App B deviations

- Some images add a `prod-deps` stage (`yarn workspaces focus --production`) and the runtime image copies that install instead of `COPY --from=build /app /app`.
- Those images set `WORKDIR` to the app directory and `CMD ["./start.sh"]`.
- The API build stage uses `COPY . .` after copying `node_modules`. The canonical build stage copies one app's sources plus package.json stubs.
- `deps` does not set `SKIP_ENSURE_WORKSPACE_DISTS=1`.
