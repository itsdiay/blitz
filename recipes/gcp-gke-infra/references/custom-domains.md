# Custom domains

Attach this repo's public hosts to the GKE Ingress. The canonical path reserves a global static IP, points Cloudflare proxied A records at that IP, and uploads a Cloudflare origin certificate into GCP. The Ingress annotation names that certificate. Visitor TLS is Cloudflare. Origin TLS is the uploaded certificate.

Workload manifests and apply order: [kubernetes.md](kubernetes.md). Rollout of images after DNS exists: [ci.md](ci.md).

Copy [templates/manifests/ingress-edge.tf](../templates/manifests/ingress-edge.tf) into `envs/prod/` (variables, resources, and outputs are marked in that file). Copy [templates/manifests/ingress.yaml](../templates/manifests/ingress.yaml), [templates/manifests/backend-config.yaml](../templates/manifests/backend-config.yaml), and [templates/manifests/kustomization.yaml](../templates/manifests/kustomization.yaml) into `k8s/ingress/`.

Substitute `<project>`, `<domain>`, `<cert-name>`, `<ingress-address>`, `<namespace>`, and the host and Service placeholders. `<cert-name>` and `<ingress-address>` are the Terraform `name` arguments. The Ingress annotations must equal those names exactly, including every character.

Ask before changing DNS that already serves production traffic.

## Global static IP

`google_compute_global_address.ingress` in [templates/manifests/ingress-edge.tf](../templates/manifests/ingress-edge.tf):

- `name = "<ingress-address>"`
- `address_type = "EXTERNAL"`
- `ip_version = "IPV4"`
- `count = var.enable_infra ? 1 : 0`
- `depends_on = [google_project_service.apis]`

This address is global. It is not a regional address and it is not the Cloud NAT address.

```bash
cd infra/gcp/envs/prod
terraform apply -target=google_compute_global_address.ingress
terraform output -raw ingress_static_ip
terraform output -raw ingress_static_ip_name
```

`ingress_static_ip_name` must equal `<ingress-address>`. That string is the Ingress annotation `kubernetes.io/ingress.global-static-ip-name`.

## Cloudflare DNS

The live ingress uses Cloudflare DNS. Create one proxied A record per public host, all pointing at `ingress_static_ip`.

| Name | Type | Value | Proxy |
| --- | --- | --- | --- |
| `<web-host>` (the zone apex when the host is `<domain>`) | A | `<ingress_static_ip>` | Proxied |
| `<api-host>` | A | `<ingress_static_ip>` | Proxied |
| `<long-lived-host>` | A | `<ingress_static_ip>` | Proxied |

Add the long-lived row only when this repo has that Service. Do not invent hosts so the table is full.

WebSockets stay proxied. Cloudflare proxies the upgrade on an orange-cloud hostname. The long timeout is the origin BackendConfig (`timeoutSec: 86400`), not a grey-cloud record.

There is no Terraform resource for these records. A human creates them in the Cloudflare zone.

## TLS

Visitor TLS is Cloudflare Universal SSL on the zone. A wildcard there covers one label. `*.<domain>` covers `api.<domain>` and does not cover the apex `<domain>`. List the apex on the origin certificate as its own hostname.

Origin TLS is a Cloudflare origin certificate, uploaded as `google_compute_ssl_certificate.cloudflare_origin`. The canonical resource sets `name = "<cert-name>"` (a stable name, not `name_prefix`).

1. Cloudflare dashboard, the zone for `<domain>`, SSL/TLS, Origin Server, Create certificate. Hostnames: `<domain>` and `*.<domain>`. 15 years is fine.
2. A second Cloudflare zone gets its own origin certificate. Origin CA is per zone. Upload a second `google_compute_ssl_certificate` and comma-list both names on `pre-shared-cert` with no spaces (`<cert-name>,<second-cert-name>`).
3. Put the PEM text in gitignored `envs/prod/terraform.tfvars`. Do not commit the file. Do not paste the PEM into a manifest, a workflow, or chat.

