/* Live check of the new UI on https://pdf.ionity.co.za: dark-mode icons, faded flag, auth chip + Firebase auth boot, rotating tabs. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
import fs from 'node:fs';
const BASE = 'https://pdf.ionity.co.za';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 1800 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await b.evalJs(`localStorage.setItem('pdfpilot-theme','dark'); document.documentElement.dataset.theme='dark'; true`);
  await sleep(300);
  await b.evalJs(`document.querySelector('#privacy').scrollIntoView(); true`); await sleep(500);
  await b.shot(path.join(OUT, 'P-dark-privacy.png'));
  const iconState = await b.evalJs(`(() => { const s = document.querySelector('.promise article .ic svg'); const p = s.querySelector('path'); const cs = getComputedStyle(p); return JSON.stringify({ stroke: cs.stroke, fill: cs.fill }); })()`);
  console.log('promise icon (dark, live):', iconState);
  const flag = await b.evalJs(`(() => { const f = document.querySelector('.flag-bg'); if (!f) return 'missing'; const cs = getComputedStyle(f, '::before'); return JSON.stringify({ bg: cs.backgroundImage.slice(0, 80), opacity: cs.opacity }); })()`);
  console.log('flag-bg (live):', flag);
  const c = await fetch(BASE + '/assets/sa-flag.png'); console.log('flag png:', c.status, c.headers.get('content-type'), (await c.arrayBuffer()).byteLength);
  const auth = await b.evalJs(`(() => { const c = document.querySelector('#auth-host .auth-chip'); return JSON.stringify({ chip: c ? c.textContent.trim() : 'missing', gtag: typeof window.gtag, authReady: !!document.querySelector('#auth-host .auth-chip') }); })()`);
  console.log('auth (live):', auth);
  // open the sign-in dialog to confirm it renders (we won't complete Google sign-in in the headless test)
  await b.evalJs(`document.querySelector('#auth-host .auth-chip')?.click(); true`); await sleep(300);
  const dlg = await b.evalJs(`(() => { const d = document.querySelector('dialog.auth-dialog'); return d && d.open ? d.querySelector('h3')?.textContent : 'not open'; })()`);
  console.log('sign-in dialog (live):', dlg);
  await b.shot(path.join(OUT, 'P-auth-dialog.png'));
  await b.evalJs(`document.querySelector('dialog.auth-dialog')?.close(); true`);
  // rotating tabs: portrait -> rail, landscape -> row
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(700);
  console.log('tabs portrait:', await b.evalJs(`document.querySelector('.ws-crumbs')?.dataset.orient + '/' + getComputedStyle(document.querySelector('.ws-crumbs')).position`));
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await sleep(700);
  console.log('tabs landscape:', await b.evalJs(`document.querySelector('.ws-crumbs')?.dataset.orient + '/' + getComputedStyle(document.querySelector('.ws-crumbs')).position`));
  console.log('console errors:', b.errors.filter((e) => !/fonts|googletag|google-analytics|Failed to load resource|net::ERR/.test(e)).slice(0, 6));
} finally { await b.close(); }
