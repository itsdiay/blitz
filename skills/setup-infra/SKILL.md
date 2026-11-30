---
name: setup-infra
description: "Copies an existing GCP Terraform and Kubernetes setup for Postgres, Redis, and GKE. Use when provisioning Cloud SQL, Memorystore, or cluster deploys."
---

# Set up infra

Copy the Terraform modules and Kubernetes manifests. Do not write a new Postgres, Redis, or Kubernetes design.

Canonical source, named once: the canonical reference repo, tree `infra/gcp/`. If the target repo already has an infra root, keep that root and its resource names. Do not rename them onto the canonical names, and do not add workloads the repo does not have.

Details:

- Postgres, VPC private services, and URLs: [references/postgres.md](references/postgres.md)
- Memorystore and the stunnel public proxy: [references/redis.md](references/redis.md)
- GKE workloads, Infisical bootstrap, and the kubernetes provider: [references/kubernetes.md](references/kubernetes.md)
- Global IP, Cloudflare DNS, and origin TLS: [references/custom-domains.md](references/custom-domains.md)
- GitHub Actions GKE deploy (copy `.github/workflows/deploy-gke-prod.yml`): [references/ci.md](references/ci.md)

## Order

1. Copy `infra/gcp/bootstrap/` and apply it once. It creates the GCS state bucket. Record the bucket name. Do not recreate that bucket later.
2. Copy `infra/gcp/envs/prod/` (`versions.tf`, `backend.tf`, `variables.tf`, `main.tf`, `outputs.tf`, `sizing.tf`). Init with the bootstrap bucket. Apply VPC, Cloud NAT, and private services access before the data plane.
3. Copy modules and call them from `envs/prod/main.tf` with `count = var.enable_infra ? 1 : 0`: `modules/cloud_sql_postgres`, `modules/memorystore_redis`, `modules/redis_public_proxy`, `modules/gke_autopilot`, `modules/artifact_registry`.
4. Put connection strings in Infisical with `infisical secrets set` (value in a `0600` file, `--projectId`, `--env`, `--path /`, `--silent`). Private URLs for pods, public URLs for laptops. See the URL rule below and [../add-app/references/infisical.md](../add-app/references/infisical.md). Do not use the Infisical website.
5. Copy `infra/gcp/k8s/` for the workloads this repo runs. Apply order, probes, and private Service DNS: [references/kubernetes.md](references/kubernetes.md). Reserve the global IP and origin certificate before the Ingress: [references/custom-domains.md](references/custom-domains.md). Images come from Artifact Registry. The rollout workflow is [references/ci.md](references/ci.md). Do not invent a second pipeline.

## Layout to copy

```text
infra/gcp/
  bootstrap/                 # one-time GCS state bucket
  envs/prod/                 # the apply target
  modules/cloud_sql_postgres/
  modules/memorystore_redis/
  modules/redis_public_proxy/
  modules/gke_autopilot/
  modules/artifact_registry/
  k8s/                       # kubectl manifests
```

This skill and the references below are the procedure. Copy the Terraform and YAML from the canonical tree. Do not open a README in that tree as a second checklist.

## Providers and the enable switch

Copy `infra/gcp/envs/prod/versions.tf`:

```hcl
terraform {
  required_version = ">= 1.5"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 5.0" }
    random = { source = "hashicorp/random", version = "~> 3.0" }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
```

`variable "enable_infra"` (default `true`) gates data-plane modules. `variable "deletion_protection"` (default `true`) is passed into Cloud SQL. `variable "labels"` is a map (`app`, `env`, `managed`) merged with a role label on each module. `variable "region"` defaults to `us-east1`. Copy `infra/gcp/envs/prod/variables.tf`.

Module calls use `count`:

```hcl
module "sql_app" {
  source = "../../modules/cloud_sql_postgres"
  count  = var.enable_infra ? 1 : 0
  # ...
}
```

Reference outputs as `module.sql_app[0].private_ip_address`. `sql_app` is the primary database module. Add another `sql_<role>` module only for a database this repo's apps already use.

## State bucket, WIF, Artifact Registry

Keep these short. They exist so deploys can run. Copy the canonical resources; do not invent replacements.

**State.** `infra/gcp/bootstrap/main.tf` creates `google_storage_bucket` named `"${var.project_id}-tfstate-${random_id.suffix.hex}"` with `versioning`, `uniform_bucket_level_access`, `public_access_prevention = "enforced"`, and `lifecycle { prevent_destroy = true }`. `infra/gcp/envs/prod/backend.tf` commits only the prefix:

```hcl
terraform {
  backend "gcs" {
    prefix = "envs/prod"
  }
}
```

