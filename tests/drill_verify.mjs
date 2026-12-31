// Drill verification: every stored Python and JavaScript drill answer is
// re-derived by running a reference solution.
//
// WHY: BANK.python and BANK.javascript claim an exact expected output for each
// drill. The learner writes the code, so index.html holds no solution to run;
// the reference solutions live here, in REFS, keyed by "lang|title". Drift in
// either direction fails: a drill with o != null and no reference, a reference
// with no drill, or a reference whose output does not match the stored o under
// the app's own grading comparison, sameOutput().
//
// Python runs on Python 3.12 (the version Pyodide 0.26.4 ships), found the same
// way as tests/run_all.mjs. Each Python solution runs isolated (-I) in a fresh
// temporary directory, so the file I/O drills never write into the repo.
// JavaScript runs through a replica of the app's runJS: an async wrapper, the
// same console fmt, and the same 700 ms wait for delayed output.
//
// Needs: npm install jsdom, and Python 3.12.
// Run from the repo root:  node tests/drill_verify.mjs
import { JSDOM } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const REFS = (() => { const win = {}; new Function('window', fs.readFileSync(new URL('../drill_solutions.js', import.meta.url), 'utf8'))(win); return win.DRILL_SOLUTIONS; })();

function findPython() {
  const tries = [process.env.PYTHON, 'python3.12', path.join(process.env.HOME || '', '.local/bin/python3.12'), 'python3'].filter(Boolean);
  for (const p of tries) {
    const r = spawnSync(p, ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === '3.12') return p;
  }
  return null;
}
const py = findPython();
if (!py) { console.log('Python 3.12 not found. Install it, or set PYTHON=/path/to/python3.12.'); process.exit(2); }

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true,
  url: 'https://sadib1392.github.io/coding-practice/',
  beforeParse(win) {
    win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
  },
});
const w = dom.window;
const same = w.eval('sameOutput');
const BANK = w.eval('BANK');

function runPy(code) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'drillv-'));
  try {
    const r = spawnSync(py, ['-I', '-c', code], { encoding: 'utf8', timeout: 10000, input: '', cwd });
    return r.status === 0 ? { ok: true, out: r.stdout } : { ok: false, out: r.stdout + r.stderr };
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

// Replica of the app's runJS (index.html): same fmt, async wrapper, 700 ms wait.
async function runJs(code) {
  const out = [];
  const fmt = v => {
    if (typeof v === 'string') return v;
    if (v === undefined) return 'undefined';
    if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v);
    if (typeof v === 'bigint') return v + 'n';
    if (typeof v === 'symbol') return v.toString();
    if (typeof v === 'function') return `[Function: ${v.name || '(anonymous)'}]`;
    if (v instanceof Error) return `${v.name}: ${v.message}`;
    if (v instanceof Map) return `Map(${v.size}) {${[...v].map(([k, x]) => fmt(k) + ' => ' + fmt(x)).join(', ')}}`;
    if (v instanceof Promise) return 'Promise {}';
    if (v instanceof Set) return `Set(${v.size}) {${[...v].map(fmt).join(', ')}}`;
    try { const j = JSON.stringify(v); return j === undefined ? String(v) : j; } catch (e) { return String(v); }
  };
  const shim = { log: (...a) => out.push(a.map(fmt).join(' ')), error: (...a) => out.push(a.map(fmt).join(' ')), warn: () => {}, info: (...a) => out.push(a.map(fmt).join(' ')) };
  try {
    const fn = new Function('console', `return (async()=>{\n${code}\n})()`);
    await fn(shim);
    await new Promise(r => setTimeout(r, 700));
    return { ok: true, out: out.join('\n') };
  } catch (e) { return { ok: false, out: out.join('\n') + '\n' + String(e.message || e) }; }
}

let fails = 0, ran = 0;
const seen = new Set();
const jobs = [];
for (const lang of ['python', 'javascript']) {
  for (const x of BANK[lang] || []) {
    const key = `${lang}|${x.t}`;
    if (seen.has(key)) { console.log(`  FAIL: duplicate drill title ${key}`); fails++; continue; }
    seen.add(key);
    if (x.o == null) continue;
    if (!(key in REFS)) { console.log(`  FAIL: ${key} has an expected output but no reference solution`); fails++; continue; }
    jobs.push({ lang, key, x });
  }
}
for (const key of Object.keys(REFS))
  if (!seen.has(key)) { console.log(`  FAIL: reference ${key} matches no drill in BANK`); fails++; }

// JS jobs each wait 700 ms, so run them concurrently; Python runs in turn.
const results = await Promise.all(jobs.map(async j => ({ ...j, r: j.lang === 'python' ? runPy(REFS[j.key]) : await runJs(REFS[j.key]) })));
for (const { key, x, r } of results) {
  ran++;
  if (!r.ok) { console.log(`  FAIL: ${key} reference solution errored:\n${r.out}`); fails++; continue; }
  if (!same(r.out, x.o)) {
    console.log(`  FAIL: ${key}\n    expected: ${JSON.stringify(x.o)}\n    got:      ${JSON.stringify(r.out.replace(/\n$/, ''))}`);
    fails++;
  }
}
console.log(`${ran} drill answers re-derived by execution; ${fails} problem(s)`);
process.exit(fails ? 1 : 0);
