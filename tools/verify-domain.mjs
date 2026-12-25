/* Firebase Hosting REST helper (CLI's cached OAuth token, never printed).
   usage: node tools/verify-domain.mjs <METHOD> <path-after-v1beta1> [jsonBody]
          node tools/verify-domain.mjs domains <site>
          node tools/verify-domain.mjs domain <site> <domain>
*/
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json'), 'utf8'));
const token = cfg.tokens.access_token;
async function api(method, url, body) {
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t.slice(0, 500); }
  return { status: r.status, body: j };
}
const base = 'https://firebasehosting.googleapis.com/v1beta1';
const [cmd, a2, a3, a4] = process.argv.slice(2);
if (cmd === 'getcd') {
  const r = await api('GET', `https://firebasehosting.googleapis.com/v1beta1/projects/ionity-taxpilot/sites/pdf-ionity-co-za/customDomains/${a2}`);
  console.log(JSON.stringify(r, null, 1).slice(0, 2500));
} else if (cmd === 'delcd') {
  const r = await api('DELETE', `https://firebasehosting.googleapis.com/v1beta1/projects/ionity-taxpilot/sites/pdf-ionity-co-za/customDomains/${a2}?deletionPolicy=${a3 || 'DELETE_IGNORE_ERRORS'}`);
  console.log(JSON.stringify(r, null, 1).slice(0, 2000));
} else if (cmd === 'domains') console.log(JSON.stringify(await api('GET', `${base}/sites/${a2}/domains`), null, 1).slice(0, 4000));
else if (cmd === 'domain') console.log(JSON.stringify(await api('GET', `${base}/sites/${a2}/domains/${a3}`), null, 1).slice(0, 4000));
else if (cmd === 'GET' || cmd === 'POST' || cmd === 'PUT' || cmd === 'PATCH' || cmd === 'DELETE') console.log(JSON.stringify(await api(cmd, `${base}/${a2}`, a3 ? JSON.parse(a3) : undefined), null, 1).slice(0, 5000));
else console.log(JSON.stringify(await api(cmd, `${base}/${a2}`, a3 ? JSON.parse(a3) : undefined), null, 1).slice(0, 5000));

// DELETE with a query string and JSON body (the API reads deletionPolicy from the body)
if (cmd === 'delcd') {
  const delivery = a3 || 'DELETE_IGNORE_ERRORS';
  const r = await api('DELETE', `https://firebasehosting.googleapis.com/v1beta1/projects/ionity-taxpilot/sites/pdf-ionity-co-za/customDomains/${a2}?deletionPolicy=${delivery}`);
  console.log(JSON.stringify(r, null, 1).slice(0, 2000));
}
