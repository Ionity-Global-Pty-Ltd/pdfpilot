/* Images to PDF - JPG, PNG (transparency kept), WebP, AVIF and HEIC, up to 50 files. */
import { el, baseName, track, zipFiles, fmtBytes } from '../core.js';

export const IMAGE_MAX = 50;
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif';

function sniff(bytes, name = '') {
  const b = bytes;
  const ext = (name.split('.').pop() || '').toLowerCase();
  const ascii = (o, n) => String.fromCharCode(...b.slice(o, o + n));
  if (b.length > 8 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return 'png';
  if (b.length > 3 && b[0] === 0xFF && b[1] === 0xD8) return 'jpeg';
  if (b.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (b.length > 12 && ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4).toLowerCase();
    if (brand.startsWith('avif') || brand.startsWith('avis')) return 'avif';
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1', 'heif'].includes(brand)) return 'heic';
  }
  if (ext === 'heic' || ext === 'heif') return 'heic';
  if (ext === 'avif') return 'avif';
  if (ext === 'webp') return 'webp';
  if (ext === 'png') return 'png';
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  return '';
}

export function isImageFile(f) {
  return /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(f.name) || /^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(f.type || '');
}

/* Decode any supported raster into an ImageBitmap-like { width, height, draw(ctx,x,y,w,h) }. */
let modWebp, modAvif;
async function decodeWebp(bytes) {
  modWebp ||= await import('/assets/vendor/webp/webp_dec.js');
  const factory = modWebp.default;
  const inst = await factory({ noInitialRun: true, locateFile: (p) => globalThis.__pdfpilotVendor + 'webp/' + p });
  const r = inst.decode(new Uint8Array(bytes));
  if (!r) throw new Error('WebP decode failed');
  const data = r.data instanceof Uint8ClampedArray ? r.data : new Uint8ClampedArray(r.data.buffer || r.data, r.data.byteOffset || 0, r.width * r.height * 4);
  return new ImageData(data, r.width, r.height);
}
async function decodeAvif(bytes) {
  modAvif ||= await import('/assets/vendor/avif/avif_dec.js');
  const factory = modAvif.default;
  const inst = await factory({ noInitialRun: true, locateFile: (p) => globalThis.__pdfpilotVendor + 'avif/' + p });
  const r = inst.decode(new Uint8Array(bytes), 8);
  if (!r) throw new Error('AVIF decode failed');
  const data = r.data instanceof Uint8ClampedArray ? r.data : new Uint8ClampedArray(r.data.buffer || r.data, r.data.byteOffset || 0, r.width * r.height * 4);
  return new ImageData(data, r.width, r.height);
}
let heic2any;
async function decodeHeic(bytes, mime) {
  if (!heic2any) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/assets/vendor/heic2any.min.js';
      s.onload = () => { heic2any = globalThis.heic2any; resolve(); };
      s.onerror = () => reject(new Error('The HEIC decoder could not be loaded.'));
      document.head.appendChild(s);
    });
  }
  const blob = await heic2any({ blob: new Blob([bytes], { type: mime || 'image/heic' }), toType: 'image/png' });
  const b = Array.isArray(blob) ? blob[0] : blob;
  return loadBitmap(b);
}
async function loadBitmap(blob) {
  if (globalThis.createImageBitmap) {
    try { return await createImageBitmap(blob); } catch { /* fall back to <img> */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { resolve({ width: img.naturalWidth, height: img.naturalHeight, close() {}, _img: img, _url: url }); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image could not be decoded')); };
    img.src = url;
  });
}

export async function decodeImage(bytes, name = '') {
  const kind = sniff(bytes, name);
  const mime = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic' }[kind] || 'application/octet-stream';
  const blob = new Blob([bytes], { type: mime });
  try {
    const bmp = await loadBitmap(blob);
    if (bmp.width && bmp.height) return { kind, width: bmp.width, height: bmp.height, source: bmp, hasAlpha: kind === 'png' || kind === 'webp' || kind === 'avif' || kind === 'heic' };
  } catch { /* native decoder not available: try the bundled codecs */ }
  if (kind === 'webp') {
    const id = await decodeWebp(bytes);
    return { kind, width: id.width, height: id.height, imageData: id, hasAlpha: true };
  }
  if (kind === 'avif') {
    const id = await decodeAvif(bytes);
    return { kind, width: id.width, height: id.height, imageData: id, hasAlpha: true };
  }
  if (kind === 'heic') {
    const bmp = await decodeHeic(bytes, mime);
    return { kind, width: bmp.width, height: bmp.height, source: bmp, hasAlpha: false };
  }
  throw new Error(kind ? `This ${kind.toUpperCase()} image could not be decoded.` : 'That file is not a supported image (JPG, PNG, WebP, AVIF or HEIC).');
}

/* Flatten transparency onto white. */
function flattenToWhite(bitmap) {
  const c = document.createElement('canvas');
  c.width = bitmap.width; c.height = bitmap.height;
  const x = c.getContext('2d', { alpha: false });
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bitmap, 0, 0);
  return c;
}

