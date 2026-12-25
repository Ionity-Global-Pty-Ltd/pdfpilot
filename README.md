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

## Ionity MCP Hub — mcp.ionity.co.za (Cloudflare Worker `ionity-mcp`)

One endpoint containing all Ionity tools for AI agents (used by ai.ionity.co.za / scope.ionity.co.za):

| Route | What |
|---|---|
| `POST https://mcp.ionity.co.za/pdfpilot/mcp` | PDFPilot MCP — 11 tools: `pdfpilot_info`, `pdfpilot_site_audit`, `pdfpilot_sign_token_qr` (open); `pdfpilot_merge`, `pdfpilot_compress_preserve`, `pdfpilot_pages`, `pdfpilot_split`, `pdfpilot_images_to_pdf`, `pdfpilot_pdf_to_text`, `pdfpilot_invoice`, `pdfpilot_job_status` (auth) |
| `POST https://mcp.ionity.co.za/seo/mcp` | federated SEOPilot MCP (proxy to seo.ionity.co.za/api/mcp, 21 tools) |
| `POST https://mcp.ionity.co.za/scope/mcp` | federated Scope MCP (proxy to scope.ionity.co.za/mcp) |
| `GET /.well-known/mcp.json`, `agent-card.json`, `ard.json`, `did.json`, `/health`, `/` | discovery |

Auth: `Authorization: Bearer <Firebase ID token>` (Google sign-in; accepted projects `ionity-taxpilot`, `scope-ionity`, `ionity-seopilot`, verified against Google JWKs) **or** MCP API key `mpk_<id>_<secret>` (admin-created: `POST /admin/keys` with `Authorization: Bearer <MCP_ADMIN_TOKEN>`; stored SHA-256 in D1; revoke `DELETE /admin/keys/:id`). Rate limit 120 req/min/IP. Inputs: base64 or public URLs (~6.7 MB/PDF, 20 files/call); outputs >3.5 MB become 24 h job artifacts (`GET /api/bin/:id`, `GET /api/jobs/:id`, owner only).

Source: `mcp/` (wrangler.toml → D1 `pdfpilot-mcp` 870b1818-…, KV `pdfpilot-mcp-jobs` 2ea8dddb…). Deploy with the account Workers token:
`cd mcp && CLOUDFLARE_API_TOKEN=<workers token> CLOUDFLARE_ACCOUNT_ID=6c0280c272d9755d9e9d38845ecca0db npx wrangler@4 deploy`
Live test: `node mcp/test/mcp-live.mjs` (uses `mcp/.test-key.txt`).
Docs page: https://pdf.ionity.co.za/mcp/

## Firebase free tier (Spark) — what's used and capacity

