import { JSDOM } from 'jsdom';
import fs from 'fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bookDir = new URL('../book/', import.meta.url);
const chapterSrc = fs.readdirSync(bookDir).filter(f => /^(ch|r)\d+\.js$/.test(f)).sort()
  .map(f => fs.readFileSync(new URL(f, bookDir), 'utf8'));
const KEY = 'practicelog.offline.v1';

function makeDom(seedJSON) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true,
    url: 'https://sadib1392.github.io/coding-practice/',
    beforeParse(win) {
      win.scrollTo = () => {};
      if (seedJSON) { try { win.localStorage.setItem(KEY, seedJSON); } catch (e) {} }
      // The real page loads the book/chNN.js files via script tags BEFORE the
      // inline script; jsdom-from-string skips external scripts, so replicate
      // the order by evaluating them pre-parse. A broken file only fails the
      // run if its chapter is wired into BOOK_ORDER (checked below).
      chapterSrc.forEach(src => { try { win.eval(src); } catch (e) {} });
    },
  });
  const w = dom.window;
  if (!w.matchMedia) w.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
  w.Range.prototype.getBoundingClientRect = () => ({ width:40, height:16, left:10, right:50, top:30, bottom:46, x:10, y:30 });
  return dom;
}

// A range over plain text positions of a paragraph, whose code words sit in
// elements of their own.
function setRange(range, node, from, to) {
  const at = (n) => { let left = n; const it = node.ownerDocument.createTreeWalker(node, 4); let t; while ((t = it.nextNode())) { if (left <= t.data.length) return [t, left]; left -= t.data.length; } };
  range.setStart(...at(from)); range.setEnd(...at(to));
}

