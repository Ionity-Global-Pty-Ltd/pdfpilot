/* Live smoke after v1.2: drop-on-workspace, home card, glare layers, policy strip, branding, dark mode icons, rotating tabs, auth chip. */
import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = 'https://pdf.ionity.co.za';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const b64 = fs.readFileSync(path.join(process.cwd(), 'tests/fixtures/simple.pdf')).toString('base64');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (n, ok, d = '') => { results.push({ n, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 1700 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  check('policy strip on landing', await b.evalJs(`!!document.querySelector('.policy-strip') && document.querySelector('.policy-copy').innerText.includes('Policy 986 AED')`));
  check('IONITY product branding', await b.evalJs(`!!document.querySelector('.hero-product a[href*="index.ionity.co.za"]')`), await b.evalJs(`document.querySelector('.hero-product')?.innerText`));
  check('gloss/tilt layers on cards', await b.evalJs(`document.querySelectorAll('.ion-gloss-layer').length >= 10 && document.querySelectorAll('.ion-tilt-block').length >= 10`), await b.evalJs(`document.querySelectorAll('.ion-gloss-layer').length + ' layers'`));
  check('home card + big upload tab', await b.evalJs(`!!document.querySelector('.home-card') && !!document.querySelector('#home-drop')`), await b.evalJs(`document.querySelector('#home-drop strong')?.textContent`));
  // simulate a real mouse move over a tool card -> glare var changes
  await b.evalJs(`document.querySelector('#tools').scrollIntoView(); true`); await sleep(400);
  const r = JSON.parse(await b.evalJs(`JSON.stringify((() => { const x = document.querySelector('.tool-card').getBoundingClientRect(); return { x: x.left + x.width * 0.7, y: x.top + x.height * 0.3 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(700);
  check('glare follows mouse (CSS vars set)', await b.evalJs(`(() => { const c = document.querySelector('.tool-card'); const gx = parseFloat(c.style.getPropertyValue('--gx')); const tf = c.style.transform || ''; return !!tf.includes('rotate') && gx > 55; })()`), await b.evalJs(`document.querySelector('.tool-card').style.getPropertyValue('--gx') + ' | ' + document.querySelector('.tool-card').style.transform`));
  // drop on workspace while on landing (the reported bug)
  const dropRes = await b.evalJs(`(async () => {
    const bin = atob(${JSON.stringify(b64)}); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer(); dt.items.add(new File([bytes], 'simple.pdf', { type: 'application/pdf' }));
    const target = document.querySelector('#workspace');
    const mk = (type) => { const ev = new DragEvent(type, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'dataTransfer', { value: dt }); return ev; };
    target.dispatchEvent(mk('dragenter')); target.dispatchEvent(mk('dragover')); target.dispatchEvent(mk('drop'));
    for (let i = 0; i < 60 && !document.querySelector('.page-wrap canvas'); i++) await new Promise(r => setTimeout(r, 500));
    return JSON.stringify({ stage: document.querySelector('#workspace')?.dataset.stage, tool: document.querySelector('#ws-tool-name')?.textContent, canvas: !!document.querySelector('.page-wrap canvas'), hash: location.hash });
  })()`);
  const dr = JSON.parse(dropRes);
  check('drop on workspace opens the tool', dr.stage === 'work' && dr.canvas && dr.hash === '#workspace', dropRes);
  // toggle theme: the click must flip the theme and the icon stroke must follow the theme colour
  const before = await b.evalJs(`document.documentElement.dataset.theme`);
  await b.evalJs(`document.getElementById('btn-theme').click(); true`); await sleep(350);
  const after = await b.evalJs(`document.documentElement.dataset.theme`);
  const stroke = await b.evalJs(`getComputedStyle(document.querySelector('.promise article .ic svg path')).stroke`);
  check('theme toggle flips + icon stroke follows', before !== after && ((after === 'dark' && stroke === 'rgb(0, 212, 184)') || (after !== 'dark' && stroke === 'rgb(87, 70, 227)')), `${before} -> ${after}, stroke ${stroke}`);
  if (after !== 'dark') { await b.evalJs(`document.getElementById('btn-theme').click(); true`); await sleep(300); }
  const stroke2 = await b.evalJs(`getComputedStyle(document.querySelector('.promise article .ic svg path')).stroke`);
  check('dark mode promise icon = teal outline, no fill', stroke2 === 'rgb(0, 212, 184)' && (await b.evalJs(`getComputedStyle(document.querySelector('.promise article .ic svg path')).fill`)) === 'none', stroke2);
  await b.goto(BASE + '/policy/', { settle: 900 });
  // /policy/ loads?
  check('/policy/ page loads', await b.evalJs(`document.querySelector('.legal h1')?.textContent.includes('Policy 986 AED')`), await b.evalJs(`document.querySelector('.legal h1')?.textContent.slice(0, 50)`));
} finally { await b.close(); }
const fails = results.filter(r => !r.ok).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
