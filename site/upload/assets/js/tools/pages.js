/* Page Management - view pages as thumbnails, reorder, rotate, delete, extract, split or merge. */
import { el, baseName, track, zipFiles, fmtBytes } from '../core.js';

/* Parse "1-3, 5, 8-10" into a list of 1-based page numbers (clamped, deduped, order kept). */
export function parseRange(str, max) {
  const out = [];
  const seen = new Set();
  for (const part of String(str || '').split(/[,\n]+/)) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (m) {
      let a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      if (a > b) [a, b] = [b, a];
      for (let i = a; i <= b; i++) if (i >= 1 && i <= max && !seen.has(i)) { seen.add(i); out.push(i); }
    } else if (/^\d+$/.test(p)) {
      const i = parseInt(p, 10);
      if (i >= 1 && i <= max && !seen.has(i)) { seen.add(i); out.push(i); }
    }
  }
  return out;
}

/* Split ranges for the Split PDF panel: groups are separated by "|", ";" or new lines so "1-2, 3" is ambiguous no more. */
export function parseSplitGroups(str, max) {
  const groups = [];
  for (const part of String(str || '').split(/[|\n;]+/)) {
    const nums = parseRange(part, max);
    if (nums.length) groups.push(nums);
  }
  return groups;
}

/* Group a list of page numbers into ranges for pretty display: "1-3, 5, 8-10". */
export function summarizeRange(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const parts = [];
  let i = 0;
  while (i < s.length) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    parts.push(i === j ? String(s[i]) : `${s[i]}-${s[j]}`);
    i = j + 1;
  }
  return parts.join(', ');
}

