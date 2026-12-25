/* Generates /mcp/ on pdf.ionity.co.za: how to use PDFPilot as an MCP tool via mcp.ionity.co.za. */
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DIST = join(ROOT, 'dist');
const legal = readFileSync(join(ROOT, 'tools', 'build-pages.mjs'), 'utf8');
// Reuse the legal shell by importing the module? build-pages has no exports; build a small page in the same head/body style.
const shell = readFileSync(join(DIST, 'terms', 'index.html'), 'utf8');
const body = `
<h1>PDFPilot MCP — for AI agents on ai.ionity.co.za, scope.ionity.co.za &amp; mcp.ionity.co.za</h1>
<p class="updated">Endpoint: <code>https://mcp.ionity.co.za/pdfpilot/mcp</code> · Hub: <a href="https://mcp.ionity.co.za/">mcp.ionity.co.za</a> · Updated 25 December 2026</p>

<div class="callout"><p><strong>One endpoint, all the Ionity tools.</strong> The Ionity MCP Hub at <strong>mcp.ionity.co.za</strong> exposes the PDFPilot tools (11) and federates the SEOPilot (<code>/seo/mcp</code>) and Scope (<code>/scope/mcp</code>) MCP servers. AI clients used by <a href="https://ai.ionity.co.za">ai.ionity.co.za</a> (Fusion) and <a href="https://scope.ionity.co.za">scope.ionity.co.za</a> connect with the same Google sign-in ID token.</p></div>

<h2>1. Client configuration</h2>
<pre style="background:var(--ionity-surface-2);padding:14px;border-radius:10px;overflow:auto;font-size:12.5px">{
  "mcpServers": {
    "ionity": {
      "type": "http",
      "url": "https://mcp.ionity.co.za/pdfpilot/mcp",
      "headers": { "Authorization": "Bearer &lt;FIREBASE_ID_TOKEN or mpk_...&gt;" }
    }
  }
}</pre>
<p>Stdio clients: <code>npx -y mcp-remote https://mcp.ionity.co.za/pdfpilot/mcp --header "Authorization: Bearer &lt;token&gt;"</code></p>
<p>Hub routes: <code>/pdfpilot/mcp</code> (PDFPilot tools) · <code>/seo/mcp</code> (SEOPilot, 21 tools) · <code>/scope/mcp</code> (Scope forensics) · <code>/.well-known/mcp.json</code> manifest · <code>/health</code></p>

<h2>2. Authentication</h2>
<ul>
  <li><strong>Google sign-in ID token</strong> — sign in on <a href="https://pdf.ionity.co.za/">pdf.ionity.co.za</a>, <a href="https://scope.ionity.co.za/">scope.ionity.co.za</a> or <a href="https://ai.ionity.co.za/">ai.ionity.co.za</a>; the Firebase ID token is verified against Google's public keys (projects <code>ionity-taxpilot</code>, <code>scope-ionity</code>, <code>ionity-seopilot</code>). Tokens expire after ~1 hour.</li>
  <li><strong>MCP API keys</strong> (<code>mpk_&lt;id&gt;_&lt;secret&gt;</code>) for headless automation; created by an Ionity admin and stored SHA-256-hashed in D1; revocable.</li>
  <li><strong>No token needed</strong> for <code>initialize</code>, <code>ping</code>, <code>tools/list</code>, <code>prompts/list</code>, <code>resources/list</code>, and the read-only tools <code>pdfpilot_info</code>, <code>pdfpilot_site_audit</code> and <code>pdfpilot_sign_token_qr</code>.</li>
</ul>

<h2>3. Tools</h2>
<table>
  <tr><th>Tool</th><th>What it does</th></tr>
  <tr><td><code>pdfpilot_info</code></td><td>Capabilities, limits, auth, privacy posture.</td></tr>
  <tr><td><code>pdfpilot_merge</code></td><td>Merge 2+ PDFs (base64 or public URLs) into one PDF.</td></tr>
  <tr><td><code>pdfpilot_compress_preserve</code></td><td>Lossless Preserve compression (text, links, bookmarks intact).</td></tr>
  <tr><td><code>pdfpilot_pages</code></td><td>Extract, delete, rotate (90/180/270) or reorder pages.</td></tr>
  <tr><td><code>pdfpilot_split</code></td><td>Split into single pages or by ranges (<code>"1-3 | 4-8 | 9"</code>) → ZIP.</td></tr>
  <tr><td><code>pdfpilot_images_to_pdf</code></td><td>JPG/PNG (base64/URL, up to 20) into one PDF; A4/Letter/fit, fit or fill.</td></tr>
  <tr><td><code>pdfpilot_pdf_to_text</code></td><td>Selectable text per page (no OCR; scanned pages flagged).</td></tr>
  <tr><td><code>pdfpilot_invoice</code></td><td>Freelance invoice PDF from the built-in template (line items, VAT, ZAR default).</td></tr>
  <tr><td><code>pdfpilot_job_status</code></td><td>Fetch a 24-hour job artifact (metadata + download URL).</td></tr>
  <tr><td><code>pdfpilot_site_audit</code></td><td>Live health/SEO check of pdf.ionity.co.za.</td></tr>
  <tr><td><code>pdfpilot_sign_token_qr</code></td><td>Signing placement spec for the browser Sign PDF tool.</td></tr>
</table>

<h2>4. Limits &amp; privacy</h2>
<ul>
  <li>Inputs: base64 or public http(s) URLs · up to ~6.7 MB per PDF (14 MB request body) · up to 20 files per call · URL fetch max 30 MB, 25 s timeout.</li>
  <li>Outputs: under 3.5 MB returned inline as base64; larger outputs become job artifacts in the hub's D1 database for 24 hours (download with the same token).</li>
  <li>Processing is in memory at the edge; nothing is stored unless a job artifact is created. Private/loopback/metadata addresses are blocked (SSRF guard).</li>
  <li>Rate limit: 120 requests per minute per IP.</li>
  <li>Signing with your own signature, Aggressive compression, PDF → images and WebP/AVIF/HEIC run in the browser at <a href="https://pdf.ionity.co.za/">pdf.ionity.co.za</a> where files never leave your device.</li>
</ul>

<h2>5. Example call</h2>
<pre style="background:var(--ionity-surface-2);padding:14px;border-radius:10px;overflow:auto;font-size:12.5px">curl -sS -X POST https://mcp.ionity.co.za/pdfpilot/mcp \\
  -H "Authorization: Bearer $IONITY_MCP_KEY" -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"pdfpilot_invoice","arguments":{"number":"INV-1","from_name":"T Mokoena","to_name":"Acme","items":[{"desc":"Design","qty":1,"rate":500}],"tax_on":true,"tax_rate":15}}}'</pre>
<p>Machine guides: <a href="https://mcp.ionity.co.za/.well-known/mcp.json">mcp.ionity.co.za/.well-known/mcp.json</a> · <a href="https://pdf.ionity.co.za/llms.txt">llms.txt</a> · <a href="https://pdf.ionity.co.za/llms-full.txt">llms-full.txt</a></p>
`;
let html = shell
  .replace(/<title>[\s\S]*?<\/title>/, '<title>PDFPilot MCP — Model Context Protocol tools for AI agents | Ionity</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="Use PDFPilot from AI agents over MCP at mcp.ionity.co.za: merge, split, compress, extract pages, images to PDF, PDF to text and invoices. Google sign-in token or MCP API key.">')
  .replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://pdf.ionity.co.za/mcp/">')
  .replace(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="https://pdf.ionity.co.za/mcp/">')
  .replace(/<meta property="og:title" content="[^"]*">/, '<meta property="og:title" content="PDFPilot MCP — for ai.ionity.co.za, scope.ionity.co.za &amp; mcp.ionity.co.za">')
  .replace(/<meta property="og:description" content="[^"]*">/, '<meta property="og:description" content="PDFPilot MCP at mcp.ionity.co.za: PDF tools for AI agents with Google sign-in or API keys.">')
  .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', '@id': 'https://pdf.ionity.co.za/mcp/#webpage', url: 'https://pdf.ionity.co.za/mcp/', name: 'PDFPilot MCP', description: 'PDFPilot Model Context Protocol tools for AI agents at mcp.ionity.co.za', inLanguage: 'en-ZA', isPartOf: { '@id': 'https://pdf.ionity.co.za/#website' }, dateModified: '2026-12-25', breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'PDFPilot', item: 'https://pdf.ionity.co.za/' }, { '@type': 'ListItem', position: 2, name: 'MCP', item: 'https://pdf.ionity.co.za/mcp/' }] } },
    { '@type': 'HowTo', name: 'Connect an AI agent to PDFPilot over MCP', totalTime: 'PT2M', step: [
      { '@type': 'HowToStep', name: 'Get a token', text: 'Sign in with Google on pdf.ionity.co.za, scope.ionity.co.za or ai.ionity.co.za, or use an mpk_ MCP API key.' },
      { '@type': 'HowToStep', name: 'Point the MCP client at the hub', text: 'Use https://mcp.ionity.co.za/pdfpilot/mcp with the Authorization: Bearer header.' },
      { '@type': 'HowToStep', name: 'Call a tool', text: 'Call pdfpilot_merge, pdfpilot_split, pdfpilot_pages, pdfpilot_pdf_to_text, pdfpilot_invoice and the rest.' },
    ] },
  ] })}</script>`)
  .replace(/<main class="legal">[\s\S]*?<\/main>/, `<main class="legal">\n  <a class="back" href="/">← Back to PDFPilot</a>\n  ${body}\n</main>`);
const dir = join(DIST, 'mcp');
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'index.html'), html, 'utf8');
console.log('built /mcp/');
