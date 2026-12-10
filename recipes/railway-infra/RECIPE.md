# Recipe: Railway infra

End-to-end setup for an app from [yarn-monorepo-scaffold](../yarn-monorepo-scaffold/RECIPE.md) (or a standalone service that already has a Dockerfile): a **Railway** project, GitHub deploys, and **Infisical** as the only store for app secrets. The GKE alternative is [gcp-gke-infra](../gcp-gke-infra/RECIPE.md). The five bootstrap variables are the same list on both. Only where they live changes: Railway dashboard service variables here, a gitignored Kubernetes Secret on GKE.

```text
GitHub main
        │ push deploys the image. It does not apply .railway/railway.ts
        ▼
Railway service
  five INFISICAL_* bootstrap vars (dashboard, preserve() in railway.ts)
  non-secret flags only (PROCESS_ROLE, PORT, REDIS_FAMILY, public origins)
        │ start.sh: universal-auth, then infisical run
        ▼
Infisical project for that app (.infisical.json workspaceId)
  DATABASE_URL, REDIS_URL, JWT, S3, third-party API keys
```

## The bootstrap rule

**App secrets never go on the Railway service.** Not as variables, not as `preserve()` leftovers, not as `${{Postgres.DATABASE_URL}}` references.

Exactly five bootstrap variables live on each service. Enter them in the Railway dashboard. Declare each with `preserve()` in [`.railway/railway.ts`](templates/railway.ts) so `railway config apply` keeps the dashboard value and does not wipe it.

| Name | What it is |
| --- | --- |
| `INFISICAL_SITE_URL` | Infisical instance (`https://app.infisical.com` or the self-hosted origin) |
| `INFISICAL_CLIENT_ID` | Universal-auth machine identity |
| `INFISICAL_CLIENT_SECRET` | That identity's secret |
| `INFISICAL_PROJECT_ID` | That app's Infisical project. Same value as the committed `.infisical.json` `workspaceId`. Each app has its own project |
| `INFISICAL_ENVIRONMENT` | Infisical env slug for this Railway environment (production slug on the production service). Read the slug in Infisical before you type it. A dev or staging slug on a production service injects the wrong database |

`start.sh` exits 1 if any of the five is empty, logs in, then `exec infisical run`. The process sees Infisical's secrets. It does not see a copy of them stored on Railway.

**Also allowed on the Railway service, and only these:** non-secret platform and role flags.

- `PROCESS_ROLE` (`api`, `worker`, `sockets`, `all`) or `RUN_WORKERS`
- `PORT`, `NODE_OPTIONS`
- `REDIS_FAMILY=0` (dual-stack). Railway private DNS can resolve IPv6-only on older environments. IPv4-only (`REDIS_FAMILY=4`) fails there
- Internal upstreams: `http://<service>.railway.internal:<port>`. A public API URL from another service on the same project loops through the edge
- Host-owned public origins: `API_PUBLIC_URL`, `CORS_ALLOWED_ORIGINS`, and the same kind of public URL

**Do not put these on Railway:** `DATABASE_URL`, `REDIS_URL`, JWT or session secrets, S3 keys, third-party API keys, or any other app secret or connection string. Those live in Infisical. `infisical run` injects them at start.

`infisical run` overwrites a host variable when Infisical has the same name. Keep host-owned public URLs out of Infisical, or save the host value and export it again inside the injected command (the `VITE_API_URL` build pattern below).

Do not declare Railway `postgres()`. App databases are external (Neon, Supabase, Cloud SQL). The URL is an Infisical secret. Declare Railway `redis()` only when this project already uses Railway Redis. Railway's managed database is Redis. Managed Redis HA is not a Valkey fork (a self-managed Valkey image would be a different service, and this recipe does not use one).

## What it sets up

1. **Project** linked to the repo. GitHub source `github("<owner>/<repo>", { branch: "main" })`. A push builds and deploys that source. It does not apply IaC.
2. **`.railway/railway.ts`** applied by hand: `railway config plan`, owner review, `railway config apply`.
3. **API and worker** from one Dockerfile at `apps/<app>/Dockerfile`. Build context is the repo root (`rootDirectory: "/"`) so Yarn workspaces resolve. The worker has no public domain.
4. **Five Infisical bootstrap variables** per service, plus the non-secret flags above.
5. **`start.sh` / `migrate.sh`** in the image. Migrations are a pre-deploy command or a one-shot service, both running `migrate.sh` so the database URL comes from Infisical.
6. **Private networking** between services (`*.railway.internal`) and a custom domain attached with `railway domain` before it is listed in the TypeScript file (`port: 0` follows `PORT`).

`railway.json` and `railway.toml` are legacy per-service config. Railway deprecated them. Existing files stop being read on 2027-01-01. Do not add one. New services use `.railway/railway.ts`.

Templates:

