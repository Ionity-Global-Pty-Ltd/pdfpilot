/* Auth for the Ionity MCP hub: Firebase ID tokens (Google sign-in) verified with Google's public JWKs,
   or MCP API keys (mpk_<id>_<secret>, stored SHA-256-hashed in D1). Mirrors scope.ionity.co.za/mcp. */

const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cachedKeys = null;   // { keys: {kid: jwk}, expiresAt }

async function getKeys(force = false) {
  if (!force && cachedKeys && cachedKeys.expiresAt > Date.now()) return cachedKeys.keys;
  const res = await fetch(JWK_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Unable to fetch Google signing keys (${res.status})`);
  const body = await res.json();
  const keys = {};
  for (const k of body.keys || []) if (k.kid) keys[k.kid] = k;
  const m = (res.headers.get('cache-control') || '').match(/max-age=(\d+)/);
  const maxAge = m ? Number(m[1]) : 3600;
  cachedKeys = { keys, expiresAt: Date.now() + Math.max(60, Math.min(maxAge, 21600)) * 1000 };
  return keys;
}

function b64urlDecode(part) {
  const s = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = s + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJsonPart(part) {
  return JSON.parse(new TextDecoder().decode(b64urlDecode(part)));
}

export class AuthError extends Error {
  constructor(message, status = 401, code = 'UNAUTHENTICATED') { super(message); this.status = status; this.code = code; }
}

export async function verifyFirebaseToken(token, allowedProjects) {
  const parts = token.split('.');
  if (parts.length !== 3) throw new AuthError('Malformed bearer token');
  let header, payload;
  try { header = decodeJsonPart(parts[0]); payload = decodeJsonPart(parts[1]); } catch { throw new AuthError('Malformed bearer token'); }
  if (header.alg !== 'RS256' || !header.kid) throw new AuthError('Unsupported token algorithm');
  let keys = await getKeys();
  let jwk = keys[header.kid];
  if (!jwk) { keys = await getKeys(true); jwk = keys[header.kid]; }
  if (!jwk) throw new AuthError('Unknown token signing key');
  let valid = false;
  try {
    const subtleKey = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', subtleKey, b64urlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch { valid = false; }
  if (!valid) throw new AuthError('Invalid token signature');

  const now = Math.floor(Date.now() / 1000);
  if (!allowedProjects.includes(payload.aud)) throw new AuthError('Token audience mismatch');
  if (payload.iss !== `https://securetoken.google.com/${payload.aud}`) throw new AuthError('Token issuer mismatch');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new AuthError('Token subject missing');
  if (typeof payload.exp !== 'number' || payload.exp <= now) throw new AuthError('Token has expired', 401, 'TOKEN_EXPIRED');
  if (typeof payload.iat !== 'number' || payload.iat > now + 300) throw new AuthError('Token issued in the future');
  if (payload.email_verified === false) throw new AuthError('Google account email is not verified', 403, 'EMAIL_NOT_VERIFIED');
  return {
    uid: payload.sub,
    email: payload.email || payload.firebase?.identities?.['google.com']?.[0] || '',
    name: payload.name || '',
    picture: payload.picture || '',
    project: payload.aud,
    provider: payload.firebase?.sign_in_provider || 'google.com',
    kind: 'firebase',
  };
}

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function randomId(prefix, bytes = 12) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return prefix + [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* Optional API keys for headless/automation clients: Authorization: Bearer mpk_<id>_<secret> */
export async function verifyApiKey(token, env) {
  const m = token.match(/^mpk_([a-f0-9]{8,32})_([A-Za-z0-9_-]{16,})$/);
  if (!m) return null;
  const hash = await sha256hex(m[2]);
  try {
    const row = await env.DB.prepare('SELECT id, uid, email, name, hash, revoked, created_at, last_used FROM mcp_keys WHERE id = ?').bind(m[1]).first();
    if (!row || row.revoked) return null;
    if (row.hash !== hash) return null;
    env.DB.prepare('UPDATE mcp_keys SET last_used = ? WHERE id = ?').bind(Date.now(), m[1]).run().catch(() => {});
    return { uid: row.uid, email: row.email || '', name: row.name || '', project: 'api-key', provider: 'mcp_key', kind: 'api-key', keyId: row.id };
  } catch { return null; }
}

/* Resolve the caller from the Authorization header. Returns { user } or { user: null, error } */
export async function authenticate(request, env) {
  const h = request.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return { user: null };
  const token = m[1].trim();
  if (token.startsWith('mpk_')) {
    const u = await verifyApiKey(token, env);
    if (u) return { user: u };
    return { user: null, error: new AuthError('Invalid or revoked MCP API key', 401, 'INVALID_API_KEY') };
  }
  try {
    const allowed = String(env.ALLOWED_PROJECTS || 'ionity-taxpilot,scope-ionity,ionity-seopilot').split(',').map((s) => s.trim()).filter(Boolean);
    const user = await verifyFirebaseToken(token, allowed);
    return { user };
  } catch (e) {
    if (e instanceof AuthError) return { user: null, error: e };
    return { user: null, error: new AuthError('Token verification failed') };
  }
}

export async function ensureSchema(env) {
  if (env.__schemaReady) return;
  try {
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, uid TEXT NOT NULL, tool TEXT NOT NULL, status TEXT NOT NULL, name TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, meta TEXT)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS binaries (id TEXT PRIMARY KEY, job_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, size INTEGER NOT NULL)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS usage (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, email TEXT, tool TEXT, at INTEGER, ok INTEGER)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS mcp_keys (id TEXT PRIMARY KEY, uid TEXT NOT NULL, email TEXT, name TEXT, hash TEXT NOT NULL, revoked INTEGER DEFAULT 0, created_at INTEGER NOT NULL, last_used INTEGER)'),
    ]);
    env.__schemaReady = true;
  } catch { /* schema may already exist from provisioning */ }
}