```hcl
cloudflare_origin_cert = <<-EOT
-----BEGIN CERTIFICATE-----
REPLACE_WITH_CLOUDFLARE_ORIGIN_CERT_PEM
-----END CERTIFICATE-----
EOT
cloudflare_origin_key = <<-EOT
-----BEGIN PRIVATE KEY-----
REPLACE_WITH_CLOUDFLARE_ORIGIN_PRIVATE_KEY_PEM
-----END PRIVATE KEY-----
EOT
```

The variables are the PEM strings (`var.cloudflare_origin_cert`, `var.cloudflare_origin_key`) in [templates/manifests/ingress-edge.tf](../templates/manifests/ingress-edge.tf). If the PEMs live on disk, those paths stay outside git (`<path-to-origin.pem>`, `<path-to-origin.key>`) and only the tfvars file reads them. `k8s/ingress/*.pem` and `k8s/ingress/*.key` are gitignored. The certificate resource is created only when both variables are non-null.

```bash
cd infra/gcp/envs/prod
terraform apply -target=google_compute_ssl_certificate.cloudflare_origin
terraform output -raw ingress_ssl_certificate_name
```

The output is `<cert-name>`. `lifecycle.create_before_destroy` is set so a PEM rotation creates the replacement before the old certificate is removed.

The public edge does not use a GCE `ManagedCertificate` and does not use a Kubernetes TLS Secret. Grey-cloud DNS is for Google-managed certificate validation. This setup does not need it. If a ManagedCertificate was applied earlier, delete it (command in [kubernetes.md](kubernetes.md)).

### Cloudflare SSL/TLS settings

| Setting | Value |
| --- | --- |
| Encryption mode | Full (strict) |
| Always Use HTTPS | On |
| Minimum TLS Version | 1.2 or newer |

Full (strict) requires the origin certificate to cover the hostname Cloudflare connects to. Always Use HTTPS is the visitor redirect.

## Ingress annotations

[templates/manifests/ingress.yaml](../templates/manifests/ingress.yaml). Quote every `kubernetes.io` and `ingress.gcp.kubernetes.io` key. Unquoted keys can be rewritten to `kubernetes.kubernetes.io/*`, and the static IP will not bind.

| Annotation | Value |
| --- | --- |
| `kubernetes.io/ingress.class` | `gce` |
| `kubernetes.io/ingress.global-static-ip-name` | `<ingress-address>` (`terraform output -raw ingress_static_ip_name`) |
| `kubernetes.io/ingress.allow-http` | `"true"` |
| `ingress.gcp.kubernetes.io/pre-shared-cert` | `<cert-name>` (`terraform output -raw ingress_ssl_certificate_name`) |

`pre-shared-cert` is the GCP certificate resource name, not a hostname, not a Kubernetes Secret, and not a file path. One extra character and the load balancer does not attach the certificate.

Each public Service is one `spec.rules` entry: `host`, path `/`, `pathType: Prefix`, Service port `80`. Delete rules for Services this repo does not run.

Apply the BackendConfig first, then the Ingress:

```bash
kubectl apply -f k8s/ingress/backend-config.yaml
kubectl apply -f k8s/ingress/ingress.yaml
```

`kubectl apply -k k8s/ingress` applies both ([templates/manifests/kustomization.yaml](../templates/manifests/kustomization.yaml)).

## HTTP, health checks, timeouts

`ingress.allow-http` is `"true"`, so the load balancer still accepts HTTP. GCE health checks use HTTP to the BackendConfig port. Visitors are redirected by Cloudflare Always Use HTTPS. The canonical Ingress does not add a GCP HTTPS redirect annotation.

[templates/manifests/backend-config.yaml](../templates/manifests/backend-config.yaml) for each public Service:

