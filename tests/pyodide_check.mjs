// Runs the app's own Python runner in real Pyodide, in a real browser.
// jsdom cannot load Pyodide, so the smoke suites never execute Python; this
// covers what only a real run shows: traceback trimming and the error line,
// graded runs in a clean namespace, warnings kept out of the graded output,
// sqlite3 loading, and input() fed from the Try it box's input lines.
// Needs: npm install playwright-core, a Chrome or Chromium binary (set
// CHROMIUM=/path, default: macOS Google Chrome, then /opt/pw-browsers/chromium),
// and a network connection for the Pyodide download. Skips (exit 0) with a
// note when the browser is missing.
import { open, checker, tryPyodide } from './browser.mjs';

const { check, done } = checker('PYODIDE CHECK');
const { browser, url, close } = await open();
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await tryPyodide(page, url);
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
  // A loop that never ends: stopped, its first output kept, the page alive
  // throughout, and Python ready again afterwards.
  const loop = await page.evaluate(async () => {
    let beats = 0; const pulse = setInterval(() => beats++, 100); const t0 = Date.now();
    const r = await runPython('n = 0\nwhile True:\n    n += 1\n    if n < 4: print(n)', { fresh: true });
    clearInterval(pulse);
    const ms = Date.now() - t0, next = await runPython('print(6 * 7)', { fresh: true });
    return { r, beats, ms, next, worker: !!pyW };
  });
  check(loop.worker, 'Python runs in a worker');
  check(!loop.r.ok && loop.r.stopped && /^Stopped after 5 seconds/.test(loop.r.error) && loop.ms < 7000, `an endless loop is stopped (${loop.ms} ms)`);
  check(loop.r.output === '1\n2\n3', 'and what it printed first is kept');
  check(loop.beats > 35, `the page stays responsive while it runs (${loop.beats} timer ticks)`);
  check(loop.next.ok && loop.next.output === '42', 'the next run works');
  const flood = await page.evaluate(() => runPython("while True:\n    print('again')", { fresh: true }));
  check(flood.stopped && flood.output.split('\n').length === 400, 'a loop that prints forever is stopped too, with its first 400 lines');
  const both = await page.evaluate(() => Promise.all([runPython('print(1)'), runPython('print(2)')]).then((a) => a.map((x) => x.output).join()));
  check(both === '1,2', 'two runs asked for at once both answer, in order');
  // Text with no newline at the end is part of this run, not the next one.
  const tail = await page.evaluate(async () => {
    const o = [], go = async (c, x) => { const r = await runPython(c, { fresh: true, ...x }); o.push([r.ok, r.output, r.warnings || '']); };
    await go("for i in range(3): print(i, end=' ')"); await go("print('next')"); await go("import sys\nsys.stdout.write('x')\n1 / 0");
    await go("print('a')\nprint()"); await go("import sys\nsys.stderr.write('w')\nprint('b')"); await go('pass');
    await go("print('mine')", { before: [{ code: "print('unseen', end='')" }] });
    return o;
  });
  check(JSON.stringify(tail) === JSON.stringify([[true, '0 1 2 ', ''], [true, 'next', ''], [false, 'x', ''], [true, 'a\n', ''], [true, 'b', 'w'], [true, '', ''], [true, 'mine', '']]), 'text printed without a final newline is kept, and stays out of the next run ' + JSON.stringify(tail));
  const gone = await browser.newPage({ serviceWorkers: 'block' });
  await gone.route(/sqlite3/, (q) => q.abort()); await tryPyodide(gone, url); await gone.goto(url);
  const noSql = await gone.evaluate(async () => {
    const r = await runPython('import sqlite3', { fresh: true }), typo = await runPython('import sqlit', { fresh: true });
    S.lang = 'python'; newTask(); S.game.hearts = 5; document.querySelector('#code').value = 'import sqlite3\nprint(1)'; await submit();
    return [r.missing, typo.missing, S.queue.length, S.game.hearts, S.sessions.length];
  });
  check(JSON.stringify(noSql) === '[true,null,1,5,0]', 'a part of Python that did not download queues the answer and costs no heart ' + JSON.stringify(noSql));
  const repl = await page.evaluate(() => runPython("spam = 40\nspam + 2\n'Alice' + 42\nfor i in range(2):\n    print(i)\n\nif spam > 50:\n    'big'\nelse:\n    'small'\nspam", { repl: true, fresh: true }));
  check(repl.ok && repl.output === ">>> spam = 40\n>>> spam + 2\n42\n>>> 'Alice' + 42\nTypeError: can only concatenate str (not \"int\") to str\n>>> for i in range(2):\n...     print(i)\n0\n1\n>>> if spam > 50:\n...     'big'\n... else:\n...     'small'\n'small'\n>>> spam\n40", 'prompt mode echoes each statement and prints bare values' + (repl.ok ? '' : ' ' + repl.error));
  if (repl.output && !/'small'\n>>> spam\n40$/.test(repl.output)) console.log(repl.output);
  check(!r.noInput.ok && /OSError|EOFError/.test(r.noInput.error), 'input() with no lines fails at once instead of prompting');
} finally {
  await close();
}
done();
