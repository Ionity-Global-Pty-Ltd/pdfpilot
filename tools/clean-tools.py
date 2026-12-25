import io
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools.js"
t = io.open(p, encoding="utf-8").read()

start = t.index("export async function loadFile({ name, bytes, source }) {")
end = t.index("async function openTemplate() {")
new = '''export async function loadFile({ name, bytes, source }) {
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
    const modFile = await import(`/assets/js/tools/${modName}.js`);
    await loadPdfLib();
    // check for password protection
    try { await doc.getPage(1); } catch (e) { if (/password|encrypted/i.test(String(e?.message || e))) throw new Error('This PDF is encrypted. Use Unlock PDF (coming soon) first.'); }
    S.pdfjsDoc = doc;
    const factory = { sign: 'createSignTool', compress: 'createCompressTool', pages: 'createPagesTool', pdf2img: 'createPdf2ImgTool', pdf2txt: 'createPdf2TxtTool' }[modName];
    S.mod = modFile[factory](ctx);
    S.modName = modName;
    S.stage = 'work';
    track('tool_work_started', { tool: S.tool, pages: doc.numPages, source });
    if (document.body.dataset.defaultTool) scrollWorkspaceIntoView('auto');
    await S.mod.start();
    if (S.stage === 'work') renderStage();
  } catch (e) {
    S.stage = 'select';
    renderStage();
    toast(friendlyError(e), 'error');
  } finally {
    setBusy(false);
  }
}

'''
t = t[:start] + new + t[end:]

# clean debug tracing blocks in handleLink
old = '''  window.__pp = window.__pp || {};
  window.__pp.trace = (m) => { (window.__pp.log = window.__pp.log || []).push(m); };
  window.__pp.trace('handleLink start ' + url);
  setBusy(true, 'Fetching the link…');
  try {
    const res = await fetchUrlBytes(url, (stage) => progress(stage));
    window.__pp.trace('fetched ' + (res.bytes?.length));
    const { sniffPdf } = await import('/assets/js/core.js');
    if (!sniffPdf(res.bytes)) throw new Error('That link did not return a PDF file.');
    setBusy(false);
    window.__pp.trace('sniffed ok');
    if (toolId) {
      if (location.hash !== '#workspace') history.replaceState(null, '', location.pathname + location.search + '#workspace');
      await openTool(toolId);
      window.__pp.trace('openTool done');
    }
    window.__pp.trace('calling loadFile');
    await loadFile({ name: res.name && /\\.pdf$/i.test(res.name) ? res.name : 'linked-document.pdf', bytes: res.bytes, source: 'link' });
    window.__pp.trace('loadFile done');'''
new2 = '''  setBusy(true, 'Fetching the link…');
  try {
    const res = await fetchUrlBytes(url, (stage) => progress(stage));
    const { sniffPdf } = await import('/assets/js/core.js');
    if (!sniffPdf(res.bytes)) throw new Error('That link did not return a PDF file.');
    setBusy(false);
    if (toolId) {
      if (location.hash !== '#workspace') history.replaceState(null, '', location.pathname + location.search + '#workspace');
      await openTool(toolId);
    }
    await loadFile({ name: res.name && /\\.pdf$/i.test(res.name) ? res.name : 'linked-document.pdf', bytes: res.bytes, source: 'link' });'''
print("handleLink trace found:", old in t)
t = t.replace(old, new2)
io.open(p, "w", encoding="utf-8", newline="\n").write(t)

s = io.open(r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools\sign.js", encoding="utf-8").read()
s = s.replace("""      ctx.setStage('work');           // re-parents the root (renderStage handles an already-attached root)
      await renderPage(1);
      track('sign_pdf_open', { pages: st.pages });""", """      ctx.setStage('work');           // re-parents the root (renderStage handles an already-attached root)
      requestAnimationFrame(() => { renderPage(1).catch(() => {}); });
      track('sign_pdf_open', { pages: st.pages });""")
io.open(r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools\sign.js", "w", encoding="utf-8", newline="\n").write(s)
print("done")
