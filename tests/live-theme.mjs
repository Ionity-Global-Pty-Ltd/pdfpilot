import { launch } from '../app/test.mjs';
const BASE = 'https://pdf.ionity.co.za';
const b = await launch(); const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  await b.goto(BASE + '/', { settle: 1500 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  console.log('theme before:', await b.evalJs(`document.documentElement.dataset.theme`));
  await b.evalJs(`document.getElementById('btn-theme').click(); true`); await sleep(400);
  console.log('theme after click:', await b.evalJs(`document.documentElement.dataset.theme + ' | stored=' + localStorage.getItem('pdfpilot-theme')`));
  console.log('icon stroke:', await b.evalJs(`(() => { const p = document.querySelector('.promise article .ic svg path'); const cs = getComputedStyle(p); return cs.stroke + ' fill=' + cs.fill; })()`));
  await b.evalJs(`document.getElementById('btn-theme').click(); true`); await sleep(300);
  console.log('theme back:', await b.evalJs(`document.documentElement.dataset.theme`));
} finally { await b.close(); }
