import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 1200 });
  await b.evalJs(`localStorage.setItem('pdfpilot-theme', 'light'); document.documentElement.dataset.theme = 'light'; [...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await sleep(300);
  await b.shot(path.join(OUT, 'L-landing.png'));
  await b.evalJs(`document.querySelector('#tools').scrollIntoView(); true`); await sleep(300);
  await b.shot(path.join(OUT, 'L-tools.png'));
  // sign
  await b.goto(BASE + '/sign-pdf/', { settle: 1000 });
  await b.setFile('.sel-card input[type=file]', [FIX + '/simple.pdf']);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  await sleep(700);
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="type"]').click(); true`);
  await sleep(200);
  await b.evalJs(`(() => { const i = document.querySelector('.sig-pane input[type=text]'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await b.waitFor(`!!document.querySelector('.typed-preview img')`, { timeout: 15000 });
  const r = JSON.parse(await b.evalJs(`JSON.stringify((() => { const x = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: x.left + x.width * 0.55, y: x.top + x.height * 0.74 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await sleep(400);
  await b.shot(path.join(OUT, 'L-sign.png'));
  // pages
  await b.goto(BASE + '/?tool=pages#workspace', { settle: 1000 });
  await b.setFile('.sel-card input[type=file]', [FIX + '/simple.pdf']);
  await b.waitFor(`document.querySelectorAll('.pm-thumb img').length >= 3`, { timeout: 30000 });
  await sleep(300);
  await b.evalJs(`document.querySelector('.stack').scrollIntoView(); true`); await sleep(200);
  await b.shot(path.join(OUT, 'L-pages.png'));
  // invoice
  await b.goto(BASE + '/?tool=invoice#workspace', { settle: 1200 });
  await b.waitFor(`!!document.querySelector('.inv-paper .inv-doc')`, { timeout: 20000 });
  await sleep(500);
  await b.evalJs(`document.querySelector('.workspace').scrollIntoView(); true`); await sleep(300);
  await b.shot(path.join(OUT, 'L-invoice.png'));
  // pdf2img
  await b.goto(BASE + '/?tool=pdf2img#workspace', { settle: 1000 });
  await b.setFile('.sel-card input[type=file]', [FIX + '/simple.pdf']);
  await b.waitFor(`document.querySelector('.p2i-preview img')?.src.startsWith('data:')`, { timeout: 30000 });
  await sleep(300);
  await b.shot(path.join(OUT, 'L-pdf2img.png'));
} finally { await b.close(); }
console.log('shots done');
