/* Builds /policy/ (Policy 986 AED notice for PDFPilot), regenerated with build-pages. */
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DIST = join(ROOT, 'dist');
const shell = readFileSync(join(DIST, 'terms', 'index.html'), 'utf8');
const body = `
<h1>Policy 986 AED — Copyright &amp; Anti-Copy Notice</h1>
<p class="updated">PDFPilot · pdf.ionity.co.za · A product of Ionity Global (Pty) Ltd · <strong>Protocol AED 986 // Active</strong> · Effective 25 November 2024 · Last updated 25 December 2026</p>

<div class="callout"><p><strong>PDFPilot is Ionity proprietary software.</strong> © 2018–2026 Antwerp Designs | Ionity Global (Pty) Ltd. All rights reserved. <strong>Copying, cloning, scraping, re-hosting, decompiling, reselling or republishing PDFPilot or any part of it — code, design, copy, icons, artwork, brand or data — is prohibited and is unlawful.</strong> Protected under Policy 986 AED (Absolute Asset Sovereignty) and the AED 900 licence. Infringement is actionable under the Copyright Act 98 of 1978 (South Africa), the Berne Convention and the DMCA.</p></div>

<h2>1. What Policy 986 AED is</h2>
<p>Policy 986 AED is Ionity's asset-sovereignty policy. It governs every Ionity digital asset — websites, tools, software, firmware, artwork, documentation and data — and asserts that all intellectual property, source code, design, visual identity, text and structure remain the exclusive property of Ionity Global (Pty) Ltd. Policy 986 overrules all prior intent and has applied to Ionity assets since 25 November 2024. Full licensing terms are published at <a href="https://www.ionity.today/license.html" target="_blank" rel="noopener">ionity.today/license.html</a>.</p>

<h2>2. What is protected on PDFPilot</h2>
<ul>
  <li><strong>Software:</strong> the PDFPilot web application, its JavaScript/WebAssembly modules, worker code, MCP server, build scripts, tests and any source or minified copies.</li>
  <li><strong>Design:</strong> the interface, layouts, CSS, animations (including the mouse-follow glare and the rotating tab bar), the IONITY/PDFPilot lockup and the faded South African flag background artwork.</li>
  <li><strong>Content:</strong> all written copy, help text, FAQ, SEO metadata, structured data, llms.txt/llms-full.txt, images, icons and the OG/social artwork.</li>
  <li><strong>Brand:</strong> the names PDFPilot and Ionity, the IONITY wordmark and node mark, AEDi, and all associated marks.</li>
</ul>

<h2>3. What you may not do</h2>
<p>Without prior written permission from Ionity Global (Pty) Ltd you may not:</p>
<ul>
  <li>copy, mirror, clone, scrape, frame, re-host or redeploy PDFPilot or any substantial part of it (including view-source / DevTools copying of the code or design);</li>
  <li>modify, adapt, translate, reverse-engineer, decompile or disassemble the Product;</li>
  <li>remove or alter any copyright, Policy 986, watermark, "Made with PDFPilot" footer or other proprietary notice;</li>
  <li>sell, sublicense, rent, lend or redistribute the Product, or use it to build a competing product or service;</li>
  <li>use PDFPilot's name, logo or design to pass off another site as an Ionity product.</li>
</ul>
<p><strong>This is a criminal and civil offence.</strong> Infringement may result in takedown under the DMCA / ECTA (Chapter XIII, notice-and-takedown), delisting from search engines, and civil proceedings for damages, accounts of profit and/or an interdict in the High Court of South Africa. Where done wilfully and for commercial gain, copyright infringement can carry criminal liability under section 27(1) of the Copyright Act 98 of 1978.</p>

<h2>4. What you may do</h2>
<ul>
  <li>Use PDFPilot free of charge to process your own documents, in your browser (files never leave your device except when you explicitly use a link or the MCP).</li>
  <li>Share the links to <a href="https://pdf.ionity.co.za/">pdf.ionity.co.za</a> and to the <a href="/mcp/">MCP</a>.</li>
  <li>Quote brief excerpts with clear attribution (OECD/CC BY-NC-SA 4.0 as marked on Ionity docs) — no bulk copying.</li>
  <li>Businesses/agencies needing a licensed white-label or embedding: contact <a href="mailto:ai@ionity.today">ai@ionity.today</a> for an AED 900 licence.</li>
</ul>

<h2>5. Open-source components</h2>
<p>PDFPilot is built on open-source libraries (PDF.js, pdf-lib, fflate, @jsquash WebP/AVIF decoders, heic2any, PDFMiner-style text extraction) which remain under their own licences (Apache-2.0, MIT). Policy 986 does not override those licences for the libraries themselves; it protects PDFPilot's own software, design, copy and brand as created and combined by Ionity.</p>

<h2>6. Enforcement and reporting infringement</h2>
<p>Ionity monitors for copies and mirrors of its assets. If you find a copy, clone or unauthorised use of PDFPilot, email <a href="mailto:ai@ionity.today">ai@ionity.today</a> with the link. Ionity may issue takedowns, publish infringement records and pursue legal costs. This notice is governed by the laws of the Republic of South Africa; the full legal terms are in the <a href="/terms/">Terms &amp; Conditions</a> (see also section 11, Intellectual Property).</p>

<h2>7. Contact</h2>
<p>Ionity Global (Pty) Ltd · Centurion, Gauteng, South Africa · <a href="mailto:ai@ionity.today">ai@ionity.today</a> · +27 64 699 877 · <a href="https://www.ionity.co.za" target="_blank" rel="noopener">www.ionity.co.za</a> · <a href="https://index.ionity.co.za" target="_blank" rel="noopener">index.ionity.co.za</a></p>
`;
let html = shell
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Policy 986 AED — Copyright &amp; Anti-Copy Notice | PDFPilot | Ionity</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="PDFPilot is Ionity proprietary software protected by Policy 986 AED. Copying, cloning, scraping or re-hosting PDFPilot or any part of it is prohibited and unlawful. © 2018-2026 Antwerp Designs | Ionity Global (Pty) Ltd.">')
  .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://pdf.ionity.co.za/policy/">')
  .replace(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="https://pdf.ionity.co.za/policy/">')
  .replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="Policy 986 AED — Copyright &amp; Anti-Copy Notice | PDFPilot">')
  .replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="PDFPilot is Ionity proprietary software. Copying is prohibited and unlawful under Policy 986 AED. © 2018-2026 Ionity Global (Pty) Ltd.">')
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': 'https://pdf.ionity.co.za/policy/#webpage', url: 'https://pdf.ionity.co.za/policy/', name: 'Policy 986 AED — Copyright & Anti-Copy Notice | PDFPilot', description: 'PDFPilot is Ionity proprietary software protected by Policy 986 AED. Copying, cloning, scraping or re-hosting PDFPilot is prohibited and unlawful.', inLanguage: 'en-ZA', isPartOf: { '@id': 'https://pdf.ionity.co.za/#website' }, dateModified: '2026-12-25', breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'PDFPilot', item: 'https://pdf.ionity.co.za/' }, { '@type': 'ListItem', position: 2, name: 'Policy 986 AED', item: 'https://pdf.ionity.co.za/policy/' }] }, license: 'https://pdf.ionity.co.za/policy/', copyrightHolder: { '@type': 'Organization', '@id': 'https://ionity.co.za/#organization', name: 'Ionity Global (Pty) Ltd' }, copyrightYear: '2026' },
  ] })}</script>`)
  .replace(/<main class="legal">[\s\S]*?<\/main>/, `<main class="legal">\n  <a class="back" href="/">← Back to PDFPilot</a>\n  ${body}\n</main>`);
const dir = join(DIST, 'policy');
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'index.html'), html, 'utf8');
console.log('built /policy/');
