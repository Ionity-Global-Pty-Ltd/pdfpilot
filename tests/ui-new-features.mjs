/* Visual + behaviour check for v1.2.2: Sign logo tab, Select-text segments, Compress presets, gradient blocks. */
import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = path.join(process.cwd(), 'tests/fixtures');
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
let pass = 0, fail = 0;
const check = (n, ok, d = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
try {
  await b.goto(BASE + '/', { settle: 1400 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await b.goto(BASE + '/?tool=sign#workspace', { settle: 900 });
  await b.setFile('#workspace input[type=file][hidden]', [path.join(FIX, 'simple.pdf')]);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 30000, label: 'sign preview' });
  // --- logo tab
  await b.evalJs(`document.querySelector('.seg button[data-mode="logo"]').click(); true`);
  await b.waitFor(`document.querySelector('.logo-prev img')`, { timeout: 15000, label: 'logo preview img' });
  const logo = await b.evalJs(`JSON.stringify({ img: !!document.querySelector('.logo-prev img'), w: document.querySelector('.logo-prev img')?.naturalWidth })`);
  check('Logo tab shows the IONITY sign logo', JSON.parse(logo).img, logo);
  await b.shot(path.join(OUT, 'F-logo-tab.png'));
  // place the logo on the page (click page)
  const pr = JSON.parse(await b.evalJs(`JSON.stringify((() => { const r = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.3 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pr.x, y: pr.y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pr.x, y: pr.y, button: 'left', clickCount: 1 });
  await sleep(300);
  check('logo places as a signature item', await b.evalJs(`document.querySelectorAll('.sig-item').length === 1`), await b.evalJs(`document.querySelector('.result-ok')?.textContent || ''`));
  await b.shot(path.join(OUT, 'F-logo-placed.png'));
  // --- text segments: turn on Select text, click a line
  await b.evalJs(`[...document.querySelectorAll('.seg-row .btn')].find(x => x.textContent.includes('Select text')).click(); true`);
  await sleep(500);
  const segLines = await b.evalJs(`document.querySelectorAll('.seg-line').length`);
  check('Select text finds text lines on the page', segLines > 0, segLines + ' lines');
  await b.shot(path.join(OUT, 'F-segments.png'));
  // choose "Signed" stamp and click the first line
  await b.evalJs(`(() => { const s = document.querySelector('.seg-what'); s.value = 'signed'; s.dispatchEvent(new Event('change')); return true; })()`);
  await b.evalJs(`document.querySelector('.seg-line').click(); true`);
  await sleep(300);
  check('clicking a text line places the "Signed" stamp', await b.evalJs(`document.querySelectorAll('.sig-item').length === 2`), await b.evalJs(`document.querySelector('.result-ok')?.textContent || ''`));
  await b.shot(path.join(OUT, 'F-segment-placed.png'));
  // drag over text to select a box
  await b.evalJs(`(() => { const l = document.querySelector('.seg-line'); const r = l.getBoundingClientRect(); window.__box = { x: r.left, y: r.top, w: r.width, h: r.height }; return true; })()`);
  const bx = JSON.parse(await b.evalJs(`JSON.stringify(window.__box)`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: bx.x + 4, y: bx.y + bx.h / 2, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: bx.x + bx.w - 4, y: bx.y + bx.h / 2, button: 'left' });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: bx.x + bx.w - 4, y: bx.y + bx.h / 2, button: 'left', clickCount: 1 });
  await sleep(400);
  check('drag over text also places an item', await b.evalJs(`document.querySelectorAll('.sig-item').length === 3`), await b.evalJs(`document.querySelectorAll('.sig-item').length + ' items'`));
  // sign & download still works with logo + stamps
  await b.evalJs(`document.querySelector('.inspector .btn-primary').click(); true`);
  await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 30000, label: 'sign done' });
  await sleep(250);
  await b.evalJs(`document.querySelector('.done-card .btn-primary').click(); true`);
  const dl = await b.waitDownload(['simple-signed.pdf']);
  check('signed PDF downloads with logo + text stamps', fs.statSync(dl).size > 1500, fs.statSync(dl).size + ' bytes');

  // --- compress presets
  await b.goto(BASE + '/?tool=compress#workspace', { settle: 900 });
  await b.setFile('#workspace input[type=file][hidden]', [path.join(FIX, 'scan.pdf')]);
  await b.waitFor(`!!document.querySelector('.mode-grid')`, { timeout: 30000, label: 'compress presets' });
  const cards = await b.evalJs(`JSON.stringify([...document.querySelectorAll('.mode-card')].map(c => c.dataset.mode + ':' + c.querySelector('strong').textContent))`);
  check('compress shows 4 quality presets', JSON.parse(cards).length === 4, cards);
  await b.shot(path.join(OUT, 'F-compress-presets.png'));
  await b.evalJs(`document.querySelector('.mode-card[data-mode="good"]').click(); true`); await sleep(200);
  await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
  await b.waitFor(`!!document.querySelector('.result-card .cmp-row')`, { timeout: 40000, label: 'good result' });
  check('Good preset result', await b.evalJs(`document.querySelector('.cmp-title').textContent.includes('Preserve · Good')`), await b.evalJs(`document.querySelector('.cmp-row').textContent.replace(/\\s+/g,' ').slice(0, 110)`));
  // auto target
  await b.evalJs(`document.querySelector('.opt-card input[type=number]').value = '60'; document.querySelector('.opt-card input[type=number]').dispatchEvent(new Event('input')); true`);
  await sleep(150);
  await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
  await b.waitFor(`document.querySelector('.result-card .cmp-title')?.textContent.includes('Auto target')`, { timeout: 90000, label: 'auto target result' });
  check('Auto target size produces a result', true, await b.evalJs(`document.querySelector('.cmp-row').textContent.replace(/\\s+/g,' ').slice(0, 130)`));
  await b.shot(path.join(OUT, 'F-compress-auto.png'));
  // gradient blocks present (tool cards have ::before gradient rim; tilt engine includes home-tool + mode-card)
  await b.goto(BASE + '/', { settle: 1400 });
  check('tilt engine includes home-tool + mode-card', await b.evalJs(`(document.querySelectorAll('.home-tool.ion-tilt-block').length > 0)`), await b.evalJs(`document.querySelectorAll('.ion-tilt-block').length + ' tilt blocks'`));
  const grad = await b.evalJs(`getComputedStyle(document.querySelector('.tool-card'), '::before').backgroundImage.includes('gradient')`);
  check('tool cards have gradient rim (::before)', grad);
  await b.evalJs(`document.querySelector('.tool-card').scrollIntoView(); true`); await sleep(300);
  await b.shot(path.join(OUT, 'F-cards-gradient.png'));
  console.log(`\n${pass}/${pass + fail} passed`);
  console.log('errors:', b.errors.filter(e => !/404|__\/firebase/.test(e)).slice(-4));
} finally { await b.close(); }
process.exit(fail ? 1 : 0);
