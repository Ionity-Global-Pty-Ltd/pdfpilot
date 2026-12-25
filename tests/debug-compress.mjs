import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=compress#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
  await b.waitFor(`!!document.querySelector('.mode-grid')`, { timeout: 30000 });
  await b.evalJs(`document.querySelector('.mode-card[data-mode="aggressive"]').click(); true`);
  await sleep(200);
  await b.evalJs(`document.querySelector('.stack .actions .btn-primary').click(); true`);
  await b.waitFor(`document.querySelector('.result-card .cmp-title')?.textContent.includes('Aggressive')`, { timeout: 60000 });
  console.log('rows', await b.evalJs(`document.querySelectorAll('.result-card .cmp-row').length + ' | ' + document.querySelector('.result-card').textContent.replace(/\\s+/g, ' ').slice(0, 200)`));
  await b.evalJs(`window.addEventListener('error', e => console.error('ERR', e.message), true); true`);
  await b.evalJs(`document.querySelector('.result-card .cmp-row .btn').click(); true`);
  await sleep(1500);
  console.log('downloads', (await import('node:fs')).readdirSync(b.dl));
  console.log('errors', b.errors.slice(-4));
} finally { await b.close(); }
