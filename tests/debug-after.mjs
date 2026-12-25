import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1000 });
  await b.evalJs(`window.__ev = []; const w = (m) => window.__ev.push(m); document.addEventListener('unhandledrejection', e => w('REJ ' + (e.reason?.stack || e.reason))); document.addEventListener('error', e => w('ERR ' + e.message + ' ' + e.filename + ':' + e.lineno), true); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await sleep(2500);
  console.log(await b.evalJs(`JSON.stringify(window.__ev.slice(0, 8))`));
  console.log(await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, busy: document.querySelector('.busy-text')?.textContent, busyHidden: document.querySelector('.busy-overlay')?.hidden })`));
} finally { await b.close(); }
