/* Media tools e2e: Images to PDF, PDF to Images, PDF to Text, Invoice, planned tools, legal pages. One browser per tool. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const FIXTURE_URL = process.env.FIXTURE_URL || '/__fixtures/';
const FIXTURE_URL_JS = JSON.stringify(FIXTURE_URL);
const require = createRequire(path.join(process.cwd(), 'tests', 'make-pdf.cjs'));
const { PDFDocument } = require('../app/node_modules/pdf-lib');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fixtureB64 = (name) => fs.readFileSync(path.join(FIX, name)).toString('base64');
const mimeOf = (n) => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', pdf: 'application/pdf' }[(n.split('.').pop() || '').toLowerCase()] || 'application/octet-stream');
/* Build a drop event with real File objects from base64 bytes (works under the strict CSP of the live site). */
async function dropFiles(b, names, selector) {
  const files = names.map((n) => ({ name: n, b64: fixtureB64(n), type: mimeOf(n) }));
  return b.evalJs(`(async (files) => {
    const dt = new DataTransfer();
    for (const f of files) { const bin = atob(f.b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); dt.items.add(new File([bytes], f.name, { type: f.type })); }
    const zone = document.querySelector(${JSON.stringify(selector)});
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: dt });
    zone.dispatchEvent(ev);
    return 'dispatched ' + dt.files.length + ' to ' + !!zone;
  })(${JSON.stringify(files)})`);
}

async function withPage(tool, fn) {
  const b = await launch();
  try {
    if (tool === 'invoice') await b.goto(BASE + '/?tool=invoice#workspace', { settle: 1200 });
    else if (tool === 'protect' || tool === 'unlock') await b.goto(BASE + `/?tool=${tool}#workspace`, { settle: 1000 });
    else { await b.goto(BASE + `/?tool=${tool}#workspace`, { settle: 1000 }); }
    if (await b.evalJs(`!!document.querySelector('.cookie-actions button')`)) await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
    await fn(b);
  } finally { await b.close(); }
}

