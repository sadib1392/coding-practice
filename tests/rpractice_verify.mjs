// R ladder verification: every stored output is re-derived by running R.
//
// WHY: the R side of the concept ladder claims an exact expected output for all
// 45 BANK.r drills and all 45 LESSONS.r practice problems. Those claims are only
// worth anything if they came out of the runtime the learner uses, which is
// WebR (R 4.6.0 in WASM) — not any R installed on this machine. This script
// runs everything in WebR and diffs it against what index.html stores.
//
// The drill data in index.html holds the expected output but not a solution
// (there is nothing to hold it — the learner writes the code), so the reference
// solutions live here, in REFS, keyed by drill title. Drift in either direction
// fails: a drill with no reference, or a reference with no drill.
//
// The practice problems DO carry their code, so those are read straight out of
// index.html and nothing is hand-copied.
//
// Requires the dev-only packages (gitignored): npm install jsdom webr
// Run from the repo root:  node tests/rpractice_verify.mjs
import { JSDOM } from 'jsdom';
import fs from 'fs';
import { makeR, makeChecker, SOLUTIONS } from './rverify.mjs';

const LADDER_R = ["vectors","data types","data frames","indexing","functions","apply family",
  "tibbles & pipes","dplyr verbs","grouping & summaries","tidy data","joins",
  "ggplot2 basics","strings & regex","factors & dates","iteration"];

// Reference solutions, one per BANK.r drill title. These are what the drill
// brief asks for; their output is what the drill stores as `o`.
const REFS = Object.fromEntries(Object.entries(SOLUTIONS).filter(([k]) => k.startsWith('r|')).map(([k, v]) => [k.slice(2), v]));

// Every package any drill or practice snippet attaches. Installed once up front.
const PKGS = ['dplyr', 'tidyr', 'ggplot2', 'tibble', 'stringr'];

// Trailing whitespace is the only thing dropped from a captured transcript: R
// pads printed names, and cat(x, "\n") puts a space before the newline. Neither
// survives an editor, and the app's norm() ignores whitespace runs when grading.
const tidy = (s) => String(s).replace(/\r/g, '').split('\n')
  .map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\s+$/, '');

// Read the live data out of index.html rather than restating it here, so that
// editing a drill and forgetting to re-verify it shows up as a failure.
function readApp() {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true,
    url: 'https://sadib1392.github.io/coding-practice/',
    beforeParse(win) {
      if (!win.matchMedia) win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
    },
  });
  const w = dom.window;
  const grab = (expr) => JSON.parse(w.eval(`JSON.stringify(${expr})`));
  const data = { ladder: grab('LADDER.r'), bank: grab('BANK.r'), lessons: grab('LESSONS.r') };
  dom.window.close();
  return data;
}

const { ladder, bank, lessons } = readApp();
const V = makeChecker('RPRACTICE');
const capture = process.argv.includes('--capture');
const captured = {};

// ---- 1. shape: every ladder concept taught and drilled ----
V.check('LADDER.r matches the 15 expected concepts', ladder.join(' | '), LADDER_R.join(' | '));
for (const c of LADDER_R) {
  const L = lessons[c];
  V.checkTrue(`lesson exists: ${c}`, !!L);
  if (!L) continue;
  V.checkTrue(`lesson has all five keys: ${c}`,
    ['i', 's', 'w', 'read', 'practice'].every((k) => L[k] && L[k].length),
    ['i', 's', 'w', 'read', 'practice'].filter((k) => !(L[k] && L[k].length)).join(', ') + ' missing');
  V.checkTrue(`${c}: 6-8 syntax pairs`, (L.s || []).length >= 6 && (L.s || []).length <= 8, `has ${(L.s || []).length}`);
  V.checkTrue(`${c}: 3 gotchas`, (L.w || []).length === 3, `has ${(L.w || []).length}`);
  V.checkTrue(`${c}: 3 reading paragraphs`, (L.read || []).length === 3, `has ${(L.read || []).length}`);
  V.checkTrue(`${c}: 3 practice problems`, (L.practice || []).length === 3, `has ${(L.practice || []).length}`);
  V.checkTrue(`${c}: 3 drills`, bank.filter((d) => d.c === c).length === 3,
    `has ${bank.filter((d) => d.c === c).length}`);
}
// A drill on a concept the ladder does not list can never be reached.
for (const d of bank) V.checkTrue(`drill concept is on the ladder: ${d.t}`, LADDER_R.includes(d.c), d.c);
// The register rule, mechanically checkable in one respect.
const shout = [];
for (const d of bank) if ((d.b + d.h.join(' ')).includes('!')) shout.push('drill ' + d.t);
for (const c of LADDER_R) {
  const L = lessons[c]; if (!L) continue;
  const text = [L.i, ...L.w, ...(L.read || []), ...(L.practice || []).map((p) => p.why),
    ...L.s.map((p) => p[1])].join(' ');
  if (text.includes('!')) shout.push('lesson ' + c);
}
V.checkTrue('no exclamation marks anywhere', shout.length === 0, shout.join(', '));
// Every drill needing a package must declare it AND attach it, or it fails for
// the learner the first time they meet it.
for (const d of bank) {
  const ref = REFS[d.t] || '';
  const attaches = [...ref.matchAll(/library\(([a-zA-Z0-9.]+)\)/g)].map((m) => m[1]).sort();
  const declared = (d.pkgs || []).slice().sort();
  V.check(`pkgs declared match libraries attached: ${d.t}`, attaches.join(','), declared.join(','));
}
// Reference solutions and drills must be in exact correspondence.
const missing = bank.filter((d) => !REFS[d.t]).map((d) => d.t);
const orphan = Object.keys(REFS).filter((t) => !bank.some((d) => d.t === t));
V.checkTrue('every drill has a reference solution', missing.length === 0, missing.join(', '));
V.checkTrue('every reference solution has a drill', orphan.length === 0, orphan.join(', '));
V.checkTrue('45 drills in total', bank.length === 45, `has ${bank.length}`);

// ---- 2. execution: every stored output re-derived in WebR ----
const R = await makeR(PKGS);
// One instance runs everything, so clear the global environment between
// snippets: each drill and each problem has to stand on its own.
async function run(code) {
  await R.run('rm(list = ls())');
  const r = await R.runRaw(code);
  if (r.errored) return { out: tidy(r.output), err: r.errorLine };
  return { out: tidy(r.output), err: null };
}

for (const d of bank) {
  const ref = REFS[d.t];
  if (!ref) continue;
  const { out, err } = await run(ref);
  if (err) { V.checkTrue(`drill runs: ${d.t}`, false, err); continue; }
  captured['drill:' + d.t] = out;
  if (!capture) V.check(`drill output: ${d.t}`, out, d.o);
}
for (const c of LADDER_R) {
  const L = lessons[c];
  if (!L || !L.practice) continue;
  for (let i = 0; i < L.practice.length; i++) {
    const p = L.practice[i];
    const { out, err } = await run(p.code);
    if (err) { V.checkTrue(`practice runs: ${c} #${i + 1}`, false, err); continue; }
    captured[`practice:${c}#${i + 1}`] = out;
    if (!capture) V.check(`practice output: ${c} #${i + 1}`, out, p.out);
  }
}
await R.close();

if (capture) { console.log(JSON.stringify(captured, null, 1)); process.exit(0); }
V.done();
