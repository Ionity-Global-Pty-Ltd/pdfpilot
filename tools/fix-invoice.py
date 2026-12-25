import io
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools\invoice.js"
t = io.open(p, encoding="utf-8").read()
i = t.find("    logoInp.addEventListener('change', () => {")
j = t.find("    const logoRow", i)
assert i > 0 and j > i
t = t[:i] + t[j:]
io.open(p, "w", encoding="utf-8", newline="\n").write(t)
print("removed duplicate listener block:", t.count("logoInp.addEventListener('change'"))
