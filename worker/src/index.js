/**
 * PDFPilot edge worker for pdf.ionity.co.za
 *  - stream-only link proxy (/api/proxy) with an SSRF guard, no storage, no logging of contents
 *  - /api/health
 *  - security headers on every response
 * No npm dependencies: plain module worker.
 */

const MAX_BYTES = 50 * 1024 * 1024; // 50 MB per proxied link
const TIMEOUT_MS = 25000;

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/* Block private / loopback / link-local / metadata / multicast targets. */
export function isBlockedHost(hostname) {
  let h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return true;
  if (h === 'metadata.google.internal' || h === 'metadata.goog' || h === 'instance-data') return true;
  if (h.includes(':')) {
    // IPv6 literals: loopback, unspecified, unique-local, link-local, multicast, IPv4-mapped
    if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') || h.startsWith('feb') || h.startsWith('ff')) return true;
    if (h.startsWith('::ffff:')) return isBlockedHost(h.slice(7));
    return false;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;                 // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;       // carrier-grade NAT
  if (a >= 224) return true;                                // multicast/reserved
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 198 && b >= 18 && b <= 19) return true;
  return false;
}

function securityHeaders(res) {
  const h = new Headers(res.headers);
  h.set('x-content-type-options', 'nosniff');
  h.set('x-frame-options', 'SAMEORIGIN');
  h.set('referrer-policy', 'strict-origin-when-cross-origin');
  h.set('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  h.set('cross-origin-opener-policy', 'same-origin-allow-popups');
  h.set('x-xss-protection', '0');
  h.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  h.set('content-security-policy', [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://www.googletagmanager.com",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://fonts.googleapis.com https://fonts.gstatic.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '));
  return h;
}

async function handleProxy(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed' }, 405);
  let target;
  try {
    const raw = new URL(request.url).searchParams.get('url') || '';
    target = new URL(raw);
  } catch {
    return json({ error: 'Bad link. Pass ?url=https://… (a full http or https address).' }, 400);
  }
  if (!/^https?:$/.test(target.protocol)) return json({ error: 'Only http and https links are supported.' }, 400);
  if (target.username || target.password) return json({ error: 'Links with embedded credentials are not supported.' }, 400);
  if (isBlockedHost(target.hostname)) return json({ error: 'That address is not allowed.' }, 403);

  const init = {
    method: request.method,
    redirect: 'follow',
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; PDFPilotLinkFetcher/1.0; +https://pdf.ionity.co.za/)', accept: 'application/pdf,image/*;q=0.9,*/*;q=0.5' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };
  let upstream;
  try {
    upstream = await fetch(target.href, init);
  } catch (e) {
    return json({ error: 'The link could not be reached (timeout or network error). Save the file and drop it in instead.' }, 502);
  }
  // re-validate after redirects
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

  // Stream the body through without buffering it anywhere.
  let sent = 0;
  const reader = upstream.body.getReader();
  const stream = new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) { controller.close(); return; }
      sent += value.byteLength;
      if (sent > MAX_BYTES) { controller.error(new Error('size')); try { await reader.cancel(); } catch {} return; }
      controller.enqueue(value);
    },
    cancel() { try { reader.cancel(); } catch {} },
  });
  const headers = new Headers({
    'content-type': type,
    'cache-control': 'no-store',
    'x-pdfpilot-proxy': 'stream-only',
    'content-disposition': 'inline',
    'access-control-allow-origin': '*',
  });
  if (len) headers.set('content-length', String(len));
  return new Response(request.method === 'HEAD' ? null : stream, { status: 200, headers });
}

async function handleRequest(request) {
  const url = new URL(request.url);
  if (url.pathname === '/api/health') return json({ ok: true, service: 'pdfpilot', time: new Date().toISOString() });
  if (url.pathname === '/api/proxy') {
    const res = await handleProxy(request);
    res.headers.set('cache-control', 'no-store');
    return res;
  }
  if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
  return null; // fall through to static assets
}

export default {
  async fetch(request, env) {
    const handled = await handleRequest(request);
    if (handled) return handled;
    const res = await env.ASSETS.fetch(request);
    const h = securityHeaders(res);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  },
};
