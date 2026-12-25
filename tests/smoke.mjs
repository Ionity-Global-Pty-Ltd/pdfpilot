/* Smoke test: load the landing page, check for console errors, take screenshots. */
import { launch } from '../app/test.mjs';
import path from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8123';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots');
import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });

const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 1500 });
  const info = await b.evalJs(`({ title: document.title, h1: document.querySelector('h1')?.textContent, ws: !!document.querySelector('#workspace .ws-bar'), cards: document.querySelectorAll('.tool-card').length, cookie: document.cookie, chip: document.querySelector('#user-chip')?.textContent, cookieBar: !!document.querySelector('.cookie-bar') })`);
  console.log(JSON.stringify(info, null, 1));
  await b.shot(path.join(OUT, 'landing.png'));
  await b.evalJs(`document.querySelector('#tools').scrollIntoView(); true`);
  await new Promise((r) => setTimeout(r, 400));
  await b.shot(path.join(OUT, 'landing-tools.png'));
  console.log('errors:', b.errors);
} catch (e) { console.error('FAIL', e.message); console.log('errors:', b.errors); }
finally { await b.close(); }