- HTTP API and web: `timeoutSec: 60`, `connectionDraining.drainingTimeoutSec: 60`
- Health check: `type: HTTP`, `checkIntervalSec: 15`, `timeoutSec: 5`, `healthyThreshold: 1`, `unhealthyThreshold: 2`
- `requestPath` and `port` match the Deployment readiness probe. Web shape: `/api/health` port `3000`. API shape: `/health` port `4000`. The port is the container port, not Service port 80.
- GCE's default `requestPath` is `/`. Leave it only when the process returns success on `/`.

The Service annotation that binds the BackendConfig is on [templates/manifests/service.yaml](../templates/manifests/service.yaml):

```yaml
cloud.google.com/backend-config: '{"default":"<service>-backendconfig"}'
cloud.google.com/neg: '{"ingress":true}'
```

Public Deployments use `preStop` sleep 60 and `terminationGracePeriodSeconds: 90` so the NEG drains before the process receives SIGTERM. Those fields are in [kubernetes.md](kubernetes.md).

Long-lived Service, when this repo has one:

- BackendConfig `timeoutSec: 86400`, `sessionAffinity.affinityType: CLIENT_IP`, `affinityCookieTtlSec: 0`, same drain and health check as the API
- Service `spec.sessionAffinity: ClientIP`
- The DNS row for that host stays proxied

## Verify

Run these after apply. Do not print certificate PEMs or private keys. `gcloud compute ssl-certificates describe` prints the PEM unless you restrict the format.

```bash
cd infra/gcp/envs/prod
terraform output -raw ingress_static_ip
terraform output -raw ingress_static_ip_name
terraform output -raw ingress_ssl_certificate_name

gcloud compute addresses describe <ingress-address> --global --project <project> --format='value(address,addressType,status)'

gcloud compute ssl-certificates describe <cert-name> --global --project <project> \
  --format='yaml(name,type,expireTime,subjectAlternativeNames)'

kubectl get ingress <ingress-name> -n <namespace>
kubectl get ingress <ingress-name> -n <namespace> -o go-template='{{index .metadata.annotations "kubernetes.io/ingress.global-static-ip-name"}}{{"\n"}}{{index .metadata.annotations "ingress.gcp.kubernetes.io/pre-shared-cert"}}{{"\n"}}'
```

Check:

- The address `status` is `RESERVED` and the address equals `ingress_static_ip`.
- The certificate `name` equals `ingress_ssl_certificate_name` and equals the Ingress `pre-shared-cert` annotation. `type` is `SELF_MANAGED`. `subjectAlternativeNames` includes `<domain>` and `*.<domain>`.
- `kubectl get ingress` shows that same address in the ADDRESS column. An empty ADDRESS means the static-ip annotation does not match a reserved global address, or the annotation key was rewritten.
- The global-static-ip-name annotation equals `<ingress-address>`.
- Backend health uses the probe path. A NEG that stays unhealthy while the pod is Ready usually means `requestPath` is `/` and the process does not serve `/`.

After DNS is proxied and Full (strict) is on, `curl -sI "https://<web-host><health-path>"` returns the app health status. `curl -sI "http://<web-host>"` returns a Cloudflare redirect to HTTPS.

## Second example

App B's product ingress uses the same Cloudflare origin certificate and the same `ingress.gcp.kubernetes.io/pre-shared-cert` annotation. Copy the canonical files above. Where app B differs:

- `google_compute_ssl_certificate` uses `name_prefix`, so the live name has a generated suffix. The annotation must be that exact output (`ingress_ssl_certificate_names`), not the prefix. The canonical resource sets `name` and the output is `ingress_ssl_certificate_name`.
- The product Ingress sets `kubernetes.io/ingress.allow-http` to `"false"`. The canonical value is `"true"`. With `"false"`, GCE redirects HTTP. The canonical visitor redirect is Cloudflare Always Use HTTPS, and HTTP stays open for health checks.
- App B's BackendConfig timeouts and thresholds differ from [templates/manifests/backend-config.yaml](../templates/manifests/backend-config.yaml). Copy the canonical numbers.
- Do not copy app B's other ingress. That one path-splits several prefixes on one hostname onto two Services and comma-lists two certificate names. The product pattern is one host rule per Service, path `/`.
