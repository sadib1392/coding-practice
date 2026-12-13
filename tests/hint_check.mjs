// Tier-3 hints are pseudocode and never the complete answer (CLAUDE.md).
// This runs every Python and JavaScript tier-3 hint as code, from the drill
// bank and the Python book, and fails if one prints the exercise's expected
// output. A hint that is not valid code simply fails to run, which is fine.
// Needs: npm install jsdom, and python3 on PATH.
import { JSDOM } from 'jsdom';
import fs from 'fs';
import { spawnSync } from 'child_process';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bookDir = new URL('../book/', import.meta.url);
const chapterSrc = fs.readdirSync(bookDir).filter(f => /^ch\d+\.js$/.test(f)).sort()
  .map(f => fs.readFileSync(new URL(f, bookDir), 'utf8'));

const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true,
  url: 'https://sadib1392.github.io/coding-practice/',
  beforeParse(win) {
    win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
    chapterSrc.forEach(src => { try { win.eval(src); } catch (e) {} });
  },
});
const w = dom.window;
const norm = w.eval('norm');
const items = [];
for (const lang of ['python', 'javascript'])
  for (const x of w.eval('BANK')[lang] || []) items.push({ lang, where: `BANK.${lang}`, x });
for (const [id, ch] of Object.entries(w.BOOK.chapters))
  if (/^ch\d+$/.test(id)) for (const x of ch.exercises) items.push({ lang: 'python', where: id, x });

function runPy(code) {
  const r = spawnSync('python3', ['-I', '-c', code], { encoding: 'utf8', timeout: 5000, input: '' });
  return r.status === 0 ? r.stdout : null;
}
function runJs(code) {
  const out = [];
  const fmt = v => typeof v === 'string' ? v : JSON.stringify(v);
  try { new Function('console', code)({ log: (...a) => out.push(a.map(fmt).join(' ')) }); }
  catch (e) { return null; }
  return out.join('\n');
}

let fails = 0, ran = 0;
for (const { lang, where, x } of items) {
  if (x.o == null || !x.h || !x.h[2]) continue;
  ran++;
  const got = lang === 'python' ? runPy(x.h[2]) : runJs(x.h[2]);
  if (got != null && norm(got) === norm(x.o)) {
    console.log(`  FAIL: ${where} "${x.t}": tier-3 hint prints the expected output`);
    fails++;
  }
}
console.log(`${ran} tier-3 hints run; ${fails} give the answer away`);
process.exit(fails ? 1 : 0);
