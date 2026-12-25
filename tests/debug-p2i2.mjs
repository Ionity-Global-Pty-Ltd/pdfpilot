import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=pdf2img#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  console.log('state before:', await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace').dataset.stage, drop: !!document.querySelector('#sel-drop'), stack: !!document.querySelector('.stack'), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent) })`));
  await b.setFile('#workspace input[type=file][hidden]', [FIX + '/simple.pdf']);
  await sleep(3000);
  console.log('state after:', await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace').dataset.stage, p2i: !!document.querySelector('.p2i-preview'), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent), errs: [] })`));
  console.log('errors', b.errors.slice(-4));
} finally { await b.close(); }
