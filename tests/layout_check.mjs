// Phone fit, in real Chrome: the main screens at 320 and 375 wide, Light and
// Dark. Fails when a page scrolls sideways, text is under 12px, a tap target
// is under 44px, a control has no name, or text falls below WCAG AA contrast
// on the background it really sits on.
//   node tests/layout_check.mjs
import { open, checker } from './browser.mjs';
const { browser, url, close } = await open();
const { check, done } = checker('LAYOUT CHECK');

// Runs in the page: every problem on the current screen, worded for a person.
const audit = () => {
  const bad = [], vw = innerWidth;
  const shown = (n) => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const name = (n) => `<${n.tagName.toLowerCase()}${n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : ''}> "${(n.getAttribute('aria-label') || n.textContent || n.value || '').trim().slice(0, 40)}"`;
  if (document.documentElement.scrollWidth > vw) {
    const wide = [...document.querySelectorAll('body *')].filter((n) => shown(n) && n.getBoundingClientRect().right > vw + 1 && !n.closest('pre'));
    bad.push(`the page scrolls sideways (${document.documentElement.scrollWidth} wide): ${wide.slice(-1).map(name)}`);
  }
  const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const back = (n) => { const stack = []; for (let e = n; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] === 1) break; } } let b = [255, 255, 255, 1]; for (const c of stack.reverse()) b = over(c, b); return b; };
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), seen = new Set();
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const n = t.parentElement; if (!t.data.trim() || seen.has(n) || !shown(n) || n.closest('.sr,script,style,svg')) continue; seen.add(n);
    const s = getComputedStyle(n), px = parseFloat(s.fontSize);
    if (px < 12) bad.push(`text at ${px}px: ${name(n)}`);
    if (n.closest('[disabled]')) continue;
    const b = back(n); if (!b) continue;
    const f = over(rgb(s.color), b), [hi, lo] = [lum(f), lum(b)].sort((x, y) => y - x), ratio = (hi + 0.05) / (lo + 0.05);
    const need = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5;
    if (ratio < need - 0.01) bad.push(`contrast ${ratio.toFixed(2)}: ${name(n)}`);
  }
  for (const n of document.querySelectorAll('button,a[href],input,select,textarea,summary,[role=button]')) {
    if (!shown(n) || n.type === 'file') continue;
    const hit = n.type === 'checkbox' && n.closest('label') ? n.closest('label') : n, r = hit.getBoundingClientRect();
    const inline = n.tagName === 'A' && getComputedStyle(n).display === 'inline';   // a link in running text
    if (!inline && (r.height < 43.5 || r.width < 43.5)) bad.push(`target ${Math.round(r.width)}x${Math.round(r.height)}: ${name(n)}`);
    if (!(n.getAttribute('aria-label') || n.textContent || (n.closest('label') || {}).textContent || '').trim()) bad.push(`no name: ${name(n)}`);
  }
  return [...new Set(bad)];
};

