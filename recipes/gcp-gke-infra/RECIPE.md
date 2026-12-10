# Recipe: GCP GKE infra

End-to-end setup for an app from [yarn-monorepo-scaffold](../yarn-monorepo-scaffold/RECIPE.md) (or a standalone service that already has a Dockerfile): **GCP Terraform** for the state bucket, VPC, Cloud SQL, Memorystore, and GKE Autopilot, then Kubernetes workloads, Infisical wiring, and the GitHub Actions deploy. The Railway alternative is [railway-infra](../railway-infra/RECIPE.md).

```text
infra/gcp/bootstrap/          GCS state bucket (once)
        │
        ▼
infra/gcp/envs/prod/          VPC, NAT, private services
  modules: Cloud SQL, Memorystore, redis proxy,
           GKE Autopilot, Artifact Registry, WIF
        │
        ▼
Infisical                     private URLs for pods, public URLs for laptops
        │
        ▼
infra/gcp/k8s/                namespace, migrate Job, Deployments, Ingress
        │
        ▼
.github/workflows/deploy-gke-prod.yml
```

## What it sets up

1. **Terraform state** in a versioned GCS bucket. Create it once. Do not recreate it.
2. **Prod environment** (`envs/prod`) with VPC, Cloud NAT, and private services access before the data plane.
3. **Cloud SQL Postgres**, **Memorystore**, the **stunnel public Redis proxy**, **GKE Autopilot**, and **Artifact Registry**, gated by `enable_infra`.
4. **Infisical** connection strings (private for pods, public for laptops) and the in-cluster bootstrap Secret.
5. **Kubernetes** workloads for processes this repo actually runs, plus the global IP, Cloudflare origin cert, and Ingress.
6. **GitHub Actions** deploy via Workload Identity Federation. No JSON key in the repo.

Copy the modules and manifests. Do not write a new Postgres, Redis, or Kubernetes design.

## The bootstrap rule

**App secrets never go in the cluster.** Not in the bootstrap Secret, not in any other Kubernetes Secret or ConfigMap, and not as inline `env:` values on a Deployment.

The bootstrap Secret has exactly five keys. They are the same five Railway stores as dashboard variables ([railway-infra](../railway-infra/RECIPE.md)). Only the home of those five changes.

| Key | What it is |
| --- | --- |
| `INFISICAL_SITE_URL` | Infisical instance |
| `INFISICAL_CLIENT_ID` | Universal-auth machine identity |
| `INFISICAL_CLIENT_SECRET` | That identity's secret |
| `INFISICAL_PROJECT_ID` | That app's Infisical project (`.infisical.json` `workspaceId`) |
| `INFISICAL_ENVIRONMENT` | Infisical env slug for this cluster. Confirm the slug. A dev or staging slug on a production pod injects the wrong database |

`start.sh` reads those five, logs in, and `infisical run` injects the rest. `DATABASE_URL`, `REDIS_URL`, JWT or session secrets, and API keys live in Infisical. Pods with `USE_INTERNAL_NETWORK=true` then select the private URLs Infisical already holds.

Inline `env:` on a Deployment is only non-secret runtime flags: `PROCESS_ROLE`, `PORT`, `USE_INTERNAL_NETWORK`. Nothing else.

Canonical source, named once: the canonical reference repo, tree `infra/gcp/`. If the target repo already has an infra root, keep that root and its resource names. Do not rename them onto the canonical names, and do not add workloads the repo does not have.

Details:

- Postgres, VPC private services, and URLs: [references/postgres.md](references/postgres.md)
- Memorystore and the stunnel public proxy: [references/redis.md](references/redis.md)
- GKE workloads, Infisical bootstrap, and the kubernetes provider: [references/kubernetes.md](references/kubernetes.md)
- Global IP, Cloudflare DNS, and origin TLS: [references/custom-domains.md](references/custom-domains.md)
- GitHub Actions GKE deploy: [references/ci.md](references/ci.md)

Templates (placeholders, not a second cluster design):

| Path | Purpose |
| --- | --- |
| [`templates/manifests/`](templates/manifests/) | Namespace, bootstrap Secret example, ServiceAccount, Deployment, Service, migrate Job, BackendConfig, Ingress, kustomization, optional kubernetes provider |

Infisical CLI flags and `start.sh`: [yarn-monorepo-scaffold infisical.md](../yarn-monorepo-scaffold/add-app/references/infisical.md).

## Prerequisites

- A GCP project you can apply Terraform in, and `gcloud` / `terraform` `>= 1.5` on the operator machine.
- The app repo from the monorepo recipe (or an existing Dockerfile and `start.sh`).
- Infisical project per app (`.infisical.json` `workspaceId`). Do not use the Infisical website for secret writes.
- A GitHub repo that will hold `deploy-gke-prod.yml`, and permission to set Actions secrets and variables.
- Cloudflare (or the DNS you already use) when you attach a custom domain.
- Owner approval before `terraform apply`, DNS changes, or the first production deploy.

## Secrets and where they live (names only)

