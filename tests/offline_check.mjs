// The offline promise, tested the hard way: real Chrome, the real service
// worker, every download made through a proxy this script owns, then the
// proxy and the app server both switched off. (Playwright's own setOffline
// does not cut a service worker's requests, so it cannot prove this.)
// Needs the network for the first half. node tests/offline_check.mjs
import net from 'net';
import http from 'http';
import { open, checker } from './browser.mjs';

const socks = new Set(); let refused = 0, off = false;
const proxy = http.createServer((q, s) => {   // plain HTTP: the app itself
  if (off) { refused++; s.destroy(); return; }
  const up = http.request(q.url, { method: q.method, headers: q.headers }, (a) => { s.writeHead(a.statusCode, a.headers); a.pipe(s); });
  up.on('error', () => s.destroy()); q.pipe(up);
});
proxy.on('connection', (s) => { socks.add(s); s.on('close', () => socks.delete(s)); s.on('error', () => {}); });
proxy.on('connect', (req, sock, head) => {
  if (off) { refused++; sock.destroy(); return; }
  const [host, port] = req.url.split(':');
  const up = net.connect(+port, host, () => { sock.write('HTTP/1.1 200 OK\r\n\r\n'); if (head.length) up.write(head); up.pipe(sock); sock.pipe(up); });
  up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy());
});
await new Promise((r) => proxy.listen(0, '127.0.0.1', r));

const { check, done } = checker('OFFLINE CHECK');
const { browser, url, stopServer, close } = await open({ proxy: { server: `http://127.0.0.1:${proxy.address().port}` } });
const p = await browser.newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto(url); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 });
const foot = () => p.textContent('footer');
const press = async (label) => { await p.click(`footer button:has-text("${label}")`); await p.waitForFunction(() => !saving && saveNote, null, { timeout: 400000 }); await p.waitForTimeout(400); return p.textContent('#saving'); };
const R = (code, pkgs = []) => p.evaluate(([c, k]) => runR(c, k).catch((e) => ({ ok: false, error: String(e) })), [code, pkgs]);
const Py = (code) => p.evaluate((c) => runPython(c).catch((e) => ({ ok: false, error: String(e) })), code);

check(/Python needs one download first\. R needs one download first/.test(await foot()), 'a new phone is told what still needs a download');
let r = await p.evaluate(() => { runR.limit = 1500; return bootR().then(() => runR('i <- 0; while (TRUE) i <- i + 1')); });
check(r.stopped === true && /Stopped after 2 seconds/.test(r.error), 'an endless R loop is stopped');
r = await p.evaluate(async () => { runR.limit = 0; const real = rDetail; rDetail = () => new Promise(() => {}); rDetail.limit = 700; const x = await runR('stop("first")'); rDetail = real; return x; });
check(!r.ok && !r.stopped && /first/.test(r.error), 'a second look that never ends is dropped and the first error stands: ' + r.error);
r = await p.evaluate(() => { runR.limit = 0; return runR('cat(1 + 1)'); });
check(r.ok && r.output === '2', 'and the next run gets a working R');
const pyNote = await press('Save Python'); check(/^Python is saved/.test(pyNote), 'Save Python reports back beside its button: ' + pyNote);
check(/Python runs\. R runs, but only with packages/.test(await foot()), 'the footer tells R alone apart from R with its packages');
const rNote = await press('Save R'); check(/^R is saved/.test(rNote), 'Save R reports back beside its button: ' + rNote);
check(/R runs, with every package/.test(await foot()) && !/Save (R|Python)/.test(await foot()), 'the footer says both are ready and both buttons are gone');
await p.evaluate(() => { S.lang = 'mermaid'; render(); });
check(/Mermaid needs one download first/.test(await foot()), 'the Mermaid tab says it still needs a download');
const mNote = await press('Save Mermaid'); check(/^Mermaid is saved/.test(mNote), 'Save Mermaid reports back: ' + mNote);
check(/Mermaid draws and grades/.test(await foot()) && !/Save Mermaid/.test(await foot()), 'and the footer says so');
const lack = await p.evaluate(() => rPkgsUsed().filter((k) => !cachedRPkgs.includes(k))); if (lack.length) console.log('  missing: ' + lack.join(', '));
const mb = await p.evaluate(async () => { let n = 0; for (const x of await (await caches.open('pyodide-v1')).matchAll()) n += (await x.arrayBuffer()).byteLength; return Math.round(n / 1e6); });
console.log(`  (${mb} MB kept in all)`);

off = true; for (const s of socks) s.destroy(); await stopServer();
await p.reload(); await p.waitForTimeout(1500);
check(/PRACTICE/i.test(await p.textContent('nav')), 'with everything switched off the app still opens');
r = await Py('import sqlite3\nprint(sqlite3.connect(":memory:").execute("select 6*7").fetchone()[0])');
check(r.ok && r.output.trim() === '42', 'Python starts and runs with no signal, sqlite3 included' + (r.ok ? '' : ': ' + r.error));
r = await R('cat(1 + 1)'); check(r.ok && r.output === '2', 'R starts and runs with no signal' + (r.ok ? '' : ': ' + r.error));
r = await p.evaluate(async () => { const out = []; for (const x of BANK.mermaid) { const m = await runMermaid(BOOK_SOLUTIONS['mermaid|' + x.t], x.t).catch((e) => ({ ok: false, error: String(e), checks: [] })); if (!m.ok || !m.svg || m.checks.some((c) => !c[1])) out.push(x.t + ' ' + (m.error || '')); } return out; });
check(!r.length, 'every Mermaid drill draws and is graded with no signal' + (r.length ? ': ' + r.join('; ') : ''));
check(refused > 0, `the app asked the network and got nothing (${refused} requests refused)`);
const bad = [];
for (const k of await p.evaluate(() => rPkgsUsed())) {
  r = await R(`suppressWarnings(suppressMessages(library(${k}))); cat("ok")`, [k]);
  if (!r.ok || r.output !== 'ok') bad.push(k + ': ' + (r.error || r.output));
}
check(!bad.length, 'every package the R book uses loads with no signal' + (bad.length ? ': ' + bad.join('; ') : ''));
r = await R('p <- ggplot(data.frame(x = 1:3, y = 4:6), aes(x, y)) + geom_point(); cat(nrow(p$data)); con <- dbConnect(RSQLite::SQLite(), ":memory:"); cat(dbGetQuery(con, "select 5 a")$a)');
check(r.ok && r.output === '35', 'ggplot2 and RSQLite do real work with no signal' + (r.ok ? '' : ': ' + r.error));
check(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await close(); proxy.close();
done();
