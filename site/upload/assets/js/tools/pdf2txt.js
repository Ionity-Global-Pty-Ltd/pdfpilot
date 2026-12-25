/* PDF to Text - pull the selectable text out of every page. */
import { el, baseName, track, zipFiles, fmtBytes } from '../core.js';

/* Rebuild readable text runs from PDF.js text items, inserting line breaks on new lines. */
export function textFromItems(items) {
  let out = '';
  let lastY = null;
  let lastEnd = 0;
  for (const it of items) {
    if (!it.str) continue;
    const t = it.transform || [1, 0, 0, 1, 0, 0];
    const x = t[4], y = t[5];
    if (lastY !== null && Math.abs(y - lastY) > Math.max(2, (it.height || 10) * 0.45)) {
      out = out.replace(/[ \t]+$/, '') + '\n';
    } else if (lastY !== null) {
      const gap = x - lastEnd;
      if (gap > Math.max(1.2, (it.height || 10) * 0.16) && !/\s$/.test(out) && !/^\s/.test(it.str)) out += ' ';
    }
    out += it.str;
    lastEnd = x + (it.width || 0);
    lastY = y;
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function createPdf2TxtTool(ctx) {
  const { file, lib } = ctx;
  const st = { pagesText: null, mode: 'all', pages: '' };

  const root = el('div', { class: 'stack' });
  const head = el('div', { class: 'tool-head' }, el('h2', { text: 'PDF to Text' }), el('p', { class: 'lead', text: 'Extract the selectable text from your PDF. Scanned pages have no text layer — there the tool will say so (no OCR is attempted).' }));
  const bar = el('div', { class: 'opt-card' });
  const out = el('textarea', { class: 'txt-out', readonly: true, spellcheck: 'false', placeholder: 'Extracted text will appear here…', 'aria-label': 'Extracted text' });
  const stats = el('div', { class: 'muted small', text: '' });
  const actions = el('div', { class: 'actions' });
  root.append(head, bar, out, stats, actions);

  function selectedPages() {
    const n = (lib && lib.numPages) || 0;
    if (st.mode === 'all') return Array.from({ length: n }, (_, i) => i + 1);
    return ctx.parseRange(st.pages, n);
  }

  function renderBar() {
    bar.innerHTML = '';
    const seg = el('div', { class: 'seg' },
      ...[['all', 'All pages'], ['custom', 'Choose pages']].map(([k, l]) => {
        const b = el('button', { type: 'button', class: st.mode === k ? 'active' : '', text: l });
        b.addEventListener('click', () => { st.mode = k; renderBar(); refresh(true); });
        return b;
      }));
    const inp = el('input', { type: 'text', placeholder: `e.g. 1-3, 5 (1-${lib.numPages})`, value: st.pages, disabled: st.mode !== 'custom', style: { minWidth: '180px' } });
    inp.addEventListener('input', () => { st.pages = inp.value; });
    inp.addEventListener('change', () => refresh(true));
    const joined = el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox', checked: true }); c.dataset.join = '1'; c.addEventListener('change', () => refresh(false)); return c; })(), el('span', { text: 'Keep page breaks between pages' }));
    const extract = el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Extract text', onclick: () => refresh(true) });
    bar.append(el('div', { class: 'field-row wrap' }, seg, inp, joined, extract),
      el('p', { class: 'hint', text: 'Text is copied from the PDF\'s real text layer. Tables, columns and decorative fonts can come out in reading order that differs slightly from the visual layout.' }));
  }

  async function refresh(extractNow = false) {
    if (!extractNow && st.cache) {
      renderText(st.cache);
      return;
    }
    const nums = selectedPages();
    if (!nums.length) { out.value = ''; stats.textContent = 'No valid pages selected.'; renderActions([]); return; }
    ctx.setBusy(true, 'Reading the text layer…');
    try {
      const parts = [];
      let i = 0;
      for (const n of nums) {
        i++;
        ctx.progress(`Page ${n} (${i} of ${nums.length})…`);
        const page = await lib.doc.getPage(n);
        const tc = await page.getTextContent();
        const txt = textFromItems(tc.items);
        parts.push({ n, txt });
        await new Promise((r) => setTimeout(r, 0));
      }
      st.cache = parts;
      renderText(parts);
      track('pdf_to_text_complete', { pages: nums.length });
    } catch (e) { ctx.toast(ctx.friendly(e), 'error'); }
    finally { ctx.setBusy(false); }
  }

  function renderText(parts) {
    const keepBreaks = bar.querySelector('[data-join]')?.checked !== false;
    const sep = keepBreaks ? '\n\n' : '\n';
    const body = parts.map((p) => p.txt).join(sep);
    out.value = body;
    const words = body.trim() ? body.trim().split(/\s+/).length : 0;
    const chars = body.length;
    const empty = parts.filter((p) => !p.txt).map((p) => p.n);
    stats.textContent = `${words.toLocaleString('en-ZA')} words · ${chars.toLocaleString('en-ZA')} characters · ${new Blob([body]).size ? fmtBytes(new Blob([body]).size) : '0 B'}` +
      (empty.length ? ` · no text layer found on page${empty.length > 1 ? 's' : ''} ${empty.join(', ')} (scanned image?)` : '');
    renderActions(parts);
    if (!body && parts.length) ctx.toast('No selectable text found — this PDF may be a scan or use outlined fonts.', 'error');
  }

  function renderActions(parts) {
    actions.innerHTML = '';
    if (!parts || !parts.length) return;
    const keepBreaks = bar.querySelector('[data-join]')?.checked !== false;
    const body = parts.map((p) => p.txt).join(keepBreaks ? '\n\n' : '\n');
    if (!body) return;
    actions.append(
      el('button', { class: 'btn btn-primary', type: 'button', text: 'Download .txt', onclick: () => ctx.saveBlob(new Blob([body], { type: 'text/plain;charset=utf-8' }), `${baseName(file.name)}.txt`, 'pdf_to_text_download') }),
      el('button', { class: 'btn btn-ghost', type: 'button', text: 'Copy all text', onclick: async () => { try { await navigator.clipboard.writeText(body); ctx.toast('Text copied to clipboard.'); } catch { out.select(); ctx.toast('Press Ctrl+C to copy the selected text.'); } } }),
      el('button', { class: 'btn btn-ghost', type: 'button', text: 'Download one .txt per page (ZIP)', onclick: async () => {
        const entries = parts.filter((p) => p.txt).map((p) => ({ name: `${baseName(file.name)}-page-${String(p.n).padStart(3, '0')}.txt`, blob: new Blob([p.txt], { type: 'text/plain;charset=utf-8' }) }));
        const zip = await zipFiles(entries);
        ctx.saveBlob(zip, `${baseName(file.name)}-text.zip`, 'pdf_to_text_download');
      } }));
  }

  async function start() {
    await ctx.loadPdfLib();
    st.cache = null; st.mode = 'all'; st.pages = '';
    ctx.setStage('work');
    renderBar();
    out.value = '';
    stats.textContent = '';
    actions.innerHTML = '';
    await refresh(true);
  }

  return { root, start };
}
