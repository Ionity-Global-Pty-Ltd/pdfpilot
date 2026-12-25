/* PDFPilot core - shared library layer. Everything runs in the browser: no uploads, no accounts. */
import * as pdfjsLib from '/assets/vendor/pdf.min.mjs';

export const PDFLib = globalThis.PDFLib;
export const fontkit = globalThis.fontkit;
globalThis.__pdfpilotVendor = new URL('/assets/vendor/', location.origin).href;

pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdf.worker.min.mjs';
export const pdfjs = pdfjsLib;

/* ---------------------------------------------------------------- helpers */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return e;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const KB = 1024;
export function fmtBytes(n) {
  if (n == null || isNaN(n)) return '—';
  if (n < KB) return `${n} B`;
  if (n < KB * KB) return `${(n / KB).toFixed(1)} KB`;
  if (n < KB * KB * KB) return `${(n / KB / KB).toFixed(2)} MB`;
  return `${(n / KB / KB / KB).toFixed(2)} GB`;
}

export function fmtDate(d = new Date(), opts = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, dd] = d.split('-').map(Number);
    d = new Date(y, m - 1, dd);
  }
  if (!(d instanceof Date) || isNaN(d)) return '';
  return d.toLocaleDateString('en-ZA', opts);
}

let lastDownload = 0;
export function download(blob, filename) {
  // Browsers throttle/ignore downloads fired back-to-back inside one click; space a re-fire a little.
  try {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // revoke later: revoking too early can truncate large downloads in some browsers
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch {
    location.href = URL.createObjectURL(blob);
  }
}

export function baseName(name) {
  return String(name || 'document').replace(/\.[^.]+$/, '') || 'document';
}

export function uid(prefix = 'u') {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export async function zipFiles(entries, name = 'pdfpilot-files.zip') {
  const fflate = await import('/assets/vendor/fflate.js');
  const files = {};
  for (const e of entries) files[e.name] = new Uint8Array(await e.blob.arrayBuffer());
  const data = fflate.zipSync(files, { level: 0 });
  return new Blob([data], { type: 'application/zip' });
}

/* ------------------------------------------------------------ file loading */
export async function loadPdfLib() {
  if (globalThis.PDFLib) return globalThis.PDFLib;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/assets/vendor/pdf-lib.min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load the PDF engine (pdf-lib).'));
    document.head.appendChild(s);
  });
  return globalThis.PDFLib;
}

export async function loadFontkit() {
  if (globalThis.fontkit) return globalThis.fontkit;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/assets/vendor/fontkit.umd.min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load the font engine (fontkit).'));
    document.head.appendChild(s);
  });
  return globalThis.fontkit;
}

/* Fetch bytes from a URL. Tries a CORS fetch first, then falls back to the same-origin proxy. */
export async function fetchUrlBytes(url, onStage) {
  let u;
  try {
    u = new URL(url.trim(), location.href);
  } catch {
    throw new Error('That does not look like a valid link. Paste the full address, starting with https://');
  }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http(s) links are supported.');
  // The page's CSP only allows connections to our own origin, so the same-origin stream proxy is tried first;
  // for same-origin links the direct URL works too (and keeps the proxy out of the loop for local files).
  const sameOrigin = u.origin === location.origin;
  const sources = sameOrigin ? [u.href] : [`/api/proxy?url=${encodeURIComponent(u.href)}`, u.href];
  let lastErr;
  for (const src of sources) {
    try {
      onStage?.('Connecting to the link…');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 50000);
      const res = await fetch(src, { signal: ctrl.signal, credentials: 'omit', redirect: 'follow' });
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = new Error(res.status === 404 ? 'The link returned "not found" (404).' : `The link could not be downloaded (HTTP ${res.status}).`);
        continue;
      }
      const len = Number(res.headers.get('content-length') || 0);
      if (len > 200 * 1024 * 1024) throw new Error('That file is larger than the 200 MB limit.');
      const reader = res.body?.getReader?.();
      if (!reader) return { bytes: new Uint8Array(await res.arrayBuffer()), contentType: res.headers.get('content-type') || '', name: (u.pathname.split('/').pop() || 'download') };
      const chunks = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        if (got > 200 * 1024 * 1024) throw new Error('That file is larger than the 200 MB limit.');
        onStage?.(`Downloading… ${fmtBytes(got)}`);
      }
      const out = new Uint8Array(got);
      let off = 0;
      for (const c of chunks) { out.set(c, off); off += c.length; }
      return { bytes: out, contentType: res.headers.get('content-type') || '', name: u.pathname.split('/').pop() || 'download' };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('The link could not be downloaded.');
}

export async function bytesFromUrl(url) {
  const r = await fetchUrlBytes(url);
  return r.bytes;
}

/* Small global error sink so tool handlers can surface async failures instead of failing silently. */
globalThis.addEventListener?.('error', (ev) => {
  const m = ev?.error?.message || ev?.message || '';
  if (!m) return;
  try {
    const t = document.querySelector('.toasts');
    if (t) {
      const n = document.createElement('div');
      n.className = 'toast error';
      n.textContent = 'Something went wrong: ' + m;
      t.appendChild(n);
      setTimeout(() => n.remove(), 5000);
    }
  } catch { /* ignore */ }
});
globalThis.addEventListener?.('unhandledrejection', (ev) => {
  const m = ev?.reason?.message || ev?.reason || '';
  if (!m) return;
  try {
    const t = document.querySelector('.toasts');
    if (t) {
      const n = document.createElement('div');
      n.className = 'toast error';
      n.textContent = 'Something went wrong: ' + m;
      t.appendChild(n);
      setTimeout(() => n.remove(), 5000);
    }
  } catch { /* ignore */ }
});

/* --------------------------------------------------------------- PDF.js */
export async function openPdfJs(bytes) {
  // pass a fresh copy: PDF.js may transfer the buffer to its worker
  return pdfjs.getDocument({ data: bytes.slice(0), isEvalSupported: false, useSystemFonts: true }).promise;
}

export async function pdfjsPage(doc, n) {
  return doc.getPage(n);
}

/* Quick magic-byte check: is this a PDF? (accepts junk before the header, as PDF readers do) */
export function sniffPdf(bytes) {
  const n = Math.min(bytes.length, 1024);
  for (let i = 0; i < n - 4; i++) {
    if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2D) return true;
  }
  return false;
}

/* Render a PDF.js page to a canvas. scale=1 means 72 dpi. */
export async function renderPageToCanvas(page, scale = 2) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), type, quality);
  });
}

/* Page sizes for pdf-lib: [{w,h}] in points for a PDF document. */
export async function pdfLibPageSizes(doc) {
  const pages = doc.getPages();
  return pages.map((p) => p.getSize());
}

export function pageCountOf(doc) {
  return doc.getPageCount();
}

export function hexToRgb(hex) {
  const h = String(hex || '#000000').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(f.slice(0, 6), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, hex: '#' + f.slice(0, 6) };
}

/* Human-friendly error messages */
export function friendlyError(e) {
  const m = String(e?.message || e || 'Something went wrong.');
  if (/encrypted|password/i.test(m)) return 'This PDF is password protected. Unlock it first (see the planned Unlock PDF tool).';
  if (/Invalid PDF|No PDF header|not a PDF/i.test(m)) return 'That file does not look like a valid PDF, or it is corrupted.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Network error while downloading the link. The site may block downloads; save the file and drop it in instead.';
  return m;
}

/* progress + task-state events (consumed by app.js for GA + toast) */
export function track(event, params = {}) {
  try {
    globalThis.gtag?.('event', event, params);
  } catch { /* ignore */ }
}
