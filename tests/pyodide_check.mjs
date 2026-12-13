// Runs the app's own Python runner in real Pyodide, in a real browser.
// jsdom cannot load Pyodide, so the smoke suites never execute Python; this
// covers what only a real run shows: traceback trimming and the error line,
// graded runs in a clean namespace, warnings kept out of the graded output,
// sqlite3 loading, and input() fed from the Try it box's input lines.
// Needs: npm install playwright-core, a Chrome or Chromium binary (set
// CHROMIUM=/path, default: macOS Google Chrome, then /opt/pw-browsers/chromium),
// and a network connection for the Pyodide download. Skips (exit 0) with a
// note when the browser is missing.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = [process.env.CHROMIUM, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/pw-browsers/chromium']
  .filter(Boolean).find((p) => fs.existsSync(p));
if (!exe) { console.log('skip: no Chrome or Chromium found (set CHROMIUM=/path)'); process.exit(0); }

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    if (req.url === '/' || req.url.startsWith('/?')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(fs.readFileSync(path.join(root, 'index.html'))); }
    res.writeHead(404); return res.end();
  }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  res.end(fs.readFileSync(p));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

let fails = 0;
const check = (c, m) => { console.log((c ? '  ok: ' : '  FAIL: ') + m); if (!c) fails++; };
const browser = await chromium.launch({ executablePath: exe });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.goto(url);
  const r = await page.evaluate(async () => {
    const out = {};
    out.err = await runPython('x = 1\nprint(x)\nprint(y)', { fresh: true });
    out.errAt = errorLine(out.err.error, 'x = 1\nprint(x)\nprint(y)');
    await runPython('leak = 5');
    out.fresh = await runPython('print(leak)', { fresh: true });
    out.shared = await runPython('print(leak)');
    out.main = await runPython("if __name__ == '__main__':\n    print('main')", { fresh: true });
    out.warn = await runPython("import re\nprint(re.findall('\\d+', 'a12 b3'))", { fresh: true });
    out.sql = await runPython("import sqlite3\nc = sqlite3.connect(':memory:')\nprint(c.execute('select 6 * 7').fetchone()[0])", { fresh: true });
    out.input = await runPython("n = input()\nprint(n * 2)", { stdin: ['ab'] });
    out.noInput = await runPython('input()', { fresh: true });
    return out;
  });
  check(!r.err.ok && r.err.output === '1' && /NameError/.test(r.err.error) && !/_pyodide|pyodide\/|\^\^\^/.test(r.err.error), 'a crash keeps the printed output and trims the traceback to your frames');
  check(r.errAt && r.errAt.n === 3 && r.errAt.src === 'print(y)', 'the error line points at line 3, print(y)');
  check(!r.fresh.ok && /NameError/.test(r.fresh.error), 'a graded run does not see names from earlier runs');
  check(r.shared.ok && r.shared.output === '5', 'a free run keeps shared state');
  check(r.main.ok && r.main.output === 'main', "__name__ is '__main__' in a graded run");
  check(r.warn.ok && r.warn.output === "['12', '3']" && /SyntaxWarning/.test(r.warn.warnings || ''), 'a warning is kept out of the graded output');
  check(r.sql.ok && r.sql.output === '42', 'sqlite3 loads and runs');
  check(r.input.ok && r.input.output === 'abab', 'input() reads the input lines');
  check(!r.noInput.ok && /OSError|EOFError/.test(r.noInput.error), 'input() with no lines fails at once instead of prompting');
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `PYODIDE CHECK: ${fails} FAILURE(S)` : 'PYODIDE CHECK: ALL PASS');
process.exit(fails ? 1 : 0);
