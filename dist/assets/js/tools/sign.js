/* Sign PDF - draw, type or upload a signature and place it on any page. Option one. */
import { el, uid, baseName, fmtDate, track, sleep } from '../core.js';

const FONTS = [
  { id: 'dancing', url: '/assets/fonts/DancingScript-Regular.ttf' },
  { id: 'caveat', url: '/assets/fonts/Caveat-Regular.ttf' },
  { id: 'greatvibes', url: '/assets/fonts/GreatVibes-Regular.ttf' },
];
const fontBytesCache = new Map();

async function fontBytes(f) {
  if (!fontBytesCache.has(f.id)) {
    const r = await fetch(f.url);
    if (!r.ok) throw new Error('The signature font could not be loaded.');
    fontBytesCache.set(f.id, new Uint8Array(await r.arrayBuffer()));
  }
  return fontBytesCache.get(f.id);
}

/* Render typed text into a transparent canvas sized for a signature box. */
async function renderTypedSignature(text, fontId, color) {
  const f = FONTS.find((x) => x.id === fontId) || FONTS[0];
  const bytes = await fontBytes(f);
  const family = 'pilot-' + f.id;
  if (![...document.fonts].some((ff) => ff.family === family)) {
    const face = new FontFace(family, bytes);
    await face.load();
    document.fonts.add(face);
  }
  const W = 1100, H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = color || '#141824';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  let size = 210;
  ctx.font = `${size}px "${family}", cursive`;
  while (ctx.measureText(text || ' ').width > W - 80 && size > 60) {
    size -= 6;
    ctx.font = `${size}px "${family}", cursive`;
  }
  ctx.fillText(text || ' ', W / 2, H / 2 + size * 0.04);
  return canvas;
}

/* Trim transparent borders from a signature canvas into a tight PNG data URL. */
export function trimmedDataUrl(canvas, pad = 8) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { url: canvas.toDataURL('image/png'), w: width, h: height, empty: true };
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);
  const out = document.createElement('canvas');
  out.width = maxX - minX + 1; out.height = maxY - minY + 1;
  out.getContext('2d').drawImage(canvas, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return { url: out.toDataURL('image/png'), w: out.width, h: out.height, empty: false };
}

