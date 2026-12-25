/* Firebase Hosting REST helper using the firebase CLI's cached OAuth token (no secrets printed).
   usage:
     node fh.mjs domains <site>
     node fh.mjs domain <site> <domain>
     node fh.mjs req <METHOD> <path-after-v1beta1> [jsonBody]
     node fh.mjs op <path-after-v1beta1> <jsonBody>     -> prints the full operation object (for debugging)
*/
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cfgPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const token = cfg.tokens.access_token;
const expiresAt = Number(cfg.tokens.expires_at || 0);
if (!token || Date.now() > expiresAt - 60000) { console.log('token expired or missing'); process.exit(2); }

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t.slice(0, 500); }
  return { status: r.status, body: j };
}

const cmd = process.argv[2] || 'domains';
const site = process.argv[3] || 'pdf-ionity-co-za';
const base = 'https://firebasehosting.googleapis.com/v1beta1';
if (cmd === 'domains') {
  console.log(JSON.stringify(await api('GET', `${base}/sites/${site}/domains`), null, 1).slice(0, 3000));
} else if (cmd === 'domain') {
  console.log(JSON.stringify(await api('GET', `${base}/sites/${site}/domains/${process.argv[4]}`), null, 1).slice(0, 4000));
} else if (cmd === 'req') {
  console.log(JSON.stringify(await api(process.argv[3], `${base}/${process.argv[4]}`, process.argv[5] ? JSON.parse(process.argv[5]) : undefined), null, 1).slice(0, 5000));
}
