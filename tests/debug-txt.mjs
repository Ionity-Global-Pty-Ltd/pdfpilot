import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=pdf2txt#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
  await sleep(3000);
  console.log(await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace').dataset.stage, ta: !!document.querySelector('.txt-out'), val: document.querySelector('.txt-out')?.value.slice(0, 120), vlen: document.querySelector('.txt-out')?.value.length, toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), html: document.querySelector('.ws-stage')?.innerHTML.slice(0, 120) })`));
  console.log('errors', b.errors.slice(-4));
} finally { await b.close(); }
