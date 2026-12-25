/**
 * Ionity MCP hub - mcp.ionity.co.za (Cloudflare Worker, D1 "pdfpilot-mcp", KV "pdfpilot-mcp-jobs").
 *
 * One endpoint that contains all Ionity tools for AI agents:
 *   POST /pdfpilot/mcp   PDFPilot tools (sign-less PDF processing: merge, split, extract/delete/rotate, compress preserve,
 *                        images->PDF, PDF->text, invoice PDF, fetch a PDF by URL, job artifacts)   [Bearer Firebase ID token | mpk_ API key]
 *   POST /seo/mcp        SEOPilot MCP (federated proxy to https://seo.ionity.co.za/api/mcp)     [Bearer forwarded]
 *   POST /scope/mcp      Scope MCP (federated proxy to https://scope.ionity.co.za/mcp)         [Bearer forwarded]
 *   GET  /               hub directory JSON
 *   GET  /health         health
 *   GET  /api/jobs/:id   job record (owner only)          GET /api/bin/:id  artifact download (owner only)
 *   POST /api/fetch      fetch a public PDF/image URL through the stream-only proxy (returns base64) [auth]
 *   GET  /.well-known/mcp.json, /.well-known/agent-card.json, /.well-known/ard.json
 *   POST /admin/keys     create an MCP API key (admin token)   DELETE /admin/keys/:id   revoke
 *
 * Protocol: stateless Streamable HTTP JSON-RPC 2.0 (POST only; GET returns 405), content-type application/json.
 */
import { authenticate, AuthError, ensureSchema, randomId } from './auth.js';
import * as pdf from './pdf.js';
import { extractText } from './text.js';

const SERVER_INFO = { name: 'ionity-mcp', title: 'Ionity MCP Hub - PDFPilot, SEOPilot & Scope tools for AI agents', version: '1.0.1' };
const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_B64 = 9 * 1024 * 1024;      // ~6.7 MB PDF per input on the JSON-RPC body
const JOB_TTL_MS = 24 * 3600 * 1000;   // artifacts live 24 h in D1

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, X-MCP-Key',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};
const J = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

/* ------------------------------------------------------------------ tool catalog */
const T = (name, title, description, props, required = [], extra = {}) => ({
  name, title, description,
  inputSchema: { type: 'object', properties: props, required, additionalProperties: false },
  annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  ...extra,
});

const PDF_TOOLS = [
  T('pdfpilot_info', 'PDFPilot info', 'Describe the PDFPilot tools, limits, privacy posture (files stay on the device; MCP inputs are processed in-memory at the edge and never stored unless you ask for a job artifact) and how to get a token.', {}),
  T('pdfpilot_sign_token_qr', 'Sign helper (placement spec)', 'Explain how to sign a PDF: returns a signing placement specification ({page,x,y,w,h} in 0..1 page fractions) that the browser Sign PDF tool (https://pdf.ionity.co.za/sign-pdf/) applies. The browser tool can also sign with the built-in IONITY sign logo (node mark + IONITY wordmark + SIGNED) and place the signature, a "Signed" mark or a date on selected text segments. The edge does not hold private signing keys; PDFPilot signatures are visible-signature confirmations.', {
    file_name: { type: 'string' }, signer_name: { type: 'string' }, page: { type: 'integer', minimum: 1 }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' },
  }, []),
  T('pdfpilot_merge', 'Merge PDFs', 'Merge 2+ PDFs (base64) into one PDF. Returns base64 PDF (up to ~4 MB output) or a job id + download URL for larger files.', {
    pdfs_base64: { type: 'array', items: { type: 'string' }, description: 'PDF files as base64 strings, in merge order' },
    urls: { type: 'array', items: { type: 'string' }, description: 'Public http(s) URLs of PDFs to fetch and merge' },
    filename: { type: 'string' },
  }, []),
  T('pdfpilot_compress_preserve', 'Compress PDF (preserve)', 'Lossless "Preserve" compression: re-saves the PDF with FlateDecode object streams; text, links and bookmarks stay intact. In the browser (https://pdf.ionity.co.za/?tool=compress#workspace) the same tool adds Good / Balanced / Small / Aggressive presets and an Auto target size in KB. (Image-based Aggressive compression runs in the browser tool.)', {
    pdf_base64: { type: 'string' }, url: { type: 'string' }, filename: { type: 'string' },
  }, []),
  T('pdfpilot_pages', 'Edit pages (extract, delete, rotate, reorder)', 'One PDF operation: extract pages (e.g. "1,3-5"), delete pages, rotate by 90/180/270, or reorder ("3,1,2").', {
    pdf_base64: { type: 'string' }, url: { type: 'string' }, filename: { type: 'string' },
    extract: { type: 'string', description: 'Pages to keep, e.g. "1,3-5"' },
    delete: { type: 'string', description: 'Pages to remove, e.g. "2,4-6"' },
    rotate: { type: 'integer', description: 'Degrees: 90, 180 or 270' },
    order: { type: 'string', description: 'New page order, e.g. "3,1,2"' },
  }, []),
  T('pdfpilot_split', 'Split PDF', 'Split a PDF into single pages (mode=single) or by ranges (mode=ranges, ranges="1-3 | 4-8 | 9"). Returns a ZIP (base64) or a job artifact for large files.', {
    pdf_base64: { type: 'string' }, url: { type: 'string' }, filename: { type: 'string' },
    mode: { type: 'string', enum: ['single', 'ranges'] }, ranges: { type: 'string' },
  }, []),
  T('pdfpilot_images_to_pdf', 'Images to PDF', 'Convert JPG/PNG images (base64, up to 20) into one PDF. Page size a4 | letter | image; fit inside page or fill.', {
    images: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, base64: { type: 'string' } }, required: ['base64'] } },
    urls: { type: 'array', items: { type: 'string' } },
    page_size: { type: 'string', enum: ['a4', 'letter', 'image'] }, fit: { type: 'string', enum: ['fit', 'fill'] }, filename: { type: 'string' },
  }, []),
  T('pdfpilot_pdf_to_text', 'PDF to text', 'Extract the selectable text layer page by page (Tj/TJ operators). Scanned pages return empty text (no OCR at the edge).', {
    pdf_base64: { type: 'string' }, url: { type: 'string' }, pages: { type: 'string', description: 'Optional page range, e.g. "1-3, 5"' },
  }, []),
  T('pdfpilot_invoice', 'Invoice PDF (freelance template)', 'Generate a clean vector invoice PDF from the freelancer template (custom logo not included at the edge): from/bill-to, line items, discount, VAT, payment details, notes, terms. Currency default ZAR.', {
    number: { type: 'string' }, issue: { type: 'string' }, due: { type: 'string' }, currency: { type: 'string', description: 'ZAR (default), USD, EUR, GBP, AUD, CAD, NGN, KES' },
    from_name: { type: 'string' }, from_biz: { type: 'string' }, from_email: { type: 'string' }, from_phone: { type: 'string' }, from_addr: { type: 'string' }, from_vat: { type: 'string' }, from_reg: { type: 'string' },
    to_name: { type: 'string' }, to_email: { type: 'string' }, to_addr: { type: 'string' }, to_vat: { type: 'string' },
    items: { type: 'array', items: { type: 'object', properties: { desc: { type: 'string' }, qty: { type: 'number' }, rate: { type: 'number' } } } },
    tax_on: { type: 'boolean' }, tax_rate: { type: 'number' }, tax_label: { type: 'string' }, discount: { type: 'number' },
    pay: { type: 'string' }, notes: { type: 'string' }, terms: { type: 'string' },
  }, []),
  T('pdfpilot_job_status', 'Get job artifact', 'Fetch a job produced by an earlier tool call (job_id): status, size, sha-256 and a download URL. Job artifacts expire after 24 hours.', { job_id: { type: 'string' } }, ['job_id']),
  T('pdfpilot_site_audit', 'PDFPilot site audit', 'Live health/SEO check of https://pdf.ionity.co.za: HTTP status, title, canonical, JSON-LD types, robots/sitemap/llms discovery, IndexNow key, MCP endpoint.', {}),
];