Never print values. Never commit `terraform.tfvars` passwords, `backend.hcl`, PEMs, Redis `auth_string`, Infisical client secrets, or `sql-passwords.local.json`.

| Secret name | Lives in | Used by |
| --- | --- | --- |
| `DATABASE_URL` / `DATABASE_PUBLIC_URL` | Infisical | Pods (private) and laptops (public) |
| `REDIS_URL` / `REDIS_PUBLIC_URL` | Infisical | Pods (private) and laptops (stunnel) |
| The five `INFISICAL_*` bootstrap keys, and only those | Gitignored Kubernetes Secret (`<app>-infisical-bootstrap`), or Terraform when the target already creates it | `start.sh` / `migrate.sh` at pod start |
| `WIF_PROVIDER`, `DEPLOY_CI_SA_EMAIL` | GitHub Actions secrets (`gh secret set`) | Deploy workflow |
| `GCP_PROJECT_ID`, `PROD_DEPLOY_ENABLED` | GitHub Actions variables (`gh variable set`) | Deploy workflow |
| Origin cert PEMs | Outside git; Terraform variables only | Ingress pre-shared cert |

## Ordered steps

### A. State bucket, then the prod environment

1. Copy `infra/gcp/bootstrap/` and apply it once. It creates `google_storage_bucket` named `"${var.project_id}-tfstate-${random_id.suffix.hex}"` with versioning, uniform bucket access, `public_access_prevention = "enforced"`, and `lifecycle { prevent_destroy = true }`. Record the bucket name.
2. Copy `infra/gcp/envs/prod/` (`versions.tf`, `backend.tf`, `variables.tf`, `main.tf`, `outputs.tf`, `sizing.tf`). `backend.tf` commits only the prefix:

   ```hcl
   terraform {
     backend "gcs" {
       prefix = "envs/prod"
     }
   }
   ```

   Init with `terraform init -backend-config="bucket=<tfstate_bucket from bootstrap>"`. Do not commit a `backend.hcl`, a filled `terraform.tfvars`, or `*.tfstate`.
3. Copy `versions.tf` providers: `hashicorp/google` `~> 5.0`, `hashicorp/random` `~> 3.0`, `project = var.project_id`, `region = var.region` (default `us-east1`).
4. Apply VPC, Cloud NAT, and private services access before the data plane.
5. Do not recreate a deleted state bucket. A new bucket does not contain the old state. Recover it from GCS versioning or a backup. Do not `terraform apply` a second bootstrap to "start clean" against live Cloud SQL and Memorystore.

### B. Data plane and the cluster

Copy modules and call them from `envs/prod/main.tf` with `count = var.enable_infra ? 1 : 0`:

- `modules/cloud_sql_postgres`
- `modules/memorystore_redis`
- `modules/redis_public_proxy`
- `modules/gke_autopilot`
- `modules/artifact_registry`

```hcl
module "sql_app" {
  source = "../../modules/cloud_sql_postgres"
  count  = var.enable_infra ? 1 : 0
  # ...
}
```

Reference outputs as `module.sql_app[0].private_ip_address`. `sql_app` is the primary database. Add another `sql_<role>` module only for a database this repo's apps already use.

`variable "enable_infra"` (default `true`) gates those modules. `variable "deletion_protection"` (default `true`) is passed into Cloud SQL. `variable "labels"` is a map (`app`, `env`, `managed`) merged with a role label on each module.

**Artifact Registry.** `google_artifact_registry_repository`, `format = "DOCKER"`. The canonical call uses `location = "us"`. Grant `roles/artifactregistry.reader` to the default Compute Engine service account or Autopilot pods fail image pull. Image prefix: `us-docker.pkg.dev/<project_id>/<repository_id>/<image>:<sha>`.

**WIF.** Copy `google_iam_workload_identity_pool` `github-actions`, provider `github`, and `google_service_account` `deploy-ci` from `envs/prod/main.tf`. They are created when `var.github_org` is non-empty. Roles on `deploy-ci`: `roles/container.developer`, `roles/artifactregistry.writer`, `roles/iam.serviceAccountUser`. Commands for the GitHub secrets: [references/ci.md](references/ci.md).

### C. Infisical URLs

Put connection strings in Infisical with `infisical secrets set` (value in a `0600` file, `--projectId`, `--env`, `--path /`, `--silent`). Private URLs for pods, public URLs for laptops. Full flags: [infisical.md](../yarn-monorepo-scaffold/add-app/references/infisical.md).

One flag, copied from the canonical apps. `USE_INTERNAL_NETWORK` defaults to true when unset. Local stage files set `false`.

| Where | Flag | URL |
| --- | --- | --- |
| GKE pod | `USE_INTERNAL_NETWORK=true` | `DATABASE_URL`, `REDIS_URL` (private IP) |
| Laptop | `USE_INTERNAL_NETWORK=false` | `DATABASE_PUBLIC_URL`, `REDIS_PUBLIC_URL` |

