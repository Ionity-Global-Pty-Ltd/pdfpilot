# PDFPilot infrastructure — Terraform + free-tier ledger

Everything PDFPilot runs on is **free-tier** (quote + free-only, no paid SKUs). Keep this file updated when a resource changes.

## Free-tier ledger (quotes)

| Service | Free tier | How PDFPilot uses it |
|---|---|---|
| Firebase Hosting (Spark) | 10 GB storage, 360 MB/day transfer | Static site `dist/` → `pdf-ionity-co-za.web.app`; custom domain `pdf.ionity.co.za` (DNS-only CNAME in Cloudflare, TLS by Google) |
| Cloud Functions (2nd gen) | 2M invocations/month (needs Blaze to deploy; runs free) | `proxy` (europe-west1) — `/api/proxy` link fetch for the "paste a link" feature |
| Firebase Auth | 50K MAU, Google IdP free | Google sign-in chip on the workspace; ID token unlocks the MCP hub |
| Firebase Firestore | 1 DB free (50K reads/day, 20K writes/day) | Not used by PDFPilot (no user data stored) |
| Cloud Storage (Firebase) | 5 GB (Spark) / Blaze pay-as-you-go; africa-south1 bucket exists | Not used for PDFs — files never leave the device |
| Google Analytics 4 | Free | Optional, consent-gated (`pdfpilot_consent=all`), anonymised |
| Cloudflare Workers (ionity-mcp) | 100K requests/day free | `mcp.ionity.co.za` — Ionity MCP hub (11 PDFPilot tools + `/seo/mcp` + `/scope/mcp` federation) |
| Cloudflare D1 | 5 GB storage, 100K reads/day | `pdfpilot-mcp` — API keys + job artifacts (24 h expiry) |
| Cloudflare KV | 100K reads/day, 1K writes/day | `pdfpilot-mcp-jobs` — job index |
| Cloudflare DNS (zone `ionity.co.za`) | Free | `pdf` CNAME (DNS only → Firebase cert), `mcp` proxied Worker custom domain |

> The Firebase project `ionity-taxpilot` is on the Blaze plan because Cloud Functions and the africa-south1 bucket require it; the workloads above stay inside the free quotas. Do not enable paid SKUs.

## Terraform

`infra/main.tf` describes the Cloudflare side (zone settings + Worker record) and the Firebase Hosting site. The Google provider needs an Application Default Credentials session (`gcloud auth application-default login`); the Cloudflare provider needs an API token with Workers/DNS edit scopes.

```bash
cd infra
terraform init
terraform plan  -var "cloudflare_api_token=$CLOUDFLARE_API_TOKEN" -var "cloudflare_account_id=$CLOUDFLARE_ACCOUNT_ID"
terraform apply
```

State is local (`terraform.tfstate` is git-ignored). For CI, point the backend at a bucket — but the resources are tiny and rarely change, so manual apply is fine.

## CI

`.github/workflows/ci.yml` runs on every push/PR: JS syntax gate, static page checks (Policy 986 strip, copyright meta, all 15 pages), brand pack presence, MCP worker syntax, then the headless-browser e2e suites (`e2e`, `e2e-pages`, `e2e-media`, scroll, new features, headline 3D, device matrix). On `main` it deploys to Firebase Hosting when the `FIREBASE_TOKEN` secret is set.

`.github/workflows/pages.yml` publishes `dist/` to GitHub Pages as a mirror.

## Cloudflare

- Zone `ionity.co.za` is Cloudflare-managed.
- `mcp.ionity.co.za` is a Cloudflare Worker custom domain (proxied, `ionity-mcp`).
- `pdf.ionity.co.za` stays DNS-only so Firebase Hosting can serve its own certificate — putting it behind the orange cloud would need a Cloudflare Origin CA cert and breaks Firebase's automatic TLS.
- Free-tier features worth having and safe to enable: Bot Fight Mode (already available), Analytics/RUM (free), and a WAF rate-limit rule on `/api/proxy` (Firebase hosts `/api/*`; the Worker holds its own rate limits).

## Account access

Only `@ionity.digital`, `@ionity.today` and `@ionity.co.za` accounts may be granted access to the Firebase/Cloudflare/GitHub projects (enforced in the consoles; not shown on the site).
