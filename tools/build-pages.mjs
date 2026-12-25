/* Generates the static pages in dist/: landing variants (/sign-pdf/, /compress-pdf/ \u2026), privacy, terms. */
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DIST = join(ROOT, 'dist');
const SITE = 'https://pdf.ionity.co.za';
const TODAY = '2026-12-25';
const landing = readFileSync(join(DIST, 'index.html'), 'utf8');

/* ------------------------------------------------------------------ landing variants */
export const VARIANTS = [
  { slug: 'sign-pdf', tool: 'sign', h1: 'Sign a PDF free — no sign-in, nothing uploaded', title: 'Sign PDF Free — No Sign-In, In Your Browser | PDFPilot', desc: 'Sign a PDF in your browser: draw, type or upload a signature, place it on any page, then download. Free, no account, files never leave your device.', k: 'Option one · Sign PDF', lead: 'Draw, type or upload a signature and place it on any page. Drop a PDF, choose one from your device, or paste a link — all three work.' },
  { slug: 'compress-pdf', tool: 'compress', h1: 'Compress a PDF — Preserve text or shrink heavy scans', title: 'Compress PDF Free — Preserve or Aggressive | PDFPilot', desc: 'Shrink PDFs in your browser. Preserve mode keeps text, links and bookmarks intact; Aggressive mode turns pages into compressed images for heavy scans.', k: 'Compress PDF', lead: 'Preserve mode keeps text, links and bookmarks intact. Aggressive mode converts heavy scans to compressed page images.' },
  { slug: 'merge-pdf', tool: 'pages', h1: 'Merge PDFs and organise pages in seconds', title: 'Merge PDF Free — Combine PDFs in Your Browser | PDFPilot', desc: 'Merge PDFs in your browser: reorder pages by dragging, tick the pages to keep and download one combined PDF. Free, no sign-in, processed on your device.', k: 'Merge PDF', lead: 'Merge multiple PDFs, split files by page range or into single pages, extract or delete specific pages, and rotate pages.' },
  { slug: 'split-pdf', tool: 'pages', h1: 'Split a PDF by range or into single pages', title: 'Split PDF Free — Page Ranges or Single Pages | PDFPilot', desc: 'Split a PDF online for free: choose page ranges that each become their own PDF, or split every page into single-page PDFs and download them as a ZIP.', k: 'Split PDF', lead: 'Split files by page range or into single pages, extract or delete specific pages, and rotate pages.' },
  { slug: 'rotate-pdf', tool: 'pages', h1: 'Rotate PDF pages and delete or extract them', title: 'Rotate PDF Free — Turn, Delete & Extract Pages | PDFPilot', desc: 'Rotate PDF pages left or right, delete pages you do not need and extract the ones you do. Free, browser-only and no sign-in — files never leave your device.', k: 'Rotate PDF', lead: 'Rotate any page, delete what you do not need, extract what you do, and download the updated file.' },
  { slug: 'images-to-pdf', tool: 'img2pdf', h1: 'Convert JPG, PNG, WebP, AVIF and HEIC to PDF', title: 'JPG to PDF Free — PNG, WebP, AVIF, HEIC | PDFPilot', desc: 'Convert JPG, PNG (transparency kept), WebP, AVIF and HEIC into one PDF or separate PDFs. Up to 50 images. Free, no sign-in, nothing uploaded anywhere.', k: 'Images to PDF', lead: 'JPG, PNG, WebP, AVIF and HEIC to PDF. Transparency kept. Up to 50 files.' },
  { slug: 'pdf-to-images', tool: 'pdf2img', h1: 'Render PDF pages to PNG or JPEG', title: 'PDF to PNG or JPG Free — Pages as Images | PDFPilot', desc: 'Turn PDF pages into PNG or JPEG images at 72 to 600 dpi and download them as one ZIP. Free, runs in your browser, no account and no uploads.', k: 'PDF to Images', lead: 'Pages to PNG or JPEG, downloaded as one ZIP.' },
  { slug: 'pdf-to-text', tool: 'pdf2txt', h1: 'Pull the selectable text out of any PDF', title: 'PDF to Text Free — Extract Selectable Text | PDFPilot', desc: 'Extract the selectable text from a PDF page by page. Copy it or download .txt files. Free, in-browser and no uploads — scanned pages are flagged for you.', k: 'PDF to Text', lead: 'Pull the selectable text out of any PDF.' },
  { slug: 'invoice-template', tool: 'invoice', h1: 'A free freelance invoice template with your logo', title: 'Free Invoice Template — Freelance Invoice PDF | PDFPilot', desc: 'Create a freelance invoice in your browser: custom logo, line items, VAT, discount, payment details and terms. Exports a clean PDF. Free, no sign-in.', k: 'Freelance Invoice Template', lead: 'A built-in freelance invoice template with your own logo.' },
  { slug: 'protect-pdf', tool: 'protect', h1: 'Protect a PDF with a password (planned)', title: 'Protect PDF — Add a Password (Planned) | PDFPilot', desc: 'Add a password to a PDF so only people you trust can open it. Planned feature on PDFPilot — free in-browser PDF tools by Ionity Global.', k: 'Planned feature', lead: 'Password protection for PDFs. This one is on the roadmap — the rest of the toolkit is ready to use right now.' },
  { slug: 'unlock-pdf', tool: 'unlock', h1: 'Unlock a PDF with a known password (planned)', title: 'Unlock PDF — Remove a Known Password (Planned) | PDFPilot', desc: 'Remove a password you already know from a PDF so it opens freely. Planned feature on PDFPilot — free in-browser PDF tools by Ionity Global.', k: 'Planned feature', lead: 'Remove a known password from a PDF. This one is on the roadmap — the rest of the toolkit is ready to use right now.' },
];

