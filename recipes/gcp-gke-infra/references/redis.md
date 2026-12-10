# Redis

Copy two modules together. Memorystore has no public IP. Laptops reach it through the stunnel VM. Canonical source is the tree named in [RECIPE.md](../RECIPE.md).

- `infra/gcp/modules/memorystore_redis`
- `infra/gcp/modules/redis_public_proxy` (including `startup.sh.tftpl`)
- Calls in `infra/gcp/envs/prod/main.tf`: `module "redis"` and `module "redis_public_proxy"`

If the target already has these modules under its own infra root, copy that copy and keep its instance names. The cert CN in `startup.sh.tftpl` matches the proxy name, not a public DNS name.

Do not invent a second Redis, a plaintext public port, or a Memorystore instance with AUTH off once the proxy firewall is open.

## Memorystore call

```hcl
module "redis" {
  source         = "../../modules/memorystore_redis"
  count          = var.enable_infra ? 1 : 0
  project_id     = var.project_id
  name           = "<redis-instance>"
  region         = var.region
  network        = google_compute_network.backend.id
  memory_size_gb = var.redis_memory_size_gb
  tier           = var.redis_tier
  auth_enabled   = true
  redis_configs  = { "maxmemory-policy" = "allkeys-lru" }
  labels         = var.labels
  depends_on     = [google_project_service.apis]
}
```

Defaults from `infra/gcp/envs/prod/variables.tf` and `modules/memorystore_redis/variables.tf`:

| Variable | Default | Prod call passes |
| --- | --- | --- |
| `memory_size_gb` | `1` (minimum 1) | `var.redis_memory_size_gb` (default 1) |
| `tier` | `BASIC` | `var.redis_tier`. Validation allows only `BASIC` or `STANDARD_HA` |
| `redis_version` | `REDIS_7_0` | module default (not overridden in `main.tf`) |
| `auth_enabled` | `true` | `true` |
| `redis_configs` | `{}` | `maxmemory-policy = allkeys-lru` |

`google_redis_instance.this` sets `authorized_network = var.network` (the VPC self link), `auth_enabled`, `redis_version`, `tier`, `memory_size_gb`, and `redis_configs`. There is no `ipv4_enabled`. The host is a private IP (`output "host"` = `google_redis_instance.this.host`, `output "port"` = `port`).

`output "auth_string"` is `google_redis_instance.this.auth_string` with `sensitive = true`. Google generates it when `auth_enabled` is true. Put the URL in Infisical with `infisical secrets set` (a `0600` file, `--projectId`, `--env`, `--path /`, `--silent`). Do not commit it, log it, or put it in an example file. Command shape: [infisical.md](../../yarn-monorepo-scaffold/add-app/references/infisical.md). `output "redis_url_hint"` shows the shape with the literal placeholder `<AUTH>`.

Enable `redis.googleapis.com` in `google_project_service.apis` (already in the canonical `envs/prod/main.tf`).

In-cluster URL (plaintext inside the VPC, AUTH in the URL):

```text
redis://:<url-encoded-auth>@<host>:<port>
```

Store that as `REDIS_URL`. Memorystore transit encryption is not enabled. Turning it on would require app TLS changes. Do not enable it as a drive-by.

## Public proxy

Copy `module "redis_public_proxy"` from `envs/prod/main.tf`:

```hcl
module "redis_public_proxy" {
  source              = "../../modules/redis_public_proxy"
  count               = var.enable_infra ? 1 : 0
  project_id          = var.project_id
  name                = "<redis-proxy>"
  region              = var.region
  zone                = "${var.region}-b"
  network             = google_compute_network.backend.id
  subnetwork          = google_compute_subnetwork.backend.id
  redis_host          = module.redis[0].host
  redis_port          = module.redis[0].port
  authorized_networks = var.authorized_networks
  labels              = merge(var.labels, { role = "redis-public-proxy" })
  depends_on          = [module.redis]
}
```

The same `var.authorized_networks` list gates Cloud SQL public IPs and this firewall. Empty list means the redis ingress firewall is not created (`count = length(local.source_cidrs) > 0 ? 1 : 0`).

Resources in `modules/redis_public_proxy/main.tf`:

- `google_compute_address.public`: `address_type = EXTERNAL`, name `"${var.name}-ip"`.
- `google_compute_firewall.redis_ingress`: TCP `var.listen_port` (default `6379`) from those CIDRs, target tag `"${var.name}-fw"`.
- `google_compute_firewall.iap_ssh`: TCP 22 from `35.235.240.0/20` only (IAP). No public SSH.
- `google_compute_instance.proxy`: `e2-micro` (`var.machine_type`), Debian 12 boot disk 10 GB `pd-standard`, `enable-oslogin = TRUE`, shielded VM, `allow_stopping_for_update = true`, NAT via `access_config.nat_ip = google_compute_address.public.address`.
- Startup script: `templatefile("${path.module}/startup.sh.tftpl", { listen_port, redis_host, redis_port })`.

`startup.sh.tftpl` installs `stunnel4` and `openssl`, writes a self-signed cert, and runs stunnel. The public accept is TLS. The `connect` target is Memorystore plaintext `redis_host:redis_port` inside the VPC.

Cert subject in the template matches the proxy name:

```text
/CN=<redis-proxy>
```

Files: `/etc/redis-proxy/cert.pem` and `key.pem`. stunnel `[redis]` uses `accept = 0.0.0.0:<listen_port>`, `cert`, and `key`. systemd unit `redis-proxy.service` restarts always.

Outputs (`modules/redis_public_proxy/outputs.tf`): `public_ip` (`google_compute_address.public.address`), `listen_port`, `instance_name`, `instance_zone`. `redis_public_url_hint` is rendered as `redis://:<AUTH>@<public_ip>:<listen_port>`. That hint string omits TLS. Clients must use `rediss://` because stunnel terminates TLS. Use this URL:

```text
rediss://:<url-encoded-auth>@<public_ip>:6379
```

Store it as `REDIS_PUBLIC_URL`. URL-encode `auth_string`. The AUTH password is the Memorystore string, not a second password on the VM.

## Why `rejectUnauthorized: true` fails

The proxy cert is self-signed. Its CN is the proxy name, not a public DNS name, and no public CA signed it.

A Node Redis client that verifies TLS with `rejectUnauthorized: true` (the tls default) rejects that cert. The connection fails before AUTH. That is expected.

Laptop options:

- Point Node at the proxy cert with `NODE_EXTRA_CA_CERTS` so verification succeeds against that cert.
- For local break-glass only, set the client `rejectUnauthorized` false.

Do not "fix" this by turning off stunnel, by opening port 6379 to plaintext, or by disabling Memorystore AUTH. In-cluster pods do not use this cert. They use `redis://` to the private host on the VPC.

## Never commit

- `auth_string`, `terraform output -raw redis_auth_string`, or a filled `REDIS_URL` / `REDIS_PUBLIC_URL`
- The generated `/etc/redis-proxy/*.pem` (they exist only on the VM)
- `terraform.tfvars` CIDRs if you treat them as operator-local (the canonical `.gitignore` ignores all `*.tfvars`)

## Anti-patterns

- A second lock, a Helm Redis, or an extra Memorystore "for queues".
- `auth_enabled = false` while `authorized_networks` includes a wide CIDR.
- `redis://` from a laptop to the proxy public IP. The public edge is TLS (`rediss://`). The private edge is plaintext (`redis://`).
- Expecting `rejectUnauthorized: true` to work against the self-signed CN without installing that cert.
- Copying `redis_public_url_hint` into Infisical as-is. Replace `<AUTH>` and use the `rediss://` URL above.
