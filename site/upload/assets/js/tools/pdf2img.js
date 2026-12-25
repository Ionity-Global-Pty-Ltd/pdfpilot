/* PDF to Images - render PDF pages to PNG or JPEG and download them as a ZIP. */
import { el, baseName, track, zipFiles, fmtBytes, canvasToBlob } from '../core.js';

export function createPdf2ImgTool(ctx) {
  const { file, lib } = ctx;
  const st = { format: 'png', dpi: 150, pages: 'all', custom: '', busy: false, entries: [], previewPage: 1, previewUrl: null, previewDpi: 110 };

  const root = el('div', { class: 'stack split' });
  const head = el('div', { class: 'tool-head' }, el('h2', { text: 'PDF to Images' }), el('p', { class: 'lead', text: `Render pages of ${file.name} to PNG or JPEG. Pick a resolution, choose pages, and download everything as one ZIP (or single files).` }));
  const form = el('div', { class: 'opt-card', style: { justifyContent: 'flex-start' } });
  const previewBox = el('div', { class: 'p2i-preview' });
  const out = el('div', { class: 'result-card' });
  const actions = el('div', { class: 'actions' });
  root.append(head, el('div', { class: 'split-body' }, form, previewBox), actions, out);

  function renderForm() {
    form.innerHTML = '';
    const fmt = el('div', { class: 'seg' }, ...[['png', 'PNG'], ['jpeg', 'JPEG']].map(([k, l]) => {
      const b = el('button', { type: 'button', class: st.format === k ? 'active' : '', text: l });
      b.addEventListener('click', () => { st.format = k; st.entries = []; render(); renderPreview(); });
      return b;
    }));
    const dpi = el('select', {}, ...[72, 110, 150, 200, 300, 600].map((v) => el('option', { value: v, selected: v === st.dpi, text: `${v} dpi${v === 150 ? ' — recommended' : v === 300 ? ' — print' : v === 72 ? ' — screen' : ''}` })));
    dpi.addEventListener('change', () => { st.dpi = Number(dpi.value); st.entries = []; renderOut(); renderPreview(); });
    const pagesSel = el('select', {}, ...[['all', `All pages (1-${lib.numPages})`], ['custom', 'Choose pages…']].map(([v, l]) => el('option', { value: v, selected: st.pages === v, text: l })));
    const customInp = el('input', { type: 'text', placeholder: `e.g. 1-3, 5 (1-${lib.numPages})`, value: st.custom, disabled: st.pages !== 'custom' });
    pagesSel.addEventListener('change', () => { st.pages = pagesSel.value; st.entries = []; renderForm(); renderActions(); renderOut(); });
    customInp.addEventListener('input', () => { st.custom = customInp.value; st.entries = []; renderActions(); renderOut(); });
    form.append(
      el('div', { class: 'field' }, el('label', { text: 'Image format' }), fmt),
      el('div', { class: 'field-row' },
        el('div', { class: 'field grow' }, el('label', { text: 'Resolution' }), dpi),
        el('div', { class: 'field grow' }, el('label', { text: 'Pages' }), pagesSel)));
    if (st.pages === 'custom') form.append(el('div', { class: 'field' }, el('label', { text: 'Pages to render' }), customInp));
    form.append(el('p', { class: 'hint', text: 'Each page becomes one image. Very high dpi on long documents can take a while in the browser — 150 dpi is sharp for most screens; 300 dpi is print quality.' }));
  }

  function renderPreview() {
    previewBox.innerHTML = '';
    const label = el('div', { class: 'p2i-label', text: `Preview · page ${st.previewPage} at ${st.previewDpi} dpi` });
    const img = el('img', { alt: 'Page preview' });
    const pager = el('div', { class: 'pager' },
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: '← Prev', disabled: st.previewPage <= 1, onclick: () => { st.previewPage--; renderPreview(); } }),
      el('span', { class: 'pager-label', text: `Page ${st.previewPage} of ${lib.numPages}` }),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Next →', disabled: st.previewPage >= lib.numPages, onclick: () => { st.previewPage++; renderPreview(); } }));
    previewBox.append(label, img, pager);
    renderOne(st.previewPage, 110).then((c) => { img.src = c.toDataURL('image/jpeg', 0.8); }).catch(() => {});
  }

  async function renderOne(n, dpi) {
    const page = await lib.doc.getPage(n);
    const viewport = page.getViewport({ scale: dpi / 72 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width)); canvas.height = Math.max(1, Math.floor(viewport.height));
    const c = canvas.getContext('2d', { alpha: false });
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: c, viewport }).promise;
    return canvas;
  }

  function pageList() {
    const { parseRange } = ctx; // late-bound helper from the pages tool
    if (st.pages === 'all') return Array.from({ length: lib.numPages }, (_, i) => i + 1);
    return parseRange(st.custom, lib.numPages);
  }

  function renderOut() {
    out.innerHTML = '';
    for (const e of st.entries) {
      out.append(el('div', { class: 'cmp-row best' },
        el('div', { class: 'cmp-main' }, el('div', { class: 'cmp-title', text: e.name }), el('div', { class: 'cmp-meta', text: e.meta })),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Download', onclick: () => ctx.saveBlob(new Blob([e.bytes], { type: e.type }), e.name, 'pdf_to_images_download') })));
    }
  }

  function renderActions() {
    actions.innerHTML = '';
    const pages = pageList();
    actions.append(el('button', { class: 'btn btn-primary', type: 'button', disabled: st.busy || !pages.length, text: st.busy ? 'Rendering…' : `Render ${pages.length} page${pages.length === 1 ? '' : 's'} to ${st.format.toUpperCase()}`, onclick: run }));
    if (!pages.length && st.pages === 'custom') actions.append(el('span', { class: 'warn small', text: 'No valid pages in that range.' }));
  }

  async function run() {
    if (st.busy) return;
    const pages = pageList();
    if (!pages.length) { ctx.toast('Choose at least one page.', 'error'); return; }
    if (pages.length > 300) { ctx.toast('Please render 300 pages or fewer at a time.', 'error'); return; }
    st.busy = true; st.entries = []; renderActions(); renderOut();
    try {
      const ext = st.format === 'png' ? 'png' : 'jpg';
      const mime = st.format === 'png' ? 'image/png' : 'image/jpeg';
      const entries = [];
      let i = 0;
      for (const n of pages) {
        i++;
        ctx.progress(`Rendering page ${n} (${i} of ${pages.length}) at ${st.dpi} dpi…`);
        const canvas = await renderOne(n, st.dpi);
        const blob = await canvasToBlob(canvas, mime, st.format === 'jpeg' ? 0.9 : undefined);
        entries.push({ name: `${baseName(file.name)}-page-${String(n).padStart(3, '0')}.${ext}`, blob });
        canvas.width = canvas.height = 0;   // free memory
        await new Promise((r) => setTimeout(r, 0));
      }
      ctx.progress('Packing ZIP…');
      const zip = await zipFiles(entries, `${baseName(file.name)}-${ext}.zip`);
      const zipBytes = new Uint8Array(await zip.arrayBuffer());
      const list = [{ name: `${baseName(file.name)}-${ext}.zip`, type: 'application/zip', bytes: zipBytes, meta: `${entries.length} ${ext.toUpperCase()} file${entries.length > 1 ? 's' : ''} · ${fmtBytes(zip.size)}` }];
      // single-page output: also offer the direct image download
      if (entries.length === 1) list.unshift({ name: entries[0].name, type: mime, bytes: new Uint8Array(await entries[0].blob.arrayBuffer()), meta: fmtBytes(entries[0].blob.size) });
      st.entries = list;
      renderOut();
      ctx.setDone({ blob: zip, name: list[0].name, meta: `${pages.length} page${pages.length > 1 ? 's' : ''} at ${st.dpi} dpi · ${fmtBytes(zip.size)}`, downloadLabel: entries.length === 1 ? `Download ${entries[0].name}` : `Download ZIP (${fmtBytes(zip.size)})`, actions: [{ label: 'Change settings', ghost: true, handler: () => ctx.setStage('work') }] });
      if (entries.length === 1) {
        // direct-download path for a single page
        ctx.setDone({ blob: entries[0].blob, name: entries[0].name, meta: `1 page at ${st.dpi} dpi · ${fmtBytes(entries[0].blob.size)}`, actions: [{ label: 'Change settings', ghost: true, handler: () => ctx.setStage('work') }] });
      }
      track('pdf_to_images_complete', { pages: pages.length, format: st.format, dpi: st.dpi });
      ctx.toast('Rendered. Your download is ready.');
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally {
      st.busy = false; renderActions();
    }
  }

  function render() { renderForm(); renderPreview(); renderActions(); renderOut(); }

  async function start() {
    await ctx.loadPdfLib();
    st.busy = false; st.entries = []; st.pages = 'all'; st.custom = ''; st.previewPage = 1;
    ctx.setStage('work');
    render();
  }

  return { root, start };
}