function variantPage(v, i) {
  const url = `${SITE}/${v.slug}/`;
  let html = landing;
  // head
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(v.title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(v.desc)}">`);
  html = html.replace(/<meta name="keywords" content="[^"]*">/, `<meta name="keywords" content="${esc(`${v.slug.replace(/-/g, ' ')}, free ${v.slug.replace(/-/g, ' ')}, ${v.k} South Africa, PDFPilot, pdf.ionity.co.za, Ionity`)}">`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  html = html.replace(/<link rel="alternate" hreflang="en" href="[^"]*">/, `<link rel="alternate" hreflang="en" href="${url}">`);
  html = html.replace(/<link rel="alternate" hreflang="x-default" href="[^"]*">/, `<link rel="alternate" hreflang="x-default" href="${url}">`);
  html = html.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
  html = html.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(v.title)}">`);
  html = html.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(v.desc)}">`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(v.title)}">`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(v.desc)}">`);
  // JSON-LD: swap the graph for a page-specific one
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">${JSON.stringify(jsonLdVariant(v, i))}</script>`);
  // hero text
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(v.title)}</title>`);
  html = html.replace(/<p class="hero-tag"><span class="dotlive"[\s\S]*?<\/p>/, () => `<p class="hero-tag"><span class="dotlive" aria-hidden="true"></span> ${esc(v.k)} · free · no sign-in</p>`);
  html = html.replace(/href="#(tools|how|privacy|faq|top)"/g, 'href="/#$1"');
  html = html.replace(/<h1 id="hero-title">[\s\S]*?<\/h1>/, `<h1 id="hero-title">${esc(v.h1).replace(/(free|browser|seconds|pages|PDF|logo|password|text)/i, '<span class="grad">$1</span>')}</h1>`);
  html = html.replace(/<p class="hero-lead">[\s\S]*?<\/p>/, `<p class="hero-lead">${esc(v.lead)}</p>`);
  // set the tool on the workspace + hero buttons
  html = html.replace(/<section id="workspace" class="workspace" aria-label="PDFPilot workspace">/, `<section id="workspace" class="workspace" data-default-tool="${v.tool}" aria-label="PDFPilot workspace">`);
  html = html.replace(/data-open-tool="sign"/g, `data-open-tool="${v.tool}"`);
  html = html.replace(/<body id="top">/, `<body id="top" data-default-tool="${v.tool}">`);
  html = html.replace(/<body id="top" class="has-flag">/, `<body id="top" class="has-flag" data-default-tool="${v.tool}">`);
  // quick links in the hero: point to other tools
  html = html.replace(/<button class="btn btn-primary btn-sm hide-sm" type="button" data-open-tool="[a-z0-9]+">Sign a PDF<\/button>/, `<button class="btn btn-primary btn-sm hide-sm" type="button" data-open-tool="${v.tool}">${esc(v.tool === 'invoice' ? 'Open invoice' : v.tool === 'pages' ? 'Manage pages' : v.tool === 'img2pdf' ? 'Convert images' : v.tool === 'pdf2img' ? 'Render pages' : v.tool === 'pdf2txt' ? 'Extract text' : v.tool === 'compress' ? 'Compress PDF' : v.tool === 'sign' ? 'Sign a PDF' : 'Learn more')}</button>`);
  // canonical "hero drop" copy for tools that don't take a PDF first
  if (v.tool === 'invoice') {
    html = html.replace(/<strong>Drop a PDF to sign it<\/strong>/, '<strong>Open the invoice template</strong>');
  }
  if (v.tool === 'img2pdf') {
    html = html.replace(/<strong>Drop a PDF to sign it<\/strong>/, '<strong>Drop images to make a PDF</strong>').replace(/<span class="dz-sub">or drop images to turn them into a PDF<\/span>/, '<span class="dz-sub">JPG · PNG · WebP · AVIF · HEIC — up to 50 at once</span>');
  }
  html = html.replace('<footer class="foot">', (m) => (html.includes('class="policy-strip"') ? m : POLICY_STRIP + m));
  if (!html.includes('name="copyright"')) {
    html = html.replace('<meta name="author" content="Johan Wilhelm van Antwerp — Ionity Global (Pty) Ltd">', '<meta name="author" content="Johan Wilhelm van Antwerp — Ionity Global (Pty) Ltd">\n  <meta name="copyright" content="© 2018-2026 Antwerp Designs | Ionity Global (Pty) Ltd — All Rights Reserved — Policy 986 AED">\n  <meta name="license" content="Proprietary - Policy 986 AED - copying prohibited - https://pdf.ionity.co.za/policy/">\n  <link rel="license" href="https://pdf.ionity.co.za/policy/">');
  }
  return html;
}

const POLICY_STRIP = `  <!-- Policy 986 notice: Ionity proprietary software, copying is unlawful -->
  <section class="policy-strip" id="policy986" aria-label="Policy 986 AED copyright notice">
    <div class="policy-in">
      <img class="policy-mark" src="/assets/img/ionity-node-mark-transparent.svg" alt="IONITY" width="36" height="36" loading="lazy">
      <div class="policy-copy">
        <strong>© 2018–<span data-year>2026</span> Antwerp Designs | Ionity Global (Pty) Ltd — All Rights Reserved · <a href="/policy/">Policy 986 AED</a> · Active.</strong>
        <span>PDFPilot is proprietary software. <em>Copying, cloning, scraping, re-hosting, decompiling or republishing this site or its code, design or content is prohibited and unlawful</em> — protected under the Copyright Act 98 of 1978, the Berne Convention and the DMCA. An <a href="https://index.ionity.co.za" target="_blank" rel="noopener">IONITY</a> product. <a href="/policy/">Read the full notice →</a></span>
      </div>
      <span class="policy-seal" aria-hidden="true">986<small>AED</small></span>
    </div>
  </section>