| Path | Purpose |
| --- | --- |
| [`templates/railway.ts`](templates/railway.ts) | Copy to `.railway/railway.ts`. Bootstrap `preserve()`, Dockerfile build, worker drain |
| [`templates/Dockerfile`](templates/Dockerfile) | `node:24-bookworm-slim`, pinned Infisical CLI tarball, `start.sh` as the command |
| [`templates/start.sh`](templates/start.sh) | Copy to `apps/<app>/start.sh` |
| [`templates/migrate.sh`](templates/migrate.sh) | Copy to `apps/<app>/migrate.sh` |

Login and inject flags also live in [infisical.md](../yarn-monorepo-scaffold/add-app/references/infisical.md). The five names match the GKE bootstrap Secret in [gcp-gke-infra](../gcp-gke-infra/RECIPE.md).

## Prerequisites

- Railway CLI (`railway`) and a Railway account. Owner approval before `railway config apply`, a domain, or a new Redis.
- The app listens on `0.0.0.0` and `process.env.PORT`.
- One Infisical project per app. `.infisical.json` `workspaceId` is `INFISICAL_PROJECT_ID`.
- A machine identity (universal auth) whose client id and secret you can paste into the Railway dashboard once. Never commit them.
- Yarn workspace names (`@<scope>/<app>`) when this repo is the monorepo.

## Secrets and where they live (names only)

Never print values. Never commit the five bootstrap values. `preserve()` stores no value in git.

| Name | Lives in | Used by |
| --- | --- | --- |
| The five `INFISICAL_*` bootstrap vars | Railway dashboard service variables. `preserve()` in `.railway/railway.ts` | `start.sh` / `migrate.sh` |
| `DATABASE_URL`, `REDIS_URL`, JWT, S3, API keys | That app's Infisical project, env slug = `INFISICAL_ENVIRONMENT` | The process after `infisical run` |
| `PROCESS_ROLE`, `PORT`, `NODE_OPTIONS`, `REDIS_FAMILY`, `API_PUBLIC_URL`, `CORS_ALLOWED_ORIGINS`, `http://<service>.railway.internal:<port>` | Railway service variables (plain strings, not secrets) | The process, and Vite/Next only when a public URL must win over Infisical at image build |

## Ordered steps

### A. Project and the TypeScript file

1. Link the project from the repo root:

   ```bash
   railway link --project <project>
   railway status --json
   ```

2. Copy [`templates/railway.ts`](templates/railway.ts) to `.railway/railway.ts`. Fill `<owner>/<repo>`, service names, and domains. Spread `infisicalBootstrap()` on every service. Do not add `DATABASE_URL` or `REDIS_URL` to `env`.
3. If the project **already** has Railway Redis or a volume, declare that `redis()` and `volume()` in the file before the first apply. Leaving them out deletes them. A new project that does not use Railway Redis leaves them out.
4. Plan, then apply only after the owner accepts that plan:

   ```bash
   railway config plan
   railway config apply
   ```

   A later `git push` rebuilds services whose `watchPatterns` match. It does not re-apply `.railway/railway.ts`.

### B. Image, start, and the five bootstrap vars

1. Copy [`templates/Dockerfile`](templates/Dockerfile) to `apps/<app>/Dockerfile`. Copy [`templates/start.sh`](templates/start.sh) and [`templates/migrate.sh`](templates/migrate.sh) next to it and `chmod +x` them. The Dockerfile path in `railway.ts` is `apps/<app>/Dockerfile`. Root directory stays `/`.
2. `watchPatterns` cover `apps/<app>/**`, `packages/**`, `package.json`, `yarn.lock`, `.yarnrc.yml`, and `tsconfig.base.json`, plus the Dockerfile.
3. `start` is `./apps/<app>/start.sh`. Railway runs that path with no shell, so the file must be executable. `PROCESS_ROLE` (`api`, `worker`, `sockets`, `all`) or `RUN_WORKERS` selects the process inside the app. The worker service sets `PROCESS_ROLE=worker` and has no `domains`.
4. Health check is `/health` or `/api/health`, `healthcheckTimeout: 300`. Restart is `ON_FAILURE` with 10 retries. The worker sets `overlapSeconds` and `drainingSeconds` so the previous replica drains on SIGTERM instead of dying mid-job.
5. In the Railway dashboard, set the five bootstrap variables on **each** service (api and worker each have their own). `INFISICAL_PROJECT_ID` matches that app's `.infisical.json`. `INFISICAL_ENVIRONMENT` is the slug for this Railway environment. Confirm the slug. Do not point production at `dev` or `staging`.
6. Re-apply after the `preserve()` keys exist so the file and the dashboard agree. Apply keeps the dashboard values. It does not copy them into git.

`start.sh` copies the client id and secret into `INFISICAL_UNIVERSAL_AUTH_CLIENT_ID` and `INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET`, logs in without those values on argv, checks the token is non-empty, unsets the client id and secret, then `exec infisical run`.

### C. Migrations

Pick one. Both run `migrate.sh`, which is the same login as `start.sh` and then the app migrate command under `infisical run`.