const PROMPTS = [
  { name: 'sign_pdf_guide', description: 'How to sign a PDF with PDFPilot (browser tool: draw, type, IONITY sign logo or upload; place on the page or on a selected text segment) and what the MCP can and cannot do for signing.', arguments: [] },
  { name: 'invoice_from_notes', description: 'Turn a short description of work into pdfpilot_invoice arguments.', arguments: [{ name: 'notes', description: 'Description of work, hours, rates', required: true }] },
];

const textResult = (text, structured, isError = false) => ({ content: [{ type: 'text', text }], ...(structured ? { structuredContent: structured } : {}), ...(isError ? { isError: true } : {}) });
const errorResponse = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
class RpcError extends Error { constructor(code, message) { super(message); this.code = code; } }

/* ------------------------------------------------------------------ helpers */
function fmtBytes(n) { return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`; }
function getArgPdf(args) {
  if (typeof args.pdf_base64 === 'string' && args.pdf_base64.trim()) {
    const bytes = pdf.b64ToBytes(args.pdf_base64);
    if (bytes.length > MAX_B64) throw new Error(`PDF too large for one MCP call (${fmtBytes(bytes.length)}; limit ~6.7 MB). Use the browser tool at https://pdf.ionity.co.za for bigger files.`);
    return { bytes, name: args.filename || 'document.pdf' };
  }
  if (typeof args.url === 'string' && args.url.trim()) return { bytes: null, name: args.filename || 'download.pdf', url: args.url.trim() };
  throw new Error('Provide pdf_base64 or url.');
}
async function pdfBytes(args, env) {
  const p = getArgPdf(args);
  if (p.bytes) return { bytes: p.bytes, name: p.name };
  const r = await fetchPdfUrl(p.url, env);
  return { bytes: r.bytes, name: p.name && p.name !== 'download.pdf' ? p.name : r.name };
}
async function sha256hex(bytes) {
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* Stream-only SSRF-guarded fetch of a public PDF/image URL (same rules as pdf.ionity.co.za/api/proxy). */
function blockedHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return true;
  if (h === 'metadata.google.internal' || h === 'metadata.goog' || h === 'instance-data') return true;
  if (h.includes(':')) { if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb') || h.startsWith('ff')) return true; if (h.startsWith('::ffff:')) return blockedHost(h.slice(7)); return false; }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  return false;
}
export async function fetchUrlBytes(rawUrl) {
  let u;
  try { u = new URL(rawUrl); } catch { throw new Error('Bad link - pass a full http(s) URL.'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https links are supported.');
  if (blockedHost(u.hostname)) throw new Error('That address is not allowed.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let res;
  try {
    res = await fetch(u.href, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; IonityMCP/1.0; +https://mcp.ionity.co.za/)', accept: 'application/pdf,image/*;q=0.9,*/*;q=0.5' }, signal: ctrl.signal });
  } catch { clearTimeout(timer); throw new Error('The link could not be reached (timeout or network error).'); }
  clearTimeout(timer);
  if (!res.ok) throw new Error(`The link returned HTTP ${res.status}.`);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > 30 * 1024 * 1024) throw new Error('That file is larger than the 30 MB MCP limit.');
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 30 * 1024 * 1024) throw new Error('That file is larger than the 30 MB MCP limit.');
  const name = decodeURIComponent((new URL(res.url || u.href)).pathname.split('/').pop() || 'download') || 'download';
  return { bytes: buf, name, type: res.headers.get('content-type') || '' };
}
const fetchPdfUrl = fetchUrlBytes;

/* Store an artifact (job) in D1 and return { job_id, url, bytes, sha256 } */
async function saveJob(env, user, tool, name, mime, bytes, meta = {}) {
  await ensureSchema(env);
  const id = randomId('job_', 10);
  const binId = randomId('bin_', 10);
  const now = Date.now();
  const exp = now + JOB_TTL_MS;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO jobs (id, uid, tool, status, name, created_at, expires_at, meta) VALUES (?,?,?,?,?,?,?,?)').bind(id, user.uid, tool, 'done', name, now, exp, JSON.stringify(meta)),
    env.DB.prepare('INSERT INTO binaries (id, job_id, name, mime, bytes, size) VALUES (?,?,?,?,?,?)').bind(binId, id, name, mime, bytes, bytes.length),
  ]);
  const sha = await sha256hex(bytes);
  return { job_id: id, bin_id: binId, url: `https://mcp.ionity.co.za/api/bin/${binId}`, size: bytes.length, sha256: sha, expires_at: new Date(exp).toISOString() };
}

/* Return small outputs inline as base64; larger outputs become a job artifact. */
async function deliver(env, user, tool, name, mime, bytes, extra = {}) {
  const LIMIT = 3.5 * 1024 * 1024; // inline base64 limit (keeps JSON-RPC responses small)
  const sha = await sha256hex(bytes);
  if (bytes.length <= LIMIT) {
    return {
      structured: { ok: true, tool, filename: name, mime, size: bytes.length, size_human: fmtBytes(bytes.length), sha256: sha, encoding: 'base64', base64: pdf.bytesToB64(bytes), ...extra },
      text: `${tool}: ${name} (${fmtBytes(bytes.length)}, sha256 ${sha.slice(0, 16)}…). Base64 PDF/ZIP is in structuredContent.base64. ${extra.note || ''}`.trim(),
    };
  }
  const job = await saveJob(env, user, tool, name, mime, bytes, extra);
  return {
    structured: { ok: true, tool, filename: name, mime, size: bytes.length, size_human: fmtBytes(bytes.length), sha256: sha, too_large_for_inline: true, ...job, ...extra },
    text: `${tool}: ${name} is ${fmtBytes(bytes.length)} - too large to return inline. Job ${job.job_id} stored for 24 h: download with GET ${job.url} (Authorization: Bearer <same token>) or call pdfpilot_job_status with {"job_id":"${job.job_id}"}.`,
  };
}

/* ------------------------------------------------------------------ PDFPilot tool runner */
async function runPdfTool(name, args, env, user) {
  switch (name) {
    case 'pdfpilot_info':
      return textResult(
        'PDFPilot MCP (Ionity). Tools: pdfpilot_merge, pdfpilot_compress_preserve, pdfpilot_pages (extract/delete/rotate/order), pdfpilot_split, pdfpilot_images_to_pdf (JPG/PNG), pdfpilot_pdf_to_text, pdfpilot_invoice, pdfpilot_job_status, pdfpilot_site_audit, pdfpilot_sign_token_qr. Inputs are base64 or public URLs (max ~6.7 MB per PDF, 20 images); outputs under 3.5 MB come back inline as base64, larger outputs become 24 h job artifacts. Everything is processed in memory at the edge and is never stored unless a job artifact is created. For the full in-browser tools (sign with your own signature, aggressive compression, PDF->images, WebP/AVIF/HEIC) use https://pdf.ionity.co.za.',
        { server: SERVER_INFO, tools: PDF_TOOLS.map((t) => t.name), limits: { max_base64_bytes: MAX_B64, inline_output_limit: 3.5 * 1024 * 1024, job_ttl_seconds: 86400, url_fetch_max_bytes: 30 * 1024 * 1024 }, auth: { firebase_id_token_projects: ['ionity-taxpilot', 'scope-ionity', 'ionity-seopilot'], api_keys: 'mpk_<id>_<secret>' }, web: 'https://pdf.ionity.co.za', user: user ? { email: user.email, project: user.project } : null });
    case 'pdfpilot_sign_token_qr': {
      const spec = { file_name: args.file_name || 'document.pdf', signer_name: args.signer_name || '', page: Math.max(1, Number(args.page) || 1), x: clamp01(args.x ?? 0.55), y: clamp01(args.y ?? 0.74), w: clamp01(args.w ?? 0.34), h: clamp01(args.h ?? 0.12), stamp: 'Digitally signed by <signer_name> · date time · pdf.ionity.co.za', note: 'Apply in the browser: https://pdf.ionity.co.za/sign-pdf/ (draw, type or upload a signature, click the page, sign & download).' };
      return textResult(`Sign placement spec for ${spec.file_name}: page ${spec.page}, x=${spec.x} y=${spec.y} w=${spec.w} h=${spec.h} (fractions of the page, origin top-left). The edge MCP cannot hold private signing keys; open https://pdf.ionity.co.za/sign-pdf/ to draw/type/upload a signature and place it at these coordinates.`, spec);
    }
    case 'pdfpilot_merge': {
      const inputs = [];
      for (const b of args.pdfs_base64 || []) { const bytes = pdf.b64ToBytes(b); if (bytes.length > MAX_B64) throw new Error('A PDF is too large for one MCP call (~6.7 MB limit).'); inputs.push({ bytes }); }
      for (const u of args.urls || []) { const r = await fetchUrlBytes(u); inputs.push({ bytes: r.bytes }); }
      if (inputs.length < 2) throw new Error('Provide at least 2 PDFs across pdfs_base64 and/or urls.');
      if (inputs.length > 20) throw new Error('Merge up to 20 PDFs per call.');
      const { bytes, pages } = await pdf.mergePdfs(inputs);
      const d = await deliver(env, user, name, args.filename || 'merged.pdf', 'application/pdf', bytes, { pages, inputs: inputs.length });
      return textResult(d.text, d.structured);
    }
    case 'pdfpilot_compress_preserve': {
      const { bytes } = await pdfBytes(args, env);
      const r = await pdf.compressPreserve(bytes);
      const d = await deliver(env, user, name, baseName(args.filename || 'document') + '-preserved.pdf', 'application/pdf', r.bytes, { original_size: r.original, saved_bytes: r.original - r.size, note: r.size >= r.original ? 'Already optimised: output is not smaller. Use the browser tool Aggressive mode for image-heavy scans.' : '' });
      return textResult(d.text, d.structured);
    }
    case 'pdfpilot_pages': {
      const { bytes } = await pdfBytes(args, env);
      const r = await pdf.pageOp(bytes, { extractPages: args.extract ?? null, deletePages: args.delete ?? null, rotate: Number(args.rotate) || 0, order: args.order ? pdf.parseRange(args.order, 9999) : null });
      const d = await deliver(env, user, name, baseName(args.filename || 'document') + '-edited.pdf', 'application/pdf', r.bytes, { pages: r.pages });
      return textResult(d.text, d.structured);
    }
    case 'pdfpilot_split': {
      const { bytes } = await pdfBytes(args, env);
      const r = await pdf.splitPdf(bytes, { mode: args.mode || 'single', ranges: args.ranges || null });
      const d = await deliver(env, user, name, baseName(args.filename || 'document') + '-split.zip', 'application/zip', r.bytes, { parts: r.parts, names: r.names });
      return textResult(d.text, d.structured);
    }
    case 'pdfpilot_images_to_pdf': {
      const images = [];
      for (const im of args.images || []) images.push({ bytes: pdf.b64ToBytes(im.base64), name: im.name || 'image', kind: im.kind });
      for (const u of args.urls || []) { const r = await fetchUrlBytes(u); images.push({ bytes: r.bytes, name: r.name }); }
      if (!images.length) throw new Error('Provide images (base64) and/or urls.');
      if (images.length > 20) throw new Error('Up to 20 images per call.');
      const r = await pdf.imagesToPdf(images, { pageSize: args.page_size || 'a4', fit: args.fit || 'fit' });
      const d = await deliver(env, user, name, args.filename || 'images.pdf', 'application/pdf', r.bytes, { pages: r.pages, images: images.length });
      return textResult(d.text, d.structured);
    }
    case 'pdfpilot_pdf_to_text': {
      const { bytes } = await pdfBytes(args, env);
      const pagesAll = await extractText(bytes);
      let pages = pagesAll;
      if (args.pages) { const sel = new Set(pdf.parseRange(args.pages, pagesAll.length)); pages = pagesAll.filter((p) => sel.has(p.page)); }
      const body = pages.map((p) => `--- Page ${p.page} ---\n${p.text}`).join('\n\n').trim();
      const empty = pages.filter((p) => !p.text).map((p) => p.page);
      return textResult(
        body || 'No selectable text found (the pages may be scanned images - no OCR at the edge; use the browser tool or an OCR step).',
        { pages: pages.length, characters: body.length, words: body.trim() ? body.trim().split(/\s+/).length : 0, empty_pages: empty, text: body },
      );
    }
    case 'pdfpilot_invoice': {
      const r = await pdf.invoicePdf({ number: args.number, issue: args.issue, due: args.due, currency: args.currency, fromName: args.from_name, fromBiz: args.from_biz, fromEmail: args.from_email, fromPhone: args.from_phone, fromAddr: args.from_addr, fromVat: args.from_vat, fromReg: args.from_reg, toName: args.to_name, toEmail: args.to_email, toAddr: args.to_addr, toVat: args.to_vat, items: args.items, taxOn: args.tax_on, taxRate: args.tax_rate, taxLabel: args.tax_label, discount: args.discount, pay: args.pay, notes: args.notes, terms: args.terms });
      const num = String(args.number || 'INV-0001').replace(/[^\w.-]+/g, '-');
      const d = await deliver(env, user, name, `${num}-invoice.pdf`, 'application/pdf', r.bytes, { total: r.total, currency: args.currency || 'ZAR' });
      return textResult(d.text, d.structured);
    }
    case 'pdfpilot_job_status': {
      await ensureSchema(env);
      const job = await env.DB.prepare('SELECT id, uid, tool, status, name, created_at, expires_at, meta FROM jobs WHERE id = ?').bind(String(args.job_id || '')).first();
      if (!job) throw new Error('Job not found or expired (artifacts live 24 h).');
      if (job.uid !== user.uid) throw new Error('Job belongs to another user.');
      const bin = await env.DB.prepare('SELECT id, name, mime, size FROM binaries WHERE job_id = ?').bind(job.id).first();
      const expired = job.expires_at < Date.now();
      return textResult(`Job ${job.id}: ${job.status} · ${job.name || ''} · ${bin ? fmtBytes(bin.size) : ''}${expired ? ' · EXPIRED' : ` · download https://mcp.ionity.co.za/api/bin/${bin?.id || ''} (Authorization: Bearer <same token>)`}`, { ...job, meta: safeJson(job.meta), bin: bin || null, url: bin && !expired ? `https://mcp.ionity.co.za/api/bin/${bin.id}` : null, expired });
    }
    case 'pdfpilot_site_audit': {
      const r = await siteAudit(env.PDFPILOT_URL || 'https://pdf.ionity.co.za');
      return textResult(`PDFPilot site audit: GEO ${r.geoScore ?? '?'} / POPIA ${r.popiaScore ?? '?'} (SEOPilot audit) · home HTTP ${r.homeStatus} · title "${r.title}" · JSON-LD ${r.ldTypes.join(', ')} · robots ${r.robots.status} · sitemap ${r.sitemap.status} (${r.sitemap.urls} URLs) · llms.txt ${r.llms.status} · IndexNow key ${r.indexnowKey.status} · MCP endpoint https://mcp.ionity.co.za/pdfpilot/mcp`, r);
    }
    default:
      throw new RpcError(-32602, `Unknown tool: ${name}`);
  }
}
function clamp01(v) { const n = Number(v); return isNaN(n) ? 0 : Math.max(0, Math.min(1, n)); }
function baseName(n) { return String(n || 'document').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || 'document'; }
function safeJson(s) { try { return s ? JSON.parse(s) : null; } catch { return null; } }

async function siteAudit(base) {
  const out = { base, homeStatus: 0, title: '', ldTypes: [] };
  const get = async (u) => { try { return await fetch(u, { headers: { 'user-agent': 'IonityMCP-audit/1.0' } }); } catch { return null; } };
  const home = await get(base + '/');
  if (home) {
    out.homeStatus = home.status;
    const html = await home.text();
    out.title = (html.match(/<title>([^<]*)/) || [])[1] || '';
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { const j = JSON.parse(m[1]); for (const g of j['@graph'] || [j]) for (const t of [].concat(g['@type'] || [])) if (!out.ldTypes.includes(t)) out.ldTypes.push(t); } catch { /* ignore */ }
    }
  }
  const [robots, sm, llms, key] = await Promise.all([
    get(base + '/robots.txt'),
    get(base + '/sitemap.xml').then(async (r) => ({ r, t: r ? await r.text() : '' })),
    get(base + '/llms.txt'),
    get(base + '/zzlkced0a9x8ukuxlckl2gw79cbf0nwg.txt'),
  ]);
  out.robots = { status: robots ? robots.status : 0 };
  out.sitemap = { status: sm.r ? sm.r.status : 0, urls: (sm.t.match(/<loc>/g) || []).length };
  out.llms = { status: llms ? llms.status : 0 };
  out.indexnowKey = { status: key ? key.status : 0 };
  const audit = await fetch('https://seo.ionity.co.za/api/audit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ targetUrl: base + '/' }) }).then((r) => r.json()).catch(() => null);
  if (audit) { out.geoScore = audit.geoScore; out.popiaScore = audit.popiaScore; }
  out.title = out.title.replace(/&amp;/g, '&');
  return out;
}

/* ------------------------------------------------------------------ JSON-RPC dispatch */
async function handleOne(msg, env, user) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return errorResponse(msg?.id, -32600, 'Invalid JSON-RPC 2.0 request');
  const isNotification = msg.id === undefined || msg.id === null;
  const { id, method, params } = msg;
  // notifications (initialized, cancelled, ...) -> no response
  if (isNotification) return null;
  try {
    if (method === 'initialize') {
      const requested = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '';
      return { jsonrpc: '2.0', id, result: {
        protocolVersion: SUPPORTED_PROTOCOLS.includes(requested) ? requested : '2025-06-18',
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { subscribe: false, listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: 'Ionity MCP Hub (mcp.ionity.co.za). Use the pdfpilot_* tools for PDF work: merge, split, extract/delete/rotate pages, compress (preserve), images to PDF (JPG/PNG), PDF to text, invoice PDF, job artifacts, site audit. Inputs are base64 or public URLs. Sign-in: send your Google/Firebase ID token as Authorization: Bearer <token> (projects ionity-taxpilot, scope-ionity or ionity-seopilot) or an MCP API key mpk_.... Tools that touch files require auth; pdfpilot_info explains limits. For full in-browser tools (draw/type/upload signatures, aggressive compression, PDF to images, WebP/AVIF/HEIC, logo invoices) point people to https://pdf.ionity.co.za. Other Ionity MCPs are federated at /seo/mcp and /scope/mcp.',
      } };
    }
    if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
    if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: PDF_TOOLS } };
    if (method === 'resources/list') return { jsonrpc: '2.0', id, result: { resources: [
      { uri: 'https://pdf.ionity.co.za/llms.txt', name: 'PDFPilot llms.txt', mimeType: 'text/markdown', description: 'PDFPilot AI index' },
      { uri: 'https://pdf.ionity.co.za/llms-full.txt', name: 'PDFPilot full dossier', mimeType: 'text/markdown' },
      { uri: 'https://mcp.ionity.co.za/.well-known/mcp.json', name: 'Hub manifest', mimeType: 'application/json' },
    ] } };
    if (method === 'prompts/list') return { jsonrpc: '2.0', id, result: { prompts: PROMPTS } };
    if (method === 'prompts/get') {
      if (params?.name === 'sign_pdf_guide') return { jsonrpc: '2.0', id, result: { description: 'Sign a PDF with PDFPilot', messages: [{ role: 'user', content: { type: 'text', text: 'How do I sign this PDF? Walk me through PDFPilot: open https://pdf.ionity.co.za/sign-pdf/, drop the PDF, draw/type/upload my signature, click the page to place it, then download.' } }] } };
      if (params?.name === 'invoice_from_notes') return { jsonrpc: '2.0', id, result: { description: 'Invoice from notes', messages: [{ role: 'user', content: { type: 'text', text: `From these notes: "${params?.arguments?.notes || ''}" build pdfpilot_invoice arguments (items with desc/qty/rate, tax_rate 15 if VAT applies, currency ZAR unless stated) and call pdfpilot_invoice.` } }] } };
      return errorResponse(id, -32602, 'Unknown prompt');
    }
    if (method === 'logging/setLevel') return { jsonrpc: '2.0', id, result: {} };
    if (method === 'tools/call') {
      const name = params?.name;
      const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      if (typeof name !== 'string') throw new RpcError(-32602, 'Tool name is required');
      if (!PDF_TOOLS.some((t) => t.name === name)) throw new RpcError(-32602, `Unknown tool: ${name}`);
      // auth required for every tool that touches files or user data; pdfpilot_info and site audit stay open
      const openTools = name === 'pdfpilot_info' || name === 'pdfpilot_site_audit' || name === 'pdfpilot_sign_token_qr';
      if (!openTools && !user) throw new AuthError('Sign in with Google (Firebase ID token) or use an MCP API key for this tool: Authorization: Bearer <token>', 401, 'UNAUTHENTICATED');
      try {
        const result = await runPdfTool(name, args, env, user);
        usage(env, user, name, 1).catch(() => {});
        return { jsonrpc: '2.0', id, result };
      } catch (e) {
        usage(env, user, name, 0).catch(() => {});
        if (e instanceof RpcError) throw e;
        const msg = e?.message || 'Tool execution failed';
        if (e instanceof AuthError) return { jsonrpc: '2.0', id, result: textResult(`Error: ${msg}`, { code: e.code, status: e.status }, true) };
        return { jsonrpc: '2.0', id, result: textResult(`Error: ${msg}`, undefined, true) };
      }
    }
    return errorResponse(id, -32601, `Method not found: ${method}`);
  } catch (e) {
    if (e instanceof RpcError) return errorResponse(id, e.code, e.message);
    return errorResponse(id, -32603, e?.message || 'Internal error');
  }
}
async function usage(env, user, tool, ok) {
  try { await ensureSchema(env); await env.DB.prepare('INSERT INTO usage (uid, email, tool, at, ok) VALUES (?,?,?,?,?)').bind(user?.uid || null, user?.email || null, tool, Date.now(), ok).run(); } catch { /* best effort */ }
}

