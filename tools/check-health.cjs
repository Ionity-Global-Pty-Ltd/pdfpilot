const fs = require('fs');
for (const f of ['index.html', 'policy/index.html', 'terms/index.html', 'mcp/index.html', 'sign-pdf/index.html', 'privacy/index.html']) {
  const t = fs.readFileSync('dist/' + f, 'utf8');
  const m = [...t.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  let bad = 0;
  for (const x of m) { try { JSON.parse(x[1]); } catch (e) { bad++; console.log('BAD', f, e.message.slice(0, 80)); } }
  const strip = (t.match(/class="policy-strip"/g) || []).length;
  const copy = (t.match(/name="copyright"/g) || []).length;
  const pol = (t.match(/href="\/policy\/"/g) || []).length;
  console.log(f.padEnd(24), 'ld-blocks', m.length, 'bad', bad, '| strip', strip, '| copyright', copy, '| policy-links', pol);
}
