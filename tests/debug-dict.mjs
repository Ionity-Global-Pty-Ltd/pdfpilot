import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  await sleep(600);
  await b.evalJs(`window.__ppDebug.log = []; document.querySelector('.inspector .pager .next').click(); true`);
  await sleep(1500);
  console.log(await b.evalJs(`JSON.stringify({ log: window.__ppDebug.log, libCheck: window.__ppDebug.libCheck, cur: window.__ppDebug.st.current, pager: document.querySelector('.pager-label')?.textContent })`));
  console.log('errors', b.errors.slice(-4));
} finally { await b.close(); }
