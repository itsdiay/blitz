# Postgres

Copy `infra/gcp/modules/cloud_sql_postgres` and the `module "sql_*"` blocks in `infra/gcp/envs/prod/main.tf` from the canonical source named in [RECIPE.md](../RECIPE.md). Do not write a new Cloud SQL module. If the target already has this module under its own infra root, copy that copy and keep its instance names.

## Private network first

Cloud SQL private IP needs private services access on the VPC. Copy this from `infra/gcp/envs/prod/main.tf` before any SQL module. Resource names are this repo's network name and private-services range. Copy the subnet CIDR from the source file. Do not pick a second CIDR that overlaps an existing network.

```hcl
resource "google_compute_network" "backend" {
  name                    = local.network_name
  auto_create_subnetworks = false
  project                 = var.project_id
}

resource "google_compute_global_address" "private_services" {
  name          = "<private-services-range>"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 16
  network       = google_compute_network.backend.id
  project       = var.project_id
}

resource "google_service_networking_connection" "private_vpc" {
  network                 = google_compute_network.backend.id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.private_services.name]
}
```

Also copy the subnet (`private_ip_google_access = true`), Cloud Router, static NAT address, and `google_compute_router_nat` from the same file. Private GKE nodes use that NAT for egress. Enable `servicenetworking.googleapis.com` and `sqladmin.googleapis.com` in the `google_project_service.apis` set in that file.

Each SQL module sets `depends_on = [google_service_networking_connection.private_vpc]`.

## Module call

Call the module once per database this repo's apps use. `count` is `var.enable_infra ? 1 : 0`. An optional database uses `var.enable_infra && var.enable_<family> ? 1 : 0`, and that variable defaults false. Do not add a database this repo's apps do not use.

| Module | `name` | `database_name` | `labels.db` | Env private | Env public |
| --- | --- | --- | --- | --- | --- |
| `sql_<role>` | `<instance>` | `<database>` | `<role>` | the private URL env var that app reads | the `*_PUBLIC_URL` twin |

The primary app database uses `DATABASE_URL` and `DATABASE_PUBLIC_URL`. Extra databases use the private and public env vars that app already reads. Do not invent a new pair.

Shared arguments on every call:

```hcl
module "sql_app" {
  source              = "../../modules/cloud_sql_postgres"
  count               = var.enable_infra ? 1 : 0
  project_id          = var.project_id
  name                = "<instance>"
  region              = var.region
  network             = google_compute_network.backend.id
  allocated_ip_range  = google_compute_global_address.private_services.name
  database_name       = "<database>"
  db_user             = "<db-user>"
  tier                = var.cloud_sql_tier
  enable_public_ip    = true
  require_ssl         = true
  authorized_networks = var.authorized_networks
  deletion_protection = var.deletion_protection
  labels              = merge(var.labels, { db = "app" })
  depends_on          = [google_service_networking_connection.private_vpc]
}
```

`var.cloud_sql_tier` defaults to `db-custom-2-7680`. `var.deletion_protection` defaults to `true`. `var.authorized_networks` is a list of `{ name, cidr }`. An empty list means no public clients. A temporary `{ name = "public", cidr = "0.0.0.0/0" }` is password and SSL gated. Put that in gitignored `terraform.tfvars`, not in committed `.tf`.

`var.labels` defaults to `{ app = "<product>", env = "prod", managed = "terraform" }`.

## What the module creates

Copy `infra/gcp/modules/cloud_sql_postgres/main.tf`. Do not retype a shorter instance.

- `random_password.db`: `length = 32`, `special = false`. The password is an output, not a committed value.
- `google_sql_database_instance.this`:
  - `database_version` from `var.database_version`, default `POSTGRES_16` (`variables.tf`).
  - `deletion_protection = var.deletion_protection`.
  - `settings.tier = var.tier`.
  - `settings.edition` default `ENTERPRISE`.
  - `settings.availability_type` default `ZONAL`.
  - `settings.disk_size` from `var.disk_size_gb`, default `20`.
  - `settings.disk_autoresize = true`.
  - `settings.disk_type = "PD_SSD"`.
  - `settings.user_labels = var.labels`.
  - `settings.ip_configuration.ipv4_enabled = var.enable_public_ip` (the canonical call passes `true`).
  - `settings.ip_configuration.private_network = var.network`.
  - `settings.ip_configuration.enable_private_path_for_google_cloud_services = true`.
  - `settings.ip_configuration.allocated_ip_range = var.allocated_ip_range` (the private services range name).
  - `settings.ip_configuration.ssl_mode = var.require_ssl ? "ENCRYPTED_ONLY" : "ALLOW_UNENCRYPTED_AND_ENCRYPTED"`. The canonical call passes `require_ssl = true`, so the mode is `ENCRYPTED_ONLY`.
  - Dynamic `authorized_networks` from `var.authorized_networks` (`name`, `value = cidr`).
  - `settings.backup_configuration`: `enabled = true`, `point_in_time_recovery_enabled = true`, `start_time = "06:00"`.
