/* Verify headline glare/outline + 3D follow on the hero copy and topbar links (hover/move) on desktop. */
import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
const res = [];
const check = (n, ok, d = '') => { res.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? ' — ' + d : ''}`); };
try {
  await b.goto(BASE + '/', { settle: 1500 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await sleep(200);
  const hi = JSON.parse(await b.evalJs(`JSON.stringify({ copy3d: document.querySelector('.hero-copy')?.classList.contains('ion-3d'), heads: document.querySelectorAll('.lp-sec > h2.ion-3d').length, bgClip: getComputedStyle(document.querySelector('.hero h1')).backgroundClip, anim: getComputedStyle(document.querySelector('.hero h1')).animationName })`));
  check('hero copy + section headlines get ion-3d', hi.copy3d && hi.heads >= 1, JSON.stringify(hi));
  check('hero h1 has the shimmer gradient (background-clip:text)', /text/.test(hi.bgClip) && hi.anim === 'headGlare', JSON.stringify({ bgClip: hi.bgClip, anim: hi.anim }));
  // move the pointer over the headline → transform + --gx set
  const r = JSON.parse(await b.evalJs(`JSON.stringify((() => { const e = document.querySelector('.hero h1'); const x = e.getBoundingClientRect(); return { x: x.left + x.width * 0.7, y: x.top + x.height * 0.5 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
  await sleep(500);
  const st = JSON.parse(await b.evalJs(`JSON.stringify({ tf: document.querySelector('.hero-copy').style.transform, gx: document.querySelector('.hero-copy').style.getPropertyValue('--gx') })`));
  check('headline tilt follows the mouse (transform + glare --gx)', /rotate/.test(st.tf) && st.gx !== '', JSON.stringify(st));
  await b.shot(path.join(OUT, 'H3D-hero.png'));
  // topbar link lift when the pointer crosses the bar
  const tr = JSON.parse(await b.evalJs(`JSON.stringify((() => { const a = document.querySelector('.topnav a'); const x = a.getBoundingClientRect(); return { x: x.left + x.width / 2, y: x.top + x.height / 2 }; })())`));
  await b.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: tr.x, y: tr.y });
  await sleep(300);
  const navTf = await b.evalJs(`document.querySelector('.topnav a').style.transform`);
  check('topbar link lifts toward the pointer', /scale|translate/.test(navTf), navTf);
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
  process.exitCode = res.every(Boolean) ? 0 : 1;
} finally { await b.close(); }
