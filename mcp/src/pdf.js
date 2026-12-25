/* PDF operations for the Ionity MCP hub, running at the edge with pdf-lib + fflate (pure JS, no native deps). */
import { PDFDocument, degrees, StandardFonts, rgb } from 'pdf-lib';
import { zipSync, unzipSync, strFromU8, strToU8 } from 'fflate';

export const b64ToBytes = (b64) => {
  const s = String(b64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
export const bytesToB64 = (bytes) => {
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(s);
};

export function parseRange(str, max) {
  const out = [], seen = new Set();
  for (const part of String(str || '').split(/[,\s]+/)) {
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

async function load(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
}

/* --- merge: combine PDFs (base64 or {url}) in order --- */
export async function mergePdfs(sources) {
  const out = await PDFDocument.create();
  let total = 0;
  for (const s of sources) {
    const src = await load(s.bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const p of pages) out.addPage(p);
    total += src.getPageCount();
  }
  out.setProducer('Ionity MCP PDFPilot');
  return { bytes: await out.save(), pages: total };
}

/* --- page operations on one PDF --- */
export async function pageOp(pdfBytes, { rotate = 0, deletePages = null, extractPages = null, order = null }) {
  const src = await load(pdfBytes);
  const n = src.getPageCount();
  let idx = Array.from({ length: n }, (_, i) => i);
  if (extractPages !== null && extractPages !== undefined && extractPages !== '') {
    const list = Array.isArray(extractPages) ? extractPages : parseRange(extractPages, n);
    idx = list.map((p) => (typeof p === 'string' ? parseInt(p, 10) : p) - 1).filter((i) => i >= 0 && i < n);
  } else if (deletePages !== null && deletePages !== undefined && deletePages !== '') {
    const del = new Set((Array.isArray(deletePages) ? deletePages : parseRange(deletePages, n)).map((p) => p - 1));
    idx = idx.filter((i) => !del.has(i));
  }
  if (Array.isArray(order) && order.length) idx = order.map((p) => p - 1).filter((i) => i >= 0 && i < n);
  if (!idx.length) throw new Error('No pages selected');
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, idx);
  copied.forEach((p, k) => {
    const srcRot = src.getPage(idx[k]).getRotation().angle || 0;
    if (rotate) p.setRotation(degrees((srcRot + rotate) % 360));
    out.addPage(p);
  });
  out.setProducer('Ionity MCP PDFPilot');
  return { bytes: await out.save(), pages: out.getPageCount() };
}

/* --- split: one PDF -> ZIP of parts --- */
export async function splitPdf(pdfBytes, { mode = 'single', ranges = null } = {}) {
  const src = await load(pdfBytes);
  const n = src.getPageCount();
  const entries = {};
  if (mode === 'ranges' && ranges) {
    const groups = String(ranges).split(/[|\n;]+/).map((g) => parseRange(g, n)).filter((g) => g.length);
    let k = 0;
    for (const g of groups) {
      const out = await PDFDocument.create();
      const cp = await out.copyPages(src, g.map((p) => p - 1));
      cp.forEach((p) => out.addPage(p));
      entries[`part-${String(++k).padStart(2, '0')}.pdf`] = await out.save();
    }
  } else {
    for (let i = 0; i < n; i++) {
      const out = await PDFDocument.create();
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
      entries[`page-${String(i + 1).padStart(3, '0')}.pdf`] = await out.save();
    }
  }
  const zip = zipSync(entries, { level: 0 });
  return { bytes: zip, parts: Object.keys(entries).length, names: Object.keys(entries) };
}

/* --- compress preserve: re-save with object streams --- */
export async function compressPreserve(pdfBytes) {
  const doc = await load(pdfBytes);
  const out = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes: out, original: pdfBytes.length, size: out.length };
}

/* --- images to PDF (JPG / PNG from base64; other formats are decoded in the browser tool) --- */
export async function imagesToPdf(images, { pageSize = 'a4', fit = 'fit' } = {}) {
  const SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
  const out = await PDFDocument.create();
  for (const im of images) {
    const bytes = im.bytes;
    const kind = im.kind || sniffImage(bytes);
    if (!kind) throw new Error(`Unsupported image type for "${im.name || 'image'}" (JPG and PNG only on the server; WebP/AVIF/HEIC work in the browser tool).`);
    const img = kind === 'png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    let [pw, ph] = SIZES[pageSize] || [img.width * 0.75, img.height * 0.75];
    if (img.width > img.height) [pw, ph] = [Math.max(pw, ph), Math.min(pw, ph)];
    const m = pageSize === 'image' ? 0 : 24;
    const page = out.addPage([pw, ph]);
    const s = fit === 'fill' ? 1 : Math.min((pw - 2 * m) / img.width, (ph - 2 * m) / img.height);
    const w = img.width * s, h = img.height * s;
    page.drawImage(img, { x: fit === 'fill' ? 0 : (pw - w) / 2, y: fit === 'fill' ? 0 : (ph - h) / 2, width: fit === 'fill' ? pw : w, height: fit === 'fill' ? ph : h });
  }
  out.setProducer('Ionity MCP PDFPilot');
  return { bytes: await out.save({ useObjectStreams: true }), pages: out.getPageCount() };
}
function sniffImage(b) {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  return '';
}

/* --- invoice template (same layout family as the browser tool) --- */
export async function invoicePdf(d = {}) {
  const cur = { ZAR: 'R', USD: '$', EUR: '€', GBP: '£', AUD: 'A$', CAD: 'C$', NGN: '₦', KES: 'KSh' };
  const sym = cur[d.currency || 'ZAR'] || 'R';
  const money = (n) => `${sym === 'R' ? 'R ' : sym}${(Number(n) || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const items = Array.isArray(d.items) && d.items.length ? d.items : [{ desc: 'Professional services', qty: 1, rate: 0 }];
  const sub = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0);
  const disc = Math.min(sub, Math.max(0, Number(d.discount) || 0));
  const taxable = sub - disc;
  const taxRate = Number(d.taxRate ?? 0);
  const tax = d.taxOn === false ? 0 : taxable * (taxRate / 100);
  const total = taxable + tax;
  const doc = await PDFDocument.create();
  const F = { R: await doc.embedFont(StandardFonts.Helvetica), B: await doc.embedFont(StandardFonts.HelveticaBold) };
  const ink = rgb(0.08, 0.09, 0.14), muted = rgb(0.35, 0.38, 0.46), line = rgb(0.88, 0.89, 0.93), accent = rgb(0.34, 0.27, 0.89);
  const W = 595.28, H = 841.89, M = 50, CW = W - 2 * M;
  const page = doc.addPage([W, H]);
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent });
  const safe = (s) => String(s ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x00-\xFF]/g, '?');
  const text = (t, x, y, size = 9, font = F.R, color = ink, align = 'left') => {
    const s = safe(t);
    if (align === 'right') x -= font.widthOfTextAtSize(s, size);
    page.drawText(s, { x, y, size, font, color });
  };
  const wrap = (t, size, font, maxW) => {
    const lines = [];
    for (const raw of String(t ?? '').split('\n')) {
      let cur2 = '';
      for (const word of safe(raw).split(/\s+/)) {
        const test = cur2 ? cur2 + ' ' + word : word;
        if (font.widthOfTextAtSize(test, size) <= maxW) cur2 = test;
        else { if (cur2) lines.push(cur2); cur2 = word; }
      }
      lines.push(cur2);
    }
    return lines;
  };
  let y = H - M - 10;
  text(d.fromBiz || d.fromName || 'Your business', M, y, 15, F.B); y -= 18;
  text([d.fromName && d.fromBiz ? d.fromName : '', d.fromEmail, d.fromPhone].filter(Boolean).join('  ·  '), M, y, 8.5, F.R, muted); y -= 6;
  text('INVOICE', W - M, H - M - 28, 26, F.B, accent, 'right');
  text(d.number || 'INV-0001', W - M, H - M - 46, 10, F.R, muted, 'right');
  y -= 16;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: line }); y -= 20;
  const col = (x, w, title, lines) => {
    text(title, x, y, 7.5, F.B, accent); let yy = y - 13;
    for (const l of lines.filter(Boolean).flatMap((t) => wrap(t, 8.8, F.R, w))) { text(l, x, yy, 8.8); yy -= 11.5; }
    return yy;
  };
  const y1 = col(M, CW * 0.34, 'BILLED TO', [d.toName || 'Client', d.toEmail, d.toAddr, d.toVat ? `VAT no: ${d.toVat}` : '']);
  const y2 = col(M + CW * 0.40, CW * 0.30, 'FROM', [d.fromName, d.fromAddr, d.fromVat ? `VAT no: ${d.fromVat}` : '', d.fromReg ? `Reg no: ${d.fromReg}` : '']);
  text('INVOICE DATE', W - M, y, 7.5, F.B, accent, 'right'); text(d.issue || '', W - M, y - 13, 8.8, F.R, ink, 'right');
  text('DUE DATE', W - M, y - 30, 7.5, F.B, accent, 'right'); text(d.due || '', W - M, y - 43, 8.8, F.R, ink, 'right');
  y = Math.min(y1, y2, y - 43) - 18;
  const cx = { qty: M + CW * 0.66, rate: M + CW * 0.82, amt: W - M - 8 };
  page.drawRectangle({ x: M, y: y - 20, width: CW, height: 22, color: accent });
  text('DESCRIPTION', M + 8, y - 13, 7.8, F.B, rgb(1, 1, 1));
  text('QTY', cx.qty, y - 13, 7.8, F.B, rgb(1, 1, 1), 'right');
  text('RATE', cx.rate, y - 13, 7.8, F.B, rgb(1, 1, 1), 'right');
  text('AMOUNT', cx.amt, y - 13, 7.8, F.B, rgb(1, 1, 1), 'right');
  y -= 22;
  for (const it of items) {
    const lines = wrap(it.desc || 'Item', 9, F.R, CW * 0.6 - 8);
    const rowH = Math.max(18, lines.length * 11.5 + 7);
    let ly = y - 12;
    for (const l of lines) { text(l, M + 8, ly, 9); ly -= 11.5; }
    const amt = (Number(it.qty) || 0) * (Number(it.rate) || 0);
    text(String(Number(it.qty) || 0), cx.qty, y - 12, 9, F.R, ink, 'right');
    text(money(it.rate), cx.rate, y - 12, 9, F.R, ink, 'right');
    text(money(amt), cx.amt, y - 12, 9, F.R, ink, 'right');
    y -= rowH;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: line });
  }
  y -= 12;
  const tx0 = M + CW * 0.58, tx1 = W - M - 8;
  const trow = (label, val, bold = false) => {
    if (bold) { page.drawRectangle({ x: tx0 - 8, y: y - 22, width: tx1 - tx0 + 16, height: 26, color: rgb(0.965, 0.965, 0.985) }); page.drawRectangle({ x: tx0 - 8, y: y - 22, width: 3, height: 26, color: accent }); }
    text(label, tx0, y - 13, bold ? 10.5 : 9, bold ? F.B : F.R, bold ? ink : muted);
    text(val, tx1, y - 13, bold ? 11.5 : 9, bold ? F.B : F.R, ink, 'right');
    y -= bold ? 32 : 17;
  };
  trow('Subtotal', money(sub));
  if (disc) trow('Discount', '-' + money(disc));
  if (tax) trow(d.taxLabel || `VAT @ ${taxRate}%`, money(tax));
  trow('Total due', money(total), true);
  for (const [title, body] of [['PAYMENT DETAILS', d.pay], ['NOTES', d.notes], ['TERMS', d.terms]]) {
    if (!body) continue;
    y -= 6; text(title, M, y, 7.5, F.B, accent); y -= 13;
    for (const l of wrap(body, 8.8, F.R, CW * 0.52)) { text(l, M, y, 8.8); y -= 11.5; }
  }
  page.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.6, color: line });
  text(`Invoice ${safe(d.number || 'INV-0001')} · ${safe(d.fromBiz || d.fromName || '')} · Made with PDFPilot (pdf.ionity.co.za)`, M, 28, 7.5, F.R, muted);
  doc.setTitle(`Invoice ${d.number || 'INV-0001'}`); doc.setAuthor(d.fromBiz || d.fromName || 'Ionity');
  return { bytes: await doc.save(), total };
}
