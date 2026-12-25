import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 400));
  console.log(await b.evalJs(`({ browser: document.querySelectorAll('.browser').length, inspector: document.querySelector('.inspector')?.innerHTML.slice(0, 300), mainCount: document.querySelector('#workspace').children.length, tree: document.querySelector('.ws-stage').innerHTML.length })`));
  console.log('toasts:', await b.evalJs(`[...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')`));
  console.log('errors:', b.errors.slice(-5));
} finally { await b.close(); }
