/* Live Google sign-in smoke: click chip -> Continue with Google; observe what the Firebase SDK does (popup iframe/URL, error text). */
import { launch } from '../app/test.mjs';
const BASE = 'https://pdf.ionity.co.za';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launch();
try {
  await b.goto(BASE + '/', { settle: 1500 });
  await b.evalJs(`[...document.querySelectorAll('.cookie-actions button')].find(x => x.textContent.includes('Essential'))?.click(); true`);
  await b.evalJs(`document.querySelector('#auth-host .auth-chip')?.click(); true`);
  await sleep(300);
  // spy on createElement('iframe') to catch auth iframes
  await b.evalJs(`window.__ifr = []; const ce = Document.prototype.createElement; Document.prototype.createElement = function (t) { const e = ce.call(this, t); if (String(t).toLowerCase() === 'iframe') { window.__ifr.push(e); } return e; }; true`);
  await b.evalJs(`document.querySelector('.auth-go')?.click(); true`);
  await sleep(1200);
  const mid = await b.evalJs(`JSON.stringify({ n: window.__ifr.length, srcs: window.__ifr.map(f => f.src || f.getAttribute('src') || '(no src yet)').slice(0,4), err: document.querySelector('.auth-err')?.textContent || '', goDisabled: document.querySelector('.auth-go')?.disabled })`);
  console.log('after 1.2s:', mid);
  await sleep(4000);
  const late = await b.evalJs(`JSON.stringify({ n: window.__ifr.length, srcs: window.__ifr.map(f => f.src || f.getAttribute('src') || '(no src yet)').slice(0,4), err: document.querySelector('.auth-err')?.textContent || '', goDisabled: document.querySelector('.auth-go')?.disabled || false, dialogs: document.querySelectorAll('dialog.auth-dialog[open]').length })`);
  console.log('after 5s:', late);
  console.log('console errors:', b.errors.filter((e) => !/fonts|googletag|google-analytics|Failed to load resource/.test(e)).slice(0, 8));
  console.log('all console:', b.consoleLog.slice(-12).join('\n').slice(0, 900));
} finally { await b.close(); }
