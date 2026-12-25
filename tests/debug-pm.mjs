import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=pages#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
  await b.waitFor(`document.querySelectorAll('.pm-card').length === 3`, { timeout: 30000 });
  await b.evalJs(`window.__errs = []; window.addEventListener('error', e => window.__errs.push(e.message + ' @' + e.lineno + ':' + e.colno), true); window.addEventListener('unhandledrejection', e => window.__errs.push('REJ ' + (e.reason?.stack || e.reason))); true`);
  await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); const inp = cards[0].querySelector('input[type=text]'); inp.value = '3'; cards[0].querySelector('button').click(); return true; })()`);
  await b.waitFor(`!!document.querySelector('dialog.confirm[open]')`, { timeout: 5000 });
  await b.evalJs(`document.querySelector('dialog.confirm .btn-primary').click(); true`);
  await b.waitFor(`document.querySelectorAll('.pm-card').length === 2`, { timeout: 15000 });
  await sleep(300);
  console.log('errs:', await b.evalJs(`JSON.stringify(window.__errs)`));
  console.log('pm dl btn:', await b.evalJs(`!!document.querySelector('#pm-download')`));
  await b.evalJs(`document.querySelector('#pm-download').click(); true`);
  await sleep(2500);
  console.log('after click:', await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, done: !!document.querySelector('.done-card'), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), errs: window.__errs })`));
  console.log('dl dir', (await import('node:fs')).readdirSync(b.dl));
  console.log('pd', await b.evalJs(`JSON.stringify(window.__pd || null)`), 'dl', await b.evalJs(`JSON.stringify(window.__dl || null)`), 'busy', await b.evalJs(`JSON.stringify({ hidden: document.querySelector('.busy-overlay')?.hidden, text: document.querySelector('.busy-text')?.textContent })`));
} finally { await b.close(); }