- `google_sql_database.app` named `var.database_name`.
- `google_sql_user.app` named `var.db_user` with `password = random_password.db.result`.

## Outputs

Copy `infra/gcp/modules/cloud_sql_postgres/outputs.tf`. `envs/prod/outputs.tf` re-exports each `sql_*` module this repo calls, with `connection_name`, `public_ip`, `private_ip`, `database`, `user`, `env_private`, and `env_public`. Passwords are a separate sensitive output. Do not print them.

| Output | Attribute |
| --- | --- |
| `connection_name` | `google_sql_database_instance.this.connection_name` (Auth Proxy `project:region:instance`) |
| `public_ip_address` | `public_ip_address` |
| `private_ip_address` | `private_ip_address` |
| `database_name` | `google_sql_database.app.name` |
| `db_user` | `google_sql_user.app.name` |
| `db_password` | `random_password.db.result`, `sensitive = true` |
| `public_jdbc_hint` | password already replaced with `REDACTED` |

## URL query params

Both private and public URLs use the same query string. Copy it from `public_jdbc_hint`:

```text
postgresql://<db_user>:REDACTED@<host>:5432/<database_name>?sslmode=require&uselibpqcompat=true
```

- In-cluster `<host>` is `private_ip_address`. Store as `DATABASE_URL` (and each extra database's private URL env var).
- Laptop `<host>` is `public_ip_address`. Store as `DATABASE_PUBLIC_URL` (and twins).
- `sslmode=require` matches `ssl_mode = ENCRYPTED_ONLY`.
- `uselibpqcompat=true` is required for node-pg. Without it, `require` does not mean encrypt-without-verify-full, and the Cloud SQL server CA is not in public trust stores. Keep both query params when the app normalizes a Cloud SQL URL.

`USE_INTERNAL_NETWORK=true` selects the private variable. `false` selects the public twin. Pods set `true`. Laptop `.env.dev` sets `false`.

## Never commit

- `terraform.tfvars` (authorized CIDRs, Cloudflare origin PEM and key, project-specific values)
- `backend.hcl` or any file that contains the state bucket plus secrets
- `sql-passwords.local.json`, `envs/prod/sql-passwords.local.json`, `envs/prod/db-urls.local.env`
- `*.tfstate` and `.terraform/`
- `db_password` / `terraform output -json sql_passwords` pasted into git, chat, or images

Upload the sensitive output to Infisical with the CLI. `PROJECT_ID` is the app's `.infisical.json` `workspaceId`. Do not commit the URL or print it. Full flags: [infisical.md](../../yarn-monorepo-scaffold/add-app/references/infisical.md).

```bash
file=$(mktemp)
chmod 600 "$file"
printf '%s' "$DATABASE_URL" >"$file"
infisical secrets set "DATABASE_URL=@${file}" \
  --projectId "$PROJECT_ID" \
  --env prod \
  --path / \
  --silent
rm -f "$file"
```

Set `DATABASE_PUBLIC_URL` the same way. If this repo already has `scripts/infisical-secret.sh`, use `./scripts/infisical-secret.sh set apps/<app> DATABASE_URL="$DATABASE_URL" --env prod` instead. Do not add that script when the repo does not have it. `infra/gcp/.gitignore` is the list to copy.

## Anti-patterns

- Public IP without `require_ssl` / `ENCRYPTED_ONLY`.
- Private IP without `google_service_networking_connection`.
- Dropping `uselibpqcompat=true` from node-pg URLs.
- A second database user or a hand-written password in tfvars when `random_password.db` already exists.
- `deletion_protection = false` on a database that already has data, unless the operator is deleting that instance on purpose.
