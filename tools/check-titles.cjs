const fs = require('fs');
const path = require('path');
const files = ['index.html', 'sign-pdf/index.html', 'compress-pdf/index.html', 'merge-pdf/index.html', 'split-pdf/index.html', 'rotate-pdf/index.html', 'images-to-pdf/index.html', 'pdf-to-images/index.html', 'pdf-to-text/index.html', 'invoice-template/index.html', 'protect-pdf/index.html', 'unlock-pdf/index.html'];
for (const f of files) {
  const t = fs.readFileSync(path.join('dist', f), 'utf8');
  const ti = (t.match(/<title>([^<]*)/) || [])[1] || '';
  const de = (t.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const deS = de.replace(/&amp;/g, '&');
  console.log(f.padEnd(28), 'title', String(ti.length).padStart(3), ti.length >= 30 && ti.length <= 65 ? 'OK' : '!!', '| desc', String(deS.length).padStart(3), deS.length >= 110 && deS.length <= 170 ? 'OK' : '!!');
}
