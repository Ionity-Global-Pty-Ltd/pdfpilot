/* Freelance Invoice template - a built-in, editable invoice that exports a clean PDF. No file upload needed. */
import { el, baseName, track, fmtDate, fmtBytes, uid } from '../core.js';

const CURRENCIES = { ZAR: 'R', USD: '$', EUR: '€', GBP: '£', NGN: '₦', KES: 'KSh', AUD: 'A$', CAD: 'C$' };
const PALETTE = ['#5746e3', '#008f7d', '#1f6feb', '#111827', '#b45309', '#9d174d'];

function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const sample = {
  logo: null, logoName: '',
  accent: '#5746e3',
  currency: 'ZAR',
  number: 'INV-0001',
  issue: todayISO(0),
  due: todayISO(14),
  fromName: 'Thandi Mokoena',
  fromBiz: 'Mokoena Design Studio',
  fromEmail: 'thandi@mokoenadesign.co.za',
  fromPhone: '+27 82 555 0123',
  fromAddr: '12 Market Street\nSandton, Johannesburg, 2196\nSouth Africa',
  fromVat: '',
  fromReg: '',
  toName: 'Acme Retail (Pty) Ltd',
  toEmail: 'accounts@acmeretail.co.za',
  toAddr: 'Unit 4, 100 Main Road\nCape Town, 8001\nSouth Africa',
  toVat: '',
  items: [
    { id: uid('i'), desc: 'Brand identity design — logo, colours, type', qty: 1, rate: 12500 },
    { id: uid('i'), desc: 'Website landing page (design + build)', qty: 1, rate: 8500 },
    { id: uid('i'), desc: 'Additional revisions (hourly)', qty: 3, rate: 650 },
  ],
  taxOn: true, taxRate: 15, taxLabel: 'VAT @ 15%',
  discount: 0,
  notes: 'Thank you for your business! Payment is due within 14 days of the invoice date.',
  terms: 'Late payments may attract interest at 2% per month where permitted by law.',
  pay: 'Bank: First National Bank\nAccount name: Mokoena Design Studio\nAccount number: 62 123 456 789\nBranch code: 250655\nReference: INV-0001',
  preparedBy: '',
};

export function currencySymbol(code) { return CURRENCIES[code] || 'R'; }