/* Place an image on a canvas at a given page size (points), honouring fit mode. */
function layout(pageW, pageH, imgW, imgH, opts, doc) {
  const { fit = 'fit', orientation = 'auto', margin = 24, bg = '#ffffff', pageSize = 'a4' } = opts;
  if (orientation === 'auto') { if (imgW > imgH) [pageW, pageH] = [Math.max(pageW, pageH), Math.min(pageW, pageH)]; }
  else if (orientation === 'landscape') [pageW, pageH] = [Math.max(pageW, pageH), Math.min(pageW, pageH)];
  else if (orientation === 'portrait') [pageW, pageH] = [Math.min(pageW, pageH), Math.max(pageW, pageH)];
  if (pageSize === 'image') { return { pageW: imgW * 0.75, pageH: imgH * 0.75, x: 0, y: 0, w: imgW * 0.75, h: imgH * 0.75, m: 0 }; }
  const m = Math.min(margin, Math.min(pageW, pageH) / 6);
  const aw = pageW - 2 * m, ah = pageH - 2 * m;
  if (fit === 'fill') return { pageW, pageH, x: 0, y: 0, w: pageW, h: pageH, m: 0 };
  const s = Math.min(aw / imgW, ah / imgH);
  const w = imgW * s, h = imgH * s;
  return { pageW, pageH, x: (pageW - w) / 2, y: (pageH - h) / 2, w, h, m };
}

const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792], fit: null };