let fails = 0;
const check = (c, m) => { if (!c) { console.log('  FAIL:', m); fails++; } else console.log('  ok:', m); };
const clickIn = (d, t) => {
  const b = [...d.querySelectorAll('button')].find(b => b.textContent.trim().toLowerCase().includes(t.toLowerCase()));
  if (!b) throw new Error('no button: ' + t);
  b.click(); return b;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

setTimeout(async () => {
 try {
  const dom = makeDom(null);
  const w = dom.window, d = w.document;

  // --- book list ---
  clickIn(d, 'BOOK');
  let t = d.querySelector('#app').textContent;
  check(t.includes('Automate the Boring Stuff'), 'book view shows book title');
  check(t.includes('Al Sweigart'), 'attribution to the author present');
  check(t.includes('Python Basics'), 'chapter 1 listed');
  check(t.includes('0/7 sections'), 'chapter progress shown on the path');

  // --- open chapter (path knobs are labelled "Chapter N: Title") ---
  const knob = (doc, n) => {
    const b = [...doc.querySelectorAll('.knob')].find(b => (b.getAttribute('aria-label') || '').startsWith(`Chapter ${n}:`));
    if (!b) throw new Error('no path knob for chapter ' + n);
    b.click(); return b;
  };
  knob(d, 1);
  const card = d.querySelector('#bookcard');
  check(!!card, 'chapter view renders');
  check(card.querySelectorAll('[id^="bsec"]').length === 7, 'all 7 sections render');
  check(card.querySelectorAll('pre').length >= 8, 'code blocks render');
  const markBtns = [...card.querySelectorAll('button')].filter(b => b.textContent.includes('Mark section as read'));
  check(markBtns.length === 7, 'each section has a Mark-as-read button');

  // --- highlight in book text ---
  const para = card.querySelector('p[data-hl^="book|"]');
  check(!!para, 'book paragraphs are highlightable');
  const range = d.createRange();
  setRange(range, para, 0, 10);
  const expectHl = para.textContent.slice(0, 10);
  const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(range);
  d.dispatchEvent(new w.Event('mouseup'));
  await wait(30);
  const hlbtn = d.querySelector('#hlbtn');
  check(!!hlbtn && hlbtn.style.display === 'block', 'Highlight button appears over book text');
  hlbtn.click(); await wait(20);
  const mark = d.querySelector('#bookcard mark.hl');
  check(!!mark && mark.textContent === expectHl, 'book highlight rendered and covers selection');
  const st1 = JSON.parse(w.localStorage.getItem(KEY));
  check(Object.keys(st1.highlights || {}).some(k => k.startsWith('book|ch01|')), 'book highlight persisted under book| key');

  // --- mark section read ---
  [...d.querySelectorAll('#bookcard button')].find(b => b.textContent.includes('Mark section as read')).click();
  await wait(20);
  const st2 = JSON.parse(w.localStorage.getItem(KEY));
  check(st2.book && st2.book.read && st2.book.read.ch01 && st2.book.read.ch01['0'] === true, 'section 0 recorded as read');
  check(st2.book.last && st2.book.last.ch === 'ch01' && st2.book.last.sec === 1, 'resume position advanced to section 1');
  check(d.querySelector('#app').textContent.includes('Read ✓'), 'button flips to Read ✓');

  // --- questions reveal ---
  const revealQ = [...d.querySelectorAll('#bookcard button')].filter(b => b.textContent.includes('Reveal answer'));
  check(revealQ.length === 10, 'all 10 practice questions have reveal buttons');
  revealQ[0].click();
  check(d.querySelector('#bookcard').textContent.includes('The operators are *, -, /, and +'), 'question 1 reveals its answer');

  // --- write-in answers ---
  const qans = [...d.querySelectorAll('#bookcard textarea.qans')];
  check(qans.length === 10, 'each question has a write-in answer box');
  qans[1].value = 'An expression is values plus operators; it evaluates to one value.';
  qans[1].dispatchEvent(new w.Event('change'));
  const stA = JSON.parse(w.localStorage.getItem(KEY));
  check(!!(stA.book.ans && stA.book.ans.ch01 && stA.book.ans.ch01['1'] && stA.book.ans.ch01['1'].includes('one value')), 'written answer persisted on change');

  // --- self-check marks (question 0 is revealed above) ---
  const hadIt = [...d.querySelectorAll('#bookcard button')].find(b => b.textContent.includes('I had it'));
  check(!!hadIt, 'self-check buttons appear with the revealed answer');
  hadIt.click();
  const stQ = JSON.parse(w.localStorage.getItem(KEY));
  check(stQ.book.quiz && stQ.book.quiz.ch01 && stQ.book.quiz.ch01['0'] === true, 'self-mark persisted');
  check(d.querySelector('#bookcard').textContent.includes('1 right'), 'question score line updates');

  // --- chapter scratch runner present ---
  check(d.querySelector('#bookcard').textContent.includes('Try it yourself'), 'chapter has a Try-it-yourself scratch section');
  check(!!d.querySelector('#bookcard textarea.runbox'), 'chapter scratch runner has a code box');

  // --- exercise starts into grading flow ---
  clickIn(d, 'Start exercise');
  await wait(20);
  check(!!d.querySelector('#taskcard'), 'exercise opens the graded task card');
  check(d.querySelector('#app').textContent.includes('Book exercise · Chapter 1'), 'task card labeled as book exercise');
  check(!!d.querySelector('#code'), 'code editor present for the exercise');
  const st3 = JSON.parse(w.localStorage.getItem(KEY));
  check(st3.lang === 'python', 'starting a book exercise switches language to python');

  // --- offline submit: queued, no false credit ---
  w.loadPyodide = () => Promise.reject(new Error('blocked'));
  d.querySelector('#code').value = 'print(2 + 3 * 6)\nprint((2 + 3) * 6)\nprint(2 ** 8)';
  clickIn(d, 'Run and grade');
  await wait(300);
  const st4 = JSON.parse(w.localStorage.getItem(KEY));
  check(st4.queue.length === 1 && st4.queue[0].book === 'ch01', 'offline submission queued with its book tag');
  check(!(st4.book.ex && st4.book.ex.ch01 && st4.book.ex.ch01.length), 'no chapter credit from static-only grading');
  check(d.querySelector('#app').textContent.includes('queued'), 'queued banner shown');
  check(!d.querySelector('#gradecard').textContent.includes('WHERE TO LOOK'), 'no reading pointer on a static-only grade (nothing proven wrong)');

  // --- drain queue with runtime available: chapter gets credit ---
  w.eval('runPython = async (code) => ({ok: true, output: "20\\n30\\n256"})');
  clickIn(d, 'Grade queued');
  await wait(200);
  const st5 = JSON.parse(w.localStorage.getItem(KEY));
  check(st5.queue.length === 0, 'queue drained');
  check(st5.book.ex.ch01 && st5.book.ex.ch01.includes('Order of operations'), 'drained pass credits the chapter exercise');

  // --- wrong answer, proven by execution: feedback points back at the reading ---
  clickIn(d, 'BOOK'); // bookCh is still ch01, so this lands inside the chapter
  clickIn(d, 'Do it again');
  await wait(20);
  w.eval('runPython = async (code) => ({ok: true, output: "wrong\\noutput"})');
  d.querySelector('#code').value = 'print("wrong")\nprint("output")';
  d.querySelector('#code').dispatchEvent(new w.Event('input'));
  clickIn(d, 'Run and grade');
  await wait(200);
  const gtxt = d.querySelector('#gradecard') ? d.querySelector('#gradecard').textContent : '';
  check(gtxt.includes('WHERE TO LOOK'), 'wrong answer shows WHERE TO LOOK feedback');
  check(gtxt.includes('Chapter 1, "Expressions and the interactive shell"'), 'feedback names the exact chapter and section');
  check(gtxt.includes('precedence is the culprit'), 'feedback relates the failure back to the reading');
  const reread = [...d.querySelectorAll('button')].find(b => b.textContent.startsWith('Reread'));
  check(!!reread && reread.textContent.includes('Expressions and the interactive shell'), 'reread button names the section');
  reread.click();
  await wait(150);
  check(!!d.querySelector('#bookcard'), 'reread button jumps back into the book chapter');
  check(!!d.querySelector('#bsec0.secflash'), 'the section it lands on is marked');
  const exPill = d.querySelector('#backq');
  check(!!exPill && exPill.textContent === 'Back to your exercise', 'failed exercise reread offers Back to your exercise');
  [...d.querySelectorAll('#bsec0 button')].find(b => b.textContent.includes('Mark section') || b.textContent.includes('Read')).click();
  check(!!d.querySelector('#backq'), 'the back pill survives a re-render inside the same chapter');
  d.querySelector('#backq').click();
  await wait(100);
  check(!!d.querySelector('#taskcard') && d.querySelector('#code').value.includes('wrong'), 'back pill returns to the task with the code still there');
  clickIn(d, 'BOOK');

  // --- a missed question points at the section that answers it ---
  const q2 = d.querySelector('#bq2');
  [...q2.querySelectorAll('button')].find(b => b.textContent === 'Reveal answer').click();
  const look = q2.querySelector('.qlook');
  check(look && look.style.display === 'none', 'no section pointer before the question is marked');
  [...q2.querySelectorAll('button')].find(b => b.textContent === 'Missed it').click();
  const c01 = w.BOOK.chapters.ch01, secT = c01.sections[c01.questions[2].sec].t;
  check(look.style.display === 'block' && look.textContent.includes(`Chapter 1, "${secT}"`), 'Missed it names the chapter and the exact section');
  [...q2.querySelectorAll('button')].find(b => b.textContent.includes('I had it')).click();
  check(look.style.display === 'none', 'I had it hides the pointer again');
  [...q2.querySelectorAll('button')].find(b => b.textContent === 'Missed it').click();
  [...look.querySelectorAll('button')].find(b => b.textContent.startsWith('Reread')).click();
  const pill = d.querySelector('#backq');
  check(!!pill && pill.textContent === 'Back to question 3', 'jumping to the section offers a way back to the question');
  pill.click();
  check(!d.querySelector('#backq'), 'the back pill removes itself once used');

  // --- written answers save while typing, without a blur ---
  const qa3 = d.querySelector('#bq3 textarea.qans');
  qa3.value = 'typed but never blurred';
  qa3.dispatchEvent(new w.Event('input'));
  await wait(900);
  const stT = JSON.parse(w.localStorage.getItem(KEY));
  check(stT.book.ans.ch01['3'] === 'typed but never blurred', 'answer saved after typing stops, no blur needed');
  check(d.querySelector('#bq3 .qsaved').textContent === 'Saved', 'Saved label confirms the answer');

  // --- chapter jump row, written count, path revisit count ---
  check(['Questions', 'Exercises', 'Try it'].every(t => [...d.querySelectorAll('.jumprow button')].some(b => b.textContent === t)), 'chapter has Questions / Exercises / Try it jump buttons');
  check(!!d.querySelector('#bqs') && !!d.querySelector('#bxs') && !!d.querySelector('#btry'), 'jump targets exist');
  check(/\d+ written/.test(d.querySelector('#bqs .row').textContent), 'questions header counts written answers');
  clickIn(d, 'All chapters');
  const step1 = [...d.querySelectorAll('.step')][0].textContent;
  check(step1.includes('1 to revisit'), 'chapter path shows how many questions to revisit');
  clickIn(d, 'BOOK');

  // --- ledger lists the missed question with a link to its section ---
  clickIn(d, 'LEDGER');
  const revisit = [...d.querySelectorAll('.card')].find(c => c.textContent.includes('Questions to revisit'));
  check(!!revisit && revisit.textContent.includes('Chapter 1 · Question 3'), 'ledger lists the missed question');
  [...revisit.querySelectorAll('button')].find(b => b.textContent.startsWith('Reread')).click();
  await wait(150);
  check(!!d.querySelector('#bookcard') && d.querySelector('#backq') && d.querySelector('#backq').textContent === 'Back to question 3', 'ledger link opens the chapter with a way back to the question');

  // --- reload: resume ---
  const dom2 = makeDom(w.localStorage.getItem(KEY));
  const w2 = dom2.window, d2 = w2.document;
  await wait(250);
  const t2 = d2.querySelector('#app').textContent;
  check(t2.includes('pick up where you left off'), 'continue card shown on practice view after reload');
  check(t2.includes('Chapter 1: Python Basics'), 'continue card names the chapter');
  check(t2.includes('1 / 7 sections read'), 'continue card shows saved progress');
  check(t2.includes('XP') || t2.includes('L1'), 'gamified stats bar renders');
  clickIn(d2, 'Continue reading');
  await wait(80);
  check(!!d2.querySelector('#bookcard'), 'continue button reopens the chapter');
  check(!!d2.querySelector('#bookcard mark.hl'), 'book highlight restored after reload');
  const list2 = d2.querySelector('#app').textContent;
  check(list2.includes('Read ✓'), 'read state restored after reload');
  const qans2 = [...d2.querySelectorAll('#bookcard textarea.qans')];
  check(qans2.length === 10 && qans2[1].value.includes('one value'), 'written answer restored after reload');
  const gotB2 = [...d2.querySelectorAll('#bookcard button')].filter(b => b.textContent.includes('I had it'));
  check(gotB2.some(b => b.style.color.includes('--teal')), 'self-mark state restored after reload');

  // --- playground: present on practice view, and actually runs JS ---
  const dom5 = makeDom(null);
  const w5 = dom5.window, d5 = w5.document;
  await wait(250);
  check(d5.querySelector('#app').textContent.includes('Playground · Python'), 'playground card on the practice view');
  const jsTab = [...d5.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('JS'));
  jsTab.click();
  const box = d5.querySelector('textarea.runbox');
  check(!!box, 'JS playground has a code box');
  box.value = 'console.log([1,2,3].map(x => x * 2));';
  [...d5.querySelectorAll('button')].find(b => b.textContent === 'Run code').click();
  await wait(1100);
  check(d5.querySelector('#app').textContent.includes('[2,4,6]'), 'playground executes JS and shows real output');

  // --- every chapter in BOOK_ORDER: listed, opens, renders declared counts ---
  const dom3 = makeDom(null);
  const w3 = dom3.window, d3 = w3.document;
  const ORDER = JSON.parse(w3.eval('JSON.stringify(BOOKS.python.order)'));
  const META = JSON.parse(w3.eval(
    'JSON.stringify(Object.fromEntries(Object.entries(BOOKS.python.chapters()).map(' +
    '([id,c])=>[id,{n:c.n,t:c.title,s:c.sections.length,q:c.questions.length,x:c.exercises.length}])))'));
  check(ORDER.every(id => META[id]), `every BOOK_ORDER id has a loaded chapter file (${ORDER.length} wired)`);
  clickIn(d3, 'BOOK');
  for (let i = 0; i < ORDER.length; i++) {
    const m = META[ORDER[i]];
    const open = [...d3.querySelectorAll('.knob')];
    if (open.length !== ORDER.length) { check(false, `path shows ${open.length} chapters, want ${ORDER.length}`); break; }
    open[i].click();
    const card = d3.querySelector('#bookcard');
    const secs = card ? card.querySelectorAll('[id^="bsec"]').length : 0;
    const revs = card ? [...card.querySelectorAll('button')].filter(b => b.textContent.includes('Reveal answer')).length : 0;
    const exs = card ? [...card.querySelectorAll('button')].filter(b => b.textContent.includes('Start exercise')).length : 0;
    const looks = card ? card.querySelectorAll('.qlook button').length : 0;
    check(!!card && card.textContent.includes(m.t) && secs === m.s && revs === m.q && exs === m.x && looks === m.q,
      `ch${m.n} "${m.t}": ${secs}/${m.s} sections, ${revs}/${m.q} questions, ${exs}/${m.x} exercises, ${looks}/${m.q} Missed-it pointers`);
    clickIn(d3, 'All chapters');
  }

  // --- the R book gets the same treatment: listed, opens, renders declared counts ---
  const dom4 = makeDom(null);
  const w4 = dom4.window, d4 = w4.document;
  w4.eval('S.lang="r"; view="book"; render()');
  const RORDER = JSON.parse(w4.eval('JSON.stringify(BOOKS.r.order)'));
  const RMETA = JSON.parse(w4.eval(
    'JSON.stringify(Object.fromEntries(Object.entries(BOOKS.r.chapters()).map(' +
    '([id,c])=>[id,{n:c.n,t:c.title,s:c.sections.length,q:c.questions.length,x:c.exercises.length}])))'));
  check(RORDER.length > 0 && RORDER.every(id => RMETA[id]), `every R BOOK_ORDER id has a loaded chapter file (${RORDER.length} wired)`);
  check(d4.querySelector('#app').textContent.includes('R for Data Science'), 'R tab shows the R book');
  for (let i = 0; i < RORDER.length; i++) {
    const m = RMETA[RORDER[i]];
    const open = [...d4.querySelectorAll('.knob')];
    if (open.length !== RORDER.length) { check(false, `R path shows ${open.length} chapters, want ${RORDER.length}`); break; }
    open[i].click();
    const card = d4.querySelector('#bookcard');
    const secs = card ? card.querySelectorAll('[id^="bsec"]').length : 0;
    const revs = card ? [...card.querySelectorAll('button')].filter(b => b.textContent.includes('Reveal answer')).length : 0;
    const exs = card ? [...card.querySelectorAll('button')].filter(b => b.textContent.includes('Start exercise')).length : 0;
    const looks = card ? card.querySelectorAll('.qlook button').length : 0;
    check(!!card && card.textContent.includes(m.t) && secs === m.s && revs === m.q && exs === m.x && looks === m.q,
      `R ch${m.n} "${m.t}": ${secs}/${m.s} sections, ${revs}/${m.q} questions, ${exs}/${m.x} exercises, ${looks}/${m.q} Missed-it pointers`);
    clickIn(d4, 'All chapters');
  }

  // --- second chapter deep flow: exercise opens, queue tags, drain credits ---
  knob(d3, 2);
  const ex3btns = [...d3.querySelectorAll('#bookcard button')].filter(b => b.textContent.includes('Start exercise'));
  ex3btns[0].click();
  await wait(20);
  check(d3.querySelector('#app').textContent.includes('Book exercise · Chapter 2 · conditionals'), 'ch02 exercise opens labeled with chapter and concept');
  w3.loadPyodide = () => Promise.reject(new Error('blocked'));
  d3.querySelector('#code').value = 'a = 17\nb = 20\nprint(a > b)\nprint(a != b)\nprint(a + 3 == b)';
  clickIn(d3, 'Run and grade');
  await wait(300);
  const st6 = JSON.parse(w3.localStorage.getItem(KEY));
  check(st6.queue.length === 1 && st6.queue[0].book === 'ch02', 'ch02 offline submission queued with its book tag');
  w3.eval('runPython = async (code) => ({ok: true, output: "False\\nTrue\\nTrue"})');
  clickIn(d3, 'Grade queued');
  await wait(200);
  const st7 = JSON.parse(w3.localStorage.getItem(KEY));
  check(st7.book.ex.ch02 && st7.book.ex.ch02.includes('Three questions, three answers'), 'drained pass credits the ch02 exercise');
  // --- search both books, and re-ask a missed question in the ledger ---
  {
    const ds = makeDom(null); await wait(80);
    const w = ds.window, d = w.document;
    const hits = w.eval('searchBooks("enumerate")');
    check(hits.length > 0 && hits.every(h => /enumerate/i.test(h.text)), 'search finds "enumerate" in the Python book');
    check(w.eval('searchBooks("tibble")').some(h => h.lang === 'r'), 'search reaches the R book too');
    check(w.eval('searchBooks("e")').length === 0, 'one letter returns nothing');
    const top = (q, l) => w.eval(`S.lang=${JSON.stringify(l || 'python')}; (h=>h?(h.lesson?"lesson ":h.chId+" ")+h.where:"none")(searchBooks(${JSON.stringify(q)})[0])`);
    const want = [['while', 'ch03 The while statement'], ['list comprehension', 'lesson list comprehensions'], ['read a file', 'ch10 Reading files: open, read, close'], ['for loop', 'ch03 for loops and the range() function'],
      ['for loop', 'r27 for loops', 'r'], ['join', 'ch08 Joining and splitting'], ['join', 'lesson joins', 'r'], ['loop through a dictionary', 'ch07 Looping: keys(), values(), and items()'], ['closures', 'lesson closures']];
    const off = want.filter(([q, t, l]) => top(q, l) !== t).map(([q, , l]) => `${q}: ${top(q, l)}`);
    check(!off.length, 'the best match comes first' + (off.length ? ' ' + off.join('; ') : ''));
    w.eval('S.lang="python"; view="book"; bookCh=null; bookQuery="closures"; render()');
    [...d.querySelectorAll('button')].find(b => /Lesson · JavaScript/.test(b.textContent)).click();
    check(w.eval('S.lang') === 'javascript' && /closures/.test(d.querySelector('#lessoncard h2').textContent), 'a lesson opens from the search, in its own language');
    w.eval('S.lang="python"; bookQuery=""; lesson=null;');
    w.eval('markQuiz("ch03",0,false); view="ledger"; render();');
    const rv = [...d.querySelectorAll('.card')].find(c => /Questions to revisit/.test(c.textContent));
    const got = [...rv.querySelectorAll('button')].find(b => b.textContent === 'I have it now');
    check(!!got, 'a missed question can be answered from the ledger');
    got.click();
    check(w.eval('quizState("ch03",0)') === true, '"I have it now" clears it');
  }
  // --- one tap runs a book example in Try it ---
  {
    const dr = makeDom(null); await wait(80);
    const w = dr.window, d = w.document;
    w.eval('openBook("ch03",0)');
    const runs = [...d.querySelectorAll('#bookcard button')].filter(b => /Run in Try it/.test(b.textContent));
    check(runs.length > 0, 'chapter 3 code blocks have Run in Try it buttons');
    const firstPre = runs[0].previousElementSibling.textContent;
    w.eval('document.querySelector("#btry button").click = function(){}');
    runs[0].click();
    check(d.querySelector('#btry textarea.runbox').value === firstPre, 'the button loads that block into Try it');
    const box = d.querySelector('#btry textarea.runbox'), echo = d.querySelector('#btry input.echo');
    check(echo.checked === false, 'a plain example runs in the normal mode');
    const ctx = w.eval('JSON.stringify(exampleContext(chapterById("ch03"),5,1))');
    check(JSON.parse(ctx).before.length > 3, 'an example brings the chapter\'s earlier examples with it');
    w.eval('openBook("ch01",0)');
    const tr = [...d.querySelectorAll('#bookcard pre')].find(x => x.textContent.startsWith('>>>'));
    w.eval('document.querySelector("#btry button").click = function(){}');
    tr.nextElementSibling.click();
    const b1 = d.querySelector('#btry textarea.runbox');
    check(/Run in Try it/.test(tr.nextElementSibling.textContent) && b1.value.length > 0 && !b1.value.includes('>>>') && !b1.value.includes('\n14\n'), 'a >>> transcript loads as its typed lines only');
    check(d.querySelector('#btry input.echo').checked, 'and switches on prompt mode');
    const shown = [...d.querySelectorAll('#bookcard pre')].find(x => x.textContent.startsWith('Hello, world!'));
    check(shown && !/Run in Try it/.test(shown.nextElementSibling ? shown.nextElementSibling.textContent : ''), 'a sample run is not offered as code');
    w.eval('openBook("ch13",0)');
    check(![...d.querySelectorAll('#bookcard button')].some(b => /Run in Try it/.test(b.textContent)), 'desktop-only chapter 13 has none');
  }

  // --- actions inside a chapter leave the rest of the page as it was ---
  // Each of these once redrew the whole chapter, which closed revealed
  // answers and emptied boxes. Check after every step.
  {
    const dk = makeDom(null); await wait(80);
    const w = dk.window, d = w.document;
    w.eval('openBook("ch03",0)'); await wait(80);
    const card = d.querySelector('#bookcard');
    const btnIn = (host, t) => [...host.querySelectorAll('button')].find(b => b.textContent.includes(t));
    btnIn(d.querySelector('#bq2'), 'Reveal answer').click();
    const tryBox = d.querySelector('#btry textarea.runbox'); tryBox.value = 'print("scratch")'; tryBox.dispatchEvent(new w.Event('input'));
    const ansBox = d.querySelector('#bq4 .qans'); ansBox.value = 'half an answer'; ansBox.dispatchEvent(new w.Event('input'));
    const intact = (step) => check(d.querySelector('#bookcard') === card && !!btnIn(d.querySelector('#bq2'), 'Hide answer')
      && d.querySelector('#btry textarea.runbox').value === 'print("scratch")' && d.querySelector('#bq4 .qans').value === 'half an answer',
      step + ' leaves the revealed answer and typed text alone');
    const para = d.querySelector('#bsec0 p[data-hl]'), key = para.getAttribute('data-hl'), before = para.textContent;
    const pick = () => { const r = d.createRange(); setRange(r, para, 3, 20); const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r); };
    pick(); w.eval('applyHighlight()');
    check(!!para.querySelector('mark.hl') && para.textContent === before, 'a highlight is drawn in its own paragraph');
    intact('highlighting');
    const kept = w.eval('JSON.stringify(S.highlights)');
    para.querySelector('mark.hl').click();
    check(!para.querySelector('mark.hl') && !w.eval('S.highlights["' + key + '"]'), 'a tap removes the highlight');
    intact('removing a highlight');
    const undo = btnIn(d.querySelector('#toasts'), 'Undo');
    check(!!undo, 'removing a highlight offers Undo');
    undo.click();
    check(!!para.querySelector('mark.hl') && w.eval('JSON.stringify(S.highlights)') === kept, 'Undo puts the same highlight back');
    check(!btnIn(d.querySelector('#toasts'), 'Undo'), 'the Undo toast goes once used');
    intact('Undo');
    d.querySelector('#bread0').click(); intact('marking a section read');
    const got = btnIn(d.querySelector('#bq2'), 'I had it'), miss = btnIn(d.querySelector('#bq2'), 'Missed it');
    check(got.getAttribute('aria-pressed') === 'false' && miss.getAttribute('aria-pressed') === 'false', 'self-marks start unpressed');
    miss.click(); intact('self-marking');
    check(miss.textContent === '✓ Missed it' && miss.getAttribute('aria-pressed') === 'true' && got.getAttribute('aria-pressed') === 'false', 'the chosen self-mark has a tick and a pressed state');
    got.click();
    check(got.textContent === '✓ I had it' && miss.textContent === 'Missed it' && miss.getAttribute('aria-pressed') === 'false', 'changing the self-mark moves the tick');
    // your notes list
    w.eval('saveAns("ch05",1,"because it stops there"); view="book"; bookCh=null; render();');
    const notes = d.querySelector('#booknotes');
    check(!!notes && /1 highlight · \d written answers?/.test(notes.textContent), 'the book page counts highlights and answers');
    w.eval('var nd=document.querySelector("#booknotes"); nd.open=true; nd.dispatchEvent(new Event("toggle"))');
    const rows = [...d.querySelectorAll('#booknotes .noteitem')];
    check(rows.some(r => r.textContent.includes(before.slice(3, 20))) && rows.some(r => r.textContent.includes('because it stops there')), 'notes list shows the passage and the answer');
    rows.find(r => r.textContent.includes('because it stops there')).click();
    check(w.eval('bookCh') === 'ch05', 'a note opens its chapter');
    w.eval('S.lang="r"; view="book"; bookCh=null; render();');
    check(!d.querySelector('#booknotes'), 'a book with no notes shows no notes card');
    // the ledger list: whole question, your answer, and all of them
    w.eval('S.lang="python"; for(let i=0;i<10;i++) markQuiz("ch03",i,false); saveAns("ch03",0,"my first try"); view="ledger"; render();');
    const rv = [...d.querySelectorAll('.card')].find(c => /Questions to revisit/.test(c.textContent));
    const q0 = w.eval('chapterById("ch03").questions[0].q');
    check(rv.textContent.includes(q0) && !rv.textContent.includes(q0 + '…'), 'the whole question shows');
    check(/Your answer/.test(rv.textContent) && rv.textContent.includes('my first try'), 'your earlier answer sits with the book answer');
    const nRows = () => rv.querySelectorAll('.quest').length;
    check(nRows() === 3, 'three show at first');
    btnIn(rv, 'Show all 10').click();
    check(nRows() === 10 && !btnIn(rv, 'Show all'), '"Show all" adds the rest');
  }


  // --- a missed drill and a lesson name the book section that teaches it ---
  {
    const d31 = makeDom(null); await wait(60);
    const w = d31.window, d = w.document;
    const gaps = w.eval(`["python","r"].flatMap(l=>LADDER[l].filter(c=>!bookSpot(l,c)).map(c=>l+" "+c))`);
    check(JSON.stringify([...gaps]) === JSON.stringify(['python list comprehensions', 'python classes', 'python iterators & generators']), 'every concept the books teach has a section: missing ' + [...gaps].join(', '));
    check(w.eval(`Object.entries(BOOK_SPOTS).every(([l,m])=>Object.keys(m).every(c=>LADDER[l].includes(c)))`), 'no section is listed for a concept that does not exist');
    w.eval(`S.lang="r"; view="practice"; task=Object.assign(clone(BANK.r.find(t=>t.c==="joins")),{_lang:"r"}); exec={ok:true,output:"no"}; grade=gradeIt("r","x",exec,task); render();`);
    const b = [...d.querySelectorAll('#gradecard button')].find(x => /^Read Chapter 19: Mutating joins/.test(x.textContent));
    b.click(); await wait(200);
    check(w.eval('bookCh') === 'r19' && d.activeElement.closest('#bsec2'), 'the button opens that section');
    d.querySelector('#backq').click();
    check(w.eval('view') === 'practice' && w.eval('task.c') === 'joins' && d.querySelector('#gradecard'), 'and the pill returns to the exercise and its grade');
    w.eval('openLessonFor("joins")');
    check([...d.querySelectorAll('#lessoncard button')].some(x => /^Read Chapter 19/.test(x.textContent)), 'the lesson links to the same section');
  }

  // --- the books' own code passes the style notes the app gives the learner ---
  {
    const d30 = makeDom(null); await wait(60);
    const flagged = d30.window.eval(`(() => { const out = []; for (const id of BOOKS.python.order) { const ch = chapterById(id);
      ch.sections.forEach((s, si) => s.body.forEach(([k, v], bi) => { if (k !== 'code') return;
        const f = lint('python', isTranscript(v) ? typedLines(v) : v); if (f.length) out.push(id + ' ' + si + ' ' + bi + ': ' + f[0].m); })); }
      return out; })()`);
    check(!flagged.length, 'no Python book example draws a style note' + (flagged.length ? ': ' + flagged.join(' | ') : ''));
  }


  console.log(fails === 0 ? '\nSMOKE3: ALL PASS' : `\nSMOKE3: ${fails} FAILURE(S)`);
  process.exit(fails === 0 ? 0 : 1);
 } catch (e) { console.log('SMOKE3 ERROR:', e.stack || e.message); process.exit(2); }
}, 500);
