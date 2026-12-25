import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  // instrument dynamic import to trace tools.js state
  await b.evalJs(`(() => { window.__trace = []; const origErr = console.error; window.addEventListener('unhandledrejection', e => window.__trace.push('UNHANDLED ' + (e.reason?.stack || e.reason))); return true; })()`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 600));
    console.log(i, JSON.stringify(await b.evalJs(`({ stage: document.querySelector('#workspace')?.dataset.stage, busy: document.querySelector('.busy-text')?.textContent, busyHidden: document.querySelector('.busy-overlay')?.hidden, trace: window.__trace, pp: window.__pp?.log || [] })`)));
  }
  // evaluate locally: call private loadPdf through dynamic import? ask the module for its export state
  const r = await b.evalJs(`(async () => { try { const m = await import('/assets/js/tools.js'); return Object.keys(m); } catch (e) { return 'ERR ' + e.stack; } })()`);
  console.log('exports', r);
  console.log('console:', b.consoleLog.slice(-15));
  console.log('errors:', b.errors.slice(-8));
} finally { await b.close(); }
