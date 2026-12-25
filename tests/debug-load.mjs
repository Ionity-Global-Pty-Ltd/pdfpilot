import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
try {
  await b.goto(BASE + '/?tool=sign#workspace', { settle: 800 });
  await b.waitFor(`!!document.querySelector('#sel-drop')`);
  const r = await b.evalJs(`(async () => {
    const core = await import('/assets/js/core.js');
    const log = [];
    log.push('core ok, pdfjs ' + typeof core.pdfjs + ' openPdfJs ' + typeof core.openPdfJs);
    try {
      const resp = await fetch('/__fixtures/simple.pdf');
      log.push('fetch ' + resp.status);
      const ab = await resp.arrayBuffer();
      const bytes = new Uint8Array(ab);
      log.push('bytes ' + bytes.length + ' sniff ' + core.sniffPdf(bytes));
      const t0 = performance.now();
      const doc = await core.openPdfJs(bytes);
      log.push('pdfjs opened in ' + Math.round(performance.now() - t0) + 'ms pages=' + doc.numPages);
      const p = await doc.getPage(1);
      log.push('page1 ok ' + JSON.stringify(p.getViewport({scale:1}).width));
    } catch (e) { log.push('ERR ' + (e && e.stack || e)); }
    return log;
  })()`);
  console.log(r.join('\n'));
  console.log('console:', b.consoleLog.slice(-12));
  console.log('errors:', b.errors.slice(-6));
} finally { await b.close(); }