Init with `terraform init -backend-config="bucket=<tfstate_bucket from bootstrap>"`. Do not commit a `backend.hcl`, a filled `terraform.tfvars`, or `*.tfstate`. `infra/gcp/.gitignore` already ignores `*.tfvars` (keeps `*.tfvars.example`), `*.tfstate`, `.terraform/`, `sql-passwords.local.json`, and `*.local.env`.

Do not recreate a deleted state bucket. A new bucket does not contain the old state. If the bucket is gone, recover it from GCS versioning or a backup. Do not `terraform apply` a second bootstrap to "start clean" against live Cloud SQL and Memorystore.

**WIF.** Copy the `google_iam_workload_identity_pool` `github-actions`, provider `github`, and `google_service_account` `deploy-ci` from `infra/gcp/envs/prod/main.tf`. They are created when `var.github_org` is non-empty. Roles on `deploy-ci`: `roles/container.developer`, `roles/artifactregistry.writer`, `roles/iam.serviceAccountUser`. Outputs `wif_provider` and `deploy_ci_sa_email` go to GitHub Actions secrets `WIF_PROVIDER` and `DEPLOY_CI_SA_EMAIL` via `gh secret set`. Variable `GCP_PROJECT_ID` and gate `PROD_DEPLOY_ENABLED` are GitHub Actions variables set with `gh variable set`. Commands: [references/ci.md](references/ci.md). Read `.github/workflows/deploy-gke-prod.yml` from that canonical source (that file is not in blitz), not from the GitHub website. Steps and the YAML that is easy to get wrong: [references/ci.md](references/ci.md). Deployment names come from this repo's k8s tree.

**Artifact Registry.** Copy `infra/gcp/modules/artifact_registry` (`google_artifact_registry_repository`, `format = "DOCKER"`). The canonical call uses `location = "us"` and `repository_id` set to this repo's registry id. Grant `roles/artifactregistry.reader` to the default Compute Engine service account or Autopilot pods fail image pull. Image prefix shape: `us-docker.pkg.dev/<project_id>/<repository_id>/<image>:<sha>`.

## Private vs public URLs

One flag, copied from the canonical apps. `USE_INTERNAL_NETWORK` defaults to true when unset. Local stage files set `false`.

| Where | Flag | URL |
| --- | --- | --- |
| GKE pod | `USE_INTERNAL_NETWORK=true` | `DATABASE_URL`, `REDIS_URL` (private IP) |
| Laptop | `USE_INTERNAL_NETWORK=false` | `DATABASE_PUBLIC_URL`, `REDIS_PUBLIC_URL` |

Put that pod line on each in-cluster Deployment this repo has. One example is `infra/gcp/k8s/<deployment>/deployment.yaml`. The app resolver lives in `apps/<app>/src/env.ts`. Do not add a second switch.

## When this repo already differs

Keep the target's existing choices. Do not rename them onto the canonical tree, and do not create both.

- Infra root may already be `infra/<name>/` instead of `infra/gcp/`. Keep it.
- VPC, subnet CIDR, cluster name, registry id, instance names, and Redis names stay whatever this repo already uses. Copy the module shape. Do not add a database this repo's apps do not use.
- The canonical tree applies kubectl YAML and has no kubernetes provider. If the target already creates the namespace and Infisical Secrets in Terraform, keep that provider. Do not create both.
- The canonical tree sets `USE_INTERNAL_NETWORK=true` on each in-cluster Deployment. If the target already sets only `PROCESS_ROLE` and `PORT` because the flag defaults to true, keep that.
- The canonical API list includes `secretmanager.googleapis.com`. Keep that list when you copy the canonical tree. If the target already omitted it, do not add it as a drive-by.
- The GKE module may already live outside this repo's infra root. Keep that module path. Do not add a second copy.

## Anti-patterns

- A second Redis (a hand-rolled VM, a Helm chart, or Memorystore without AUTH) beside `modules/memorystore_redis` and `modules/redis_public_proxy`.
- A simpler Postgres (public IP only, SSL optional, no private services peering).
- Secrets in git: `terraform.tfvars` passwords, `backend.hcl`, PEMs, Redis `auth_string`, Infisical client secrets, `sql-passwords.local.json`.
- Secrets baked into images. Web images build with empty public stubs. Pods load Infisical at start (`start.sh`: `infisical login`, then `infisical run`).
- Recreating a deleted state bucket, or `terraform destroy` on the bootstrap bucket (`prevent_destroy` is there on purpose).
- Copying a Cloud Run module. The runtime is GKE Autopilot.
