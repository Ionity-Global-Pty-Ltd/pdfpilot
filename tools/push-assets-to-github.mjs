/* Publish the PDFPilot brand asset pack to the Ionity main asset repo (AntwerpDesignsIonity/Ionity-assets-2027-foward)
   under subdomains/pdf/assets/brand/ (the repo's convention for subdomain assets) using the GitHub Git Data API.
   Adds: all files in dist/assets/brand/, plus the site icons/og under subdomains/pdf/assets/ if missing.
   Run: node tools/push-assets-to-github.mjs */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REPO = 'AntwerpDesignsIonity/Ionity-assets-2027-foward';
const BRANCH = 'main';
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();
const api = (method, endpoint, body) => {
  const args = ['api', '-X', method, endpoint];
  if (body) args.push('--input', '-');
  if (body) return gh(...args.map((a) => a)).toString(); // not used: we pipe via execFileSync input below
  return gh(...args);
};
const ghInput = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 }).trim();

async function main() {
  // 1. current branch head
  const ref = JSON.parse(gh('api', `repos/${REPO}/git/ref/heads/${BRANCH}`));
  const headSha = ref.object.sha;
  const commit = JSON.parse(gh('api', `repos/${REPO}/git/commits/${headSha}`));
  const baseTree = commit.tree.sha;
  const treeRes = JSON.parse(gh('api', `repos/${REPO}/git/trees/${baseTree}?recursive=1`));
  const existing = new Map(treeRes.tree.map((t) => [t.path, t.sha]));

  // 2. collect files: brand pack under subdomains/pdf/assets/brand/ + site icons under subdomains/pdf/assets/
  const adds = [];
  const BRAND_DIR = path.join(process.cwd(), 'dist', 'assets', 'brand');
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name), r = rel + '/' + e.name;
      if (e.isDirectory()) walk(p, r);
      else if (!e.name.endsWith('.zip')) adds.push({ local: p, repo: `subdomains/pdf/assets/brand${r}` });
    }
  })(BRAND_DIR, '');
  // the site icons/og the repo already has (only add brand pack extra: sign logo + brand json/readme)
  for (const [local, repo] of [
    [path.join('dist', 'assets', 'img', 'ionity-sign-logo.svg'), 'subdomains/pdf/assets/brand/svg/pdfpilot-sign-logo.svg'],
    [path.join('dist', 'assets', 'icon-192.png'), 'subdomains/pdf/assets/icon-192.png'],
    [path.join('dist', 'assets', 'icon-512.png'), 'subdomains/pdf/assets/icon-512.png'],
    [path.join('dist', 'assets', 'social-square.png'), 'subdomains/pdf/assets/social-square.png'],
  ]) if (fs.existsSync(local)) adds.push({ local: path.resolve(local), repo });

  // 3. create blobs for every file
  const entries = [];
  for (const a of adds) {
    const content = fs.readFileSync(a.local);
    const encoding = a.local.endsWith('.png') || a.local.endsWith('.zip') ? 'base64' : 'utf-8';
    const res = JSON.parse(ghInput(['api', '-X', 'POST', `/repos/${REPO}/git/blobs`, '--input', '-'], JSON.stringify({ content: content.toString(encoding), encoding })));
    entries.push({ path: a.repo, mode: '100644', type: 'blob', sha: res.sha });
    console.log('blob', a.repo, content.length);
  }
  // 4. tree + commit + update ref
  const newTree = JSON.parse(ghInput(['api', '-X', 'POST', `/repos/${REPO}/git/trees`, '--input', '-'], JSON.stringify({ base_tree: baseTree, tree: entries })));
  const msg = 'PDFPilot (pdf.ionity.co.za): brand asset pack — official IONITY wordmarks + node mark, PDFPilot sign logo (full lockup + node mark), icons, OG/social cards, colours + schema (brand.json/README). Policy 986 AED · Licence AED 900.';
  const newCommit = JSON.parse(ghInput(['api', '-X', 'POST', `/repos/${REPO}/git/commits`, '--input', '-'], JSON.stringify({ message: msg, tree: newTree.sha, parents: [headSha] })));
  ghInput(['api', '-X', 'PATCH', `/repos/${REPO}/git/refs/heads/${BRANCH}`, '--input', '-'], JSON.stringify({ sha: newCommit.sha, force: false }));
  console.log('pushed', adds.length, 'files → commit', newCommit.sha.slice(0, 7));
}
main().catch((e) => { console.error('ERR', e.message.slice(0, 600)); process.exit(1); });
