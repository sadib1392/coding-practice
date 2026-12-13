// Drill verification: every stored Python and JavaScript drill answer is
// re-derived by running a reference solution.
//
// WHY: BANK.python and BANK.javascript claim an exact expected output for each
// drill. The learner writes the code, so index.html holds no solution to run;
// the reference solutions live here, in REFS, keyed by "lang|title". Drift in
// either direction fails: a drill with o != null and no reference, a reference
// with no drill, or a reference whose output does not match the stored o under
// the app's own grading comparison, sameOutput().
//
// Python runs on Python 3.12 (the version Pyodide 0.26.4 ships), found the same
// way as tests/run_all.mjs. Each Python solution runs isolated (-I) in a fresh
// temporary directory, so the file I/O drills never write into the repo.
// JavaScript runs through a replica of the app's runJS: an async wrapper, the
// same console fmt, and the same 700 ms wait for delayed output.
//
// Needs: npm install jsdom, and Python 3.12.
// Run from the repo root:  node tests/drill_verify.mjs
import { JSDOM } from 'jsdom';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const REFS = {
  // ---------- python ----------
  "python|Receipt total": `a = 4.99
b = 12.50
c = 3.25
total = a + b + c
print("$" + format(total, ".2f"))`,
  "python|Seconds to clock": `secs = 3725
h = secs // 3600
m = secs % 3600 // 60
s = secs % 60
print(f"{h}:{m:02d}:{s:02d}")`,
  "python|Initials": `full_name = 'ada lovelace'
parts = full_name.split()
print(parts[0][0].upper() + "." + parts[1][0].upper() + ".")`,
  "python|Reverse the words": `s = 'code every single day'
print(' '.join(s.split()[::-1]))`,
  "python|Grade band": `score = 73
if score >= 90:
    print('A')
elif score >= 80:
    print('B')
elif score >= 70:
    print('C')
else:
    print('F')`,
  "python|Leap year": `year = 1900
print((year % 4 == 0 and year % 100 != 0) or year % 400 == 0)`,
  "python|Countdown": `for n in range(10, 0, -1):
    print(n)
print("Liftoff")`,
  "python|Multiples sum": `total = 0
for n in range(30):
    if n % 3 == 0 or n % 5 == 0:
        total += n
print(total)`,
  "python|Second largest": `nums = [4, 17, 9, 17, 2]
print(sorted(set(nums))[-2])`,
  "python|Running total": `nums = [3, 1, 4, 1, 5]
total = 0
out = []
for n in nums:
    total += n
    out.append(total)
print(out)`,
  "python|Word count": `text = 'the cat the dog the bird'
counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1
print(counts)`,
  "python|Flip it": `ages = {'ana': 31, 'bo': 27}
print({v: k for k, v in ages.items()})`,
  "python|Celsius converter": `def c_to_f(c):
    return c * 9 / 5 + 32

print(round(c_to_f(37), 1))`,
  "python|Prime check": `def is_prime(n):
    if n < 2:
        return False
    for i in range(2, int(n ** 0.5) + 1):
        if n % i == 0:
            return False
    return True

print(is_prime(91))`,
  "python|Squares of evens": `nums = [1, 2, 3, 4, 5, 6]
print([n ** 2 for n in nums if n % 2 == 0])`,
  "python|Flatten": `rows = [[1, 2], [3, 4], [5]]
print([v for row in rows for v in row])`,
  "python|Write then read": `with open('notes.txt', 'w') as f:
    f.write('red\\ngreen\\nblue\\n')
with open('notes.txt') as f:
    print(len(f.read().splitlines()))`,
  "python|Safe divide": `def divide(a, b):
    try:
        return a / b
    except ZeroDivisionError:
        print('undefined')
        return None

divide(10, 0)
print(divide(10, 4))`,
  "python|Tolerant parse": `vals = ['3', 'x', '7']
total = 0
for v in vals:
    try:
        total += int(v)
    except ValueError:
        pass
print(total)`,
  "python|Counter class": `class Tally:
    def __init__(self):
        self.count = 0

    def add(self):
        self.count += 1

    def total(self):
        return self.count

t = Tally()
t.add()
t.add()
t.add()
print(t.total())`,
  "python|Even generator": `def evens(n):
    for i in range(n):
        yield i * 2

print(list(evens(5)))`,
  // new python drills
  "python|Halve to one": `n = 100
steps = 0
while n > 1:
    n = n // 2
    steps += 1
    print(n)
print(f"{steps} steps")`,
  "python|Big number, small format": `n = 1234567.891
ratio = 0.4567
order = 42
print(f"{n:,.2f}")
print(f"{ratio:.1%}")
print(f"#{order:05d}")`,
  "python|Words in a file": `with open('poem.txt', 'w') as f:
    f.write('the quick brown fox\\njumps over\\nthe lazy dog\\n')
with open('poem.txt') as f:
    text = f.read()
print(len(text.splitlines()))
print(len(text.split()))`,
  "python|Sum the file": `with open('nums.txt', 'w') as f:
    for n in [4, 10, 7, 9]:
        f.write(f"{n}\\n")
total = 0
with open('nums.txt') as f:
    for line in f:
        total += int(line)
print(total)`,
  "python|No overdraft": `class Account:
    def __init__(self):
        self.balance = 0
    def deposit(self, amount):
        self.balance += amount
    def withdraw(self, amount):
        if amount > self.balance:
            return False
        self.balance -= amount
        return True
acct = Account()
acct.deposit(50)
print(acct.withdraw(20))
print(acct.withdraw(100))
print(acct.balance)`,
  "python|Printable rectangle": `class Rect:
    def __init__(self, w, h):
        self.w = w
        self.h = h

    def area(self):
        return self.w * self.h

    def __str__(self):
        return f"Rect {self.w}x{self.h}"

r = Rect(3, 4)
print(r)
print(r.area())`,
  "python|Fibonacci generator": `def fib(n):
    a, b = 0, 1
    for _ in range(n):
        yield a
        a, b = b, a + b

print(list(fib(8)))`,
  "python|Next by hand": `it = iter(['a', 'b', 'c'])
print(next(it))
print(next(it))
print(next(it))
print(next(it, 'done'))`,

  // ---------- javascript ----------
  "javascript|Swap without temp": `let a = 1, b = 2;
[a, b] = [b, a];
console.log(a, b);`,
  "javascript|Coercion trap": `console.log('5' === 5);
console.log('5' == 5);`,
  "javascript|Title case": `const first = 'ada', last = 'lovelace';
const cap = s => s[0].toUpperCase() + s.slice(1);
console.log(\`\${cap(first)} \${cap(last)}\`);`,
  "javascript|Unique sorted": `const nums = [5, 3, 5, 1, 3];
console.log([...new Set(nums)].sort((a, b) => a - b));`,
  "javascript|Chunk it": `const nums = [1, 2, 3, 4, 5];
const out = [];
for (let i = 0; i < nums.length; i += 2) out.push(nums.slice(i, i + 2));
console.log(out);`,
  "javascript|Count by key": `const pets = [{type: 'cat'}, {type: 'dog'}, {type: 'cat'}];
const counts = pets.reduce((acc, p) => { acc[p.type] = (acc[p.type] || 0) + 1; return acc; }, {});
console.log(counts);`,
  "javascript|Multiplier factory": `const make = n => x => x * n;
console.log(make(3)(7));`,
  "javascript|Total paid": `const orders = [{amt: 20, paid: true}, {amt: 15, paid: false}, {amt: 30, paid: true}];
console.log(orders.filter(o => o.paid).reduce((s, o) => s + o.amt, 0));`,
  "javascript|Longest word": `const s = 'never stop shipping small things';
console.log(s.split(' ').reduce((a, b) => b.length > a.length ? b : a));`,
  "javascript|Pull it apart": `const user = {name: 'Ada', addr: {city: 'London'}};
const { name, addr: { city } } = user;
console.log(name, city);`,
  "javascript|Delayed log": `const wait = ms => new Promise(r => setTimeout(r, ms));
wait(300).then(() => console.log('done'));`,
  "javascript|In sequence": `const wait = ms => new Promise(r => setTimeout(r, ms));
console.log('one');
await wait(200);
console.log('two');`,
  "javascript|Private counter": `function counter() {
  let n = 0;
  return { inc: () => n++, value: () => n };
}
const c = counter();
c.inc();
c.inc();
console.log(c.value());`,
  // new javascript drills
  "javascript|Price tag": `const item = 'lamp';
const price = 24.5;
const qty = 2;
console.log(\`\${qty} x \${item} = $\${(price * qty).toFixed(2)}\`);`,
  "javascript|Merge settings": `const defaults = {theme: 'light', size: 12, lang: 'en'};
const user = {size: 16};
const merged = {...defaults, ...user};
console.log(merged);
console.log(defaults.size);`,
  "javascript|Default greeting": `const greet = (name, greeting = 'Hello') => \`\${greeting}, \${name}\`;
console.log(greet('Ada'));
console.log(greet('Ada', 'Hi'));
console.log(greet('Bo', undefined));`,
  "javascript|First and rest": `const scores = [10, 20, 30, 40];
const [first, ...rest] = scores;
console.log(first);
console.log(rest.join(','));`,
  "javascript|Chain the steps": `Promise.resolve(2)
  .then(x => x * 3)
  .then(x => x + 1)
  .then(x => console.log(x));`,
  "javascript|Await twice": `const wait = ms => new Promise(r => setTimeout(r, ms));
async function double(x) {
  await wait(100);
  return x * 2;
}
const a = await double(5);
const b = await double(a);
console.log(\`\${a} \${b}\`);`,
  "javascript|Run once": `function once(fn) {
  let done = false, result;
  return () => {
    if (!done) { result = fn(); done = true; }
    return result;
  };
}
const init = once(() => { console.log('setup'); return 42; });
console.log(init());
console.log(init());`,
};

