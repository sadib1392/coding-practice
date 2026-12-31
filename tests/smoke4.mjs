// Gamification: XP, levels, hearts, quests, badges, streak, persistence.
// Mechanics that hand out rewards must also be able to withhold them, so the
// negative cases (wrong answer earns nothing, hearts run out, repeat pass is
// worth less) are checked as carefully as the positive ones.
import { JSDOM } from 'jsdom';
import fs from 'fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bookDir = new URL('../book/', import.meta.url);
const chapterSrc = fs.readdirSync(bookDir).filter(f => /^(ch|r)\d+\.js$/.test(f)).sort()
  .map(f => fs.readFileSync(new URL(f, bookDir), 'utf8'));
const KEY = 'practicelog.offline.v1';

function makeDom(seedJSON, before) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true,
    url: 'https://sadib1392.github.io/coding-practice/',
    beforeParse(win) {
      if (before) before(win);
      win.scrollTo = () => {};
      if (seedJSON) { try { win.localStorage.setItem(KEY, seedJSON); } catch (e) {} }
      chapterSrc.forEach(src => { try { win.eval(src); } catch (e) {} });
    },
  });
  const w = dom.window;
  if (!w.matchMedia) w.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
  w.Range.prototype.getBoundingClientRect = () => ({ width:40, height:16, left:10, right:50, top:30, bottom:46, x:10, y:30 });
  return dom;
}
let fails = 0;
const check = (c, m) => { if (!c) { console.log('  FAIL:', m); fails++; } else console.log('  ok:', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
// Waits for a condition, up to 10 s, so a busy machine does not fail a check.
const until = async (f) => { for (let i = 0; i < 400 && !f(); i++) await wait(25); };
// Read live state (and flush it to storage) — a fresh session has not persisted
// anything yet, so reading localStorage alone would come back null.
const state = w => JSON.parse(w.eval('persist(); JSON.stringify(S)'));

setTimeout(async () => {
 try {
  const dom = makeDom(null);
  const w = dom.window, d = w.document;
  await wait(60);

  // --- defaults ---
  let s = state(w);
  check(s.game && s.game.xp === 0, 'new state starts at 0 XP');
  check(s.game.hearts === 5 && s.game.goal === 50, 'hearts and daily goal seeded');
  check((s.game.quests.items || []).length === 3, 'three daily quests rolled');
  const q1 = JSON.stringify(s.game.quests.items.map(i => i.id));

  // quests must be stable across a reload on the same day, not reshuffled
  const domB = makeDom(w.eval('persist(); localStorage.getItem("' + KEY + '")'));
  await wait(60);
  check(JSON.stringify(state(domB.window).game.quests.items.map(i => i.id)) === q1, 'quests stay fixed for the day across reload');

  // --- XP for reading a section ---
  w.eval('S.lang="python"; view="book"; bookCh="ch01"; render();');
  const readBtn = [...d.querySelectorAll('#bookcard button')].find(b => b.textContent.includes('Mark section as read'));
  readBtn.click(); await wait(20);
  s = state(w);
  check(s.game.xp === 4, `reading a section awards XP.section (got ${s.game.xp})`);
  const readQuest = s.game.quests.items.find(i => i.id === 'read');
  check(!readQuest || readQuest.have === 1, 'read quest advanced when present');

  // re-marking the same section must NOT pay again
  [...d.querySelectorAll('#bookcard button')].find(b => b.textContent.includes('Read ✓')).click();
  await wait(20);
  check(state(w).game.xp === 4, 'marking an already-read section awards nothing');

  // --- passing an exercise: XP, combo, no heart lost ---
  w.eval('runPython = async () => ({ok:true, output:"20\\n30\\n256"});');
  w.eval('startBookExercise("ch01",0);');
  await wait(20);
  d.querySelector('#code').value = 'print(2 + 3 * 6)\nprint((2 + 3) * 6)\nprint(2 ** 8)';
  [...d.querySelectorAll('button')].find(b => b.textContent.includes('Run and grade')).click();
  await wait(300);
  s = state(w);
  check(s.game.xp === 4 + 12, `first pass awards XP.exercise (got ${s.game.xp})`);
  check(s.game.combo === 1, 'combo starts at 1');
  check(s.game.hearts === 5, 'a correct answer costs no heart');
  check(s.book.ex.ch01.includes('Order of operations'), 'exercise credited to the chapter');
  const exQuest = s.game.quests.items.find(i => i.id === 'ex');
  check(!exQuest || exQuest.have === 1, 'exercise quest advanced when present');
  check(!!s.game.badges.first, 'first-exercise badge unlocked');

  // --- repeat pass is worth less than the first ---
  const before = state(w).game.xp;
  w.eval('startBookExercise("ch01",0);');
  await wait(20);
  d.querySelector('#code').value = 'print(2 + 3 * 6)\nprint((2 + 3) * 6)\nprint(2 ** 8)';
  [...d.querySelectorAll('button')].find(b => b.textContent.includes('Run and grade')).click();
  await wait(300);
  s = state(w);
  const gained = s.game.xp - before;
  check(gained < 12 + 10, `repeating an exercise pays less than first time (gained ${gained})`);
  check(s.game.combo === 2, 'combo increments on a second correct answer');

  // --- wrong answer: no XP, combo reset, heart lost ---
  w.eval('runPython = async () => ({ok:true, output:"wrong"});');
  const xpBeforeWrong = state(w).game.xp;
  w.eval('startBookExercise("ch01",1);');
  await wait(20);
  d.querySelector('#code').value = 'print("wrong")';
  [...d.querySelectorAll('button')].find(b => b.textContent.includes('Run and grade')).click();
  await wait(300);
  s = state(w);
  check(s.game.xp === xpBeforeWrong, 'a wrong answer awards no XP');
  check(s.game.combo === 0, 'a wrong answer resets the combo');
  check(s.game.hearts === 4, `a wrong answer costs a heart (got ${s.game.hearts})`);

  // --- hearts run out and gate grading ---
  w.eval('S.game.hearts=0; persist();');
  w.eval('startBookExercise("ch01",1);');
  await wait(20);
  d.querySelector('#code').value = 'print("anything")';
  const xpAtZero = state(w).game.xp, sessionsAtZero = state(w).sessions.length;
  [...d.querySelectorAll('button')].find(b => b.textContent.includes('Run and grade')).click();
  await wait(200);
  check(d.querySelector('#app').textContent.includes('Out of hearts'), 'zero hearts blocks grading with a message');
  check(state(w).sessions.length === sessionsAtZero, 'blocked submission is not logged');
  check(state(w).game.xp === xpAtZero, 'blocked submission awards no XP');

  // --- hearts off means never blocked ---
  w.eval('S.game.opts.hearts=false; S.game.hearts=0; persist(); runPython = async () => ({ok:true, output:"AliceBob\\nspamspamspam\\n8"});');
  w.eval('startBookExercise("ch01",1);');
  await wait(20);
  d.querySelector('#code').value = "print('Alice' + 'Bob')\nprint('spam' * 3)\nprint(len('automate'))";
  [...d.querySelectorAll('button')].find(b => b.textContent.includes('Run and grade')).click();
  await wait(300);
  check(!d.querySelector('#app').textContent.includes('Out of hearts'), 'hearts off removes the gate');
  check(state(w).book.ex.ch01.includes('Join and repeat'), 'exercise still credited with hearts off');

  // --- levels ---
  w.eval('S.game.xp=0; persist();');
  check(w.eval('levelInfo(0).level') === 1, 'level 1 at 0 XP');
  check(w.eval('levelInfo(99).level') === 1, 'still level 1 just under the threshold');
  check(w.eval('levelInfo(100).level') === 2, 'level 2 at 100 XP');
  check(w.eval('levelInfo(250).level') === 3, 'level 3 at 250 XP (curve widens)');

  // --- daily rollover clears today's XP but keeps the total ---
  w.eval('S.game.xp=500; S.game.todayXp=120; S.game.day="2000-01-01"; persist(); ensureGame(); persist();');
  s = state(w);
  check(s.game.todayXp === 0 && s.game.xp === 500, 'new day resets todayXp and keeps total XP');
  { const n = new Date(); const local = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    check(s.game.day === local, 'day stamp is the local calendar date, not UTC'); }

  // --- chapter completion celebration ---
  const dom2 = makeDom(null);
  const w2 = dom2.window, d2 = w2.document;
  await wait(60);
  w2.eval(`ensureBook();
    const ch=BOOKS.python.chapters().ch01;
    S.book.read.ch01={}; for(let i=0;i<ch.sections.length;i++) S.book.read.ch01[i]=true;
    S.book.ex.ch01=ch.exercises.slice(1).map(e=>e.t);
    persist();
    runPython = async () => ({ok:true, output:"20\\n30\\n256"});
    startBookExercise("ch01",0);`);
  await wait(20);
  d2.querySelector('#code').value = 'print(2 + 3 * 6)\nprint((2 + 3) * 6)\nprint(2 ** 8)';
  [...d2.querySelectorAll('button')].find(b => b.textContent.includes('Run and grade')).click();
  await wait(300);
  check(!!d2.querySelector('#party'), 'finishing a chapter shows the celebration');
  check(d2.querySelector('#party').textContent.includes('Chapter complete'), 'celebration names the achievement');
  check(!!state(w2).game.badges.chapter, 'chapter badge unlocked');
  const partyXp = state(w2).game.xp;
  check(partyXp >= 40, `chapter bonus awarded (xp ${partyXp})`);
  [...d2.querySelectorAll('#party button')].find(b => b.textContent.includes('Keep going')).click();
  await wait(20);
  check(!d2.querySelector('#party'), 'celebration dismisses');

  // --- theme ---
  const dom3 = makeDom(null);
  const w3 = dom3.window, d3 = w3.document;
  await wait(60);
  const root = d3.documentElement;
  const themeColor = () => (d3.querySelector('meta[name="theme-color"]') || {getAttribute(){return null}}).getAttribute('content');
  check(state(w3).theme === 'light', 'default theme is light, not the device preference');
  check(!root.hasAttribute('data-theme'), 'light theme sets no data-theme attribute');

  w3.eval('setTheme("dark")');
  await wait(20);
  check(root.getAttribute('data-theme') === 'dark', 'choosing dark sets data-theme="dark"');
  check(state(w3).theme === 'dark', 'theme choice persisted');
  check(themeColor() === '#15181A', `theme-color meta follows the theme (got ${themeColor()})`);

  w3.eval('setTheme("light")');
  await wait(20);
  check(!root.hasAttribute('data-theme'), 'switching back to light clears the attribute');
  check(themeColor() === '#FBFAF8', 'theme-color meta restored');

  // The whole point of the original light-only pinning: a device that prefers
  // dark must not flip the app on its own. Only the "system" choice may.
  const darkDevice = () => { w3.matchMedia = q => ({ matches: /prefers-color-scheme:\s*dark/.test(q), media: q, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} }); };
  darkDevice();
  w3.eval('applyTheme()');
  check(!root.hasAttribute('data-theme'), 'a dark-preferring device does NOT darken the app on the light setting');
  // The head script sets the saved theme before the chapters load. Run alone,
  // so applyTheme() cannot be what did it, and it must never write.
  {
    const head = html.match(/<\/style>\s*<script>([\s\S]*?)<\/script>\s*<\/head>/)[1];
    const boot = (saved, prefersDark) => {
      const attrs = {}, dev = () => ({ matches: prefersDark });
      new Function('localStorage', 'document', 'window', 'matchMedia', head)({ getItem: () => saved }, { documentElement: { setAttribute: (k, v) => { attrs[k] = v; } } }, { matchMedia: dev }, dev);
      return attrs['data-theme'] || 'light';
    };
    const got = [boot('{"theme":"dark"}', false), boot('{"theme":"system"}', true), boot('{"theme":"system"}', false), boot('{"theme":"light"}', true), boot(null, true), boot('not json', true)].join(' ');
    check(got === 'dark dark light light light light', 'the saved theme is set before the first paint, light otherwise: ' + got);
    check(!/setItem|removeItem/.test(head), 'the head script reads storage and never writes it');
    check(html.includes('id="booting"') && !d3.getElementById('booting'), 'the loading line is in the page and the first render replaces it');
  }
  w3.eval('S.theme="system"; applyTheme();');
  check(root.getAttribute('data-theme') === 'dark', 'the system setting does follow a dark device');
  w3.matchMedia = q => ({ matches: false, media: q, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} });
  w3.eval('applyTheme()');
  check(!root.hasAttribute('data-theme'), 'the system setting follows a light device too');
  // No matchMedia at all must not throw and must resolve light.
  const savedMM = w3.matchMedia; w3.matchMedia = undefined;
  let threw = false;
  try { w3.eval('S.theme="system"; applyTheme();'); } catch (e) { threw = true; }
  check(!threw && !root.hasAttribute('data-theme'), 'system setting degrades to light when matchMedia is missing');
  w3.matchMedia = savedMM;

  // Theme survives a reload.
  w3.eval('setTheme("dark")');
  const dom4 = makeDom(w3.eval('persist(); localStorage.getItem("' + KEY + '")'));
  await wait(60);
  check(dom4.window.document.documentElement.getAttribute('data-theme') === 'dark', 'dark theme restored on reload');


  // --- local day boundary, streaks, XP path, hearts, repeat runs (2026-12-12) ---
  {
    const d5 = makeDom(null); await wait(60);
    const w5 = d5.window, d = w5.document;
    const T = w5.eval('today()');
    const tomorrow = w5.eval('(()=>{const n=new Date();return ymd(new Date(n.getFullYear(),n.getMonth(),n.getDate()+1));})()');
    // A UTC-era key one day ahead folds back into today, losing nothing.
    w5.eval(`S.game.day="${tomorrow}"; S.game.todayXp=30; S.game.hist={"${tomorrow}":30,"${T}":5}; S.streak={count:4,last:"${tomorrow}"}; ensureGame();`);
    let s5 = state(w5);
    check(s5.game.todayXp === 30 && s5.game.hist[T] === 35 && !s5.game.hist[tomorrow], 'a future (UTC) day key folds into today without losing XP');
    check(s5.streak.last === T && s5.streak.count === 4, 'the switch to local days keeps the streak');
    // A lapsed streak reads 0; the best streak comes from session dates.
    w5.eval(`S.streak={count:6,last:"2000-01-10"}; S.sessions=[{date:"2000-01-01"},{date:"2000-01-02"},{date:"2000-01-03"},{date:"2000-01-05"}];`);
    check(w5.eval('liveStreak()') === 0, 'a streak with no practice yesterday or today shows 0');
    check(w5.eval('bestStreak()') === 3, 'best streak is the longest run of session days (3)');
    // Quest XP lands in the weekly chart.
    w5.eval(`S.game.xp=0; S.game.todayXp=0; S.game.hist={}; S.game.goal=100; S.game.lastGoalDay=null; S.game.quests={day:"${T}",items:[{id:"ex",label:"Pass 1",need:1,have:0,done:false}]}; bumpQuest("ex",1);`);
    s5 = state(w5);
    check(s5.game.xp === 20 && s5.game.hist[T] === 20, 'quest XP is counted in the weekly chart');
    // The daily-goal bonus that crosses a level boundary still toasts the level.
    w5.eval(`fx=[]; S.game.xp=90; S.game.todayXp=0; S.game.goal=5; S.game.lastGoalDay=null; S.game.quests.items=[]; levelSeen=null; awardXP(5);`);
    check(w5.eval('S.game.xp') === 110 && w5.eval('fx.some(t=>/Level 2/.test(t.text))'), 'a level reached through the goal bonus is announced');
    // Mermaid never runs, so its grade never costs a heart.
    w5.eval('loadMermaid = async () => { throw new Error("no download in this test"); }');
    w5.eval(`S.game.opts.hearts=true; S.game.hearts=5; S.lang="mermaid"; Math.random=()=>0; newTask();`);
    d.querySelector('#code').value = 'flowchart TD\n  A --> B';
    await w5.eval('submit()');
    check(w5.eval('S.game.hearts') === 5, 'a Mermaid grade costs no heart');
    // Re-running code that already passed pays nothing the second time.
    w5.eval(`S.lang="javascript"; Math.random=()=>0; newTask();`);
    const code = "let a = 1, b = 2;\n[a, b] = [b, a];\nconsole.log(a, b);";
    d.querySelector('#code').value = code;
    await w5.eval('submit()'); await wait(900);
    const xp1 = w5.eval('S.game.xp'), n1 = w5.eval('S.sessions.length');
    check(w5.eval('grade&&grade.mastered') === true, 'JS drill passes');
    await w5.eval('submit()'); await wait(900);
    check(w5.eval('S.game.xp') === xp1 && w5.eval('S.sessions.length') === n1, 'running the same passing code again pays no XP and logs no session');
    // The draft belongs to its exercise and survives a reload.
    w5.eval('saveDraft("// half done"); persist();');
    const d6 = makeDom(w5.eval('persist(); localStorage.getItem("' + KEY + '")')); await wait(80);
    const c6 = d6.window.document.querySelector('#code');
    check(!!c6 && c6.value === '// half done', 'the unsubmitted draft and its exercise come back after a reload');
    d6.window.eval('Math.random=()=>0.99; newTask();');
    const c7 = d6.window.document.querySelector('#code');
    check(d6.window.eval('task.t') === w5.eval('task.t') || c7.value === '', 'a different exercise opens with an empty code box');
  }

  // --- connection changes keep the field you are typing in ---
  {
    const d8 = makeDom(null); await wait(60);
    const w8 = d8.window, d = w8.document;
    w8.eval('S.lang="python"; Math.random=()=>0; newTask();');
    const ta = d.querySelector('#code'); ta.focus(); ta.value = 'abc';
    w8.dispatchEvent(new w8.Event('offline'));
    check(d.activeElement === ta && d.querySelector('#code') === ta, 'going offline does not rebuild the focused code box');
    check(d.querySelector('#toasts') === null || d.querySelector('#toasts').getAttribute('aria-live') === 'polite', 'toasts are a polite live region');
    w8.eval('toast("info","x"); drawToasts();');
    check(d.querySelector('#toasts').getAttribute('aria-live') === 'polite', 'toast host announces to screen readers');
  }

  // --- drills batch 2: language lock, run lock, review, hearts toggle, JS fmt ---
  {
    const d9 = makeDom(null); await wait(60);
    const w9 = d9.window, d = w9.document;
    w9.eval('S.lang="javascript"; Math.random=()=>0; newTask();');
    w9.eval('openBook("r01"); view="practice"; render();');
    check(!d.querySelector('#taskcard') && /still open/.test(d.querySelector('#app').textContent), 'a JS exercise is not shown under the R tab after a jump to the R book');
    const n0 = w9.eval('S.sessions.length');
    await w9.eval('submit()');
    check(w9.eval('S.sessions.length') === n0, 'it cannot be graded as R');
    w9.eval('S.lang="javascript"; render();');
    check(!!d.querySelector('#taskcard'), '"Back to it" view shows the exercise again under its own tab');
    // While a run is in flight, the tabs and Next exercise are disabled.
    w9.eval('busy="Running your code…"; render();');
    const tabs = [...d.querySelectorAll('nav .navgrp')[0].querySelectorAll('button')];
    check(tabs.every(b => b.disabled), 'language tabs are disabled during a run');
    const nx = [...d.querySelectorAll('button')].find(b => /different exercise/.test(b.textContent));
    check(nx && nx.disabled, 'the button that swaps the exercise is disabled during a run');
    w9.eval('busy=null; render();');
    // Review mode prefers shaky concepts and skips the last drill shown.
    w9.eval('S.solid.javascript=[...LADDER.javascript]; S.shaky.javascript=["arrays"]; Math.random=()=>0;');
    const t1 = w9.eval('pickTask()'), t2 = w9.eval('pickTask()');
    check(t1.c === 'arrays' && t1._review, 'review picks a shaky concept first');
    const nArr = w9.eval('BANK.javascript.filter(x=>x.c==="arrays").length');
    check(nArr < 2 || t1.t !== t2.t, 'review does not repeat the drill just shown');
    // Hearts: switching off and on again does not refill them.
    w9.eval('S.game.opts.hearts=true; S.game.hearts=1; S.game.heartTs=Date.now(); S.game.opts.hearts=false; ensureGame(); S.game.opts.hearts=true; ensureGame();');
    check(w9.eval('S.game.hearts') === 1, 'toggling hearts off and on keeps the count');
    // JS runner prints values the way a console does.
    const r = await w9.eval('runJS("console.log(undefined, NaN, [1,2])")');
    check(r.output === 'undefined NaN [1,2]', 'JS runner prints undefined and NaN (got ' + r.output + ')');
    check(w9.eval('explainError("python",{error:"  File \\"<exec>\\", line 1\\nKeyError: \'x\'"})[0]') === 'KeyError' && w9.eval('explainError("python",{error:"Boom"})') === null, 'known errors get a sentence, unknown ones do not');
  }

  // --- a crash says what broke, once, and does not score style ---
  {
    const dE = makeDom(null); await wait(60);
    const w = dE.window, d = w.document;
    w.eval(`runR=async()=>({ok:false,output:'[1] 1\\nError: ',error:'Error: ',detail:"Can't select columns that don't exist.\\nColumn zz doesn't exist."});
      S.lang='r'; view='practice'; task=Object.assign(clone(BANK.r.find(t=>(t.pkgs||[]).includes('dplyr'))),{_lang:'r'}); render(); $('#code').value='select(mtcars, zz)';`);
    await w.eval('submit()'); await wait(120);
    const run = d.querySelector('#runcard').textContent, g = d.querySelector('#gradecard').textContent;
    check(/Unknown column/.test(run) && /Column zz doesn't exist/.test(run), 'an R error shows its full message and a plain sentence');
    check(d.activeElement.id === 'runcard', 'after a crash the page moves to what broke, not to the grade');
    check(!/readability|efficiency/i.test(g) && /Column zz/.test(g), 'code that crashed gets no style marks');
    const [h1, n1] = [w.eval('S.game.hearts'), w.eval('S.sessions.length')];
    await w.eval('submit()'); await wait(120);
    check(w.eval('S.game.hearts') === h1 && w.eval('S.sessions.length') === n1 && /cost nothing/.test(d.querySelector('.banner').textContent), 'running the same wrong code again costs no heart and logs nothing');
    check(d.querySelector('#taskcard').nextSibling.id === 'notice' && d.activeElement.id === 'notice', 'the notice sits right under the code, in view');
    w.eval('S.game.hearts=0; S.game.heartTs=Date.now()'); await w.eval('submit()'); await wait(120);
    check(/Out of hearts/.test(d.querySelector('#notice').textContent) && d.activeElement.id === 'notice', 'out of hearts is said where you are, not at the top of the page');
    w.eval(`S.game.hearts=${h1}`);
    d.querySelector('#code').value = 'select(mtcars, yy)'; await w.eval('submit()'); await wait(120);
    check(w.eval('S.game.hearts') === h1 - 1 && w.eval('S.sessions.length') === n1 + 1, 'different wrong code still counts');
    const bk = [...d.querySelectorAll('#runcard button')].find(b => b.textContent === 'Back to your code');
    bk.click(); check(d.activeElement.id === 'code', 'a run with no line to point at offers the way back to the editor');
    const play = d.querySelector('#playground'), box = play.querySelector('textarea');
    box.value = 'select(mtcars, zz)'; [...play.querySelectorAll('button')].find(b => b.textContent === 'Run code').click(); await wait(60);
    const out = play.querySelector('.runout').textContent;
    check(out === "[1] 1\nError: Can't select columns that don't exist.\nColumn zz doesn't exist.", 'the playground prints an R error once: ' + JSON.stringify(out));
    check(w.eval(`lineAt(9,'x')`) === null && w.eval(`lineAt(1,'x').src`) === 'x', 'a line number past the end of the code is ignored');
  }

  // --- style notes agree with the books ---
  {
    const d10 = makeDom(null); await wait(60);
    const w = d10.window;
    const notes = (lang, code) => w.eval(`lint(${JSON.stringify(lang)}, ${JSON.stringify(code)})`).map(x => x.m).join(' | ');
    check(!/say nothing/.test(notes('python', "f = open('a.txt')\nwb = 1\nprint(round(2.5, n=1))")), 'f, wb and keyword arguments are not called terse');
    check(!/say nothing/.test(notes('python', "ss = 1\nim = 2\nprint(ss + im)")) && /say nothing/.test(notes('python', "qq = 1\nprint(qq)")), 'ss and im, which the books use, pass; other short names still get the note');
    const long = 'shifts = [' + Array(9).fill("('early', 12, 40.5)").join(', ') + ']\nprint(shifts)', wide = 'print(' + Array(9).fill('first_total + second_total').join(' * ') + ')';
    check(!/A line runs/.test(notes('python', long)) && /A line runs/.test(notes('python', wide)), 'a long line of given data is not a style fault, a long expression is');
    check(!/A line runs/.test(notes('r', 'df <- data.frame(name = c("Ana", "Ana", "Bo", "Bo"), quarter = c("q1", "q2", "q1", "q2"), sales = c(3, 8, 5, 2))')), 'a data frame typed on one line passes');
    const named = w.eval(`gradeIt("python","r = 1\\nprint(r)",{ok:true,output:"1"},{b:"Make print(r) show 1.",o:"1",h:["","",""]}).scores.readability`);
    check(named === 4, 'a short name the brief uses is not called terse: ' + named);
    check(/say nothing/.test(notes('python', "qq = 3\nprint(qq)")), 'a meaningless two-letter name is still flagged');
    check(/range\(len/.test(notes('python', "xs = [1, 2]\nfor i in range(len(xs)):\n    print(xs[i])")), 'range(len) used only for xs[i] is flagged');
    check(!/range\(len/.test(notes('python', "xs = [1, 2]\nfor i in range(len(xs)):\n    print(i, xs[i])")), 'range(len) that uses the number is not flagged');
    check(!/<- for assignment/.test(notes('r', 'x <- 1\nfilter(df, bed == "north")\nmean(x, na.rm = TRUE)')), 'R named arguments and == are not read as = assignment');
    check(!/<- for assignment/.test(notes('r', 'mean(c(1, 2), na.rm = TRUE)\ntibble(\n  a = c(1, 2)\n)')), 'R named arguments on their own line inside a call are fine');
    check(/<- for assignment/.test(notes('r', 'total = 5\nprint(total)')), 'R top-level = assignment is flagged');
    check(!/vector/.test(notes('r', 'for (i in 1:3) print(i)')), 'a plain R for loop is not flagged');
    check(/vector/.test(notes('r', 'out <- c()\nfor (i in 1:3) out <- c(out, i)')), 'an R loop that grows a vector with c() is flagged');
  }

  // --- restore, kept solutions, today's clock, lesson read ---
  {
    const d11 = makeDom(null); await wait(60);
    const w = d11.window, d = w.document;
    const T = w.eval('today()');
    w.eval(`S.sessions=[{date:"${T}",lang:"python",mins:7,topic:"loops",score:5,verdict:"x"},{date:"2000-01-01",lang:"python",mins:50,topic:"loops",score:5,verdict:"x"}]; secs=0; loggedSecs=0;`);
    check(w.eval('todaySecs()') === 420, "today's clock counts only today's logged minutes (7)");
    // Lesson read pays once.
    w.eval('S.lang="python"; lesson=LADDER.python[0]; task=null; view="practice"; render();');
    const xp0 = w.eval('S.game.xp');
    const lb = () => [...d.querySelectorAll('#lessoncard button')].find(b => /lesson as read|Lesson read/.test(b.textContent));
    lb().click(); lb().click();
    check(w.eval('S.game.xp') - xp0 === 6 && w.eval('Object.keys(S.lessonsRead).length') === 1, 'marking a lesson read pays 6 XP once');
    // A passing solution is kept and shown on the task card.
    w.eval('S.lang="javascript"; Math.random=()=>0; newTask();');
    d.querySelector('#code').value = "let a = 1, b = 2;\n[a, b] = [b, a];\nconsole.log(a, b);";
    await w.eval('submit()'); await wait(900);
    w.eval('render()');
    check(/\[a, b\] = \[b, a\]/.test(w.eval('Object.values(S.solutions).join("")')) && /Your passing solution/.test(d.querySelector('#taskcard').textContent), 'the passing code is kept and shown');
    // Restore: a valid export replaces progress after confirming; junk does not.
    w.confirm = () => true;
    const good = JSON.stringify({ sessions: [{ date: '2001-01-01', lang: 'python', mins: 3, topic: 't', score: 5, verdict: 'v' }], streak: { count: 2, last: '2001-01-01' }, game: { xp: 777 } });
    w.eval(`importData(new File([${JSON.stringify(good)}], "p.json"))`); await until(() => w.eval('S.game.xp') === 777);
    check(w.eval('S.game.xp') === 777 && w.eval('S.sessions.length') === 1 && w.eval('Array.isArray(S.queue)'), 'a valid export restores and backfills missing fields');
    check(JSON.parse(w.localStorage.getItem(KEY)).game.xp === 777, 'the restore is saved');
    w.eval('importData(new File(["{not json"], "bad.json"))'); await until(() => /not a Practice Log export/.test(d.querySelector('#app').textContent));
    check(w.eval('S.game.xp') === 777 && /not a Practice Log export/.test(d.querySelector('#app').textContent), 'a bad file changes nothing and says so');
    w.confirm = () => false;
    w.eval(`importData(new File([${JSON.stringify(good.replace('777', '5'))}], "p.json"))`); await wait(150);
    check(w.eval('S.game.xp') === 777, 'declining the confirm changes nothing');
  }

  // --- screens have addresses; a reload returns to the same chapter ---
  {
    const d12 = makeDom(null); await wait(60);
    const w = d12.window;
    w.eval('openBook("ch05")');
    check(w.location.hash === '#book/ch05', 'opening a chapter sets #book/ch05');
    const d13 = makeDom(w.eval('persist(); localStorage.getItem("' + KEY + '")'));
    await wait(30);
    d13.window.history.replaceState(null, '', '#book/r02'); d13.window.eval('routing=true; readHash(); routing=false; render();');
    check(d13.window.eval('view') === 'book' && d13.window.eval('bookCh') === 'r02' && d13.window.eval('S.lang') === 'r', 'an address for an R chapter opens it under the R tab');
    check(d13.window.eval('getComputedStyle(document.querySelector("pre")||document.body).whiteSpace') !== 'pre-wrap', 'code blocks keep whole lines');
  }

  // --- JS runner names the line that threw ---
  {
    const d14 = makeDom(null); await wait(60);
    const r = await d14.window.eval('jsRunCore("const a = 1;\\nconst b = a.foo.bar;")');
    check(r.ok === false && r.line === 2, 'a JS error names line 2 (got ' + r.line + ')');
  }

  // --- highlights follow their words when a paragraph is edited ---
  {
    const d15 = makeDom(null); await wait(60);
    const w = d15.window;
    w.eval('S.highlights={k:[[4,9,"quick"]]};');
    const marks = (txt) => w.eval(`hlSpans("k", ${JSON.stringify(txt)})`).filter(n => n.nodeType).map(n => n.textContent);
    check(marks('The quick fox').join() === 'quick', 'a highlight draws on its words');
    check(marks('Now the quick fox').join() === 'quick', 'it follows the words after text is added before them');
    check(marks('The slow fox runs').length === 0, 'it is not drawn on other words once its text is gone');
    w.eval('S.highlights={k:[[4,9]]};');
    check(marks('The quick fox').join() === 'quick', 'older highlights without text keep their offsets');
  }

  // --- spaced review and the wall-clock timer ---
  {
    const d16 = makeDom(null); await wait(60);
    const w = d16.window;
    const T = w.eval('today()');
    w.eval(`S.lang="python"; S.solid.python=[LADDER.python[0]]; S.sessions=[{date:"2000-01-01",lang:"python",mins:1,topic:LADDER.python[0],score:5,verdict:"v"},{date:"${T}",lang:"python",mins:1,topic:"x",score:2,verdict:"v"},{date:"${T}",lang:"python",mins:1,topic:"x",score:2,verdict:"v"}];`);
    check(w.eval('staleConcepts("python")').length === 1, 'a concept passed long ago is due for review');
    const t = w.eval('pickTask()');
    check(t._review && t.c === w.eval('LADDER.python[0]'), 'the third drill of the day reviews it');
    w.eval('view="ledger"; render();');
    const lads = [...d16.window.document.querySelectorAll('.lad')].map(x => x.textContent);
    check(/due for review/.test(lads[0]) && !lads.slice(1).some(x => /due for review/.test(x)), 'the ledger ladder marks only the due concept');
    w.eval('secs=0; startTimer(); tickAt=Date.now()-5000; tick(); stopTimer();');
    check(w.eval('secs') >= 5, 'the clock counts elapsed wall time, not ticks');
  }

  // --- worked solution after two real failed runs ---
  {
    const d17 = makeDom(null); await wait(60);
    const w = d17.window, d = w.document;
    w.eval(fs.readFileSync(new URL('../drill_solutions.js', import.meta.url), 'utf8'));
    w.eval('S.lang="javascript"; Math.random=()=>0; newTask();');
    const solBtn = () => [...d.querySelectorAll('#gradecard button')].find(b => /worked solution/.test(b.textContent));
    d.querySelector('#code').value = 'console.log(1)'; await w.eval('submit()'); await wait(900);
    check(!solBtn(), 'no solution after one failed run');
    d.querySelector('#code').value = 'console.log(2)'; await w.eval('submit()'); await wait(900);
    check(!!solBtn(), 'a worked solution is offered after two real failed runs');
    solBtn().click();
    const sol = d.querySelector('#solbox pre').textContent;
    const xp0 = w.eval('S.game.xp'), solid0 = w.eval('(S.solid.javascript||[]).length');
    d.querySelector('#code').value = sol; await w.eval('submit()'); await wait(900);
    check(w.eval('grade.mastered') === true && w.eval('S.game.xp') === xp0 && w.eval('(S.solid.javascript||[]).length') === solid0, 'passing with the shown solution pays no XP and clears nothing');
    check(/after seeing the worked solution, so it earns no XP/.test(d.querySelector('#gradecard').textContent), 'and the grade card says why');
    // A pass of your own offers the solution to compare with, side by side.
    w.eval('newTask()'); const o = w.eval('task.o');
    d.querySelector('#code').value = 'console.log(' + JSON.stringify(o) + ')'; await w.eval('submit()'); await wait(900);
    const g = () => d.querySelector('#gradecard').textContent;
    check(/Output matches exactly/.test(g()) && !/4\/5|Correct output, verified/.test(g()), 'a clean pass is said once, with no unexplained 4/5');
    const typed = w.eval(`(()=>{ const bad=[]; const go=(t,lang)=>{ S.lang=lang; const ex=c=>({ok:true,output:t.o,code:c}), g={scores:{correctness:5}}, sol=workedSolution(t); if(t.o==null||!sol) return;
      if(typedAnswer(t,ex(sol),g)) bad.push("solution "+t.t); if(t.o.replace(/\\W/g,"").length>=8&&!sol.replace(/\\W/g,"").toLowerCase().includes(t.o.replace(/\\W/g,"").toLowerCase())&&!typedAnswer(t,ex("print("+JSON.stringify(t.o)+")"),g)) bad.push("missed "+t.t); };
      const was=S.lang; for(const l of ["python","javascript"]) BANK[l].forEach(t=>go({...t,_lang:l},l)); S.lang=was; return bad.join("; "); })()`);
    check(typed === '', 'a typed-out answer is pointed out, and a worked one never is ' + typed);
    const xp1 = w.eval('S.game.xp');
    check(!d.querySelector('#solbox') && /Compare with a worked/.test(solBtn().textContent), 'a pass offers a comparison and does not open it');
    solBtn().click();
    check(d.querySelectorAll('#solbox pre').length === 2 && w.eval('S.game.xp') === xp1, 'comparing shows both versions and changes no score');
    d.querySelector('#code').value = d.querySelectorAll('#solbox pre')[1].textContent; await w.eval('submit()'); await wait(900);
    check(w.eval('S.game.xp') === xp1, 'and pasting the solution back pays nothing');
  }

  // --- drills count toward the exercise badges, once each ---
  {
    const d18 = makeDom(null); await wait(60);
    const w = d18.window;
    w.eval('S.book.ex={}; S.solutions={"javascript||Swap":"x","javascript||Swap2":"y","python|ch01|Join":"z"}; S.game.badges={}; checkBadges();');
    check(w.eval('exercisesPassed()') === 2 && !!w.eval('S.game.badges.first'), 'passed drills count toward First blood, each once');
  }

  // --- reading a section counts toward the minutes quest ---
  {
    const d19 = makeDom(null); await wait(60);
    const w = d19.window, T = w.eval('today()');
    w.eval(`S.game.quests={day:"${T}",items:[{id:"mins",label:"m",need:100,have:0,done:false}]}; markRead("ch03",0);`);
    check(w.eval('S.game.quests.items[0].have') === w.eval('secMinutes(chapterById("ch03").sections[0])'), 'marking a section read adds its reading minutes to the quest');
    w.eval('markRead("ch03",0)');
    check(w.eval('S.game.quests.items[0].have') === w.eval('secMinutes(chapterById("ch03").sections[0])'), 'marking it again adds nothing');
  }

  // --- revealing a hint keeps the Playground's code ---
  {
    const d20 = makeDom(null); await wait(60);
    const w = d20.window, d = w.document;
    w.eval('S.lang="python"; Math.random=()=>0; newTask();');
    const boxes = () => [...d.querySelectorAll('textarea.runbox')];
    const play = boxes()[boxes().length - 1]; play.value = 'x = 41';
    [...d.querySelectorAll('#taskcard button')].find(b => /nudge/.test(b.textContent)).click();
    check(boxes()[boxes().length - 1].value === 'x = 41' && /HINT 1 OF 3/.test(d.querySelector('#taskcard').textContent), 'a hint shows without emptying the Playground');
  }

  // --- Playground and Try it keep their code through a full redraw ---
  {
    const d21 = makeDom(null); await wait(60);
    const w = d21.window, d = w.document;
    w.eval('S.lang="python"; view="practice"; render();');
    const boxes = () => [...d.querySelectorAll('textarea.runbox')];
    const play = boxes()[0]; play.value = 'y = 2'; play.dispatchEvent(new w.Event('input'));
    w.eval('openLessonFor(LADDER.python[0])');
    check(boxes()[0].value === 'y = 2', 'the Playground keeps its code when a lesson opens');
    w.eval('openBook("ch02",0)');
    const tb = d.querySelector('#btry textarea.runbox'); tb.value = 'z = 3'; tb.dispatchEvent(new w.Event('input'));
    w.eval('render()');
    check(d.querySelector('#btry textarea.runbox').value === 'z = 3', 'Try it keeps its code through a redraw');
  }

  // --- moving between screens: focus, back gesture, language switch ---
  {
    const d22 = makeDom(null); await wait(60);
    const w = d22.window, d = w.document;
    const tab = (t) => [...d.querySelectorAll('nav .tab')].find(b => b.textContent.startsWith(t));
    check(d.activeElement === d.body, 'opening the app does not move focus');
    tab('LEDGER').click();
    check(d.activeElement.id === 'screenhead' && d.activeElement.textContent === 'Ledger', 'a new screen moves focus to its heading');
    const goal = [...d.querySelectorAll('button')].find(b => /100 XP\/day/.test(b.textContent)); goal.focus(); goal.click();
    check(d.activeElement.id !== 'screenhead', 'a redraw of the same screen does not');
    tab('BOOK').click();
    check(d.activeElement.tagName === 'H2' && /Automate/.test(d.activeElement.textContent), 'the book page focuses its title');
    w.eval('openBook("ch03",4)'); await wait(90);
    check(d.activeElement.tagName === 'H3' && d.activeElement.closest('#bsec4'), 'opening a section focuses that section');
    let to = null; w.scrollTo = (x, y) => { to = y; };
    w.scrollY = 1234; w.eval('bookCh=null; render()');
    check(to === 0, 'a new screen starts at the top');
    w.history.back(); await until(() => w.eval('bookCh') === 'ch03');
    check(w.eval('bookCh') === 'ch03' && w.eval('scrollMem[navId].y') === 1234, 'going back reopens the chapter and still knows its place');
    tab('R').click();
    check(w.eval('bookCh') === null && w.location.hash === '#book', 'switching language leaves the other book\'s chapter');
  }

  // --- every field has a name, on every kind of screen ---
  {
    const d23 = makeDom(null); await wait(60);
    const w = d23.window, d = w.document;
    const unnamed = () => [...d.querySelectorAll('#app textarea, #app input, #app select')].filter(n => !(n.getAttribute('aria-label') || (n.closest('label') || {}).textContent || '').trim()).length;
    let bad = 0;
    for (const l of ['python', 'javascript', 'r', 'mermaid']) { w.eval(`S.lang="${l}"; view="practice"; newTask()`); bad += unnamed(); }
    for (const v of ['view="book"; bookCh=null', 'S.lang="python"; view="book"; bookCh="ch02"', 'view="ledger"']) { w.eval(v + '; render()'); bad += unnamed(); }
    check(bad === 0, `every text field and picker has an accessible name (${bad} without)`);
    w.eval('S.lang="python"; view="practice"; newTask()');
    check(d.querySelector('#code').getAttribute('aria-label') === 'Your Python for ' + w.eval('task.t'), 'the drill box names its language and exercise');
  }

  // --- a newer service worker is announced, never forced ---
  {
    let handlers = {};
    const dv = makeDom(null, (win) => {
      Object.defineProperty(win.navigator, 'serviceWorker', { configurable: true, value: {
        register: () => Promise.resolve({ update: () => Promise.resolve() }), controller: { postMessage() {} },
        addEventListener: (t, f) => { (handlers[t] = handlers[t] || []).push(f); } } });
    });
    await wait(60);
    const w = dv.window, d = w.document, n = +w.eval('APP_VERSION').match(/\d+/)[0];
    const say = (v) => handlers.message.forEach(f => f({ data: { type: 'runtime-status', shell: 'shell-v' + v, files: 0 } }));
    say(n); check(!d.querySelector('#newversion'), 'the same version says nothing');
    say(n - 1); check(!d.querySelector('#newversion'), 'an older worker says nothing');
    w.eval('S.lang="python"; newTask()');
    const box = d.querySelector('#code'); box.value = 'half typed'; box.focus();
    check(handlers.controllerchange.length === 1, 'a worker change is watched for');
    say(n + 1);
    check(/A new version is ready/.test((d.querySelector('#newversion') || {}).textContent || ''), 'a newer worker shows the notice');
    check(d.querySelector('#code') === box && box.value === 'half typed' && d.activeElement === box, 'the notice does not disturb typing');
    w.eval('view="ledger"; render()');
    check(!!d.querySelector('#newversion') && d.querySelector('#app').textContent.includes('App version ' + n), 'the notice stays, and the ledger shows the version');
  }

  // --- every graded item has a solution to show, and only after two fails ---
  {
    const d24 = makeDom(null); await wait(60);
    const w = d24.window, d = w.document;
    w.eval(fs.readFileSync(new URL('../drill_solutions.js', import.meta.url), 'utf8'));
    w.eval(fs.readFileSync(new URL('../book_solutions.js', import.meta.url), 'utf8'));
    const missing = w.eval(`(()=>{ const out=[]; for(const l in BANK) BANK[l].forEach(x=>{ if(!workedSolution({t:x.t,_lang:l})) out.push(l+"|"+x.t); });
      for(const l of ["python","r"]) for(const id of BOOKS[l].order) chapterById(id).exercises.forEach((x,i)=>{ if(!workedSolution(bookTask(id,i))) out.push(id+"|"+x.t); }); return JSON.stringify(out); })()`);
    check(missing === '[]', 'every drill and book exercise has a worked solution ' + (missing === '[]' ? '' : missing));
    const extra = w.eval('Object.keys(BOOK_SOLUTIONS).length');
    check(extra === 212 + w.eval('BANK.r.length+BANK.mermaid.length'), `and nothing extra is stored (${extra})`);
    w.eval('runPython = async () => ({ok:true,output:"wrong"}); startBookExercise("ch03",0);');
    const solBtn = () => [...d.querySelectorAll('#gradecard button')].find(b => /worked solution/.test(b.textContent));
    d.querySelector('#code').value = 'print(1)'; await w.eval('submit()');
    check(!solBtn(), 'a book exercise offers no solution after one failed run');
    d.querySelector('#code').value = 'print(2)'; await w.eval('submit()');
    check(!!solBtn(), 'and offers one after two');
    solBtn().click();
    check(d.querySelector('#solbox pre').textContent === w.eval('BOOK_SOLUTIONS["ch03|"+task.t]'), 'the solution shown is the verified one');
    w.eval('runPython = async () => ({ok:true,output:task.o});');
    const xp = w.eval('S.game.xp'); d.querySelector('#code').value = 'print(3)'; await w.eval('submit()');
    check(w.eval('S.game.xp') === xp && w.eval('bookExDone("ch03").length') === 0, 'a pass after viewing it pays nothing and does not count toward the chapter');
  }

  // --- review: book exercises join the pool, and the old answer stays hidden ---
  {
    const d25 = makeDom(null); await wait(60);
    const w = d25.window, d = w.document;
    const pool = (cs) => w.eval(`bookReviewPool("python",${JSON.stringify(cs)}).map(t=>t.book+"|"+t.t)`);
    check(pool(['loops']).length === 0, 'no book exercise comes up before its section is read');
    w.eval('ensureBook(); S.book.read.ch03={}; chapterById("ch03").sections.forEach((x,i)=>S.book.read.ch03[i]=true);');
    check(pool(['loops']).length > 0 && [...pool(['loops'])].every(k => k.startsWith('ch03|')), 'reading a chapter adds its exercises to review');
    w.eval('S.lang="python"; S.solid.python=[...LADDER.python]; S.shaky.python=["loops"]; const seenT=new Set(); for(let i=0;i<60;i++){ const t=pickTask(); seenT.add((t.book||"")+"|"+t.c+"|"+!!t._review); } window._seen=[...seenT];');
    check(w._seen.includes('ch03|loops|true') && w._seen.includes('|loops|true') && w._seen.length === 2, 'review draws on drills and book exercises of the shaky concept only');
    // the review drill you passed before
    w.eval('S.solutions={}; for(const x of [...BANK.python,...bookReviewPool("python",["loops"])]) S.solutions["python|"+(x.book||"")+"|"+x.t]="old_answer = 1"; newTask();');
    w.eval('S.draft={k:taskKey(task),lang:"python",book:task.book||null,t:task.t,code:"old_answer = 1"}; Math.random=()=>0; lastTaskT=null; newTask();');
    check(w.eval('task._review') === true && !/Your passing solution/.test(d.querySelector('#taskcard').textContent), 'a review drill hides your old answer');
    w.eval('S.draft={k:taskKey(task),lang:"python",book:task.book||null,t:task.t,code:"old_answer = 1"}; lastTaskT=null; newTask();');
    check(d.querySelector('#code').value === '', 'and does not open with it in the code box');
    w.eval('runPython = async () => ({ok:true,output:"nope"});');
    d.querySelector('#code').value = 'print(0)'; await w.eval('submit()');
    check(/Your passing solution/.test(d.querySelector('#taskcard').textContent), 'after the attempt is graded it shows');
    w.eval('S.solid.python=["loops"]; newTask("loops")');
    check(w.eval('task.c') === 'loops' && w.eval('task._review') === true, 'one concept can be reviewed on request');
    w.eval(fs.readFileSync(new URL('../drill_solutions.js', import.meta.url), 'utf8'));
    // "lang|title: message" for each worked solution its own style check marks down
    check(w.eval('Object.entries(BANK).flatMap(([l,xs])=>xs.flatMap(x=>lint(l,(DRILL_SOLUTIONS[l+"|"+x.t]||""),x.b).filter(f=>l!=="mermaid").map(f=>x.t+": "+f.m))).join("; ")') === '', 'no worked drill solution breaks the app\'s own style notes');
    check(w.eval('lint("javascript","if(a == b) f()").length===1 && lint("python","q = 1").length===1 && lint("python","q = 1","Given q = 1, print it").length===0'), 'style notes still fire, except on what the brief asks for');
    w.eval('S.solutions={}; const dr=BANK.python.filter(x=>x.c==="loops"); for(const x of dr.slice(1)) S.solutions["python||"+x.t]="x = 1"; S.solid.python=[]; window._left=dr[0].t;');
    check(w.eval('[...Array(30)].every(()=>{ lastTaskT=null; S.solid.python=LADDER.python.slice(0,3); return pickTask().t===_left; })'), 'a drill you have not passed comes before one you have');
    w.eval('S.solutions["python||"+_left]="x = 1"');
    check(w.eval('!!pickTask()'), 'and with every one passed they still come round again');
    w.eval('S.solid.python=[]; newTask("dicts")');
    check(w.eval('task.c') === 'dicts' && !w.eval('task._review'), 'an exercise asked for from a lesson is on that lesson');
  }

  // --- the practice screen opens on the thing to do ---
  {
    const d28 = makeDom(null); await wait(60);
    const w = d28.window, d = w.document;
    const order = () => [...d.querySelectorAll('#app > .card')].map(c => c.id || (c.querySelector('.lab') || {}).textContent);
    w.eval('S.lang="python"; S.book={...S.book,last:{ch:"ch03",sec:2}}; view="practice"; task=null; render()');
    check(order()[0] === 'Next milestone' && order()[1] === 'continue' && d.querySelector('button.primary').textContent === 'Give me an exercise', 'with nothing open, the exercise button comes first: ' + order().join(', '));
    w.eval('newTask()');
    check(order()[0] === 'taskcard' && order()[1] === 'Next milestone', 'an open exercise comes before everything else');
    check([...d.querySelectorAll('button.primary')].length === 1, 'and its own button is the only main one');
    w.eval('task=null; teach()');
    check(order()[0] === 'lessoncard', 'so does a lesson');
  }

  // --- code words in prose: set in the code font, text untouched ---
  {
    const d30 = makeDom(null); await wait(60);
    const w = d30.window, d = w.document;
    const words = (t) => { w._t = t; return [...w.eval('el("p",{},...codeSpans(_t))').querySelectorAll('code.ic')].map(x => x.textContent); };
    const same = (t, want) => { const got = words(t); check(JSON.stringify(got) === JSON.stringify(want), `code words in "${t}": ${got.join(' | ') || 'none'}`); };
    same("Call sort() or range(1, 5), then ' '.join(names).", ['sort()', 'range(1, 5)', "' '.join(names)"]);
    same('A for loop and a while loop, but a drink with statements for all.', ['for', 'while']);
    same('Use na.rm = TRUE with dplyr::filter(x > 1), not == NA.', ['na.rm = TRUE', 'dplyr::filter(x > 1)', '==', 'NA']);
    same("For pantry = ['rice', 'salt'], total = 0. Then y = 7.5, and a TypeError.", ["pantry = ['rice', 'salt']", 'total = 0', 'y = 7.5', 'TypeError']);
    same("sheet['B2'] = 30 runs; right = left + width = 2570 and /get?lat=52.6&lon=1.3 are left alone.", ["sheet['B2'] = 30"]);
    same('s[1:4] is row["qty"] or df$score. R prints [1] first; see df[1, ] and p$layers[[1]].', ['s[1:4]', 'row["qty"]', 'df$score', '[1]', 'df[1, ]', 'p$layers[[1]]']);
    same('The forms -=, *=, /= and %= work; total = total + 6 is n <- n * 2 in R, and a = a + b.c is left alone.', ['-=', '*=', '/=', '%=', 'total = total + 6', 'n <- n * 2']);
    same('An elif chain, the in guard and the for line are code; the for line in f and wait for line two are not.', ['elif', 'in', 'for']);
    same('None of the file(s) is long, e.g. this one. Read it (or skip it) at the end.Then stop', []);
    // every chapter paragraph keeps its exact text, and old highlights stay put
    const off = w.eval(`(()=>{ let n=0; for(const l of ["python","r"]) for(const id of BOOKS[l].order) for(const s of chapterById(id).sections) for(const [k,v] of s.body) if(k!=="code"&&el("p",{},...codeSpans(v)).textContent!==v) n++; return n; })()`);
    check(off === 0, 'no paragraph in either book changes a letter');
    w.eval('S.lang="python"; view="book"; openBook("ch07",3);');
    const key = 'book|ch07|s3|b0', p = () => [...d.querySelectorAll('[data-hl]')].find(n => n.dataset.hl === key), full = p().textContent;
    const a = full.indexOf('against keys'), b = a + 'against keys() (or'.length;
    w._r = [a, b, full.slice(a, b)]; w.eval(`S.highlights["${key}"]=[[_r[0],_r[1],_r[2]]]; redrawHl("${key}")`);
    const mk = p().querySelector('mark.hl');
    check(mk.textContent === 'against keys() (or' && mk.querySelector('code.ic') && p().textContent === full, 'a highlight can run across a code word');
    mk.querySelector('code.ic').click();
    check(!p().querySelector('mark') && p().textContent === full, 'and a tap on the code word removes it');
  }

  // --- the bar that says where you are in a chapter ---
  {
    const d32 = makeDom(null); await wait(60);
    const w = d32.window, d = w.document;
    w.eval('S.lang="python"; ensureBook(); S.book.read.ch03={0:true}; view="book"; openBook("ch03",0);');
    const n = w.eval('chapterById("ch03").sections.length'), bar = () => d.querySelector('#chbar');
    // jsdom has no layout: pretend each section is 1000px and scroll by hand
    let y = 0; const order = ['.seclist', ...[...Array(n).keys()].map(i => '#bsec' + i), '#bqs', '#bxs', '#btry', '.chnav'];
    w.Element.prototype.getBoundingClientRect = function () { const i = order.findIndex(q => this.matches('#bookcard ' + q)); const top = i * 1000 - y; return { top, bottom: top + (i ? 1000 : 40), left: 0, right: 0, width: 0, height: 0 }; };
    w.eval('placeChapterBar()');
    check(!bar().classList.contains('on'), 'hidden while the section list is in view');
    y = 2950; w.eval('placeChapterBar()');
    check(bar().classList.contains('on') && bar().textContent.startsWith(`3 of ${n}` + w.eval('chapterById("ch03").sections[2].t')), 'then it names the section you are in: ' + bar().textContent);
    bar().querySelector('button').click();
    const items = () => [...bar().querySelectorAll('.chlist button')];
    check(items().length === n + 4 && /All chapters$/.test(items()[n + 3].textContent) && /^Section 3 of/.test(bar().querySelector('button').getAttribute('aria-label')) && items()[2].getAttribute('aria-current') === 'true' && /^✓/.test(items()[0].textContent), 'a tap lists every section, the read ones ticked, the current one marked');
    let went = null; w.Element.prototype.scrollIntoView = function () { went = this.id; };
    items()[n].click();
    check(went === 'bqs' && !items().length, 'choosing one goes there and closes the list');
    bar().querySelector('button').click(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
    check(!items().length && d.activeElement === bar().querySelector('button'), 'Escape closes it and keeps your place');
    y = (order.length - 1) * 1000; w.eval('placeChapterBar()');
    check(!bar().classList.contains('on'), 'gone again at the end of the chapter');
    y = 2950; w.eval('placeChapterBar()'); bar().querySelector('button').click(); items()[n + 3].click();
    check(w.eval('bookCh') === null && !bar(), 'All chapters leaves the chapter');
  }

  // --- a lesson's practice problem runs in the playground ---
  {
    const d31 = makeDom(null); await wait(60);
    const w = d31.window, d = w.document;
    w.eval('S.lang="python"; view="practice"; task=null; openLessonFor("loops"); window._ran=null; runPython=async(c)=>{ _ran=c; return {ok:true,output:"10"}; };');
    const run = [...d.querySelectorAll('#lessoncard .prob button')].find(b => /playground/.test(b.textContent));
    run.click(); await wait(30);
    const code = w.eval('LESSONS.python.loops.practice[0].code');
    check(w._ran === code && d.querySelector('#playground textarea.runbox').value === code && /10/.test(d.querySelector('#playground').textContent), 'the code lands in the playground and runs there');
  }

  // --- the book tab opens on where you are, and is never a dead end ---
  {
    const d29 = makeDom(null); await wait(60);
    const w = d29.window, d = w.document; const card = () => d.querySelector('#continue');
    w.eval('ensureBook(); S.lang="python"; view="book"; bookCh=null; render()');
    check(d.querySelector('#app > .card') === card() && /start here.*Chapter 1:.*Start reading/i.test(card().textContent), 'a new reader is offered chapter 1 first');
    w.eval('S.book.last={ch:"ch03",sec:2}; S.book.read.ch03={0:true,1:true}; render()');
    const third = w.eval('chapterById("ch03").sections[2].t');
    check(card().textContent.includes('Chapter 3') && card().textContent.includes('next: ' + third), 'then the chapter you were in, naming the first unread section');
    w.eval('S.lang="r"; render()');
    check(/Chapter 1:/.test(card().textContent), 'the other book keeps its own place');
    w.eval('S.lang="python"; chapterById("ch03").sections.forEach((x,i)=>S.book.read.ch03[i]=true); S.book.ex.ch03=[chapterById("ch03").exercises[0].t]; render()');
    check(/3 exercises left.*Go to the exercises/.test(card().textContent), 'with every section read it points at the exercises');
    card().querySelector('button').click(); await wait(130);
    check(w.eval('bookCh') === 'ch03' && d.activeElement === d.querySelector('#bxs'), 'and lands on them');
    w.eval('S.book.ex.ch03=chapterById("ch03").exercises.map(x=>x.t); bookCh=null; render()');
    check(/Chapter 1:/.test(card().textContent), 'a finished chapter hands over to the next unfinished one');
    for (const l of ['javascript', 'mermaid']) {
      w.eval(`S.lang="${l}"; view="book"; bookCh=null; render()`);
      const btns = [...d.querySelectorAll('.lad button')];
      check(btns.length === w.eval(`LADDER["${l}"].length`), `${l} has no book, so its lessons are listed instead`);
      btns[1].click(); await wait(80);
      check(w.eval('view') === 'practice' && w.eval('lesson') === w.eval(`LADDER["${l}"][1]`), 'and open from there');
    }
  }

  // --- status news and redraws leave a running example alone ---
  {
    const d26 = makeDom(null); await wait(60);
    const w = d26.window, d = w.document;
    w.eval('S.lang="python"; openBook("ch02",0); window._go=null; runPython = () => new Promise(r => { window._go = r; });');
    const T = () => d.querySelector('#btry'), box = T().querySelector('textarea.runbox');
    check(T().querySelector('textarea[rows]').style.display === 'none', 'the input-lines box is out of the way by default');
    box.value = 'x = input()'; box.dispatchEvent(new w.Event('input'));
    check(T().querySelector('textarea[rows]').style.display === '', 'and appears once the code calls input()');
    const card = d.querySelector('#bookcard');
    T().querySelector('button').click(); await wait(10);
    w.eval('cachedPy = 3; softRefresh()');
    check(d.querySelector('#bookcard') === card && /JavaScript always runs. Python runs/.test(d.querySelector('footer').textContent), 'cache news updates the footer and nothing else');
    w.eval('render()');
    check(T().querySelector('button').disabled, 'after a full redraw the box still shows it is running');
    w._go({ ok: true, output: 'kept result' }); await wait(10);
    check(/kept result/.test(T().textContent) && !T().querySelector('button').disabled, 'and the result lands in the box on screen');
    w.eval('render()');
    check(/kept result/.test(T().textContent), 'where later redraws keep it');
  }

  // --- ledger: due for review, backup age, twelve weeks, older sessions ---
  {
    const d27 = makeDom(null); await wait(60);
    const w = d27.window, d = w.document;
    w.eval(`var ago = (n) => { const x = new Date(); return ymd(new Date(x.getFullYear(), x.getMonth(), x.getDate() - n)); };
      S.lang = "python"; S.solid.python = ["loops", "strings", "lists"];
      S.sessions = [["loops", 12], ["strings", 9], ["lists", 3]].map(([topic, n]) => ({ date: ago(n), lang: "python", topic, score: 5, mins: 5, verdict: "ok" }));
      for (let i = 0; i < 57; i++) S.sessions.push({ date: ago(20 + i), lang: "python", topic: "functions", score: 5, mins: 4, verdict: "ok" });
      S.game.goal = 50; S.game.hist = { [ago(0)]: 5, [ago(1)]: 30, [ago(2)]: 60, [ago(200)]: 60 };
      view = "ledger"; render();`);
    const dc = () => d.querySelector('#duecard');
    check(/1 due now/.test(dc().textContent) && /loopsLast passed 12 days ago/.test(dc().textContent), 'the ledger lists what is due and when it was last passed');
    check(/Next: strings tomorrow, lists in 7 days\./.test(dc().textContent), 'and what comes next, with the wait: ' + dc().querySelector('p').textContent);
    check(/Never exported/.test(d.querySelector('#backup').textContent), 'a backup that was never made gets a line');
    const cells = [...d.querySelectorAll('#yr .d:not(.off)')];
    check(cells.length >= 78 && cells.length <= 84 && cells.every(c => c.title), `twelve weeks, a label on every day (${cells.length})`);
    const lv = (c) => /l\d/.exec(c.className); const last = cells.filter(c => lv(c));
    check(last.length === 3 && ['l1', 'l2', 'l3'].every(l => d.querySelector('#yr .' + l)), 'days are shaded by share of the goal, and older ones are left out');
    check(/5 XP$/.test(d.querySelector('#yr .now').title), 'today is marked and named');
    check(/Week of .*: \d+ days?, \d+ XP/.test(d.querySelector('#yr').getAttribute('aria-label')), 'the grid reads as weeks, one stop for a screen reader');
    check([...d.querySelectorAll('.card')].every(c => c.querySelector('h2,h3,[role=heading]') || !c.querySelector('.lab')), 'every labelled ledger card has a heading');
    const list = () => [...d.querySelectorAll('.card')].find(c => /^Sessions/.test(c.textContent)); const rows = () => list().querySelectorAll('.row').length;
    const older = () => [...list().querySelectorAll('button')].find(b => /older/.test(b.textContent));
    check(rows() === 12 && older(), 'twelve sessions first'); older().click();
    check(rows() === 52 && older(), 'forty more at a time'); older().click();
    check(rows() === 60 && !older(), 'the older ones on request, and the button goes when none are left');
    w.eval('S.sessions.unshift({date:today(),lang:"python",topic:"dicts",score:2,mins:1,verdict:"Output did not match."},{date:ago(1),lang:"python",topic:"dicts",score:5,mins:2,verdict:PASS_VERDICT},{date:"2025-03-04",lang:"python",topic:"dicts",score:5,mins:2,verdict:"(queued) "+PASS_VERDICT}); render()');
    const top3 = [...list().querySelectorAll('.ses')].slice(0, 3).map(x => x.textContent);
    check(/^Today · dicts2\/5 · 1mOutput did not match/.test(top3[0]) && /^Yesterday · dicts5\/5 · 2m$/.test(top3[1]), 'a plain pass is one line, a miss says what happened: ' + top3.slice(0, 2).join(' / '));
    check(/2025/.test(top3[2]) && /\(queued\)/.test(top3[2]), 'another year is named, and a queued pass keeps its note: ' + top3[2]);
    w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = () => {};
    await w.eval('exportData()');
    check(w.eval('S.lastExport === today()') && !d.querySelector('#backup') && /Last exported today/.test(d.querySelector('#app').textContent), 'exporting clears the line and is remembered');
    w.eval('S.lastExport = ago(31); render()'); check(/Last exported 31 days ago/.test(d.querySelector('#backup').textContent), 'and it returns after 30 days');
    [...dc().querySelectorAll('button')][0].click(); await wait(20);
    check(w.eval('view') === 'practice' && w.eval('task && task.c') === 'loops', 'Review now opens a drill on that concept');
  }
  // --- a run, and what you do while it is going ---
  {
    const dom = makeDom(null); await wait(60);
    const w = dom.window, d = w.document;
    w.eval(`var go; runPython=(c)=>new Promise(r=>{ go=(out,x)=>r({ok:true,output:out,...x}); }); S.lang="python"; Math.random=()=>0; newTask(); S.game.opts.hearts=true;`);
    const c = w.eval('task.c'), t = w.eval('task.t'), o = w.eval('task.o');
    d.querySelector('#code').value = 'answer'; const run = w.eval('submit()'); await wait(30);
    w.eval('openBook("r01",0)'); w.eval('S.lang="r"');
    w.eval('startBookExercise("r01",0); newTask(); teach();');
    check(w.eval('task.t') === t && w.eval('fx.some(x=>/still running/.test(x.text))||/still running/.test(document.querySelector("#toasts").textContent)'), 'nothing replaces an exercise while it runs, and a line says why');
    w.eval(`go(${JSON.stringify(o)})`); await run; await wait(80);
    check(w.eval('S.solid.python').includes(c) && !(w.eval('S.solid.r') || []).length && w.eval('S.sessions[0].lang') === 'python' && w.eval(`!!S.solutions["python||${t}"]`), 'a pass is credited to the language it was run in, not the one on screen');
    // The ladder's Lesson button after a graded run in the other language.
    w.eval('openLessonFor'); w.eval('S.lang="r"; view="book"; bookCh=null; render(); view="ledger"; render();');
    const les = [...d.querySelectorAll('button')].find(b => b.textContent === 'Lesson'); les.click(); await wait(30);
    check(!!d.querySelector('#lessoncard') && !!d.querySelector('footer'), 'opening a lesson after a run in another language draws the whole page');

    // The queue: one tap, one payment; saved as it goes; faults stay queued.
    w.eval(`S.lang="python"; S.sessions=[]; S.game.xp=0; S.queue=[1,2].map(n=>({date:today(),lang:"python",concept:"loops",title:"q"+n,code:"c"+n,expected:"ok",secs:60,book:null})); render();`);
    const a = w.eval('drainQueue(true)'), b = w.eval('drainQueue(true)'); await b; await wait(20);
    w.eval('go("ok")'); await wait(30);
    const saved = JSON.parse(w.localStorage.getItem('practicelog.offline.v1'));
    check(saved.sessions.length === 1 && saved.queue.length === 1 && saved.queue[0].title === 'q2', 'a graded entry leaves the saved queue at once, so closing the app cannot pay twice');
    w.eval('go("",{ok:false,error:"x",missing:true})'); await a;
    check(w.eval('S.sessions.length') === 1 && w.eval('S.queue.length') === 1 && w.eval('S.game.xp') === saved.game.xp, 'a second tap pays nothing, and an entry that could not run stays queued');
    w.eval('S.queue=[{date:today(),lang:"r",concept:"joins",title:"q3",code:"c",expected:"ok",secs:60,book:null}]; runR=async()=>({ok:false,output:"",error:"e",runtime:true});');
    await w.eval('drainQueue()');
    check(w.eval('S.queue.length') === 1 && !(w.eval('S.shaky.r') || []).includes('joins'), 'a package fault leaves a queued R answer queued');

    // A queued answer whose exercise is still open shows its result there, and
    // a queued pass keeps its code, so the drill is not offered as new again.
    w.eval(`S.lang="python"; view="practice"; S.solutions={}; task={...clone(BANK.python[0]),_lang:"python"}; exec=grade=null; busy=null; render();
      saveDraft("print(1)");
      S.queue=[{date:today(),lang:"python",concept:task.c,title:task.t,code:"print(1)",expected:task.o,secs:60,book:null}];
      runPython=async()=>({ok:true,output:"1"});`);
    await w.eval('drainQueue(true)');
    check(/MISMATCH/i.test((d.querySelector('#runcard') || {}).textContent || '') && !w.eval('Object.keys(S.solutions).length'), 'a queued miss shows its result card when the exercise is open');
    w.eval(`saveDraft("right"); S.queue=[{date:today(),lang:"python",concept:task.c,title:task.t,code:"right",expected:task.o,secs:60,book:null}]; runPython=async()=>({ok:true,output:task.o});`);
    await w.eval('drainQueue(true)');
    check(w.eval('S.solutions[taskKey(task)]') === 'right' && w.eval('passedCode.code') === 'right', 'a queued pass keeps its code as the last pass');
    w.eval(`saveDraft("something newer"); exec=grade=null; S.queue=[{date:today(),lang:"python",concept:task.c,title:task.t,code:"old",expected:task.o,secs:60,book:null}]; runPython=async()=>({ok:true,output:"2"});`);
    await w.eval('drainQueue(true)');
    check(w.eval('exec===null'), 'code changed since it was queued keeps its own screen');
    w.eval('S.queue=[]; S.game.hearts=5; saveDraft("print(5)"); render(); runPython=async()=>{ throw new Error("offline"); };');
    await w.eval('submit()'); await w.eval('submit()');
    const card = d.querySelector('#gradecard').textContent;
    check(w.eval('S.queue.length') === 1, 'the same code tapped twice offline is queued once: ' + w.eval('S.queue.length'));
    check(/In the queue/.test(card) && !/\/5|No runtime/.test(card), 'a queued answer shows no mark and does not claim Python has no runtime');
    w.eval('S.queue=[]');

    // Another tab saves: this one takes it up, keeps its own code, and saves on top.
    w.eval('S.draft={k:"mine",code:"half done"}'); const o2 = w.eval('JSON.stringify(S)'), other = JSON.parse(o2);
    other.game.xp = 777; other.draft = null; other.sessions.unshift({ date: '2026-01-01', lang: 'r', mins: 1, topic: 'joins', score: 5, verdict: 'v' });
    w.dispatchEvent(new w.StorageEvent('storage', { key: 'practicelog.offline.v1', newValue: JSON.stringify(other) }));
    check(w.eval('S.game.xp') === 777 && w.eval('S.sessions[0].topic') === 'joins' && w.eval('S.draft.code') === 'half done', "a second tab's progress is taken up, not overwritten");
    w.dispatchEvent(new w.StorageEvent('storage', { key: 'practicelog.offline.v1', newValue: '{"bad":1}' }));
    check(w.eval('S.game.xp') === 777, 'and anything that is not progress is ignored');
    // Storage that refuses the write.
    w.eval('persist=()=>false; confirm=()=>true;');
    w.eval('S.queue=[]; importData(new File([JSON.stringify({sessions:[],streak:{count:0,last:null},game:{xp:9}})],"b.json"))'); await wait(120);
    check(/could not be saved/.test(d.querySelector('#notice').textContent), 'a restore that cannot be saved says so: ' + d.querySelector('#notice').textContent);
  }
  // --- left open overnight ---
  {
    const dom = makeDom(null); await wait(60);
    const w = dom.window, d = w.document;
    w.eval(`S.lang="javascript"; S.game.opts.hearts=true; S.game.hearts=0; S.game.heartTs=Date.now(); S.game.todayXp=45; S.streak={count:3,last:today()}; newTask(); document.querySelector("#code").value="half typed";`);
    d.querySelector('#code').value = 'console.log(1)'; await w.eval('submit()'); await wait(80);
    d.querySelector('#code').value = 'half typed'; const box = d.querySelector('#code');
    check(/comes back in 20 min/.test(d.querySelector('#notice').textContent), 'out of hearts, with the wait');
    w.eval('var RD=Date, ahead=5*60e3; Date=class extends RD{ constructor(...a){ a.length?super(...a):super(RD.now()+ahead); } static now(){ return RD.now()+ahead; } }');
    d.dispatchEvent(new w.Event('visibilitychange'));
    check(/comes back in 15 min/.test(d.querySelector('#notice').textContent), 'coming back later updates the wait');
    w.eval('ahead=49*36e5'); d.dispatchEvent(new w.Event('visibilitychange'));
    const bar = d.querySelector('.stats').textContent;
    check(!d.querySelector('#notice') && /Today 0\//.test(bar) && d.querySelectorAll('.stats .heart').length === 5 && /◆0/.test(bar), 'two days later the goal, hearts and streak are current: ' + bar);
    check(d.querySelector('#code') === box && box.value === 'half typed', 'and what you were typing is untouched');
  }
  // --- R runs take turns ---
  {
    const dom = makeDom(null); await wait(60);
    const w = dom.window;
    w.eval(`var boots=0, on=0, most=0, has=[];
      bootRNow=async()=>{ boots++; await new Promise(r=>setTimeout(r,20)); return webR={Shelter:class{ constructor(){ return Promise.resolve({purge(){},captureR:async(c)=>{ most=Math.max(most,++on); await new Promise(r=>setTimeout(r,/slow/.test(c)?60:5)); on--; return {output:[{type:"stdout",data:/system.file/.test(c)?has.join("\\n"):c}]}; }}); }}, installPackages:async()=>{}, close(){}}; };`);
    const r = await w.eval('Promise.all([runR("slow"),runR("b"),runR("c",["dplyr"],true).then(x=>x,e=>e.message),runR("d",["dplyr"])])');
    check(w.eval('boots') === 1 && w.eval('most') === 1 && r[0].output === 'slow' && r[1].output === 'b', 'R starts once and runs one thing at a time');
    check(r[2] === 'dplyr could not be downloaded' && r[3].output === 'd', 'a graded run without its package is refused, a free one goes ahead: ' + r[2]);
    w.eval('has=["dplyr"]'); check((await w.eval('runR("e",["dplyr"],true)')).output === 'e' && w.eval('rInstalled.has("dplyr")'), 'and it is asked for again next time');
  }
  console.log(fails === 0 ? '\nSMOKE4: ALL PASS' : `\nSMOKE4: ${fails} FAILURE(S)`);
  process.exit(fails === 0 ? 0 : 1);
 } catch (e) { console.log('SMOKE4 ERROR:', e.stack || e.message); process.exit(2); }
}, 500);
