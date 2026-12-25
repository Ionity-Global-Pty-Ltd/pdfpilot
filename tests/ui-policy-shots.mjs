import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8123';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const b = await launch(); const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await b.goto(BASE + '/', { settle: 1300 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await b.evalJs(`localStorage.setItem('pdfpilot-theme','light'); document.documentElement.dataset.theme='light'; true`);
  await b.evalJs(`document.querySelector('#policy986').scrollIntoView(); true`); await sleep(500);
  console.log('strip:', await b.evalJs(`JSON.stringify({ visible: !!document.querySelector('.policy-strip'), text: document.querySelector('.policy-copy')?.innerText.slice(0, 120), seal: document.querySelector('.policy-seal')?.innerText })`));
  await b.shot(path.join(OUT, 'POL-landing-strip.png'));
  await b.evalJs(`document.querySelector('#tools').scrollIntoView(); true`); await sleep(400);
  console.log('glare layer:', await b.evalJs(`document.querySelectorAll('.ion-gloss-layer').length + ' gloss layers, ' + document.querySelectorAll('.ion-tilt-block').length + ' tilt blocks'`));
  await b.shot(path.join(OUT, 'POL-tools-glare.png'));
  await b.goto(BASE + '/policy/', { settle: 900 });
  console.log('policy page:', await b.evalJs(`document.querySelector('.legal h1')?.textContent + ' | len ' + document.querySelector('.legal')?.innerText.length`));
  await b.shot(path.join(OUT, 'POL-policy-page.png'));
  console.log('errors:', b.errors.filter(e => !/init\.json|fonts|googletag|google-analytics/.test(e)).slice(0, 5));
} finally { await b.close(); }