Spark limits: Firestore 1 GiB / 50K reads/day / 20K writes/day; Auth 50K MAU; Hosting 10 GB + 360 MB/day transfer; Remote Config 100K fetches/day; Storage `*.firebasestorage.app` free quotas only in us-central1/us-west1/us-east1 (bucket is africa-south1 → usage metered; rules deny all, nothing is stored); Cloud Functions needs Blaze (the `proxy` link function is deployed on the project's Blaze billing account — the web tools themselves need no functions).

PDFPilot is edge/browser-first, so Firebase load per user is tiny: one HTML (~32 KB) + shared JS/CSS/vendor assets (~2.6 MB first visit, cached immutable 30 days; ~60 KB repeat) + ~3 KB `init.json` for auth. **Hosting egress 360 MB/day ≈ ~100–130 new visitors per day** (≈ 3,000–4,000/month) or far more repeat visitors; **Auth 50K MAU** is the hard ceiling for signed-in users (tools work signed-out); Firestore is unused by PDFPilot. The MCP runs on Cloudflare Workers (free 100K requests/day, 10 ms CPU/request, D1 5 GB, KV 100K reads/day, 1K writes/day) — ~3,000–10,000 MCP tool calls/day within the free allowance.

## UI (v1.1)
- Faded SA flag background (`.flag-bg` + `assets/sa-flag.png`, official SVG geometry), dark-mode `.promise` icon fix (SVG stroke:currentColor)
- Rotating tabs: `orientTabs()` sets `data-orient="portrait"` (bottom icon rail, fixed, horizontally scrollable, active tab auto-centred) or `"landscape"` (wrapping pill row) on resize/orientationchange/screen.orientation
- Optional Google sign-in chip in the topbar (`assets/js/auth.js`, Firebase Auth 12.19.0, popup→redirect fallback), Firebase Auth authorised domains include `pdf.ionity.co.za` and `pdf-ionity-co-za.web.app`

## v1.2 (2026-12-25)
- **Policy 986 AED**: `/policy/` page, policy strip before the footer, footer + nav links, `<meta name="copyright">`, JSON-LD copyrightHolder/license on every page, Terms section 11 rewritten (copying = criminal & civil offence), llms.txt/llms-full.txt/robots.txt notes.
- **IONITY product branding**: hero "An IONITY product" pill, workspace home "a product of IONITY", official node mark + wordmark (from index.ionity.co.za), footer links to index.ionity.co.za. Also added PDFPilot to www.ionity.co.za/software.html (section 09 + jump link + JSON-LD + hero + sitemap + llms.txt; repo Ionity-Global/Ionity-offical-website-2026-remaster-Q3-plus).
- **Workspace page 2 (home)**: never empty — big "Upload a file" tab (drop/click, PDF + images), link input, 9 tool shortcuts, IONITY badge. File drop anywhere on the workspace now routes (fixed drop-on-workspace doing nothing).
- **Mouse-follow glare** (ionity.co.za style): `.tool-card`, `.promise article` tilt in 3D and a radial glare follows the pointer (`--gx/--gy`), fine pointers only, reduced-motion aware.
- **Hard indexing**: 16-URL sitemap (added /policy/, /mcp/), IndexNow submitted via SEOPilot + api.indexnow.org + bing (all 200), SEOPilot audit GEO 100 / POPIA 100 for / and /policy/, GSC readiness `ready:true` (domain verified).

## v1.2.1 (2026-12-25) — workspace scroll fix
The workspace is the last section of the landing page, so after a pick/drop the page could not scroll the workspace to the top: a smooth scroll crawled down and stopped at max scroll with the workspace header at the bottom edge, and the PDF canvas rendered out of view above. `scrollWorkspaceIntoView()` now jumps instantly, grows a `#ws-spacer` below the workspace if the document is too short, cancels the browser's own `#workspace` anchor scroll (re-asserting after paint), and the tab strip no longer calls `scrollIntoView` on the page; a small "Opened DUNS.pdf in Sign PDF" toast confirms the jump. Cache version bumped to `?v=1.2.1`. Tests: `tests/scroll-check.mjs`, `tests/scroll-check12.mjs`.

## v1.2.3 (2026-12-25) — sign logo, text segments, compress presets, mobile, brand pack
- **Sign PDF**: new **Logo** signature tab using the official IONITY assets from index.ionity.co.za (orbital node mark + IONITY wordmark) with a "SIGNED" line — full lockup or node mark only. New **Select text** mode: click a highlighted line or drag over words, then place the signature / a "Signed" mark / a date stamp / the signer's name on that text segment.
- **Compress PDF**: Good / Balanced / Small / Aggressive presets plus an optional **Auto target size in KB** that tries a ladder of dpi/quality settings and picks the smallest file that fits.
- **Same 3D on the rest of the page** (ionity.co.za style): tool cards, promise cards, home-tool rows, compress mode cards tilt with a mouse-follow glare; hero headline + section headlines get a moving gradient shimmer; hero copy tilts toward the pointer; topbar links lift as the pointer passes.
- **Uniform mobile**: one set of device targets (320 → 430 phones, 844×390 / 915×412 landscape, 768 tablet, 1280/1440 desktop); safe-area insets, 44px touch targets, 16px inputs (no iOS zoom), landscape phone compaction; the tab strip turns with the screen (rail portrait / compact row landscape). `tests/visual-devices.mjs` (69 checks) + screenshots.
- **Brand asset pack** under `/assets/brand/` (zip + PNG + SVG + `brand.json` + `README.md`), also pushed to the main asset repo `AntwerpDesignsIonity/Ionity-assets-2027-foward` → `subdomains/pdf/assets/brand/` (commit d6e5a5d).
- **MCP hub** `mcp.ionity.co.za` 1.0.1 — tool descriptions updated for the sign logo / text segments / compress presets; `mcp/test/mcp-live.mjs` all pass.
- **Hygiene**: external links normalised to `www.ionity.co.za` (plus index/seo/mcp); SEO keywords expanded; `.github/workflows/ci.yml`; `infra/` Terraform skeleton + free-tier ledger.
