/* Full journey checks with the scroll fix on localhost: tool-card click, hero quick button, landing anchor #tools,
   hash deep link #workspace, back to landing (no spacer left). */
import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
let pass = 0, fail = 0;
const check = (n, ok, d = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const state = async () => JSON.parse(await b.evalJs(`JSON.stringify({ y: Math.round(scrollY), wsTop: Math.round(document.querySelector('#workspace')?.getBoundingClientRect().top ?? -999), stage: document.querySelector('#workspace')?.dataset.stage, h2: document.querySelector('.ws-stage h2')?.textContent, htmlCls: document.documentElement.className, spacer: !!document.getElementById('ws-spacer') })`));
try {
  await b.goto(BASE + '/', { settle: 1800 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  // 1. tool card
  await b.evalJs(`document.querySelector('.tool-card[data-open-tool="compress"]').click(); true`); await sleep(900);
  let s = await state();
  check('tool card → workspace top + select', s.wsTop <= 5 && s.stage === 'select' && /Start with a PDF/.test(s.h2 || ''), JSON.stringify(s));
  // 2. back to landing via ← Landing (hash #top)
  await b.evalJs(`document.querySelector('.ws-back').click(); true`); await sleep(900);
  s = await state();
  check('← Landing returns to top, spacer gone, class removed', s.y < 30 && !s.spacer && !/ws-active/.test(s.htmlCls), JSON.stringify(s));
  // 3. landing anchor #tools scrolls
  await b.evalJs(`document.querySelector('a[href="#tools"]').click(); true`); await sleep(900);
  s = await state();
  check('nav Tools anchor scrolls to #tools', s.y > 400, JSON.stringify(s));
  // 4. hero quick tool button (Images → PDF)
  await b.evalJs(`window.scrollTo(0, 0); document.querySelector('.hero-quick [data-open-tool="img2pdf"]')?.click(); true`); await sleep(1200);
  s = await state();
  check('hero quick (Images → PDF) → workspace top', s.wsTop <= 5 && s.stage === 'work', JSON.stringify(s));
  // 5. hash deep link
  await b.goto(BASE + '/#workspace', { settle: 1800 });
  s = await state();
  check('#workspace deep link → home card at top', s.wsTop <= 5 && s.stage === 'home', JSON.stringify(s));
  // 6. more checks after navigating to /merge-pdf/
  await b.goto(BASE + '/merge-pdf/', { settle: 1800 });
  s = await state();
  check('/merge-pdf/ default tool at top', s.wsTop <= 5 && s.stage === 'select', JSON.stringify(s));
  console.log(`\n${pass}/${pass + fail} passed`);
} finally { await b.close(); }
process.exit(fail ? 1 : 0);