`;
function jsonLdVariant(v, i) {
  const url = `${SITE}/${v.slug}/`;
  return { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: v.title, description: v.desc, inLanguage: 'en-ZA', isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#app` }, dateModified: TODAY,
      breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [ { '@type': 'ListItem', position: 1, name: 'PDFPilot', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: v.h1, item: url } ] },
      mainEntity: { '@type': 'SoftwareApplication', name: `PDFPilot — ${v.k}`, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url, description: v.desc, offers: { '@type': 'Offer', price: '0', priceCurrency: 'ZAR' }, isAccessibleForFree: true, publisher: { '@id': 'https://ionity.co.za/#organization' } } },
    { '@type': 'HowTo', name: v.h1, totalTime: 'PT2M', step: [
      { '@type': 'HowToStep', name: 'Open the tool', text: `Go to ${url} — it opens the ${v.k} workspace in your browser.` },
      { '@type': 'HowToStep', name: 'Add your file', text: v.tool === 'invoice' ? 'Fill in the invoice template and add your logo.' : 'Drop your PDF or image onto the page, choose it from your device, or paste a link.' },
      { '@type': 'HowToStep', name: 'Process and download', text: 'Use the tool options, then download the result. Nothing is uploaded; the file stays on your device.' },
    ] },
  ] };
}

