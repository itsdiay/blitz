# Kubernetes

Copy `infra/gcp/modules/gke_autopilot` and `infra/gcp/k8s/` from the canonical source named in [RECIPE.md](../RECIPE.md). These manifests are that tree (canonical reference repo `infra/gcp/k8s/` plus the ingress address and certificate in `infra/gcp/envs/prod/main.tf`) with names replaced by placeholders. Do not write a new cluster layout, a Helm chart, or a Cloud Run service.

The canonical tree applies workloads with kubectl. It does not declare a Terraform kubernetes provider. Copy [templates/manifests/kubernetes-provider.tf](../templates/manifests/kubernetes-provider.tf) only when this repo already creates the namespace and Infisical Secrets in Terraform. Do not apply both.

Create a k8s directory only for a workload this repo runs. The files below are the shapes. Delete a host rule, BackendConfig, or Service document that names a process this repo does not have.

Public DNS and origin TLS: [custom-domains.md](custom-domains.md). Image rollout: [ci.md](ci.md).

## GKE Autopilot module

Copy `infra/gcp/modules/gke_autopilot/main.tf`. The resource is `google_container_cluster.this`.

- `enable_autopilot = true`. There is no node pool to copy.
- `network` and `subnetwork` are the VPC and subnet from `envs/prod/main.tf`.
- `release_channel.channel` comes from `var.release_channel`.
- `deletion_protection = false` on the cluster resource in the canonical module (the file says to keep it off until prod cutover). Cloud SQL deletion protection is a different variable and stays `true`.
- `private_cluster_config`: `enable_private_nodes = true`, `enable_private_endpoint = false`, `master_ipv4_cidr_block = var.master_ipv4_cidr_block`. Private nodes egress through the Cloud NAT in `envs/prod/main.tf`.
- `master_authorized_networks_config` is set only when `var.master_authorized_networks` is non-empty. Leave it empty for IAM-only API access. Do not pass `0.0.0.0/0`. GKE rejects that CIDR on the control plane. `var.authorized_networks` (Cloud SQL and the Redis proxy) is a different list. Do not reuse it here.
- `ip_allocation_policy` is present and empty so Autopilot allocates secondary ranges.

Outputs in `modules/gke_autopilot/outputs.tf`:

| Output | Attribute |
| --- | --- |
| `name` | `google_container_cluster.this.name` |
| `endpoint` | `google_container_cluster.this.endpoint` (sensitive) |
| `location` | `google_container_cluster.this.location` |
| `ca_certificate` | `google_container_cluster.this.master_auth[0].cluster_ca_certificate` (sensitive) |

Call it from `infra/gcp/envs/prod/main.tf`:

```hcl
module "gke" {
  source = "../../modules/gke_autopilot"
  count  = var.enable_infra ? 1 : 0

  project_id                 = var.project_id
  name                       = "<cluster>"
  region                     = var.region
  network                    = google_compute_network.backend.id
  subnetwork                 = google_compute_subnetwork.backend.id
  labels                     = var.labels
  master_authorized_networks = var.master_authorized_networks

  depends_on = [
    google_project_service.apis,
    google_compute_router_nat.backend,
  ]
}
```

`<cluster>` is this repo's cluster name. If the target already points the module at a shared module outside its infra root, keep that path. Do not add a second copy.

## Image pull

Grant `roles/artifactregistry.reader` to the default Compute Engine service account. Autopilot pulls with that identity. The block is `google_project_iam_member.gke_artifact_registry_reader` in `envs/prod/main.tf`:

```hcl
resource "google_project_iam_member" "gke_artifact_registry_reader" {
  count = var.enable_infra ? 1 : 0

  project = var.project_id
  role    = "roles/artifactregistry.reader"
  member  = "serviceAccount:${data.google_project.this.number}-compute@developer.gserviceaccount.com"
}
```

The pod ServiceAccount does not pull the image. Do not add `imagePullSecrets` for Artifact Registry.

