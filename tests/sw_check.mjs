// Keeps the three chapter lists in step and makes SHELL bumps hard to forget.
// 1. Every book/*.js file has a <script src> tag in index.html, an id in its
//    book's order list, and an entry in sw.js APP_FILES, and nothing is
//    listed that does not exist.
// 2. APP_VERSION in index.html equals SHELL.
// 3. If any precached file differs from origin/main while SHELL is the same
//    as origin/main's, fail: users would keep the stale cache. Skipped with a
//    note when git or origin/main is unavailable.
import fs from 'fs';
import { spawnSync } from 'child_process';

const root = new URL('../', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const html = read('index.html'), sw = read('sw.js');
let fails = 0;
const check = (c, m) => { if (!c) { console.log('  FAIL:', m); fails++; } };

const files = fs.readdirSync(new URL('book/', root)).filter((f) => /^(ch|r)\d+\.js$/.test(f)).sort();
const tags = [...html.matchAll(/<script src="\.?\/?book\/((?:ch|r)\d+\.js)[^"]*"/g)].map((m) => m[1]);
const appFiles = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]);
const orders = [...html.matchAll(/order:\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1] + '.js'));

for (const f of files) {
  check(tags.includes(f), `book/${f} has no <script src> tag in index.html`);
  check(appFiles.includes('book/' + f), `book/${f} is missing from sw.js APP_FILES`);
  check(orders.includes(f), `book/${f} is in no book's order list`);
}
for (const t of tags) check(files.includes(t), `index.html loads book/${t}, which does not exist`);
for (const a of appFiles) check(fs.existsSync(new URL(a, root)), `sw.js precaches ./${a}, which does not exist`);
for (const o of orders) check(files.includes(o), `order list names ${o.replace('.js', '')}, which has no file`);

const shellOf = (src) => (src.match(/const SHELL = "([^"]+)"/) || [])[1];
// The page compares its own version with the worker's to say "a new version is
// ready", so the two must carry the same number.
const appVer = (html.match(/const APP_VERSION="([^"]+)"/) || [])[1];
check(appVer === shellOf(sw), `APP_VERSION in index.html (${appVer}) and SHELL in sw.js (${shellOf(sw)}) differ`);
const git = (...a) => spawnSync('git', a, { cwd: new URL('.', root).pathname, encoding: 'utf8' });
const base = git('show', 'origin/main:sw.js');
if (base.status !== 0) console.log('  skip: origin/main not available, SHELL bump not checked');
else {
  const changed = git('diff', '--name-only', 'origin/main', '--', 'index.html', 'book', 'drill_solutions.js', 'book_solutions.js', 'manifest.webmanifest', '*.png').stdout.trim();
  if (changed) check(shellOf(sw) !== shellOf(base.stdout), `app shell files changed since origin/main (${changed.split('\n').length} files) but SHELL is still ${shellOf(sw)}`);
}
console.log(`${files.length} book files checked against index.html and sw.js; ${fails ? fails + ' problem(s)' : 'all in step'}`);
process.exit(fails ? 1 : 0);
