/* Compress PDF - Preserve mode (lossless restructure) or Aggressive mode (pages become images).
   Presets: Good (light), Balanced (recommended), Small (smallest), Aggressive (pages as images) + an optional
   Auto target size that tries a ladder of settings and picks the smallest file that fits. */
import { el, baseName, canvasToBlob, fmtBytes, track } from '../core.js';

const PRESETS = {
  good: { id: 'good', tag: 'Light', lines: ['Lossless re-save: text, links and bookmarks intact.', 'Only duplicated objects and unused data are dropped.', 'Moderate saving — looks identical to the original.'] },
  balanced: { id: 'balanced', tag: 'Recommended', lines: ['Lossless re-save, optimised structure.', 'Great for everyday documents and email.', 'Text stays selectable and searchable.'] },
  small: { id: 'small', tag: 'Smallest', lines: ['Lossless re-save with the tightest structure.', 'Best for someone sharing a lot of files.', 'Try Aggressive for scans.'] },
  aggressive: { id: 'aggressive', tag: 'Smallest file', lines: ['Every page becomes a compressed JPEG image.', 'Best for heavy scans and image-heavy PDFs.', 'Text is no longer selectable afterwards.'] },
};

export function createCompressTool(ctx) {
  const { file, lib } = ctx;
  const st = { mode: 'balanced', dpi: 150, quality: 0.72, targetKb: '', results: null, busy: false, log: [], status: '' };

  const root = el('div', { class: 'stack' });
  const head = el('div', { class: 'tool-head' });
  root.append(head);

  function presetCards() {
    const wrap = el('div', { class: 'mode-grid' });
    for (const d of Object.values(PRESETS)) {
      const card = el('button', { type: 'button', class: `mode-card ${st.mode === d.id ? 'active' : ''}`, dataset: { mode: d.id } },
        el('div', { class: 'mode-top' }, el('strong', { text: d.id === 'aggressive' ? 'Aggressive' : d.id.charAt(0).toUpperCase() + d.id.slice(1) }), el('span', { class: 'tag', text: d.tag })),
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
        el('div', { class: 'field grow' }, el('label', { html: 'JPEG quality <span class="mono">' + Math.round(st.quality * 100) + '%</span>' }), el('div', { class: 'range-row' }, q, qv))));
      box.append(el('p', { class: 'hint', text: 'Each page is rendered at the chosen resolution and stored as a JPEG. Great for scans; text will not be selectable.' }));
    } else {
      box.append(el('p', { class: 'hint', text: 'Preserve mode re-saves the PDF with clean compression (FlateDecode) and drops orphaned objects. Fonts, links, bookmarks and form fields stay intact. Already-optimised files may shrink only slightly — try Aggressive mode for those.' }));
    }
    // target size: type a size in KB and Auto tries a few settings until the file fits
    const kb = el('input', { type: 'number', min: '20', step: '10', placeholder: 'e.g. 500', value: st.targetKb, 'aria-label': 'Target size in KB' });
    kb.addEventListener('input', () => { st.targetKb = kb.value.trim(); });
    box.append(el('div', { class: 'field-row' },
      el('div', { class: 'field grow' }, el('label', { text: 'Target size in KB (optional — Auto)' }), kb),
      el('div', { class: 'field' }, el('label', { text: 'Your file' }), el('span', { class: 'mono', text: fmtBytes(file.bytes.length) }))));
    box.append(el('p', { class: 'hint', text: st.targetKb ? `Auto will try a few quality settings and pick the smallest file under ${st.targetKb} KB (pages become images, like Aggressive).` : 'Leave empty to use the preset above. Enter a size for an upload limit — Auto finds the best setting that fits.' }));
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
    root.append(head, presetCards(), opts());
    const btn = el('button', { class: 'btn btn-primary', type: 'button', disabled: st.busy }, st.busy ? (st.status || 'Compressing…') : 'Compress PDF');
    btn.addEventListener('click', run);
    root.append(el('div', { class: 'actions' }, btn));
    if (st.results) root.append(resultCard());
    if (st.log.length) root.append(el('div', { class: 'notice', text: st.log.join(' ') }));
  }

  /* Preserve mode: re-save the PDF with clean lossless compression; text, links, bookmarks and fonts stay intact. */
  async function preservePass() {
    const { PDFDocument } = await ctx.loadPdfLib();
    const doc = await PDFDocument.load(file.bytes);
    return doc.save({ useObjectStreams: true, addDefaultPage: false });
  }

  /* Aggressive mode: render every page to a JPEG at (dpi, quality) and rebuild the PDF from those images. */
  async function aggressivePass(dpi, quality) {
    const { PDFDocument: PD } = await ctx.loadPdfLib();
    const out = await PD.create();
    const n = lib.numPages;
    for (let i = 1; i <= n; i++) {
      const page = await lib.doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = dpi / 72;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width)); canvas.height = Math.max(1, Math.floor(viewport.height));
      const c = canvas.getContext('2d', { alpha: false });
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: c, viewport }).promise;
      const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const p = out.addPage([vp1.width, vp1.height]);
      p.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      ctx.progress(`Rendered page ${i} of ${n}…`);
      await new Promise((r) => setTimeout(r, 0));
    }
    out.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
    return out.save({ useObjectStreams: true });
  }

  async function run() {
    if (st.busy) return;
    st.busy = true; st.results = null; st.log = []; st.status = '';
    const orig = file.bytes;
    const origLen = orig.length;
    const targetKb = Number(st.targetKb);
    const hasTarget = st.targetKb !== '' && Number.isFinite(targetKb) && targetKb > 0;
    render();
    try {
      const candidates = [];
      if (st.mode === 'aggressive') {
        st.status = `Rendering pages at ${st.dpi} dpi…`; render();
        ctx.progress(`Rendering ${lib.numPages} page${lib.numPages > 1 ? 's' : ''} at ${st.dpi} dpi…`);
        const bytes = await aggressivePass(st.dpi, st.quality);
        candidates.push({ id: 'compressed', title: `Aggressive · ${st.dpi} dpi · JPEG ${Math.round(st.quality * 100)}%`, note: 'Pages are images; text is not selectable', bytes, best: true });
      } else {
        ctx.progress('Re-saving with lossless compression…');
        const bytes = await preservePass();
        candidates.push({ id: 'preserve', title: `Preserve · ${PRESETS[st.mode].id.charAt(0).toUpperCase() + PRESETS[st.mode].id.slice(1)}`, note: 'Text, links and bookmarks intact', bytes, best: true });
      }
      if (hasTarget) {
        // Auto target: try a ladder of settings and pick the first that fits under the target; if none fit, the smallest.
        const ladder = [[200, 0.86], [150, 0.74], [150, 0.6], [110, 0.55], [90, 0.45], [72, 0.35]];
        let best = null;
        for (const [d, q] of ladder) {
          st.status = `Auto ${targetKb} KB: trying ${d} dpi / ${Math.round(q * 100)}%…`; render();
          ctx.progress(`Auto target ${targetKb} KB — ${d} dpi / ${Math.round(q * 100)}%…`);
          const bytes = await aggressivePass(d, q);
          const fits = bytes.length <= targetKb * 1024;
          const c = { id: 'auto', title: `Auto target ${targetKb} KB · ${d} dpi · JPEG ${Math.round(q * 100)}%`, note: fits ? 'Fits the target size' : 'Still above the target — smallest tried', bytes, best: fits };
          if (!best || bytes.length < best.bytes.length) best = c;
          if (fits) { best = c; break; }
        }
        candidates.length = 0;
        best.best = true;
        candidates.push(best);
        if (best.bytes.length > targetKb * 1024) st.log.push(`Could not get under ${targetKb} KB — the smallest tried is ${fmtBytes(best.bytes.length)}.`);
      }
      if (candidates[0].bytes.length >= origLen) st.log.push('Heads-up: the rewritten file is not smaller than the original. Try Aggressive or an Auto target for scanned or image-heavy PDFs.');
      track('compress_pdf_complete', { mode: st.mode, orig: origLen, out: candidates[0].bytes.length });
      st.results = { candidates, orig: origLen };
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally {
      st.busy = false; st.status = '';
      render();
    }
  }

  function start() {
    st.busy = false; st.results = null; st.log = []; st.status = '';
    render();
    ctx.setStage('work');
  }

  return { root, start };
}
