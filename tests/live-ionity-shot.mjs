import { launch } from '../app/test.mjs';
import path from 'node:path'; import fs from 'node:fs';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto('https://ionity.co.za/software/', { settle: 2500 });
  await b.evalJs(`document.getElementById('pdfpilot')?.scrollIntoView({block:'start'}); true`); await sleep(1500);
  const st = await b.evalJs(`(() => { const s = document.getElementById('pdfpilot'); const i = s.querySelector('img'); return JSON.stringify({ imgLoaded: i ? i.complete + '/' + i.naturalWidth : 'none', revealOpacity: [...s.querySelectorAll('.reveal')].map(x => getComputedStyle(x).opacity).join(','), links: [...s.querySelectorAll('a')].map(a => a.href).slice(0,6) }); })()`);
  console.log(st);
  await b.shot(path.join(OUT, 'IONITY-software-pdfpilot.png'));
} finally { await b.close(); }
