# Recipe: Railway infra

End-to-end setup for an app from [yarn-monorepo-scaffold](../yarn-monorepo-scaffold/RECIPE.md), or a standalone service: a **Railway** project, `staging` and `production` environments, web and worker services, managed Postgres and Redis/Valkey, secrets, private networking, health checks, custom domains, and PR preview environments. The GCP/GKE alternative is [gcp-gke-infra](../gcp-gke-infra/RECIPE.md).

```text
Railway project
  production                         staging          (duplicate of production)
    web        worker                   web    worker
    postgres   redis/valkey             postgres  redis/valkey
        │ private DNS *.railway.internal
        ▼
GitHub auto-deploy  or  optional Actions workflow
PR preview environments (ephemeral) when prDeploys is on
```

Pick one config model. A TypeScript repo (the monorepo recipe is one) uses [`.railway/railway.ts`](templates/railway.ts). A repo with no TypeScript uses [`railway.json`](templates/railway.json). Do not manage the same service with both. If the repo already has `railway.toml`, keep that file and do not add `railway.json` beside it. `railway.toml` uses the same `build` / `deploy` keys.

## What it sets up

1. **Project** linked to this repo, with environments `production` and `staging`.
2. **Web service** and **worker service**. Monorepos keep the repo root as the build context so `packages/*` stay visible. Standalone services may set a root directory.
3. **Managed Postgres** and **managed Redis** (Redis-protocol; Railway's image may be Valkey). Apps reference `${{Postgres.DATABASE_URL}}` and `${{Redis.REDIS_URL}}`.
4. **Secrets** as Railway service variables. Optional Infisical: only the bootstrap machine-identity names live on Railway; `start.sh` still pulls the rest.
5. **Private networking** for service-to-service and service-to-database traffic (`*.railway.internal`).
6. **Health check** on the web process, a **custom domain** when you have one, and **PR preview environments**.
7. **Deploys** from the connected GitHub repo, or from the optional Actions workflow. Not both on the same branch.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/railway.ts`](templates/railway.ts) | Project IaC for a TypeScript repo. Copy to `.railway/railway.ts` |
| [`templates/railway.json`](templates/railway.json) | One service's build and deploy settings when the repo has no TypeScript |
| [`templates/Dockerfile`](templates/Dockerfile) | Starter image when Railpack is not enough. Context is the repo root |
| [`templates/deploy-railway.yml`](templates/deploy-railway.yml) | Optional GitHub Actions deploy. Skip it when Railway's GitHub integration is connected |

## Prerequisites

- Railway CLI (`railway`) and a Railway account. Owner approval before creating a project, database, domain, or token.
- The app listens on `0.0.0.0` and `process.env.PORT`. Railway sets `PORT`. A browser app cannot call `*.railway.internal`; only other Railway services can.
- For a monorepo: Yarn workspace names (`@<scope>/<app>`) from [yarn-monorepo-scaffold](../yarn-monorepo-scaffold/RECIPE.md).
- For a custom domain: DNS you can edit.
- For Actions deploys: a project token stored as GitHub secret `RAILWAY_TOKEN`. Never print it.

## Secrets and where they live (names only)

Never commit values in `railway.json`, `railway.toml`, `.railway/railway.ts`, or workflow files. `preserve()` in the TypeScript config keeps an existing secret Railway could not print.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `DATABASE_URL` | Railway variable reference `${{Postgres.DATABASE_URL}}` | Web and worker, private network |
| `REDIS_URL` | Railway variable reference `${{Redis.REDIS_URL}}` | Web and worker, private network |
| App secrets (API keys, and the rest) | Railway service variables (`railway variable set` from stdin) | That service |
| `INFISICAL_CLIENT_ID` / `INFISICAL_CLIENT_SECRET` / `INFISICAL_SITE_URL` | Railway variables, only if you keep Infisical | `start.sh` universal-auth |
| `RAILWAY_TOKEN` | GitHub Actions secret, only if you use the workflow | `railway up` |

Service names inside `${{…}}` are case-sensitive and must match the service you created (`Postgres`, `Redis`, or whatever `railway service list` shows).

Infisical flag and overlay detail, when you use it: [infisical.md](../yarn-monorepo-scaffold/add-app/references/infisical.md). Do not copy every app secret into both Infisical and Railway. One source of truth.

## Ordered steps

### A. Project and environments

1. From the repo root, create and link a project (or link one that already exists):

   ```bash
   railway init --name <project>
   railway link --project <project>
   railway status --json
   ```

2. Railway starts you in `production`. Create `staging` by cloning that environment after the services in step B exist (duplicating copies service config and variables):

   ```bash
   railway environment new staging --duplicate production
   railway environment list --json
   ```

3. Later commands that must hit one environment pass `--environment production` or `--environment staging`. `railway environment link <environment>` switches the directory default.

### B. Web and worker services

Shared monorepo (apps import `packages/*`): do **not** set `source.rootDirectory` to `apps/<app>`. The build needs the workspace root. Scope with commands and watch paths:

```bash
railway add --service web --json
railway add --service worker --json

railway environment edit --service-config web \
  build.buildCommand "yarn workspace @<scope>/<app> build"
railway environment edit --service-config web \
  deploy.startCommand "yarn workspace @<scope>/<app> start"
railway environment edit --service-config web \
  build.watchPatterns '["apps/<app>/**","packages/**","yarn.lock","package.json"]'

railway environment edit --service-config worker \
  build.buildCommand "yarn workspace @<scope>/<worker> build"
railway environment edit --service-config worker \
  deploy.startCommand "yarn workspace @<scope>/<worker> start"
railway environment edit --service-config worker \
  build.watchPatterns '["apps/<worker>/**","packages/**","yarn.lock","package.json"]'
```

`yarn workspace` filters on the `name` field in `package.json`, not the directory name.

Standalone service, or an app that does not import workspace packages: set a root directory instead of workspace filters.

```bash
railway environment edit --service-config <service> source.rootDirectory "/apps/<app>"
```

**Builder.** Railpack is the default. Pin Node to the monorepo `.nvmrc` with service variable `RAILPACK_NODE_VERSION=24`. When the app already has a Dockerfile from the monorepo recipe, point at it and keep the context at the repo root so `COPY` of workspace `package.json` files still works:

```bash
railway environment edit --service-config web build.builder DOCKERFILE
railway environment edit --service-config web build.dockerfilePath "apps/<app>/Dockerfile"
```

If there is no Dockerfile yet, start from [`templates/Dockerfile`](templates/Dockerfile) or stay on Railpack. Do not use NIXPACKS.

**Worker** gets no public domain. It reaches Postgres, Redis, and the web service on the private network (step D).

**Migrations.** When the app has a migrate script, set a pre-deploy command so it runs against that environment's private `DATABASE_URL` before the new process starts:

```bash
railway environment edit --service-config web \
  deploy.preDeployCommand "yarn workspace @<scope>/<app> migrate"
```

TypeScript repos: copy [`templates/railway.ts`](templates/railway.ts) to `.railway/railway.ts`, fill placeholders, then `railway config plan`. Apply only after the owner approves that plan. Do not pass `--yes` or `--confirm-destructive` until they do.

### C. Postgres and Redis/Valkey

List services first so a retry does not create a second database.

```bash
railway service list --json
railway add --database postgres --json
railway add --database redis --json
```

`--database` is cumulative: one flag per command. The Redis service is the Redis-protocol store (Railway may run Valkey). Wire the private URLs. Match the service names from `railway service list`:

```bash
railway variable set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' --service web
railway variable set 'REDIS_URL=${{Redis.REDIS_URL}}' --service web
railway variable set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' --service worker
railway variable set 'REDIS_URL=${{Redis.REDIS_URL}}' --service worker
```

Repeat with `--environment staging` after staging exists. Do not point production at the staging database.

`DATABASE_URL` from the Postgres service is the private URL. `${{Postgres.DATABASE_PUBLIC_URL}}` needs a TCP proxy and exposes the database. Use it only for a laptop that cannot join the private network, and not for production app servers. Browsers cannot use the private URL. The web service talks to Postgres; the user's browser talks to the web service's public domain.

### D. Private networking

Private hostnames look like `<service>.railway.internal`. Railway also sets `RAILWAY_PRIVATE_DOMAIN` on every service. Reference another service instead of hardcoding the host:

```text
WEB_HOST=http://${{web.RAILWAY_PRIVATE_DOMAIN}}:${{web.PORT}}
```

```bash
railway variable set 'WEB_HOST=http://${{web.RAILWAY_PRIVATE_DOMAIN}}:${{web.PORT}}' --service worker
railway private-network status --service web --json
```

`railway private-network update <prefix>` takes the label without `.railway.internal`.

| Traffic | Use |
| --- | --- |
| Browser → web | Public domain |
| Worker → web, web → worker | `RAILWAY_PRIVATE_DOMAIN` |
| Service → Postgres / Redis | Private `DATABASE_URL` / `REDIS_URL` |

### E. Secrets

Railway variables are the default. Stdin so the value is not in shell history:

```bash
printf "%s" "$SECRET_VALUE" | railway variable set API_KEY --stdin --service web --environment production
```

Variable changes redeploy unless you pass `--skip-deploys`.

**Optional Infisical.** If `start.sh` already logs in and runs `infisical run`, set only the bootstrap names on the Railway service (`INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET`, `INFISICAL_SITE_URL` or `INFISICAL_PROJECT_ID`, matching [infisical.md](../yarn-monorepo-scaffold/add-app/references/infisical.md)). Do not also paste `DATABASE_URL` into Infisical and into Railway unless one of them is a reference to the other. Staging and production are different Infisical environments (`--env staging` vs `--env prod`) when you use that path.

### F. Health checks

The web process must answer on the Railway `PORT` before the timeout. Set the path the app already serves (often `/health`):

```bash
railway environment edit --service-config web deploy.healthcheckPath "/health"
railway environment edit --service-config web deploy.healthcheckTimeout 300
```

[`templates/railway.json`](templates/railway.json) has the same keys for the non-TypeScript fallback. A worker with no HTTP port does not get a healthcheck path.

### G. Custom domains

Generate the Railway domain first, then add the name you own. The CLI prints the DNS records. Add the routing record and the ownership TXT exactly as returned.

```bash
railway domain --service web --environment production --json
railway domain <domain> --service web --environment production --json
railway domain status <domain> --service web --json
```

One Railway-provided domain per service. Several custom domains are fine. Requests can 404 until the TXT check passes. Use staging's own hostname, not the production name. `railway domain certificate retry <domain>` when issuance fails.

### H. PR preview environments

Turn on PR deploys for the project (this is a project setting, not a service variable). From the Railway dashboard, or the GraphQL helper in the Railway CLI docs: `projectUpdate` with `prDeploys: true`.

Ephemeral environments show up as:

```bash
railway environment list --ephemeral --json
```

In `railway.json`, `environments.pr` overrides only the PR environment (see the template). Previews get their own database only if you wire that on purpose. Do not point a preview at production `DATABASE_URL`.

### I. Deploy

**Default:** connect the GitHub repo to the service (production tracks `main`, staging tracks the branch you set). Pushes deploy. You do not need a workflow.

**Optional Actions path:** copy [`templates/deploy-railway.yml`](templates/deploy-railway.yml) to `.github/workflows/deploy-railway.yml` and set secret `RAILWAY_TOKEN`. Do not also enable Railway's GitHub auto-deploy on that same branch.

A detached `railway up --detach` only means the build is queued. In CI, `--ci` waits and its exit code is the result. Confirm with:

```bash
railway deployment list --service web --environment production --json
railway logs --service web --environment production --lines 100 --json
```

Success is status `SUCCESS`. `FAILED` / `CRASHED` is not a deploy.

## How to verify it works

- [ ] `railway status --json` shows the linked project. `railway environment list` includes `production` and `staging`.
- [ ] Web and worker build from the repo root (or an intentional root directory). A monorepo app that imports `packages/*` is not built with `rootDirectory` set to `apps/<app>`.
- [ ] `DATABASE_URL` and `REDIS_URL` on web and worker are variable references, not pasted URLs. Production and staging do not share a database.
- [ ] The worker reaches the web service at `<service>.railway.internal` (via `RAILWAY_PRIVATE_DOMAIN`). A browser uses the public domain only.
- [ ] Web deploy reaches `SUCCESS` and the healthcheck path returns success on `PORT`.
- [ ] Custom domain `railway domain status` is verified, and HTTPS is issued.
- [ ] A pull request opens an ephemeral environment when `prDeploys` is on, and that environment does not use the production database URL.
- [ ] No token or database URL is in git. Infisical, if used, is the only secret store besides the Railway bootstrap variables.

## How to undo it

1. If nothing was deployed: unlink the directory and delete the local `.railway/` or `railway.json` you added.
2. Delete a service only after the owner confirms the name and environment:

   ```bash
   railway service delete --service <service> --environment <environment> --yes --json
   ```

3. Remove custom domains with `railway domain delete <domain> --service <service> --yes` after the same confirmation.
4. Delete the GitHub Actions secret `RAILWAY_TOKEN` and the workflow file when you added them. Disconnect the GitHub integration if the project should stop deploying.
5. Delete the Railway project from the dashboard when the whole project should go. Deleting the project deletes its databases. Do that only with explicit approval.
