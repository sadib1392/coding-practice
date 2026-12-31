// The sentence the app adds to a Python error, checked against the messages
// Python 3.12 really prints (the version Pyodide 0.26.4 ships). Each case is a
// mistake; the last column is a phrase from the note it should get.
//   node tests/py_error_check.mjs     needs jsdom and Python 3.12
import { JSDOM } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const py = [process.env.PYTHON, 'python3.12', path.join(process.env.HOME || '', '.local/bin/python3.12'), 'python3'].filter(Boolean)
  .find((p) => (spawnSync(p, ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], { encoding: 'utf8' }).stdout || '').trim() === '3.12');
if (!py) { console.log('Python 3.12 not found. Install it, or set PYTHON=/path/to/python3.12.'); process.exit(2); }
const cases = [
  ['print(nmes)', 'never seen'], ['x = [3, 1].sort()\nx[0]', 'uses None'], ['None + 1', 'uses None'], ['None.append(1)', 'uses None'],
  ['list = [1]\nlist("a")', 'name of a built-in'], ['x = 5\nx[0]', 'no positions'], ['for i in 5: pass', 'range()'],
  ["'a' + 1", 'do not mix'], ["1 + 'a'", 'do not mix'], ['def f(a): pass\nf()', 'def line'], ['def f(): pass\nf(1)', 'def line'],
  ['class A:\n  def g(): pass\nA().g()', 'self first'], ["s = 'abc'\ns[0] = 'x'", 'changed in place'], ['{[1]: 2}', 'never change'],
  ["print('a'", 'never closed'], ["x = 'abc", 'never closed'], ['if 1\n  pass', 'colon'], ['x = 1\nif x = 5: pass', 'two compare'],
  ['return 5', 'inside a function'], ['break', 'inside a loop'], ['x = 5 5', 'could not read'], ['  x = 5', 'same indent'],
  ["int('a')", 'whole number'], ["int('3.5')", 'whole number'], ['a, b = 1, 2, 3', 'left of ='], ['a, b = [1]', 'left of ='],
  ['[1].remove(5)', 'not in the list'], ['max([])', 'at least one'], ["f = open('q.txt', 'w')\nf.close()\nf.write('a')", 'already closed'],
  ["open('q2.txt', 'w').close()\nopen('q2.txt').write('a')", 'different job'], ["open('zz.txt')", 'No file has that name'],
  ["import json\njson.loads('{a')", 'valid JSON'], ['def f(): return f()\nf()', 'calling itself'], ['next(iter([]))', 'none left'],
  ['assert 1 == 2', 'condition false'], ['from math import zz', 'nothing by that name'], ['import zzz', 'not available here'],
  ["import sqlite3\nsqlite3.connect(':memory:').execute('selct')", 'SQLite'], ["import re\nre.compile('(')", 'regular expression'],
  ['[1][5]', 'past the end'], ["{}['a']", 'key'], ['1 / 0', 'divided by zero'], ["'a'.push(2)", 'no method'],
  ["{1, 2}[0]", 'first or last item'], ["len[1]", 'Round brackets call it'], ["a, b = 5", 'Several names on the left'],
  ['next([1])', 'iter() makes one'], ["' '.join(None)", 'list of strings'], ["open('q3.txt', 'w').write(5)", 'takes text only'],
  ["f'{3.5:.2f,}'", 'after the colon'], ["f'{\"a\":.2f}'", 'after the colon'], ["class D: pass\nD('Rex')", 'no __init__'],
  ['x = true', 'capital letter'], ["'a' * '2'", 'do not mix'], ['def f(a=1, b): pass', 'after the ones without'],
  ['def f():\n  print(n)\n  n = 1\nn = 0\nf()', 'makes it local'], ['input()', 'no keyboard'],
];
const runner = `
import json, os, sys, tempfile, traceback, warnings
warnings.simplefilter('ignore'); os.chdir(tempfile.mkdtemp())
out = []
for code in json.loads(sys.argv[1]):
    try: exec(compile(code, '<exec>', 'exec'), {'__name__': '__main__'}); out.append('')
    except BaseException: out.append(traceback.format_exc())
print(json.dumps(out))`;
const r = spawnSync(py, ['-I', '-c', runner, JSON.stringify(cases.map((c) => c[0]))], { encoding: 'utf8', input: '', cwd: os.tmpdir() });
const errors = JSON.parse(r.stdout);
const { window: w } = new JSDOM(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://sadib1392.github.io/coding-practice/' });
let bad = 0;
cases.forEach(([code, want], i) => {
  const note = w.explainError('python', { error: errors[i] }), ok = !!errors[i] && !!note && note[1].includes(want);
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${errors[i].trim().split('\n').pop()}  "${want}"` + (ok ? '' : `, got ${note && note[1]}`));
});
if (w.explainError('python', { error: 'Boom' }) || w.explainError('python', { error: 'constructor' })) { bad++; console.log('FAIL text that names no error gets a note'); }
console.log(bad ? `PY ERROR CHECK: ${bad} FAILED` : 'PY ERROR CHECK: ALL PASS');
process.exit(bad ? 1 : 0);
