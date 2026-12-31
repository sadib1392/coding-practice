// Taps around the app at random on a phone-sized page and reports what no
// scripted suite would think to try: page errors, empty screens, sideways
// scrolling, broken text, hearts or XP outside their limits. Two people tap:
// a new learner at 375 wide, and one with a long history at 320 wide with
// Large text and the dark theme.
//   node tests/tap_check.mjs [seed] [taps]
// The same seed picks the same way each time, so a failure can be run again;
// timers can still change a detail. Nothing outside the page is downloaded.
import { open, checker } from './browser.mjs';
const { check, done } = checker('TAP CHECK');
const { browser, url, close } = await open();
let seed = +process.argv[2] || 7; const taps = +process.argv[3] || 1500, first = seed;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const longHistory = () => {
  const day = (i) => { const d = new Date(); d.setDate(d.getDate() - i); return ymd(d); }, langs = Object.keys(LADDER);
  for (const l of langs) { S.solid[l] = LADDER[l].slice(); S.shaky[l] = []; }
  for (let i = 299; i >= 0; i--) { const l = langs[i % 4], d = BANK[l][i % BANK[l].length]; S.sessions.unshift({ date: day(i), lang: l, topic: d.c, title: d.t, score: i % 5 + 1, mins: i % 9, verdict: 'Output did not match. '.repeat(i % 3 + 1) }); }
  for (const id of BOOKS.python.order) { S.book.read[id] = { 0: true, 1: true, 2: true }; S.book.ex[id] = chapterById(id).exercises.map((e) => e.t); }
  ensureGame(); Object.assign(S.game, { xp: 98765, hearts: 0, heartTs: Date.now() }); S.game.opts.text = 'l'; S.theme = 'dark';
  for (let i = 1; i < 400; i++) S.game.hist[day(i)] = i % 130;
  S.streak = { count: 1234, last: day(0) }; persist();
};
for (const [who, width] of [['a new learner', 375], ['a long history, Large text', 320]]) {
  const ctx = await browser.newContext({ viewport: { width, height: 720 }, hasTouch: true, serviceWorkers: 'block' });
  const p = await ctx.newPage(), bad = [], trail = [];
  const note = (m) => bad.push(`${m}, after: ${trail.slice(-5).join(' > ')}`);
  // sys.exit() leaves a copy of itself in Pyodide's event loop once the run is over.
  p.on('pageerror', (e) => { if (!/SystemExit/.test(e.message)) note('page error ' + e.message.slice(0, 300)); });
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await ctx.route('**/*', (r) => r.request().url().startsWith(url) || /^(blob|data):/.test(r.request().url()) ? r.continue() : r.abort());
  await p.goto(url); await p.waitForSelector('#app button');
  if (width === 320) { await p.evaluate(longHistory); await p.reload(); await p.waitForSelector('#app button'); }

  // Everything a finger can reach, except the buttons that download a runtime.
  const tap = ([r, r2, r3]) => {
    const all = [...document.querySelectorAll('button:not([disabled]),summary,textarea,input:not([type=file]),select,mark.hl')]
      .filter((e) => e.offsetParent && !/cache|save (python|r|mermaid)|offline/i.test(e.textContent));
    if (!all.length) return 'nothing to tap';
    const near = all.filter((e) => { const y = e.getBoundingClientRect().top; return y > -200 && y < 1200; });
    const from = r3 < 0.7 && near.length ? near : all, e = from[Math.floor(r * from.length)];
    if (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !['checkbox', 'radio'].includes(e.type))) {
      e.focus(); e.value = ['print(1)', 'console.log(1)', 'graph TD\nA-->B', 'x', 'file', '', '1/0', 'throw 1'][Math.floor(r2 * 8)];
      e.dispatchEvent(new Event('input', { bubbles: true })); return `type "${e.value}"`;
    }
    const label = (e.getAttribute('aria-label') || e.textContent || e.id).trim().replace(/\s+/g, ' ').slice(0, 40);
    e.click(); return label;
  };
  const look = () => {
    const g = S.game || {}, said = [...document.querySelectorAll('#app .banner,#app button,#app .lab')].map((e) => e.innerText).join('\n');
    return { at: location.hash, wide: document.documentElement.scrollWidth - innerWidth, text: document.querySelector('#app').innerText.length,
      broken: (said.match(/Something broke|app error|\[object \w+\]/) || [])[0], hearts: g.hearts, xp: g.xp || 0,
      stored: (() => { try { return !!JSON.parse(localStorage.getItem('practicelog.offline.v1') || '{}'); } catch (e) { return false; } })() };
  };
  let xp = await p.evaluate(() => (S.game || {}).xp || 0); const from = xp, screens = new Set();
  for (let n = 0; n < taps; n++) {
    try { trail.push(await p.evaluate(tap, [rnd(), rnd(), rnd()])); }
    catch (e) { note('the tap threw ' + e.message.slice(0, 200)); }
    const q = rnd();
    if (q < 0.04) { trail.push('BACK'); await p.goBack().catch(() => {}); if (!p.url().startsWith(url)) await p.goto(url); }
    else if (q < 0.05) { trail.push('RELOAD'); await p.reload(); }
    else if (q < 0.09) await p.waitForTimeout(120);
    const s = await p.evaluate(look).catch(() => null); if (!s) continue;
    screens.add(s.at);
    if (s.wide > 0) note(`${s.at} scrolls sideways by ${s.wide}px`);
    if (s.text < 80) note(`${s.at} is empty`);
    if (s.broken) note(`${s.at} says "${s.broken}"`);
    if (s.hearts != null && (s.hearts < 0 || s.hearts > 5)) note(`${s.hearts} hearts`);
    if (s.xp < xp) note(`XP fell from ${xp} to ${s.xp}`);
    if (!s.stored) note('the saved progress cannot be read');
    xp = s.xp;
  }
  check(screens.size > 15, `${who}, ${width} wide: ${taps} random taps from seed ${first} reached ${screens.size} screens and earned ${xp - from} XP`);
  const kinds = [...new Map(bad.map((b) => [b.split(', after:')[0], b])).values()];
  check(!kinds.length, kinds.length ? `${who}: ${bad.length} problem(s):\n    ${kinds.slice(0, 10).join('\n    ')}` : 'no page error, empty screen, sideways scroll, broken text, lost XP or unreadable progress');
  await ctx.close();
}
await close(); done();