const day = (n) => { const x = new Date(Date.now() - n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
// Screens are set up through the app's own functions, with some history so the
// ledger's cards are all on show.
const seed = (o) => {
  for (const [c, d] of o.solid) { (S.solid.python ||= []).includes(c) || S.solid.python.push(c); S.sessions.push({ date: d, lang: 'python', topic: c, score: 5, mins: 6, verdict: 'Correct output, verified by running it.' }); }
  for (let i = 0; i < 45; i++) S.sessions.push({ date: o.days[i % o.days.length], lang: 'python', topic: 'functions', score: i % 4 ? 5 : 2, mins: 5, verdict: 'Correct output, verified by running it.' });
  o.days.forEach((d, i) => { S.game.hist[d] = 10 + (i * 17) % 70; }); S.game.xp = 900;
  ensureBook(); S.book.ans = { ch02: { 0: 'my answer to the first question' } }; S.book.quiz = { ch02: { 0: false, 1: false }, r03: { 0: false } };
};
const screens = [
  ['practice home, Python', () => { S.lang = 'python'; view = 'practice'; task = null; lesson = null; render(); }],
  ['practice home, R', () => { S.lang = 'r'; view = 'practice'; task = null; lesson = null; render(); }],
  ['a Python lesson', () => { S.lang = 'python'; view = 'practice'; openLessonFor('strings'); }],
  ['a Python drill with every hint open', async () => { S.lang = 'python'; view = 'practice'; lesson = null; newTask('loops'); for (let i = 0; i < 3; i++) { const b = [...document.querySelectorAll('#taskcard button')].find((x) => /hint/i.test(x.textContent)); if (b) b.click(); } }],
  ['a failed JavaScript drill', async () => { S.lang = 'javascript'; view = 'practice'; lesson = null; newTask(); document.querySelector('#code').value = 'console.log("not it")'; await submit(); party = null; if (document.querySelector('#party')) document.querySelector('#party').remove(); }],
  ['a wrong answer with a long line, and the book section for it', () => { S.lang = 'python'; view = 'practice'; lesson = null; newTask('dicts'); task.o = "{'the': 3, 'cat': 1, 'dog': 1, 'bird': 1, 'a_key_with_no_spaces_that_is_wider_than_a_phone': 1}\nb"; exec = { ok: true, output: "{'the': 3, 'cat': 2, 'dog': 1, 'bird': 1}\nb" }; grade = gradeIt('python', 'x', exec, task); render(); }],
  ['out of hearts', async () => { S.lang = 'javascript'; view = 'practice'; lesson = null; newTask(); S.game.hearts = 0; S.game.heartTs = Date.now(); document.querySelector('#code').value = '1'; await submit(); S.game.hearts = 5; }],
  ['a crashed JavaScript drill', async () => { S.lang = 'javascript'; view = 'practice'; lesson = null; banner = null; S.game.hearts = 5; newTask(); document.querySelector('#code').value = 'const total = 1;\ntotal = aVeryLongNameThatNeverBreaksAcrossLinesOnAPhone.andAPropertyOfIt;'; await submit(); party = null; }],
  ['an R error with its full message', () => { S.lang = 'r'; view = 'practice'; lesson = null; newTask(); exec = { ok: false, output: 'Error: ', error: 'Error: ', detail: "Can't select columns that don't exist.\n\u2716 Column `a_column_name_longer_than_any_phone_is_wide_really` doesn't exist." }; grade = gradeIt('r', 'x', exec, task); render(); }],
  ['predictions, one right and one wrong', () => { S.lang = 'python'; view = 'practice'; openLessonFor('strings'); document.querySelectorAll('#lessoncard .pred').forEach((t, i) => { t.value = i ? '1\n2' : 'yth\nnohtyp\n6'; t.dispatchEvent(new Event('input')); [...t.parentNode.querySelectorAll('button')].find((b) => /Check my/.test(b.textContent)).click(); }); }],
  ['a Mermaid drill', () => { S.lang = 'mermaid'; view = 'practice'; lesson = null; grade = null; newTask(); }],
  ['book home, Python', () => { S.lang = 'python'; view = 'book'; bookCh = null; render(); }],
  ['book home, R', () => { S.lang = 'r'; view = 'book'; bookCh = null; render(); }],
  ['chapter 6', () => { S.lang = 'python'; view = 'book'; openBook('ch06', 0); }],
  ['chapter 18, long code', () => { openBook('ch18', 0); }],
  ['R chapter 5, wide tables', () => { S.lang = 'r'; openBook('r05', 0); }],
  ['ledger', () => { S.lang = 'python'; view = 'ledger'; bookCh = null; render(); }],
];
const errors = [];
for (const width of [320, 375]) {
  const ctx = await browser.newContext({ viewport: { width, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url); await p.waitForFunction(() => typeof render === 'function' && document.querySelector('#app nav'));
  await p.evaluate(seed, { solid: [['loops', day(14)], ['strings', day(8)], ['lists', day(3)]], days: [0, 1, 2, 4, 5, 9, 12, 20, 33, 41].map(day) });
  for (const theme of ['light', 'dark']) for (const [label, go] of screens) {
    await p.evaluate((t) => setTheme(t), theme); await p.evaluate(go); await p.waitForTimeout(120);
    const bad = await p.evaluate(audit);
    check(!bad.length, `${width} ${theme}: ${label}${bad.length ? '\n        ' + bad.slice(0, 6).join('\n        ') + (bad.length > 6 ? `\n        and ${bad.length - 6} more` : '') : ''}`);
  }
  // The tightest fit there is: Large text on the narrowest phone, over every
  // lesson, chapter and drill. One word that cannot break pushes a page wide.
  if (width === 320) {
    const wide = await p.evaluate(() => {
      const out = [], look = (at) => { const w = document.documentElement.scrollWidth; if (w > 320) out.push(`${at} is ${w}px wide`); };
      S.game.opts.text = 'l'; applyTextSize(); bookCh = null; exec = grade = null;
      for (const l in LESSONS) for (const c in LESSONS[l]) { S.lang = l; view = 'practice'; openLessonFor(c); look(`lesson ${l} ${c}`); }
      for (const l in BOOKS) for (const id of BOOKS[l].order) { S.lang = l; openBook(id); [...document.querySelectorAll('#app button')].filter((b) => /^Reveal/.test(b.textContent)).forEach((b) => b.click()); look(id); }
      lesson = null; bookCh = null;
      for (const l in BANK) for (const t of BANK[l]) { S.lang = l; view = 'practice'; task = clone(t); hintTier = 3; render(); look(`drill ${l} ${t.t}`); }
      S.game.opts.text = 'm'; applyTextSize(); task = null; return out;
    });
    check(!wide.length, 'Large text at 320: every lesson, chapter and drill fits' + (wide.length ? '\n        ' + wide.join('\n        ') : ''));
  }
  // Light on a phone set to dark mode has to look like Light anywhere else: the
  // override block in the stylesheet once turned red errors and green expected
  // output plain. Every colour on every screen is compared.
  if (width === 375) {
    const paint = () => [...document.querySelectorAll('#app *')].map((n) => { const s = getComputedStyle(n); return [name(n), s.color, s.backgroundColor, s.borderTopColor].join(' '); function name(e) { return e.tagName.toLowerCase() + '.' + e.className; } });
    await p.evaluate(() => setTheme('light'));
    for (const [label, go] of screens) {
      await p.emulateMedia({ colorScheme: 'light' }); await p.evaluate(go); await p.waitForTimeout(400);
      const a = await p.evaluate(paint); await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(400); const b = await p.evaluate(paint);
      const off = a.filter((x, i) => x !== b[i]);
      check(!off.length && a.length === b.length, `dark phone, Light setting: ${label}${off.length ? '\n        ' + off.slice(0, 3).join('\n        ') : a.length === b.length ? '' : ` (${a.length} elements, then ${b.length})`}`);
    }
  }
  await ctx.close();
}
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''));
await close(); done();
