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
  await b.waitFor(`document.querySelector('#pm-download') !== null`, { timeout: 10000 });
  await b.evalJs(`(function(){ window.__log = []; window.addEventListener('unhandledrejection', function (e) { window.__log.push('REJ ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)); }); window.addEventListener('error', function (e) { window.__log.push('ERR ' + e.message + ' @' + e.filename + ':' + e.lineno); }, true); document.addEventListener('click', function (e) { window.__log.push('CLICK ' + (e.target.id || e.target.tagName)); }, true); return true; })()`);
  await b.evalJs(`document.querySelector('#pm-download').click(); true`);
  await sleep(2500);
  console.log('log', await b.evalJs(`JSON.stringify(window.__log)`), 'stage', await b.evalJs(`document.querySelector('#workspace').dataset.stage`), 'dl', (await import('node:fs')).readdirSync(b.dl), 'busy', await b.evalJs(`document.querySelector('.busy-overlay')?.hidden`));
} finally { await b.close(); }
