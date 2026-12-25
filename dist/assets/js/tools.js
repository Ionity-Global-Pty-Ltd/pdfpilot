/* PDFPilot app shell: tool registry, file/link intake, progress overlay and done state. */
import {
  el, $, $$, fmtBytes, fmtDate, download, baseName, friendlyError, track, fetchUrlBytes, openPdfJs, uid, sleep,
} from '/assets/js/core.js';

/* ------------------------------------------------------------ registry */
export const TOOLS = {
  sign: { name: 'Sign PDF', accept: '.pdf,application/pdf', kind: 'pdf', blurb: 'Draw, type or upload a signature and place it on any page.' },
  compress: { name: 'Compress PDF', accept: '.pdf,application/pdf', kind: 'pdf', blurb: 'Preserve text and links, or shrink heavy scans to images.' },
  pages: { name: 'Page Management', accept: '.pdf,application/pdf', kind: 'pdf', blurb: 'Merge, split, extract, delete and rotate pages.' },
  'img2pdf': { name: 'Images to PDF', accept: 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif', kind: 'image', blurb: 'JPG, PNG, WebP, AVIF and HEIC to PDF. Transparency kept. Up to 50 files.' },
  'pdf2img': { name: 'PDF to Images', accept: '.pdf,application/pdf', kind: 'pdf', blurb: 'Pages to PNG or JPEG, downloaded as one ZIP.' },
  'pdf2txt': { name: 'PDF to Text', accept: '.pdf,application/pdf', kind: 'pdf', blurb: 'Pull the selectable text out of any PDF.' },
  invoice: { name: 'Invoice Template', accept: null, kind: 'template', blurb: 'A built-in freelance invoice template with your own logo.' },
  protect: { name: 'Protect PDF', accept: '.pdf,application/pdf', kind: 'planned', blurb: 'Password protection for PDFs.' },
  unlock: { name: 'Unlock PDF', accept: '.pdf,application/pdf', kind: 'planned', blurb: 'Remove a known password from a PDF.' },
};

export function recommendedTool(fileName, mime = '') {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'sign';
  if (/^(jpe?g|png|webp|avif|heic|heif)$/.test(ext) || mime.startsWith('image/')) return 'img2pdf';
  return null;
}

/* ------------------------------------------------------------ app state */
const S = { tool: null, stage: 'select', bytes: null, fileObj: null, name: '', size: 0, source: '', pdfjsDoc: null, mod: null, busy: false, lastDone: null, userKey: '' };

const getPdfjs = async () => (await import('/assets/js/core.js')).pdfjs;
const getParseRange = async () => (await import('/assets/js/tools/pages.js')).parseRange;
const getIsImage = async () => (await import('/assets/js/tools/images.js')).isImageFile;

/* ------------------------------------------------------------ toast */
let toastWrap;
export function toast(msg, kind = '') {
  if (!toastWrap) {
    toastWrap = el('div', { class: 'toasts', 'aria-live': 'polite' });
    document.body.appendChild(toastWrap);
  }
  const n = el('div', { class: `toast ${kind}`, role: kind === 'error' ? 'alert' : 'status' }, msg);
  toastWrap.appendChild(n);
  setTimeout(() => n.classList.add('out'), kind === 'error' ? 5200 : 3600);
  setTimeout(() => n.remove(), kind === 'error' ? 5600 : 4000);
}

/* ------------------------------------------------------------ progress overlay */
let busyBox;
function setBusy(on, text) {
  S.busy = on;
  if (!busyBox) {
    busyBox = el('div', { class: 'busy-overlay', hidden: true, role: 'status', 'aria-live': 'polite' },
      el('div', { class: 'busy-card' }, el('span', { class: 'spinner' }), el('div', { class: 'busy-text' }, el('strong', { text: '' }), el('span', { class: 'busy-sub', text: '' }))));
    document.body.appendChild(busyBox);
  }
  busyBox.hidden = !on;
  if (on) { busyBox.querySelector('strong').textContent = text || 'Working…'; busyBox.querySelector('.busy-sub').textContent = 'Everything stays on this device.'; document.body.classList.add('is-busy'); }
  else document.body.classList.remove('is-busy');
}
function progress(text) {
  if (busyBox) busyBox.querySelector('.busy-sub').textContent = text || '';
}

/* ------------------------------------------------------------ confirm dialog */
let confirmDlg;
function confirmBox(message, title = 'Are you sure?', okLabel = 'Continue') {
  return new Promise((resolve) => {
    if (!confirmDlg) {
      const ok = el('button', { class: 'btn btn-primary', type: 'button', text: 'Continue' });
      const cancel = el('button', { class: 'btn btn-ghost', type: 'button', text: 'Cancel' });
      confirmDlg = el('dialog', { class: 'confirm' },
        el('h3', { text: '' }), el('p', { class: 'confirm-msg', text: '' }),
        el('div', { class: 'row end' }, cancel, ok));
      document.body.appendChild(confirmDlg);
      const close = (v) => { confirmDlg._resolve?.(v); confirmDlg._resolve = null; confirmDlg.close(); };
      ok.addEventListener('click', () => close(true));
      cancel.addEventListener('click', () => close(false));
      confirmDlg.addEventListener('cancel', (e) => { e.preventDefault(); close(false); });
    }
    confirmDlg.querySelector('h3').textContent = title;
    confirmDlg.querySelector('.confirm-msg').textContent = message;
    confirmDlg.querySelector('.btn-primary').textContent = okLabel;
    confirmDlg._resolve = resolve;
    confirmDlg.showModal();
  });
}

/* ------------------------------------------------------------ done state */
function saveBlob(blob, filename, gaEvent) {
  download(blob, filename);
  track(gaEvent || 'file_download', { tool: S.tool || 'unknown', file_type: (filename.split('.').pop() || '').toLowerCase() });
  const last = S.lastDone;
  if (last) {
    last.downloaded = (last.downloaded || 0) + 1;
    const badge = $('#done-meta'); // no-op; badge handled by setDone callers
    void badge;
  }
}

function setDone({ blob, name, meta, actions = [], downloadLabel }) {
  S.lastDone = { blob, name, meta, actions, downloadLabel };
  S.stage = 'done';
  renderStage();
}

/* ------------------------------------------------------------ core context passed to tools */
const ctx = {
  get file() { return { name: S.name, bytes: S.bytes, size: S.bytes?.length || 0 }; },
  setBusy, progress, toast, setDone, saveBlob, confirm: confirmBox, track,
  friendly: friendlyError, hexToRgb, fmtBytes,
  parseRange: (text, max) => { let fn; return parseRangeSync(text, max); },
  loadPdfLib: async () => (await import('/assets/js/core.js')).loadPdfLib(),
  /* Make sure a PDF.js document is open for the current file (tools call this defensively in start()). */
  loadPdf: async (bytes) => {
    if (bytes) {
      const { openPdfJs, sniffPdf } = await import('/assets/js/core.js');
      if (!sniffPdf(bytes)) throw new Error('Invalid PDF');
      S.pdfjsDoc = await openPdfJs(bytes);
      return S.pdfjsDoc;
    }
    if (S.pdfjsDoc) return S.pdfjsDoc;
    const { openPdfJs, sniffPdf } = await import('/assets/js/core.js');
    if (!S.bytes || !sniffPdf(S.bytes)) throw new Error('Invalid PDF');
    S.pdfjsDoc = await openPdfJs(S.bytes);
    return S.pdfjsDoc;
  },
  get pdfjsDoc() { return S.pdfjsDoc; },
  get doc() { return S.pdfjsDoc; },
  /* fresh accessor object every time: tools keep the destructured `lib` they got at construction */
  get lib() { return S.pdfjsDoc ? { get doc() { return S.pdfjsDoc; }, get numPages() { return S.pdfjsDoc?.numPages || 0; } } : null; },
  forgetPdf: () => { try { S.pdfjsDoc?.destroy?.(); } catch { /* ignore */ } S.pdfjsDoc = null; },
  loadFontkit: async () => (await import('/assets/js/core.js')).loadFontkit(),
  pageSizes: async () => Promise.all(Array.from({ length: S.pdfjsDoc.numPages }, (_, i) => S.pdfjsDoc.getPage(i + 1).then((p) => { const s = p.getViewport({ scale: 1 }); return { w: s.width, h: s.height, rot: p.rotate || 0 }; }))),
  setStage,
  downloadWorking: null,
  dirty: () => false,
};

function hexToRgb(hex) {
  const h = String(hex || '#5746e3').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(f.slice(0, 6), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

/* Simple sync range parser (used by pdf2txt / pdf2img); pages.js exports the same logic. */
export function parseRangeSync(str, max) {
  const out = [], seen = new Set();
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

/* ------------------------------------------------------------ workspace DOM */
let ws, stageEl, headTitle, headSub, breadcrumb, headerTool, headerDrop;

function renderWorkspaceHeader(toolId) {
  const t = TOOLS[toolId];
  const nameNode = headerTool || document.getElementById('ws-tool-name');
  if (nameNode) nameNode.textContent = t?.name || 'Choose a tool';
  document.querySelectorAll('.crumb').forEach((b) => {
    const on = b.dataset.tool === toolId;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

/* Tabs turn with the screen: pick the right label style for the current orientation and keep the active tab centred. */
function orientTabs() {
  if (!breadcrumb) return;
  // "portrait" = the bottom icon rail (phones/tablets held upright, or a narrow window); "landscape" = the compact
  // wrapping row. A phone or tablet held sideways is landscape even though it is touch and <=1100px — the tabs turn
  // with the screen, so the rail only applies when the screen is actually taller than it is wide (or a narrow desktop
  // window). Tablets held landscape (width >= 700) get the row; landscape phones (short height) get the compact row.
  const portrait = window.matchMedia('(orientation: portrait)').matches;
  const narrow = window.matchMedia('(max-width: 820px)').matches;
  const landscapeShort = window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
  const rail = portrait || (narrow && !landscapeShort);
  const orient = rail ? 'portrait' : 'landscape';
  const changed = breadcrumb.dataset.orient !== orient;
  breadcrumb.dataset.orient = orient;
  breadcrumb.dataset.mode = rail ? 'rail' : 'row';
  ws.dataset.orient = orient;
  // after a rotation the strip geometry changes; put the active tab back in the middle
  // Only scroll the tab strip when it really overflows (the portrait rail); on a wide screen the strip wraps in place
  // and scrollIntoView would scroll the whole page instead (vertical 'nearest' does nothing, but be explicit).
  const act = breadcrumb.querySelector('.crumb.active');
  if (act && breadcrumb.scrollWidth > breadcrumb.clientWidth + 1) {
    const left = act.offsetLeft - (breadcrumb.clientWidth - act.offsetWidth) / 2;
    breadcrumb.scrollTo({ left: Math.max(0, left), behavior: changed ? 'smooth' : 'auto' });
  }
}

function setStage(stage) {
  S.stage = stage;
  renderStage();
}

function renderStage() {
  renderWorkspaceHeader(S.tool);
  ws.dataset.stage = S.stage;
  if (!stageEl) return;
  // when a tool's root is the only content, leave it attached instead of detaching and re-inserting it
  // (a detached element measures 0×0 and would re-render the preview at the wrong size)
  if (S.stage === 'work' && S.mod && S.mod.root.parentNode === stageEl) {
    // keep as-is
  } else {
    stageEl.innerHTML = '';
  }
  if (S.stage === 'home') renderHome();
  else if (S.stage === 'select') renderSelect();
  else if (S.stage === 'loading') stageEl.append(el('div', { class: 'sel-card' }, el('span', { class: 'spinner' }), el('p', { text: 'Opening your file…' })));
  else if (S.stage === 'work' && S.mod) {
    if (!S.mod.root.isConnected) stageEl.append(S.mod.root);
    if (S.tool === 'pages' && !stageEl.querySelector('#pm-download')) {
      const bar = el('div', { class: 'actions pages-dl' });
      const dlBtn = el('button', { class: 'btn btn-primary', type: 'button', id: 'pm-download', text: 'Download edited PDF' });
      dlBtn.addEventListener('click', () => {
        try {
          const r = ctx.pagesDownload?.();
          if (r && typeof r.catch === 'function') r.catch((e) => toast(friendlyError(e), 'error'));
        } catch (e) { toast(friendlyError(e), 'error'); }
      });
      bar.append(dlBtn, el('span', { class: 'muted small', text: 'Use the panels to delete, extract, split, merge or rotate — the download saves your working copy.' }));
      stageEl.append(bar);
    }
  } else if (S.stage === 'done') renderDone();
}

/* Stage: home - the workspace landing (page 2): one big upload tab + tool shortcuts, never an empty page. */
function renderHome() {
  const up = el('div', { class: 'home-up' });
  const dz = el('button', { type: 'button', class: 'home-drop', id: 'home-drop', 'aria-label': 'Upload a PDF or images' },
    el('span', { class: 'home-drop-ic', 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' }),
    el('strong', { text: 'Upload a file' }),
    el('span', { class: 'home-drop-sub', text: 'Drop a PDF or images here · or click' }),
    el('span', { class: 'home-drop-formats', text: 'PDF · JPG · PNG · WebP · AVIF · HEIC' }),
  );
  const inp = el('input', { type: 'file', hidden: true, multiple: true, accept: '.pdf,application/pdf,image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif' });
  dz.addEventListener('click', () => inp.click());
  inp.addEventListener('change', () => { if (inp.files.length) openWorkspaceThen(recommendedTool(inp.files[0].name, inp.files[0].type || '') || 'sign', [...inp.files]); inp.value = ''; });
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation(); dz.classList.remove('over');
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    const rec = recommendedTool(files[0].name, files[0].type || '');
    if (!rec) { toast('PDF or images (JPG, PNG, WebP, AVIF, HEIC) only.', 'error'); return; }
    openWorkspaceThen(rec, files);
  });
  // link entry
  const link = el('form', { class: 'home-link', novalidate: true },
    el('input', { type: 'url', placeholder: 'Paste a PDF link…', 'aria-label': 'Paste a PDF link', inputmode: 'url', autocomplete: 'off' }),
    el('button', { class: 'btn btn-secondary', type: 'submit', text: 'Open link' }));
  link.addEventListener('submit', (e) => { e.preventDefault(); const v = link.querySelector('input').value.trim(); if (!v) { toast('Paste a link first.', 'error'); return; } openSignWithLink(v); });
  up.append(dz, inp, link);

  const grid = el('div', { class: 'home-tools' },
    ...Object.entries(TOOLS).map(([id, t]) => {
      const b = el('button', { type: 'button', class: 'home-tool', dataset: { openTool: id }, onclick: () => openTool(id) },
        el('span', { class: 'home-tool-ic', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${TAB_ICONS[id] || ''}</svg>` }),
        el('span', { class: 'home-tool-t', text: t.name }),
        t.kind === 'planned' ? el('span', { class: 'tag soon', text: 'Soon' }) : null);
      return b;
    }));

  const card = el('div', { class: 'home-card' },
    el('div', { class: 'home-head' },
      el('div', {},
        el('div', { class: 'kicker', text: 'Workspace · PDFPilot' }),
        el('h2', { text: 'Upload to start' }),
        el('p', { class: 'lead', text: 'Files stay on this device. No sign-in.' })),
      el('span', { class: 'home-badge', html: 'a product of <a href="https://index.ionity.co.za" target="_blank" rel="noopener">IONITY</a>' })),
    up,
    el('div', { class: 'home-sep', text: 'or pick a tool' }),
    grid);
  stageEl.append(card);
}

/* Stage: choose a file or link, or drop it anywhere */
function renderSelect() {
  const t = TOOLS[S.tool];
  if (!t) return;
  const card = el('div', { class: 'sel-card' });
  const kicker = el('div', { class: 'kicker', text: t.kind === 'planned' ? 'Planned feature' : 'Free · no sign-in · files stay on your device' });
  const h = el('h2', { text: t.kind === 'planned' ? t.name : t.kind === 'image' ? 'Add your images' : 'Start with a PDF' });
  const p = el('p', { class: 'lead', text: t.kind === 'planned' ? `${t.blurb} This one is on the roadmap — the rest of the toolkit is ready to use right now.` : t.blurb });
  card.append(kicker, h, p);
  if (t.kind === 'planned') {
    card.append(el('div', { class: 'planned-actions' },
      el('a', { class: 'btn btn-primary', href: '/#tools', text: 'See available tools' }),
      el('a', { class: 'btn btn-ghost', href: `/?tool=${S.tool}#workspace`, text: `Use ${TOOLS[S.tool].name}` })));
    stageEl.append(card);
    return;
  }
  if (t.kind === 'template') {
    card.append(el('div', { class: 'planned-actions' },
      el('button', { class: 'btn btn-primary', type: 'button', text: 'Open the invoice template', onclick: () => openTemplate() })));
    stageEl.append(card);
    return;
  }

  const acceptLabel = t.kind === 'image' ? 'JPG · PNG · WebP · AVIF · HEIC — choose up to 50 images' : 'Drop a PDF here, or click to choose one';
  const dz = el('button', { type: 'button', class: 'dropzone sel-drop', id: 'sel-drop' },
    el('span', { class: 'dz-ic', html: '⬆' }),
    el('strong', { text: t.kind === 'image' ? 'Drop your images here' : 'Drop your PDF here' }),
    el('span', { class: 'dz-sub', text: acceptLabel }),
    el('span', { class: 'dz-sub', text: 'or paste a link below · up to 200 MB' }));
  const inp = el('input', { type: 'file', accept: t.accept, hidden: true, multiple: t.kind === 'image' });
  dz.addEventListener('click', () => inp.click());
  inp.addEventListener('change', () => { if (inp.files.length) handleFiles([...inp.files]); inp.value = ''; });

  const linkRow = el('form', { class: 'link-row', novalidate: true },
    el('input', { type: 'url', name: 'url', placeholder: t.kind === 'image' ? 'Paste an image link (https://…/photo.png)' : 'Paste a PDF link (https://…/document.pdf)', 'aria-label': 'Link to a file', inputmode: 'url', autocomplete: 'off' }),
    el('button', { class: 'btn btn-secondary', type: 'submit', text: 'Use link' }));
  linkRow.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = linkRow.querySelector('input').value.trim();
    if (!url) { toast('Paste a link first.', 'error'); return; }
    handleLink(url);
  });

  const or = el('div', { class: 'or', text: 'or' });
  const note = el('p', { class: 'fine', text: t.kind === 'image'
    ? 'Images are decoded and converted right here in your browser. Nothing is uploaded, and no account is needed.'
    : 'Your file is opened in this browser tab. Nothing is uploaded to a server, and no account is needed.' });
  card.append(dz, inp, or, linkRow, note);
  stageEl.append(card);
}

function renderDone() {
  const d = S.lastDone;
  if (!d) { setStage('select'); return; }
  const card = el('div', { class: 'done-card' });
  card.append(
    el('div', { class: 'done-ic', html: '✓' }),
    el('h2', { text: 'Your file is ready' }),
    el('div', { class: 'done-name', text: d.name }),
    el('div', { class: 'done-meta', text: d.meta || '' }),
  );
  const acts = el('div', { class: 'done-actions' });
  const dl = el('button', { class: 'btn btn-primary btn-lg', type: 'button', text: d.downloadLabel || 'Download' });
  dl.addEventListener('click', () => { download(d.blob, d.name); track('file_download', { tool: S.tool || 'unknown', file_type: (d.name.split('.').pop() || '').toLowerCase() }); dl.textContent = 'Downloaded ✓'; setTimeout(() => { dl.textContent = d.downloadLabel || 'Download'; }, 1800); });
  acts.append(dl);
  for (const a of d.actions || []) {
    acts.append(el('button', { class: `btn ${a.ghost ? 'btn-ghost' : 'btn-secondary'}`, type: 'button', text: a.label, onclick: a.handler }));
  }
  acts.append(el('button', { class: 'btn btn-ghost', type: 'button', text: 'Convert another file', onclick: () => resetToSelect() }));
  card.append(acts);
  if (d.downloaded) card.append(el('p', { class: 'fine', text: `Saved to your downloads folder. Downloaded ${d.downloaded} time${d.downloaded > 1 ? 's' : ''} — check your Downloads (Ctrl+J).` }));
  card.append(el('p', { class: 'fine', text: 'Files are processed on your device only. When you are done, close the tab — nothing is kept on our side because nothing ever arrived here.' }));
  stageEl.append(card);
}

/* ------------------------------------------------------------ file / link intake */
async function handleFiles(files) {
  const t = TOOLS[S.tool];
  if (!t) return;
  if (t.kind === 'image') {
    if (!S.mod) await openImageTool(S.tool);
    S.mod?.addFiles?.(files);
    track('files_added', { tool: S.tool, count: files.length, source: 'picker' });
    return;
  }
  const f = files[0];
  if (!f) return;
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (ext !== 'pdf' && f.type !== 'application/pdf') {
    toast('That does not look like a PDF. Drop a .pdf file here.', 'error');
    return;
  }
  if (f.size > 200 * 1024 * 1024) { toast('That PDF is larger than the 200 MB limit.', 'error'); return; }
  await loadFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), source: 'drop' });
}

async function handleLink(url, toolId = null) {
  const t = TOOLS[toolId || S.tool];
  if (!t || t.kind === 'image') {
    toast('Image links are not supported yet — drop the image files instead.', 'error');
    return;
  }
  setBusy(true, 'Fetching the link…');
  try {
    const res = await fetchUrlBytes(url, (stage) => progress(stage));
    const { sniffPdf } = await import('/assets/js/core.js');
    if (!sniffPdf(res.bytes)) throw new Error('That link did not return a PDF file.');
    setBusy(false);
    if (toolId) {
      if (location.hash !== '#workspace') history.replaceState(null, '', location.pathname + location.search + '#workspace');
      await openTool(toolId);
    }
    await loadFile({ name: res.name && /\.pdf$/i.test(res.name) ? res.name : 'linked-document.pdf', bytes: res.bytes, source: 'link' });
  } catch (e) {
    setBusy(false);
    toast(friendlyError(e), 'error');
  }
}

/* Called from the landing page: switch to the Sign PDF workspace, then fetch the link into it. */
async function openSignWithLink(url) {
  if (location.hash !== '#workspace') history.replaceState(null, '', location.pathname + location.search + '#workspace');
  scrollWorkspaceIntoView('auto');
  await openTool('sign');
  await handleLink(url, 'sign');
}
/* Small confirmation toast after a file opens from the hero/home pickers, so the jump to the workspace is obvious. */
function welcomeFile(name) {
  try { toast(`Opened ${name || 'your PDF'} in ${TOOLS[S.tool]?.name || 'the workspace'}`); } catch { /* ignore */ }
}

export async function loadFile({ name, bytes, source }) {
  disposeMod();
  S.bytes = bytes; S.name = name; S.size = bytes.length; S.source = source; S.stage = 'loading';
  renderStage();
  setBusy(true, 'Opening your file…');
  try {
    const { openPdfJs, sniffPdf, loadPdfLib } = await import('/assets/js/core.js');
    if (!sniffPdf(bytes)) throw new Error('Invalid PDF');
    const modName = { sign: 'sign', compress: 'compress', pages: 'pages', pdf2img: 'pdf2img', pdf2txt: 'pdf2txt' }[S.tool] || 'sign';
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('The PDF engine took too long to open this file. Try a smaller PDF or reload the page.')), 40000));
    const doc = await Promise.race([openPdfJs(bytes), timeout]);
    if (S.bytes !== bytes) return;   // a newer file took over while this one was loading
    // the tool module and pdf-lib load in parallel with the PDF.js open above
    const [modFile] = await Promise.all([import(`/assets/js/tools/${modName}.js`), loadPdfLib()]);
    // check for password protection
    try { await doc.getPage(1); } catch (e) { if (/password|encrypted/i.test(String(e?.message || e))) throw new Error('This PDF is encrypted. Use Unlock PDF (coming soon) first.'); }
    S.pdfjsDoc = doc;
    const factory = { sign: 'createSignTool', compress: 'createCompressTool', pages: 'createPagesTool', pdf2img: 'createPdf2ImgTool', pdf2txt: 'createPdf2TxtTool' }[modName];
    S.mod = modFile[factory](ctx);
    S.modName = modName;
    S.stage = 'work';
    track('tool_work_started', { tool: S.tool, pages: doc.numPages, source });
    await S.mod.start();
    if (S.stage === 'work') renderStage();
    // the workspace is a different height now than when the file started loading — put it back at the top of the screen
    scrollWorkspaceIntoView('auto');
  } catch (e) {
    S.stage = 'select';
    renderStage();
    toast(friendlyError(e), 'error');
  } finally {
    setBusy(false);
  }
  // ResizeObserver callbacks fire before paint, so this is after the browser has laid the new content out:
  // measure again and make sure the workspace is still at the top (covers the case where the first scroll was clamped).
  requestAnimationFrame(() => { if (S.stage === 'work') scrollWorkspaceIntoView('auto'); });
  // one more real animation frame: layout is settled now, so any clamped/anchored scroll from earlier is corrected
  requestAnimationFrame(() => requestAnimationFrame(() => { if (S.stage === 'work') scrollWorkspaceIntoView('auto'); }));
}

/* The URL hash (#workspace, set by updateUrl) makes the browser re-scroll to that anchor when the page finishes
   loading — after tools.js has already put the workspace at the top of the screen. That late anchor scroll lands the
   workspace 60-130px down (scroll-margin-top) or leaves it short. For the workspace hash only, scroll ourselves. */
function disableHashScrollForWorkspace() {
  try {
    if (location.hash !== '#workspace') return;
    // scrollRestoration is not enough: Chrome still does the "scroll to fragment" for the hash on load. Re-assert at
    // load and once more on the first animation frame; also block the workspace's scroll-margin from pushing the top
    // down (scrollTo with an explicit top, not scrollIntoView, is used for that).
    const fix = () => { if ((document.querySelector('#workspace')?.dataset.stage || 'home') !== 'home') scrollWorkspaceIntoView('auto'); };
    window.addEventListener('load', fix, { once: true });
    setTimeout(fix, 0); setTimeout(fix, 60); setTimeout(fix, 180);
  } catch { /* ignore */ }
}

async function openTemplate() {
  disposeMod();
  S.fileObj = null; S.bytes = null;
  S.modName = 'invoice';
  const mod = await import('/assets/js/tools/invoice.js');
  S.mod = mod.createInvoiceTool(ctx);
  S.stage = 'work';
  renderStage();
  await S.mod.start();
  renderStage();
}

function disposeMod() {
  try { S.mod?.dispose?.(); } catch { /* ignore */ }
  try { S.pdfjsDoc?.destroy?.(); } catch { /* ignore */ }
  S.mod = null; S.pdfjsDoc = null; S.bytes = null; S.lastDone = null; S.fileObj = null;
  stageEl?.classList.remove('is-invoice');
}

/* Open the Images to PDF tool: it needs no PDF file, the module is attached straight away. */
async function openImageTool(toolId) {
  const t = TOOLS[toolId];
  disposeMod();
  S.tool = toolId;
  track('tool_open', { tool: toolId });
  updateUrl(toolId);
  S.stage = 'loading';
  renderStage();
  setBusy(true, 'Opening the converter…');
  try {
    const modFile = await import('/assets/js/tools/images.js');
    await ctx.loadPdfLib();
    S.mod = modFile.createImagesTool(ctx);
    S.modName = 'img2pdf';
    S.stage = 'work';
    await S.mod.start();
    renderStage();
  } catch (e) {
    S.stage = 'select';
    renderStage();
    toast(friendlyError(e), 'error');
  } finally { setBusy(false); }
}

export async function openTool(toolId, { keepInput = false } = {}) {
  const t = TOOLS[toolId];
  if (!t) toolId = 'sign';
  disposeMod();
  S.tool = toolId;
  track('tool_open', { tool: toolId });
  updateUrl(toolId);
  if (t.kind === 'template') { await openTemplate(); scrollWorkspaceIntoView('auto'); return; }
  if (t.kind === 'image') { S.tool = toolId; await openImageTool(toolId); scrollWorkspaceIntoView('auto'); return; }
  S.stage = 'select';
  renderStage();
  scrollWorkspaceIntoView('auto');
  afterPaint(() => scrollWorkspaceIntoView('auto'));
}
/* run after the browser has actually painted the new layout (two animation frames: the first runs before paint) */
function afterPaint(fn) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}

function resetToSelect() {
  const tool = S.tool;
  if (TOOLS[tool]?.kind === 'image') { openImageTool(tool); return; }
  disposeMod();
  S.tool = tool;
  S.stage = 'select';
  renderStage();
}

/* ------------------------------------------------------------ url sync */
function updateUrl(toolId) {
  const u = new URL(location.href);
  if (toolId) u.searchParams.set('tool', toolId); else u.searchParams.delete('tool');
  u.hash = 'workspace';
  history.replaceState(null, '', u.pathname + u.search + u.hash);
}
function scrollWorkspaceIntoView(behavior = 'auto') {
  // Scroll the workspace to the top of the screen. Instant everywhere (not smooth): the workspace is the last section,
  // and a smooth scroll used to crawl down the page and stop short at max scroll (the next section didn't exist
  // yet) — leaving the workspace header at the bottom edge and the PDF canvas out of view above. If the document is
  // too short to put the workspace at the top, a spacer below it is grown so the browser can scroll further.
  try {
    document.documentElement.classList.add('ws-active');
    const y = Math.max(0, ws.getBoundingClientRect().top + scrollY);   // natural offset, ignoring scroll-margin
    const maxY = document.documentElement.scrollHeight - innerHeight;
    if (y > maxY + 2) {
      let spacer = document.getElementById('ws-spacer');
      if (!spacer) { spacer = el('div', { id: 'ws-spacer', 'aria-hidden': 'true' }); document.body.appendChild(spacer); }
      spacer.style.height = Math.ceil(y - maxY + 4) + 'px';
    }
    window.scrollTo({ top: y, behavior: 'auto' });
    // belt and braces: if the scroll was clamped for any reason (layout timing), nudge the spacer and retry once
    if (Math.abs(window.scrollY - y) > 2) {
      const short = y - window.scrollY;
      let spacer = document.getElementById('ws-spacer');
      if (!spacer) { spacer = el('div', { id: 'ws-spacer', 'aria-hidden': 'true' }); document.body.appendChild(spacer); }
      spacer.style.height = (parseFloat(spacer.style.height || '0') + short + 8) + 'px';
      window.scrollTo({ top: y, behavior: 'auto' });
    }
    // Cancel whatever scroll animation the browser set in motion (the #workspace hash target on load, a smooth
    // anchor) — otherwise it can arrive after this jump and move the page away again.
    try { window.scrollTo({ left: window.scrollX, top: window.scrollY, behavior: 'instant' }); } catch { /* ignore */ }
  } catch { /* ignore */ }
}
/* Leaving the workspace (back to the landing) restores smooth scrolling for the landing's own anchors. */
function leaveWorkspaceScroll() {
  try { document.documentElement.classList.remove('ws-active'); document.getElementById('ws-spacer')?.remove(); } catch { /* ignore */ }
}

/* ------------------------------------------------------------ cookie user + consent */
const LS_CONSENT = 'pdfpilot_consent';
function getConsent() { try { return localStorage.getItem(LS_CONSENT); } catch { return null; } }
function setConsent(v) {
  try { localStorage.setItem(LS_CONSENT, v); } catch { /* ignore */ }
  const on = v === 'all';
  if (on) { initGa(); globalThis.gtag?.('consent', 'update', { analytics_storage: 'granted' }); track('analytics_consent', { choice: 'granted' }); }
  else { globalThis.gtag?.('consent', 'update', { analytics_storage: 'denied' }); }
  document.querySelector('.cookie-bar')?.remove();
}

const GA_ID = 'G-VR0L9JQ6ZP'; // TODO: replace with the GA4 measurement ID for pdf.ionity.co.za
let gaLoaded = false;
function initGa() {
  if (gaLoaded || !GA_ID || /X{6}/.test(GA_ID)) return;
  gaLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);
  globalThis.dataLayer = globalThis.dataLayer || [];
  globalThis.gtag = function gtag() { globalThis.dataLayer.push(arguments); };
  globalThis.gtag('js', new Date());
  globalThis.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  globalThis.gtag('config', GA_ID, {
    anonymize_ip: true,
    send_page_view: true,
    user_id: S.userKey,
    user_properties: { first_visit: S.userKey },
  });
}

/* Count one visit per browser session: a page still holds the id it was loaded with, but the
   visit number only advances once per session (sessionStorage), not on every page navigation. */
function beginVisit() {
  const KEY = 'pdfpilot_uid';
  let id = '';
  try {
    const m = document.cookie.match(/(?:^|;\s*)pdfpilot_uid=([^;]+)/);
    id = m ? decodeURIComponent(m[1]) : '';
    if (!id) {
      id = uid('pp');
      const exp = new Date(Date.now() + 400 * 24 * 3600 * 1000).toUTCString();
      document.cookie = `${KEY}=${encodeURIComponent(id)}; Expires=${exp}; Path=/; SameSite=Lax; Secure`;
    }
  } catch { id = uid('pp'); }
  S.userKey = id;
  const now = new Date().toISOString();
  const fresh = { id, firstVisit: now, lastVisit: now, visits: 1 };
  try {
    const sameSession = sessionStorage.getItem('pdfpilot_sess');
    const raw = localStorage.getItem('pdfpilot_user');
    let u = raw ? JSON.parse(raw) : null;
    if (!u || u.id !== id) { u = fresh; localStorage.setItem('pdfpilot_user', JSON.stringify(u)); }
    if (sameSession !== id) {
      if (raw && u.visits > 1) { u.visits = (u.visits || 1) + 1; u.lastVisit = now; localStorage.setItem('pdfpilot_user', JSON.stringify(u)); }
      sessionStorage.setItem('pdfpilot_sess', id);
    }
    return u;
  } catch { return fresh; }
}

function initUser() {
  // Display the visit count this page started with (do not double count on re-render).
  if (S.user) return S.user;
  S.user = beginVisit();
  return S.user;
}

function paintUserChip(u) {
  const chip = $('#user-chip');
  if (!chip) return;
  const n = u.visits || 1;
  const first = fmtDate(new Date(u.firstVisit), { day: 'numeric', month: 'short' });
  chip.textContent = n > 1 ? `Welcome back · visit ${n} since ${first}` : `No sign-in needed · visit ${n} · today`;
  chip.title = `Anonymous visitor ID: ${u.id}. Stored in this browser only.`;
}

/* ------------------------------------------------------------ workspace skeleton */
/* Tab icons + short labels (the tab strip rotates with the screen: icons on portrait/touch, labels on wide). */
const TAB_ICONS = {
  sign: '<path d="M4 19.5h16M5 16l2.2-5.2 6.6-6.6 3.2 3.2-6.6 6.6L5 16z"/><path d="M12.2 6.4l3.4 3.4"/>',
  compress: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M12 10v4M9 14h6M9 17h6"/>',
  pages: '<rect x="4" y="5" width="7" height="14" rx="1.5"/><rect x="13" y="5" width="7" height="14" rx="1.5"/>',
  img2pdf: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/>',
  pdf2img: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M11 12v5M8.5 14.5L11 17l2.5-2.5"/>',
  pdf2txt: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M9.5 12h5M9.5 15h3.5"/>',
  invoice: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  protect: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
};
const TAB_SHORT = { sign: 'Sign', compress: 'Compress', pages: 'Pages', img2pdf: 'Img → PDF', pdf2img: 'PDF → Img', pdf2txt: 'PDF → Text', invoice: 'Invoice', protect: 'Protect', unlock: 'Unlock' };

function buildWorkspace() {
  ws = $('#workspace');
  headerDrop = $('#header-drop');
  breadcrumb = el('nav', { class: 'ws-crumbs', 'aria-label': 'Tools', role: 'tablist' },
    ...Object.entries(TOOLS).map(([id, t]) => {
      const b = el('button', { type: 'button', class: 'crumb', dataset: { tool: id }, role: 'tab', title: t.name, 'aria-label': t.name });
      b.append(
        el('span', { class: 'c-ic', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${TAB_ICONS[id] || ''}</svg>` }),
        el('span', { class: 'c-lbl c-lbl-full', text: t.name }),
        el('span', { class: 'c-lbl c-lbl-short', text: TAB_SHORT[id] || t.name }),
      );
      b.addEventListener('click', () => openTool(id));
      return b;
    }));
  ws.innerHTML = '';
  const bar = el('div', { class: 'ws-bar' },
    el('a', { class: 'ws-back', href: '#top', html: '← <span>Landing</span>', 'aria-label': 'Back to the landing page' }),
    el('div', { class: 'ws-title' }, el('span', { class: 'ws-title-k', text: 'Workspace' }), el('span', { class: 'ws-title-sep', text: '·' }), el('strong', { id: 'ws-tool-name', text: 'Choose a tool' })),
    el('div', { class: 'spacer' }),
    el('span', { class: 'chip soft', id: 'user-chip', text: '' }),
    el('span', { class: 'chip good', text: 'Private & on-device' }));
  ws.append(bar, breadcrumb);
  stageEl = el('div', { class: 'ws-stage' });
  ws.append(stageEl);
  // the "← Landing" link returns to the top and restores the landing's smooth anchor scrolling
  bar.querySelector('.ws-back')?.addEventListener('click', () => { leaveWorkspaceScroll(); });
  // tabs turn with the screen: re-orient on rotation or resize (debounced)
  orientTabs();
  let orientT = null;
  const reorient = () => { clearTimeout(orientT); orientT = setTimeout(orientTabs, 120); };
  window.addEventListener('orientationchange', () => setTimeout(orientTabs, 260));
  if (window.visualViewport) visualViewport.addEventListener('resize', reorient);
  window.addEventListener('resize', reorient);
  try { screen.orientation?.addEventListener('change', () => setTimeout(orientTabs, 260)); } catch { /* ignore */ }
  try {
    window.matchMedia('(orientation: portrait)').addEventListener('change', reorient);
    window.matchMedia('(orientation: landscape)').addEventListener('change', reorient);
  } catch { /* ignore */ }
  headerTool = $('#ws-tool-name');
  headerDrop = $('#header-drop');
  ws.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); ws.classList.add('is-dragover'); } });
  ws.addEventListener('dragleave', (e) => { if (!ws.contains(e.relatedTarget)) ws.classList.remove('is-dragover'); });
  // The workspace handles its own drops once a tool is open; on the landing (no tool yet) the window-level
  // handler takes over so that dropping anywhere over the workspace still opens the right tool.
  ws.addEventListener('drop', (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault(); ws.classList.remove('is-dragover');
    if (S.stage === 'home' || !S.tool) { routeDroppedFiles([...e.dataTransfer.files]); return; }   // landing: open the right tool
    const files = [...e.dataTransfer.files];
    // dropping onto the landing (select stage) with a non-PDF on a pdf tool suggests the image tool
    if (S.stage === 'select' && TOOLS[S.tool]?.kind === 'pdf' && files[0] && !/\.pdf$/i.test(files[0].name) && !((files[0].type || '') === 'application/pdf')) {
      const rec = recommendedTool(files[0].name, files[0].type || '');
      if (rec === 'img2pdf') { toast('That looks like an image — switching to Images to PDF.'); openTool('img2pdf').then(() => S.mod?.addFiles?.(files)); return; }
      toast('That file is not a PDF — this tool needs a .pdf file.', 'error');
      return;
    }
    handleFiles(files);
  });
}

/* quick drop on the hero + global dragover */
function bindGlobalDrop() {
  let hideTimer = null;
  const overlay = el('div', { class: 'global-drop', hidden: true },
    el('div', { class: 'global-drop-card' }, el('div', { class: 'gdz-ic', html: '⬆' }), el('strong', { text: 'Drop to open the right tool' }), el('span', { text: 'PDF → Sign & more · Images → Images to PDF · it stays on your device' })));
  document.body.appendChild(overlay);
  let depth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; depth++; overlay.hidden = false; });
  window.addEventListener('dragleave', (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) overlay.hidden = true; });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    depth = 0; overlay.hidden = true;
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    // The workspace handles drops itself only when a tool is open; on the landing the window handler is the one
    // that routes the file, wherever it was dropped (including over the empty workspace section).
    if (ws?.contains(e.target) && S.stage !== 'home' && S.tool) return;
    if (e.defaultPrevented) return;      // the hero dropzone / tool panels already handled it
    e.preventDefault();
    routeDroppedFiles(files);
  });
}
/* Route a dropped file to the right tool (PDF -> Sign PDF, image -> Images to PDF). */
function routeDroppedFiles(files) {
  const f = files[0];
  if (!f) return;
  const rec = recommendedTool(f.name, f.type || '');
  if (!rec) { toast('PDFPilot reads PDFs and images (JPG, PNG, WebP, AVIF, HEIC). That file type is not supported.', 'error'); return; }
  openWorkspaceThen(rec, files);
}
async function openWorkspaceThen(tool, files) {
  if (location.hash !== '#workspace') history.replaceState(null, '', location.pathname + location.search + '#workspace');
  await openTool(tool);
  if (TOOLS[tool].kind === 'image') { S.mod?.addFiles?.(files); }
  else await handleFiles(files);
  if (S.stage === 'work' && files[0]) welcomeFile(files[0].name);
}

/* ------------------------------------------------------------ hero quick picker + landing wiring */
function bindLanding() {
  const check = $('.hero-check');
  const heroLinkInp = $('#hero-link input');
  if (check && heroLinkInp) {
    const show = () => check.classList.toggle('ok', heroLinkInp.value.trim().length > 6);
    heroLinkInp.addEventListener('input', show);
    show();
  }
  // tool cards
  $$('[data-open-tool]').forEach((c) => {
    const go = (e) => { if (e.target.closest('a')) return; openTool(c.dataset.openTool); };
    c.addEventListener('click', go);
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } });
  });
  // hero dropzone
  const dz = $('#hero-drop');
  if (dz) {
    const inp = $('#hero-file');
    dz.addEventListener('click', () => inp.click());
    dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
    inp.addEventListener('change', () => { if (inp.files.length) openWorkspaceThen(recommendedTool(inp.files[0].name, inp.files[0].type || '') || 'sign', [...inp.files]); inp.value = ''; });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation(); dz.classList.remove('over');
      const files = [...(e.dataTransfer?.files || [])];
      if (!files.length) return;
      const rec = recommendedTool(files[0].name, files[0].type || '');
      if (!rec) { toast('Drop a PDF or an image (JPG, PNG, WebP, AVIF, HEIC) to get started.', 'error'); return; }
      // the window-level drop handler also fires; stop propagation above prevents double handling
      openWorkspaceThen(rec, files);
    });
  }
  const linkForm = $('#hero-link');
  if (linkForm) {
    linkForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = linkForm.querySelector('input').value.trim();
      if (!url) { toast('Paste a link to a PDF first.', 'error'); return; }
      await openSignWithLink(url);
    });
  }
  // footer year
  $$('[data-year]').forEach((n) => { n.textContent = String(new Date().getFullYear()); });
}

/* ------------------------------------------------------------ boot */
function boot() {
  buildWorkspace();
  bindLanding();
  bindGlobalDrop();

  // a landing anchor click (e.g. #tools) after returning from the workspace should smooth-scroll again. Chromium
  // sometimes drops the first fragment scroll after a smooth scroll to #top was interrupted (same-tab anchor reuse),
  // so doing it here as well makes sure the section still comes into view.
  window.addEventListener('hashchange', () => {
    if (location.hash === '#workspace') return;
    leaveWorkspaceScroll();
    const id = location.hash.slice(1);
    if (!id || id === 'top') return;
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const user = initUser();
  paintUserChip(user);

  // Optional Google sign-in (Firebase Auth). The tools work without it; signing in adds the account chip and
  // lets the same Google ID token unlock the PDFPilot MCP for ai.ionity.co.za / scope.ionity.co.za / mcp.ionity.co.za.
  import('/assets/js/auth.js').then(({ initAuth, mountAuthUI, AUTH }) => {
    mountAuthUI($('#auth-host'), (u) => {
      if (!u) return;
      try {
        globalThis.gtag?.('set', { user_id: S.userKey, user_properties: { signed_in: 'google' } });
        track('sign_in_google', { method: 'google' });
      } catch { /* ignore */ }
      const chip = $('#user-chip');
      if (chip) chip.textContent = `Signed in · ${(u.displayName || u.email || 'Google').split(' ')[0]}`;
    });
    initAuth();
  }).catch((e) => console.warn('auth module failed to load', e));

  const consent = getConsent();
  if (consent === 'all') initGa();
  else if (consent !== 'essential') showCookieBar();

  // deep link: ?tool=pages#workspace, or the page's data-default-tool (e.g. /sign-pdf/)
  const params = new URLSearchParams(location.search);
  const tool = params.get('tool') || document.body.dataset.defaultTool || null;
  disableHashScrollForWorkspace();
  if (tool && TOOLS[tool]) {
    openTool(tool);
  } else if (location.hash === '#workspace' || location.hash === '#home-drop') {
    // deep link to the workspace: show the home card and put it at the top of the screen (twice: once after paint,
    // because the hash's own anchor scroll can land a moment later)
    renderWorkspaceHeader(null);
    S.stage = 'home';
    renderStage();
    scrollWorkspaceIntoView('auto');
    afterPaint(() => scrollWorkspaceIntoView('auto'));
  } else {
    renderWorkspaceHeader(null);
    S.stage = 'home';
    renderStage();
  }
}

function showCookieBar() {
  const bar = el('div', { class: 'cookie-bar', role: 'dialog', 'aria-label': 'Cookie notice' },
    el('div', { class: 'cookie-text' },
      el('strong', { text: 'Cookies, briefly.' }),
      el('span', { html: 'We set one anonymous cookie so the tool remembers your visit, and — only if you allow it — Google Analytics to see which tools are useful. No sign-in, no advertising cookies, no file contents. <a href="/privacy/">Read the privacy note</a>.' })),
    el('div', { class: 'cookie-actions' },
      el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Essential only', onclick: () => setConsent('essential') }),
      el('button', { class: 'btn btn-primary btn-sm', type: 'button', text: 'Allow analytics', onclick: () => setConsent('all') })));
  document.body.appendChild(bar);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

/* Glossy 3D mouse-follow engine (like www.ionity.co.za): the card tilts toward the pointer and a specular glare
   follows the mouse across the card surface. Fine pointers only; respects prefers-reduced-motion; skipped for
   cards that contain forms/inputs (tool cards, tool grid, home tools, promise cards, hero panel). */
function initGlossy3D() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const SELECTOR = '.tool-card, .promise article, .home-tool, .mode-card';
  const els = Array.from(document.querySelectorAll(SELECTOR));
  if (!els.length) return;
  const items = els.map((el) => {
    el.classList.add('ion-tilt-block');
    if (!el.querySelector(':scope > .ion-gloss-layer')) {
      const gloss = document.createElement('span');
      gloss.className = 'ion-gloss-layer';
      gloss.setAttribute('aria-hidden', 'true');
      el.appendChild(gloss);
    }
    return { el, maxDeg: 4.6, rx: 0, ry: 0, trx: 0, try_: 0, gx: 50, gy: 15, tgx: 50, tgy: 15, visible: true };
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { const it = items.find((x) => x.el === e.target); if (it) it.visible = e.isIntersecting; }
    }, { rootMargin: '140px' });
    items.forEach((it) => io.observe(it.el));
  }
  let mouseX = innerWidth * 0.5, mouseY = innerHeight * 0.35, active = false, rafId = 0;
  function step() {
    let moving = false;
    const vw = innerWidth || 1, vh = innerHeight || 1, radius = Math.max(vw, vh) * 0.75;
    for (const it of items) {
      if (!it.visible) continue;
      const rect = it.el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const dx = mouseX - (rect.left + rect.width / 2), dy = mouseY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      const inside = mouseX >= rect.left && mouseX <= rect.right && mouseY >= rect.top && mouseY <= rect.bottom;
      if (active && dist < radius) {
        const falloff = inside ? 1 : Math.pow(Math.max(0, 1 - dist / radius), 1.35) * 0.72;
        const nx = Math.max(-1.25, Math.min(1.25, dx / (rect.width * 0.6 + 140)));
        const ny = Math.max(-1.25, Math.min(1.25, dy / (rect.height * 0.6 + 140)));
        it.try_ = nx * it.maxDeg * falloff;
        it.trx = -ny * it.maxDeg * falloff;
        it.tgx = Math.max(-15, Math.min(115, ((mouseX - rect.left) / rect.width) * 100));
        it.tgy = Math.max(-15, Math.min(115, ((mouseY - rect.top) / rect.height) * 100));
      } else { it.trx = 0; it.try_ = 0; it.tgx = 50; it.tgy = 15; }
      it.rx += (it.trx - it.rx) * 0.09; it.ry += (it.try_ - it.ry) * 0.09;
      it.gx += (it.tgx - it.gx) * 0.11; it.gy += (it.tgy - it.gy) * 0.11;
      const near = Math.abs(it.trx - it.rx) > 0.02 || Math.abs(it.try_ - it.ry) > 0.02 || Math.abs(it.tgx - it.gx) > 0.25 || Math.abs(it.tgy - it.gy) > 0.25;
      if (near) moving = true;
      it.el.style.transform = `perspective(1100px) rotateX(${it.rx.toFixed(2)}deg) rotateY(${it.ry.toFixed(2)}deg)`;
      it.el.style.setProperty('--gx', `${it.gx.toFixed(1)}%`);
      it.el.style.setProperty('--gy', `${it.gy.toFixed(1)}%`);
    }
    if (moving) { rafId = requestAnimationFrame(step); } else { rafId = 0; }
  }
  const kick = () => { if (!rafId) rafId = requestAnimationFrame(step); };
  window.addEventListener('pointermove', (e) => { mouseX = e.clientX; mouseY = e.clientY; active = true; kick(); }, { passive: true });
  window.addEventListener('pointerleave', () => { active = false; kick(); });
  window.addEventListener('blur', () => { active = false; kick(); });
  window.addEventListener('scroll',kick, { passive: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGlossy3D);
else initGlossy3D();

/* 3D follow for the headline block and the header bar (ionity.co.za style): the hero copy tilts slightly toward the
   pointer and a soft sheen tracks it; the topbar links lift a touch as the pointer passes. Fine pointers only. */
function initHeadline3D() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const copy = document.querySelector('.hero-copy');
  const topbar = document.querySelector('.topbar');
  const heads = Array.from(document.querySelectorAll('.lp-sec > h2'));
  const targets = [];
  if (copy) { copy.classList.add('ion-3d'); targets.push({ el: copy, maxDeg: 2.6, gx: 50, gy: 30 }); }
  for (const h of heads) { h.classList.add('ion-3d'); targets.push({ el: h, maxDeg: 2.2, gx: 50, gy: 30 }); }
  let mx = innerWidth / 2, my = innerHeight * 0.3, active = false, raf = 0;
  for (const t of targets) { t.rx = 0; t.ry = 0; t.trx = 0; t.try_ = 0; t.curx = 50; t.cury = 30; t.tgx = 50; t.tgy = 30; }
  function step() {
    let moving = false;
    for (const t of targets) {
      const r = t.el.getBoundingClientRect();
      if (!r.width || !r.height) { t.trx = 0; t.try_ = 0; continue; }
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = mx - cx, dy = my - cy, dist = Math.hypot(dx, dy), R = Math.max(innerWidth, innerHeight) * 0.8;
      const insideX = mx >= r.left - 80 && mx <= r.right + 80, insideY = my >= r.top - 60 && my <= r.bottom + 60;
      if (active && insideX && insideY) {
        t.try_ = Math.max(-2.6, Math.min(2.6, dx / (r.width * 0.6 + 200))) * t.maxDeg;
        t.trx = -Math.max(-2.6, Math.min(2.6, dy / (r.height * 0.6 + 160))) * t.maxDeg;
        t.tgx = Math.max(-20, Math.min(120, ((mx - r.left) / r.width) * 100));
        t.tgy = Math.max(-20, Math.min(120, ((my - r.top) / r.height) * 100));
      } else if (dist < R) {
        const f = Math.pow(Math.max(0, 1 - dist / R), 1.6) * 0.4;
        t.try_ = Math.max(-1.2, Math.min(1.2, dx / 300)) * t.maxDeg * f;
        t.trx = -Math.max(-1.2, Math.min(1.2, dy / 300)) * t.maxDeg * f;
        t.tgx = 50; t.tgy = 30;
      } else { t.trx = 0; t.try_ = 0; }
      t.rx += (t.trx - t.rx) * 0.1; t.ry += (t.try_ - t.ry) * 0.1;
      t.curx += (t.tgx - t.curx) * 0.14; t.cury += (t.tgy - t.cury) * 0.14;
      if (Math.abs(t.trx - t.rx) > .02 || Math.abs(t.try_ - t.ry) > .02 || Math.abs(t.tgx - t.curx) > .3 || Math.abs(t.tgy - t.cury) > .3) moving = true;
      t.el.style.transform = `perspective(1000px) rotateX(${t.rx.toFixed(2)}deg) rotateY(${t.ry.toFixed(2)}deg)`;
      t.el.style.setProperty('--gx', t.curx.toFixed(1) + '%');
      t.el.style.setProperty('--gy', t.cury.toFixed(1) + '%');
    }
    if (moving) raf = requestAnimationFrame(step); else raf = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
  window.addEventListener('pointermove', (e) => {
    mx = e.clientX; my = e.clientY; active = true;
    // topbar links: tiny lift toward the cursor when it is over the bar
    if (topbar) {
      const links = topbar.querySelectorAll('.lockup, .topnav a, .btn, .icon-btn');
      const py = e.clientY, over = py < topbar.getBoundingClientRect().bottom + 6;
      for (const a of links) {
        if (!over) { a.style.transform = ''; continue; }
        const r = a.getBoundingClientRect();
        const d = (e.clientX - (r.left + r.width / 2)) / (r.width / 2 + 90);
        if (Math.abs(d) < 1.6 && e.clientX > r.left - 90 && e.clientX < r.right + 90) a.style.transform = `translateY(-1.5px) scale(${(1 + 0.04 * Math.max(0, 1 - Math.abs(d))).toFixed(3)})`;
        else a.style.transform = '';
      }
    }
    kick();
  }, { passive: true });
  window.addEventListener('pointerleave', () => { active = false; kick(); });
  window.addEventListener('blur', () => { active = false; kick(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHeadline3D);
else initHeadline3D();