Put that pod line on each in-cluster Deployment this repo has. The app resolver lives in `apps/<app>/src/env.ts`. Do not add a second switch.

### D. Workloads, domains, deploy

1. Copy `infra/gcp/k8s/` for the workloads this repo runs. Apply order, probes, and private Service DNS: [references/kubernetes.md](references/kubernetes.md). Manifest shapes are in [`templates/manifests/`](templates/manifests/).
2. Reserve the global IP and origin certificate before the Ingress: [references/custom-domains.md](references/custom-domains.md).
3. Copy `.github/workflows/deploy-gke-prod.yml` from the canonical tree (that file is not in blitz). Read it in the checkout, not on the GitHub website. Steps that are easy to get wrong: [references/ci.md](references/ci.md).
4. Images come from Artifact Registry. Do not invent a second pipeline. The pull-request check workflow stays typecheck/lint/test only ([ci-checks](../yarn-monorepo-scaffold/add-app/references/ci-checks.md)).

Pods load Infisical at start (`start.sh`: `infisical login`, then `infisical run`). Web images build with empty public stubs. Do not bake secrets into images.

## When this repo already differs

Keep the target's existing choices. Do not rename them onto the canonical tree, and do not create both.

- Infra root may already be `infra/<name>/` instead of `infra/gcp/`. Keep it.
- VPC, subnet CIDR, cluster name, registry id, instance names, and Redis names stay whatever this repo already uses. Copy the module shape. Do not add a database this repo's apps do not use.
- The canonical tree applies kubectl YAML and has no kubernetes provider. If the target already creates the namespace and Infisical Secrets in Terraform, keep that provider. Copy [templates/manifests/kubernetes-provider.tf](templates/manifests/kubernetes-provider.tf) only in that case. Do not create both.
- The canonical tree sets `USE_INTERNAL_NETWORK=true` on each in-cluster Deployment. If the target already sets only `PROCESS_ROLE` and `PORT` because the flag defaults to true, keep that.
- The canonical API list includes `secretmanager.googleapis.com`. Keep that list when you copy the canonical tree. If the target already omitted it, do not add it as a drive-by.
- The GKE module may already live outside this repo's infra root. Keep that module path. Do not add a second copy.

## How to verify it works

- [ ] `terraform init` uses the bootstrap bucket. No `backend.hcl` or filled tfvars is committed. `prevent_destroy` is set on the state bucket.
- [ ] VPC, NAT, and private services exist before Cloud SQL and Memorystore.
- [ ] `module.sql_app[0]` and Memorystore outputs are in Infisical as private and public URLs. Nothing from those outputs is in git, in the bootstrap Secret, in a ConfigMap, or in a Deployment `env:` list.
- [ ] The bootstrap Secret has the five `INFISICAL_*` keys and no other keys. `INFISICAL_ENVIRONMENT` is the production slug.
- [ ] A pod with `USE_INTERNAL_NETWORK=true` reaches private `DATABASE_URL` and `REDIS_URL`. A laptop with `false` uses the public URLs.
- [ ] Image pull works (`roles/artifactregistry.reader` on the node service account). The running image tag matches the Artifact Registry tag the workflow pushed.
- [ ] Migrate Job completes. Deployments become Ready. Ingress annotations match `terraform output` ([custom-domains](references/custom-domains.md)).
- [ ] GitHub Actions uses WIF (`WIF_PROVIDER`, `DEPLOY_CI_SA_EMAIL`). There is no JSON service-account key in the repo or in Actions secrets.
- [ ] `PROD_DEPLOY_ENABLED` is the only gate, and a pull-request workflow does not deploy.

## How to undo it

1. If nothing has been applied: delete the copied `infra/gcp/` tree and the deploy workflow.
2. To tear down an applied data plane, get owner approval for the exact `terraform destroy` plan. Destroy the env before you even think about the state bucket.
3. Do not `terraform destroy` the bootstrap bucket (`prevent_destroy` is there on purpose). Do not delete the bucket to "start clean" while Cloud SQL or Memorystore still exist.
4. Remove GitHub Actions secrets and variables when the workflow is gone. Revoke the deploy service account's roles if the account itself is removed.
5. Leave Infisical projects in place until the owner asks to delete them. Deleting a project deletes the secret history the pods still need.

## Anti-patterns

- A second Redis (a hand-rolled VM, a Helm chart, or Memorystore without AUTH) beside `modules/memorystore_redis` and `modules/redis_public_proxy`.
- A simpler Postgres (public IP only, SSL optional, no private services peering).
- Secrets in git, or secrets baked into images.
- `DATABASE_URL`, `REDIS_URL`, an API key, or any other app env var in the bootstrap Secret, in another Kubernetes Secret or ConfigMap, or as an inline Deployment `env:` entry. Inline env is `PROCESS_ROLE`, `PORT`, and `USE_INTERNAL_NETWORK` only.
- Recreating a deleted state bucket.
- Copying a Cloud Run module. The runtime is GKE Autopilot.
- Adding deploy jobs to the pull-request check workflow.
