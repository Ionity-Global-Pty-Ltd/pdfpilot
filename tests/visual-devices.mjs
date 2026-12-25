/* Device matrix visual + fit test: the standard phone/tablet/desktop sizes (iOS + Android).
   Checks horizontal overflow, header fit, tab strip orientation, touch target sizes and screenshots each device. */
import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots', 'devices'); fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  ['320x568', 320, 568, true, 'small-android'],
  ['360x740', 360, 740, true, 'android-common'],
  ['375x667', 375, 667, true, 'iphone-se'],
  ['390x844', 390, 844, true, 'iphone-14'],
  ['393x852', 393, 852, true, 'iphone-15pro'],
  ['412x915', 412, 915, true, 'pixel-7'],
  ['430x932', 430, 932, true, 'iphone-15promax'],
  ['768x1024', 768, 1024, true, 'ipad-portrait'],
  ['844x390', 844, 390, true, 'iphone-landscape'],
  ['915x412', 915, 412, true, 'pixel-landscape'],
  ['1280x800', 1280, 800, false, 'laptop'],
  ['1440x900', 1440, 900, false, 'desktop'],
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };
const b = await launch();
try {
  for (const [label, w, h, mobile, tag] of DEVICES) {
    await b.page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
    if (mobile) await b.page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    else await b.page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await b.goto(BASE + '/', { settle: 1400 });
    await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
    await sleep(250);
    const m = JSON.parse(await b.evalJs(`JSON.stringify({
      docW: document.documentElement.scrollWidth, winW: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      topbar: (() => { const t = document.querySelector('.topbar'); const r = t.getBoundingClientRect(); return { h: Math.round(r.height), visible: r.width > 0, itemsOverflow: [...t.children].some(c => c.getBoundingClientRect().right > innerWidth + 2) }; })(),
      h1: (() => { const r = document.querySelector('.hero h1').getBoundingClientRect(); return { w: Math.round(r.width), fs: Math.round(parseFloat(getComputedStyle(document.querySelector('.hero h1')).fontSize)) }; })(),
      heroDrop: (() => { const r = document.querySelector('#hero-drop').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
      crumbs: (() => { const c = document.querySelector('.ws-crumbs'); return c ? { orient: c.dataset.orient, pos: getComputedStyle(c).position, h: Math.round(c.getBoundingClientRect().height) } : null; })(),
      minTarget: (() => { const els = [...document.querySelectorAll('.topbar .btn, .hero-quick button, #btn-theme, .tool-card, .home-tool, .crumb')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight * 3; }); return els.length ? Math.min(...els.map(e => Math.round(e.getBoundingClientRect().height))) : 0; })(),
    })`));
    check(`${label}: no horizontal overflow`, m.overflow <= 1, `scrollW ${m.docW} vs win ${m.winW}`);
    check(`${label}: topbar fits`, m.topbar.visible && !m.topbar.itemsOverflow, `h ${m.topbar.h}`);
    check(`${label}: hero dropzone + h1 fit`, m.heroDrop.w <= m.winW && m.heroDrop.w > 150 && m.h1.w <= m.winW, `drop ${m.heroDrop.w}x${m.heroDrop.h}, h1 ${m.h1.fs}px`);
    if (mobile) {
      const expectRail = w < 820 || (h > w && w <= 1024);
      check(`${label}: tabs orient=${expectRail ? 'portrait rail' : 'landscape row'}`, m.crumbs && m.crumbs.orient === (expectRail ? 'portrait' : 'landscape'), JSON.stringify(m.crumbs));
      check(`${label}: touch targets >= 44px`, m.minTarget >= 44, `min ${m.minTarget}px`);
    }
    await b.shot(path.join(OUT, `D-${tag}-${label}.png`));
    // workspace view (home card)
    await b.goto(BASE + '/#workspace', { settle: 1200 });
    const wm = JSON.parse(await b.evalJs(`JSON.stringify({ overflow: document.documentElement.scrollWidth - innerWidth, stage: document.querySelector('#workspace')?.dataset.stage, drop: (() => { const r = document.querySelector('#home-drop')?.getBoundingClientRect(); return r ? Math.round(r.height) : 0; })(), overflowInner: (() => { const c = document.querySelector('.home-card'); if (!c) return false; return c.scrollWidth > c.clientWidth + 1; })() })`));
    check(`${label}: workspace home fits`, wm.overflow <= 1 && wm.stage === 'home' && wm.drop > 100 && !wm.overflowInner, JSON.stringify(wm));
    await b.shot(path.join(OUT, `D-${tag}-${label}-workspace.png`));
  }
  // landscape rotation: listen for orientation re-orient on the same page
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await b.goto(BASE + '/?tool=sign#workspace', { settle: 1200 });
  const o1 = await b.evalJs(`document.querySelector('.ws-crumbs')?.dataset.orient`);
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await sleep(700);
  const o2 = await b.evalJs(`document.querySelector('.ws-crumbs')?.dataset.orient`);
  await b.page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(700);
  const o3 = await b.evalJs(`document.querySelector('.ws-crumbs')?.dataset.orient`);
  check('rotation re-orients the tabs', o1 === 'portrait' && o2 === 'landscape' && o3 === 'portrait', `${o1} -> ${o2} -> ${o3}`);
  const fails = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fails.length}/${results.length} passed`);
  if (fails.length) { console.log('FAILED: ' + fails.map((f) => f.name).join(' | ')); process.exitCode = 1; }
} finally { await b.close(); }
