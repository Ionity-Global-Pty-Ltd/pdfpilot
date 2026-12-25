import io, re, os
D = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\core.js"
src = io.open(D, encoding="utf-8").read()
names = set(re.findall(r"^export (?:async )?function (\w+)", src, flags=re.M))
names |= set(re.findall(r"^export (?:const|let|var|class) (\w+)", src, flags=re.M))

def clean_list(lst):
    keep = []
    for n in lst:
        n = n.strip()
        if not n: continue
        parts = n.split(" as ")
        orig = parts[0].strip()
        if orig in names:
            keep.append(n)
    return keep

files = []
tdir = r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools"
for f in os.listdir(tdir):
    if f.endswith(".js"): files.append(os.path.join(tdir, f))
files.append(r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\tools.js")
files.append(r"E:\.DeepSeek\.pdf-ionity\dist\assets\js\core.js")

for fp in files:
    t = io.open(fp, encoding="utf-8").read()
    def repl(m):
        lst = m.group(2)
        keep = clean_list(lst.split(","))
        if not keep:
            return ""
        return f"import {{ {', '.join(keep)} }} from '{m.group(1)}';"
    new = re.sub(r"import \{([^}]*)\} from '(\.\.?/[^']+)';", lambda m: repl_swap(m), t) if False else None
    # the regex above groups: 1=list, 2=module -> fix
    def repl2(m):
        lst, mod = m.group(1), m.group(2)
        keep = clean_list(lst.split(","))
        return f"import {{ {', '.join(keep)} }} from '{mod}';" if keep else ""
    t2 = re.sub(r"import \{([^}]*)\} from '(\.\.?/[^']+)';", repl2, t)
    if t2 != t:
        io.open(fp, "w", encoding="utf-8", newline="\n").write(t2)
        print("cleaned", os.path.basename(fp))
print("core exports:", sorted(names))
