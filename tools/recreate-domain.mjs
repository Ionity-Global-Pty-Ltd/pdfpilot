/* Recreate the Firebase custom domain in the right order: delete the record, add it again, then write the
   ownership TXT record and the ACME challenge TXT record it asks for, before the cert state flips to pending forever. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json'), 'utf8'));
const token = cfg.tokens.access_token;
const API = 'https://firebasehosting.googleapis.com/v1beta1';
const PROJECT = 'ionity-taxpilot';
const SITE = 'pdf-ionity-co-za';
const DOMAIN = 'pdf.ionity.co.za';
const CF_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const ZONE = 'd1c9e85783d714e3e3d5ebac4a558042';

async function fh(method, p, body) {
  const r = await fetch(`${API}/${p}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  try { return { status: r.status, body: JSON.parse(t) }; } catch { return { status: r.status, body: t.slice(0, 300) }; }
}
async function cf(method, p, body) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/zones/${ZONE}/${p}`, { method, headers: { Authorization: `Bearer ${CF_TOKEN}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  try { return { status: r.status, body: JSON.parse(t) }; } catch { return { status: r.status, body: t.slice(0, 300) }; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const step = process.argv[2] || 'inspect';
const cdPath = `projects/${PROJECT}/sites/${SITE}/customDomains/${DOMAIN}`;

if (step === 'inspect') {
  const r = await fh('GET', cdPath);
  console.log(JSON.stringify(r.body, null, 1).slice(0, 1800));
} else if (step === 'delete') {
  const r = await fh('DELETE', `${cdPath}?deletionPolicy=DELETE_IGNORE_ERRORS`);
  console.log('delete:', r.status, JSON.stringify(r.body).slice(0, 300));
} else if (step === 'add') {
  const r = await fh('POST', `projects/${PROJECT}/sites/${SITE}/customDomains?customDomainId=${DOMAIN}`, { name: cdPath, hostState: 'HOST_ACTIVE' });
  console.log('add:', r.status, JSON.stringify(r.body, null, 1).slice(0, 1500));
} else if (step === 'txt') {
  // add a TXT record for domain ownership: google-site-verification=<token from the custom domain resource>
  const r = await fh('GET', cdPath);
  const b = r.body || {};
  const ver = b.ownershipState;
  console.log('ownershipState now:', ver, 'hostState:', b.hostState, 'cert:', b.cert && b.cert.state);
  const txts = [];
  const json = JSON.stringify(b);
  for (const m of json.matchAll(/"domainName":"([^"]+)","type":"TXT","rdata":"([^"]+)"/g)) txts.push([m[1], m[2]]);
  for (const m of json.matchAll(/"(?:verificationToken|token)":"([^"]+)"/g)) txts.push(['token?', m[1]]);
  console.log('TXT hints:', JSON.stringify(txts));
} else if (step === 'cf-txt') {
  // node verify-domain.mjs cf-txt <name> <value>
  const name = process.argv[3], value = process.argv[4];
  const r = await cf('POST', 'dns_records', { type: 'TXT', name, content: value, ttl: 1 });
  console.log('cf txt:', r.status, r.body.success, JSON.stringify(r.body.errors || '').slice(0, 300));
}
