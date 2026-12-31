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
// Each common mistake gets its own sentence, in this engine's wording.
const notes = [
  ['b', 'never seen'], ['console.log(a); const a = 1', 'above the line'], ['const c = 1; c = 2', 'needs let'],
  ['let x; x.toUpperCase()', 'undefined or null'], ['null.x', 'undefined or null'], ['const {a} = undefined', 'undefined or null'],
  ['(5).foo()', 'not a function'], ['[1].map(2)', 'not a function'], ['for (const x of 5) {}', 'not a list'],
  ['const s = "abc', 'could not read'], ['if (true) {', 'never closed'], ['let a = 1; let a = 2', 'declared twice'],
  ['JSON.parse("{a")', 'valid JSON'], ['[].reduce((a, b) => a + b)', 'starting value'], ['const f = () => { await 5; }', 'marked async'], ['function f() { f() } f()', 'calling itself'], ['new Array(-1)', 'outside what'],
];
for (const [code, want] of notes) {
  const r = await p.evaluate(async (c) => { const x = await runJS(c); return [x.error, (explainError('javascript', x, c) || [])[1]]; }, code);
  check((r[1] || '').includes(want), `${code}  "${want}"` + ((r[1] || '').includes(want) ? '' : `, got: ${r}`));
}
const loop = await p.evaluate(() => runJS('console.log("before"); while (true) {}'));
check(loop.stopped, 'an endless loop is stopped');
const syn = await p.evaluate(() => runJS('const x = ;'));
check(!syn.ok && /SyntaxError/.test(syn.error), 'a syntax error says so: ' + syn.error);
await close(); done();
