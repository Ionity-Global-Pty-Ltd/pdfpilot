# PDFPilot — free, browser-only PDF toolkit

**Live at https://pdf.ionity.co.za/** (site source in `dist/`)

Sign PDF · Compress PDF (Preserve / Aggressive) · Page Management (merge, split, extract, delete, rotate) · Images to PDF (JPG, PNG with transparency, WebP, AVIF, HEIC — up to 50 files) · PDF to Images (PNG/JPEG, ZIP) · PDF to Text · Freelance Invoice Template with logo · Planned: Protect PDF, Unlock PDF.

No sign-in. Files are processed on the device with WebAssembly and never uploaded. An anonymous cookie counts visits; Google Analytics loads only after consent. Terms and a POPIA privacy notice are on the site (`/terms/`, `/privacy/`).

## Hosting

- **Primary:** Firebase Hosting site `pdf-ionity-co-za` (project `ionity-taxpilot`, free Spark tier), attached to the custom domain `pdf.ionity.co.za`.
- **Mirror:** GitHub Pages (`.github/workflows/pages.yml` deploys `dist/`).
- **Link proxy fallback:** `worker/` is a Cloudflare Worker (stream-only `/api/proxy`) and `functions/` is the same handler as a Firebase Cloud Function-style export.
- **Indexing:** SEO is handled via SEOPilot (https://seo.ionity.co.za). `sitemap.xml`, `robots.txt`, `llms.txt`, per-tool landing pages and JSON-LD are built into `dist/`.

## Rebuild

```
python tools/make-assets.py        # icons + OG image
node tools/build-pages.mjs         # tool landing pages, /terms/, /privacy/
firebase deploy --only hosting:pdf.ionity.co.za --project ionity-taxpilot
```
