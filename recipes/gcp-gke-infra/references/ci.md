# GKE deploy CI

Copy the GitHub Actions shape from `.github/workflows/deploy-gke-prod.yml` in the canonical reference repo (canonical source, named once; the file is not in blitz). Do not invent a Cloud Run deploy, a Terraform apply inside the workflow, or a different auth path. The deployment names are an input: roll out the deployment directories this repo's k8s tree already defines. Do not add directories to match another product.

Helpers the workflow calls:

- `scripts/ci/k8s-wait-rollout.sh` for a normal Deployment
- A slot-planner script only when this repo already has writer slots that must pin the live image. Do not add that script to a repo that does not have those slots.

The steps below are the workflow. Do not open a README in the canonical tree for a second checklist.

## Do not copy the wrong workflow

A repo may contain more than one GKE workflow. Copy the file whose gate and secrets are `PROD_DEPLOY_ENABLED`, `WIF_PROVIDER`, and `DEPLOY_CI_SA_EMAIL`, and whose manifests are this repo's k8s tree.

Do not copy a workflow that shares the filename `deploy-gke-prod.yml` but deploys a different cluster under different secret names (`*_DEPLOY_ENABLED`, `*_WIF_PROVIDER`, `*_DEPLOY_CI_SA_EMAIL`). One other workflow inlines `NEXT_PUBLIC_*` at web build time. The body below leaves public env empty at build.

## Trigger and gate

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: deploy-gke-prod
  cancel-in-progress: false
```

An optional workload family, only when this repo already has one, takes a `workflow_dispatch` input (boolean, default false). Do not add that input for a family this repo does not have.

Every job is skipped unless the Actions **variable** is exactly `true`:

```yaml
jobs:
  build-<image>:
    if: ${{ vars.PROD_DEPLOY_ENABLED == 'true' }}
```

Unset or any other value means no build, no migrate, no deploy. Put the same `if` on every job, including migrate and rollout. An optional family adds a second clause: `vars.<FAMILY>_DEPLOY_ENABLED == 'true'` or (`workflow_dispatch` and that family's input).

## Permissions and Workload Identity

```yaml
permissions:
  contents: read
  id-token: write
```

`id-token: write` is what lets `google-github-actions/auth` mint the OIDC token. Do not add a JSON key.

GitHub names (no values in the workflow or in git):

| Kind | Name | Role |
| --- | --- | --- |
| Secret | `WIF_PROVIDER` | `terraform output -raw wif_provider` |
| Secret | `DEPLOY_CI_SA_EMAIL` | `terraform output -raw deploy_ci_sa_email` |
| Variable | `GCP_PROJECT_ID` | Artifact Registry project. Required. |
| Variable | `PROD_DEPLOY_ENABLED` | `true` or the workflow no-ops |
| Secret | `GCP_PROJECT_ID` | Optional fallback if the variable is unset |

Set those with the GitHub CLI from this repo. Pipe the terraform outputs. Do not open the GitHub website, and do not print the secret values.

```bash
terraform output -raw wif_provider | gh secret set WIF_PROVIDER
terraform output -raw deploy_ci_sa_email | gh secret set DEPLOY_CI_SA_EMAIL
printf '%s' '<project-id>' | gh variable set GCP_PROJECT_ID
printf '%s' 'true' | gh variable set PROD_DEPLOY_ENABLED
gh secret list
gh variable list
```

`gh secret list` and `gh variable list` confirm names only. Add `--repo <owner>/<repo>` when the command is not run inside that checkout. Read the workflow from `.github/workflows/deploy-gke-prod.yml` in the repo, not from the GitHub website.

An optional family, only if this repo has one, uses its own `*_DEPLOY_ENABLED` variable. Do not create that variable for a family this repo does not have. Set it the same way: `printf '%s' 'true' | gh variable set <FAMILY>_DEPLOY_ENABLED`.

Workflow env prefers the variable and falls back to the secret:

```yaml
env:
  PROJECT_ID: ${{ vars.GCP_PROJECT_ID || secrets.GCP_PROJECT_ID }}
  REGION: us-east1
  CLUSTER: <cluster>          # this repo's cluster name
  NAMESPACE: <namespace>      # this repo's namespace
  AR: us-docker.pkg.dev/${{ vars.GCP_PROJECT_ID || secrets.GCP_PROJECT_ID }}/<repository_id>
