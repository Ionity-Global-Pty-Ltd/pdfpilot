import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="type"]').click(); true`);
  await new Promise((r) => setTimeout(r, 200));
  await b.evalJs(`(() => { const i = document.querySelector('.sig-pane input[type=text]'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await b.waitFor(`!!document.querySelector('.typed-preview img')`, { timeout: 15000 });
  await b.evalJs(`window.__clicks = 0; document.querySelector('.sig-layer').addEventListener('pointerdown', (e) => { window.__clicks++; window.__lastEv = e.target.tagName + '.' + e.target.className; }, true); true`);
  const rect = JSON.parse(await b.evalJs(`JSON.stringify((() => { const r = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cw: r.width * 0.55, ch: r.height * 0.72 }; })())`));
  const x = rect.x + rect.cw, y = rect.y + rect.ch;
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await new Promise((r) => setTimeout(r, 400));
  console.log('clicks', await b.evalJs(`window.__clicks + ' ' + window.__lastEv`), 'items', await b.evalJs(`document.querySelectorAll('.sig-item').length`), 'toasts', await b.evalJs(`[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | ')`), 'point', await b.evalJs(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e ? e.tagName + '.' + e.className : 'none'; })()`));
} finally { await b.close(); }
