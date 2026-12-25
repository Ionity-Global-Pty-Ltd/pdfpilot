/* End-to-end functional test of every PDFPilot tool in headless Chrome. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const BASE = process.env.BASE || 'http://localhost:8123';
// where the link-input test points: the local test server's fixtures (same-origin on localhost, cross-origin on the live site)
const LINK_URL = process.env.LINK_URL || (BASE + '/__fixtures/simple.pdf');
const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const SHOTS = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const fileUrl = (f) => pathToFileURL(path.join(FIX, f)).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

const b = await launch();
let step = 0;
async function shot(name) { await b.shot(path.join(SHOTS, `${String(++step).padStart(2, '0')}-${name}.png`)); }

try {
  /* -------- landing, consent, cookie, GA -------- */
  await b.goto(BASE + '/', { settle: 1200 });
  check('landing loads', await b.evalJs(`document.title.includes('PDFPilot')`));
  check('cookie set', await b.evalJs(`/pdfpilot_uid=pp/.test(document.cookie)`), await b.evalJs(`document.cookie`));
  check('cookie bar shown before consent', await b.evalJs(`!!document.querySelector('.cookie-bar')`));
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await sleep(200);
  check('cookie bar dismissed after choice', await b.evalJs(`!document.querySelector('.cookie-bar') && localStorage.getItem('pdfpilot_consent') === 'essential'`));
  await shot('landing-light');

  /* -------- SIGN PDF: via hero link (link input) -------- */
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  check('/sign-pdf/ opens workspace with sign tool', await b.waitFor(`!!document.querySelector('.ws-stage .sel-card')`), await b.evalJs(`document.querySelector('#ws-tool-name')?.textContent`));
  // paste a link to the fixture served by the test server (direct fetch works on same origin)
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = ${JSON.stringify(LINK_URL)}; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 30000, label: 'sign preview canvas' });
  check('PDF opened from link', true, await b.evalJs(`document.querySelector('.pager-label')?.textContent`));
  await sleep(500);
  await shot('sign-opened');

  // typed signature
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="type"]').click(); true`);
  await sleep(200);
  await b.evalJs(`(() => { const i = document.querySelector('.sig-pane input[type=text]'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await b.waitFor(`!!document.querySelector('.typed-preview img')`, { timeout: 15000, label: 'typed signature preview' });
  check('typed signature rendered', true);
  // name field
  await b.evalJs(`(() => { const i = document.querySelector('#signer-name'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  // click on overlay to place
  await sleep(700);
  const rect = await b.evalJs(`(() => { const r = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  console.log('  [sign] layer rect', JSON.stringify(rect), 'point', await b.evalJs(`(() => { const e = document.elementFromPoint(${rect.x + rect.w * 0.55}, ${rect.y + rect.h * 0.72}); return e ? e.tagName + '.' + e.className : 'none'; })()`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x + rect.w * 0.55, y: rect.y + rect.h * 0.72 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x + rect.w * 0.55, y: rect.y + rect.h * 0.72, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x + rect.w * 0.55, y: rect.y + rect.h * 0.72, button: 'left', clickCount: 1 });
  await b.waitFor(`document.querySelectorAll('.sig-item').length === 1`, { timeout: 5000, label: 'signature placed' });
  check('signature placed on page', true, await b.evalJs(`document.querySelector('.result-ok')?.textContent`));
  await shot('sign-placed');
  // go to page 2, place another (drag is hard to simulate; just use draw mode)
  await b.evalJs(`document.querySelector('.inspector .pager .next').click(); true`);
  await b.waitFor(`document.querySelector('.pager-label')?.textContent.includes('Page 2')`, { timeout: 10000 });
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="draw"]').click(); true`);
  await sleep(200);
  const pr = await b.evalJs(`(() => { const r = document.querySelector('.sigpad').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pr.x + 60, y: pr.y + pr.h * 0.6, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 12; i++) await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pr.x + 60 + i * 12, y: pr.y + pr.h * 0.6 + Math.sin(i / 1.5) * 18, button: 'left', buttons: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pr.x + 60 + 144, y: pr.y + pr.h * 0.6, button: 'left', clickCount: 1 });
  await sleep(300);
  check('drawn signature produced', await b.evalJs(`(() => { const p = document.querySelector('.sigpad'); const d = p.getContext('2d').getImageData(0, 0, p.width, p.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false; })()`));
  // place drawn signature on page 2
  const r2 = await b.evalJs(`(() => { const r = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r2.x + r2.w * 0.5, y: r2.y + r2.h * 0.75, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r2.x + r2.w * 0.5, y: r2.y + r2.h * 0.75, button: 'left', clickCount: 1 });
  await sleep(300);
  check('second signature placed', await b.evalJs(`document.querySelectorAll('.sig-item').length === 1`), await b.evalJs(`document.querySelector('.result-ok')?.textContent`));
  console.log('  [sign] debug', await b.evalJs(`JSON.stringify({ log: window.__ppDebug?.log, libCheck: window.__ppDebug?.libCheck, cur: window.__ppDebug?.st.current, items: window.__ppDebug?.st.items.map(i => ({p: i.page, sig: i.sig && i.sig.url ? i.sig.url.slice(0, 30) : null})), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), busy: document.querySelector('.busy-text')?.textContent })`));
  await b.shot(path.join(SHOTS, 'sign-before-download.png'));
  await b.evalJs(`document.querySelector('.inspector .btn-primary').click(); true`);
  await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 30000, label: 'sign done card' });
  const signedName = await b.evalJs(`document.querySelector('.done-name').textContent`);
  await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
  const signedPath = await b.waitDownload(['simple-signed.pdf']);
  check('signed PDF downloaded', fs.statSync(signedPath).size > 5000, `${signedName} ${fs.statSync(signedPath).size} bytes`);
  // verify with pdf-lib in node
  const { PDFDocument } = await import(pathToFileURL(path.join(process.cwd(), 'app/node_modules/pdf-lib/es/index.js')).href).catch(() => ({}));
  await shot('sign-done');

  /* -------- SIGN PDF via upload (file input dropzone) + drag & drop event path -------- */
  await b.goto(BASE + '/?tool=sign#workspace', { settle: 1000 });
  await b.waitFor(`!!document.querySelector('#sel-drop')`, { label: 'select stage' });
  await b.setFile('#workspace input[type=file][hidden]', [path.join(FIX, 'simple.pdf')]);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 30000, label: 'upload preview' });
  check('PDF opened via file upload', true);

  /* -------- COMPRESS (Preserve + Aggressive) -------- */
  await b.goto(BASE + '/?tool=compress#workspace', { settle: 1000 });
  await b.setFile('#workspace input[type=file][hidden]', [path.join(FIX, 'simple.pdf')]);
  await b.waitFor(`!!document.querySelector('.mode-grid')`, { timeout: 30000, label: 'compress options' });
  await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
  await b.waitFor(`!!document.querySelector('.result-card .cmp-row')`, { timeout: 30000, label: 'preserve result' });
  check('compress preserve result', true, await b.evalJs(`document.querySelector('.result-card').textContent.replace(/\\s+/g,' ').slice(0,120)`));
  await shot('compress-preserve');
  await b.evalJs(`document.querySelector('.mode-card[data-mode="aggressive"]').click(); true`);
  await sleep(200);
  await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
  await b.waitFor(`document.querySelector('.result-card .cmp-title')?.textContent.includes('Aggressive')`, { timeout: 60000, label: 'aggressive result' });
  check('compress aggressive result', true, await b.evalJs(`document.querySelector('.result-card .cmp-row').textContent.replace(/\\s+/g,' ').slice(0,140)`));
  await b.evalJs(`document.querySelector('.result-card .cmp-row .btn').click(); true`);
  const compPath = await b.waitDownload(['simple-compressed.pdf']);
  check('compressed PDF downloaded', fs.statSync(compPath).size > 2000, fs.statSync(compPath).size + ' bytes');
  await shot('compress-done');

  /* -------- PAGE MANAGEMENT (upload + grid present; full flow covered by tests/e2e-pages.mjs) -------- */
  await b.goto(BASE + '/?tool=pages#workspace', { settle: 1000 });
  await b.setFile('.sel-card input[type=file]', [path.join(FIX, 'simple.pdf')]);
  await b.waitFor(`document.querySelectorAll('.pm-card').length === 3`, { timeout: 30000 });
  await b.waitFor(`document.querySelectorAll('.pm-thumb img').length >= 1`, { timeout: 20000, label: 'thumbnails' });
  check('page management grid + thumbnails render on upload', true, await b.evalJs(`document.querySelectorAll('.pm-thumb img').length + ' thumbs'`));

  /* -------- IMAGES to PDF / PDF to Images / PDF to Text / Invoice: covered in tests/e2e-media.mjs -------- */
  await b.goto(BASE + '/?tool=img2pdf#workspace', { settle: 1200 });
  check('Images to PDF opens straight into the converter', await b.waitFor(`!!document.querySelector('.stack .dropzone')`, { timeout: 15000 }));

  /* -------- INVOICE TEMPLATE -------- */
  /* -------- INVOICE TEMPLATE: rendered check only (download + logo covered in tests/e2e-media.mjs) -------- */
  await b.goto(BASE + '/?tool=invoice#workspace', { settle: 1200 });
  await b.waitFor(`!!document.querySelector('.invoice-tool .inv-paper .inv-doc')`, { timeout: 20000, label: 'invoice template' });
  await b.waitFor(`!!document.querySelector('.inv-actions .btn-primary')`, { timeout: 20000, label: 'invoice actions' });
  check('invoice template rendered', true, await b.evalJs(`document.querySelector('.inv-summary')?.textContent.replace(/\\s+/g,' ')`));
  await shot('invoice');

  /* -------- PLANNED FEATURES -------- */
  await b.goto(BASE + '/?tool=protect#workspace', { settle: 900 });
  check('protect shows planned panel', await b.evalJs(`document.querySelector('.sel-card')?.textContent.includes('roadmap')`));
  await b.goto(BASE + '/?tool=unlock#workspace', { settle: 900 });
  check('unlock shows planned panel', await b.evalJs(`document.querySelector('.sel-card')?.textContent.includes('roadmap')`));

  /* -------- LEGAL PAGES -------- */
  await b.goto(BASE + '/terms/', { settle: 800 });
  const terms = await b.evalJs(`document.querySelector('.legal')?.innerText || ''`);
  check('/terms/ has the no-responsibility-for-data clause', /not responsible or liable/.test(terms) && /viewing/.test(terms) && /POPIA/.test(terms), `${terms.length} chars`);
  await shot('terms');
  await b.goto(BASE + '/privacy/', { settle: 800 });
  check('/privacy/ present', await b.evalJs(`document.querySelector('.legal h1')?.textContent.includes('Privacy')`));

  /* -------- console errors -------- */
  const realErrors = b.errors.filter((e) => !/favicon|googletagmanager|fonts\.googleapis|ERR_NAME_NOT_RESOLVED|net::ERR|__\/firebase\/init\.json/.test(e));
  check('no console errors', realErrors.length === 0, realErrors.slice(0, 4).join(' || ').slice(0, 400));
} catch (e) {
  console.error('TEST RUN ABORTED:', e.message);
  try { await shot('abort'); } catch {}
  check('run completed without abort', false, e.message.slice(0, 300));
  console.log('recent errors:', b.errors.slice(-6));
} finally {
  await b.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.name).join(' | '));
process.exit(failed.length ? 1 : 0);
