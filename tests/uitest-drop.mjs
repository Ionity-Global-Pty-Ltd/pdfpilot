/* Reproduce the "drop does nothing" bug: simulate a dragenter/dragover/drop of a PDF on: (a) the hero panel, (b) the workspace, (c) body, and see whether the file loads. */
import { launch } from '../app/test.mjs';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8123';
const FIX = path.join(process.cwd(), 'tests', 'fixtures');
const b64 = fs.readFileSync(FIX + '/simple.pdf').toString('base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
async function simDrop(selector) {
  return b.evalJs(`(async () => {
    const files = [{ name: 'simple.pdf', b64: ${JSON.stringify(b64)}, type: 'application/pdf' }];
    const dt = new DataTransfer();
    for (const f of files) { const bin = atob(f.b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); dt.items.add(new File([bytes], f.name, { type: f.type })); }
    const target = document.querySelector(${JSON.stringify(selector)});
    if (!target) return 'no target ' + ${JSON.stringify(selector)};
    const mk = (type) => { const ev = new DragEvent(type, { bubbles: true, cancelable: true }); try { Object.defineProperty(ev, 'dataTransfer', { value: dt }); } catch (e) {} return ev; };
    target.dispatchEvent(mk('dragenter')); target.dispatchEvent(mk('dragover')); target.dispatchEvent(mk('drop'));
    await new Promise(r => setTimeout(r, 1500));
    return JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, tool: document.querySelector('#ws-tool-name')?.textContent, toast: [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | '), overlayHidden: document.querySelector('.global-drop')?.hidden, hash: location.hash, canvas: !!document.querySelector('.page-wrap canvas') });
  })()`);
}
try {
  await b.goto(BASE + '/', { settle: 1300 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  // (a) drop on the hero panel
  console.log('hero-panel drop:', await simDrop('.hero-panel'));
  await b.goto(BASE + '/', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  // (b) drop on the workspace section
  console.log('workspace drop:', await simDrop('#workspace'));
  await b.goto(BASE + '/', { settle: 1000 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  // (c) drop on body / landing text
  console.log('body drop:', await simDrop('main'));
  await b.goto(BASE + '/sign-pdf/', { settle: 1000 });
  // (d) once inside the tool select stage, drop on the sel-card
  console.log('sel-card drop:', await simDrop('.sel-card'));
  console.log('errors:', b.errors.slice(0, 5));
} finally { await b.close(); }
