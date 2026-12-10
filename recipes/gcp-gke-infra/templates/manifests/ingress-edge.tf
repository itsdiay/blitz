# Copy each block into the file named in the comment.
# PEMs stay in gitignored envs/prod/terraform.tfvars. Do not commit them.

# ── envs/prod/variables.tf ────────────────────────────────────────────────────

variable "cloudflare_origin_cert" {
  description = "Cloudflare Origin Certificate PEM. Covers <domain> and *.<domain>."
  type        = string
  sensitive   = true
  default     = null
}

variable "cloudflare_origin_key" {
  description = "Cloudflare Origin Certificate private key PEM."
  type        = string
  sensitive   = true
  default     = null
}

# ── envs/prod/main.tf ─────────────────────────────────────────────────────────
# Visitor TLS is Cloudflare. Origin TLS is this certificate, attached with
# ingress.gcp.kubernetes.io/pre-shared-cert. Stable name, not name_prefix.

resource "google_compute_global_address" "ingress" {
  count = var.enable_infra ? 1 : 0

  name         = "<ingress-address>"
  project      = var.project_id
  address_type = "EXTERNAL"
  ip_version   = "IPV4"

  depends_on = [google_project_service.apis]
}

resource "google_compute_ssl_certificate" "cloudflare_origin" {
  count = var.enable_infra && var.cloudflare_origin_cert != null && var.cloudflare_origin_key != null ? 1 : 0

  name        = "<cert-name>"
  project     = var.project_id
  certificate = var.cloudflare_origin_cert
  private_key = var.cloudflare_origin_key

  lifecycle {
    create_before_destroy = true
  }

  depends_on = [google_project_service.apis]
}

# ── envs/prod/outputs.tf ──────────────────────────────────────────────────────

output "ingress_static_ip" {
  description = "Global IPv4 for the GKE Ingress. Cloudflare proxied A-record target."
  value       = try(google_compute_global_address.ingress[0].address, null)
}

output "ingress_static_ip_name" {
  description = "Must match kubernetes.io/ingress.global-static-ip-name on the Ingress."
  value       = try(google_compute_global_address.ingress[0].name, null)
}

output "ingress_ssl_certificate_name" {
  description = "Must match ingress.gcp.kubernetes.io/pre-shared-cert on the Ingress."
  value       = try(google_compute_ssl_certificate.cloudflare_origin[0].name, null)
}
