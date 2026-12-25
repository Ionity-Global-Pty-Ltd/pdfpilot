/* Verify the workspace scroll fix locally: hero pick → workspace top at viewport top (wsTop≈0), instant, canvas visible. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FILE = 'C:/Users/Johan PC/Downloads/DUNS.pdf';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
try {
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 2522, height: 1266, deviceScaleFactor: 1, mobile: false });
  await b.page.send('Page.setInterceptFileChooserDialog', { enabled: true });
  b.page.on('Page.fileChooserOpened', () => {});
  await b.goto(BASE + '/', { settle: 2500 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  const r = JSON.parse(await b.evalJs(`JSON.stringify((() => { const el = document.querySelector('#hero-drop'); const x = el.getBoundingClientRect(); return { x: x.left + x.width / 2, y: x.top + x.height / 2 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await sleep(500);
  const res = await b.page.send('Runtime.evaluate', { expression: `document.querySelector('#hero-file')` });
  const t0 = Date.now();
  await b.page.send('DOM.setFileInputFiles', { files: [FILE], objectId: res.result.objectId });
  let done = null;
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    const o = JSON.parse(await b.evalJs(`JSON.stringify({ y: Math.round(scrollY), stage: document.querySelector('#workspace')?.dataset.stage, wsTop: Math.round(document.querySelector('#workspace')?.getBoundingClientRect().top||0), canvasVisible: (() => { const c = document.querySelector('.page-wrap canvas'); if (!c) return false; const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })(), busy: !document.querySelector('.busy-overlay')?.hidden, toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent) })`));
    if (i % 3 === 0 || o.canvasVisible) console.log(Date.now() - t0 + 'ms', JSON.stringify(o));
    if (o.canvasVisible) { done = o; break; }
  }
  await sleep(500);
  const fin = JSON.parse(await b.evalJs(`JSON.stringify({ y: Math.round(scrollY), wsTop: Math.round(document.querySelector('#workspace').getBoundingClientRect().top), wsH: Math.round(document.querySelector('#workspace').getBoundingClientRect().height), canvasTop: Math.round(document.querySelector('.page-wrap canvas')?.getBoundingClientRect().top || 0), canvasVisible: (() => { const c = document.querySelector('.page-wrap canvas'); const r = c?.getBoundingClientRect(); return !!r && r.bottom > 0 && r.top < innerHeight; })(), spacer: document.getElementById('ws-spacer')?.style.height || 'none', htmlClass: document.documentElement.className, toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent) })`));
  console.log('FINAL', JSON.stringify(fin));
  await b.shot(path.join(OUT, 'FIX-scroll-after-pick.png'));
  const ok = fin.wsTop <= 80 && fin.canvasVisible && fin.canvasTop >= 0;
  console.log(ok ? 'PASS workspace lands at top, canvas visible' : 'FAIL');
  process.exit(ok ? 0 : 1);
} finally { await b.close(); }
