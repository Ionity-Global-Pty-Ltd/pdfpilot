/* Render the IONITY sign logo the way sign.js does (template + official wordmark inlined) and screenshot it. */
import { launch } from '../app/test.mjs';
import fs from 'node:fs'; import path from 'node:path';
const OUT = path.join(process.env.TEMP || '/tmp', 'pdfpilot-shots'); fs.mkdirSync(OUT, { recursive: true });
const tpl = fs.readFileSync('dist/assets/img/ionity-sign-logo.svg', 'utf8');
const wm = fs.readFileSync('dist/assets/img/ionity-wordmark-transparent-light.svg', 'utf8');
const inner = wm.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/id="([^"]+)"/g, (m, id) => `id="ionWm-${id}"`).replace(/url\(#([^)]+)\)/g, (m, id) => `url(#ionWm-${id})`);
const svg = tpl.replace('<!--IONITY_WORDMARK-->', `<g transform="translate(238 52) scale(0.13914)">${inner}</g>`);
fs.writeFileSync(path.join(OUT, 'built-sign-logo.svg'), svg);
const b = await launch();
try {
  await b.goto('about:blank', { settle: 300 });
  await b.page.send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(`<body style="margin:0;background:#fff"><div style="padding:16px;width:760px">${svg}</div><div style="padding:16px;background:#141824;width:792px">${svg}</div></body>`) });
  await new Promise(r => setTimeout(r, 900));
  await b.shot(path.join(OUT, 'SIGN-logo-preview2.png'));
  console.log('shot ok');
} finally { await b.close(); }