/* ------------------------------------------------------------------ legal pages */
const legalShell = (title, desc, slug, body, breadcrumbName) => `<!doctype html>
<html lang="en-ZA" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)} | PDFPilot</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="robots" content="index,follow,max-snippet:-1">
  <meta name="theme-color" content="#ffffff">
  <meta name="copyright" content="© 2018-2026 Antwerp Designs | Ionity Global (Pty) Ltd — All Rights Reserved — Policy 986 AED">
  <meta name="license" content="Proprietary - Policy 986 AED - copying prohibited - ${SITE}/policy/">
  <link rel="license" href="${SITE}/policy/">
  <link rel="canonical" href="${SITE}/${slug}/">
  <link rel="icon" type="image/png" href="/assets/favicon.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&family=Roboto+Mono:wght@400;500&display=swap" rel="stylesheet">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="PDFPilot by Ionity">
  <meta property="og:locale" content="en_ZA">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${SITE}/assets/og.png">
  <meta property="og:url" content="${SITE}/${slug}/">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="/styles.css?v=1.2.3">
  <script src="/theme.js?v=1.2.3"></script>
  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': `${SITE}/${slug}/#webpage`, url: `${SITE}/${slug}/`, name: title, description: desc, inLanguage: 'en-ZA', isPartOf: { '@id': `${SITE}/#website` }, dateModified: TODAY, breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [ { '@type': 'ListItem', position: 1, name: 'PDFPilot', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: breadcrumbName, item: `${SITE}/${slug}/` } ] } },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'PDFPilot with AEDi', publisher: { '@id': 'https://ionity.co.za/#organization' } },
  ] })}</script>
</head>
<body id="top">
<div class="flag-bg" aria-hidden="true"></div>
<header class="topbar">
  <a class="lockup" href="/" aria-label="IONITY PDFPilot — home">
    <span class="lockup-row">
      <img class="wm-light" src="/assets/ionity-wordmark-blue.png" alt="IONITY" width="118" height="32" style="height:19px;width:auto">
      <img class="wm-dark" src="/assets/ionity-wordmark-white.png" alt="IONITY" width="118" height="32" style="height:19px;width:70px">
    </span>
    <span class="lockup-sub">PDFPilot <b>with</b> <i>AEDi</i></span>
  </a>
  <nav class="topnav" aria-label="Primary">
    <a href="/#tools">Tools</a>
    <a href="/#how">How it works</a>
    <a href="/#privacy">Privacy &amp; POPIA</a>
    <a href="/#faq">FAQ</a>
    <a href="/mcp/">MCP</a>
    <a href="/policy/">Policy 986</a>
  </nav>
  <span class="spacer"></span>
  <a class="btn btn-primary btn-sm hide-sm" href="/?tool=sign#workspace">Sign a PDF</a>
  <button class="icon-btn" id="btn-theme" type="button" aria-label="Switch light or dark appearance" title="Light / dark">
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" fill="currentColor"/></svg>
  </button>
</header>
<main class="legal">
  <a class="back" href="/">← Back to PDFPilot</a>
  ${body}