Image field on every Deployment and Job:

```text
us-docker.pkg.dev/<project>/<repository_id>/<image>:<sha>
imagePullPolicy: Always
```

Build `linux/amd64` from the monorepo root. An arm64 image from a laptop will not run on Autopilot.

```bash
gcloud auth configure-docker us-docker.pkg.dev --quiet
TAG=$(git rev-parse --short HEAD)
docker buildx build --platform linux/amd64 --push \
  -f apps/<app>/Dockerfile \
  -t "us-docker.pkg.dev/<project>/<repository_id>/<image>:${TAG}" .
```

Web images build with empty public stubs. Do not pass `NEXT_PUBLIC_*` or Infisical credentials as Docker build args. Pods inject public env at start. The rollout that pins `<sha>` is [ci.md](ci.md).

Credentials for kubectl:

```bash
gcloud container clusters get-credentials <cluster> --region <region> --project <project>
```

`<region>` is `var.region` (canonical default `us-east1`).

## Kubernetes provider

The canonical tree has no `provider "kubernetes"`. Workloads are the YAML in [templates/manifests/](../templates/manifests/namespace.yaml).

When this repo already uses Terraform for the namespace and bootstrap Secrets, copy [templates/manifests/kubernetes-provider.tf](../templates/manifests/kubernetes-provider.tf). Add `hashicorp/kubernetes` `~> 2.0` to `envs/prod/versions.tf`. The provider block is:

```hcl
data "google_client_config" "default" {}

provider "kubernetes" {
  host                   = "https://${module.gke[0].endpoint}"
  token                  = data.google_client_config.default.access_token
  cluster_ca_certificate = base64decode(module.gke[0].ca_certificate)
}
```

`endpoint` and `ca_certificate` are the module outputs above. `host` is the GKE endpoint with an `https://` prefix. Do not point `host` at a `data "google_container_cluster"` that falls back to `https://127.0.0.1` when the endpoint is empty.

That file also has `kubernetes_namespace_v1` and `kubernetes_secret_v1.infisical_bootstrap` (`for_each` over `var.infisical_apps`). Secret keys are `INFISICAL_SITE_URL`, `INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET`, `INFISICAL_PROJECT_ID`, `INFISICAL_ENVIRONMENT`. The Secret name is `<app>-infisical-bootstrap`. Values stay in gitignored `terraform.tfvars`.

## Manifests

Copy these into this repo's k8s tree. Substitute every `<placeholder>` before apply. Keep `apiVersion`, `kind`, annotation keys, and probe fields.

| File | Copy to |
| --- | --- |
| [templates/manifests/namespace.yaml](../templates/manifests/namespace.yaml) | `k8s/base/namespace.yaml` |
| [templates/manifests/secret.example.yaml](../templates/manifests/secret.example.yaml) | `k8s/base/secrets.<app>.example.yaml` (apply a gitignored `secrets.<app>.local.yaml`) |
| [templates/manifests/serviceaccount.yaml](../templates/manifests/serviceaccount.yaml) | `k8s/<deployment>/serviceaccount.yaml` when the Deployment sets `serviceAccountName` |
| [templates/manifests/deployment.yaml](../templates/manifests/deployment.yaml) | `k8s/<deployment>/deployment.yaml` |
| [templates/manifests/service.yaml](../templates/manifests/service.yaml) | same directory, or the Service document in that `deployment.yaml` |
| [templates/manifests/migrate-job.yaml](../templates/manifests/migrate-job.yaml) | `k8s/<migrate-job>/job.yaml` |
| [templates/manifests/backend-config.yaml](../templates/manifests/backend-config.yaml) | `k8s/ingress/backend-config.yaml` |
| [templates/manifests/ingress.yaml](../templates/manifests/ingress.yaml) | `k8s/ingress/ingress.yaml` |
| [templates/manifests/kustomization.yaml](../templates/manifests/kustomization.yaml) | `k8s/ingress/kustomization.yaml` |

