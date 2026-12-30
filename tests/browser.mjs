// Shared by the checks that need a real browser: serves the repo on a free
// port and opens Chrome through playwright-core. Exits 0 with a note when no
// Chrome or Chromium is found (set CHROMIUM=/path to choose one).
// BROWSER=webkit runs the same check on Safari's engine, the one on an iPhone
// (once: npx playwright-core install webkit).
import { chromium, webkit } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.wasm': 'application/wasm' };

export async function open(launch = {}) {
  const safari = process.env.BROWSER === 'webkit';
  const exe = safari ? (fs.existsSync(webkit.executablePath()) && webkit.executablePath()) : [process.env.CHROMIUM, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/opt/pw-browsers/chromium']
    .filter(Boolean).find((p) => fs.existsSync(p));
  if (!exe) { console.log(safari ? 'skip: no WebKit (npx playwright-core install webkit)' : 'skip: no Chrome or Chromium found (set CHROMIUM=/path)'); process.exit(0); }
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const p = path.join(root, name === '/' ? 'index.html' : name);
    if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    res.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await (safari ? webkit.launch(launch) : chromium.launch({ executablePath: exe, ...launch }));
  return { browser, url: `http://127.0.0.1:${server.address().port}/`,
    // Stops serving the app, connections included: what losing signal looks like.
    stopServer: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }),
    close: async () => { await browser.close(); server.close(); } };
}

export function checker(name) {
  let fails = 0;
  return {
    check: (c, m) => { console.log((c ? '  ok: ' : '  FAIL: ') + m); if (!c) fails++; },
    done: () => { console.log(fails ? `${name}: ${fails} FAILURE(S)` : `${name}: ALL PASS`); process.exit(fails ? 1 : 0); },
  };
}

// PYODIDE=<version> runs a check on another Pyodide than the pinned one, to
// see what an upgrade would change. Nothing on disk is touched.
export async function tryPyodide(page, url) {
  const v = process.env.PYODIDE; if (!v) return;
  console.log(`(on Pyodide ${v} instead of the pinned one)`);
  await page.route(url, async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replaceAll(/(pyodide\/v?)\d+\.\d+\.\d+\//g, `$1${v}/`) }); });
}