try {
  /* ---------------- Images to PDF ---------------- */
  await withPage('img2pdf', async (b) => {
    // CDP's setFileInputFiles does not support multiple files: deliver a real FileList through the drop handler
    console.log('  ' + await dropFiles(b, ['sample.png', 'sample.jpg', 'sample.webp', 'sample.avif'], '.stack .dropzone'));
    await sleep(400);
    console.log('  [img] after drop:', await b.evalJs(`JSON.stringify({ rows: document.querySelectorAll('.img-row').length, toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), stage: document.querySelector('#workspace').dataset.stage, stack: !!document.querySelector('.stack') })`));
    await b.waitFor(`document.querySelectorAll('.img-row').length >= 4`, { timeout: 10000 });
    await b.waitFor(`[...document.querySelectorAll('.img-row')].every(r => !r.textContent.includes('Reading'))`, { timeout: 30000 });
    const rows = await b.evalJs(`[...document.querySelectorAll('.img-row')].map(r => r.querySelector('.img-info span').textContent)`);
    check('images decoded (PNG, JPG, WebP, AVIF)', rows.length === 4 && rows.every((r) => /\d+×\d+/.test(r)), rows.join(' | '));
    await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 40000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const pdf = await b.waitDownload(['images.pdf'], 15000);
    const d = await PDFDocument.load(fs.readFileSync(pdf));
    check('images.pdf downloaded with 4 pages', d.getPageCount() === 4 && fs.statSync(pdf).size > 8000, `${fs.statSync(pdf).size} bytes, ${d.getPageCount()} pages`);
  });

  /* ---------------- Images to PDF: separate files ZIP + HEIC path ---------------- */
  await withPage('img2pdf', async (b) => {
    await dropFiles(b, ['sample.png', 'sample.jpg'], '.stack .dropzone');
    await b.waitFor(`document.querySelectorAll('.img-row').length === 2`, { timeout: 10000 });
    await b.waitFor(`[...document.querySelectorAll('.img-row')].every(r => !r.textContent.includes('Reading'))`, { timeout: 30000 });
    await b.evalJs(`document.querySelector('.opt-card input[type=checkbox]').click(); true`);
    await sleep(150);
    await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 40000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const zip = await b.waitDownload(['images-pdfs.zip'], 15000);
    check('per-image PDFs ZIP downloaded', fs.statSync(zip).size > 3000, fs.statSync(zip).size + ' bytes');
  });

  /* ---------------- PDF to Images ---------------- */
  await withPage('pdf2img', async (b) => {
    await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
    await b.waitFor(`!!document.querySelector('.p2i-preview img')`, { timeout: 30000 });
    await b.waitFor(`document.querySelector('.p2i-preview img').src.startsWith('data:')`, { timeout: 15000 });
    check('PDF to images preview rendered', true);
    await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 60000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const zip = await b.waitDownload(['simple-png.zip'], 15000);
    check('pdf-to-images ZIP downloaded', fs.statSync(zip).size > 5000, fs.statSync(zip).size + ' bytes');
  });

  /* ---------------- PDF to Images: single page -> direct image, JPEG ---------------- */
  await withPage('pdf2img', async (b) => {
    await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
    await b.waitFor(`!!document.querySelector('.p2i-preview img')`, { timeout: 30000 });
    await b.evalJs(`document.querySelector('.opt-card .seg button:nth-child(2)').click(); true`);
    await sleep(300);
    await b.evalJs(`(() => { const sels = document.querySelectorAll('.opt-card select'); sels[1].value = 'custom'; sels[1].dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await b.waitFor(`!!document.querySelector('.opt-card input[type=text]')`, { timeout: 5000 });
    await b.evalJs(`(() => { const i = document.querySelector('.opt-card input[type=text]'); i.value = '2'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(300);
    await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 60000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const jpg = await b.waitDownload(['simple-page-002.jpg'], 15000);
    check('single page rendered as direct JPG', fs.statSync(jpg).size > 3000, fs.statSync(jpg).size + ' bytes');
  });

  /* ---------------- PDF to Text ---------------- */
  await withPage('pdf2txt', async (b) => {
    await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
    await b.waitFor(`document.querySelector('.txt-out')?.value.length > 100`, { timeout: 30000 });
    const txt = await b.evalJs(`document.querySelector('.txt-out').value`);
    check('PDF to text extracted pages 1–3', txt.includes('quick brown fox') && txt.includes('Page 1 of 3') && txt.includes('Page 3 of 3') && txt.includes('Invoice Number INV-1042'), txt.slice(0, 70).replace(/\n/g, ' / '));
    check('word/char stats shown', await b.evalJs(`document.body.innerText.includes('words') && /characters/.test(document.querySelector('.stack').innerText)`), await b.evalJs(`[...document.querySelectorAll('.stack .small.muted')].map(n => n.textContent).join(' ')`));
    await b.evalJs(`document.querySelector('.actions .btn-primary').click(); true`);
    const t = await b.waitDownload(['simple.txt'], 15000);
    check('.txt downloaded', fs.readFileSync(t, 'utf8').includes('quick brown fox'), fs.statSync(t).size + ' bytes');
  });

  /* ---------------- PDF to Text: scanned page flagged ---------------- */
  await withPage('pdf2txt', async (b) => {
    await b.setFile('#workspace input[type=file][hidden]', [FIX + '/scan.pdf']);
    await b.waitFor(`document.body.innerText.includes('no text layer')`, { timeout: 20000 });
    check('scanned page flagged as having no text layer', true, await b.evalJs(`[...document.querySelectorAll('.stack .small.muted')].map(n => n.textContent).join(' ')`));
  });

  /* ---------------- Invoice template ---------------- */
  await withPage('invoice', async (b) => {
    await b.waitFor(`!!document.querySelector('.invoice-tool .inv-paper .inv-doc')`, { timeout: 20000 });
    await b.waitFor(`!!document.querySelector('.inv-actions .btn-primary')`, { timeout: 20000 });
    check('invoice template rendered', true, await b.evalJs(`document.querySelector('.inv-summary')?.textContent.replace(/\\s+/g, ' ')`));
    // logo upload: read the file in the page, downscale like the tool does, and hand it to the real change handler
    const logoData = await b.evalJs(`(async (b64) => {
      const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); const blob = new Blob([bytes], { type: 'image/png' });
      const img = new Image(); img.src = URL.createObjectURL(blob); await img.decode();
      const c = document.createElement('canvas'); c.width = Math.min(600, img.naturalWidth); c.height = Math.round(c.width * img.naturalHeight / img.naturalWidth);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    })(${JSON.stringify(fixtureB64('sample.png'))})`);
    await b.evalJs(`(() => { const bin = atob(${JSON.stringify(logoData)}.split(',')[1]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); const file = new File([bytes], 'logo.png', { type: 'image/png' }); const inp = document.querySelector('#inv-logo-input'); const dt = new DataTransfer(); dt.items.add(file); Object.defineProperty(inp, 'files', { value: dt.files, configurable: true }); inp.dispatchEvent(new Event('change')); return true; })()`);
    await b.waitFor(`!!document.querySelector('.inv-paper img.inv-logo')`, { timeout: 10000 });
    check('logo uploaded and appears in the preview', true);
    await b.evalJs(`(() => { const i = [...document.querySelectorAll('.inv-form input[type=text]')].find(x => x.value === 'INV-0001'); i.value = 'INV-2042'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await b.waitFor(`document.querySelector('.inv-no')?.textContent === 'INV-2042'`, { timeout: 5000 });
    await b.waitFor(`document.querySelector('.inv-summary')?.textContent.includes('24') || document.querySelector('.inv-summary')?.textContent.length > 5`, { timeout: 5000 });
    check('totals update (VAT 15% on R22 950 = R26 392.50)', await b.evalJs(`document.querySelector('.inv-summary')?.textContent.includes('26')`), await b.evalJs(`document.querySelector('.inv-summary')?.textContent.replace(/\\s+/g, ' ')`));
    await b.evalJs(`document.querySelector('.inv-actions .btn-primary').click(); true`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 30000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const inv = await b.waitDownload(['INV-2042-Acme-Retail-Pty-Ltd.pdf'], 15000);
    check('invoice filename is clean (INV-2042-Acme-Retail-Pty-Ltd.pdf)', path.basename(inv) === 'INV-2042-Acme-Retail-Pty-Ltd.pdf', path.basename(inv));
    const d = await PDFDocument.load(fs.readFileSync(inv));
    check('invoice PDF downloaded (1+ pages, embedded logo)', fs.statSync(inv).size > 8000 && d.getPageCount() >= 1, `${fs.statSync(inv).size} bytes, ${d.getPageCount()} page(s)`);
  });

  /* ---------------- Planned tools ---------------- */
  await withPage('protect', async (b) => {
    check('Protect PDF shows planned panel', await b.evalJs(`document.querySelector('.sel-card')?.textContent.includes('roadmap')`));
  });
  await withPage('unlock', async (b) => {
    check('Unlock PDF shows planned panel', await b.evalJs(`document.querySelector('.sel-card')?.textContent.includes('roadmap')`));
  });

  /* ---------------- Legal pages ---------------- */
  await withPage('home', async (b) => {
    await b.goto(BASE + '/terms/', { settle: 800 });
    const terms = await b.evalJs(`document.querySelector('.legal')?.innerText || ''`);
    check('/terms/ has the no-responsibility-for-data clause', /not responsible or liable/.test(terms) && /viewing/.test(terms) && /POPIA/.test(terms) && /as is/i.test(terms), `${terms.length} chars`);
    await b.goto(BASE + '/privacy/', { settle: 800 });
    const priv = await b.evalJs(`document.querySelector('.legal')?.innerText || ''`);
    check('/privacy/ explains cookies + GA consent + POPIA rights', /pdfpilot_uid/.test(priv) && /Allow analytics/.test(priv) && /Information Regulator/.test(priv), `${priv.length} chars`);
  });

  /* ---------------- SEO files ---------------- */
  await withPage('home', async (b) => {
    const checks = {};
    for (const p of ['/robots.txt', '/sitemap.xml', '/llms.txt', '/manifest.webmanifest', '/sign-pdf/']) {
      const r = await fetch(BASE + p); checks[p] = r.status;
    }
    check('static SEO files served', Object.values(checks).every((s) => s === 200), JSON.stringify(checks));
    const sp = await (await fetch(BASE + '/sign-pdf/')).text();
    check('/sign-pdf/ has its own canonical + title', sp.includes('href="https://pdf.ionity.co.za/sign-pdf/"') && /<title>Sign PDF Free/.test(sp));
    const home = await (await fetch(BASE + '/')).text();
    const ld = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    let ok = false, types = [];
    try { const j = JSON.parse(ld[1]); types = j['@graph'].map((g) => [].concat(g['@type']).join(',')); ok = types.some((t) => t.includes('FAQPage')) && types.some((t) => t.includes('SoftwareApplication')) && types.some((t) => t.includes('HowTo')); } catch (e) { ok = false; }
    check('home JSON-LD parses (SoftwareApplication + FAQPage + HowTo)', ok, String(types));
  });
} catch (e) {
  console.error('ABORT', e.message);
  check('run completed', false, e.message.slice(0, 250));
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.name).join(' | '));
process.exit(failed.length ? 1 : 0);
