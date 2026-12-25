import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto('https://ionity.co.za/software/', { settle: 2500 });
  const info = await b.evalJs(`(() => {
    const sec = document.getElementById('pdfpilot');
    const jump = document.querySelector('a[href="#pdfpilot"]');
    return JSON.stringify({ hasSection: !!sec, sectionH: sec ? Math.round(sec.getBoundingClientRect().height) : 0, visible: sec ? getComputedStyle(sec).display + '/' + getComputedStyle(sec).visibility + '/' + getComputedStyle(sec).opacity : '', jump: jump ? jump.textContent.trim().slice(0,40) : null, sections: [...document.querySelectorAll('main section[id]')].map(s => s.id).join(','), title: document.title, h2: sec ? sec.querySelector('h2')?.textContent : null });
  })()`);
  console.log('render info:', info);
  // click the jump button
  await b.evalJs(`document.querySelector('a[href="#pdfpilot"]')?.click(); true`); await sleep(600);
  await b.evalJs(`document.getElementById('pdfpilot')?.scrollIntoView({block:'start'}); true`); await sleep(900);
  console.log('after jump:', await b.evalJs(`(() => { const s = document.getElementById('pdfpilot'); const r = s.getBoundingClientRect(); return JSON.stringify({ top: Math.round(r.top), h: Math.round(r.height), opacity: getComputedStyle(s.querySelector('.reveal')).opacity, cls: s.querySelector('.reveal').className, imgOk: (() => { const i = s.querySelector('img'); return i ? i.complete + ' ' + i.naturalWidth : 'noimg'; })() }); })()`));
  await b.shot(path.join(OUT, 'IONITY-software-pdfpilot.png'));
  console.log('errors:', b.errors.filter(e => !/fonts|analytics|googletag|Failed to load resource/.test(e)).slice(0, 5));
} finally { await b.close(); }