function dataUrlToBytes(url) {
  const bin = atob(url.split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* The built-in IONITY sign logo (dist/assets/img/ionity-sign-logo.svg): the orbital node mark + IONITY wordmark +
   a "SIGNED" line, drawn onto a transparent canvas at the size it will sit on the page (so it stays crisp). */
let signLogoSvg = null;
async function signLogoCanvas(targetW = 1100, variant = 'full') {
  if (!signLogoSvg) {
    const [r, w] = await Promise.all([
      fetch('/assets/img/ionity-sign-logo.svg'),
      fetch('/assets/img/ionity-wordmark-transparent-light.svg'),
    ]);
    if (!r.ok) throw new Error('The IONITY sign logo could not be loaded.');
    let svgText = await r.text();
    if (w.ok) {
      // the official wordmark (index.ionity.co.za) is its own file; inline its inner markup into the logo template
      const wm = await w.text();
      const inner = wm.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/id="([^"]+)"/g, (m, id) => `id="ionWm-$1"`);
      const inner2 = inner.replace(/url\(#([^)]+)\)/g, (m, id) => `url(#ionWm-${id})`);
      const wmGroup = `<g transform="translate(238 52) scale(0.13914)">${inner2}</g>` +
        '<text x="242" y="190" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="19" letter-spacing="8.5" fill="#5746E3" opacity="0.9">SIGNED</text>' +
        '<path d="M241 214 C 268 197, 304 222, 336 209 S 392 198, 428 211 S 489 222, 521 207 S 560 198, 583 210" stroke="#4C3FE0" stroke-width="6.5" stroke-linecap="round" fill="none"/>' +
        '<path d="M300 234 C 352 252, 448 254, 548 233" stroke="#00B3A4" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.9"/>';
      svgText = svgText.replace('<!--IONITY_WORDMARK-->', wmGroup);
    }
    signLogoSvg = svgText;
  }
  // "mark" variant: crop to the node mark only (0,50 → 180,106 of the 300-tall viewBox)
  const vb = variant === 'mark' ? '0 44 190 190' : '0 0 760 300';
  const vw = variant === 'mark' ? 190 : 760, vh = variant === 'mark' ? 190 : 300;
  const svg = signLogoSvg.replace(/viewBox="[^"]+"[^>]*>/, (m) => `viewBox="${vb}" width="${vw}" height="${vh}">`);
  const img = new Image();
  img.decoding = 'async';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('The IONITY sign logo could not be drawn.'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  const H = Math.round(targetW * vh / vw);
  const canvas = document.createElement('canvas');
  canvas.width = targetW; canvas.height = H;
  canvas.getContext('2d').drawImage(img, 0, 0, targetW, H);
  return canvas;
}

export function createSignTool(ctx) {
  const { file, lib } = ctx;
  const st = {
    pages: 0, sizes: [], current: 1, scale: 1, pageW: 612, pageH: 792,
    sig: null, sigName: '', sigMode: 'draw',
    items: [],           // { id, page, x, y, w, h, sig }
    started: false,
  };

  const root = el('div', { class: 'browser' });
  const preview = el('div', { class: 'preview' });
  const side = el('aside', { class: 'inspector' });
  root.append(preview, side);

  /* ---------------------------------------------------------- text segments (place on a text run) */
  // The page's text layer is kept as { str, x, y, w, h } in CSS px (origin top-left of the page wrap, scaled by the
  // same scale as the canvas) and is rebuilt on every renderPage. A dragged box over the page picks the words it covers.
  let textWords = [];
  let showSegs = false, segDraft = null;
  const segBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Select text' });
  const segBox = el('div', { class: 'seg-box', hidden: true });
  const segHint = el('p', { class: 'hint seg-hint', text: 'Drag over the page to select a line or words of text, then pick what to put there — the signature, "Signed", or a date stamp.' });
  const segOpt = el('select', { class: 'seg-what', 'aria-label': 'What to place on the selected text' },
    el('option', { value: 'sig', text: 'Place the signature here' }),
    el('option', { value: 'signed', text: 'Mark the selection "Signed"' }),
    el('option', { value: 'date', text: 'Stamp today\'s date on it' }),
    el('option', { value: 'signature', text: 'Place the signer\'s name' }));
  let segHover = null;

  async function loadTextLayer(n) {
    textWords = [];
    try {
      const page = await lib.doc.getPage(n);
      const tc = await page.getTextContent();
      textWords = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const t = it.transform || [1, 0, 0, 1, 0, 0];
        const fs = Math.hypot(t[2], t[3]) || it.height || 10;
        const w = (it.width || 0) * st.scale, h = fs * st.scale;
        const x = t[4] * st.scale, y = (st.pageH - t[5] - fs) * st.scale;
        textWords.push({ str: it.str, x, y, w, h });
      }
    } catch { textWords = []; }
    renderSegOverlay();
  }

  /* Build the selectable layer: one chip per text run, so the user can also click a line directly instead of dragging. */
  function renderSegOverlay() {
    segBox.innerHTML = '';
    segBox.hidden = !showSegs;
    if (!showSegs) return;
    segBox.style.width = `${overlay.clientWidth}px`; segBox.style.height = `${overlay.clientHeight}px`;
    // coalesce nearby runs on the same baseline into line boxes (words of one line → one big target)
    const lines = [];
    for (const w of textWords) {
      const line = lines.find((l) => Math.abs(l.y - w.y) < Math.max(3, w.h * 0.35) && w.x >= l.x - 40 && w.x <= l.x + l.w + 60);
      if (line) { line.x = Math.min(line.x, w.x); line.w = Math.max(line.x + line.w, w.x + w.w) - line.x; line.h = Math.max(line.h, w.h); line.y = Math.min(line.y, w.y); line.text += ' ' + w.str; }
      else lines.push({ x: w.x, y: w.y, w: w.w, h: w.h, text: w.str, size: w.h });
    }
    for (const l of lines) {
      const chip = el('button', { type: 'button', class: 'seg-line', title: `Text: "${l.text.trim().slice(0, 60)}" — click to pick this line`, style: { left: `${l.x}px`, top: `${l.y}px`, width: `${l.w}px`, height: `${l.h}px` }, 'aria-label': `Pick line: ${l.text.trim().slice(0, 40)}` });
      chip.addEventListener('click', (e) => { e.stopPropagation(); placeSeg(l); });
      chip.addEventListener('pointerenter', () => { segHover = l; });
      segBox.appendChild(chip);
    }
  }

  /* Put the chosen thing on a text box: centred inside the box, sized to fit it. */
  async function placeSeg(box) {
    const what = segOpt.value;
    const aspect = (sig) => (sig.w && sig.h ? sig.w / sig.h : 2);
    if (what === 'sig') {
      if (!st.sig || st.sig.empty) { ctx.toast('Create a signature first (draw, type, logo or upload), then select the text again.', 'error'); return; }
      const ps = st.sizes[st.current - 1];
      const sigAsp = aspect(st.sig);
      // fit inside the selected box, but never tiny: at least the box height (and never wider than the page)
      let hPts = Math.max(box.h, 10) * (ps.h / overlay.clientHeight) * 1.05;
      let wPts = hPts * sigAsp;
      if (wPts > box.w * (ps.w / overlay.clientWidth) * 1.15) { wPts = box.w * (ps.w / overlay.clientWidth) * 1.15; hPts = wPts / sigAsp; }
      if (wPts > ps.w * 0.9) { wPts = ps.w * 0.9; hPts = wPts / sigAsp; }
      const w = wPts / ps.w, h = hPts / ps.h;
      const cx = (box.x + box.w / 2) / overlay.clientWidth, cy = (box.y + box.h / 2) / overlay.clientHeight;
      const it = { id: uid('s'), page: st.current, x: Math.max(0, Math.min(1 - w, cx - w / 2)), y: Math.max(0, Math.min(1 - h, cy - h / 2)), w, h, sig: st.sig };
      st.items.push(it); drawItems(); renderResult();
      ctx.toast('Signature placed on the selected text.');
      return;
    }
    // text stamps: "Signed", a date, or the signer's name — placed to the right of the selected line (after the text,
    // on the same baseline, there is room) so the original lettering stays readable; centred on the box if it does not fit.
    const ps = st.sizes[st.current - 1];
    const txt = what === 'signed' ? 'Signed' : what === 'date' ? fmtDate(new Date(), { day: '2-digit', month: 'short', year: 'numeric' }) : (st.sigName || 'signer');
    const pxPerPt = overlay.clientHeight / ps.h;
    const fsPts = Math.max(8, Math.min(18, (box.size || box.h) * 0.82 / pxPerPt));
    // measure the real text width with a canvas so the box is right
    const mc = document.createElement('canvas').getContext('2d');
    mc.font = `600 ${fsPts * 4}px Arial, Helvetica, sans-serif`;
    const wPx = mc.measureText(txt).width / 4 * pxPerPt;
    const hPx = fsPts * 1.2 * pxPerPt;
    const gap = fsPts * 0.55 * pxPerPt;
    let xPx = box.x + box.w + gap, yPx = box.y + box.h - hPx + (box.h - hPx) / 2;
    if (xPx + wPx > overlay.clientWidth - 8) { xPx = box.x + (box.w - wPx) / 2; }                    // no room beside: centre on the line
    if (xPx < 4) xPx = 4;
    if (yPx < 0) yPx = box.y;
    const w = wPx / overlay.clientWidth, h = hPx / overlay.clientHeight;
    const it = { id: uid('s'), page: st.current, x: xPx / overlay.clientWidth, y: yPx / overlay.clientHeight, w, h, text: txt, fontSize: fsPts, sig: { url: textStampUrl(txt, fsPts, 1), w: 1000, h: Math.round(1000 * hPx / wPx), empty: false, text: true } };
    st.items.push(it); drawItems(); renderResult();
    ctx.toast(`"${txt}" placed on the selected text.`);
  }

  /* A text stamp drawn as a transparent PNG so it previews on the page and embeds in the PDF like any other item. */
  function textStampUrl(text, size) {
    const c = document.createElement('canvas');
    const px = Math.round(size * 6);
    c.height = Math.round(px * 1.2);
    let x = c.getContext('2d');
    x.font = `600 ${px}px Arial, Helvetica, sans-serif`;
    c.width = Math.max(10, Math.ceil(x.measureText(text).width) + 2);
    x = c.getContext('2d');
    x.font = `600 ${px}px Arial, Helvetica, sans-serif`;
    x.fillStyle = '#5746e3'; x.textBaseline = 'middle';
    x.fillText(text, 1, c.height / 2 + px * 0.04);
    return c.toDataURL('image/png');
  }

  function segListeners() {
    overlay.addEventListener('pointerdown', (e) => {
      if (!showSegs || e.target.closest('.seg-line')) return;
      // a drag on the page in Select text mode draws a selection box (the normal click-to-place is off while it's on)
      e.preventDefault(); e.stopPropagation();
      const r = overlay.getBoundingClientRect();
      const sx = Math.max(0, Math.min(r.width, e.clientX - r.left)), sy = Math.max(0, Math.min(r.height, e.clientY - r.top));
      segDraft = { x: sx, y: sy, w: 0, h: 0 };
      let box = null;
      const move = (ev) => {
        const x = Math.max(0, Math.min(r.width, ev.clientX - r.left)), y = Math.max(0, Math.min(r.height, ev.clientY - r.top));
        segDraft = { x: Math.min(sx, x), y: Math.min(sy, y), w: Math.abs(x - sx), h: Math.abs(y - sy) };
        if (!box) { box = el('div', { class: 'seg-drag' }); segBox.appendChild(box); }
        Object.assign(box.style, { left: `${segDraft.x}px`, top: `${segDraft.y}px`, width: `${segDraft.w}px`, height: `${segDraft.h}px` });
      };
      const up = () => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        box?.remove();
        const d = segDraft; segDraft = null;
        if (!d || d.w * d.h < 40) { ctx.toast('Drag over a line or a few words of text to select them.'); return; }
        // words touched by the box
        const hit = textWords.filter((w) => w.x + w.w > d.x && w.x < d.x + d.w && w.y + w.h > d.y && w.y < d.y + d.h);
        let box2 = d;
        if (hit.length) {
          const x0 = Math.min(...hit.map((w) => w.x)), y0 = Math.min(...hit.map((w) => w.y));
          const x1 = Math.max(...hit.map((w) => w.x + w.w)), y1 = Math.max(...hit.map((w) => w.y + w.h));
          box2 = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, size: Math.max(...hit.map((w) => w.h)) };
          const sel = el('div', { class: 'seg-drag kept' }); Object.assign(sel.style, { left: `${box2.x}px`, top: `${box2.y}px`, width: `${box2.w}px`, height: `${box2.h}px` });
          segBox.appendChild(sel);
          setTimeout(() => sel.classList.add('fade'), 900);
          placeSeg(box2);
        } else {
          ctx.toast('No text found there — try dragging over a line of text, or click a highlighted line.');
        }
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }, true);
  }

  /* ---------------------------------------------------------- preview */
  let canvasWrap, canvas, overlay;
  function buildPreview() {
    canvas = el('canvas', { class: 'page-canvas' });
    overlay = el('div', { class: 'sig-layer' });
    segBox.hidden = true;
    canvasWrap = el('div', { class: 'page-wrap' }, canvas, overlay, segBox);
    preview.innerHTML = '';
    preview.append(canvasWrap);
  }

  let pageToken = 0;
  async function renderPage(n) {
    const token = ++pageToken;
    st.current = n;
    let page;
    try { page = await lib.doc.getPage(n); } catch (e) { return; }
    if (token !== pageToken) return;
    const base = page.getViewport({ scale: 1 });
    st.pageW = base.width; st.pageH = base.height;
    // when the preview is not laid out yet (0 px), fall back to a readable 1.4x page; the ResizeObserver refits afterwards
    const cw = preview.clientWidth, ch = preview.clientHeight;
    const scale = cw > 0 && ch > 0 ? Math.min(Math.max(280, cw - 56) / base.width, Math.max(280, ch - 86) / base.height, 2.2) : Math.min(1.4, Math.max(0.5, 760 / base.width));
    st.scale = scale;
    const vp = page.getViewport({ scale });
    const W = Math.floor(vp.width), H = Math.floor(vp.height);
    // keep the old image on screen until the new one is ready (no flash, no zero-size frame)
    const next = document.createElement('canvas');
    next.width = W; next.height = H;
    const c = next.getContext('2d', { alpha: false });
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    try { await page.render({ canvasContext: c, viewport: vp }).promise; } catch (e) { return; }
    if (token !== pageToken) return;
    const cur = canvasWrap.querySelector('canvas');
    cur.width = W; cur.height = H;
    cur.style.width = `${W}px`; cur.style.height = `${H}px`;
    cur.getContext('2d', { alpha: false }).drawImage(next, 0, 0);
    Object.assign(canvasWrap.style, { width: `${W}px`, height: `${H}px` });
    Object.assign(overlay.style, { width: `${W}px`, height: `${H}px` });
    drawItems();
    loadTextLayer(n);
    renderResult();
    pagerLabel.textContent = `Page ${st.current} of ${st.pages}`;
    const pb = pager.querySelector('.prev'), nb = pager.querySelector('.next');
    if (pb) pb.disabled = st.current <= 1;
    if (nb) nb.disabled = st.current >= st.pages;
  }

  function drawItems() {
    overlay.innerHTML = '';
    for (const it of st.items.filter((i) => i.page === st.current)) {
      const node = el('div', { class: 'sig-item', dataset: { id: it.id },
        style: { left: `${it.x * 100}%`, top: `${it.y * 100}%`, width: `${it.w * 100}%`, height: `${it.h * 100}%` } });
      if (it.sig?.url) node.append(el('img', { src: it.sig.url, alt: 'Signature', draggable: 'false' }));
      node.append(
        el('span', { class: 'sig-handle sig-h-nw' }), el('span', { class: 'sig-handle sig-h-ne' }),
        el('span', { class: 'sig-handle sig-h-sw' }), el('span', { class: 'sig-handle sig-h-se' }),
        el('button', { class: 'sig-del', type: 'button', title: 'Remove signature', 'aria-label': 'Remove signature', text: '×' }),
      );
      overlay.appendChild(node);
    }
  }

  function dragHandler(e, id, mode) {
    const it = st.items.find((i) => i.id === id);
    if (!it) return;
    e.preventDefault();
    showSegs = false; segBox.hidden = true; segBtn.classList.remove('active'); segBtn.textContent = 'Select text';
    const rect = overlay.getBoundingClientRect();
    const pageSize = st.sizes[it.page - 1];
    const aspect = it.sig?.w && it.sig?.h ? it.sig.w / it.sig.h : (it.w * pageSize.w) / (it.h * pageSize.h);
    const sx = e.clientX, sy = e.clientY;
    const o = { x: it.x, y: it.y, w: it.w, h: it.h, mr: 1 - it.x - it.w, mb: 1 - it.y - it.h };
    const move = (ev) => {
      const dx = (ev.clientX - sx) / rect.width;
      const dy = (ev.clientY - sy) / rect.height;
      if (mode === 'move') {
        it.x = Math.min(1 - it.w, Math.max(0, o.x + dx));
        it.y = Math.min(1 - it.h, Math.max(0, o.y + dy));
      } else if (mode === 'se') {
        // keep aspect ratio: width in page units drives pixel width
        let wpx = o.w * rect.width + (ev.clientX - sx);
        wpx = Math.max(40, wpx);
        const hpx = wpx / aspect;
        it.w = wpx / rect.width; it.h = hpx / rect.height;
        it.h = Math.min(it.h, 1 - it.y);
        it.w = Math.min(it.w, 1 - it.x);
      } else {
        const sxSign = mode.includes('w') ? -1 : 1;
        const sySign = mode.includes('n') ? -1 : 1;
        if (sxSign > 0) { // growing to the right
          let wpx = o.w * rect.width + dx * rect.width;
          let hpx = Math.abs(wpx) / aspect;
          it.w = Math.max(0.03, wpx / rect.width); it.h = hpx / rect.height;
          it.x = o.x; it.y = mode.includes('n') ? Math.max(0, o.y + (o.h - it.h)) : o.y;
        } else { // growing to the left
          let wpx = o.w * rect.width - dx * rect.width;
          let hpx = Math.abs(wpx) / aspect;
          const w = Math.max(0.03, wpx / rect.width);
          const h = hpx / rect.height;
          it.w = w; it.h = h;
          it.x = Math.max(0, o.x + o.w - w);
          it.y = mode.includes('n') ? Math.max(0, o.y + o.h - h) : o.y;
        }
        it.w = Math.min(it.w, 1); it.h = Math.min(it.h, 1);
        it.x = Math.max(0, Math.min(1 - it.w, it.x));
        it.y = Math.max(0, Math.min(1 - it.h, it.y));
      }
      drawItems();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      renderResult();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  /* ---------------------------------------------------------- pager */
  const pagerLabel = el('span', { class: 'pager-label' });
  const pager = el('div', { class: 'pager' });
  function updatePager() {
    pagerLabel.textContent = `Page ${st.current} of ${st.pages}`;
    pager.querySelector('.prev').disabled = st.current <= 1;
    pager.querySelector('.next').disabled = st.current >= st.pages;
  }

  const resultBox = el('div', { class: 'result' });
  function setSig(sig, name, mode) {
    st.sig = sig; st.sigName = name; st.sigMode = mode;
    renderResult();
  }
  function renderResult() {
    resultBox.innerHTML = '';
    if (st.items.length) {
      const onPage = st.items.filter((i) => i.page === st.current).length;
      resultBox.append(el('div', { class: 'result-ok', html: `✓ ${st.items.length} signature${st.items.length > 1 ? 's' : ''} placed${onPage ? ` (${onPage} on this page)` : ''}. Drag to move, corners to resize.` }));
    } else {
      resultBox.append(el('div', { class: 'result-idle', text: st.sig && !st.sig.empty ? 'Click on the page where the signature should go.' : 'Draw, type or upload a signature above.' }));
    }
  }

  async function sign() {
    if (!st.items.length || st.items.some((i) => !i.sig || i.sig.empty)) { ctx.toast('Create a signature, then click the page to place it.'); return; }
    ctx.setBusy(true, 'Signing your document…');
    try {
      const { PDFDocument, StandardFonts, rgb } = await ctx.loadPdfLib();
      const out = await PDFDocument.load(file.bytes);
      const pages = out.getPages();
      const stampFont = await out.embedFont(StandardFonts.Helvetica);
      const stampSize = 6.5, stampColor = rgb(0.45, 0.48, 0.56);
      const embedded = new Map();
      const signedPages = new Set();
      const now = new Date();
      const stampText = `Digitally signed by ${st.sigName || 'signer'} · ${fmtDate(now, { day: '2-digit', month: 'short', year: 'numeric' })} ${now.toTimeString().slice(0, 8)} SAST · pdf.ionity.co.za`;

      for (const it of st.items) {
        const page = pages[it.page - 1];
        if (!page) continue;
        const { width: pw, height: ph } = page.getSize();
        let png = embedded.get(it.sig.url);
        if (!png) { png = await out.embedPng(dataUrlToBytes(it.sig.url)); embedded.set(it.sig.url, png); }
        const w = it.w * pw, h = it.h * ph;
        const x = it.x * pw, y = ph - (it.y + it.h) * ph;
        page.drawImage(png, { x, y, width: w, height: h });
        let sw = stampFont.widthOfTextAtSize(stampText, stampSize);
        const sx = Math.min(Math.max(10, x), Math.max(10, pw - sw - 10));
        const sy = Math.max(7, y - 9);
        page.drawText(stampText, { x: sx, y: sy, size: stampSize, font: stampFont, color: stampColor });
        signedPages.add(it.page);
      }
      out.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
      out.setModificationDate(now);
      const bytes = await out.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      ctx.setDone({
        blob, name: `${baseName(file.name)}-signed.pdf`,
        meta: `${st.items.length} signature${st.items.length > 1 ? 's' : ''} on page${signedPages.size > 1 ? 's' : ''} ${[...signedPages].join(', ')} · ${(bytes.length / 1024).toFixed(0)} KB`,
        actions: [{ label: 'Sign another copy', ghost: true, handler: () => ctx.setStage('work') }],
      });
      ctx.toast('Signed. Your download is ready.');
      track('sign_pdf_complete', { pages: signedPages.size, signatures: st.items.length });
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally {
      ctx.setBusy(false);
    }
  }

  /* ---------------------------------------------------------- signature input modes */
  function buildSigPad(container) {
    const pad = el('canvas', { class: 'sigpad', width: '900', height: '280' });
    const pctx = pad.getContext('2d');
    let drawing = false, hasInk = false, last = null;
    pctx.lineCap = 'round'; pctx.lineJoin = 'round'; pctx.strokeStyle = '#141824'; pctx.lineWidth = 7;
    const pos = (e) => {
      const r = pad.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) };
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      drawing = true; hasInk = true; last = pos(e);
      try { pad.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      pctx.beginPath(); pctx.moveTo(last.x, last.y); pctx.lineTo(last.x + 0.01, last.y + 0.01); pctx.stroke();
    });
    pad.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pos(e);
      pctx.beginPath(); pctx.moveTo(last.x, last.y); pctx.lineTo(p.x, p.y); pctx.stroke();
      last = p;
    });
    const end = () => {
      if (!drawing) return;
      drawing = false;
      if (hasInk) {
        const t = trimmedDataUrl(pad);
        setSig({ url: t.url, w: t.w, h: t.h, empty: t.empty }, st.sigName || 'signer', 'draw');
      }
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
    const clear = el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Clear' });
    clear.addEventListener('click', () => {
      pctx.clearRect(0, 0, pad.width, pad.height);
      hasInk = false;
      if (st.sigMode === 'draw') setSig(null, st.sigName, 'draw');
    });
    container.append(el('div', { class: 'sigpad-wrap' }, pad),
      el('div', { class: 'row between center' }, el('span', { class: 'hint', text: 'Sign with your mouse, finger or stylus' }), clear));
  }

  function buildTyped(container) {
    const nameInp = el('input', { type: 'text', placeholder: 'Type your name', autocomplete: 'name', maxlength: '48' });
    const fontSel = el('select', {});
    for (const f of FONTS) fontSel.append(el('option', { value: f.id, text: { dancing: 'Dancing Script', caveat: 'Caveat', greatvibes: 'Great Vibes' }[f.id] }));
    const inkInp = el('input', { type: 'color', value: '#141824', title: 'Ink colour' });
    const prev = el('div', { class: 'typed-preview' }, el('span', { class: 'muted', text: 'Your signature appears here' }));
    let t = null;
    const refresh = () => {
      const text = nameInp.value.trim();
      st.sigName = text || st.sigName;
      clearTimeout(t);
      t = setTimeout(async () => {
        if (!text) { prev.innerHTML = ''; prev.append(el('span', { class: 'muted', text: 'Your signature appears here' })); setSig(null, '', 'typed'); return; }
        try {
          const c = await renderTypedSignature(text, fontSel.value, inkInp.value);
          const tr = trimmedDataUrl(c);
          prev.innerHTML = '';
          prev.append(el('img', { src: tr.url, alt: `Signature of ${text}` }));
          setSig({ url: tr.url, w: tr.w, h: tr.h, empty: tr.empty }, text, 'typed');
        } catch (e) { ctx.toast(e.message, 'error'); }
      }, 130);
    };
    nameInp.addEventListener('input', refresh);
    fontSel.addEventListener('change', refresh);
    inkInp.addEventListener('input', refresh);
    container.append(
      el('div', { class: 'field' }, el('label', { text: 'Name' }), nameInp),
      el('div', { class: 'field-row' },
        el('div', { class: 'field grow' }, el('label', { text: 'Handwriting style' }), fontSel),
        el('div', { class: 'field' }, el('label', { text: 'Ink' }), inkInp)),
      prev);
  }

  /* The built-in IONITY sign logo as a one-click signature: no drawing or upload needed.
     Two variants: the full lockup (node mark + IONITY wordmark + SIGNED) or the compact node mark only. */
  function buildLogo(container) {
    let variant = st.logoVariant || 'full';
    const prev = el('div', { class: 'typed-preview logo-prev' }, el('span', { class: 'muted', text: 'Loading the IONITY sign logo…' }));
    const pick = el('div', { class: 'seg logo-variant' });
    for (const [k, l] of [['full', 'Full lockup'], ['mark', 'Node mark only']]) {
      const b = el('button', { type: 'button', class: variant === k ? 'active' : '', text: l, dataset: { v: k } });
      b.addEventListener('click', () => {
        variant = k; st.logoVariant = k;
        pick.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.v === k));
        load();
      });
      pick.append(b);
    }
    const note = el('p', { class: 'hint', text: variant === 'full'
      ? 'The official IONITY sign logo: the orbital node mark, the IONITY wordmark and a "SIGNED" line — placed like any other signature. Works on every page, no ink needed.'
      : 'The official IONITY orbital node mark on its own — small and clean, ideal for a signature line or a stamp.' });
    container.append(pick, prev, note);
    const load = () => {
      prev.innerHTML = ''; prev.append(el('span', { class: 'muted', text: 'Loading the IONITY sign logo…' }));
      signLogoCanvas(variant === 'mark' ? 700 : 1100, variant).then((c) => {
        const tr = trimmedDataUrl(c, 6);
        prev.innerHTML = '';
        prev.append(el('img', { src: tr.url, alt: variant === 'mark' ? 'IONITY node mark' : 'IONITY signed logo', style: { maxHeight: variant === 'mark' ? '90px' : '110px' } }));
        setSig({ url: tr.url, w: tr.w, h: tr.h, empty: tr.empty, logo: true }, st.sigName || 'IONITY', 'logo');
      }).catch((e) => { prev.innerHTML = ''; prev.append(el('span', { class: 'muted', text: e.message })); });
    };
    load();
    return prev;
  }

  function buildUpload(container) {
    const inp = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', hidden: true });
    const drop = el('button', { class: 'dropzone dropzone-sm', type: 'button' },
      el('span', { class: 'dz-ic', html: '⬆' }),
      el('strong', { text: 'Drop a signature image here' }),
      el('span', { class: 'dz-sub', text: 'or click to choose · PNG, JPG or WebP · transparent PNG works best' }));
    const prev = el('div', { class: 'typed-preview' }, el('span', { class: 'muted', text: 'Signature preview' }));
    drop.addEventListener('click', () => inp.click());
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });
    inp.addEventListener('change', () => inp.files[0] && handleFile(inp.files[0]));

    function handleFile(f) {
      if (!f.type.startsWith('image/')) { ctx.toast('Please choose an image file.', 'error'); return; }
      const img = new Image();
      img.onload = () => {
        const W = Math.min(1200, img.naturalWidth), H = Math.round(W * (img.naturalHeight / img.naturalWidth));
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, c.width, c.height);
        // ink on white paper: make near-white pixels transparent so the page shows through
        const id = x.getImageData(0, 0, c.width, c.height);
        const px = id.data;
        for (let i = 0; i < px.length; i += 4) {
          const r = px[i], g = px[i + 1], b = px[i + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const neutral = Math.abs(r - g) < 18 && Math.abs(g - b) < 18;
          if (neutral && lum > 238) px[i + 3] = 0;
          else if (neutral && lum > 190) px[i + 3] = Math.round(px[i + 3] * ((238 - lum) / 48));
        }
        x.putImageData(id, 0, 0);
        const tr = trimmedDataUrl(c);
        prev.innerHTML = '';
        prev.append(el('img', { src: tr.url, alt: 'Signature preview' }));
        const isPhotoLike = !/transparent|\.png$/i.test(f.name) && c.width > 900 && c.height > 500 && tr.w / tr.h < 1.6 && tr.w / tr.h > 0.4;
        if (isPhotoLike) ctx.toast('Tip: crop the image tightly around your signature for the best result.');
        setSig({ url: tr.url, w: tr.w, h: tr.h, empty: tr.empty }, st.sigName || 'signer', 'upload');
      };
      img.onerror = () => ctx.toast('That image could not be read.', 'error');
      img.src = URL.createObjectURL(f);
    }
    container.append(drop, inp, prev);
  }

  function buildSide() {
    side.innerHTML = '';
    side.append(el('div', { class: 'insp-h', text: '1 · Make your signature' }));
    const pane = el('div', { class: 'sig-pane' });
    const tabs = el('div', { class: 'seg' },
      ...[['draw', 'Draw'], ['type', 'Type'], ['logo', 'Logo'], ['upload', 'Upload']].map(([k, l]) => {
        const b = el('button', { type: 'button', class: st.sigMode === k ? 'active' : '', text: l, dataset: { mode: k } });
        b.addEventListener('click', () => {
          st.sigMode = k;
          tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.mode === k));
          paintPane();
        });
        return b;
      }));
    function paintPane() {
      pane.innerHTML = '';
      if (st.sigMode === 'draw') buildSigPad(pane);
      else if (st.sigMode === 'type') buildTyped(pane);
      else if (st.sigMode === 'logo') buildLogo(pane);
      else buildUpload(pane);
    }
    const sigNameInp = el('input', { type: 'text', placeholder: 'e.g. Thandi Mokoena', value: st.sigName || '', maxlength: '48', id: 'signer-name' });
    sigNameInp.addEventListener('input', () => { st.sigName = sigNameInp.value.trim(); });
    side.append(tabs, pane,
      el('div', { class: 'field' }, el('label', { for: 'signer-name', text: 'Signer name (printed as a small stamp under the signature)' }), sigNameInp));

    side.append(el('div', { class: 'insp-h', text: '2 · Place it on the page' }));
    const prevBtn = el('button', { class: 'btn btn-ghost btn-sm prev', type: 'button', text: '← Prev' });
    const nextBtn = el('button', { class: 'btn btn-ghost btn-sm next', type: 'button', text: 'Next →' });
    prevBtn.addEventListener('click', () => st.current > 1 && renderPage(st.current - 1));
    nextBtn.addEventListener('click', () => st.current < st.pages && renderPage(st.current + 1));
    pager.append(prevBtn, pagerLabel, nextBtn);
    // select text on the page: toggle the text-segment layer on, then click a highlighted line or drag over words
    segBtn.classList.toggle('active', showSegs);
    segBtn.addEventListener('click', () => {
      showSegs = !showSegs;
      segBtn.classList.toggle('active', showSegs);
      segBtn.textContent = showSegs ? 'Selecting text ✓' : 'Select text';
      segBox.hidden = !showSegs;
      renderSegOverlay();
      ctx.toast(showSegs ? 'Select text mode: click a highlighted line or drag over words on the page.' : 'Select text mode off. Click the page to place the signature.');
    });
    side.append(pager, el('div', { class: 'seg-row' }, segBtn, segOpt), segHint, el('p', { class: 'hint', text: 'Click anywhere on the page to drop your signature. Drag it to move; pull a corner to resize.' }), resultBox);

    side.append(el('div', { class: 'insp-h', text: '3 · Download' }));
    const signBtn = el('button', { class: 'btn btn-primary btn-block', type: 'button' }, 'Sign & download');
    signBtn.addEventListener('click', sign);
    side.append(signBtn,
      el('p', { class: 'fine', text: 'Adds your signature image plus a small "digitally signed by …" stamp. It is a visual-signature confirmation, not a certificate-based audited e-signature.' }));
    renderResult();
    paintPane();
  }

  function bindOverlay() {
    segListeners();
    overlay.addEventListener('pointerdown', (e) => {
      if (showSegs) return;   // Select text mode owns drags on the page (the capture listener above draws the selection)
      const del = e.target.closest('.sig-del');
      if (del) {
        const id = del.parentElement.dataset.id;
        st.items = st.items.filter((i) => i.id !== id);
        drawItems(); renderResult();
        e.stopPropagation();
        return;
      }
      const existing = e.target.closest('.sig-item');
      if (existing) {
        const id = existing.dataset.id;
        const h = e.target.closest('.sig-handle');
        dragHandler(e, id, h ? h.className.split('sig-h-')[1] : 'move');
        return;
      }
      if (!st.sig || st.sig.empty) { ctx.toast('Create or upload your signature first, then click the page to place it.'); return; }
      const rect = overlay.getBoundingClientRect();
      const pageSize = st.sizes[st.current - 1];
      const aspect = st.sig.w / st.sig.h;
      // default signature width = 34% of page width
      let wPts = 0.34 * pageSize.w;
      let hPts = wPts / aspect;
      if (hPts > 0.2 * pageSize.h) { hPts = 0.2 * pageSize.h; wPts = hPts * aspect; }
      const w = wPts / pageSize.w, h = hPts / pageSize.h;
      let x = (e.clientX - rect.left) / rect.width - w / 2;
      let y = (e.clientY - rect.top) / rect.height - h / 2;
      x = Math.min(1 - w, Math.max(0, x)); y = Math.min(1 - h, Math.max(0, y));
      const it = { id: uid('s'), page: st.current, x, y, w, h, sig: st.sig };
      st.items.push(it);
      drawItems(); renderResult();
    });
  }

  let ro = null, lastW = 0, lastH = 0;
  async function start() {
    try {
      const doc = ctx.doc || (ctx.loadPdf ? await ctx.loadPdf() : null);
      st.pages = doc.numPages;
      st.sizes = await ctx.pageSizes();
      buildPreview();
      buildSide();
      bindOverlay();
      // renderPage() draws into a detached canvas (no layout needed), so the root can be attached after the first page exists
      await renderPage(1);
      ctx.setStage('work');           // root was outside the document: renderStage attaches it (keeps the rendered canvas)
      track('sign_pdf_open', { pages: st.pages });
      const fitScale = () => {
        const p0 = st.sizes[st.current - 1];
        const availW = Math.max(280, preview.clientWidth - 56), availH = Math.max(280, preview.clientHeight - 86);
        return Math.min(availW / p0.w, availH / p0.h, 2.2);
      };
      lastW = preview.clientWidth; lastH = preview.clientHeight;
      if (preview.clientWidth > 0 && Math.abs(fitScale() - st.scale) / st.scale > 0.06) { await renderPage(1); lastW = preview.clientWidth; lastH = preview.clientHeight; }
      let t = null;
      ro = new ResizeObserver(() => {
        // only re-render when the preview box really changed size (not on every child mutation)
        const w = preview.clientWidth, h = preview.clientHeight;
        if (w === 0 || h === 0 || (w === lastW && h === lastH)) return;
        lastW = w; lastH = h;
        clearTimeout(t);
        t = setTimeout(() => { if (st.started && root.isConnected && preview.clientWidth > 0) renderPage(st.current).catch(() => {}); }, 220);
      });
      ro.observe(preview);
      st.started = true;
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    }
  }

  return { root, start, dispose: () => { ro?.disconnect(); } };
}
