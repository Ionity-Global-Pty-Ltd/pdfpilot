import { launch } from '../app/test.mjs';
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/?tool=img2pdf#workspace', { settle: 1500 });
  console.log(await b.evalJs(`(function(){ window.__cls = 0; var orig = EventTarget.prototype.dispatchEvent; EventTarget.prototype.dispatchEvent = function (e) { if (e.type === 'drop' || e.type === 'dragover') window.__cls++; return orig.call(this, e); }; return 'ok'; })()`));
  await b.evalJs(`(async () => {
    const dt = new DataTransfer();
    for (const n of ['sample.png', 'sample.jpg']) { const r = await fetch('/__fixtures/' + n); dt.items.add(new File([await r.blob()], n, { type: r.headers.get('content-type') || 'application/octet-stream' })); }
    const zone = document.querySelector('.stack .dropzone');
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: dt });
    zone.dispatchEvent(ev);
  })()`);
  await sleep(800);
  console.log(await b.evalJs(`JSON.stringify({ drops: window.__cls, rows: document.querySelectorAll('.img-row').length })`));
} finally { await b.close(); }
