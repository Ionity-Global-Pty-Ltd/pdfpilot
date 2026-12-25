import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=pdf2img#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
  await b.waitFor(`!!document.querySelector('.p2i-preview img')`, { timeout: 30000 });
  await b.evalJs(`window.__toasts = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('toast')) window.__toasts.push(n.textContent); }).observe(document.body, { childList: true, subtree: true }); true`);
  await b.evalJs(`document.querySelector('.opt-card .seg button:nth-child(2)').click(); true`);
  await sleep(300);
  await b.evalJs(`(() => { const sels = document.querySelectorAll('.opt-card select'); sels[1].value = 'custom'; sels[1].dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(400);
  console.log('after custom:', await b.evalJs(`JSON.stringify({ inputs: [...document.querySelectorAll('.opt-card input[type=text]')].map(i => i.value), btn: document.querySelector('.stack .actions .btn-primary')?.textContent })`));
  await b.evalJs(`(() => { const i = document.querySelector('.opt-card input[type=text]'); i.value = '2'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(300);
  console.log('btn:', await b.evalJs(`document.querySelector('.stack .actions .btn-primary')?.textContent`));
  await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
  await sleep(4000);
  console.log('after run:', await b.evalJs(`JSON.stringify({ toasts: window.__toasts, stage: document.querySelector('#workspace').dataset.stage, done: !!document.querySelector('.done-card') })`));
  console.log('dl', (await import('node:fs')).readdirSync(b.dl));
  console.log('errors', b.errors.slice(-3));
} finally { await b.close(); }