export function createInvoiceTool(ctx) {
  const st = { d: structuredClone(sample), busy: false, previewUrl: null, previewStamp: 0 };

  const root = el('div', { class: 'invoice-tool' });
  const side = el('aside', { class: 'inspector inv-form' });
  const main = el('div', { class: 'inv-preview-col' });
  const previewWrap = el('div', { class: 'inv-paper-wrap' }, el('div', { class: 'inv-paper' }));
  const paper = previewWrap.firstChild;
  const actions = el('div', { class: 'actions inv-actions' });
  main.append(el('div', { class: 'inv-stage' }, previewWrap), actions);
  root.append(side, main);

  const fmtMoney = (n, cur = st.d.currency) => {
    const sym = currencySymbol(cur);
    const v = Number(n) || 0;
    return `${sym === 'R' ? 'R ' : sym}${v.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  function totals() {
    const d = st.d;
    const sub = d.items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
    const disc = Math.min(sub, Math.max(0, Number(d.discount) || 0));
    const taxable = sub - disc;
    const tax = d.taxOn ? taxable * (Math.max(0, Number(d.taxRate) || 0) / 100) : 0;
    return { sub, disc, tax, total: taxable + tax };
  }

  /* ---------------------------------------------------------- preview */
  function attn(v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'); }

  function renderPreview() {
    const d = st.d, t = totals();
    const sym = currencySymbol(d.currency);
    const money = (n) => `${sym === 'R' ? 'R ' : sym}${Number(n).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    paper.style.setProperty('--inv-accent', d.accent);
    paper.innerHTML = `
      <div class="inv-head">
        <div class="inv-brand">
          ${d.logo ? `<img class="inv-logo" src="${d.logo}" alt="Logo">` : `<div class="inv-logo-ph">${(d.fromBiz || d.fromName || 'Your logo').trim().slice(0, 1).toUpperCase()}</div>`}
          <div>
            <div class="inv-from-name">${attn(d.fromBiz || d.fromName || 'Your business name')}</div>
            <div class="inv-from-line">${attn(d.fromName)}${d.fromEmail ? ` · ${attn(d.fromEmail)}` : ''}${d.fromPhone ? `<br>${attn(d.fromPhone)}` : ''}</div>
          </div>
        </div>
        <div class="inv-title"><div class="inv-doc">INVOICE</div><div class="inv-no">${attn(d.number)}</div></div>
      </div>
      <div class="inv-meta">
        <div class="inv-block"><div class="inv-k">Billed to</div><div class="inv-v"><strong>${attn(d.toName || 'Client name')}</strong>${d.toEmail ? `<br>${attn(d.toEmail)}` : ''}${d.toAddr ? `<br>${attn(d.toAddr)}` : ''}${d.toVat ? `<br>VAT no: ${attn(d.toVat)}` : ''}</div></div>
        <div class="inv-block"><div class="inv-k">From</div><div class="inv-v">${attn(d.fromName || '')}${d.fromAddr ? `<br>${attn(d.fromAddr)}` : ''}${d.fromVat ? `<br>VAT no: ${attn(d.fromVat)}` : ''}${d.fromReg ? `<br>Reg no: ${attn(d.fromReg)}` : ''}</div></div>
        <div class="inv-block inv-dates"><div class="inv-k">Invoice date</div><div class="inv-v">${attn(fmtDate(d.issue))}</div><div class="inv-k" style="margin-top:8px">Due date</div><div class="inv-v">${attn(fmtDate(d.due))}</div></div>
      </div>
      <table class="inv-table">
        <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>
          ${d.items.map((it) => `<tr><td>${attn(it.desc)}</td><td class="num">${Number(it.qty) || 0}</td><td class="num">${money(it.rate)}</td><td class="num">${money((Number(it.qty) || 0) * (Number(it.rate) || 0))}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="inv-totals">
        <div class="inv-trow"><span>Subtotal</span><span>${money(t.sub)}</span></div>
        ${t.disc ? `<div class="inv-trow"><span>Discount</span><span>−${money(t.disc)}</span></div>` : ''}
        ${t.tax ? `<div class="inv-trow"><span>${attn(d.taxLabel || 'Tax')}</span><span>${money(t.tax)}</span></div>` : ''}
        <div class="inv-trow inv-due"><span>Total due</span><span>${money(t.total)}</span></div>
      </div>
      ${d.notes || d.terms || d.pay ? `<div class="inv-notes">
        ${d.pay ? `<div class="inv-note"><div class="inv-k">Payment details</div><div>${attn(d.pay)}</div></div>` : ''}
        ${d.notes ? `<div class="inv-note"><div class="inv-k">Notes</div><div>${attn(d.notes)}</div></div>` : ''}
        ${d.terms ? `<div class="inv-note"><div class="inv-k">Terms</div><div>${attn(d.terms)}</div></div>` : ''}
      </div>` : ''}
      <div class="inv-foot">${attn(d.fromBiz || d.fromName || '')} · Invoice ${attn(d.number)} · Generated with PDFPilot (pdf.ionity.co.za), a free tool by Ionity</div>`;
  }

  /* ---------------------------------------------------------- form */
  function field(label, key, opts = {}) {
    const d = st.d;
    const wrap = el('label', { class: `field ${opts.wide ? 'wide' : ''}` }, el('span', { text: label }));
    let inp;
    if (opts.area) {
      inp = el('textarea', { rows: String(opts.rows || 3), placeholder: opts.placeholder || '' });
      inp.value = d[key] ?? '';
      inp.addEventListener('input', () => { d[key] = inp.value; onEdit(); });
    } else {
      inp = el('input', { type: opts.type || 'text', placeholder: opts.placeholder || '', min: opts.min, max: opts.max, step: opts.step, autocomplete: opts.ac || 'off' });
      inp.value = d[key] ?? '';
      inp.addEventListener('input', () => { d[key] = opts.number ? (inp.value === '' ? 0 : Number(inp.value)) : inp.value; onEdit(); });
    }
    wrap.append(inp);
    return wrap;
  }

  function section(title, ...kids) {
    return el('div', { class: 'inv-sec' }, el('div', { class: 'inv-sec-h', text: title }), ...kids);
  }

  function renderForm() {
    const d = st.d;
    side.innerHTML = '';

    // logo: one persistent input, reused each time the form re-renders
    let logoInp = document.getElementById('inv-logo-input');
    if (!logoInp) { logoInp = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, id: 'inv-logo-input' }); document.body.appendChild(logoInp); }
    const logoBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: d.logo ? 'Replace logo' : 'Upload logo' });
    logoBtn.addEventListener('click', () => logoInp.click());
    logoInp.onchange = () => {
      const f = logoInp.files[0]; if (!f) return;
      if (!f.type.startsWith('image/')) { ctx.toast('Choose a PNG, JPG or WebP logo image.', 'error'); return; }
      if (f.size > 2 * 1024 * 1024) { ctx.toast('Logo images should be under 2 MB — shrink it a little first.', 'error'); return; }
      const img = new Image();
      img.onload = () => {
        const max = 600;
        const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        d.logo = c.toDataURL('image/png'); d.logoName = f.name;
        logoInp.value = '';
        renderForm(); onEdit();
      };
      img.onerror = () => ctx.toast('That logo could not be read.', 'error');
      img.src = URL.createObjectURL(f);
    };
    const logoRow = el('div', { class: 'field-row' }, logoBtn, d.logo ? el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Remove', onclick: () => { d.logo = null; d.logoName = ''; renderForm(); onEdit(); } }) : el('span', { class: 'muted small', text: d.logoName || 'No logo yet' }));

    const accent = el('input', { type: 'color', value: d.accent, 'aria-label': 'Accent colour' });
    accent.addEventListener('input', () => { d.accent = accent.value; paper.style.setProperty('--inv-accent', d.accent); });
    const swatches = el('div', { class: 'swatches' }, ...PALETTE.map((c) => el('button', { type: 'button', class: `swatch ${d.accent === c ? 'on' : ''}`, style: { background: c }, 'aria-label': `Accent ${c}`, onclick: () => { d.accent = c; accent.value = c; renderForm(); renderPreview(); } })));

    const curSel = el('select', {}, ...Object.keys(CURRENCIES).map((k) => el('option', { value: k, selected: k === d.currency, text: `${k} (${CURRENCIES[k]})` })));
    curSel.addEventListener('change', () => { d.currency = curSel.value; onEdit(); });

    const itemsBox = el('div', { class: 'inv-items' });
    d.items.forEach((it, idx) => {
      const desc = el('input', { type: 'text', placeholder: 'Describe the work', value: it.desc, 'aria-label': 'Description' });
      const qty = el('input', { type: 'number', min: '0', step: '0.5', value: it.qty, 'aria-label': 'Quantity' });
      const rate = el('input', { type: 'number', min: '0', step: '0.01', value: it.rate, 'aria-label': 'Rate' });
      desc.addEventListener('input', () => { it.desc = desc.value; onEdit(); });
      qty.addEventListener('input', () => { it.qty = qty.value === '' ? 0 : Number(qty.value); onEdit(); });
      rate.addEventListener('input', () => { it.rate = rate.value === '' ? 0 : Number(rate.value); onEdit(); });
      itemsBox.append(el('div', { class: 'inv-item' },
        desc, qty, rate,
        el('button', { type: 'button', class: 'pm-act danger', title: 'Remove item', 'aria-label': 'Remove item', html: '✕', onclick: () => { d.items.splice(idx, 1); renderForm(); onEdit(); } })));
    });
    itemsBox.prepend(el('div', { class: 'inv-item inv-item-h' }, el('span', { text: 'Description' }), el('span', { text: 'Qty' }), el('span', { text: 'Rate' }), el('span', {})));

    const taxRow = el('label', { class: 'check' }, (() => { const c = el('input', { type: 'checkbox', checked: d.taxOn }); c.addEventListener('change', () => { d.taxOn = c.checked; onEdit(); }); return c; })(), el('span', { text: 'Add tax (e.g. VAT)' }));

    side.append(
      section('Branding', el('div', { class: 'field' }, el('span', { text: 'Logo' }), logoRow), el('div', { class: 'field-row' }, el('label', { class: 'field' }, el('span', { text: 'Accent colour' }), accent), el('div', { class: 'field grow' }, el('span', { text: 'Presets' }), swatches))),
      section('Invoice details',
        el('div', { class: 'field-row' }, field('Invoice number', 'number'), el('label', { class: 'field' }, el('span', { text: 'Currency' }), curSel)),
        el('div', { class: 'field-row' }, field('Issue date', 'issue', { type: 'date' }), field('Due date', 'due', { type: 'date' }))),
      section('From (you)', el('div', { class: 'field-row' }, field('Your name', 'fromName'), field('Business name', 'fromBiz')), el('div', { class: 'field-row' }, field('Email', 'fromEmail', { type: 'email' }), field('Phone', 'fromPhone')), field('Address', 'fromAddr', { area: true, rows: 3 }), el('div', { class: 'field-row' }, field('VAT number (optional)', 'fromVat'), field('Company reg no. (optional)', 'fromReg'))),
      section('Bill to (client)', field('Client name', 'toName'), el('div', { class: 'field-row' }, field('Client email', 'toEmail', { type: 'email' }), field('Client VAT no. (optional)', 'toVat')), field('Client address', 'toAddr', { area: true, rows: 3 })),
      section('Line items', itemsBox, el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: '+ Add line item', onclick: () => { d.items.push({ id: uid('i'), desc: '', qty: 1, rate: 0 }); renderForm(); onEdit(); } })),
      section('Tax, discount & notes',
        taxRow,
        el('div', { class: 'field-row' }, (() => { const w = field('Tax label', 'taxLabel'); w.querySelector('input').disabled = !d.taxOn; return w; })(), (() => { const w = field('Tax rate %', 'taxRate', { type: 'number', number: true, min: 0, max: 100, step: '0.5' }); w.querySelector('input').disabled = !d.taxOn; return w; })()),
        el('div', { class: 'field-row' }, field('Discount (amount, optional)', 'discount', { type: 'number', number: true, min: 0, step: '0.01' })),
        field('Payment details', 'pay', { area: true, rows: 4 }), field('Notes', 'notes', { area: true, rows: 2 }), field('Terms', 'terms', { area: true, rows: 2 })),
      el('div', { class: 'inv-form-foot' },
        el('button', { class: 'btn btn-primary btn-block', type: 'button', text: 'Download invoice PDF', onclick: generate }),
        el('button', { class: 'btn btn-ghost btn-block', type: 'button', text: 'Reset to sample data', onclick: () => { st.d = structuredClone(sample); renderForm(); onEdit(); } })),
    );
  }

  let editTimer = null;
  function onEdit() {
    clearTimeout(editTimer);
    editTimer = setTimeout(() => { renderPreview(); updateActions(); }, 120);
  }

  function updateActions() {
    const t = totals();
    actions.innerHTML = '';
    actions.append(
      el('div', { class: 'inv-summary' }, el('span', { text: `${st.d.items.length} item${st.d.items.length === 1 ? '' : 's'}` }), el('strong', { text: fmtMoney(t.total) })),
      el('button', { class: 'btn btn-primary', type: 'button', text: 'Download invoice PDF', disabled: st.busy, onclick: generate }),
      el('button', { class: 'btn btn-ghost', type: 'button', text: 'Print', onclick: () => exportPdf(true) }),
    );
  }

  async function generate() { await exportPdf(false); }

  /* ---------------------------------------------------------- PDF export (vector, text-selectable) */
  async function exportPdf(printAfter) {
    if (st.busy) return;
    const d = st.d;
    if (!d.fromName.trim() && !d.fromBiz.trim()) { ctx.toast('Add your name or business name first.', 'error'); return; }
    if (!d.items.length) { ctx.toast('Add at least one line item.', 'error'); return; }
    st.busy = true; updateActions();
    ctx.setBusy(true, 'Building your invoice PDF…');
    try {
      const { PDFDocument, StandardFonts, rgb, PDFFont } = await ctx.loadPdfLib();
      const doc = await PDFDocument.create();
      const F = { R: await doc.embedFont(StandardFonts.Helvetica), B: await doc.embedFont(StandardFonts.HelveticaBold), O: await doc.embedFont(StandardFonts.HelveticaOblique) };
      const ACC = ctx.hexToRgb ? ctx.hexToRgb(d.accent) : { r: 0.34, g: 0.27, b: 0.89 };
      const accent = rgb(ACC.r, ACC.g, ACC.b);
      const ink = rgb(0.08, 0.09, 0.14), muted = rgb(0.35, 0.38, 0.46), line = rgb(0.88, 0.89, 0.93), soft = rgb(0.965, 0.965, 0.985);
      const W = 595.28, H = 841.89, M = 50, CW = W - 2 * M;
      const cur = d.currency;
      const money = (n) => { const sym = CURRENCIES[cur] || 'R'; return `${sym === 'R' ? 'R ' : sym}${Number(n).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };

      // Convert text to WinAnsi-safe characters
      const safe = (s) => String(s ?? '')
        .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...').replace(/\u00A0/g, ' ')
        .replace(/[^\x00-\xFF]/g, '?');
      const width = (t, size, font) => font.widthOfTextAtSize(safe(t), size);
      const wrap = (text, size, font, maxW) => {
        const lines = [];
        for (const raw of String(text ?? '').split('\n')) {
          const para = safe(raw);
          if (!para) { lines.push(''); continue; }
          let cur = '';
          for (const word of para.split(/\s+/)) {
            const test = cur ? cur + ' ' + word : word;
            if (width(test, size, font) <= maxW) cur = test;
            else {
              if (cur) lines.push(cur);
              if (width(word, size, font) <= maxW) cur = word;
              else {
                // hard-break very long words
                let chunk = '';
                for (const ch of word) {
                  if (width(chunk + ch, size, font) > maxW) { lines.push(chunk); chunk = ch; } else chunk += ch;
                }
                cur = chunk;
              }
            }
          }
          lines.push(cur);
        }
        return lines;
      };
      const draw = (page, t, x, y, { size = 9, font = F.R, color = ink, align = 'left' } = {}) => {
        const s = safe(t);
        let xx = x;
        if (align === 'right') xx = x - font.widthOfTextAtSize(s, size);
        else if (align === 'center') xx = x - font.widthOfTextAtSize(s, size) / 2;
        page.drawText(s, { x: xx, y, size, font, color });
      };

      let page = null, y = 0, pageNo = 0;
      const footer = () => {
        const f = `Invoice ${safe(d.number)} · ${safe(d.fromBiz || d.fromName)} · Page ${pageNo}`;
        page.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.6, color: line });
        draw(page, f, M, 28, { size: 7.5, font: F.R, color: muted });
        draw(page, 'Made with PDFPilot · pdf.ionity.co.za', W - M, 28, { size: 7.5, font: F.R, color: muted, align: 'right' });
      };
      const newPage = () => {
        if (page) footer();
        page = doc.addPage([W, H]);
        pageNo++;
        y = H - M;
        // accent bar at the top
        page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent });
      };
      const need = (h) => { if (y - h < 70) { newPage(); return true; } return false; };

      newPage();

      // ---- header: logo + business on the left, INVOICE on the right
      const headerTop = H - M - 6;
      let leftX = M;
      if (d.logo) {
        try {
          const png = await doc.embedPng(d.logo);
          const maxW = 120, maxH = 60;
          const sc = Math.min(maxW / png.width, maxH / png.height);
          const lw = png.width * sc, lh = png.height * sc;
          page.drawImage(png, { x: M, y: headerTop - lh, width: lw, height: lh });
          leftX = M + lw + 14;
        } catch { /* ignore bad logo */ }
      }
      const rightW = 170;
      const leftMax = CW - rightW - 20 - (leftX - M);
      let hy = headerTop - 10;
      const bizLines = wrap(d.fromBiz || d.fromName, 15, F.B, leftMax);
      bizLines.slice(0, 2).forEach((l) => { draw(page, l, leftX, hy, { size: 15, font: F.B, color: ink }); hy -= 18; });
      const fromContact = [d.fromName && d.fromBiz ? d.fromName : '', d.fromEmail, d.fromPhone].filter(Boolean).join('  ·  ');
      wrap(fromContact, 8.5, F.R, leftMax).slice(0, 2).forEach((l) => { draw(page, l, leftX, hy, { size: 8.5, font: F.R, color: muted }); hy -= 12; });
      draw(page, 'INVOICE', W - M, headerTop - 26, { size: 26, font: F.B, color: accent, align: 'right' });
      draw(page, d.number, W - M, headerTop - 44, { size: 10, font: F.R, color: muted, align: 'right' });

      y = Math.min(hy, headerTop - 60) - 12;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: line });
      y -= 18;

      // ---- billed to / from / dates (three columns)
      const col1 = M, col2 = M + CW * 0.40, col3 = M + CW * 0.74;
      const colW = CW * 0.34, col2W = CW * 0.30, col3W = CW * 0.26;
      let y1 = y, y2 = y, y3 = y;
      const block = (x, w, yy, title, lines) => {
        draw(page, title.toUpperCase(), x, yy, { size: 7.5, font: F.B, color: accent });
        yy -= 13;
        for (const l of lines.flatMap((t) => wrap(t, 8.8, F.R, w))) { if (l) draw(page, l, x, yy, { size: 8.8, font: F.R, color: ink }); yy -= 11.5; }
        return yy;
      };
      y1 = block(col1, colW, y1, 'Billed to', [d.toName || 'Client', d.toEmail, d.toAddr, d.toVat ? `VAT no: ${d.toVat}` : ''].filter(Boolean));
      y2 = block(col2, col2W, y2, 'From', [d.fromName, d.fromAddr, d.fromVat ? `VAT no: ${d.fromVat}` : '', d.fromReg ? `Reg no: ${d.fromReg}` : ''].filter(Boolean));
      // dates column, right aligned
      const dlabel = (l) => draw(page, l.toUpperCase(), W - M, y3, { size: 7.5, font: F.B, color: accent, align: 'right' });
      dlabel('INVOICE DATE'); y3 -= 13;
      draw(page, fmtDate(d.issue), W - M, y3, { size: 8.8, font: F.R, color: ink, align: 'right' }); y3 -= 16;
      dlabel('DUE DATE'); y3 -= 13;
      draw(page, fmtDate(d.due), W - M, y3, { size: 8.8, font: F.R, color: ink, align: 'right' }); y3 -= 12;
      y = Math.min(y1, y2, y3) - 16;

      // ---- table
      const cols = { desc: M + 8, qty: M + CW * 0.66, rate: M + CW * 0.82, amt: M + CW - 8 };
      const tableHead = () => {
        page.drawRectangle({ x: M, y: y - 20, width: CW, height: 22, color: accent });
        draw(page, 'DESCRIPTION', cols.desc, y - 13, { size: 7.8, font: F.B, color: rgb(1, 1, 1) });
        draw(page, 'QTY', cols.qty, y - 13, { size: 7.8, font: F.B, color: rgb(1, 1, 1), align: 'right' });
        draw(page, 'RATE', cols.rate, y - 13, { size: 7.8, font: F.B, color: rgb(1, 1, 1), align: 'right' });
        draw(page, 'AMOUNT', cols.amt, y - 13, { size: 7.8, font: F.B, color: rgb(1, 1, 1), align: 'right' });
        y -= 22;
      };
      need(60); tableHead();
      const descW = CW * 0.60 - 8;
      for (const it of d.items) {
        const lines = wrap(it.desc || 'Item', 9, F.R, descW);
        const rowH = Math.max(18, lines.length * 11.5 + 7);
        if (y - rowH < 70) { newPage(); tableHead(); }
        let ly = y - 12;
        for (const l of lines) { draw(page, l, cols.desc, ly, { size: 9, font: F.R, color: ink }); ly -= 11.5; }
        const amt = (Number(it.qty) || 0) * (Number(it.rate) || 0);
        draw(page, String(Number(it.qty) || 0), cols.qty, y - 12, { size: 9, font: F.R, color: ink, align: 'right' });
        draw(page, money(it.rate), cols.rate, y - 12, { size: 9, font: F.R, color: ink, align: 'right' });
        draw(page, money(amt), cols.amt, y - 12, { size: 9, font: F.R, color: ink, align: 'right' });
        y -= rowH;
        page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: line });
      }

      // ---- totals (right block)
      const t = totals();
      need(90);
      y -= 10;
      const tx0 = M + CW * 0.58, tx1 = W - M - 8;
      const trow = (label, val, bold = false, size = 9, color = ink) => {
        if (bold) {
          page.drawRectangle({ x: tx0 - 8, y: y - 22, width: tx1 - tx0 + 16, height: 26, color: soft, opacity: 1 });
          page.drawRectangle({ x: tx0 - 8, y: y - 22, width: 3, height: 26, color: accent });
        }
        draw(page, label, tx0, y - 13, { size: bold ? 10.5 : size, font: bold ? F.B : F.R, color: bold ? ink : muted });
        draw(page, val, tx1, y - 13, { size: bold ? 11.5 : size, font: bold ? F.B : F.R, color: bold ? ink : ink, align: 'right' });
        y -= bold ? 32 : 17;
      };
      trow('Subtotal', money(t.sub));
      if (t.disc) trow('Discount', '-' + money(t.disc));
      if (t.tax) trow(d.taxLabel || 'Tax', money(t.tax));
      trow('Total due', money(t.total), true);

      // ---- notes / terms / payment
      const noteWidth = CW * 0.52;
      const notes = [['Payment details', d.pay], ['Notes', d.notes], ['Terms', d.terms]].filter(([, v]) => v && String(v).trim());
      for (const [title, text] of notes) {
        const lines = wrap(text, 8.8, F.R, noteWidth);
        if (y - 18 - lines.length * 11.5 < 70) newPage();
        else y -= 8;
        draw(page, title.toUpperCase(), M, y, { size: 7.5, font: F.B, color: accent });
        y -= 13;
        for (const l of lines) {
          if (y < 64) { newPage(); }
          draw(page, l, M, y, { size: 8.8, font: F.R, color: ink });
          y -= 11.5;
        }
        y -= 6;
      }
      footer();

      doc.setTitle(`Invoice ${d.number} - ${d.fromBiz || d.fromName}`);
      doc.setAuthor(d.fromBiz || d.fromName);
      doc.setSubject('Invoice');
      doc.setCreator('PDFPilot - Freelance Invoice template (pdf.ionity.co.za)');
      doc.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
      const bytes = await doc.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const name = `${(d.number || 'invoice').replace(/[^\w.-]+/g, '-')}-${baseName(d.toName || 'client').replace(/[^\w.-]+/g, '-')}.pdf`.replace(/--+/g, '-');
      if (printAfter) {
        const url = URL.createObjectURL(blob);
        const w = window.open(url, '_blank');
        if (!w) { ctx.saveBlob(blob, name, 'invoice_pdf_download'); }
        else { ctx.toast('Opened in a new tab — use your browser\'s Print / Save as PDF.'); }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        ctx.setDone({ blob, name, meta: `Invoice ${d.number} · ${fmtBytes(bytes.length)} · ${d.items.length} line item${d.items.length > 1 ? 's' : ''}`, actions: [{ label: 'Edit the invoice', ghost: true, handler: () => ctx.setStage('work') }] });
        ctx.toast('Invoice PDF ready.');
        track('invoice_pdf_complete', { items: d.items.length, currency: cur });
      }
    } catch (e) {
      ctx.toast(ctx.friendly(e), 'error');
    } finally {
      st.busy = false; ctx.setBusy(false); updateActions();
    }
  }

  async function start() {
    await ctx.loadPdfLib();
    renderForm();
    renderPreview();
    updateActions();
    ctx.setStage('work');
    track('invoice_template_open');
  }

  return { root, start };
}
