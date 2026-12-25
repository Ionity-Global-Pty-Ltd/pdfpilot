/* Live test of the "paste a link" path (direct fetch blocked by CORS -> same-origin /api/proxy -> Cloud Function). */
import { launch } from '../app/test.mjs';
const BASE = 'https://pdf.ionity.co.za';
const PDF_URL = process.env.PDF_URL || 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf';
const b = await launch();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await b.goto(BASE + '/sign-pdf/', { settle: 1200 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await b.evalJs(`(() => { const i = document.querySelector('#hero-link input'); i.value = ${JSON.stringify(PDF_URL)}; document.querySelector('#hero-link').requestSubmit(); return true; })()`);
  await b.waitFor(`!!document.querySelector('.page-wrap canvas')`, { timeout: 60000 });
  await sleep(800);
  console.log('opened via link:', await b.evalJs(`document.querySelector('.pager-label')?.textContent + ' / toasts: ' + [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')`));
  console.log('console errors:', b.errors.filter((e) => !/googletagmanager|google-analytics|fonts|Failed to load resource/.test(e)));
} finally { await b.close(); }
