/* Tiny static + API dev server for local testing (mirrors the worker's routing closely enough for E2E). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const DIST = path.join(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 8123);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.ico': 'image/x-icon' };

function serveStatic(req, res, urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  let file = path.join(DIST, p);
  if (!file.startsWith(DIST)) { res.writeHead(403); return res.end('no'); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (fs.existsSync(file + '.html')) file += '.html';
    else if (fs.existsSync(path.join(file, 'index.html'))) file = path.join(file, 'index.html');
    else { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  }
  const ext = path.extname(file).toLowerCase();
  const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' };
  if (ext === '.mjs' || ext === '.js') headers['access-control-allow-origin'] = '*';
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  if (u.pathname === '/api/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true })); }
  if (u.pathname === '/api/proxy') {
    const target = u.searchParams.get('url');
    try {
      const tu = new URL(target);
      if (!/^https?:$/.test(tu.protocol) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(tu.hostname)) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: 'blocked' })); }
      const up = await fetch(tu.href, { headers: { 'user-agent': 'PDFPilotLinkFetcher/1.0' } });
      const buf = Buffer.from(await up.arrayBuffer());
      res.writeHead(up.status, { 'content-type': up.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'no-store', 'x-pdfpilot-proxy': 'stream-only' });
      return res.end(buf);
    } catch (e) { res.writeHead(502, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: String(e) })); }
  }
  // serve test fixtures under /__fixtures for the link test
  if (u.pathname.startsWith('/__fixtures/')) {
    const f = path.join(__dirname, 'fixtures', path.basename(u.pathname));
    const types = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic' };
    const ext = (u.pathname.split('.').pop() || '').toLowerCase();
    if (fs.existsSync(f)) { res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }); return fs.createReadStream(f).pipe(res); }
    res.writeHead(404); return res.end('nf');
  }
  serveStatic(req, res, u.pathname);
});
server.listen(PORT, () => console.log(`pdfpilot test server on http://localhost:${PORT}`));
