import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = location.origin + '/__fixtures/simple.pdf'; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 20000 });
  const geom = () => b.evalJs(`(() => { const p = document.querySelector('.preview'); const w = document.querySelector('.page-wrap'); const c = document.querySelector('.page-canvas'); return JSON.stringify({ scroll: Math.round(window.scrollY), prev: [p.clientWidth, p.clientHeight], wrap: [Math.round(w.getBoundingClientRect().width), Math.round(w.getBoundingClientRect().height)], canvas: [c.width, c.height], doc: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], vw: innerWidth, vh: innerHeight }); })()`);
  for (const ms of [0, 150, 300, 600, 1000, 1500]) { await sleep(ms); console.log('t+' + ms, await geom()); }
  await b.evalJs(`document.querySelector('.inspector .seg button[data-mode="type"]').click(); true`);
  await sleep(300);
  await b.evalJs(`(() => { const i = document.querySelector('.sig-pane input[type=text]'); i.value = 'Thandi Mokoena'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(600);
  console.log('after typing', await geom());
  await sleep(800);
  console.log('+800', await geom());
} finally { await b.close(); }