async function handleMcp(request, env, origin) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET') return new Response(JSON.stringify({ error: 'Use POST /pdfpilot/mcp with JSON-RPC 2.0. This stateless server does not open a GET event stream.', server: SERVER_INFO }), { status: 405, headers: { ...CORS, 'Content-Type': 'application/json', Allow: 'POST, OPTIONS' } });
  if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: { ...CORS, Allow: 'POST, OPTIONS' } });
  const raw = await request.text();
  if (raw.length > 14_000_000) return new Response(JSON.stringify(errorResponse(null, -32600, 'Request too large (max 14 MB)')), { status: 413, headers: { ...CORS, 'Content-Type': 'application/json' } });
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return new Response(JSON.stringify(errorResponse(null, -32700, 'Parse error: invalid JSON')), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } }); }
  const { user, error } = await authenticate(request, env);
  // Light per-IP rate limit (KV counter, 120 requests / minute) so one client cannot exhaust the free worker quota.
  const ip = request.headers.get('cf-connecting-ip') || 'anon';
  if (env.JOBS) {
    try {
      const minute = Math.floor(Date.now() / 60000);
      const key = `rl:${ip}:${minute}`;
      const cur = Number(await env.JOBS.get(key)) || 0;
      if (cur >= 120) return new Response(JSON.stringify(errorResponse(parsed?.id ?? null, -32029, 'Rate limit: 120 requests per minute per IP. Slow down and retry shortly.')), { status: 429, headers: { ...CORS, 'Content-Type': 'application/json', 'Retry-After': '30' } });
      if (cur === 0) await env.JOBS.put(key, '1', { expirationTtl: 120 }); else await env.JOBS.put(key, String(cur + 1), { expirationTtl: 120 });
    } catch { /* KV failure must not block the MCP */ }
  }
  // initialize/ping/tools/list are allowed anonymously; tools/call checks auth per tool
  const isInit = !Array.isArray(parsed) && parsed && ['initialize', 'ping', 'tools/list', 'prompts/list', 'resources/list'].includes(parsed.method);
  if (error && !isInit) {
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: parsed?.id ?? null, error: { code: -32001, message: error.message, data: { code: error.code } } }), { status: 401, headers: { ...CORS, 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' } });
  }
  if (Array.isArray(parsed)) {
    if (!parsed.length) return new Response(JSON.stringify(errorResponse(null, -32600, 'Empty batch')), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
    const responses = (await Promise.all(parsed.map((m) => handleOne(m, env, user)))).filter((r) => r !== null);
    return new Response(JSON.stringify(responses), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' } });
  }
  const response = await handleOne(parsed, env, user);
  if (response === null) return new Response(null, { status: 202, headers: CORS });
  return new Response(JSON.stringify(response), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-06-18' } });
}

/* ------------------------------------------------------------------ federation proxies */
async function proxyMcp(request, env, upstream) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const headers = new Headers();
  const auth = request.headers.get('authorization');
  if (auth) headers.set('authorization', auth);
  const xkey = request.headers.get('x-mcp-key');
  if (xkey) headers.set('x-mcp-key', xkey);
  headers.set('content-type', request.headers.get('content-type') || 'application/json');
  headers.set('accept', request.headers.get('accept') || 'application/json, text/event-stream');
  const init = { method: request.method, headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
  const res = await fetch(upstream, init);
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  h.set('x-ionity-mcp-via', 'mcp.ionity.co.za');
  return new Response(res.body, { status: res.status, headers: h });
}

/* ------------------------------------------------------------------ admin: MCP API keys */
async function adminKeys(request, env, url) {
  const auth = request.headers.get('authorization') || '';
  const admin = env.MCP_ADMIN_TOKEN;
  if (!admin) return J({ error: 'MCP_ADMIN_TOKEN is not configured' }, 503);
  const bearer = auth.replace(/^Bearer\s+/i, '');
  if (!timingSafeEqual(bearer, admin)) return J({ error: 'unauthorized' }, 401);
  await ensureSchema(env);
  if (request.method === 'GET') {
    const rows = await env.DB.prepare('SELECT id, uid, email, name, revoked, created_at, last_used FROM mcp_keys ORDER BY created_at DESC LIMIT 100').all();
    return J({ keys: rows.results });
  }
  if (request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const secret = randomId('', 18);   // 36 hex chars
    const id = randomId('', 5);        // 10 hex chars
    const hash = await sha256hex(new TextEncoder().encode(secret));
    const uid = String(body.uid || 'admin').slice(0, 128), email = String(body.email || '').slice(0, 200), name = String(body.name || 'API key').slice(0, 120);
    await env.DB.prepare('INSERT INTO mcp_keys (id, uid, email, name, hash, revoked, created_at) VALUES (?,?,?,?,?,0,?)').bind(id, uid, email, name, hash, Date.now()).run();
    return J({ ok: true, id, key: `mpk_${id}_${secret}`, note: 'Store this key now - it is only shown once. Use as Authorization: Bearer <key>.' }, 201);
  }
  if (request.method === 'DELETE') {
    const id = url.pathname.split('/').pop();
    await env.DB.prepare('UPDATE mcp_keys SET revoked = 1 WHERE id = ?').bind(id).run();
    return J({ ok: true, revoked: id });
  }
  return J({ error: 'Method not allowed' }, 405);
}
function timingSafeEqual(a, b) {
  const ea = new TextEncoder().encode(String(a)), eb = new TextEncoder().encode(String(b));
  if (ea.length !== eb.length) return false;
  let d = 0; for (let i = 0; i < ea.length; i++) d |= ea[i] ^ eb[i];
  return d === 0;
}

/* ------------------------------------------------------------------ static discovery documents */
function manifest(origin) {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/2025-10-17/server.schema.json',
    name: 'za.co.ionity/mcp-hub',
    description: 'Ionity MCP Hub - one endpoint containing the Ionity tools for AI agents: PDFPilot (merge, split, extract/delete/rotate, compress, images to PDF, PDF to text, invoice, jobs) and federated SEOPilot, Scope, Sky AIOS, TaxPilot and Scraper MCPs, for ai.ionity.co.za, scope.ionity.co.za, sky.ionity.co.za, taxpilot.co.za, scraper.ionity.co.za and mcp.ionity.co.za.',
    version: SERVER_INFO.version,
    websiteUrl: 'https://mcp.ionity.co.za/',
    vendor: { name: 'Ionity Global (Pty) Ltd', url: 'https://www.ionity.co.za/', email: 'ai@ionity.today', country: 'ZA' },
    transport: 'streamable-http',
    endpoint: `${origin}/pdfpilot/mcp`,
    endpoints: { pdfpilot: `${origin}/pdfpilot/mcp`, seo: `${origin}/seo/mcp`, scope: `${origin}/scope/mcp`, sky: `${origin}/sky/mcp`, nft: `${origin}/nft/mcp`, taxpilot: `${origin}/taxpilot/mcp`, scraper: `${origin}/scraper/mcp` },
    auth: {
      note: 'Google sign-in (Firebase ID token) as Authorization: Bearer <token> from projects ionity-taxpilot, scope-ionity, ionity-seopilot or sky-aios-ionity, or an MCP API key mpk_<id>_<secret>. initialize, ping, tools/list, pdfpilot_info, pdfpilot_sign_token_qr and pdfpilot_site_audit work without a token.',
      firebase: { allowedProjects: ['ionity-taxpilot', 'scope-ionity', 'ionity-seopilot', 'sky-aios-ionity'], jwks: 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com' },
      apiKeys: 'Authorization: Bearer mpk_<id>_<secret> (created by an admin via POST /admin/keys)',
    },
    tools: PDF_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description })),
    consumers: ['https://ai.ionity.co.za', 'https://scope.ionity.co.za', 'https://sky.ionity.co.za', 'https://taxpilot.co.za', 'https://mcp.ionity.co.za', 'https://scraper.ionity.co.za'],
    resources: [{ name: 'llms_guide', uri: 'https://pdf.ionity.co.za/llms.txt', mimeType: 'text/plain' }, { name: 'llms_full', uri: 'https://pdf.ionity.co.za/llms-full.txt', mimeType: 'text/plain' }],
    updated: '2026-12-25',
  };
}

