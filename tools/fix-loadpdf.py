import io, re
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools.js"
t = io.open(p, encoding="utf-8").read()

old = """function renderWorkspaceHeader(toolId) {
  const t = TOOLS[toolId];
  headerTool.textContent = t?.name || 'Choose a tool';
  breadcrumb.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tool === toolId));
}"""
new = """function renderWorkspaceHeader(toolId) {
  const t = TOOLS[toolId];
  const nameNode = headerTool || document.getElementById('ws-tool-name');
  if (nameNode) nameNode.textContent = t?.name || 'Choose a tool';
  document.querySelectorAll('.crumb').forEach((b) => b.classList.toggle('active', b.dataset.tool === toolId));
}"""
assert old in t
t = t.replace(old, new)

old = """  headerTool = $('#ws-tool-name', ws) || el('span');
  breadcrumb = el('nav', { class: 'ws-crumbs', 'aria-label': 'Tools' },"""
new = """  breadcrumb = el('nav', { class: 'ws-crumbs', 'aria-label': 'Tools' },"""
assert old in t
t = t.replace(old, new)

old = """  ws.append(bar, breadcrumb);
  stageEl = el('div', { class: 'ws-stage' });
  ws.append(stageEl);"""
new = """  ws.append(bar, breadcrumb);
  stageEl = el('div', { class: 'ws-stage' });
  ws.append(stageEl);
  headerTool = $('#ws-tool-name');
  headerDrop = $('#header-drop');"""
assert old in t
t = t.replace(old, new)

old = """  loadPdfLib: async () => (await import('/assets/js/core.js')).loadPdfLib(),"""
new = """  loadPdfLib: async () => (await import('/assets/js/core.js')).loadPdfLib(),
  /* Make sure a PDF.js document is open for the current file (tools call this defensively in start()). */
  loadPdf: async () => {
    if (S.pdfjsDoc) return S.pdfjsDoc;
    const { openPdfJs, sniffPdf } = await import('/assets/js/core.js');
    if (!S.bytes || !sniffPdf(S.bytes)) throw new Error('Invalid PDF');
    S.pdfjsDoc = await openPdfJs(S.bytes);
    return S.pdfjsDoc;
  },
  get pdfjsDoc() { return S.pdfjsDoc; },
  forgetPdf: () => { try { S.pdfjsDoc?.destroy?.(); } catch { /* ignore */ } S.pdfjsDoc = null; },"""
assert old in t
t = t.replace(old, new)

# In renderStage, make sure the stage is rendered after start() even if start changed stage
old = """  else if (S.stage === 'work' && S.mod) {
    stageEl.append(S.mod.root);"""
new = """  else if (S.stage === 'work' && S.mod) {
    if (!S.mod.root.isConnected) stageEl.append(S.mod.root);"""
assert old in t
t = t.replace(old, new)

io.open(p, "w", encoding="utf-8", newline="\n").write(t)

# Tools: call ctx.loadPdf() first in start() and re-render on late load
import glob
for f in ["sign.js", "compress.js", "pages.js", "pdf2img.js", "pdf2txt.js"]:
    fp = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools" + "\\" + f
    s = io.open(fp, encoding="utf-8").read()
    if f == "sign.js":
        old = "      await ctx.loadPdf(file.bytes);\n      st.pages = lib.numPages;"
        new = "      if (!ctx.pdfjsDoc && ctx.loadPdf) await ctx.loadPdf();\n      st.pages = lib.numPages;"
        assert old in s, f
        s = s.replace(old, new)
        old = "      ctx.setStage('work');\n      track('sign_pdf_open', { pages: st.pages });"
        new = "      ctx.setStage('work');\n      requestAnimationFrame(() => { try { renderPage(st.current).catch(() => {}); } catch { /* ignore */ } });\n      track('sign_pdf_open', { pages: st.pages });"
        assert old in s, f
        s = s.replace(old, new)
    io.open(fp, "w", encoding="utf-8", newline="\n").write(s)
print("tools.js + sign.js patched")
