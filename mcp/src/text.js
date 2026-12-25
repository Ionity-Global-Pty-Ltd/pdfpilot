/* Text extraction for the Ionity MCP hub. Reads each page's content streams (inflating FlateDecode with fflate)
   and pulls the text-showing operators (Tj, TJ, ', "). Covers the common single-byte encodings (WinAnsi/Stan-dard). */
import { inflateSync, unzlibSync } from 'fflate';
import { PDFDocument, PDFArray, PDFStream, PDFName, PDFRef } from 'pdf-lib';

const OP_START = /BT/;

const unescape = (t) => t
  .replace(/\\\r?\n/g, '')
  .replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c]))
  .replace(/\\([0-7]{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));

/* Parse one content stream (latin1 string) into text. */
export function textFromContentStream(s) {
  if (!s || !OP_START.test(s)) return '';
  let out = '';
  const reBlock = /\bBT\b([\s\S]*?)\bET\b/g;
  let b;
  while ((b = reBlock.exec(s))) {
    const blk = b[1];
    let i = 0;
    const n = blk.length;
    let pending = undefined, pendingArr = null;
    const readStr = () => {
      // at '(' - read a PDF literal string
      let depth = 1, j = i + 1, buf = '';
      while (j < n && depth > 0) {
        const ch = blk[j];
        if (ch === '\\') { buf += ch + (blk[j + 1] || ''); j += 2; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') { depth--; if (depth === 0) { j++; break; } }
        buf += ch; j++;
      }
      i = j;
      return unescape(buf);
    };
    const token = () => {
      while (i < n && /\s/.test(blk[i])) i++;
      if (i >= n) return null;
      const c = blk[i];
      if (c === '(') return { t: 'str', v: readStr() };
      if (c === '<' && blk[i + 1] !== '<') {
        const j = blk.indexOf('>', i);
        const hex = blk.slice(i + 1, j < 0 ? n : j).replace(/\s+/g, '');
        i = (j < 0 ? n : j) + 1;
        let v = '';
        for (let k = 0; k + 1 < hex.length; k += 2) v += String.fromCharCode(parseInt(hex.slice(k, k + 2), 16));
        return { t: 'str', v };
      }
      if (c === '[') {
        i++;
        const arr = [];
        for (;;) {
          while (i < n && /\s/.test(blk[i])) i++;
          if (i >= n || blk[i] === ']') { if (i < n) i++; break; }
          const tk = token();
          if (!tk) break;
          arr.push(tk);
        }
        return { t: 'arr', v: arr };
      }
      if (c === '/') { // name
        let j = i + 1;
        while (j < n && !/[\s\[\]()<>\/]/.test(blk[j])) j++;
        const v = blk.slice(i, j); i = j;
        return { t: 'name', v };
      }
      let j = i;
      while (j < n && !/[\s\[\]()<>\/]/.test(blk[j])) j++;
      if (j === i) j = i + 1;
      const w = blk.slice(i, j); i = j;
      if (/^[-+]?\d*\.?\d+$/.test(w)) return { t: 'num', v: Number(w) };
      return { t: 'op', v: w };
    };
    for (;;) {
      const tk = token();
      if (!tk) break;
      if (tk.t === 'op') {
        if (tk.v === 'Tj' || tk.v === "'" || tk.v === '"') {
          if (pending !== undefined) { if (tk.v !== 'Tj') out += '\n'; out += pending; pending = undefined; }
        } else if (tk.v === 'TJ') {
          if (pendingArr) {
            let line = '';
            for (const e of pendingArr) { if (e.t === 'str') line += e.v; else if (e.t === 'num' && e.v < -180) line += ' '; }
            out += line; pendingArr = null;
          }
        } else if (tk.v === 'T*' || tk.v === 'Td' || tk.v === 'TD' || tk.v === 'Tm') {
          pending = undefined; pendingArr = null;
          out = out.replace(/[ \t]+$/, '') + '\n';
        }
      } else if (tk.t === 'str') pending = tk.v;
      else if (tk.t === 'arr') pendingArr = tk.v;
    }
    out += '\n';
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function streamBytes(doc, stream) {
  let raw = stream.getContents();
  let flate = true;
  try {
    const f = stream.dict.get(PDFName.of('Filter'));
    if (f) {
      const name = f.toString();
      flate = name.includes('Flate');
    }
  } catch { flate = true; }
  if (flate) { try { raw = unzlibSync(raw); } catch { try { raw = inflateSync(raw); } catch { /* not flate-compressed */ } } }
  return raw;
}

/* Extract per-page text. Returns [{ page, text }]. */
export async function extractText(pdfBytes) {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const pages = doc.getPages();
  const ctx = doc.context;
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    let text = '';
    try {
      const node = pages[i].node;
      const contents = node.Contents();
      const refs = [];
      const pushObj = (o) => {
        const obj = o instanceof PDFRef ? ctx.lookup(o) : o;
        if (!obj) return;
        if (obj instanceof PDFArray || (Array.isArray(obj))) {
          for (let k = 0; k < obj.size(); k++) pushObj(obj.get(k));
        } else if (obj instanceof PDFStream || typeof obj.getContents === 'function') {
          refs.push(obj);
        }
      };
      pushObj(contents);
      const chunks = refs.map((st) => new TextDecoder('latin1').decode(streamBytes(doc, st)));
      text = textFromContentStream(chunks.join('\n'));
    } catch { text = ''; }
    out.push({ page: i + 1, text });
  }
  return out;
}
