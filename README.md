# PDFPilot — free, browser-only PDF toolkit

**Live: https://pdf.ionity.co.za/**  ·  source in `dist/`  ·  by Ionity Global (Pty) Ltd

Sign PDF · Compress PDF (Preserve / Aggressive) · Page Management (merge, split, extract, delete, rotate) · Images to PDF (JPG, PNG with transparency, WebP, AVIF, HEIC — up to 50 files) · PDF to Images (PNG/JPEG, ZIP) · PDF to Text · Freelance Invoice Template with logo · Planned: Protect PDF, Unlock PDF.

No sign-in. Everything runs in the browser (WebAssembly); files are never uploaded. One anonymous visitor cookie (`pdfpilot_uid`) + visit memory in localStorage; Google Analytics loads only after "Allow analytics". Terms (`/terms/`) and a POPIA privacy notice (`/privacy/`) are on the site.

## Hosting & infrastructure

| Piece | Where |
|---|---|
| Site | Firebase Hosting site `pdf-ionity-co-za` (project `ionity-taxpilot`, Spark free tier), custom domain `pdf.ionity.co.za` (Cloudflare DNS CNAME → `pdf-ionity-co-za.web.app`, DNS only; TLS from Firebase/Google Trust Services) |
| Link proxy | Firebase Function `proxy` (europe-west1, Node 22) at `/api/proxy?url=…` — stream-only, 50 MB cap, 25 s timeout, SSRF guard, PDF/image content types only. Rewritten into Hosting via `firebase.json` |
| Storage | Firebase Storage enabled for the project with locked-down `storage.rules` (deny all). PDFPilot itself never uploads anything — files stay on the device |
| Mirror | GitHub `Ionity-Global-Pty-Ltd/pdfpilot` + `.github/workflows/pages.yml` (GitHub Pages) |
| SEO / indexing | SEOPilot (https://seo.ionity.co.za): AEO/GEO audit 100/100, POPIA 100/100; IndexNow key `zzlkced0a9x8ukuxlckl2gw79cbf0nwg` published at `/zzlkced0a9x8ukuxlckl2gw79cbf0nwg.txt`; 15 URLs submitted (SEOPilot `/api/indexnow` + direct api.indexnow.org) |

DNS records added on the `ionity.co.za` zone: `pdf` CNAME → `pdf-ionity-co-za.web.app`; TXT `pdf` = `hosting-site=pdf-ionity-co-za`; TXT `ionity.co.za` = `hosting-site=pdf-ionity-co-za` (ownership); TXT `_acme-challenge.pdf` (cert challenge); zone setting `rocket_loader=off` (ES modules).

## SEO / AI discovery files in `dist/`

`robots.txt` · `sitemap.xml` (14 URLs) · `llms.txt` · `llms-full.txt` · `manifest.webmanifest` · `.well-known/agent-card.json` · `.well-known/ard.json` · `.well-known/did.json` · `.well-known/security.txt` · per-tool landing pages (`/sign-pdf/`, `/compress-pdf/`, `/merge-pdf/`, `/split-pdf/`, `/rotate-pdf/`, `/images-to-pdf/`, `/pdf-to-images/`, `/pdf-to-text/`, `/invoice-template/`, `/protect-pdf/`, `/unlock-pdf/`) · `/terms/` · `/privacy/` · JSON-LD `@graph` on every page (Organization, WebSite, WebPage, BreadcrumbList, SoftwareApplication/WebApplication, FAQPage, HowTo).

## Rebuild / redeploy

```
python tools/make-assets.py       # icons + OG image
node tools/build-pages.mjs        # /<tool>/ landing pages, /terms/, /privacy/ (reads dist/index.html)
firebase deploy --only hosting:pdf.ionity.co.za --project ionity-taxpilot
firebase deploy --only functions --project ionity-taxpilot        # only when functions/ changes
```

## Tests (headless Chrome, no deps)

```
node tests/serve.cjs &                                   # local static + fixtures server on :8123
BASE=http://localhost:8123 node tests/e2e.mjs            # core: cookie/consent, sign via link & upload, compress, invoice, legal (23 checks)
BASE=http://localhost:8123 node tests/e2e-pages.mjs      # page management: rotate/delete/extract/split/merge + pdf-lib verification (9)
BASE=http://localhost:8123 node tests/e2e-media.mjs      # images→PDF (PNG/JPG/WebP/AVIF), PDF→images, PDF→text, invoice, planned, SEO (22)
node tests/live-extra.mjs                                # production: GA consent gate, theme, sign-by-upload
node tests/live-link.mjs                                 # production: paste a link → /api/proxy → Cloud Function
```
