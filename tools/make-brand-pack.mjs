/* PDFPilot brand asset pack: renders the official IONITY assets + PDFPilot lockup/icon to PNG sizes with headless
   Chrome, copies the vectors, writes a colour/schema reference and zips it all into dist/assets/brand/pdfpilot-brand-pack.zip.
   Run: node tools/make-brand-pack.mjs */
import { launch } from '../app/test.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist', 'assets');
const SRC_IMG = path.join(DIST, 'img');
const BRAND = path.join(DIST, 'brand');
fs.mkdirSync(path.join(BRAND, 'png'), { recursive: true });
fs.mkdirSync(path.join(BRAND, 'svg'), { recursive: true });

const CO = {
  name: 'PDFPilot', url: 'https://pdf.ionity.co.za', by: 'Ionity Global (Pty) Ltd (Antwerp Designs)',
  colors: {
    'Ionity Purple': '#5746E3', 'Ionity Purple Light': '#7B6EF0', 'Ionity Purple Dark': '#3D30C4',
    'Ionity Teal': '#00B39C', 'Ionity Teal Dark (dark theme)': '#00A892', 'Ionity Cyan (dark theme)': '#00D2FF',
    'Ionity Blue': '#1A58A6', 'Wave Blue': '#0A51AB', 'Wave Blue Mid': '#0079E3', 'Wave Blue Light': '#00A8E8',
    'Ink (light text)': '#141824', 'Paper (light bg)': '#FFFFFF', 'Night (dark bg)': '#090B10', 'Night Surface': '#12151D',
    'Gradient (brand)': 'linear-gradient(135deg, #5746E3, #00B39C)',
  },
  typography: { interface: 'Roboto', mono: 'Roboto Mono', logo: 'Official IONITY wordmark (vector, do not re-type)' },
  files: {
    'png/og-1200x630.png': 'Open Graph / Twitter card 1200x630',
    'png/social-square-1024.png': 'Square social card 1024x1024',
    'png/app-icon-512.png': 'PWA icon 512x512 (maskable)',
    'png/app-icon-192.png': 'PWA icon 192x192',
    'png/apple-touch-icon-180.png': 'Apple touch icon 180x180',
    'png/favicon-64.png': 'Favicon 64x64',
    'png/favicon-32.png': 'Favicon 32x32',
    'png/ionity-wordmark-blue.png': 'Official IONITY wordmark, blue gradient on transparent, PNG 800px wide',
    'png/ionity-wordmark-white.png': 'Official IONITY wordmark, white/cyan gradient (dark backgrounds), PNG 800px wide',
    'png/ionity-node-mark-512.png': 'Official IONITY orbital node mark, PNG 512x512 transparent',
    'png/pdfpilot-sign-logo-1200.png': 'PDFPilot sign logo lockup (node mark + IONITY wordmark + SIGNED), PNG 1200x474 transparent',
    'png/pdfpilot-sign-logo-mark-512.png': 'PDFPilot sign logo — node mark only, PNG 512x512 transparent',
    'svg/ionity-wordmark-transparent-light.svg': 'Official IONITY wordmark vector (light backgrounds)',
    'svg/ionity-wordmark-transparent-dark.svg': 'Official IONITY wordmark vector (dark backgrounds)',
    'svg/ionity-node-mark-transparent.svg': 'Official IONITY orbital node mark vector',
    'svg/pdfpilot-sign-logo.svg': 'PDFPilot sign logo template (wordmark placeholder — see js/sign.js for how the wordmark is inlined)',
    'svg/pdfpilot-sign-logo-full.svg': 'PDFPilot sign logo, complete vector (wordmark inlined)',
  },
};

const tpl = fs.readFileSync(path.join(SRC_IMG, 'ionity-sign-logo.svg'), 'utf8');
const wmLight = fs.readFileSync(path.join(SRC_IMG, 'ionity-wordmark-transparent-light.svg'), 'utf8');
const inner = wmLight.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  .replace(/id="([^"]+)"/g, (m, id) => `id="ionWm-${id}"`).replace(/url\(#([^)]+)\)/g, (m, id) => `url(#ionWm-${id})`);
const rest = '<text x="242" y="190" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="19" letter-spacing="8.5" fill="#5746E3" opacity="0.9">SIGNED</text>' +
  '<path d="M241 214 C 268 197, 304 222, 336 209 S 392 198, 428 211 S 489 222, 521 207 S 560 198, 583 210" stroke="#4C3FE0" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
  '<path d="M300 234 C 352 252, 448 254, 548 233" stroke="#00B3A4" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.9"/>';
