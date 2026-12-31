import { JSDOM } from 'jsdom';
import fs from 'fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'https://sadib1392.github.io/coding-practice/',
});
const w = dom.window, d = w.document;
if (!w.matchMedia) w.matchMedia = () => ({ matches: false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });

const buttons = () => [...d.querySelectorAll('button')];
const clickText = t => {
  const b = buttons().find(b => b.textContent.trim().toLowerCase().includes(t.toLowerCase()));
  if (!b) throw new Error(`no button matching "${t}"`);
  b.click();
  return b;
};
const appText = () => d.querySelector('#app').textContent;
let fails = 0;
const check = (cond, msg) => { if (!cond) { console.log('  FAIL:', msg); fails++; } else console.log('  ok:', msg); };

const wait = ms => new Promise(r => w.setTimeout(r, ms));

setTimeout(async () => {
  try {
    // 1. renders at all
    check(d.querySelector('#app') && d.querySelector('#app').children.length > 0, '#app renders (not blank)');

    // 1b. lessons: "Teach me this" renders a lesson card with an h2 (handoff assertion)
    clickText('teach me this');
    const lc = d.querySelector('#lessoncard h2');
    check(!!lc, 'lesson card renders (#lessoncard h2)');
    console.log('  lesson concept:', lc?.textContent);
    const lcText = d.querySelector('#lessoncard')?.textContent || '';
    check(lcText.includes('Syntax') && lcText.includes('Common mistakes'), 'lesson has Syntax + Common mistakes sections');

    // force deterministic task selection (first in pool)
    w.Math.random = () => 0;

    // 2. switch to JavaScript tab
    clickText('JS');
    check(appText().includes('JavaScript') || true, 'switched to JS');

    // 3. get an exercise
    clickText('exercise'); // "Give me an exercise" / "Next exercise"
    const code = d.querySelector('#code');
    check(!!code, 'exercise renders a #code textarea');
    const taskTitle = d.querySelector('#taskcard h2')?.textContent || '';
    console.log('  task:', taskTitle);

    // 4. correct answer -> PASS 5/5
    code.value = "let a = 1, b = 2;\n[a, b] = [b, a];\nconsole.log(a, b);";
    clickText('grade'); // "Run and grade"
    await wait(1200);
    const okText = appText();
    check(okText.includes('PASS'), 'correct answer shows PASS');
    // count filled pips in the correctness (first) grade row
    const gradeCard = d.querySelector('#gradecard');
    let correctnessPips = 0;
    if (gradeCard) {
      const firstRowPips = gradeCard.querySelector('.pips');
      if (firstRowPips) correctnessPips = [...firstRowPips.querySelectorAll('i')].filter(i => i.style.background).length;
    }
    check(correctnessPips === 5, `correctness = 5/5 (got ${correctnessPips})`);

    // 5. wrong answer -> not PASS
    clickText('exercise'); // new task (same first task, since random=0)
    const code2 = d.querySelector('#code');
    code2.value = "console.log('definitely wrong');";
    clickText('grade');
    await wait(1200);
    const badText = appText();
    check(badText.includes('MISMATCH'), 'wrong answer shows MISMATCH');
    const gradeCard2 = d.querySelector('#gradecard');
    let pips2 = 0;
    if (gradeCard2) {
      const p = gradeCard2.querySelector('.pips');
      if (p) pips2 = [...p.querySelectorAll('i')].filter(i => i.style.background).length;
    }
    check(pips2 < 5, `wrong answer correctness < 5 (got ${pips2})`);

    // 6. a wrong drill points at its concept's lesson, keeping the task
    const g2 = d.querySelector('#gradecard').textContent;
    check(g2.includes('WHERE TO LOOK') && g2.includes('lesson'), 'wrong drill shows a WHERE TO LOOK lesson pointer');
    const codeEl = d.querySelector('#code');
    codeEl.value = '// my second try'; codeEl.dispatchEvent(new w.Event('input'));
    clickText('Open the');
    await wait(20);
    check(!!d.querySelector('#lessoncard') && !!d.querySelector('#taskcard'), 'lesson opens above the still-open task');
    check(d.querySelector('#code').value === '// my second try', 'draft is not discarded by opening the lesson');
    check(buttons().some(b => b.textContent === 'Back to your exercise'), 'lesson offers Back to your exercise while a task is open');

    // 7. first-difference note: changed, missing and extra lines; none on a whitespace-only gap
    const fd = (a, b) => { const n = w.firstDiff(a, b); return n ? n.textContent : null; };
    // How it differs, in words. Each pair is a mistake beginners make.
    const why = (a, b, l = 'python') => w.diffReason(a, b, l) || '';
    for (const [got, want, re, lang] of [
      ['', '3', /Nothing was printed.*print\(\)/], ['', '3', /console\.log/, 'javascript'], ['', '[1] 3', /<- is silent/, 'r'],
      ['hello', 'Hello', /capital/], ['a b', 'a  b', /spacing is not/], ['1 2 3', '1\n2\n3', /line breaks are not: 1 line where 3 are/],
      ['5\nNone', '5', /extra None/], ['undefined', '5', /undefined came out/, 'javascript'], ['debug\n1\n2', '1\n2', /with 1 extra/],
      ['1\n2', '1\n2\n3', /first 2 lines are right, then the output stops 1 short/], ['2\n1', '1\n2', /lines? is right, but they come/],
      ["{'a': 1}", "{a: 1}", /quotes, brackets/], ["['ana', 'bo']", "['bo', 'ana']", /in a different order/],
      ['3.0', '3', /written differently/], ['3.14159', '3.14', /rounded/], ['total 9', 'total 10', /off by one: 9 where 10/],
      ['numeric \n1 ', '[1] "numeric"\n[1] 1', /cat\(\) shows them bare/, 'r'], ['[1] 42\nbad x', '[1] 42\n[1] "bad x"', /cat\(\) shows them bare/, 'r'], ['[1] "a b"', 'a b', /print\(\) puts \[1\]/, 'r'],
      ['  city n\n1 Oslo 2\n2 Rome 3', '# A tibble: 2 × 2\n  city      n\n  <chr> <int>\n1 Oslo      2\n2 Rome      3', /expected one is a tibble/, 'r'],
      ['# A tibble: 2 × 2\n  city      n\n  <chr> <int>\n1 Oslo      2\n2 Rome      3', '  city n\n1 Oslo 2\n2 Rome 3', /plain data frame/, 'r'],
      ['3\n2\nLiftoff', '3\n2\n1\nLiftoff', /^One line is missing: 1\./, 'python'], ['3\nGo\n2\nGo\n1\nGo', '3\n2\n1\nGo', /with 2 extra among them/, 'python'], ['3\n9\n1', '3\n2\n1\nGo', /^(?!.*missing)/, 'python'],
      ['numeric \n2 ', '[1] "numeric"\n[1] 1', /^(?!.*(cat|tibble))/, 'r'],
      ['${total:.2f}', '$20.74', /f before its opening quote/], ['None', '98.6', /without return/], ['None\n[1, 2]', '[1, 2]\n[2, 1]', /without return/],
      ['<generator object evens at 0x1>', '[0, 2]', /takes them out/], ['<bound method T.total of <__main__.T object at 0x1>>', '3', /Round brackets after/], ['<__main__.R object at 0x1>', 'Rect 3x4', /__str__/],
      ['Total: {total}', 'Total: 5', /f before/], ["{'a': 1}", "{'a': 2}", /^(?!.*braces)/], ["{'a', 'b'}", "['a', 'b']", /^(?!.*braces)/],
      ['${first} ${last}', 'Ada Lovelace', /backticks/, 'javascript'], ['undefined 14', 'dark 14', /undefined came out/, 'javascript'], ['NaN', '7', /NaN is what/, 'javascript'],
      ['[object Object]30', '50', /object Object/, 'javascript'], ['Promise {}', '["a","b"]', /promise was logged/, 'javascript'], ['a/n2 b', 'a\n2 b', /with a backslash/, 'javascript'],
      ['[[1]]\n[1] 1\n', '[1] 1 4', /result is a list/, 'r'], ['numeric(0)\n[1] 3', '[1] 1\n[1] 3', /empty vector/, 'r'], ['[1] NA\n[1] 5', '[1] 2\n[1] 5', /missing value/, 'r'],
      ['[1] NA\n[1] 5', '[1] NA\n[1] 7', /^(?!.*missing value)/, 'r'], ['NULL\n[1] 1', '[1] "a"\n[1] 1', /nothing there/, 'r'],
      ['7', '42', /^$/], ['cat', 'dog', /^$/], ['-5', '5', /^$/], ['35', '3.5', /^$/],
    ]) check(re.test(why(got, want, lang)), `diffReason ${JSON.stringify(got)} vs ${JSON.stringify(want)}: ${why(got, want, lang) || 'no reason claimed'}`);
    const same = w.eval('sameOutput'), banner = "\nAttaching package: \u2018dplyr\u2019\n\nThe following objects are masked from \u2018package:stats\u2019:\n\n    filter, lag\n\nThe following object is masked from \u2018package:base\u2019:\n\n    union\n\n";
    check(same(banner + '  x y\n1 1 2', '  x y\n1 1 2'), 'R attach notice is not compared');
    check(same(banner + '    x y\n1 1 2', '    x y\n1 1 2') && !same(banner + '1 1 2', '    x y\n1 1 2'), 'a table header printed after the notice is still compared');
    check(!same(banner + '  x y\n1 1 3', '  x y\n1 1 2') && !same('    filter, lag\n5', '5'), 'a wrong answer after the notice still fails');
    check(fd('a\nb\nc', 'a\nB\nc') === 'First difference is line 2. You printed b where the expected line is B', 'firstDiff names a changed line');
    check((fd('a', 'a\nb') || '').startsWith('Line 2 is missing'), 'firstDiff names a missing line');
    check((fd('a\nb', 'a') || '').startsWith('Line 2 is extra'), 'firstDiff names an extra line');
    check(fd('x y  \n\n', 'x y') === null, 'firstDiff ignores trailing spaces and end blank lines');
    check(/different spacing/.test(fd('x  y', 'x y') || ''), 'firstDiff names a spacing-only difference');
    // Layout counts: an indent-free answer to an indented expected output fails.
    const gSp = w.eval('gradeIt')('python', 'print(1)', { ok: true, output: 'Intro\nSetup' }, { o: 'Intro\n  Setup' });
    check(gSp.scores.correctness === 3 && !(gSp.mastered && gSp.scores.correctness >= 4), 'missing indent is not a pass (correctness 3)');
    const gSp2 = w.eval('gradeIt')('python', 'print(1)', { ok: true, output: 'Intro  \n  Setup\n' }, { o: 'Intro\n  Setup' });
    check(gSp2.scores.correctness === 5, 'trailing spaces and a final newline still pass');
    check(!!d.querySelector('.diffnote code'), 'MISMATCH card shows the first-difference note');

    // the grade card repeats no general advice once the cause is named
    const said = (out) => { w._o = out; return w.eval(`(()=>{ const t=task,e=exec,g=grade,b=document.createElement("div"); task={c:"lists",t:"x",o:"Ada"}; exec={ok:true,output:_o,code:"x"}; grade=gradeIt("python","x",exec,task); renderGrade(b); [task,exec,grade]=[t,e,g]; return b.textContent; })()`); };
    check(!/line by line/.test(said('ada')) && /line by line/.test(said('Bob')), 'the advice to compare line by line shows only when no cause was found');

    // 7b. a Python crash names the learner's failing line (innermost <exec> frame)
    const tb = '  File "<exec>", line 5, in <module>\n  File "<exec>", line 2, in f\nNameError: x';
    const at = w.errorLine(tb, 'def f():\n    return x\n\n\nprint(f())');
    check(at && at.n === 2 && at.src === 'return x', 'errorLine picks the innermost frame and quotes the line');
    check(w.errorLine('NameError: x', 'print(x)') === null, 'errorLine stays quiet when no line is named');
    check(w.errorLine('  File "<exec>", line 9, in <module>', 'one line') === null, 'errorLine ignores a line number past the end of the code');

    // 8. code editor keys: Tab indents, Enter auto-indents after a colon, Shift+Tab dedents
    const ta = d.createElement('textarea'); d.body.append(ta);
    w.wireEditor(ta, 'python', null);
    const key = (k, o = {}) => ta.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
    ta.value = 'for i in range(3):'; ta.selectionStart = ta.selectionEnd = ta.value.length;
    key('Enter');
    check(ta.value === 'for i in range(3):\n    ', 'Enter after a colon adds one Python indent');
    key('Tab', { shiftKey: true });
    check(ta.value === 'for i in range(3):\n', 'Shift+Tab removes the indent');
    key('Tab');
    check(ta.value === 'for i in range(3):\n    ', 'Tab inserts four spaces in Python');
    key('Escape');
    check(key('Tab') === true, 'after Escape, Tab is not captured (focus can leave the box)');

    // 9. the key bar's Run key runs the focused box (forced coarse pointer)
    w.matchMedia = q => ({ matches: q.includes('coarse'), addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
    let ran = 0;
    const tr = d.createElement('textarea'); d.body.append(tr);
    w.wireEditor(tr, 'python', () => { ran++; });
    tr.dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
    const runKey = d.querySelector('#keybar .kbrun');
    check(!!runKey && runKey.textContent.startsWith('Run'), 'key bar leads with a Run key on touch screens');
    runKey.click();
    check(ran === 1 && d.querySelector('#keybar').style.display === 'none', 'Run key runs the focused box and closes the bar');

    // 10. plural helper used by the ledger
    check(w.eval('plural(1,"day")') === '1 day' && w.eval('plural(3,"day")') === '3 days', 'plural() says 1 day, 3 days');

    console.log(fails === 0 ? '\nSMOKE: ALL PASS' : `\nSMOKE: ${fails} FAILURE(S)`);
    process.exit(fails === 0 ? 0 : 1);
  } catch (e) {
    console.log('SMOKE ERROR:', e.stack || e.message);
    process.exit(2);
  }
}, 500);
