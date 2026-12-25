import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=pages#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.setFile('.sel-card input[type=file]', [FIX + '/simple.pdf']);
  await b.waitFor(`document.querySelectorAll('.pm-card').length === 3`, { timeout: 30000 });
  await b.evalJs(`window.__toasts = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('toast')) window.__toasts.push(n.textContent); }).observe(document.body, { childList: true, subtree: true }); true`);
  await b.evalJs(`window.addEventListener('unhandledrejection', (e) => { window.__toasts.push('REJ ' + (e.reason && e.reason.stack || e.reason)); }); true`);
  await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); const inp = cards[2].querySelector('input[type=text]'); inp.value = '1-2 | 3'; cards[2].querySelector('button.btn-primary').click(); return true; })()`);
  await sleep(3000);
  console.log(await b.evalJs(`JSON.stringify({ toasts: window.__toasts, stage: document.querySelector('#workspace').dataset.stage })`));
  console.log('cdp errors', b.errors.slice(-3));
} finally { await b.close(); }