/* ------------------------------------------------------------------ main fetch */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = url.origin;
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method;
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    try {
      if (path === '/health' || path === '/api/health') return J({ ok: true, service: 'ionity-mcp', version: SERVER_INFO.version, time: new Date().toISOString(), endpoints: ['/pdfpilot/mcp', '/seo/mcp', '/scope/mcp', '/sky/mcp', '/nft/mcp', '/taxpilot/mcp', '/scraper/mcp'] });
      if (path === '/' ) return J({
        name: 'Ionity MCP Hub', version: SERVER_INFO.version, description: 'PDFPilot MCP + federated SEOPilot, Scope, Sky AIOS, IONITY NFT, TaxPilot and Scraper MCPs for ai.ionity.co.za, scope.ionity.co.za, sky.ionity.co.za, nft.ionity.co.za, taxpilot.co.za, scraper.ionity.co.za and mcp.ionity.co.za',
        endpoints: { pdfpilot: `${origin}/pdfpilot/mcp`, seo: `${origin}/seo/mcp`, scope: `${origin}/scope/mcp`, sky: `${origin}/sky/mcp`, nft: `${origin}/nft/mcp`, taxpilot: `${origin}/taxpilot/mcp`, scraper: `${origin}/scraper/mcp`, manifest: `${origin}/.well-known/mcp.json`, health: `${origin}/health`, docs: `${origin}/` },
        tools: PDF_TOOLS.map((t) => t.name),
        auth: 'Authorization: Bearer <Firebase ID token | mpk_ API key>',
      });
      if (path === '/pdfpilot/mcp' || path === '/mcp' || path === '/api/mcp') return await handleMcp(request, env, origin);
      if (path === '/seo/mcp' || path === '/seomcp') return await proxyMcp(request, env, env.SEO_MCP_URL || 'https://seo.ionity.co.za/api/mcp');
      if (path === '/scope/mcp') return await proxyMcp(request, env, env.SCOPE_MCP_URL || 'https://scope.ionity.co.za/mcp');
      if (path === '/sky/mcp' || path === '/skymcp') return await proxyMcp(request, env, env.SKY_MCP_URL || 'https://sky.ionity.co.za/mcp');
      if (path === '/nft/mcp' || path === '/nftmcp') return await proxyMcp(request, env, env.NFT_MCP_URL || 'https://nft.ionity.co.za/mcp');
      if (path === '/taxpilot/mcp' || path === '/taxpilotmcp') return await proxyMcp(request, env, env.TAXPILOT_MCP_URL || 'https://africa-south1-ionity-taxpilot.cloudfunctions.net/mcp');
      if (path === '/scraper/mcp' || path === '/scrapermcp') return await proxyMcp(request, env, env.SCRAPER_MCP_URL || 'https://scraper.ionity.co.za/mcp');
      if (path === '/.well-known/mcp.json') return J(manifest(origin));
      if (path === '/.well-known/agent-card.json') return J({
        name: 'Ionity MCP Hub', description: 'One MCP endpoint with the PDFPilot tools for AI agents, federating SEOPilot, Scope, Sky AIOS, IONITY NFT, TaxPilot and Scraper MCPs.', version: SERVER_INFO.version, protocolVersion: '1.0.1',
        provider: { organization: 'Ionity Global (Pty) Ltd', url: 'https://ionity.co.za/', contact: 'ai@ionity.today' },
        url: origin + '/', documentationUrl: 'https://pdf.ionity.co.za/llms.txt',
        capabilities: { streaming: false, pushNotifications: false, stateTransitionHistory: false },
        defaultInputModes: ['text/plain', 'application/json', 'application/pdf'], defaultOutputModes: ['application/json', 'application/pdf'],
        skills: PDF_TOOLS.map((t) => ({ id: t.name, name: t.title, description: t.description, tags: ['pdf', 'ionity', 'mcp'] })),
      });
      if (path === '/.well-known/ard.json') return J({
        '@context': 'https://schema.org', type: 'AgentResourceDiscovery', version: '1.0', domain: 'mcp.ionity.co.za', canonicalAnchor: 'https://ionity.co.za/',
        organization: { '@type': 'Organization', '@id': 'https://ionity.co.za/#organization', name: 'Ionity Global (Pty) Ltd', url: 'https://ionity.co.za/' },
        resources: {
          agentCard: `${origin}/.well-known/agent-card.json`, did: `${origin}/.well-known/did.json`, mcpServer: `${origin}/.well-known/mcp.json`, mcpEndpoint: `${origin}/pdfpilot/mcp`,
          seoMcp: `${origin}/seo/mcp`, scopeMcp: `${origin}/scope/mcp`, skyMcp: `${origin}/sky/mcp`, taxpilotMcp: `${origin}/taxpilot/mcp`, scraperMcp: `${origin}/scraper/mcp`, llmsTxt: 'https://pdf.ionity.co.za/llms.txt', llmsFullTxt: 'https://pdf.ionity.co.za/llms-full.txt', sitemap: 'https://pdf.ionity.co.za/sitemap.xml',
        }, updated: '2026-12-25',
      });
      if (path === '/.well-known/did.json') return J({ '@context': ['https://www.w3.org/ns/did/v1'], id: 'did:web:mcp.ionity.co.za', controller: 'did:web:ionity.co.za', alsoKnownAs: [origin + '/'], service: [{ id: 'did:web:mcp.ionity.co.za#mcp', type: 'MCPServer', serviceEndpoint: `${origin}/pdfpilot/mcp` }, { id: 'did:web:mcp.ionity.co.za#agent-card', type: 'AgentCard', serviceEndpoint: `${origin}/.well-known/agent-card.json` }] });

      if (path.startsWith('/admin/keys')) return await adminKeys(request, env, url);

      // Artifact download: GET /api/bin/:id (owner only) ; job record: GET /api/jobs/:id
      if (path.startsWith('/api/bin/') && method === 'GET') {
        await ensureSchema(env);
        const { user, error } = await authenticate(request, env);
        if (!user) return J({ error: error?.message || 'Sign in with Google (Bearer Firebase ID token) or an MCP API key.' }, 401);
        const id = path.split('/').pop();
        const bin = await env.DB.prepare('SELECT b.id, b.job_id, b.name, b.mime, b.bytes, b.size, j.uid, j.expires_at FROM binaries b JOIN jobs j ON j.id = b.job_id WHERE b.id = ?').bind(id).first();
        if (!bin) return J({ error: 'Artifact not found or expired (artifacts live 24 h).' }, 404);
        if (bin.uid !== user.uid) return J({ error: 'Artifact belongs to another user.' }, 403);
        if (Number(bin.expires_at) < Date.now()) return J({ error: 'Artifact expired (24 h retention).' }, 410);
        const bytes = bin.bytes instanceof ArrayBuffer ? new Uint8Array(bin.bytes) : bin.bytes;
        return new Response(bytes, { status: 200, headers: { ...CORS, 'Content-Type': bin.mime || 'application/octet-stream', 'Content-Length': String(bytes.byteLength || bytes.length), 'Content-Disposition': `attachment; filename="${String(bin.name || 'download').replace(/["\\\r\n]/g, '_')}"`, 'Cache-Control': 'no-store', 'x-ionity-job': bin.job_id } });
      }
      if (path.startsWith('/api/jobs/') && method === 'GET') {
        await ensureSchema(env);
        const { user, error } = await authenticate(request, env);
        if (!user) return J({ error: error?.message || 'Sign in with Google or use an MCP API key.' }, 401);
        const id = path.split('/').pop();
        const job = await env.DB.prepare('SELECT id, uid, tool, status, name, created_at, expires_at, meta FROM jobs WHERE id = ?').bind(id).first();
        if (!job) return J({ error: 'Job not found or expired.' }, 404);
        if (job.uid !== user.uid) return J({ error: 'Job belongs to another user.' }, 403);
        const bin = await env.DB.prepare('SELECT id, name, mime, size FROM binaries WHERE job_id = ?').bind(job.id).first();
        return J({ ...job, meta: safeJson(job.meta), bin: bin || null, url: bin && job.expires_at > Date.now() ? `${origin}/api/bin/${bin.id}` : null, expired: job.expires_at < Date.now() });
      }

      // POST /api/fetch { url } -> stream-only fetch, returns base64 + type (auth required)
      if (path === '/api/fetch' && method === 'POST') {
        const { user } = await authenticate(request, env);
        if (!user) return J({ error: 'Sign in with Google (Bearer Firebase ID token) or an MCP API key.' }, 401);
        const body = await request.json().catch(() => ({}));
        const r = await fetchUrlBytes(String(body.url || ''));
        return J({ ok: true, url: body.url, name: r.name, type: r.type, size: r.bytes.length, base64: pdf.bytesToB64(r.bytes) });
      }

      // optional HTML landing for humans at /
      if (path === '/' && (request.headers.get('accept') || '').includes('text/html')) {
        const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ionity MCP Hub - mcp.ionity.co.za</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 18px;color:#141824}code{background:#f3f4f8;padding:2px 6px;border-radius:5px}pre{background:#f8f9fb;border:1px solid #e4e7ee;border-radius:10px;padding:12px;overflow:auto}a{color:#5746e3}h1{font-weight:300}</style></head><body><h1>Ionity MCP Hub</h1><p>One endpoint containing the Ionity tools for AI agents: <b>PDFPilot</b> (${PDF_TOOLS.length} tools) plus federated <b>SEOPilot</b>, <b>Scope</b>, <b>Sky AIOS</b>, <b>IONITY NFT</b>, <b>TaxPilot</b> and <b>Scraper</b> MCPs - for ai.ionity.co.za, scope.ionity.co.za, sky.ionity.co.za, nft.ionity.co.za, taxpilot.co.za, scraper.ionity.co.za and mcp.ionity.co.za.</p><pre>${escHtml(JSON.stringify({ mcpServers: { ionity: { type: 'http', url: origin + '/pdfpilot/mcp', headers: { Authorization: 'Bearer &lt;FIREBASE_ID_TOKEN or mpk_key&gt;' } } } }, null, 2))}</pre><p>Endpoints: <code>/pdfpilot/mcp</code> · <code>/seo/mcp</code> · <code>/scope/mcp</code> · <code>/sky/mcp</code> · <code>/nft/mcp</code> · <code>/taxpilot/mcp</code> · <code>/scraper/mcp</code> · <code>/.well-known/mcp.json</code> · <code>/health</code></p><p><a href="https://pdf.ionity.co.za/">PDFPilot web tools</a> · <a href="${origin}/.well-known/mcp.json">MCP manifest</a></p></body></html>`;
        return new Response(html, { status: 200, headers: { ...CORS, 'Content-Type': 'text/html; charset=utf-8' } });
      }
      return J({ error: 'Not found', endpoints: ['/pdfpilot/mcp', '/seo/mcp', '/scope/mcp', '/sky/mcp', '/nft/mcp', '/taxpilot/mcp', '/scraper/mcp', '/.well-known/mcp.json', '/health'] }, 404);
    } catch (e) {
      return J({ error: e?.message || 'Internal error' }, 500);
    }
  },
};
function escHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