</main>
<footer class="foot">
  <div class="foot-inner">
    <p>© 2018–<span data-year>2026</span> Antwerp Designs | Ionity Global (Pty) Ltd — All Rights Reserved · Policy 986 AED</p>
    <nav class="foot-links" aria-label="Footer">
      <a href="https://www.ionity.co.za" target="_blank" rel="noopener">www.ionity.co.za</a>
      <a href="https://index.ionity.co.za" target="_blank" rel="noopener">index.ionity.co.za</a>
      <a href="/mcp/">MCP</a>
      <a href="/policy/">Policy 986 AED</a>
      <a href="/terms/">Terms &amp; Conditions</a>
      <a href="/privacy/">Privacy &amp; Cookie Notice</a>
      <a href="/llms.txt">llms.txt</a>
      <a href="mailto:ai@ionity.today">ai@ionity.today</a>
    </nav>
    <p class="motto">BUILDING TOMORROW, TODAY</p>
  </div>
  <div class="policy-in" style="max-width:1120px;margin:0 auto;padding:0 20px 18px;display:flex;gap:12px;align-items:center;font-size:12px;color:var(--ionity-text-muted);line-height:1.55">
    <img src="/assets/img/ionity-node-mark-transparent.svg" alt="IONITY" width="30" height="30" style="flex:none">
    <span><strong style="color:var(--ionity-text)">PDFPilot is proprietary software.</strong> <em style="font-style:normal;color:var(--warn);font-weight:600">Copying, cloning, scraping, re-hosting or republishing is prohibited and unlawful</em> — <a href="/policy/">Policy 986 AED</a> · © 2018–<span data-year>2026</span> Antwerp Designs | Ionity Global (Pty) Ltd. An <a href="https://index.ionity.co.za" target="_blank" rel="noopener">IONITY</a> product.</span>
  </div>
</footer>
<script>document.querySelectorAll('[data-year]').forEach(function(n){n.textContent=String(new Date().getFullYear())});</script>
</body>
</html>
`;

export const TERMS_BODY = `
<h1>Terms &amp; Conditions</h1>
<p class="updated">PDFPilot — pdf.ionity.co.za · Last updated: 25 December 2026 · Effective from the same date</p>

<div class="callout"><p><strong>In plain words:</strong> PDFPilot is a free tool that runs in your browser. Your files stay on your device, so there is nothing for us to store and nothing for us to look at. You are responsible for the files you open and for having the right to edit them. We take care to make the tool work well, but we provide it \u201cas is\u201d — please keep a copy of your originals.</p></div>

<h2>1. Who we are</h2>
<p>PDFPilot (<strong>pdf.ionity.co.za</strong>) is a free website and browser-based toolset operated by <strong>Ionity Global (Pty) Ltd</strong> (trading as Ionity / Antwerp Designs), Centurion, Gauteng, South Africa (\u201cIonity\u201d, \u201cwe\u201d, \u201cus\u201d, \u201cour\u201d). You can reach us at <a href="mailto:ai@ionity.today">ai@ionity.today</a> or +27 64 699 877.</p>

<h2>2. Acceptance of these terms</h2>
<p>By opening, browsing or using PDFPilot you agree to these Terms &amp; Conditions, our <a href="/privacy/">Privacy &amp; Cookie Notice</a>, and our approach to your information under the Protection of Personal Information Act 4 of 2013 (\u201cPOPIA\u201d). If you do not agree, please do not use the site.</p>

<h2>3. The service</h2>
<p>PDFPilot provides free, self-service tools for working with PDF and image files. Currently these include Sign PDF; Compress PDF (Preserve and Aggressive modes); Page Management (merge, split, extract, delete and rotate pages); Images to PDF (JPG, PNG, WebP, AVIF and HEIC); PDF to Images; PDF to Text; and a freelance invoice template. Protect PDF and Unlock PDF are shown as planned features and are not yet available.</p>
<p>All processing happens inside your web browser, on your own device, using software delivered by us. No document you open with the tools is uploaded to, stored on or viewed by our servers.</p>

<h2>4. Free to use, no account</h2>
<p>PDFPilot is provided free of charge. You do not need to create an account or sign in. We may add, change, limit, suspend or discontinue any tool, or the whole service, at any time and without notice. We will try to give reasonable notice of material changes on this page.</p>

<h2>5. Your responsibilities — and your data</h2>
<p>Because the tools run in your browser, <strong>you</strong> are the person who decides what to open and what to do with it. You are responsible for:</p>
<ul>
  <li>the files you choose to process, and for having the right to view, edit, sign, convert, compress or share them;</li>
  <li>keeping your own backups — PDFPilot does not store your files, so we cannot recover a file that you lose, overwrite or misplace;</li>
  <li>ensuring that your use of the tool complies with the law that applies to you, including POPIA and any confidentiality or contractual duties you may owe to others;</li>
  <li>any document you produce with the tools (for example, making sure an invoice, signed document or converted file is accurate and fit for its purpose).</li>
</ul>