The canonical Deployment file is one multi-doc YAML: Deployment, then Service, then HorizontalPodAutoscaler. The Service is split out here so the NEG annotations stay visible. Concatenate them in that order in `k8s/<deployment>/deployment.yaml`, or apply the two files. `kustomization.yaml` lists the ingress files only.

`infra/gcp/.gitignore` ignores `k8s/base/secrets.*.local.yaml`, `k8s/ingress/*.pem`, and `k8s/ingress/*.key`. Copy those lines.

## Workload shape

[templates/manifests/deployment.yaml](../templates/manifests/deployment.yaml) is the public API-shaped Deployment: rolling update, probes, resources, Infisical env, HPA. Use it for each public HTTP process. Change the numbers and the health path to the row that matches the process. Do not add a process so the row exists.

| Shape | Requests | Limits | Replicas / HPA | Health | Rollout |
| --- | --- | --- | --- | --- | --- |
| Public API | `1000m` / `2560Mi` | `2` / `5Gi` | `3`, HPA `3-10` | `/health` on the container port (`4000` in the canonical API Deployment) | `minReadySeconds: 30`, `preStop` sleep 60, `terminationGracePeriodSeconds: 90` |
| Public web | `250m` / `512Mi` | `1` / `1Gi` | `2`, HPA `2-8` | `/api/health` on container port `3000` | same as public API. Env is `PORT` and `USE_INTERNAL_NETWORK` (no `PROCESS_ROLE` on the canonical web Deployment) |
| Long-lived connections | `1000m` / `1536Mi` | `2` / `3Gi` | `2`, HPA `2-4` | `/health` on container port `4000` | same rollout. Service `sessionAffinity: ClientIP`. BackendConfig `timeoutSec: 86400` |
| Internal process | `1000m` / `2Gi` | `2` / `4Gi` | `2`, HPA `2-6` | `/health` on its container port | `minReadySeconds: 15`, `terminationGracePeriodSeconds: 60`, no `preStop`, no Service NEG, no Ingress |
| Migrate Job | `250m` / `512Mi` | `1` / `1Gi` | `backoffLimit: 0` | none | [templates/manifests/migrate-job.yaml](../templates/manifests/migrate-job.yaml) |

Shared on every public Ingress Deployment:

- `strategy.rollingUpdate`: `maxUnavailable: 0`, `maxSurge: 1`
- `progressDeadlineSeconds: 900` (the CI wait is 15 minutes; see [ci.md](ci.md))
- `preStop` sleep 60s, aligned with BackendConfig `connectionDraining.drainingTimeoutSec: 60`
- `terminationGracePeriodSeconds: 90` so the process can exit after the drain sleep
- HPA CPU target `averageUtilization: 70`

Probes are HTTP GET on `<health-path>` (`/health` or `/api/health`). The startup probe uses `periodSeconds: 5` and `failureThreshold: 36` so Infisical login can finish before liveness starts. Readiness and liveness use the same path. Readiness `periodSeconds: 5`, liveness `periodSeconds: 20`, both `timeoutSeconds: 5` and `failureThreshold: 3`. The BackendConfig `healthCheck.requestPath` and `healthCheck.port` use that same path and the container port. The Service port stays 80.

An internal Deployment still gets HTTP probes. It does not get a NEG annotation, a BackendConfig, or an Ingress rule.

## Env from Infisical

Copy [templates/manifests/secret.example.yaml](../templates/manifests/secret.example.yaml) to a gitignored local file, fill `REPLACE_ME`, and apply that local file. Do not apply the example while `REPLACE_ME` is still in it. Do not commit client ids, client secrets, or project ids.

Each container has:

```yaml
env:
  - name: PROCESS_ROLE
    value: <process-role>
  - name: PORT
    value: "<container-port>"
  - name: USE_INTERNAL_NETWORK
    value: "true"
envFrom:
  - secretRef:
      name: <infisical-bootstrap-secret>
```

