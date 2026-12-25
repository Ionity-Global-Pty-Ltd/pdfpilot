import io, re
p = r"E:\.DeepSeek\.pdf-ionity\tools\build-pages.mjs"
t = io.open(p, encoding="utf-8").read()
# escape non-ASCII as JS unicode escapes inside the template module
for ch, esc in {"\u00b7": "\\u00b7", "\u2014": "\\u2014", "\u2013": "\\u2013", "\u201c": "\\u201c", "\u201d": "\\u201d", "\u2026": "\\u2026", "\u2190": "\\u2190", "\u00a9": "\\u00a9", "\u2192": "\\u2192"}.items():
    t = t.replace(ch, esc)
# make the hero-tag replacement robust + fix anchors
old = 'html = html.replace(/<p class="hero-tag">[\\s\\S]*?<\\/p>/, `<p class="hero-tag"><span class="dotlive" aria-hidden="true"></span> ${esc(v.k)} \\u00b7 free \\u00b7 no sign-in</p>`);'
new = ('html = html.replace(/<p class="hero-tag"><span class="dotlive"[\\s\\S]*?<\\/p>/, () => `<p class="hero-tag"><span class="dotlive" aria-hidden="true"></span> ${esc(v.k)} \\u00b7 free \\u00b7 no sign-in</p>`);\n'
       '  html = html.replace(/href="#(tools|how|privacy|faq|top)"/g, \'href="/#$1"\');')
print("hero-tag found:", old in t)
t = t.replace(old, new)
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
