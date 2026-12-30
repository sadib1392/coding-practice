// Every "predict the output" problem in the JavaScript lessons: runs the code
// through the app's own runner and compares what it prints with the answer the
// lesson shows. Needs jsdom.  node tests/js_practice_verify.mjs
import { JSDOM } from 'jsdom';
import fs from 'fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const { window: w } = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://sadib1392.github.io/coding-practice/' });
const lessons = w.eval('LESSONS.javascript'), same = w.eval('sameOutput');
let n = 0, bad = 0;
for (const c of w.eval('LADDER.javascript')) {
  const ps = lessons[c].practice || [];
  if (ps.length < 3) { bad++; console.log(`FAIL ${c}: ${ps.length} problems, 3 expected`); }
  for (const p of ps) {
    n++;
    const r = await w.runJS(p.code), got = r.ok ? r.output : [r.output, r.error].filter(Boolean).join('\n');
    const ok = same(got, p.out);
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${c}: ${JSON.stringify(p.code.slice(0, 50))}` + (ok ? '' : `\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(p.out)}`));
  }
}
console.log(`${n} problems, ${bad ? bad + ' FAILED' : 'all match'}`);
process.exit(bad ? 1 : 0);