- **Pre-deploy** on the API service only: `preDeployCommand` `./apps/<app>/migrate.sh`. The worker does not migrate.
- **One-shot service:** same image, `start` `./apps/<app>/migrate.sh`, `restartPolicyType: "NEVER"`, no public domain, same five bootstrap variables.

Do not point a migration at a Railway `DATABASE_URL` variable. The URL is in Infisical.

### D. Private networking and Redis

Service-to-service HTTP uses the private hostname:

```text
http://<service>.railway.internal:<port>
```

Put that on the caller as a plain variable (`API_UPSTREAM` or the name the app already reads). Do not send that hop through the public domain.

`REDIS_FAMILY=0` on every service that opens Redis. The Redis URL itself still comes from Infisical, whether the server is Railway Redis or an external one.

Browsers cannot resolve `*.railway.internal`. The browser uses `API_PUBLIC_URL`.

### E. Custom domains

1. Attach the hostname first:

   ```bash
   railway domain <domain> --service <api> --json
   ```

2. Add the DNS records the CLI prints.
3. Then list it in `.railway/railway.ts` as `{ domain: "<domain>", port: 0 }` and apply. `port: 0` follows `PORT`. Listing a domain that `railway domain` has not created yet does not register it.

### F. Web images that inline env at build time

Vite and Next bake public env into the client bundle at `docker build`. Railway passes a service variable into the build only when the Dockerfile declares it as `ARG`.

Declare the five bootstrap names as `ARG`. Do not also set them as `ENV`. `ENV` keeps the client id and secret in an image layer. The build stage runs the same login as `start.sh`, then `infisical run` around the web build.

`infisical run` overwrites a same-named host variable. When the host must win (a Railway `VITE_API_URL` that is not the value stored in Infisical), capture it and export it again inside the injected command:

```sh
host_vite_api_url="${VITE_API_URL-}"
exec infisical run \
  --token "$INFISICAL_TOKEN" \
  --projectId "$INFISICAL_PROJECT_ID" \
  --env "$INFISICAL_ENVIRONMENT" \
  --recursive \
  -- sh -c 'if [ -n "$1" ]; then export VITE_API_URL="$1"; fi; exec yarn workspace @<scope>/<app> build' \
  sh "$host_vite_api_url"
```

An empty host value leaves Infisical's value. Do not pass `NEXT_PUBLIC_*` or `VITE_*` secrets as `ENV` in the runtime stage.

### G. Staging

A `staging` Railway environment is a second copy of the services, not a second Infisical project, unless the app already has one project per environment. Set `INFISICAL_ENVIRONMENT` on the staging services to the staging slug. Read the slug. Do not reuse the production slug. Do not share the production database by pointing staging at the production Infisical env.

## How to verify it works

- [ ] `.railway/railway.ts` has `preserve()` for the five bootstrap names on every service, and no `DATABASE_URL`, `REDIS_URL`, or API key.
- [ ] `railway config plan` shows no delete of an existing Redis or volume. Apply ran only after that plan was accepted.
- [ ] A push to `main` deploys the GitHub source. It does not change service variables.
- [ ] The dashboard on each service has the five bootstrap vars and only non-secret flags besides those. `INFISICAL_ENVIRONMENT` is the slug you meant.
- [ ] `start.sh` fails closed when any bootstrap var is empty, and a healthy deploy answers `/health` or `/api/health`.
- [ ] The worker has no public domain. Another service calls it, or it calls the API, at `http://<service>.railway.internal:<port>`.
- [ ] `REDIS_FAMILY` is `0` wherever the app opens Redis.
- [ ] Migrations ran through `migrate.sh` (pre-deploy or a `NEVER` service), and the database URL was not a Railway variable.
- [ ] A custom domain was created with `railway domain` before it appeared in `railway.ts`, with `port: 0`.
- [ ] No `railway.json` or `railway.toml` was added. No GitHub Actions workflow deploys Railway.

## How to undo it

1. If nothing was applied: delete `.railway/railway.ts` and unlink the directory.
2. Delete a service only after the owner names it:

   ```bash
   railway service delete --service <service> --environment <environment> --yes --json
   ```

3. Remove the custom domain with `railway domain delete` after the same confirmation.
4. Do not delete a Railway Redis or its volume by dropping them from `.railway/railway.ts` unless the owner wants that data gone. Apply deletes omitted resources.
5. Leave the Infisical project until the owner asks. The services still need it.

## Anti-patterns

- `DATABASE_URL`, `REDIS_URL`, or any app secret as a Railway variable or as a non-`preserve` value in `.railway/railway.ts`.
- `postgres()` for an app database that already lives in Neon, Supabase, or Cloud SQL.
- Dropping an existing `redis()` or `volume()` from the file and applying.
- A new `railway.json` or `railway.toml`.
- A GitHub Actions workflow that runs `railway up`. Deploys come from the GitHub source on the service.
- Proxying service-to-service traffic through the public hostname.
- `INFISICAL_ENVIRONMENT` set to the wrong slug.
- The five bootstrap vars as `ENV` in a web image build. `ARG` only, for that stage's `RUN`.
