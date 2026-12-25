import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/', { settle: 800 });
  await b.evalJs(`window.__dl = []; const orig = URL.createObjectURL; URL.createObjectURL = function (bl) { const u = orig.call(URL, bl); window.__dl.push({ size: bl.size, type: bl.type }); return u; }; const oc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__dl.push({ clicked: this.download, href: this.href.slice(0, 30) }); return oc.call(this); }; true`);
  const r = await b.evalJs(`(async () => { const core = await import('/assets/js/core.js'); const out = []; for (let i = 0; i < 6; i++) { core.download(new Blob([new Uint8Array(1500 + i * 7).fill(37 + i)], { type: 'application/pdf' }), 't' + i + '.pdf'); await new Promise(r => setTimeout(r, 150)); } return 'sent'; })()`);
  await sleep(3000);
  const fs = await import('node:fs');
  console.log('dir:', fs.readdirSync(b.dl).map((f) => f + ':' + fs.statSync(b.dl + '/' + f).size).join(' | '));
  console.log('dl:', await b.evalJs(`JSON.stringify(window.__dl)`));
} finally { await b.close(); }
