import io, sys
p = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools\compress.js"
t = io.open(p, encoding="utf-8").read()
i = t.find("saveBlob(new Blob([c.bytes]")
print(repr(t[i:i+220]))
