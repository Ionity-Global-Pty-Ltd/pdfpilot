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
  await b.evalJs(`document.querySelector('#pm-download').click(); true`);
  for (let i = 0; i < 10; i++) {
    await sleep(250);
    console.log(i, await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace').dataset.stage, done: !!document.querySelector('.done-card'), name: document.querySelector('.done-name')?.textContent || '', busy: document.querySelector('.busy-text')?.textContent || '', dl: document.querySelector('.done-actions .btn-primary')?.textContent || '' })`));
  }
  console.log('dl dir', (await import('node:fs')).readdirSync(b.dl));
  console.log('errors', b.errors.slice(-3));
} finally { await b.close(); }