const fullSvg = tpl.replace('<!--IONITY_WORDMARK-->', `<g transform="translate(238 52) scale(0.13914)">${inner}</g>` + rest);
const markSvg = fullSvg.replace(/viewBox="[^"]+"/, 'viewBox="0 0 190 190"').replace(/<!--IONITY_WORDMARK-->[\s\S]*$/,'');
const markOnly = fullSvg.replace(/<\/defs>[\s\S]*<g filter="url\(#ionSignGlow\)">/, '</defs><g filter="url(#ionSignGlow)">').replace(/<\/g>\s*<g transform="translate\(238 52\)[\s\S]*$/,'</g>').replace(/viewBox="[^"]+"/, 'viewBox="0 0 224 224"');

// write SVGs
fs.writeFileSync(path.join(BRAND, 'svg', 'pdfpilot-sign-logo-full.svg'), fullSvg);
fs.writeFileSync(path.join(BRAND, 'svg', 'pdfpilot-sign-logo.svg'), tpl);
fs.writeFileSync(path.join(BRAND, 'svg', 'pdfpilot-sign-logo-mark.svg'), markOnly);
for (const f of ['ionity-node-mark-transparent.svg', 'ionity-wordmark-transparent-light.svg', 'ionity-wordmark-transparent-dark.svg']) {
  fs.copyFileSync(path.join(SRC_IMG, f), path.join(BRAND, 'svg', f));
}

// render PNGs with headless Chrome (SVG → transparent PNG at exact pixel sizes)
async function renderPng(svg, w, h, out) {
  const b = await launch();
  try {
    await b.page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await b.page.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const html = `<!doctype html><html><body style="margin:0;background:transparent"><div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center">${svg.replace(/width="[^"]*"/, '').replace(/height="[^"]*"/, '')}</div></body></html>`;
    await b.page.send('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(html) });
    await new Promise((r) => setTimeout(r, 600));
    const r = await b.page.send('Page.captureScreenshot', { format: 'png', omitBackground: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    fs.writeFileSync(out, Buffer.from(r.data, 'base64'));
    return true;
  } finally { await b.close(); }
}
const sized = (svg, w, h) => svg.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\swidth="[^"]*"/,'').replace(/\sheight="[^"]*"/,'')} width="${w}" height="${h}">`);

// copy the existing PDFPilot icons/social images
const copies = {
  'og.png': 'png/og-1200x630.png', 'social-square.png': 'png/social-square-1024.png',
  'icon-512.png': 'png/app-icon-512.png', 'icon-192.png': 'png/app-icon-192.png',
  'apple-touch-icon.png': 'png/apple-touch-icon-180.png', 'favicon.png': 'png/favicon-64.png', 'favicon-32.png': 'png/favicon-32.png',
  'ionity-wordmark-blue.png': 'png/ionity-wordmark-blue.png', 'ionity-wordmark-white.png': 'png/ionity-wordmark-white.png',
};
for (const [s, d] of Object.entries(copies)) fs.copyFileSync(path.join(DIST, s), path.join(BRAND, d));
// node mark png
const nodeMark = fs.readFileSync(path.join(SRC_IMG, 'ionity-node-mark-transparent.svg'), 'utf8');
await renderPng(sized(nodeMark, 512, 512), 512, 512, path.join(BRAND, 'png', 'ionity-node-mark-512.png'));
await renderPng(sized(markOnly, 512, 512), 512, 512, path.join(BRAND, 'png', 'pdfpilot-sign-logo-mark-512.png'));
await renderPng(sized(fullSvg, 1200, 474), 1200, 474, path.join(BRAND, 'png', 'pdfpilot-sign-logo-1200.png'));

// reference docs
fs.writeFileSync(path.join(BRAND, 'brand.json'), JSON.stringify(CO, null, 2));
fs.writeFileSync(path.join(BRAND, 'README.md'), `# PDFPilot — brand asset pack

PDFPilot is a free, browser-only PDF toolkit by **Ionity Global (Pty) Ltd** — https://pdf.ionity.co.za

Everything here is © 2018–2026 Antwerp Designs | Ionity Global (Pty) Ltd, all rights reserved, **Policy 986 AED**.
Use the assets only to link to, promote or integrate with PDFPilot; copying, cloning or re-hosting the product or these marks is unlawful. https://pdf.ionity.co.za/policy/

## Colours
| Token | Hex |
|---|---|
${Object.entries(CO.colors).map(([k, v]) => `| ${k} | \`${v}\` |`).join('\n')}

## Files
${Object.entries(CO.files).map(([k, v]) => `- \`${k}\` — ${v}`).join('\n')}

## Quick use
- **Open Graph / social:** \`png/og-1200x630.png\` (light) and \`png/social-square-1024.png\`.
- **App icons / PWA:** \`png/app-icon-512.png\` (maskable), \`png/app-icon-192.png\`, \`png/apple-touch-icon-180.png\`, favicons.
- **IONITY wordmark:** \`svg/ionity-wordmark-transparent-light.svg\` on light backgrounds, \`…-dark.svg\` on dark; PNGs at 800px wide.
- **IONITY node mark:** \`svg/ionity-node-mark-transparent.svg\` / \`png/ionity-node-mark-512.png\`.
- **PDFPilot sign logo** (used by the Sign PDF "Logo" signature): \`svg/pdfpilot-sign-logo-full.svg\` / \`png/pdfpilot-sign-logo-1200.png\`.
- **Live copies:** https://pdf.ionity.co.za/assets/brand/ (this folder) and the site icons under https://pdf.ionity.co.za/assets/.

Do not re-type the IONITY wordmark; always use the official vector.
`);

// zip it (fflate in node)
const fflate = await import('file://' + path.join(ROOT, 'dist', 'assets', 'vendor', 'fflate.js').replace(/\\/g, '/'));
const files = {};
(function walk(dir, rel = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.endsWith('.zip')) continue;
    const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p, r); else files['pdfpilot-brand-pack/' + r] = new Uint8Array(fs.readFileSync(p));
  }
})(BRAND);
const zipped = fflate.zipSync(files, { level: 6 });
fs.writeFileSync(path.join(BRAND, 'pdfpilot-brand-pack.zip'), Buffer.from(zipped));
console.log('brand pack built:', Object.keys(files).length, 'files,', fs.statSync(path.join(BRAND, 'pdfpilot-brand-pack.zip')).size, 'bytes zip');