`<process-role>` is the role that process runs (`api`, `worker`, or the sockets role on a long-lived Deployment). A web Deployment in the canonical tree sets `PORT` and `USE_INTERNAL_NETWORK` and leaves `PROCESS_ROLE` unset.

`USE_INTERNAL_NETWORK=true` selects `DATABASE_URL` and `REDIS_URL` (private IP). Laptops set `false` in the slim env file and use `DATABASE_PUBLIC_URL` and `REDIS_PUBLIC_URL`. The resolver is `apps/<app>/src/env.ts`. Put the flag on each in-cluster Deployment. If this repo's Deployments already omit it because the flag defaults to true when unset, keep that.

The process entry is `apps/<app>/start.sh`: universal-auth `infisical login`, then `infisical run`. The migrate Job command is `/app/apps/<app>/migrate.sh` with the same bootstrap Secret. Script steps, flags, and the five bootstrap key names: [infisical.md](../../yarn-monorepo-scaffold/add-app/references/infisical.md).

## What the bootstrap Secret is not

The Secret named `<app>-infisical-bootstrap` has exactly these keys: `INFISICAL_SITE_URL`, `INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET`, `INFISICAL_PROJECT_ID`, `INFISICAL_ENVIRONMENT`. Same five names as a Railway service ([railway-infra](../../railway-infra/RECIPE.md)). On GKE they live in this gitignored Secret (or in Terraform `kubernetes_secret_v1` fed from gitignored tfvars). On Railway they live as dashboard variables with `preserve()`.

Do not add any other key to that Secret. Do not put `DATABASE_URL`, `REDIS_URL`, a JWT, or an API key in it, in a second Secret, in a ConfigMap, or on the Deployment as `env.value`. Inline `env:` is only `PROCESS_ROLE`, `PORT`, and `USE_INTERNAL_NETWORK`.

`INFISICAL_ENVIRONMENT` is the Infisical slug for this cluster. Confirm it. A dev or staging slug on a production pod injects the wrong database.

Set `DATABASE_URL` and `REDIS_URL` in Infisical (`infisical secrets set`, value in a `0600` file, `--projectId`, `--env prod`, `--path /`, `--silent`). Same page. The pod receives them from `infisical run`, not from Kubernetes.

## Private service URLs

In-cluster pods call each other on the Service DNS name, port 80 (the Service port). The container port is only the pod's listen port.

```text
http://<service>.<namespace>.svc.cluster.local
```

In the same namespace the short name `http://<service>` resolves to that Service. Use this for pod-to-pod HTTP.

A Deployment with no Service has no DNS name. Other pods cannot call it.

Data-plane URLs are separate. With `USE_INTERNAL_NETWORK=true` the process reads the private Infisical keys:

| Key | Host |
| --- | --- |
| `DATABASE_URL` | Cloud SQL `private_ip_address`, `sslmode=require&uselibpqcompat=true` |
| `REDIS_URL` | Memorystore `host`, `redis://` (AUTH password URL-encoded) |

`DATABASE_PUBLIC_URL` and `REDIS_PUBLIC_URL` are the laptop twins. Leave them in Infisical for laptops. In-cluster pods do not use them while the flag is true.

Browsers and Cloudflare use the public host on the Ingress (`https://<web-host>`). That hostname is the edge. Pod-to-pod calls use the Service DNS name above.

## Apply order

Apply after the cluster, the Artifact Registry reader binding, and a `linux/amd64` image exist. Ingress waits until the address and certificate from [custom-domains.md](custom-domains.md) exist.

There is no app ConfigMap. App config is Infisical, loaded at start. The config step is the bootstrap Secret.