<h2>6. No responsibility for data in files, or for viewing of that data</h2>
<p>PDFPilot is a neutral tool. We do not receive, store, control, inspect, monitor, index or use the contents of the files you open with the tools. Accordingly, to the fullest extent permitted by law:</p>
<ul>
  <li>we are <strong>not responsible or liable</strong> for the data, information, images, text or other content contained in any file you choose to open or process with PDFPilot;</li>
  <li>we are <strong>not responsible or liable</strong> for the viewing, display, sharing, publication, copying, loss, corruption or further use of that data by you or by any other person, whether or not the tools were involved;</li>
  <li>we are <strong>not the responsible party or operator</strong> (as those terms are used in POPIA) for the personal information in the documents you choose to open — you, as the person handling that information, are responsible for it;</li>
  <li>we do not view, read or access your documents, and nothing in these terms creates any duty for us to do so.</li>
</ul>

<h2>7. Acceptable use</h2>
<p>You agree not to use PDFPilot: (a) for any unlawful purpose, or to infringe anyone's rights; (b) to break, remove or circumvent a password or other protection on a file unless you are lawfully entitled to do so; (c) to spread malware or attempt to interfere with the site or its security; (d) in a way that harms the site, its reputation or other users, including automated scraping or denial-of-service behaviour; or (e) to process material that is illegal, defamatory or that you have no right to handle.</p>

<h2>8. Signatures and electronic documents</h2>
<p>The Sign PDF tool places a visible image of your signature and a dated stamp on a page. It confirms your intent to sign and is suitable for everyday documents. It is <strong>not</strong> a certificate-based, audit-trailed electronic signature complying with eIDAS or the standards of the South African Accreditation Authority (ZAdCA), and it should not be used where such a standard is required (for example, certain registrable deeds, wills or regulated transactions). You remain responsible for choosing a signing method that meets the legal requirements of your transaction.</p>

<h2>9. Invoices and templates</h2>
<p>The invoice template is a formatting aid only. It is not tax, legal, accounting or financial advice, and it does not make your invoice compliant with SARS requirements or the VAT Act. Check all details, VAT numbers and amounts before issuing it.</p>

<h2>10. Third-party links and services</h2>
<p>When you paste a link, PDFPilot fetches the file at that address on your instruction, either directly from your browser or through a pass-through proxy operated by us. We do not review, endorse or take responsibility for third-party websites or the content they serve. Fonts and optional Google Analytics are loaded from Google's servers.</p>

<h2>11. Intellectual property — Policy 986 AED · copying is unlawful</h2>
<p>All intellectual property in PDFPilot — the name, the Ionity name, wordmark and node mark, AEDi, this website's design, layout, CSS, animations, text, software, code, graphics, icons and data — belongs exclusively to Ionity Global (Pty) Ltd (© 2018–2026 Antwerp Designs | Ionity Global (Pty) Ltd, all rights reserved) and is protected by copyright and trade-mark law under <strong>Policy 986 AED</strong> (Absolute Asset Sovereignty, effective 25 November 2024) and the Copyright Act 98 of 1978. You may use PDFPilot free of charge for your own personal or business purposes, and you own the files you create. You may not, without our prior written permission, copy, clone, scrape, mirror, frame, re-host, decompile, reverse-engineer, resell, sublicense, distribute or republish the service or any substantial part of it, or present it as your own. <strong>Doing so is prohibited and is a criminal and civil offence:</strong> we will pursue takedowns, delisting and legal action for damages, an account of profits and/or an interdict, and wilful infringement for commercial gain can carry criminal liability under section 27(1) of the Copyright Act. An AED 900 licence may be available for licensed commercial white-labelling — contact <a href="mailto:ai@ionity.today">ai@ionity.today</a>. See the full <a href="/policy/">Policy 986 AED notice</a>. Open-source components (PDF.js, pdf-lib, fflate, @jsquash decoders, heic2any) remain under their own licences.</p>

<h2>12. Disclaimers</h2>
<p>PDFPilot is provided \u201cas is\u201d and \u201cas available\u201d. While we work hard to make the tools reliable, we do not warrant that the service will be uninterrupted, error-free, secure or fit for any particular purpose, or that any output will be accurate or complete. Complex PDFs (unusual fonts, forms, scanned pages, password-protected files) may not convert perfectly. To the fullest extent permitted by law, we disclaim all warranties, whether express or implied.</p>