function findPython() {
  const tries = [process.env.PYTHON, 'python3.12', path.join(process.env.HOME || '', '.local/bin/python3.12'), 'python3'].filter(Boolean);
  for (const p of tries) {
    const r = spawnSync(p, ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === '3.12') return p;
  }
  return null;
}
const py = findPython();
if (!py) { console.log('Python 3.12 not found. Install it, or set PYTHON=/path/to/python3.12.'); process.exit(2); }

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true,
  url: 'https://sadib1392.github.io/coding-practice/',
  beforeParse(win) {
    win.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
  },
});
const w = dom.window;
const same = w.eval('sameOutput');
const BANK = w.eval('BANK');

function runPy(code) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'drillv-'));
  try {
    const r = spawnSync(py, ['-I', '-c', code], { encoding: 'utf8', timeout: 10000, input: '', cwd });
    return r.status === 0 ? { ok: true, out: r.stdout } : { ok: false, out: r.stdout + r.stderr };
  } finally { fs.rmSync(cwd, { recursive: true, force: true }); }
}

// Replica of the app's runJS (index.html): same fmt, async wrapper, 700 ms wait.
async function runJs(code) {
  const out = [];
  const fmt = v => {
    if (typeof v === 'string') return v;
    if (v === undefined) return 'undefined';
    if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v);
    if (typeof v === 'bigint') return v + 'n';
    if (typeof v === 'symbol') return v.toString();
    if (typeof v === 'function') return `[Function: ${v.name || '(anonymous)'}]`;
    if (v instanceof Error) return `${v.name}: ${v.message}`;
    if (v instanceof Map) return `Map(${v.size}) {${[...v].map(([k, x]) => fmt(k) + ' => ' + fmt(x)).join(', ')}}`;
    if (v instanceof Set) return `Set(${v.size}) {${[...v].map(fmt).join(', ')}}`;
    try { const j = JSON.stringify(v); return j === undefined ? String(v) : j; } catch (e) { return String(v); }
  };
  const shim = { log: (...a) => out.push(a.map(fmt).join(' ')), error: (...a) => out.push(a.map(fmt).join(' ')), warn: () => {}, info: (...a) => out.push(a.map(fmt).join(' ')) };
  try {
    const fn = new Function('console', `return (async()=>{\n${code}\n})()`);
    await fn(shim);
    await new Promise(r => setTimeout(r, 700));
    return { ok: true, out: out.join('\n') };
  } catch (e) { return { ok: false, out: out.join('\n') + '\n' + String(e.message || e) }; }
}

