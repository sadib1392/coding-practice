// Runs every tests/ch*_verify.py and practice_verify.py inside Pyodide, the
// Python the app really uses, instead of the Python on this machine. The
// scripts are the same files; only the interpreter differs. Three things do not
// exist in a browser and get stand-ins, so the rest of each script still runs:
//   child processes (ch5, 12, 19)  the code runs in this Python, cleanly
//   shelve (ch10, 19)              a pickle file; the app cannot import it, and
//                                  chapter 10 tells the learner so
//   errno numbers (ch10, 11)       compared without the number: [Errno 44] here
//                                  is [Errno 2] on a computer, as ch10 says
//   node tests/ch_pyodide_check.mjs [ch04 ...]     PYODIDE=<version> to try another
import fs from 'fs';
import path from 'path';
import { open, checker, root } from './browser.mjs';

const pinned = /pyodide\/v([\d.]+)\/full/.exec(fs.readFileSync(path.join(root, 'index.html'), 'utf8'))[1];
const version = process.env.PYODIDE || pinned;
const { check, done } = checker('CH PYODIDE CHECK');
const files = {};
for (const dir of ['book', 'tests']) for (const f of fs.readdirSync(path.join(root, dir))) if (/^(ch\d+.*\.js|.*\.py)$/.test(f)) files[`${dir}/${f}`] = fs.readFileSync(path.join(root, dir, f), 'utf8');
for (const f of ['book_solutions.js', 'drill_solutions.js', 'index.html']) files[f] = fs.readFileSync(path.join(root, f), 'utf8');
const num = (f) => +(f.match(/\d+/) || [0])[0], only = process.argv.slice(2).map(num);
const scripts = Object.keys(files).filter((f) => /tests\/(ch\d+|practice)_verify\.py$/.test(f)).sort((a, b) => num(a) - num(b)).filter((f) => !only.length || only.includes(num(f)));

const standins = `
import sys, io, os, re, shutil, subprocess, types, pickle, traceback, logging
def _child(args, cwd=None, stdout=None, stderr=None, capture_output=False, text=False, **_):
    args = [str(a) for a in args[1:] if a != '-u']; out, err = io.StringIO(), io.StringIO()
    if stderr == subprocess.STDOUT: err = out
    old = sys.argv, sys.stdout, sys.stderr, os.getcwd(); root = logging.getLogger(); keep = root.handlers[:], root.level, logging.root.manager.disable; root.handlers[:] = []
    if cwd: os.chdir(cwd)
    if args[0] == '-c': src, name, sys.argv = args[1], '<string>', ['-c'] + args[2:]
    else: src, name, sys.argv = open(args[0]).read(), args[0], args
    sys.stdout, sys.stderr, code = out, err, 0
    try: exec(compile(src, name, 'exec'), {'__name__': '__main__'})
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else 0 if e.code is None else 1
        if isinstance(e.code, str): print(e.code, file=err)
    except BaseException: traceback.print_exc(); code = 1
    finally:
        sys.argv, sys.stdout, sys.stderr = old[:3]; os.chdir(old[3]); root.handlers[:], root.level, logging.root.manager.disable = keep
    enc = (lambda x: x) if text else (lambda x: x.encode())
    return subprocess.CompletedProcess(args, code, enc(out.getvalue()), None if err is out else enc(err.getvalue()))
class _Popen:
    def __init__(self, args, **k): self._r, self._waited = _child(args, **k), False
    def poll(self): return self._r.returncode if self._waited else None
    def wait(self): self._waited = True; return self._r.returncode
subprocess.run, subprocess.Popen, sys.executable = _child, _Popen, 'python3'
sys.platform = 'linux'   # ch12 checks the machine it runs on; the app says 'emscripten'
shutil.which = lambda n, *a, **k: '/usr/bin/' + n
class _Shelf(dict):
    def __init__(self, name): self._n = name + '.db'; super().__init__(pickle.load(open(self._n, 'rb')) if os.path.exists(self._n) else {})
    def close(self): pickle.dump(dict(self), open(self._n, 'wb'))
    __enter__ = lambda self: self
    def __exit__(self, *a): self.close()
sys.modules['shelve'] = types.SimpleNamespace(open=lambda n, *a, **k: _Shelf(str(n)))
def same(a, b):
    strip = lambda x: re.sub(r'\\[Errno \\d+\\]', '[Errno N]', repr(x))
    return strip(a) == strip(b)
`;
const { browser, url, close } = await open();
const p = await browser.newPage();
await p.goto(url + 'manifest.webmanifest');
const about = await p.evaluate(async ([v, files, standins]) => {
  const { loadPyodide } = await import(`https://cdn.jsdelivr.net/pyodide/v${v}/full/pyodide.mjs`);
  const py = window.py = await loadPyodide();
  await py.loadPackage(['sqlite3']).catch(() => {});
  for (const [name, text] of Object.entries(files)) { const full = '/repo/' + name; py.FS.mkdirTree(full.slice(0, full.lastIndexOf('/'))); py.FS.writeFile(full, text); }
  py.FS.writeFile('/repo/standins.py', standins); py.runPython("import sys; sys.path.insert(0, '/repo'); import standins");
  return py.runPython('sys.version.split()[0]');
}, [version, files, standins]);
console.log(`Pyodide ${version}, Python ${about}`);
for (const s of scripts) {
  const r = await p.evaluate((s) => {
    const out = []; py.setStdout({ batched: (l) => out.push(l) }); py.setStderr({ batched: (l) => out.push(l) });
    const code = py.runPython(`
import sys, os, traceback
os.chdir('/repo'); sys.argv = ['${s}']; sys.path.insert(0, '/repo/tests'); _code = 0
_src = open('/repo/${s}').read().replace('ok = got == want', 'ok = got == want or __import__("standins").same(got, want)')
try: exec(compile(_src, '/repo/${s}', 'exec'), {'__name__': '__main__', '__file__': '/repo/${s}'})
except SystemExit as e: _code = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
except BaseException: traceback.print_exc(); _code = 1
_code`);
    return { code, out: out.join('\n') };
  }, s);
  const why = r.out.split('\n').filter((l) => /fail|error|drift|expected|got|skip/i.test(l) && !/\bok\b/i.test(l));
  check(r.code === 0, s.replace('tests/', '') + (r.code ? '\n        ' + (why.length ? why : r.out.split('\n').slice(-5)).slice(0, 12).join('\n        ') : ''));
}
await close(); done();
