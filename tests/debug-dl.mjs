import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 800 });
  await b.evalJs(`window.__dl = []; const orig = URL.createObjectURL; URL.createObjectURL = function (bl) { const u = orig.call(URL, bl); window.__dl.push({ size: bl.size, type: bl.type, url: u }); return u; }; true`);
  await b.evalJs(`(async () => { const core = await import('/assets/js/core.js'); core.download(new Blob([new Uint8Array(200000).fill(37)], { type: 'application/pdf' }), 'small-test.pdf'); return true; })()`);
  await new Promise((r) => setTimeout(r, 2500));
  const fs = await import('node:fs');
  console.log('dir:', fs.readdirSync(b.dl).map((f) => f + ':' + fs.statSync(b.dl + '/' + f).size));
  console.log('dl:', await b.evalJs(`JSON.stringify(window.__dl)`));
} finally { await b.close(); }