let fails = 0, ran = 0;
const seen = new Set();
const jobs = [];
for (const lang of ['python', 'javascript']) {
  for (const x of BANK[lang] || []) {
    const key = `${lang}|${x.t}`;
    if (seen.has(key)) { console.log(`  FAIL: duplicate drill title ${key}`); fails++; continue; }
    seen.add(key);
    if (x.o == null) continue;
    if (!(key in REFS)) { console.log(`  FAIL: ${key} has an expected output but no reference solution`); fails++; continue; }
    jobs.push({ lang, key, x });
  }
}
for (const key of Object.keys(REFS))
  if (!seen.has(key)) { console.log(`  FAIL: reference ${key} matches no drill in BANK`); fails++; }

// JS jobs each wait 700 ms, so run them concurrently; Python runs in turn.
const results = await Promise.all(jobs.map(async j => ({ ...j, r: j.lang === 'python' ? runPy(REFS[j.key]) : await runJs(REFS[j.key]) })));
for (const { key, x, r } of results) {
  ran++;
  if (!r.ok) { console.log(`  FAIL: ${key} reference solution errored:\n${r.out}`); fails++; continue; }
  if (!same(r.out, x.o)) {
    console.log(`  FAIL: ${key}\n    expected: ${JSON.stringify(x.o)}\n    got:      ${JSON.stringify(r.out.replace(/\n$/, ''))}`);
    fails++;
  }
}
console.log(`${ran} drill answers re-derived by execution; ${fails} problem(s)`);
process.exit(fails ? 1 : 0);
