/* Visual + behaviour checks for the new UI: dark-mode icons, faded SA flag, rotating tabs (narrow/portrait), auth chip. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 1300 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  // dark mode
  await b.evalJs(`localStorage.setItem('pdfpilot-theme','dark'); document.documentElement.dataset.theme='dark'; true`);
  await sleep(300);
  await b.evalJs(`document.querySelector('#privacy').scrollIntoView(); true`); await sleep(400);
  await b.shot(path.join(OUT, 'N-dark-privacy.png'));
  // check icon strokes in dark
  const iconState = await b.evalJs(`(() => { const s = document.querySelector('.promise article .ic svg'); const path = s.querySelector('path'); const cs = getComputedStyle(path); return JSON.stringify({ stroke: cs.stroke, fill: cs.fill, sw: cs.strokeWidth, color: getComputedStyle(s.parentElement).color }); })()`);
  console.log('promise icon (dark):', iconState);
  // flag bg exists & visible
  const flag = await b.evalJs(`(() => { const f = document.querySelector('.flag-bg'); if (!f) return 'missing'; const cs = getComputedStyle(f, '::before'); return JSON.stringify({ display: getComputedStyle(f).display, bg: cs.backgroundImage.slice(0, 80), opacity: cs.opacity }); })()`);
  console.log('flag-bg:', flag);
  await b.evalJs(`window.scrollTo(0, 0); true`); await sleep(400);
  await b.shot(path.join(OUT, 'N-dark-top.png'));
  // auth chip present?
  const auth = await b.evalJs(`(() => { const c = document.querySelector('#auth-host .auth-chip'); return c ? c.textContent.trim() : 'missing'; })()`);
  console.log('auth chip:', JSON.stringify(auth));
  // narrow viewport (portrait phone) -> tabs become bottom bar with icons
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await b.evalJs(`localStorage.setItem('pdfpilot-theme','light'); document.documentElement.dataset.theme='light'; true`);
  await sleep(500);
  const strip = await b.evalJs(`(() => { const c = document.querySelector('.ws-crumbs'); if (!c) return 'missing'; const cs = getComputedStyle(c); const r = c.getBoundingClientRect(); const ic = c.querySelector('.crumb .c-ic'); return JSON.stringify({ position: cs.position, bottom: cs.bottom, h: Math.round(r.height), orient: c.dataset.orient, mode: c.dataset.mode, iconDisplay: ic ? getComputedStyle(ic).display : 'n/a', overflowX: cs.overflowX }); })()`);
  console.log('tabs (390x844 portrait):', strip);
  await b.goto(BASE + '/?tool=sign#workspace', { settle: 900 });
  await sleep(500);
  await b.shot(path.join(OUT, 'N-portrait-tabs.png'));
  // rotate to landscape
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await sleep(700);
  const strip2 = await b.evalJs(`(() => { const c = document.querySelector('.ws-crumbs'); const r = c.getBoundingClientRect(); return JSON.stringify({ position: getComputedStyle(c).position, h: Math.round(r.height), orient: c.dataset.orient, mode: c.dataset.mode, active: c.querySelector('.crumb.active')?.textContent.trim().slice(0, 20) }); })()`);
  console.log('tabs (844x390 landscape):', strip2);
  await b.shot(path.join(OUT, 'N-landscape-tabs.png'));
  console.log('errors:', b.errors.filter((e) => !/fonts|googletag|google-analytics|identitytoolkit|firebase|ERR_BLOCKED|Failed to load resource/.test(e)).slice(0, 5));
} finally { await b.close(); }
