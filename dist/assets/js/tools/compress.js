/* Compress PDF - Preserve mode (lossless restructure) or Aggressive mode (pages become images). */
import { el, baseName, zipFiles, canvasToBlob, fmtBytes, track } from '../core.js';

export function createCompressTool(ctx) {
  const { file, lib } = ctx;
  const st = { mode: 'preserve', dpi: 150, quality: 0.72, results: null, busy: false, log: [] };

  const root = el('div', { class: 'stack' });
  const head = el('div', { class: 'tool-head' });
  root.append(head);

  function modeCards() {
    const wrap = el('div', { class: 'mode-grid' });
    const defs = [
      { id: 'preserve', title: 'Preserve', tag: 'Lossless', lines: ['Keeps text, links and bookmarks selectable.', 'Removes duplicated objects and unused data, rewrites the file cleanly.', 'Best for everyday documents.'] },
      { id: 'aggressive', title: 'Aggressive', tag: 'Smallest file', lines: ['Converts every page to a compressed image.', 'Best for heavy scans and image-heavy PDFs.', 'Text is no longer selectable afterwards.'] },
    ];
    for (const d of defs) {
      const card = el('button', { type: 'button', class: `mode-card ${st.mode === d.id ? 'active' : ''}`, dataset: { mode: d.id } },
        el('div', { class: 'mode-top' }, el('strong', { text: d.title }), el('span', { class: 'tag', text: d.tag })),
        ...d.lines.map((l) => el('p', { text: l })),
      );
      card.addEventListener('click', () => { if (st.busy) return; st.mode = d.id; render(); });
      wrap.append(card);
    }
    return wrap;
  }

  function opts() {
    const box = el('div', { class: 'opt-card' });
    if (st.mode === 'aggressive') {
      const dpi = el('select', {}, ...[100, 150, 200, 300].map((v) => el('option', { value: v, selected: v === st.dpi, text: `${v} dpi${v === 150 ? ' (recommended)' : ''}` })));
      dpi.addEventListener('change', () => { st.dpi = Number(dpi.value); });
      const q = el('input', { type: 'range', min: '40', max: '95', step: '5', value: String(Math.round(st.quality * 100)) });
      const qv = el('span', { class: 'mono', text: `${Math.round(st.quality * 100)}%` });
      q.addEventListener('input', () => { st.quality = Number(q.value) / 100; qv.textContent = `${q.value}%`; });
      box.append(el('div', { class: 'field-row' },
        el('div', { class: 'field grow' }, el('label', { text: 'Page image resolution' }), dpi),
        el('div', { class: 'field grow' }, el('label', { html: `JPEG quality <span class="mono">${Math.round(st.quality * 100)}%</span>` }), el('div', { class: 'range-row' }, q, qv))));
      box.append(el('p', { class: 'hint', text: 'Each page is rendered at the chosen resolution and stored as a JPEG. Great for scans; text will not be selectable.' }));
    } else {
      box.append(el('p', { class: 'hint', text: 'Preserve mode re-saves the PDF with clean compression (FlateDecode) and drops orphaned objects. Fonts, links, bookmarks and form fields stay intact. Already-optimised files may shrink only slightly — try Aggressive mode for those.' }));
    }
    return box;
  }

  function resultCard() {
    const box = el('div', { class: 'result-card' });
    if (!st.results) return box;
    const { candidates, orig } = st.results;
    for (const c of candidates) {
      const diff = c.bytes.length - orig;
      const pct = Math.round((diff / orig) * 100);
      const smaller = diff < 0;
      box.append(el('div', { class: `cmp-row ${c.best ? 'best' : ''}` },
        el('div', { class: 'cmp-main' },
          el('div', { class: 'cmp-title' }, c.title, c.best ? el('span', { class: 'tag ok', text: 'Best' }) : null),
          el('div', { class: 'cmp-meta', text: c.note || '' })),
        el('div', { class: 'cmp-size' },
          el('strong', { text: fmtBytes(c.bytes.length) }),
          el('span', { class: smaller ? 'ok' : 'warn', text: `${pct > 0 ? '+' : ''}${pct}%` })),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Download', onclick: () => ctx.saveBlob(new Blob([c.bytes], { type: 'application/pdf' }), `${baseName(file.name)}-${c.id === 'compressed' ? 'compressed' : 'preserved'}.pdf`, 'compress_pdf_download') })));
    }
    return box;
  }

  function render() {
    head.innerHTML = '';
    head.append(
      el('h2', { text: 'Compress PDF' }),
      el('p', { class: 'lead', text: `Choose how much to trade for size. Your file: ${file.name} · ${fmtBytes(file.bytes.length)} · ${lib.numPages} page${lib.numPages > 1 ? 's' : ''}.` }));
    root.innerHTML = '';
    root.append(head, modeCards(), opts());
    const btn = el('button', { class: 'btn btn-primary', type: 'button', disabled: st.busy }, st.busy ? 'Compressing…' : 'Compress PDF');
    btn.addEventListener('click', run);
    root.append(el('div', { class: 'actions' }, btn));
    if (st.results) root.append(resultCard());
    if (st.log.length) root.append(el('div', { class: 'notice', text: st.log.join(' ') }));
  }

  async function run() {
    if (st.busy) return;
    st.busy = true; st.results = null; st.log = [];
    render();
    try {
      const { PDFDocument } = await ctx.loadPdfLib();
      const orig = file.bytes;
      const candidates = [];

      if (st.mode === 'preserve') {
        ctx.progress('Re-saving with lossless compression…');
        const doc = await PDFDocument.load(orig);
        const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
        candidates.push({ id: 'preserve', title: 'Preserve mode', note: 'Text, links and bookmarks intact', bytes, best: true });
      } else {
        const n = lib.numPages;
        ctx.progress(`Rendering ${n} page${n > 1 ? 's' : ''} at ${st.dpi} dpi…`);
        const { PDFDocument: PD } = await ctx.loadPdfLib();
        const out = await PD.create();
        for (let i = 1; i <= n; i++) {
          const page = await lib.doc.getPage(i);
          const vp1 = page.getViewport({ scale: 1 });
          const scale = st.dpi / 72;
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(viewport.width)); canvas.height = Math.max(1, Math.floor(viewport.height));
          const c = canvas.getContext('2d', { alpha: false });
          c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: c, viewport }).promise;
          const blob = await canvasToBlob(canvas, 'image/jpeg', st.quality);
          const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
          const p = out.addPage([vp1.width, vp1.height]);
          p.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
          ctx.progress(`Rendered page ${i} of ${n}…`);
          await new Promise((r) => setTimeout(r, 0));
        }
        out.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
        const bytes = await out.save({ useObjectStreams: true });
        candidates.push({ id: 'compressed', title: `Aggressive · ${st.dpi} dpi · JPEG ${Math.round(st.quality * 100)}%`, note: 'Pages are images; text is not selectable', bytes, best: true });
      }
      if (candidates[0].bytes.length >= orig.length) {
        st.log.push('Heads-up: the rewritten file is not smaller than the original. Try Aggressive mode for scanned or image-heavy PDFs.');
      }
      track('compress_pdf_complete', { mode: st.mode, orig: orig.length, out: candidates[0].bytes.length });
      st.results = { candidates, orig: orig.length };
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally {
      st.busy = false;
      render();
    }
  }

  function start() {
    st.busy = false; st.results = null; st.log = [];
    render();
    ctx.setStage('work');
  }

  return { root, start };
}