export function createImagesTool(ctx) {
  const st = { items: [], opts: { pageSize: 'a4', fit: 'fit', orientation: 'auto', margin: 24, bg: '#ffffff', combine: true, format: 'auto', quality: 0.86 }, busy: false, last: null };
  const root = el('div', { class: 'stack' });
  const head = el('div', { class: 'tool-head' }, el('h2', { text: 'Images to PDF' }), el('p', { class: 'lead', text: 'Convert JPG, PNG, WebP, AVIF and HEIC into one PDF or one PDF per image. Up to 50 files at a time; PNG transparency is kept where the format allows.' }));
  const drop = el('div', { class: 'dropzone', tabindex: '0', role: 'button' }, el('span', { class: 'dz-ic', html: '⬆' }), el('strong', { text: 'Drop images here, or click to choose' }), el('span', { class: 'dz-sub', text: 'JPG · PNG · WebP · AVIF · HEIC — up to 50 files' }));
  const fileInp = el('input', { type: 'file', accept: IMAGE_ACCEPT, multiple: true, hidden: true });
  const list = el('div', { class: 'img-list' });
  const optsBox = el('div', { class: 'opt-card' });
  const out = el('div', { class: 'result-card' });
  const actions = el('div', { class: 'actions' });
  root.append(head, drop, fileInp, list, optsBox, actions, out);

  drop.addEventListener('click', () => fileInp.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInp.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); });
  fileInp.addEventListener('change', () => { addFiles([...fileInp.files]); fileInp.value = ''; });

  function addFiles(files) {
    // de-duplicate: a drop can arrive from both the dropzone and the workspace, and the same file should not be added twice
    const seen = new Set(st.items.map((i) => `${i.name}|${i.size}|${i.file.lastModified}`));
    files = [...files].filter((f) => { const k = `${f.name}|${f.size}|${f.lastModified}`; if (seen.has(k)) return false; seen.add(k); return true; });
    if (!files.length) return;
    const imgs = files.filter(isImageFile);
    const rejected = files.length - imgs.length;
    if (rejected) ctx.toast(`${rejected} file${rejected > 1 ? 's were' : ' was'} skipped — only JPG, PNG, WebP, AVIF and HEIC are accepted.`, 'error');
    const room = IMAGE_MAX - st.items.length;
    if (room <= 0) { ctx.toast(`The limit is ${IMAGE_MAX} images at a time.`, 'error'); return; }
    const take = imgs.slice(0, room).map((f) => ({ id: Math.random().toString(36).slice(2), file: f, name: f.name, size: f.size, status: 'queued', preview: null, kind: '', w: 0, h: 0 }));
    if (imgs.length > room) ctx.toast(`Only the first ${room} images were added — the limit is ${IMAGE_MAX} at a time.`, 'error');
    st.items.push(...take);
    st.last = null;
    render();
    take.forEach((it) => decodePreview(it));
  }

  async function decodePreview(it) {
    it.status = 'reading';
    try {
      const bytes = new Uint8Array(await it.file.arrayBuffer());
      it.bytes = bytes;
      const img = await decodeImage(bytes, it.name);
      it.kind = img.kind; it.w = img.width; it.h = img.height;
      // preview at max 360px
      const s = Math.min(1, 360 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      if (img.source) x.drawImage(img.source, 0, 0, c.width, c.height);
      else x.putImageData(img.imageData, 0, 0);
      it.preview = c.toDataURL('image/jpeg', 0.72);
      it.status = 'ready';
      it.img = img;
    } catch (e) {
      it.status = 'error'; it.error = e.message || 'Could not decode';
    }
    render();
  }

  function renderOpts() {
    optsBox.innerHTML = '';
    const o = st.opts;
    const mk = (label, node) => el('div', { class: 'field' }, el('label', { text: label }), node);
    const sel = (val, options, on) => { const s = el('select', {}, ...options.map(([v, l]) => el('option', { value: v, selected: v === val, text: l }))); s.addEventListener('change', () => { on(s.value); st.last = null; render(); }); return s; };
    if (st.items.length) {
      optsBox.append(
        el('div', { class: 'field-row' },
          mk('Page size', sel(o.pageSize, [['a4', 'A4'], ['letter', 'US Letter'], ['fit', 'Fit to image']], (v) => { o.pageSize = v; })),
          mk('Image fitting', sel(o.fit, [['fit', 'Fit inside page (keep proportions)'], ['fill', 'Fill the whole page (crop edges)']], (v) => { o.fit = v; })),
          mk('Orientation', sel(o.orientation, [['auto', 'Auto (follow each image)'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], (v) => { o.orientation = v; }))),
        el('div', { class: 'field-row' },
          mk('Margin (pt)', (() => { const i = el('input', { type: 'number', min: '0', max: '120', value: String(o.margin) }); i.addEventListener('change', () => { o.margin = Math.max(0, Math.min(120, Number(i.value) || 0)); }); return i; })()),
          mk('Page background', (() => { const i = el('input', { type: 'color', value: o.bg }); i.addEventListener('input', () => { o.bg = i.value; }); return i; })()),
          mk('Stored image', sel(o.format, [['auto', 'Auto (JPG, or PNG to keep transparency)'], ['jpeg', 'JPG (smallest)'], ['png', 'PNG (lossless)']], (v) => { o.format = v; })),
          mk('JPG quality', (() => { const i = el('input', { type: 'number', min: '50', max: '100', value: String(Math.round(o.quality * 100)) }); i.addEventListener('change', () => { o.quality = Math.min(1, Math.max(0.5, (Number(i.value) || 86) / 100)); }); return i; })())),
        el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox', checked: o.combine }); c.addEventListener('change', () => { o.combine = c.checked; st.last = null; render(); }); return c; })(), el('span', { text: 'Combine into one PDF (untick for one PDF per image, delivered as a ZIP)' })));
    }
  }

  function renderList() {
    list.innerHTML = '';
    if (!st.items.length) { list.append(el('p', { class: 'muted small', text: 'No images yet. Add some above.' })); return; }
    // reorder + remove
    st.items.forEach((it, idx) => {
      const row = el('div', { class: `img-row ${it.status === 'error' ? 'bad' : ''}` });
      const thumb = el('div', { class: 'img-thumb' });
      if (it.preview) thumb.append(el('img', { src: it.preview, alt: '' }));
      else if (it.status === 'error') thumb.append(el('span', { html: '!' }));
      else thumb.append(el('span', { class: 'spinner-sm' }));
      const info = el('div', { class: 'img-info' },
        el('strong', { text: it.name }),
        el('span', { class: it.status === 'error' ? 'bad' : 'muted', text: it.status === 'error' ? it.error : it.status === 'ready' ? `${(it.kind || '').toUpperCase()} · ${it.w}×${it.h} · ${fmtBytes(it.size)}` : 'Reading…' }));
      row.append(thumb, info, el('div', { class: 'img-ord' },
        el('button', { type: 'button', class: 'pm-act', title: 'Move up', html: '↑', disabled: idx === 0, onclick: () => { [st.items[idx - 1], st.items[idx]] = [st.items[idx], st.items[idx - 1]]; render(); } }),
        el('button', { type: 'button', class: 'pm-act', title: 'Move down', html: '↓', disabled: idx === st.items.length - 1, onclick: () => { [st.items[idx + 1], st.items[idx]] = [st.items[idx], st.items[idx + 1]]; render(); } }),
        el('button', { type: 'button', class: 'pm-act danger', title: 'Remove', html: '✕', onclick: () => { st.items = st.items.filter((x) => x !== it); st.last = null; render(); } })));
      list.append(row);
    });
  }

  function renderActions() {
    actions.innerHTML = '';
    const ready = st.items.filter((i) => i.status === 'ready');
    const reading = st.items.some((i) => i.status === 'reading' || i.status === 'queued');
    if (st.items.length) {
      actions.append(
        el('button', { class: 'btn btn-primary', type: 'button', disabled: st.busy || !ready.length || reading, text: st.busy ? 'Building PDF…' : (st.opts.combine ? 'Convert to PDF' : 'Convert all to PDFs (ZIP)'), onclick: build }),
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'Clear list', onclick: () => { st.items = []; st.last = null; render(); } }),
        el('span', { class: 'muted small', text: `${ready.length} of ${IMAGE_MAX} ready` }));
    }
  }

  function renderOut() {
    out.innerHTML = '';
    if (!st.last) return;
    for (const r of st.last) {
      out.append(el('div', { class: 'cmp-row best' },
        el('div', { class: 'cmp-main' }, el('div', { class: 'cmp-title', text: r.name }), el('div', { class: 'cmp-meta', text: r.meta })),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Download', onclick: () => { const b = new Blob([r.bytes], { type: r.type }); st.last = st.last.filter((x) => x !== r); renderOut(); ctx.saveBlob(b, r.name, 'images_to_pdf_download'); } })));
    }
  }

  function render() {
    renderList(); renderOpts(); renderActions(); renderOut();
  }

  async function toRaster(img, bytes, kind, opts) {
    // returns { data: Uint8Array, mime: 'jpg'|'png' }
    const useJpg = opts.format === 'jpeg' || (opts.format === 'auto' && !(kind === 'png' || kind === 'webp' || kind === 'avif'));
    // Fast path: original JPEG bytes when no background override is wanted
    if (kind === 'jpeg' && useJpg && opts.format === 'jpeg') return { data: bytes, mime: 'jpg' };
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { alpha: useJpg ? false : true });
    if (useJpg) { x.fillStyle = opts.bg; x.fillRect(0, 0, c.width, c.height); }
    if (img.source) x.drawImage(img.source, 0, 0);
    else x.putImageData(img.imageData, 0, 0);
    const blob = await new Promise((res) => c.toBlob(res, useJpg ? 'image/jpeg' : 'image/png', useJpg ? opts.quality : undefined));
    return { data: new Uint8Array(await blob.arrayBuffer()), mime: useJpg ? 'jpg' : 'png' };
  }

  async function build() {
    if (st.busy) return;
    const ready = st.items.filter((i) => i.status === 'ready');
    if (!ready.length) { ctx.toast('Add at least one image.', 'error'); return; }
    st.busy = true; renderActions();
    try {
      const { PDFDocument } = await ctx.loadPdfLib();
      const o = st.opts;
      const makePdf = async (imgs) => {
        const doc = await PDFDocument.create();
        for (const it of imgs) {
          const raster = await toRaster(it.img, it.bytes, it.kind, o);
          const img = raster.mime === 'jpg' ? await doc.embedJpg(raster.data) : await doc.embedPng(raster.data);
          let [pw, ph] = PAGE_SIZES[o.pageSize] || [img.width * 0.75, img.height * 0.75];
          const L = layout(pw, ph, img.width, img.height, o);
          const page = doc.addPage([L.pageW, L.pageH]);
          // background (drawn when a custom colour is set, or when the page has margins)
          if (o.bg.toLowerCase() !== '#ffffff') {
            const { rgb } = await ctx.loadPdfLib();
            const hx = o.bg.replace('#', '');
            const [r, g, b] = [0, 2, 4].map((i) => parseInt(hx.slice(i, i + 2), 16) / 255);
            page.drawRectangle({ x: 0, y: 0, width: L.pageW, height: L.pageH, color: rgb(r, g, b) });
          }
          page.drawImage(img, { x: L.x, y: L.pageH - L.y - L.h, width: L.w, height: L.h });
        }
        doc.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
        doc.setCreator('PDFPilot - Images to PDF');
        return doc.save({ useObjectStreams: true });
      };
      if (o.combine) {
        ctx.progress(`Building PDF from ${ready.length} image${ready.length > 1 ? 's' : ''}…`);
        const bytes = await makePdf(ready);
        ctx.setDone({ blob: new Blob([bytes], { type: 'application/pdf' }), name: 'images.pdf', meta: `${ready.length} image${ready.length > 1 ? 's' : ''} · ${fmtBytes(bytes.length)}`, actions: [{ label: 'Convert more images', ghost: true, handler: () => ctx.setStage('work') }] });
        st.last = [{ name: 'images.pdf', type: 'application/pdf', bytes, meta: `${ready.length} image${ready.length > 1 ? 's' : ''} · ${fmtBytes(bytes.length)}` }];
        track('images_to_pdf_complete', { files: ready.length, combined: true, format: [...new Set(ready.map((r) => r.kind))].join(',') || 'mixed' });
      } else {
        const entries = [];
        let i = 0;
        for (const it of ready) {
          i++;
          ctx.progress(`Building PDF ${i} of ${ready.length}…`);
          const bytes = await makePdf([it]);
          entries.push({ name: `${baseName(it.name)}.pdf`, blob: new Blob([bytes], { type: 'application/pdf' }) });
          await new Promise((r) => setTimeout(r, 0));
        }
        const zip = await zipFiles(entries, 'images-pdfs.zip');
        const bytes = new Uint8Array(await zip.arrayBuffer());
        ctx.setDone({ blob: zip, name: 'images-pdfs.zip', meta: `${entries.length} PDFs in one ZIP · ${fmtBytes(zip.size)}`, actions: [{ label: 'Convert more images', ghost: true, handler: () => ctx.setStage('work') }] });
        st.last = [{ name: 'images-pdfs.zip', type: 'application/zip', bytes, meta: `${entries.length} PDFs · ${fmtBytes(zip.size)}` }];
        track('images_to_pdf_complete', { files: ready.length, combined: false });
      }
      renderOut();
      ctx.toast('Converted. Your download is ready.');
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally {
      st.busy = false; renderActions();
    }
  }

  async function start() {
    await ctx.loadPdfLib();
    ctx.setStage('work');
    render();
    // a drop that lands on the workspace (outside the dropzone) bubbles nowhere inside the tool: listen on the window
    window.addEventListener('drop', onWindowDrop, true);
  }
  function onWindowDrop(e) {
    if (!root.isConnected || !e.dataTransfer?.files?.length) return;
    if (document.querySelector('.global-drop') && !document.querySelector('.global-drop').hidden) return;
    if (root.contains(e.target)) return;   // the dropzone handles its own drops
    e.preventDefault();
    addFiles([...e.dataTransfer.files]);
  }

  return { root, start, addFiles, dispose: () => window.removeEventListener('drop', onWindowDrop, true) };
}
