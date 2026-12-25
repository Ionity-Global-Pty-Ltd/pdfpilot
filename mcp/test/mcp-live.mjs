/* Live test of the Ionity MCP hub at mcp.ionity.co.za (run: node mcp/test/mcp-live.mjs). */
import fs from 'node:fs';
const KEY = fs.readFileSync(new URL('../.test-key.txt', import.meta.url), 'utf8').trim();
const URL_ = 'https://mcp.ionity.co.za/pdfpilot/mcp';
const b64 = (p) => fs.readFileSync(p).toString('base64');
const simple = b64(new URL('../../tests/fixtures/simple.pdf', import.meta.url));
const second = b64(new URL('../../tests/fixtures/second.pdf', import.meta.url));
const img = b64(new URL('../../tests/fixtures/sample.jpg', import.meta.url));
let id = 0;
async function call(method, params, { key = KEY, url = URL_ } = {}) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 200) }; }
  return { status: r.status, j };
}
const ok = (name, cond, detail = '') => console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
let fails = 0;
const check = (n, c, d) => { if (!c) fails++; ok(n, c, d); };

// 1. anonymous list (no auth)
let r = await call('tools/list', {}, { key: null });
check('tools/list works anonymously', r.status === 200 && r.j.result.tools.length >= 10, `${r.j.result?.tools?.length} tools`);
// 2. merge
r = await call('tools/call', { name: 'pdfpilot_merge', arguments: { pdfs_base64: [simple, second], filename: 'merged-test.pdf' } });
const m = r.j.result?.structuredContent || {};
check('pdfpilot_merge', m.ok && m.pages === 5 && m.base64, `pages=${m.pages} size=${m.size}`);
// 3. text
r = await call('tools/call', { name: 'pdfpilot_pdf_to_text', arguments: { pdf_base64: simple } });
const tx = r.j.result?.structuredContent || {};
check('pdfpilot_pdf_to_text', tx.pages === 3 && /quick brown fox/.test(tx.text || ''), `${tx.words} words on ${tx.pages} pages`);
// 4. invoice
r = await call('tools/call', { name: 'pdfpilot_invoice', arguments: { number: 'INV-77', from_name: 'T Mokoena', from_biz: 'Mokoena Studio', to_name: 'Acme', items: [{ desc: 'Design', qty: 2, rate: 500 }], tax_on: true, tax_rate: 15, currency: 'ZAR' } });
const inv = r.j.result?.structuredContent || {};
check('pdfpilot_invoice', inv.ok && inv.total === 1150 && inv.base64, `total=${inv.total} size=${inv.size}`);
// 5. pages extract + rotate
r = await call('tools/call', { name: 'pdfpilot_pages', arguments: { pdf_base64: simple, extract: '1,3', rotate: 90 } });
const pg = r.j.result?.structuredContent || {};
check('pdfpilot_pages (extract+rotate)', pg.ok && pg.pages === 2, `pages=${pg.pages}`);
// 6. split single
r = await call('tools/call', { name: 'pdfpilot_split', arguments: { pdf_base64: simple, mode: 'single' } });
const sp = r.j.result?.structuredContent || {};
check('pdfpilot_split', sp.ok && sp.parts === 3, `parts=${sp.parts}`);
// 7. compress preserve
r = await call('tools/call', { name: 'pdfpilot_compress_preserve', arguments: { pdf_base64: simple } });
check('pdfpilot_compress_preserve', r.j.result?.structuredContent?.ok, `size=${r.j.result?.structuredContent?.size}`);
// 8. images to pdf
r = await call('tools/call', { name: 'pdfpilot_images_to_pdf', arguments: { images: [{ name: 'a.jpg', base64: img }] } });
check('pdfpilot_images_to_pdf', r.j.result?.structuredContent?.ok && r.j.result.structuredContent.pages === 1);
// 9. fetch a public URL and pdf_to_text on it (a small PDF served by GitHub raw with permissive CORS)
r = await call('tools/call', { name: 'pdfpilot_pdf_to_text', arguments: { url: 'https://raw.githubusercontent.com/mozilla/pdf.js/master/web/compressed.tracemonkey-pldi-09.pdf' } });
check('pdfpilot fetch URL + text', r.j.result?.structuredContent?.pages >= 1, `chars=${r.j.result?.structuredContent?.characters ?? JSON.stringify(r.j).slice(0, 120)}`);
// 10. auth required for merge without key
r = await call('tools/call', { name: 'pdfpilot_merge', arguments: { pdfs_base64: [simple, second] } }, { key: null });
check('merge without auth is refused', r.status === 401 || !!r.j.error || r.j.result?.isError, `status=${r.status} error=${r.j.error?.message?.slice(0, 60) || ''}`);
// 11. site audit
r = await call('tools/call', { name: 'pdfpilot_site_audit', arguments: {} }, { key: null });
const au = r.j.result?.structuredContent || {};
check('pdfpilot_site_audit', au.homeStatus === 200 && au.geoScore === 100, `geo=${au.geoScore} popia=${au.popiaScore} title="${(au.title || '').slice(0, 30)}"`);
// 12. federated /seo/mcp and /scope/mcp
r = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }, { key: null, url: 'https://mcp.ionity.co.za/seo/mcp' });
check('federated /seo/mcp initialize', r.status === 200 && r.j.result?.serverInfo?.name, r.j.result?.serverInfo?.name);
r = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }, { key: null, url: 'https://mcp.ionity.co.za/scope/mcp' });
check('federated /scope/mcp rejects anonymous (401)', r.status === 401, `status=${r.status}`);
console.log(fails ? `\n${fails} FAILED` : '\nall MCP checks passed');
process.exit(fails ? 1 : 0);
