/* Page Management e2e. One browser per scenario keeps headless download behaviour predictable. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };
import { createRequire } from 'node:module';
const require = createRequire(path.join(process.cwd(), 'tests', 'make-pdf.cjs'));
const { PDFDocument } = require('../app/node_modules/pdf-lib');

async function withPage(fn, tool = 'pages') {
  const b = await launch();
  try {
    await b.goto(BASE + `/?tool=${tool}#workspace`, { settle: 1000 });
    await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential')).click(); true`);
    await b.setFile('.sel-card input[type=file]', [FIX + '/simple.pdf']);
    await b.waitFor(`document.querySelectorAll('.pm-card').length === 3`, { timeout: 30000 });
    await fn(b);
  } finally { await b.close(); }
}

try {
  // 1. rotate + delete -> download edited
  await withPage(async (b) => {
    await b.waitFor(`document.querySelectorAll('.pm-thumb img').length >= 3`, { timeout: 20000 });
    check('thumbnails rendered', true);
    await b.evalJs(`document.querySelectorAll('.pm-card')[0].querySelector('button[title="Rotate right"]').click(); true`);
    await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); const inp = cards[0].querySelector('input[type=text]'); inp.value = '3'; cards[0].querySelector('button').click(); return true; })()`);
    await b.waitFor(`!!document.querySelector('dialog.confirm[open]')`, { timeout: 5000 });
    await b.evalJs(`document.querySelector('dialog.confirm .btn-primary').click(); true`);
    await b.waitFor(`document.querySelectorAll('.pm-card').length === 2`, { timeout: 15000 });
    check('page deleted', true);
    await b.evalJs(`document.querySelector('#pm-download').click(); true`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 20000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const edited = await b.waitDownload(['simple-edited.pdf'], 15000).catch(() => null);
    check('edited PDF downloaded', !!edited && fs.statSync(edited).size > 800, edited ? fs.statSync(edited).size + ' bytes' : 'not found');
    if (edited) {
      const d1 = await PDFDocument.load(fs.readFileSync(edited));
      check('edited PDF: 2 pages, page 1 rotated 90°', d1.getPageCount() === 2 && d1.getPage(0).getRotation().angle === 90, `pages=${d1.getPageCount()} rot=${d1.getPage(0).getRotation().angle}`);
    }
  });
  // 2. extract
  await withPage(async (b) => {
    await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); const inp = cards[1].querySelector('input[type=text]'); inp.value = '1,3'; cards[1].querySelector('button').click(); return true; })()`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 20000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const ext = await b.waitDownload(['simple-extracted.pdf'], 15000);
    const d2 = await PDFDocument.load(fs.readFileSync(ext));
    check('extracted PDF (pages 1,3) downloaded with 2 pages', d2.getPageCount() === 2, fs.statSync(ext).size + ' bytes');
  });
  // 3. split into single pages -> zip
  await withPage(async (b) => {
    await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); cards[2].querySelector('.seg button:nth-child(2)').click(); cards[2].querySelector('button.btn-primary').click(); return true; })()`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 20000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const zip = await b.waitDownload(['simple-single-pages.zip'], 15000);
    check('split into single pages: ZIP downloaded', fs.statSync(zip).size > 1000, fs.statSync(zip).size + ' bytes');
  });
  // 4. split by ranges -> zip
  await withPage(async (b) => {
    await b.evalJs(`(() => { const cards = document.querySelectorAll('.pm-panels .opt-card'); const inp = cards[2].querySelector('input[type=text]'); inp.value = '1-2 | 3'; cards[2].querySelector('button.btn-primary').click(); return true; })()`);
    await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 20000 });
    await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
    const zip2 = await b.waitDownload(['simple-split.zip'], 15000);
    check('split by ranges: ZIP downloaded', fs.statSync(zip2).size > 1000, fs.statSync(zip2).size + ' bytes');
  });
  // 5. merge with second.pdf
  await withPage(async (b) => {
    await b.evalJs(`(() => { window.__lastPick = null; const orig = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file' && !this.isConnected) { window.__lastPick = this; window.__lastPickClick = orig; return; } return orig.call(this); }; document.querySelectorAll('.pm-panels .opt-card')[3].querySelector('button').click(); return true; })()`);
    await new Promise((r) => setTimeout(r, 200));
    const picked = await b.evalJs(`!!window.__lastPick`);
    if (picked) {
      await b.evalJs(`(() => { const i = window.__lastPick; document.body.appendChild(i); i.id = 'pm-extra-input'; return true; })()`);
      await b.setFile('#pm-extra-input', [FIX + '/second.pdf']);
      await b.waitFor(`document.querySelectorAll('.pm-extra').length === 1`, { timeout: 15000 });
      check('extra PDF listed for merge', true, await b.evalJs(`document.querySelector('.pm-extra').textContent.replace(/\\s+/g, ' ').slice(0, 50)`));
      await b.evalJs(`document.querySelectorAll('.pm-panels .opt-card')[3].querySelector('button.btn-primary').click(); true`);
      await b.waitFor(`!!document.querySelector('.done-card')`, { timeout: 20000 });
      await b.evalJs(`document.querySelector('.done-actions .btn-primary').click(); true`);
      const merged = await b.waitDownload(['simple-merged.pdf'], 15000);
      const d3 = await PDFDocument.load(fs.readFileSync(merged));
      check('merged PDF has 5 pages', d3.getPageCount() === 5, `${fs.statSync(merged).size} bytes, pages=${d3.getPageCount()}`);
    } else check('extra PDF picker intercept', false, 'could not intercept the file picker');
  });
} catch (e) {
  console.error('ABORT', e.message);
  check('run completed', false, e.message.slice(0, 200));
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) console.log('FAILED: ' + failed.map((f) => f.name).join(' | '));
process.exit(failed.length ? 1 : 0);