<h2>13. Limitation of liability</h2>
<p>To the fullest extent permitted by law, Ionity Global (Pty) Ltd, its directors, employees and suppliers will not be liable for any indirect, incidental, special or consequential loss or damage, or for any loss of data, profits, revenue or goodwill, arising from or in connection with your use of, or inability to use, PDFPilot. Where liability cannot be excluded, our total aggregate liability for any claim relating to PDFPilot is limited to R100 (one hundred rand). Nothing in these terms excludes liability that cannot lawfully be excluded under South African law, including under the Consumer Protection Act 68 of 2008 where it applies.</p>

<h2>14. Indemnity</h2>
<p>You indemnify Ionity Global (Pty) Ltd against any claims, losses or costs arising from your unlawful use of the service, from content in the files you process, or from your breach of these terms.</p>

<h2>15. Privacy, cookies and POPIA</h2>
<p>Our <a href="/privacy/">Privacy &amp; Cookie Notice</a> explains, in short: one anonymous first-party cookie keeps count of visitors and remembers your visit; optional Google Analytics loads only if you allow it; we do not collect your files; and we do not sell personal information. You may exercise your POPIA rights (access, correction, deletion, objection) by emailing <a href="mailto:ai@ionity.today">ai@ionity.today</a>. Our information officer can be reached at the same address.</p>

<h2>16. Changes to the service and these terms</h2>
<p>We may update the service and these terms from time to time. The \u201cLast updated\u201d date at the top shows when they last changed. Continuing to use PDFPilot after an update means you accept the revised terms.</p>

<h2>17. Governing law and disputes</h2>
<p>These terms are governed by the laws of the Republic of South Africa. You and we consent to the non-exclusive jurisdiction of the courts of South Africa in respect of any dispute. Before going to court, please email us at <a href="mailto:ai@ionity.today">ai@ionity.today</a> so we can try to resolve the matter quickly and fairly.</p>

<h2>18. General</h2>
<p>If any part of these terms is found unenforceable, the rest remains in force. Our failure to enforce a provision is not a waiver. These terms, the Privacy &amp; Cookie Notice and any notices on the site are the whole agreement between you and us about PDFPilot.</p>

<h2>19. Contact</h2>
<p>Ionity Global (Pty) Ltd · Centurion, Gauteng, South Africa · <a href="mailto:ai@ionity.today">ai@ionity.today</a> · +27 64 699 877 · <a href="https://www.ionity.co.za">www.ionity.co.za</a></p>
`;

export const PRIVACY_BODY = `
<h1>Privacy &amp; Cookie Notice</h1>
<p class="updated">PDFPilot — pdf.ionity.co.za · Last updated: 25 December 2026</p>

<div class="callout"><p><strong>The short version:</strong> PDFPilot works in your browser. The PDFs and images you open are not uploaded to us and are not stored by us. We use no account system. We keep one anonymous cookie to count visitors, and we load Google Analytics only if you click \u201cAllow analytics\u201d.</p></div>

<h2>1. Who is responsible</h2>
<p>Ionity Global (Pty) Ltd (Centurion, Gauteng, South Africa; <a href="mailto:ai@ionity.today">ai@ionity.today</a>) operates pdf.ionity.co.za and is the responsible party for the limited personal information described below, as contemplated by the Protection of Personal Information Act 4 of 2013 (\u201cPOPIA\u201d).</p>

<h2>2. Your documents</h2>
<p>PDFs and images you open with PDFPilot are processed entirely on your device by JavaScript and WebAssembly running in your browser. They are not transmitted to our servers or to any third party, and we cannot access, recover or view them. If you paste a link to a file you instruct the site to fetch that file: your browser tries a direct request to that address first, and if the site blocks that, the request is passed through our Cloudflare Worker proxy purely to stream the file to your browser. The proxied file is streamed, not stored, and we keep no copy of it.</p>
<p>Because we never receive your documents, we are not the responsible party for personal information inside them. If you are processing someone else's personal information, you do so under your own POPIA responsibilities as the person handling that information.</p>

