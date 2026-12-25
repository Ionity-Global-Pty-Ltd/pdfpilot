/* Minimal Chrome DevTools Protocol harness (no puppeteer) for PDFPilot E2E tests.
   Spawns its own headless Chrome with a throw-away profile, then attaches to the first page target. */
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function launch({ port = null, downloadDir = null } = {}) {
  const p = port || (9400 + Math.floor(Math.random() * 500));
  const userDir = path.join(os.tmpdir(), `pp-chrome-${Date.now()}`);
  const dl = downloadDir || path.join(os.tmpdir(), `pp-dl-${Date.now()}`);
  fs.mkdirSync(userDir, { recursive: true });
  fs.mkdirSync(dl, { recursive: true });
  const args = [
    `--remote-debugging-port=${p}`, `--user-data-dir=${userDir}`, '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-component-update', '--disable-features=Translate,msEdgeTranslate',
    '--window-size=1440,1000', '--lang=en-ZA', 'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore', windowsHide: true });
  let version = null;
  for (let i = 0; i < 80 && !version; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${p}/json/version`)).json(); } catch { await sleep(250); }
  }
  if (!version) { try { proc.kill(); } catch {} throw new Error('Chrome did not start on port ' + p); }

  // attach: first try the browser websocket (Target.createTarget + flat session), fall back to the page websocket
  let page = null, browserWs = null;
  try {
    const list = await (await fetch(`http://127.0.0.1:${p}/json/list`)).json();
    const tgt = list.find((t) => t.type === 'page' && t.url === 'about:blank') || list.find((t) => t.type === 'page');
    for (let i = 0; i < 30 && !page; i++) { try { page = await connect(tgt.webSocketDebuggerUrl); } catch { await sleep(200); } }
  } catch { /* try the browser endpoint */ }
  if (!page) {
    const b = await connect(version.webSocketDebuggerUrl);
    browserWs = b;
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
    // wrap a session-scoped sender
    page = {
      send: (method, params = {}) => b.send(method, params, sessionId),
      on: (ev, fn) => b.on(ev, fn), off: (ev, fn) => b.off(ev, fn),
    };
  }

  const consoleLog = [];
  const errors = [];
  page.on('Runtime.consoleAPICalled', (ev) => { consoleLog.push(`[${ev.type}] ` + ev.args.map((a) => a.value ?? a.description ?? a.type).join(' ')); if (ev.type === 'error') errors.push(ev.args.map((a) => a.value ?? a.description ?? '').join(' ')); });
  page.on('Runtime.exceptionThrown', (ev) => { errors.push('EXC: ' + (ev.exceptionDetails.exception?.description || ev.exceptionDetails.text)); });
  page.on('Log.entryAdded', (ev) => { if (ev.entry.level === 'error') errors.push('LOG: ' + ev.entry.text + ' ' + (ev.entry.url || '')); });
  await page.send('Runtime.enable'); await page.send('Page.enable'); await page.send('Log.enable'); await page.send('Network.enable');
  await page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

  async function evalJs(expr, { awaitPromise = true, timeout = 120000 } = {}) {
    const r = await page.send('Runtime.evaluate', { expression: expr, awaitPromise, returnByValue: true, timeout });
    if (r.exceptionDetails) throw new Error('eval error: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n' + expr.slice(0, 300));
    return r.result.value;
  }
  async function waitFor(expr, { timeout = 60000, interval = 150, label = '' } = {}) {
    const t0 = Date.now();
    for (;;) {
      try { const v = await evalJs(expr); if (v) return v; } catch { /* retry */ }
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${label || expr}`);
      await sleep(interval);
    }
  }
  async function goto(url, { settle = 600 } = {}) {
    const loaded = new Promise((resolve) => { const h = () => { page.off('Page.loadEventFired', h); resolve(); }; page.on('Page.loadEventFired', h); });
    await page.send('Page.navigate', { url });
    await Promise.race([loaded, sleep(15000)]);
    await sleep(settle);
  }
  async function shot(file) { const r = await page.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); }
  let setFileSeq = 0;
  async function setFile(sel, files) {
    // tag the element, then use the objectId form of DOM.setFileInputFiles (node ids go stale on re-render)
    const id = 'ppfile' + (++setFileSeq);
    const ok = await evalJs(`(function(n){ if (!n) return false; n.setAttribute('data-pp-file', ${JSON.stringify(id)}); return true; })(document.querySelector(${JSON.stringify(sel)}))`);
    if (!ok) throw new Error('no node for ' + sel);
    const doc = await page.send('DOM.getDocument');
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: `[data-pp-file="${id}"]` });
    if (!nodeId) throw new Error('no node for ' + sel);
    await page.send('DOM.setFileInputFiles', { nodeId, files });
  }
  async function waitDownload(names, timeout = 60000) {
    const t0 = Date.now();
    let lastSize = -1, stableSince = 0;
    for (;;) {
      const all = fs.readdirSync(dl);
      // completed downloads end in the wanted name; in headless/CDP a finished file sometimes lingers as "<name>.crdownload"
      const have = all.filter((f) => !f.endsWith('.crdownload'));
      for (const n of names) if (have.includes(n)) return path.join(dl, n);
      // accept a .crdownload that has stopped growing, renamed to the final name
      const partial = names.map((n) => n + '.crdownload').find((f) => all.includes(f));
      if (partial) {
        const size = fs.statSync(path.join(dl, partial)).size;
        if (size === lastSize && size > 0) { if (!stableSince) stableSince = Date.now(); if (Date.now() - stableSince > 900) { const final = path.join(dl, names[names.indexOf(partial.replace(/\.crdownload$/, ''))]); try { fs.renameSync(path.join(dl, partial), final); return final; } catch { return path.join(dl, partial); } } }
        else { lastSize = size; stableSince = 0; }
      }
      if (Date.now() - t0 > timeout) throw new Error(`download timeout: wanted ${names.join(', ')}; have ${all.join(', ')}; errors: ${errors.slice(-3).join(' | ')}`);
      await sleep(200);
    }
  }
  async function close() {
    try { await page.send('Browser.close'); } catch {}
    try { if (browserWs) await browserWs.send('Browser.close'); } catch {}
    try { proc.kill(); } catch {}
    // last resort: make sure the process we spawned is gone
    try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  }
  return { page, evalJs, waitFor, goto, shot, setFile, waitDownload, consoleLog, errors, dl, close };
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0; const pending = new Map(); const listeners = new Map();
    ws.onopen = () => resolve({
      send(method, params = {}, sessionId = undefined) {
        return new Promise((res, rej) => {
          const i = ++id; pending.set(i, { res, rej });
          const msg = { id: i, method, params };
          if (sessionId) msg.sessionId = sessionId;
          ws.send(JSON.stringify(msg));
        });
      },
      on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
      off(ev, fn) { const a = listeners.get(ev) || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
    });
    ws.onerror = () => reject(new Error('ws error'));
    ws.onclose = () => { for (const { rej } of pending.values()) { try { rej(new Error('ws closed')); } catch {} } pending.clear(); };
    ws.onmessage = (m) => {
      const j = JSON.parse(m.data);
      if (j.id && pending.has(j.id)) { const pr = pending.get(j.id); pending.delete(j.id); if (j.error) pr.rej(new Error(j.error.message)); else pr.res(j.result); }
      else if (j.method) for (const fn of listeners.get(j.method) || []) { try { fn(j.params); } catch (e) { console.error(e); } }
    };
  });
}
