/* Firebase Functions entry for PDFPilot: one HTTPS function that streams a linked PDF/image through
   to the browser (GET /api/proxy?url=…). Nothing is stored. */
const { onRequest } = require('firebase-functions/v2/https');
const { handleProxy } = require('./api/proxy.cjs');

exports.proxy = onRequest({ region: 'europe-west1', cors: false, memory: '256MiB', timeoutSeconds: 60, maxInstances: 10 }, async (req, res) => {
  const url = `https://pdf.ionity.co.za${req.originalUrl || req.url || '/api/proxy'}`;
  const request = new Request(url, { method: req.method, headers: { accept: String(req.headers.accept || '*/*') } });
  const out = await handleProxy(request);
  res.status(out.status);
  out.headers.forEach((v, k) => res.setHeader(k, v));
  if (!out.body) { res.end(); return; }
  const reader = out.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    res.write(Buffer.from(value));
  }
  res.end();
});