<h2>3. What we do collect</h2>
<table>
  <tr><th>What</th><th>Why</th><th>Where it lives</th><th>How long</th></tr>
  <tr><td><strong>pdfpilot_uid</strong> cookie — a random anonymous ID (for example <code>pp_k3f9a1\u2026</code>)</td><td>To count visitors (unique users) and remember that this browser has visited before, so the tool can show a \u201cWelcome back\u201d chip. No sign-in is involved.</td><td>Your browser only (not sent to us)</td><td>400 days, or until you clear cookies</td></tr>
  <tr><td><strong>pdfpilot_user</strong> and <strong>pdfpilot_consent</strong> in local storage</td><td>Your visit count, first-visit date and your cookie choice.</td><td>Your browser only</td><td>Until you clear site data</td></tr>
  <tr><td><strong>Google Analytics 4</strong> event data (page views, tool opened types, anonymous user ID, approximate location derived from IP, device and browser type)</td><td>To understand which tools are used so we can improve them. Only loaded after you click \u201cAllow analytics\u201d. No advertising or cross-site tracking cookies are used.</td><td>Processed by Google as our operator; IP anonymisation requested</td><td>As per Google Analytics retention settings (14 months)</td></tr>
  <tr><td><strong>Technical logs</strong> (IP address, timestamp, requested URL, browser user-agent)</td><td>Security, abuse prevention and delivering the site (Cloudflare / hosting provider as operator).</td><td>Hosting and CDN providers</td><td>Up to 30 days</td></tr>
</table>
<p>We do not sell, rent or trade personal information. We do not build advertising profiles.</p>

<h2>4. Cookies</h2>
<ul>
  <li><strong>Strictly necessary:</strong> <code>pdfpilot_uid</code> — anonymous visitor counting. Set when you open the site because it is needed for the visitor counter and the visit memory you see in the workspace. It contains no personal information.</li>
  <li><strong>Optional analytics:</strong> Google Analytics 4 (<code>_ga</code>, <code>_ga_*</code>) — set only after you allow analytics. You can change your mind at any time by clearing site data in your browser (or using the \u201cEssential only\u201d option at your next visit).</li>
  <li>We use no advertising cookies, no Facebook or other social pixels, and no cross-site trackers.</li>
</ul>

<h2>5. Your rights under POPIA</h2>
<p>You may ask us to confirm what personal information we hold about you, to correct or delete it, or to object to its processing, and you may lodge a complaint with the Information Regulator of South Africa (enquiries@inforegulator.org.za). Because the visitor cookie lives only in your browser and Analytics is optional, most of this information never reaches us. For anything that does, email <a href="mailto:ai@ionity.today">ai@ionity.today</a> and we will respond within the time periods POPIA allows.</p>

<h2>6. Where information is processed</h2>
<p>The site is delivered through Cloudflare's global network. Google Analytics data may be processed outside South Africa by Google. By choosing to allow analytics you consent to that processing. If you choose \u201cEssential only\u201d, nothing leaves your browser except the technical request needed to load the site.</p>

<h2>7. Security</h2>
<p>The site is served over HTTPS with modern TLS. Because your documents never leave your device, there is no central store of documents for anyone to breach.</p>

<h2>8. Changes</h2>
<p>We will update this notice here if our practices change. The \u201cLast updated\u201d date shows the latest revision.</p>
`;

/* ------------------------------------------------------------------ build */
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function write(slug, html) {
  const dir = join(DIST, slug);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
}

VARIANTS.forEach((v, i) => write(v.slug, variantPage(v, i)));
write('terms', legalShell('Terms & Conditions', 'PDFPilot terms and conditions: free browser-only PDF tools, provided as is. Ionity is not responsible for the data in files you choose to open, nor for how those files are viewed or used.', 'terms', TERMS_BODY, 'Terms & Conditions'));
write('privacy', legalShell('Privacy & Cookie Notice', 'How PDFPilot handles privacy: files stay on your device, one anonymous visitor cookie, consent-based Google Analytics, POPIA rights.', 'privacy', PRIVACY_BODY, 'Privacy & Cookie Notice'));
console.log(`built ${VARIANTS.length} landing variants + /terms/ + /privacy/`);
