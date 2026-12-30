// The line a JavaScript error is pinned to, in a real engine. Each browser
// writes its stack traces its own way, so run it on both:
//   node tests/js_error_check.mjs            BROWSER=webkit node tests/js_error_check.mjs
import { open, checker } from './browser.mjs';
const { check, done } = checker('JS ERROR CHECK');
const { browser, url, close } = await open();
const p = await browser.newPage({ serviceWorkers: 'block' }); await p.goto(url);
const cases = [
  ['a name that does not exist', 'const a = 1;\nconsole.log(a);\nconsole.log(b);', 3],
  ['a method on undefined', 'const list = [1];\n\nconst x = list[4];\nx.toFixed(1);', 4],
  ['thrown inside a function', 'function half(n) {\n  if (n % 2) throw new Error("odd");\n  return n / 2;\n}\nconsole.log(half(4));\nconsole.log(half(3));', 2],
  ['thrown in a callback', '[1, 2].forEach((n) => {\n  if (n === 2)\n    null.x;\n});', 3],
  ['thrown after an await', 'const wait = () => new Promise((r) => setTimeout(r, 20));\nawait wait();\nundefined.y;', 3],
  ['thrown by a built-in', 'const t = "{oops";\nJSON.parse(t);', 2],
  ['a constant reassigned', 'const c = 1;\nc = 2;', 2],
];
for (const [label, code, line] of cases) {
  const r = await p.evaluate((c) => runJS(c), code);
  check(!r.ok && r.line === line, `${label}: line ${line}` + (r.line === line ? '' : `, got ${r.line} (${r.error})`));
}
const loop = await p.evaluate(() => runJS('console.log("before"); while (true) {}'));
check(loop.stopped, 'an endless loop is stopped');
const syn = await p.evaluate(() => runJS('const x = ;'));
check(!syn.ok && /SyntaxError/.test(syn.error), 'a syntax error says so: ' + syn.error);
await close(); done();
