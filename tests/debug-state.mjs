import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  for (let i = 0; i < 5; i++) {
    await sleep(500);
    console.log(i, await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, wrap: !!document.querySelector('.page-wrap'), canvas: document.querySelector('.page-canvas') ? [document.querySelector('.page-canvas').width, document.querySelector('.page-canvas').height] : null, prev: document.querySelector('.preview') ? [document.querySelector('.preview').clientWidth, document.querySelector('.preview').clientHeight] : null, toast: [...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|'), scroll: Math.round(scrollY) })`));
  }
  console.log(b.errors.slice(-5));
} finally { await b.close(); }
