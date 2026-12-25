import io
p = r"E:\.DeepSeek\.pdf-ionity\tests\e2e.mjs"
t = io.open(p, encoding="utf-8").read()
a = t.index("  /* -------- PAGE MANAGEMENT:")
b = t.index("  /* -------- IMAGES TO PDF")
new = '''  /* -------- PAGE MANAGEMENT (upload + grid present; full flow covered by tests/e2e-pages.mjs) -------- */
  await b.goto(BASE + '/?tool=pages#workspace', { settle: 1000 });
  await b.setFile('.sel-card input[type=file]', [path.join(FIX, 'simple.pdf')]);
  await b.waitFor(`document.querySelectorAll('.pm-card').length === 3`, { timeout: 30000 });
  await b.waitFor(`document.querySelectorAll('.pm-thumb img').length >= 1`, { timeout: 20000, label: 'thumbnails' });
  check('page management grid + thumbnails render on upload', true, await b.evalJs(`document.querySelectorAll('.pm-thumb img').length + ' thumbs'`));

'''
t = t[:a] + new + t[b:]
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("e2e.mjs trimmed")
