/* Link hygiene: bare ionity.co.za → www.ionity.co.za; scope./ai. links in the MCP page → www.ionity.co.za.
   Files: all dist html + build scripts. */
import fs from 'node:fs';
import path from 'node:path';
const DIST = path.join(process.cwd(), 'dist');
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html') || e.name.endsWith('.txt') || e.name === 'sitemap.xml') files.push(p); } })(DIST);
for (const f of ['tools/build-pages.mjs', 'tools/build-policy.mjs', 'tools/build-mcp-page.mjs']) if (fs.existsSync(f)) files.push(path.resolve(f));
let n = 0;
for (const f of files) {
  let t = fs.readFileSync(f, 'utf8'), o = t;
  t = t.replace(/href="https:\/\/ionity\.co\.za"/g, 'href="https://www.ionity.co.za"');
  t = t.replace(/>ionity\.co\.za<\/a>/g, '>www.ionity.co.za</a>');
  t = t.replace(/https:\/\/ionity\.co\.za\/(?!)/g, 'https://www.ionity.co.za/');
  if (f.replace(/\\/g, '/').endsWith('/mcp/index.html')) {
    t = t.replace(/<a href="https:\/\/scope\.ionity\.co\.za\/[^"]*">scope\.ionity\.co\.za<\/a>/g, '<a href="https://www.ionity.co.za/">www.ionity.co.za</a>');
    t = t.replace(/<a href="https:\/\/ai\.ionity\.co\.za\/[^"]*">ai\.ionity\.co\.za<\/a>/g, '<a href="https://www.ionity.co.za/">www.ionity.co.za</a>');
  }
  if (t !== o) { fs.writeFileSync(f, t); n++; }
}
console.log('files updated:', n);
console.log('bare ionity hrefs left:', files.filter((f) => /href="https:\/\/ionity\.co\.za"/.test(fs.readFileSync(f, 'utf8'))).length);
