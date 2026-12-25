import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const b = await launch(); const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await b.goto(BASE + '/', { settle: 1300 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await b.evalJs(`localStorage.setItem('pdfpilot-theme','dark'); document.documentElement.dataset.theme='dark'; true`);
  await b.evalJs(`document.querySelector('#workspace').scrollIntoView(); true`); await sleep(500);
  console.log('home:', await b.evalJs(`JSON.stringify({ stage: document.querySelector('#workspace').dataset.stage, card: !!document.querySelector('.home-card'), drop: !!document.querySelector('#home-drop'), tools: document.querySelectorAll('.home-tool').length })`));
  await b.shot(path.join(OUT, 'H-home-dark.png'));
  await b.evalJs(`document.documentElement.dataset.theme='light'; localStorage.setItem('pdfpilot-theme','light'); true`); await sleep(300);
  await b.shot(path.join(OUT, 'H-home-light.png'));
  console.log('errors:', b.errors.filter(e => !/init\.json|fonts|googletag|google-analytics/.test(e)).slice(0, 5));
} finally { await b.close(); }