export function createPagesTool(ctx) {
  const { file, lib } = ctx;
  const st = {
    pages: [],          // { n (1-based source page), rot (0/90/180/270), key }
    selected: new Set(),
    thumbs: new Map(),  // n -> dataURL rendered at 96 dpi
    extra: [],          // additional PDF docs for merge: { id, name, bytes, doc, pages:[{n,rot,key}], selected }
    busy: false,
  };

  const root = el('div', { class: 'stack pages-tool' });
  root.append(
    el('div', { class: 'tool-head' },
      el('h2', { text: 'Page Management' }),
      el('p', { class: 'lead', text: `Reorder, rotate, delete, extract and split ${file.name} (${lib.numPages} page${lib.numPages > 1 ? 's' : ''}). Click a page to select it; drag pages to reorder.` })));

  /* ------------------------------------------------------ toolbar + grid */
  const bar = el('div', { class: 'pm-bar' });
  const grid = el('div', { class: 'pm-grid' });
  const panel = el('div', { class: 'pm-panels' });
  root.append(bar, grid, panel);

  function renderBar() {
    bar.innerHTML = '';
    const sel = st.selected.size;
    bar.append(
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Select all', onclick: () => { st.pages.forEach((p) => st.selected.add(p.key)); extraAllSelected(); renderAll(); } }),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Clear selection', disabled: sel === 0, onclick: () => { st.selected.clear(); st.extra.forEach((x) => x.selectedClear()); renderAll(); } }),
      el('span', { class: 'pm-count', text: sel ? `${sel} selected` : `${st.pages.length} page${st.pages.length === 1 ? '' : 's'}` }),
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', title: 'Add another PDF to merge into this one', text: '+ Add PDFs to merge', onclick: pickExtra }),
    );
  }

  function extraAllSelected() { /* extra docs keep their own selection flags */ }

  function paintGrid() {
    grid.innerHTML = '';
    st.pages.forEach((p, idx) => {
      const card = el('div', {
        class: `pm-card ${st.selected.has(p.key) ? 'sel' : ''}`,
        draggable: 'true', dataset: { idx: String(idx), key: p.key }, tabindex: '0', role: 'button',
        'aria-label': `Page ${idx + 1} of ${st.pages.length}`,
      });
      const thumb = el('div', { class: 'pm-thumb' });
      const url = st.thumbs.get(p.key);
      if (url) thumb.append(el('img', { src: url, alt: '', loading: 'lazy', draggable: 'false', style: { transform: `rotate(${p.rot}deg)` } }));
      else thumb.append(el('div', { class: 'pm-skel' }));
      const rotate = (delta) => (e) => { e.stopPropagation(); p.rot = (p.rot + delta + 360) % 360; paintGrid(); };
      const del = (e) => { e.stopPropagation(); st.pages = st.pages.filter((x) => x.key !== p.key); st.selected.delete(p.key); renderAll(); };
      card.append(
        thumb,
        el('div', { class: 'pm-num', text: String(idx + 1) }),
        el('div', { class: 'pm-actions' },
          el('button', { type: 'button', class: 'pm-act', title: 'Rotate left', 'aria-label': 'Rotate left', html: '↺', onclick: rotate(-90) }),
          el('button', { type: 'button', class: 'pm-act', title: 'Rotate right', 'aria-label': 'Rotate right', html: '↻', onclick: rotate(90) }),
          el('button', { type: 'button', class: 'pm-act danger', title: 'Delete page', 'aria-label': 'Delete page', html: '✕', onclick: del })),
      );
      card.addEventListener('click', () => {
        if (st.selected.has(p.key)) st.selected.delete(p.key); else st.selected.add(p.key);
        renderAll();
      });
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.click(); } });
      attachDrag(card, p, idx);
      grid.append(card);
    });
  }

  /* drag & drop reorder */
  let dragKey = null;
  function attachDrag(card, p, idx) {
    card.addEventListener('dragstart', (e) => {
      dragKey = p.key;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', p.key);
    });
    card.addEventListener('dragend', () => { dragKey = null; card.classList.remove('dragging'); grid.querySelectorAll('.drop-before,.drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after')); });
    card.addEventListener('dragover', (e) => {
      if (!dragKey || dragKey === p.key) return;
      e.preventDefault();
      const r = card.getBoundingClientRect();
      const before = e.clientX < r.left + r.width / 2;
      card.classList.toggle('drop-before', before);
      card.classList.toggle('drop-after', !before);
    });
    card.addEventListener('dragleave', () => card.classList.remove('drop-before', 'drop-after'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      const before = card.classList.contains('drop-before');
      card.classList.remove('drop-before', 'drop-after');
      if (!dragKey || dragKey === p.key) return;
      const from = st.pages.findIndex((x) => x.key === dragKey);
      if (from < 0) return;
      const [moved] = st.pages.splice(from, 1);
      let to = st.pages.findIndex((x) => x.key === p.key);
      if (!before) to += 1;
      st.pages.splice(to, 0, moved);
      renderAll();
    });
  }

  /* thumbnails rendered lazily, 4 at a time */
  async function ensureThumbs() {
    const todo = st.pages.filter((p) => !st.thumbs.has(p.key));
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const p = todo[i++];
        if (!st.pages.some((x) => x.key === p.key)) continue;
        try {
          const page = await lib.doc.getPage(p.n);
          const vp = page.getViewport({ scale: 0.55 });
          const c = document.createElement('canvas');
          c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
          const g = c.getContext('2d', { alpha: false });
          g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: g, viewport: vp }).promise;
          st.thumbs.set(p.key, c.toDataURL('image/jpeg', 0.7));
          const node = grid.querySelector(`.pm-card[data-key="${CSS.escape(p.key)}"] .pm-thumb`);
          if (node) { node.innerHTML = ''; node.append(el('img', { src: st.thumbs.get(p.key), alt: '', draggable: 'false', style: { transform: `rotate(${p.rot}deg)` } })); }
        } catch { /* skip broken thumb */ }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  /* ------------------------------------------------------ panels */
  function renderPanels() {
    panel.innerHTML = '';
    panel.append(deletePanel(), extractPanel(), splitPanel(), mergePanel());
  }

  function deletePanel() {
    const card = el('div', { class: 'opt-card' });
    const selNums = st.pages.filter((p) => st.selected.has(p.key)).map((p, i) => st.pages.indexOf(p) + 1);
    const inp = el('input', { type: 'text', placeholder: 'e.g. 2-4, 7', value: summarizeRange(selNums) });
    const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Delete pages' });
    btn.addEventListener('click', async () => {
      const nums = parseRange(inp.value, st.pages.length);
      if (!nums.length) { ctx.toast('Type which pages to delete, e.g. 2-4, 7', 'error'); return; }
      if (nums.length >= st.pages.length) { ctx.toast('You cannot delete every page — keep at least one.', 'error'); return; }
      if (!(await ctx.confirm(`Delete ${nums.length} page${nums.length > 1 ? 's' : ''} (${summarizeRange(nums)})? The original file is not touched — a new PDF downloads.`, 'Delete pages'))) return;
      const set = new Set(nums.map((n) => st.pages[n - 1].key));
      st.pages = st.pages.filter((p) => !set.has(p.key));
      st.selected.clear();
      await rebuildDoc();
      renderAll();
      ctx.toast(`${nums.length} page${nums.length > 1 ? 's' : ''} deleted. Click "Download edited PDF" to save the result.`);
    });
    card.append(el('h4', { text: 'Delete pages' }),
      el('div', { class: 'field-row' }, el('div', { class: 'field grow' }, el('label', { text: 'Pages to delete (or tick pages in the grid)' }), inp), btn),
      el('p', { class: 'hint', text: 'Pages are removed from the working copy. Download the PDF to save the result — the original file is never changed.' }));
    return card;
  }

  function extractPanel() {
    const card = el('div', { class: 'opt-card' });
    const selNums = st.pages.filter((p) => st.selected.has(p.key)).map((p) => st.pages.indexOf(p) + 1);
    const inp = el('input', { type: 'text', placeholder: 'e.g. 1, 3-5', value: summarizeRange(selNums) });
    const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Extract to one PDF' });
    btn.addEventListener('click', () => doExtract(inp.value, false));
    card.append(el('h4', { text: 'Extract pages' }),
      el('div', { class: 'field-row' }, el('div', { class: 'field grow' }, el('label', { text: 'Pages to extract (or tick pages in the grid)' }), inp), btn),
      el('p', { class: 'hint', text: 'Creates a new PDF containing just those pages, in the order shown here.' }));
    return card;
  }

  async function doExtract(rangeText, eachSeparately) {
    const nums = eachSeparately ? st.pages.map((_, i) => i + 1) : parseRange(rangeText, st.pages.length);
    if (!nums.length) { ctx.toast('Choose at least one page to extract.', 'error'); return; }
    ctx.setBusy(true, eachSeparately ? 'Splitting into single pages…' : 'Extracting pages…');
    try {
      const { PDFDocument } = await ctx.loadPdfLib();
      const src = await pdfLibSource();
      if (eachSeparately) {
        const entries = [];
        for (let i = 0; i < st.pages.length; i++) {
          const out = await PDFDocument.create();
          await copyPage(PDFDocument, src, out, st.pages[i]);
          const b = await out.save();
          entries.push({ name: `${baseName(file.name)}-page-${String(i + 1).padStart(3, '0')}.pdf`, blob: new Blob([b], { type: 'application/pdf' }) });
          ctx.progress(`Prepared page ${i + 1} of ${st.pages.length}…`);
        }
        const zip = await zipFiles(entries, `${baseName(file.name)}-pages.zip`);
        ctx.setDone({ blob: zip, name: `${baseName(file.name)}-single-pages.zip`, meta: `${entries.length} single-page PDFs in one ZIP · ${fmtBytes(zip.size)}`, actions: [] });
        track('split_pdf_complete', { mode: 'single', pages: entries.length });
      } else {
        const out = await PDFDocument.create();
        for (const n of nums) await copyPage(PDFDocument, src, out, st.pages[n - 1]);
        const b = await out.save();
        ctx.setDone({ blob: new Blob([b], { type: 'application/pdf' }), name: `${baseName(file.name)}-extracted.pdf`, meta: `Pages ${summarizeRange(nums)} · ${fmtBytes(b.length)}`, actions: [] });
        track('extract_pdf_complete', { pages: nums.length });
      }
      ctx.toast('Ready to download.');
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally { ctx.setBusy(false); }
  }

  function splitPanel() {
    const card = el('div', { class: 'opt-card' });
    const mode = { v: 'range' };
    const seg = el('div', { class: 'seg' },
      ...[['range', 'By page ranges'], ['single', 'Into single pages']].map(([k, l]) => {
        const b = el('button', { type: 'button', class: k === 'range' ? 'active' : '', text: l });
        b.addEventListener('click', () => { mode.v = k; seg.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b)); inp.disabled = k === 'single'; hint.textContent = k === 'single' ? 'Every page becomes its own PDF, bundled in a ZIP.' : 'Each group becomes its own PDF, bundled in a ZIP. Separate groups with "|" — e.g. "1-3 | 4-8 | 9" gives three files.'; });
        return b;
      }));
    const inp = el('input', { type: 'text', value: `1-${st.pages.length}`, placeholder: 'e.g. 1-3 | 4-8 | 9' });
    const hint = el('p', { class: 'hint', text: 'Each group becomes its own PDF, bundled in a ZIP. Separate groups with "|" — e.g. "1-3 | 4-8 | 9" gives three files.' });
    const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Split & download ZIP' });
    btn.addEventListener('click', async () => {
      if (mode.v === 'single') { doExtract('', true); return; }
      // groups are separated by "|", ";" or a new line; commas stay inside a range ("1-2, 3" = one file)
      const parsed = parseSplitGroups(inp.value, st.pages.length);
      if (!parsed.length) { ctx.toast('Type one or more page ranges, e.g. "1-2 | 3-4" for two files.', 'error'); return; }
      ctx.setBusy(true, 'Splitting…');
      try {
        const { PDFDocument } = await ctx.loadPdfLib();
        const src = await pdfLibSource();
        const entries = [];
        let i = 0;
        for (const nums of parsed) {
          i++;
          const out = await PDFDocument.create();
          for (const n of nums) await copyPage(PDFDocument, src, out, st.pages[n - 1]);
          const b = await out.save();
          entries.push({ name: `${baseName(file.name)}-part-${String(i).padStart(2, '0')}.pdf`, blob: new Blob([b], { type: 'application/pdf' }) });
        }
        const zip = await zipFiles(entries, `${baseName(file.name)}-split.zip`);
        ctx.setDone({ blob: zip, name: `${baseName(file.name)}-split.zip`, meta: `${entries.length} PDFs · ${fmtBytes(zip.size)}`, actions: [] });
        track('split_pdf_complete', { mode: 'range', parts: entries.length });
        ctx.toast('Split files ready in one ZIP.');
      } catch (e) { ctx.toast(ctx.friendly(e), 'error'); }
      finally { ctx.setBusy(false); }
    });
    card.append(el('h4', { text: 'Split PDF' }), seg,
      el('div', { class: 'field-row' }, el('div', { class: 'field grow' }, el('label', { text: 'Page ranges for each output file' }), inp), btn), hint);
    return card;
  }

  function mergePanel() {
    const card = el('div', { class: 'opt-card' });
    card.append(el('h4', { text: 'Merge PDFs' }),
      el('p', { class: 'hint', text: 'Add other PDFs here, tick the ones to include (in addition to the pages above), then merge. Order: current pages first, then each ticked file top to bottom.' }));
    const list = el('div', { class: 'pm-extralist' });
    for (const x of st.extra) {
      const row = el('label', { class: 'pm-extra' },
        el('input', { type: 'checkbox', checked: x.selected, onchange: (e) => { x.selected = e.target.checked; } }),
        el('span', { class: 'pm-extra-name', text: x.name }),
        el('span', { class: 'pm-extra-meta', text: `${x.pages.length} page${x.pages.length > 1 ? 's' : ''}` }),
        el('button', { type: 'button', class: 'pm-act danger', title: 'Remove', html: '✕', onclick: (e) => { e.preventDefault(); st.extra = st.extra.filter((y) => y !== x); renderPanels(); } }));
      list.append(row);
    }
    if (!st.extra.length) list.append(el('p', { class: 'muted small', text: 'No extra PDFs added yet.' }));
    const btn = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Merge & download' });
    btn.addEventListener('click', doMerge);
    card.append(list, el('div', { class: 'actions' }, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ Add PDFs', onclick: pickExtra }), btn));
    return card;
  }

  async function pickExtra() {
    const inp = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true });
    inp.addEventListener('change', async () => {
      if (!inp.files.length) return;
      ctx.setBusy(true, 'Adding PDFs…');
      try {
        const { PDFDocument } = await ctx.loadPdfLib();
        for (const f of inp.files) {
          const bytes = new Uint8Array(await f.arrayBuffer());
          const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const pages = doc.getPages().map((_, i) => ({ n: i + 1, rot: 0 }));
          st.extra.push({ id: Math.random().toString(36).slice(2), name: f.name, bytes, doc, lib: doc, pages, selected: true });
        }
        renderPanels();
        ctx.toast('Added. Tick the files you want, then click "Merge & download".');
      } catch (e) { ctx.toast(ctx.friendly(e), 'error'); }
      finally { ctx.setBusy(false); }
    });
    inp.click();
  }

  async function doMerge() {
    const chosen = st.extra.filter((x) => x.selected);
    if (!chosen.length) { ctx.toast('Tick at least one added PDF to merge — or use "+ Add PDFs".', 'error'); return; }
    ctx.setBusy(true, 'Merging PDFs…');
    try {
      const { PDFDocument, degrees } = await ctx.loadPdfLib();
      const out = await PDFDocument.create();
      const src = await pdfLibSource();
      for (const p of st.pages) await copyPage(PDFDocument, src, out, p);
      for (const x of chosen) {
        for (const p of x.pages) await copyPage(PDFDocument, x.lib || x.doc, out, p);
      }
      out.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
      const b = await out.save();
      ctx.setDone({ blob: new Blob([b], { type: 'application/pdf' }), name: `${baseName(file.name)}-merged.pdf`, meta: `${out.getPageCount()} pages from ${1 + chosen.length} files · ${fmtBytes(b.length)}`, actions: [] });
      track('merge_pdf_complete', { files: 1 + chosen.length, pages: out.getPageCount() });
      ctx.toast('Merged PDF ready.');
    } catch (e) { ctx.toast(ctx.friendly(e), 'error'); }
    finally { ctx.setBusy(false); }
  }

  /* ------------------------------------------------------ working doc */
  let rebuiltDoc = null;      // pdf-lib document reflecting the current st.pages order/rotations/deletions
  async function rebuildDoc() {
    const { PDFDocument, degrees } = await ctx.loadPdfLib();
    const src = await pdfLibSource();
    const out = await PDFDocument.create();
    for (const p of st.pages) {
      const [copied] = await out.copyPages(src, [p.n - 1]);
      const cur = copied.getRotation().angle || 0;
      copied.setRotation(degrees((cur + p.rot) % 360));
      out.addPage(copied);
    }
    out.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
    rebuiltDoc = out;
  }

  async function downloadWorking() {
    ctx.setBusy(true, 'Preparing your edited PDF…');
    try {
      const wd = await getWorkingDoc();
      const bytes = await wd.save();
      // yield once so the click still counts as a user gesture when the download fires
      await new Promise((r) => setTimeout(r, 0));
      ctx.setDone({ blob: new Blob([bytes], { type: 'application/pdf' }), name: `${baseName(file.name)}-edited.pdf`, meta: `${st.pages.length} page${st.pages.length === 1 ? '' : 's'} · ${fmtBytes(bytes.length)}`, actions: [] });
      track('pages_edit_download', { pages: st.pages.length });
    } catch (e) { ctx.toast(ctx.friendly(e), 'error'); }
    finally { ctx.setBusy(false); }
  }
  async function getWorkingDoc() {
    if (!rebuiltDoc) await rebuildDoc();
    if (!rebuiltDoc) throw new Error('The PDF could not be prepared.');
    return rebuiltDoc;
  }
  ctx.downloadWorking = downloadWorking;
  // the shell's "Download edited PDF" bar is wired through this hook
  ctx.pagesDownload = downloadWorking;

  function renderAll() {
    renderBar();
    paintGrid();
    renderPanels();
    if (rebuiltDoc) rebuiltDoc = null;   // page order / rotations changed: rebuild lazily on download
  }

  async function start() {
    await ctx.loadPdfLib();
    srcDocCache = null; rebuiltDoc = null; st.extra = []; st.selected.clear(); st.thumbs.clear();
    st.pages = Array.from({ length: lib.numPages }, (_, i) => ({ n: i + 1, rot: 0, key: 'p' + (i + 1) }));
    ctx.setStage('work');
    renderAll();
    ensureThumbs();
  }

  /* copy one page between pdf-lib documents, applying its rotation */
  async function copyPage(PD, srcDoc, out, p) {
    const { degrees } = await ctx.loadPdfLib();
    const [copied] = await out.copyPages(srcDoc, [p.n - 1]);
    const cur = copied.getRotation().angle || 0;
    copied.setRotation(degrees((cur + (p.rot || 0)) % 360));
    out.addPage(copied);
  }

  /* pdf-lib source document for the current file (PDF.js objects cannot be written back out) */
  let srcDocCache = null;
  async function pdfLibSource() {
    if (!srcDocCache) {
      const { PDFDocument } = await ctx.loadPdfLib();
      srcDocCache = await PDFDocument.load(file.bytes, { ignoreEncryption: true });
    }
    return srcDocCache;
  }

  return { root, start, get dirty() { return rebuiltDoc === null; }, downloadWorking };
}
