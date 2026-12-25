/* Focused Sign PDF e2e with per-step diagnostics. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => b.evalJs(`JSON.stringify({ n: document.querySelectorAll('.sig-item').length, res: document.querySelector('.result-ok')?.textContent || document.querySelector('.result-idle')?.textContent || '', pager: document.querySelector('.pager-label')?.textContent, focused: document.activeElement?.tagName })`);
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  await sleep(800);
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="type"]').click(); true`);
  await sleep(200);
  console.log('after mode click', await state());
  await b.evalJs(`(() => { const i = document.querySelector('.sig-pane input[type=text]'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await b.waitFor(`!!document.querySelector('.typed-preview img')`, { timeout: 15000 });
  console.log('after typing', await state());
  await b.evalJs(`(() => { const i = document.querySelector('#signer-name'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  console.log('after name', await state());
  const rect = JSON.parse(await b.evalJs(`JSON.stringify((() => { const r = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })())`));
  console.log('rect', rect, 'scrollY', await b.evalJs('window.scrollY'));
  const x = rect.x + rect.w * 0.55, y = rect.y + rect.h * 0.72;
  console.log('point before', await b.evalJs(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e ? e.tagName + '.' + e.className : 'none'; })()`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(500);
  console.log('after click', await state(), 'toasts', await b.evalJs(`[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | ')`));
  await b.shot(path.join(process.env.TEMP, 'pdfpilot-shots', 'dbg-e2e-sign.png'));
} finally { await b.close(); }
