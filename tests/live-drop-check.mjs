/* Live: drop a PDF on the workspace while on the landing → the tool opens (wait up to 30 s for the canvas). */
import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = 'https://pdf.ionity.co.za';
const b64 = fs.readFileSync(path.join(process.cwd(), 'tests/fixtures/simple.pdf')).toString('base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 2500 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  const r = JSON.parse(await b.evalJs(`JSON.stringify((() => { const el = document.querySelector('#hero-drop'); const x = el.getBoundingClientRect(); return { x: x.left + x.width / 2, y: x.top + x.height / 2 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  const res = await b.evalJs(`(async () => {
    const bin = atob(${JSON.stringify(b64)}); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer(); dt.items.add(new File([bytes], 'simple.pdf', { type: 'application/pdf' }));
    const target = document.querySelector('#workspace');
    const mk = (type) => { const ev = new DragEvent(type, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'dataTransfer', { value: dt }); return ev; };
    target.dispatchEvent(mk('dragenter')); target.dispatchEvent(mk('dragover')); target.dispatchEvent(mk('drop'));
    return true;
  })()`);
  let o = null;
  for (let i = 0; i < 60; i++) { await sleep(500); o = JSON.parse(await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, canvas: !!document.querySelector('.page-wrap canvas'), toasts: [...document.querySelectorAll('.toast')].map(t => t.textContent) })`)); if (o.canvas) break; }
  console.log('drop result after wait:', JSON.stringify(o));
  const ok = o.canvas && o.stage === 'work';
  console.log(ok ? 'PASS drop on workspace opens the tool' : 'FAIL');
  process.exit(ok ? 0 : 1);
} finally { await b.close(); }
