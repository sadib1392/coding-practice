// "Run in Try it" on every Python book example, in real Pyodide.
// 1. Each >>> transcript, run the way the button runs it (the chapter's
//    earlier examples replayed first, in an empty folder), must reproduce the
//    transcript the chapter shows, prompts and all.
// 2. Each script whose printed output the chapter shows must print it.
// 3. Every Python lesson's predict-the-output answer, and the worked solution
//    of every Python drill and book exercise, graded by the app's own grader.
// Known differences between desktop Python and Pyodide are listed below, so a
// new one fails. Needs playwright-core, Chrome and a connection.
import { open, checker, tryPyodide } from './browser.mjs';

const same = (t) => String(t).split('\n').map((l) => l.trimEnd()).join('\n').trimEnd()
  .replace(/\[Errno \d+\]/g, '[Errno N]')                       // Pyodide numbers file errors its own way (chapter 10 says so)
  .replace(/\. Did you forget to import '\w+'\??/g, '');         // Python 3.12 adds this hint; the book shows the plain error

const { check, done } = checker('BOOK RUN CHECK');
const { browser, url, close } = await open();
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await tryPyodide(page, url);
  await page.goto(url);
  const res = await page.evaluate(async () => {
    const out = [];
    for (const id of BOOKS.python.order) {
      if (DESKTOP_ONLY.includes(id)) continue;
      const ch = chapterById(id);
      for (let si = 0; si < ch.sections.length; si++) for (let bi = 0; bi < ch.sections[si].body.length; bi++) {
        const [k, v] = ch.sections[si].body[bi]; if (k !== 'code' || !runnableBlock(ch, si, bi)) continue;
        const t = isTranscript(v), next = ch.sections[si].body[bi + 1];
        const shown = t ? v : next && next[0] === 'code' && !runnableBlock(ch, si, bi + 1) ? next[1] : null;
        const r = await runPython(t ? typedLines(v) : v, Object.assign({ repl: t, stdin: [] }, exampleContext(ch, si, bi)));
        out.push({ at: `${id} ${si} ${bi}`, t, shown, stopped: !!r.stopped, syntax: /SyntaxError|IndentationError/.test(r.error || ''), code: v.slice(0, 90), got: [r.warnings, r.output, r.ok ? '' : r.error.split('\n').pop()].filter(Boolean).join('\n') });
      }
    }
    return out;
  });
  const T = res.filter((r) => r.t), P = res.filter((r) => !r.t && r.shown != null);
  const bad = T.filter((r) => same(r.got) !== same(r.shown));
  check(T.length > 150 && !bad.length, `${T.length - bad.length} of ${T.length} transcripts reproduce exactly`);
  bad.forEach((r) => console.log(`--- ${r.at}\n${r.shown}\n--- got\n${r.got}`));
  const badP = P.filter((r) => same(r.got) !== same(r.shown));
  check(P.length > 20 && !badP.length, `${P.length - badP.length} of ${P.length} scripts print what the chapter shows`);
  badP.forEach((r) => console.log(`--- ${r.at}\n${r.shown}\n--- got\n${r.got}`));
  const broken = res.filter((r) => r.syntax && !(r.shown && /SyntaxError|IndentationError/.test(r.shown)));
  check(!broken.length, 'no block with a Run button is something other than Python');
  broken.forEach((r) => console.log(`--- ${r.at}: ${r.code}`));
  const stuck = res.filter((r) => r.stopped);
  check(!stuck.length, 'no example runs past the time limit' + (stuck.length ? ': ' + stuck.map((r) => r.at).join(', ') : ''));
  const g = await page.evaluate(async () => {
    const out = { asks: 0, badAsks: [], tasks: 0, badTasks: [] };
    for (const [c, l] of Object.entries(LESSONS.python)) for (const q of l.practice || []) {
      out.asks++; const r = await runPython(q.code, { fresh: true });
      const got = (r.output || '') + (r.ok ? '' : (r.output ? '\n' : '') + r.error.split('\n').pop());
      if (norm(got) !== norm(q.out)) out.badAsks.push(`${c}: shows ${JSON.stringify(q.out)}, prints ${JSON.stringify(got)}`);
    }
    const all = [...BANK.python, ...BOOKS.python.order.flatMap((id) => chapterById(id).exercises)];
    for (const t of all) {
      out.tasks++; const code = workedSolution(Object.assign({ _lang: 'python' }, t));
      if (!code) { out.badTasks.push(t.t + ': no worked solution'); continue; }
      const gr = gradeIt('python', code, await runPython(code, { fresh: true }), t);
      if (gr.scores.correctness !== 5) out.badTasks.push(`${t.t}: ${gr.scores.correctness}/5, ${gr.verdict}`);
    }
    return out;
  });
  check(g.asks >= 36 && !g.badAsks.length, `${g.asks - g.badAsks.length} of ${g.asks} lesson answers are what the code prints` + g.badAsks.map((x) => '\n     ' + x).join(''));
  check(g.tasks > 100 && !g.badTasks.length, `${g.tasks - g.badTasks.length} of ${g.tasks} drills and book exercises pass on their worked solution` + g.badTasks.map((x) => '\n     ' + x).join(''));
} finally { await close(); }
done();
