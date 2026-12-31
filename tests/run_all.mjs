// One command for the whole battery: node tests/run_all.mjs [--fast]
// Runs every suite from the repo root and prints one pass / fail / skip
// table. Exits 1 if anything failed.
//   --fast  skips the WebR suites (rch*, rpractice) and pyodide_check,
//           which download runtimes and take minutes.
// Needs jsdom (npm install jsdom) and Python 3.12, the version Pyodide
// 0.26.4 ships: older Pythons word some errors differently, and ch4 and ch21
// fail on that wording alone. Set PYTHON=/path/to/python3.12 to choose one.
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fast = process.argv.includes('--fast');
const has = (mod) => fs.existsSync(path.join(root, 'node_modules', mod));

function findPython() {
  const tries = [process.env.PYTHON, 'python3.12', path.join(process.env.HOME || '', '.local/bin/python3.12'), 'python3'].filter(Boolean);
  for (const p of tries) {
    const r = spawnSync(p, ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === '3.12') return p;
  }
  return null;
}

if (!has('jsdom')) { console.log('jsdom is missing. Run: npm install jsdom'); process.exit(2); }
const py = findPython();
if (!py) { console.log('Python 3.12 not found. Install it, or set PYTHON=/path/to/python3.12.'); process.exit(2); }

const T = fs.readdirSync(path.join(root, 'tests'));
const num = (f) => +(f.match(/\d+/) || [0])[0];
const suites = [
  ...['smoke', 'smoke2', 'smoke3', 'smoke4', 'contrast_check', 'shape_check', 'hint_check', 'sw_check', 'drill_verify', 'js_practice_verify', 'py_error_check']
    .filter((n) => T.includes(n + '.mjs')).map((n) => ({ name: n, cmd: 'node', args: ['tests/' + n + '.mjs'] })),
  { name: 'practice_verify', cmd: py, args: ['tests/practice_verify.py'] },
  ...T.filter((f) => /^ch\d+_verify\.py$/.test(f)).sort((a, b) => num(a) - num(b))
    .map((f) => ({ name: f.replace('_verify.py', ''), cmd: py, args: ['tests/' + f] })),
];
if (!fast) {
  if (!has('webr')) suites.push({ name: 'WebR suites', skip: 'webr npm package missing (npm install webr@0.6.0)' });
  else {
    suites.push(...T.filter((f) => /^rch\d+_verify\.mjs$/.test(f)).sort((a, b) => num(a) - num(b))
      .map((f) => ({ name: f.replace('_verify.mjs', ''), cmd: 'node', args: ['tests/' + f] })));
    if (T.includes('rpractice_verify.mjs')) suites.push({ name: 'rpractice', cmd: 'node', args: ['tests/rpractice_verify.mjs'] });
    if (T.includes('r_error_check.mjs')) suites.push({ name: 'r_error_check', cmd: 'node', args: ['tests/r_error_check.mjs'] });
  }
  // Checks in a real browser: need playwright-core and Chrome.
  if (!has('playwright-core')) suites.push({ name: 'browser checks', skip: 'playwright-core missing (npm install playwright-core)' });
  else for (const n of ['js_error_check', 'pyodide_check', 'mmd_grade_check', 'layout_check', 'tap_check', 'offline_check', 'book_run_check', 'ch_pyodide_check'].filter((n) => T.includes(n + '.mjs'))) suites.push({ name: n, cmd: 'node', args: ['tests/' + n + '.mjs'] });
}

const rows = [];
for (const s of suites) {
  if (s.skip) { rows.push([s.name, 'SKIP', s.skip]); continue; }
  const t0 = Date.now();
  const r = spawnSync(s.cmd, s.args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1) + 's';
  const tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').filter((l) => /fail|error/i.test(l)).slice(0, 2).join(' | ');
  rows.push([s.name, r.status === 0 ? 'pass' : 'FAIL', r.status === 0 ? secs : tail.slice(0, 120)]);
  process.stdout.write(r.status === 0 ? '.' : 'F');
}
console.log('\n');
const w = Math.max(...rows.map((r) => r[0].length));
for (const [n, st, note] of rows) console.log(`${n.padEnd(w)}  ${st.padEnd(4)}  ${note}`);
const failed = rows.filter((r) => r[1] === 'FAIL').length;
console.log(`\n${rows.length - failed} of ${rows.length} passed${fast ? ' (fast: WebR suites skipped)' : ''}, using ${py}`);
process.exit(failed ? 1 : 0);
