import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  await sleep(700);
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="type"]').click(); true`);
  await sleep(200);
  await b.evalJs(`(() => { const i = document.querySelector('.sig-pane input[type=text]'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await b.waitFor(`!!document.querySelector('.typed-preview img')`, { timeout: 15000 });
  const rect = JSON.parse(await b.evalJs(`JSON.stringify((() => { const r = document.querySelector('.sig-layer').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })())`));
  const x = rect.x + rect.w * 0.55, y = rect.y + rect.h * 0.72;
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(400);
  console.log('items', await b.evalJs(`document.querySelectorAll('.sig-item').length`));
  await b.evalJs(`window.__errs = []; window.addEventListener('error', e => window.__errs.push(e.message + ' @' + e.lineno), true); window.addEventListener('unhandledrejection', e => window.__errs.push('REJ ' + (e.reason?.stack || e.reason))); true`);
  await b.evalJs(`document.querySelector('.inspector .btn-primary').click(); true`);
  await sleep(2500);
  console.log('after click:', await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, done: !!document.querySelector('.done-card'), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), busyHidden: document.querySelector('.busy-overlay')?.hidden, busySub: document.querySelector('.busy-sub')?.textContent, errs: window.__errs })`));
  console.log('errors', b.errors.slice(-5));
  await b.shot(process.env.TEMP + '/pdfpilot-shots/dbg-signbtn.png');
} finally { await b.close(); }
