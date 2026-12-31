// Tier-3 hints are pseudocode and never the complete answer (CLAUDE.md).
// This runs every Python and JavaScript tier-3 hint as code, from the drill
// bank and the Python book, and fails if one prints the exercise's expected
// output. A hint that is not valid code simply fails to run, which is fine.
//
// Two more rules, for every language that runs, R included:
//  - The brief must name every word the expected output shows. A drill that
//    expects a column called total and never says so marks right code wrong.
//    Words the code works out itself are listed in COMPUTED.
//  - A tier-3 hint must not quote most of the worked solution line by line.
// Needs: npm install jsdom, and python3 on PATH.
import { JSDOM } from 'jsdom';
import fs from 'fs';
import { spawnSync } from 'child_process';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bookDir = new URL('../book/', import.meta.url);
const chapterSrc = fs.readdirSync(bookDir).filter(f => /^(ch|r)\d+\.js$/.test(f)).sort()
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

const sols = {};
for (const f of ['drill_solutions.js', 'book_solutions.js'])
  new Function('window', fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'))(sols);
const every = [];
for (const lang of ['python', 'javascript', 'r'])
  for (const x of w.eval('BANK')[lang] || []) every.push({ where: lang, x, sol: (sols.DRILL_SOLUTIONS || {})[lang + '|' + x.t] });
for (const [id, ch] of [...Object.entries(w.BOOK.chapters), ...Object.entries(w.BOOK_R.chapters)])
  for (const x of ch.exercises) every.push({ where: id, x, sol: (sols.BOOK_SOLUTIONS || {})[id + '|' + x.t] });

// Words in the output that the code produces and the learner never types.
const COMPUTED = new Set(['python|Initials', 'python|Text into numbers', 'javascript|Name the types',
  'r|Days between', 'r|Which column is colour', 'ch01|Join and repeat', 'ch08|Dotted menu',
  'ch17|Reassemble the runs', 'ch19|The invitation line', 'ch22|Reflow the courier note',
  'r08|Catch it and read it', 'r11|A frame of annotations', 'r12|Band the plots',
  'r17|Which weekdays the drops land on', 'r20|A column that is not numbers', 'r21|Verbs that become SQL']);
// Class names the brief asks for without naming: the learner prints class().
const CLASSES = /^(Geom|Stat|Position|Coord|Facet)[A-Z]/;
// Type names and printing furniture that R, Python and tibble add.
const PRINTED = /^(int|chr|dbl|lgl|date|tibble|num|true|false|none|null|na|groups|a|x|the|fct|character|numeric|logical|integer|levels|warning)$/i;
const unnamed = (x) => {
  const brief = x.b.toLowerCase();
  return [...new Set(String(x.o).match(/[A-Za-z_][\w.]*/g) || [])].filter(t => !PRINTED.test(t) && !CLASSES.test(t) && !brief.includes(t.toLowerCase()));
};
// A word like "total" can sit in the brief without being given as the column's
// name, so the header of a printed R table is held to more: each name must read
// as one, as in "called total", "team (red, blue)" or "a = c(1, 2)".
const unnamedHeads = (x) => {
  const lines = String(x.o).split('\n'), heads = [];
  lines.forEach((l, i) => {
    const next = lines[i + 1] || '';
    if (/^\s*[\[#\d]|"/.test(l)) return;
    if (/^\s*<\w+>/.test(next) || /^\d+\s/.test(next) || /^\s*\S+(\s+\S+)+\s*$/.test(next)) heads.push(...l.trim().split(/\s+/));
  });
  return [...new Set(heads)].filter(n => /^[A-Za-z_.]/.test(n) && !/[:,]$/.test(n)).filter(n => {
    const e = n.replace(/[.*+?]/g, '\\$&');
    return !new RegExp('(called|named|columns?|names?|labelled|titled|and|with|to|element|header|holding|cells|,|c\\(|\\{)\\s*["`]?' + e + '\\b|\\b' + e + '\\b"?\\s*(\\(|=|<-|:|,|\\d|column|holding)').test(x.b);
  });
};
const bare = (s) => s.replace(/[\s;]/g, '');
const quoted = (x, sol) => {
  const brief = bare(x.b), hint = bare(x.h[2]);
  const work = sol.split('\n').map(bare).filter(l => l.length > 9 && !/^(library|suppress|import|from|#)/.test(l) && !brief.includes(l));
  const hit = work.filter(l => hint.includes(l) || hint.includes(l.replace(/^(print|console\.log)\((.*)\)$/, '$2')));
  const size = (a) => a.join('').length;
  return work.length ? size(hit) / size(work) : 0;
};
let named = 0;
for (const { where, x, sol } of every) {
  if (x.o == null) continue;
  named++;
  const miss = unnamed(x);
  if (miss.length && !COMPUTED.has(where + '|' + x.t)) { console.log(`  FAIL: ${where} "${x.t}": the brief never mentions ${miss.join(', ')}`); fails++; }
  const heads = (where === 'r' || /^r\d/.test(where)) && !COMPUTED.has(where + '|' + x.t) ? unnamedHeads(x) : [];
  if (heads.length) { console.log(`  FAIL: ${where} "${x.t}": the brief does not give the name ${heads.join(', ')}`); fails++; }
  if (sol && quoted(x, sol) >= 0.7) { console.log(`  FAIL: ${where} "${x.t}": the tier-3 hint quotes most of the solution`); fails++; }
}
// The rules must catch a bad case too.
if (!unnamed({ b: 'Print the points per team.', o: 'team total' }).includes('total')) { console.log('  FAIL: the name rule misses a hidden column name'); fails++; }
if (!unnamedHeads({ b: "Build a data frame with team (red, blue). Print the team's total points.", o: '  team total\n1 blue     6' }).includes('total')) { console.log('  FAIL: the header rule misses an unnamed column'); fails++; }
if (quoted({ b: '', h: ['', '', 'result = value * 100, then print it'] }, 'result = value * 100') < 0.7) { console.log('  FAIL: the quoting rule misses a copied line'); fails++; }
console.log(`${named} briefs checked for names the output needs; ${fails} problems in all`);
process.exit(fails ? 1 : 0);
