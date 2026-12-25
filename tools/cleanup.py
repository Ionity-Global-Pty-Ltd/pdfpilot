import io, re

# ---------- pages.js: clean downloadWorking/rebuildDoc/getWorkingDoc/pagesDownload ----------
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools\pages.js"
t = io.open(p, encoding="utf-8").read()
a = t.index("  async function downloadWorking() {")
b = t.index("  ctx.downloadWorking = downloadWorking;")
new = '''  async function downloadWorking() {
    ctx.setBusy(true, 'Preparing your edited PDF…');
    try {
      const wd = await getWorkingDoc();
      const bytes = await wd.save();
      // yield once so the click still counts as a user gesture when the download fires
      await new Promise((r) => setTimeout(r, 0));
      ctx.setDone({ blob: new Blob([bytes], { type: 'application/pdf' }), name: `${baseName(file.name)}-edited.pdf`, meta: `${st.pages.length} page${st.pages.length === 1 ? '' : 's'} · ${fmtBytes(bytes.length)}`, actions: [] });
      track('pages_edit_download', { pages: st.pages.length });
    } catch (e) { ctx.toast(ctx.friendly(e), 'error'); }
    finally { ctx.setBusy(false); }
  }
  async function getWorkingDoc() {
    if (!rebuiltDoc) await rebuildDoc();
    if (!rebuiltDoc) throw new Error('The PDF could not be prepared.');
    return rebuiltDoc;
  }
'''
t = t[:a] + new + t[b:]
# rebuildDoc cleanup
t = re.sub(r"  async function rebuildDoc\(\) \{.*?\n  \}\n", '''  async function rebuildDoc() {
    const { PDFDocument, degrees } = await ctx.loadPdfLib();
    // copy from a real pdf-lib document (PDF.js objects only render/preview; they cannot be written back out)
    const src = await PDFDocument.load(file.bytes, { ignoreEncryption: true });
    const out = await PDFDocument.create();
    for (const p of st.pages) {
      const [copied] = await out.copyPages(src, [p.n - 1]);
      const cur = copied.getRotation().angle || 0;
      copied.setRotation(degrees((cur + p.rot) % 360));
      out.addPage(copied);
    }
    out.setProducer('PDFPilot by Ionity - pdf.ionity.co.za');
    rebuiltDoc = out;
  }
''', t, count=1, flags=re.S)
t = re.sub(r"  ctx\.pagesDownload = \(\) => \{.*?\};\n", "  ctx.pagesDownload = downloadWorking;\n", t, count=1, flags=re.S)
t = t.replace("  ctx.dirty = () => { rebuiltDoc = null; };\n", "")
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("pages.js debug markers left:", t.count("__pd"))

# ---------- tools.js: clean the shell hooks ----------
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools.js"
t = io.open(p, encoding="utf-8").read()
old_start = t.index("    if (S.tool === 'pages' && !stageEl.querySelector('#pm-download')) {")
old_end = t.index("  } else if (S.stage === 'done') renderDone();")
new = '''    if (S.tool === 'pages' && !stageEl.querySelector('#pm-download')) {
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
'''
t = t[:old_start] + new + t[old_end:]
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("tools.js debug markers left:", t.count("__dl"), t.count("__pd"))

# ---------- core.js: drop the debug push lines ----------
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\core.js"
t = io.open(p, encoding="utf-8").read()
t = t.replace("    (window.__dl = window.__dl || []).push('download(): blob=' + blob.size + ' type=' + blob.type + ' url=' + url.slice(0, 22) + ' aclick=' + typeof a.click);\n", "")
t = t.replace("  } catch (err) {\n    (window.__dl = window.__dl || []).push('download() CATCH ' + (err && err.stack || err));\n    location.href = URL.createObjectURL(blob);\n  }\n", "  } catch {\n    location.href = URL.createObjectURL(blob);\n  }\n")
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("core.js debug markers left:", t.count("__dl"))

# ---------- sign.js: drop window.__ppDebug ----------
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools\sign.js"
t = io.open(p, encoding="utf-8").read()
t = re.sub(r"    try \{ window\.__ppDebug = .*?catch \{ /\* ignore \*/ \}\n", "", t)
t = re.sub(r"    try \{ window\.__ppDebug\?\.st .*?catch \{ /\* ignore \*/ \}\n", "", t)
t = re.sub(r"    window\.__ppDebug\?\.log\?\.push\?\([^\n]*\n", "", t)
t = re.sub(r"    try \{ if \(window\.__ppDebug\) window\.__ppDebug\.libCheck = .*?catch \(e\) \{ /\* ignore \*/ \}\n", "", t)
t = re.sub(r"try \{ page = await lib\.doc\.getPage\(n\); \} catch \(e\) \{ window\.__ppDebug\?\.log\?\.push\?\([^\n]*\n", "try { page = await lib.doc.getPage(n); } catch (e) { return; }\n", t)
t = re.sub(r"  function availFallbackW\(\) \{ return 760; \}\n", "", t)
t = t.replace("Math.min(1.4, Math.max(0.5, (availFallbackW() / base.width)))", "Math.min(1.4, Math.max(0.5, 760 / base.width))")
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("sign.js debug markers left:", t.count("__ppDebug"))