1. Namespace: `kubectl apply -f base/namespace.yaml` ([templates/manifests/namespace.yaml](../templates/manifests/namespace.yaml)). Skip this when Terraform already created the namespace.
2. Config: apply the gitignored Infisical bootstrap Secret for each app this repo runs ([templates/manifests/secret.example.yaml](../templates/manifests/secret.example.yaml)). Skip this when Terraform already created those Secrets.
3. Migrate Job: [templates/manifests/migrate-job.yaml](../templates/manifests/migrate-job.yaml). Wait until Infisical `DATABASE_URL` is the private IP and the image tag exists. Recreate it every run (`kubectl delete job <migrate-job> -n <namespace> --ignore-not-found`, then `kubectl apply`). `backoffLimit` is 0 and `restartPolicy` is `Never`. The canonical checklist applies this Job after the Deployments. That order is fine. The Job does not wait on the Ingress.
4. Deployments: apply [templates/manifests/serviceaccount.yaml](../templates/manifests/serviceaccount.yaml) when the Deployment sets `serviceAccountName`, then [templates/manifests/deployment.yaml](../templates/manifests/deployment.yaml) for each workload directory this repo has.
5. Services: [templates/manifests/service.yaml](../templates/manifests/service.yaml) for each Service those Deployments expose. An internal process has no Service.
6. BackendConfig: [templates/manifests/backend-config.yaml](../templates/manifests/backend-config.yaml). One document per public Service. Health path and port match the readiness probe.
7. Ingress: [templates/manifests/ingress.yaml](../templates/manifests/ingress.yaml). Annotation values match `terraform output` exactly. See [custom-domains.md](custom-domains.md).

`kubectl apply -k k8s/ingress` applies the same BackendConfig and Ingress as steps 6 and 7 ([templates/manifests/kustomization.yaml](../templates/manifests/kustomization.yaml)). Apply the BackendConfig before the Ingress the first time so the Service annotation has a BackendConfig to bind.

If a ManagedCertificate was applied earlier:

```bash
kubectl delete managedcertificate <ingress-name> -n <namespace> --ignore-not-found
```

## Second example

App B's product cluster creates the namespace and bootstrap Secrets with the provider in [templates/manifests/kubernetes-provider.tf](../templates/manifests/kubernetes-provider.tf). Its product Ingress still uses a Cloudflare origin certificate and `ingress.gcp.kubernetes.io/pre-shared-cert`. Differences to keep in mind when the target already follows app B:

- The certificate resource uses `name_prefix`, so the GCP name grows a generated suffix. The annotation must be that full name from `terraform output`, character for character. The canonical resource uses a stable `name` (`<cert-name>`). Copy the stable name.
- The product Ingress sets `kubernetes.io/ingress.allow-http` to `"false"`. The canonical Ingress sets it to `"true"`.
- App B BackendConfig numbers differ (`timeoutSec` 86400 on the API and 30 on the web, `checkIntervalSec` 10, `unhealthyThreshold` 3, no `connectionDraining`). Copy the canonical BackendConfig in [templates/manifests/backend-config.yaml](../templates/manifests/backend-config.yaml).
- Do not copy app B's other ingress. That one path-splits several prefixes on a single hostname onto two Services and comma-lists two certificate names. The product pattern is one host rule per Service, path `/`, `pathType: Prefix`.

## Anti-patterns

- A kubernetes provider `host` of `https://127.0.0.1`.
- `master_authorized_networks` set to `0.0.0.0/0`.
- TCP probes. They mark the pod Ready before the process binds.
- `NEXT_PUBLIC_*`, Infisical credentials, or database URLs baked into the image.
- Applying `secrets.<app>.example.yaml` while it still contains `REPLACE_ME`.
- Committing `secrets.*.local.yaml`, origin PEMs, or `terraform.tfvars`.
- A GCE `ManagedCertificate` or a Kubernetes TLS Secret on the public edge.
- An Ingress annotation whose `pre-shared-cert` value differs from the GCP certificate resource name.
- A second cluster design (Standard node pools, Cloud Run) next to `modules/gke_autopilot`.
