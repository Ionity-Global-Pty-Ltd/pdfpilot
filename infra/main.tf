# PDFPilot infrastructure — free-tier only.
# Cloudflare: zone settings + DNS records for pdf.ionity.co.za (DNS-only → Firebase cert).
# The MCP Worker (mcp.ionity.co.za) is deployed by `wrangler deploy` in mcp/; its custom domain is created there.
# Firebase Hosting content is deployed by the Firebase CLI in CI.
# Usage: terraform init && terraform apply -var cloudflare_api_token=... -var cloudflare_account_id=...

terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 4.0" }
  }
}

variable "cloudflare_api_token" { type = string, sensitive = true }
variable "cloudflare_account_id" { type = string }
variable "zone_name" { type = string, default = "ionity.co.za" }
variable "site_id" { type = string, default = "pdf-ionity-co-za" }

provider "cloudflare" { api_token = var.cloudflare_api_token }

data "cloudflare_zone" "ionity" { name = var.zone_name }

# --- Zone settings for a static product site under the free plan ---------------------------------------
resource "cloudflare_zone_settings_override" "ionity" {
  zone_id = data.cloudflare_zone.ionity.id
  settings {
    always_use_https         = "on"
    automatic_https_rewrites = "on"
    min_tls_version          = "1.2"
    tls_1_3                  = "on"
    brotli                   = "on"
    security_level           = "medium"
    ssl                      = "strict"
  }
}

# --- pdf.ionity.co.za → Firebase Hosting (DNS-only so Firebase serves its own certificate) --------------
resource "cloudflare_record" "pdf_cname" {
  zone_id = data.cloudflare_zone.ionity.id
  name    = "pdf"
  type    = "CNAME"
  content = "${var.site_id}.web.app"
  proxied = false
  ttl     = 1
}

resource "cloudflare_record" "pdf_txt" {
  zone_id = data.cloudflare_zone.ionity.id
  name    = "pdf"
  type    = "TXT"
  content = "hosting-site=${var.site_id}"
  ttl     = 1
}

# --- Free Cloudflare features to enable in the dashboard (not all are Terraform-able on the free plan):
#     Bot Fight Mode (free), Cloudflare Web Analytics / RUM (free, already injected? see zone),
#     WAF rate limiting for /api/proxy is not needed: Firebase serves it, not Cloudflare.
