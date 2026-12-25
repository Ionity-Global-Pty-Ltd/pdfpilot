import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = process.cwd() + '/tests/fixtures';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=pages#workspace', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
  await b.setFile('.sel-card input[type=file]', [FIX + '/simple.pdf']);
  await b.waitFor(`document.querySelectorAll('.pm-card').length === 3`, { timeout: 30000 });
  await b.evalJs(`window.__toasts = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('toast')) window.__toasts.push(n.textContent); }).observe(document.body, { childList: true, subtree: true }); true`);
  console.log('panels:', await b.evalJs(`[...document.querySelectorAll('.pm-panels .opt-card h4')].map(h => h.textContent).join(' | ')`));
  console.log('inputs in extract card:', await b.evalJs(`JSON.stringify([...document.querySelectorAll('.pm-panels .opt-card')[1].querySelectorAll('input')].map(i => i.type + ':' + i.value))`));
  await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); const inp = cards[1].querySelector('input[type=text]'); inp.value = '1,3'; cards[1].querySelector('button').click(); return true; })()`);
  await sleep(2500);
  console.log('after:', await b.evalJs(`JSON.stringify({ toasts: window.__toasts, stage: document.querySelector('#workspace').dataset.stage, busy: document.querySelector('.busy-text')?.textContent, busyHidden: document.querySelector('.busy-overlay')?.hidden })`));
  console.log('errors', b.errors.slice(-4));
} finally { await b.close(); }
