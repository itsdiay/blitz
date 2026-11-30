# Second example. Copy this only when this repo already creates the namespace
# and Infisical bootstrap Secrets in Terraform. The canonical tree applies
# namespace.yaml and secret.example.yaml with kubectl and has no kubernetes provider.
# Do not apply both.
#
# Merge the required_providers block into envs/prod/versions.tf.
# Put the provider, data source, and resources in envs/prod/k8s.tf.
# Put variable "infisical_apps" in envs/prod/variables.tf.
# Values live in gitignored terraform.tfvars.

# ── envs/prod/versions.tf (add next to google and random) ────────────────────

# kubernetes = {
#   source  = "hashicorp/kubernetes"
#   version = "~> 2.0"
# }

# ── envs/prod/variables.tf ────────────────────────────────────────────────────

variable "infisical_apps" {
  description = "Per-app Infisical bootstrap. Keys are app names. Values are machine-identity fields, not app secrets."
  type = map(object({
    site_url      = string
    client_id     = string
    client_secret = string
    project_id    = string
    environment   = string
  }))
  default   = {}
  sensitive = true
}

# ── envs/prod/k8s.tf ──────────────────────────────────────────────────────────

data "google_client_config" "default" {}

provider "kubernetes" {
  host                   = "https://${module.gke[0].endpoint}"
  token                  = data.google_client_config.default.access_token
  cluster_ca_certificate = base64decode(module.gke[0].ca_certificate)
}

locals {
  infisical_app_names = toset(nonsensitive(keys(var.infisical_apps)))
}

resource "kubernetes_namespace_v1" "this" {
  count = var.enable_infra ? 1 : 0

  metadata {
    name = "<namespace>"
    labels = {
      "app.kubernetes.io/part-of"    = "<namespace>"
      "app.kubernetes.io/managed-by" = "terraform"
    }
  }
}

resource "kubernetes_secret_v1" "infisical_bootstrap" {
  for_each = var.enable_infra ? local.infisical_app_names : toset([])

  metadata {
    name      = "${each.key}-infisical-bootstrap"
    namespace = kubernetes_namespace_v1.this[0].metadata[0].name
  }

  type = "Opaque"

  data = {
    INFISICAL_SITE_URL      = var.infisical_apps[each.key].site_url
    INFISICAL_CLIENT_ID     = var.infisical_apps[each.key].client_id
    INFISICAL_CLIENT_SECRET = var.infisical_apps[each.key].client_secret
    INFISICAL_PROJECT_ID    = var.infisical_apps[each.key].project_id
    INFISICAL_ENVIRONMENT   = var.infisical_apps[each.key].environment
  }
}