```

Use this repo's cluster, namespace, and Artifact Registry repository id. Location stays multi-region `us` (`us-docker.pkg.dev`), not `us-east1-docker.pkg.dev`. Region for `get-gke-credentials` is `us-east1`.

Fail the job when `PROJECT_ID` is empty. An empty id produces an invalid tag `us-docker.pkg.dev//<repo>/...`.

Auth, gcloud, and Docker (same block on every job that builds or talks to the cluster):

```yaml
- uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: ${{ secrets.WIF_PROVIDER }}
    service_account: ${{ secrets.DEPLOY_CI_SA_EMAIL }}

- uses: google-github-actions/setup-gcloud@v2

- name: Configure Docker for Artifact Registry
  run: gcloud auth configure-docker us-docker.pkg.dev --quiet
```

Use the gcloud credential helper. A static `oauth2accesstoken` expires at about an hour and fails mid cache export. `deploy-ci` roles are `roles/container.developer`, `roles/artifactregistry.writer`, and `roles/iam.serviceAccountUser`.

kubectl, on migrate and deploy jobs only:

```yaml
- uses: google-github-actions/get-gke-credentials@v2
  with:
    cluster_name: ${{ env.CLUSTER }}
    location: ${{ env.REGION }}
    project_id: ${{ env.PROJECT_ID }}
```

## Checkout, build, push

Each image is its own job, not one matrix, so migrate can start when the image that runs migrations exists. Job names are `build-<image>` for the Dockerfiles this repo has. Do not add image jobs this repo does not ship.

Per build job:

1. Require `GCP_PROJECT_ID`.
2. `actions/checkout@v4`.
3. Free runner disk (`jlumbroso/free-disk-space`) so a monorepo multi-stage build does not fill the SSD. The canonical workflow turns tool caches, Android, dotnet, Haskell, and docker images on, and leaves `large-packages` and `swap-storage` off.
4. WIF auth, `setup-gcloud`, `gcloud auth configure-docker us-docker.pkg.dev --quiet`.
5. `docker/setup-buildx-action@v3`.
6. `docker/build-push-action@v6` with `context: .`, `platforms: linux/amd64`, `push: true`.

Tag scheme. `<image>` is the Artifact Registry image name this repo uses:

```yaml
tags: |
  ${{ env.AR }}/<image>:${{ github.sha }}
  ${{ env.AR }}/<image>:latest
cache-from: |
  type=gha
  type=registry,ref=${{ env.AR }}/<image>:buildcache
cache-to: |
  type=gha,mode=max
  type=registry,ref=${{ env.AR }}/<image>:buildcache,mode=max
```

Rollouts pin `${{ github.sha }}`. `:latest` is extra. `buildcache` is the cache tag, not a deploy tag.

A web image (`apps/<app>/Dockerfile`) gets no `NEXT_PUBLIC_*` build-args. The pod loads Infisical at start.

Map each image to `apps/<app>/Dockerfile` and to the workloads in this repo's k8s tree that pin it. Several Deployments may share one image. An optional family stays behind its gate.

## Migrate Job before any rollout

`migrate` needs the build job that pushed the image the Job runs. It overlaps the other image builds. Nothing that serves traffic deploys until this job succeeds.

Use this repo's Job manifest. The file shape is `infra/gcp/k8s/<migrate-job>/job.yaml`. A second migrate Job exists only when this repo already has a second database family.

```yaml
- name: Run migrate Job
  run: |
    set -euo pipefail
    if ! kubectl get namespace "$NAMESPACE" &>/dev/null; then
      echo "::warning::Skipping migrate - namespace ${NAMESPACE} missing"
      exit 0
    fi
    # The bootstrap Secret this repo mounts. Match the manifest.
    if ! kubectl get secret <infisical-bootstrap-secret> -n "$NAMESPACE" &>/dev/null; then
      echo "::warning::Skipping migrate - Infisical bootstrap secret missing"
      exit 0
    fi

    IMAGE="${AR}/<image>:${{ github.sha }}"
    kubectl delete job <job-name> -n "$NAMESPACE" --ignore-not-found
    sed "s|image: .*<repository_id>/<image>:.*|image: ${IMAGE}|" infra/gcp/k8s/<migrate-job>/job.yaml \
      | kubectl apply -f -
```

The `sed` pattern and the Job name must match this repo's manifest. A missing namespace or a missing bootstrap Secret warns and exits 0 so a first apply can land before CI. A Job that exists and fails must fail the workflow.

