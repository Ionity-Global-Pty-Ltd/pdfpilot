import io
p = r"E:\.DeepSeek\.pdf-ionity\firebase.json"
t = io.open(p, encoding="utf-8").read()
if '"redirects"' not in t:
    old = '    "rewrites": ['
    new = ('    "redirects": [\n'
           '      { "source": "/.well-known/mcp.json", "destination": "https://mcp.ionity.co.za/.well-known/mcp.json", "type": 301 },\n'
           '      { "source": "/.well-known/agent-card.json", "destination": "https://mcp.ionity.co.za/.well-known/agent-card.json", "type": 301 },\n'
           '      { "source": "/.well-known/ard.json", "destination": "https://mcp.ionity.co.za/.well-known/ard.json", "type": 301 }\n'
           '    ],\n'
           '    "rewrites": [')
    assert old in t
    t = t.replace(old, new, 1)
    io.open(p, "w", encoding="utf-8", newline="\n").write(t)
    print("redirects added")
else:
    print("already there")
