import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1000 });
  const r = await b.evalJs(`(async () => {
    const core = await import('/assets/js/core.js');
    const resp = await fetch('/__fixtures/simple.pdf'); const bytes = new Uint8Array(await resp.arrayBuffer());
    const doc = await core.openPdfJs(bytes);
    const page = await doc.getPage(1);
    const out = { pages: doc.numPages };
    try {
      const { PDFDocument } = await core.loadPdfLib();
      out.pdflib = typeof PDFDocument;
      const c = document.createElement('canvas'); c.width = 200; c.height = 100;
      const vp = page.getViewport({ scale: 0.5 });
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      out.rendered = vp.width + 'x' + vp.height;
    } catch (e) { out.err = e.stack || String(e); }
    return JSON.stringify(out);
  })()`);
  console.log(r);
  // also: dynamic import of tools/sign.js (does it evaluate?)
  const r2 = await b.evalJs(`(async () => { try { const m = await import('/assets/js/tools/sign.js'); return 'sign module keys ' + Object.keys(m); } catch (e) { return 'ERR ' + (e.stack || e); } })()`);
  console.log(r2);
} finally { await b.close(); }