Do not use `kubectl wait --for=condition=complete`. That condition ignores `Failed` and sits until timeout. Poll `.status.failed` and `.status.succeeded` for 20 minutes (`deadline=$((SECONDS + 1200))`, `sleep 2`). On failure or timeout, dump `kubectl logs job/<name> --all-containers --tail=200` and `kubectl describe job`. Exit 1.

## BackendConfig, then rollouts

`apply-backendconfigs` has no `needs`. Deploy jobs `needs` it so health-check config is applied before pods roll. A path or port drift must not send GCE NEG checks at `/`.

Apply this repo's BackendConfig manifest. The file shape is `infra/gcp/k8s/ingress/backendconfigs.yaml`. Skip with a warning when the namespace is missing.

Do not apply the Ingress on every deploy. Ingress is a one-time apply after the reserved IP and Origin cert exist (see [kubernetes.md](kubernetes.md)). Do not apply `k8s/rbac/` from this job. `deploy-ci` cannot create those Roles. Apply them once as cluster-admin.

Job order on `main`:

```text
build-<image>     parallel, one job per image this repo ships
migrate           needs the migrator image
apply-backendconfigs
deploy-*          needs that image's build, migrate, and apply-backendconfigs
```

Version skew across images is accepted. No workload deploys until migrate succeeds. One deploy job also `needs` another deploy job when that workload is gated on the other family. Add that extra edge only when this repo has the same dependency.

## Which deployments roll out

The list is whatever deployment directories (or Deployment names) this repo defines. Discover them from the k8s tree. Do not paste another product's matrix into a repo whose tree is different, and do not invent directories to match one.

A matrix of Deployments that share one image uses `fail-fast: false`. A slot planner is not `k8s-wait-rollout.sh`. Copy a slot script only when this repo already has those slots: check out the Node version in `.nvmrc`, set one public origin env var (not a secret), and run the script. That script plans writer slots, pins the live image so apply does not Recreate it, then waits.

Normal rollout for one Deployment:

```yaml
- name: Deploy
  env:
    DEPLOY: <deployment>
    CONTAINER: <container>
    MANIFEST: infra/gcp/k8s/<deployment>
    IMAGE: ${{ env.AR }}/<image>:${{ github.sha }}
  run: bash scripts/ci/k8s-wait-rollout.sh
```

`NAMESPACE` comes from workflow `env`. The script requires `NAMESPACE`, `DEPLOY`, `CONTAINER`, `MANIFEST`, and `IMAGE`. `ROLLOUT_TIMEOUT` defaults to `15m`. `GITHUB_SHA` is the target. The default `GITHUB_TOKEN` (from `contents: read`) is used only to ask GitHub whether the deployed SHA is already ahead of this commit. If compare status is `ahead`, the script exits 0 and does not roll backward.

Then, in order:

1. `kubectl apply -f "$MANIFEST"`.
2. `kubectl set image "deployment/${DEPLOY}" "${CONTAINER}=${IMAGE}" -n "$NAMESPACE"`.
3. If the Deployment condition is `Progressing=False=ProgressDeadlineExceeded`, `kubectl rollout restart` so a stuck surge (`maxSurge: 1`) can start a new ReplicaSet.
4. `kubectl rollout status deployment/${DEPLOY} --timeout=15m`.
5. On failure, dump deploy, ReplicaSets, pods, events, and the last logs. If the progress deadline was exceeded, restart once and wait again. Then exit 1.

Copy `scripts/ci/k8s-wait-rollout.sh` with the workflow. Do not replace it with a bare `kubectl rollout status`.

## What the workflow must not do

- No `terraform apply`, plan, or state access. WIF and the cluster already exist.
- No app secrets in the image. No Docker build-args for `DATABASE_URL`, `REDIS_URL`, Infisical client credentials, or `NEXT_PUBLIC_*`. Pods pull secrets at start.
- No Infisical values in workflow `env`. Workflow env is `PROJECT_ID`, `REGION`, `CLUSTER`, `NAMESPACE`, and `AR` only. A slot job may add one public origin URL. Do not set `*_INFISICAL_*` or `NEXT_PUBLIC_*` as Actions variables or secrets. Those live in Infisical and in the cluster bootstrap Secrets.
- No JSON key for GCP. Auth is `WIF_PROVIDER` plus `DEPLOY_CI_SA_EMAIL`.
- No Cloudflare DNS edits and no Railway teardown.
- No `kubectl wait --for=condition=complete` on the migrate Job.
- No applying `*.example.yaml` or files that still contain `REPLACE_ME`.
- No second pipeline (Cloud Run `gcloud run services update`, Helm, or a hand-rolled SSH deploy) beside this workflow.
