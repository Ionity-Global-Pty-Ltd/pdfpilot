/* PDFPilot link proxy core (CommonJS, zero dependencies) - shared by the Firebase Function, the Firebase Hosting
   page function (ESM wrapper) and the Cloudflare Worker. Streams a remote PDF/image; never stores or logs it. */

const MAX_BYTES = 50 * 1024 * 1024; // 50 MB per proxied link
const TIMEOUT_MS = 25000;

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

/* Block private / loopback / link-local / metadata / multicast targets (SSRF guard). */
function isBlockedHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return true;
  if (h === 'metadata.google.internal' || h === 'metadata.goog' || h === 'instance-data') return true;
  if (h.includes(':')) {
    if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb') || h.startsWith('ff')) return true;
    if (h.startsWith('::ffff:')) return isBlockedHost(h.slice(7));
    return false;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 198 && b >= 18 && b <= 19) return true;
  return false;
}

async function handleProxy(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed' }, 405);
  let target;
  try {
    target = new URL(new URL(request.url).searchParams.get('url') || '');
  } catch {
    return json({ error: 'Bad link. Pass ?url=https://… (a full http or https address).' }, 400);
  }
  if (!/^https?:$/.test(target.protocol)) return json({ error: 'Only http and https links are supported.' }, 400);
  if (target.username || target.password) return json({ error: 'Links with embedded credentials are not supported.' }, 400);
  if (isBlockedHost(target.hostname)) return json({ error: 'That address is not allowed.' }, 403);

  let upstream;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    upstream = await fetch(target.href, {
      method: request.method,
      redirect: 'follow',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; PDFPilotLinkFetcher/1.0; +https://pdf.ionity.co.za/)', accept: 'application/pdf,image/*;q=0.9,*/*;q=0.5' },
      signal: ctrl.signal,
    });
  } catch {
    clearTimeout(timer);
    return json({ error: 'The link could not be reached (timeout or network error). Save the file and drop it in instead.' }, 502);
  }
  clearTimeout(timer);
  try {
    const finalUrl = new URL(upstream.url || target.href);
    if (isBlockedHost(finalUrl.hostname)) return json({ error: 'That address is not allowed.' }, 403);
  } catch { /* ignore */ }
  if (!upstream.ok) return json({ error: `The link returned HTTP ${upstream.status}.` }, upstream.status === 404 ? 404 : 502);

  const type = (upstream.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  const okType = type === 'application/pdf' || type === 'application/octet-stream' || type === 'binary/octet-stream' || type.startsWith('image/');
  if (!okType) return json({ error: 'That link does not point to a PDF or image file.' }, 415);
  const len = Number(upstream.headers.get('content-length') || 0);
  if (len > MAX_BYTES) return json({ error: 'That file is larger than the 50 MB link limit. Save it and drop it in instead.' }, 413);

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: 200,
    headers: {
      'content-type': type,
      'cache-control': 'no-store',
      'x-pdfpilot-proxy': 'stream-only',
      'content-disposition': 'inline',
      'x-content-type-options': 'nosniff',
    },
  });
}

module.exports = { handleProxy, isBlockedHost, MAX_BYTES };
