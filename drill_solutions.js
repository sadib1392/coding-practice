// Worked solutions for the drill bank, keyed "lang|title". Each one is run by
// tests/drill_verify.mjs, which fails if its output differs from the drill's
// expected output, so a solution shown in the app is known to pass.
// The app offers one only after two real failed runs of that drill.
window.DRILL_SOLUTIONS = {
  // ---------- python ----------
  "python|Receipt total": `coffee = 4.99
lunch = 12.50
snack = 3.25
total = coffee + lunch + snack
print(f"\${total:.2f}")`,
  "python|Seconds to clock": `secs = 3725
hours = secs // 3600
minutes = secs % 3600 // 60
seconds = secs % 60
print(f"{hours}:{minutes:02d}:{seconds:02d}")`,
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

tally = Tally()
tally.add()
tally.add()
tally.add()
print(tally.total())`,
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

rect = Rect(3, 4)
print(rect)
print(rect.area())`,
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
  "python|Share of the bill": `bill = 86.40
tip = 0.18
people = 4
each = bill * (1 + tip) / people
print(f"{each:.2f}")`,
  "python|Text into numbers": `width = '12'
height = '7.5'
area = int(width) * float(height)
print(area)
print(type(area).__name__)`,
  "python|Clean the name": `raw = '  aDA   lovelace '
print(' '.join(raw.split()).title())`,
  "python|Line up the prices": `items = [('tea', 3.5), ('sandwich', 11.25), ('cake', 4)]
for name, price in items:
    print(f"{name:<10}{price:>7.2f}")`,
  "python|Hide the card": `card = '4929123456781234'
print('*' * (len(card) - 4) + card[-4:])`,
  "python|Ticket price": `age = 67
member = True
if age < 12:
    price = 5
elif age >= 65:
    price = 8
else:
    price = 12
if member:
    price -= 2
print(price)`,
  "python|Fizz or buzz": `for n in [9, 10, 15, 7]:
    if n % 3 == 0 and n % 5 == 0:
        print('fizzbuzz')
    elif n % 3 == 0:
        print('fizz')
    elif n % 5 == 0:
        print('buzz')
    else:
        print(n)`,
  "python|Save up": `goal = 400
saved = 0
weeks = 0
while saved < goal:
    saved += 75
    weeks += 1
print(f"{weeks} weeks, {saved} saved")`,
  "python|Stop at quit": `words = ['red', 'blue', 'quit', 'green']
for word in words:
    if word == 'quit':
        break
    print(word)
print('stopped')`,
  "python|Add the digits": `n = 48215
total = 0
while n > 0:
    total += n % 10
    n //= 10
print(total)`,
  "python|Keep the order": `names = ['bo', 'ana', 'bo', 'cy', 'ana']
unique = []
for name in names:
    if name not in unique:
        unique.append(name)
print(unique)`,
  "python|Shortest first": `words = ['pear', 'fig', 'banana', 'kiwi']
print(sorted(words, key=len))
print(words)`,
  "python|Best score": `scores = {'ana': 82, 'bo': 91, 'cy': 77}
best = max(scores, key=scores.get)
print(best, scores[best])`,
  "python|Group by letter": `words = ['apple', 'avocado', 'beet', 'cherry', 'corn']
groups = {}
for word in words:
    groups.setdefault(word[0], []).append(word)
print(groups)`,
  "python|Low and high": `def spread(nums):
    return min(nums), max(nums)

low, high = spread([8, 3, 11, 6])
print(f"{low} to {high}")`,
  "python|Default size": `def order(drink, size='medium'):
    return f"{size} {drink}"

print(order('tea'))
print(order('coffee', size='large'))`,
  "python|Label each score": `scores = [55, 72, 49, 90]
print(['pass' if s >= 60 else 'fail' for s in scores])`,
  "python|Lengths by word": `words = ['sun', 'planet', 'moon']
print({w: len(w) for w in words})`,
  "python|Add to the log": `with open('log.txt', 'w') as f:
    f.write('start\\n')
with open('log.txt', 'a') as f:
    f.write('stop\\n')
with open('log.txt') as f:
    print(f.read().strip())`,
  "python|Missing key": `prices = {'tea': 3, 'cake': 5}
for item in ['tea', 'pie', 'cake']:
    try:
        print(prices[item])
    except KeyError:
        print(f"no price for {item}")`,
  "python|Raise your own": `def set_age(n):
    if n < 0:
        raise ValueError('age cannot be negative')
    return n

print(set_age(30))
try:
    set_age(-1)
except ValueError as e:
    print(e)`,
  "python|Dog is an animal": `class Animal:
    def __init__(self, name):
        self.name = name

    def speak(self):
        return f"{self.name} makes a sound"

class Dog(Animal):
    def speak(self):
        return f"{self.name} barks"

print(Animal('Cat').speak())
print(Dog('Rex').speak())`,
  "python|Countdown generator": `def countdown(n):
    while n > 0:
        yield n
        n -= 1

for value in countdown(3):
    print(value)`,
  "python|First big square": `print(next(n * n for n in range(1, 100) if n * n > 200))`,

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
const counts = {};
for (const pet of pets) counts[pet.type] = (counts[pet.type] || 0) + 1;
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
  "javascript|Name the types": `for (const v of [42, 'hi', true, undefined, null]) {
  console.log(typeof v);
}`,
  "javascript|Two-line label": `const name = 'Ada';
const items = ['pen', 'ink'];
console.log(\`Order for \${name}
\${items.length} items: \${items.join(', ')}\`);`,
  "javascript|Sort the numbers": `const nums = [10, 9, 100, 1];
console.log([...nums].sort((a, b) => a - b));
console.log(nums);`,
  "javascript|List the entries": `const stock = {pens: 4, ink: 0, paper: 12};
for (const [name, count] of Object.entries(stock)) {
  if (count > 0) console.log(\`\${name}: \${count}\`);
}`,
  "javascript|Add any number": `const sum = (...nums) => nums.reduce((total, n) => total + n, 0);
console.log(sum(1, 2, 3));
console.log(sum());`,
  "javascript|Names in stock": `const items = [{name: 'tea', qty: 3}, {name: 'jam', qty: 0}, {name: 'oats', qty: 8}];
console.log(items.filter(i => i.qty > 0).map(i => i.name.toUpperCase()));`,
  "javascript|Rename and default": `const settings = {theme: 'dark'};
const {theme: mode, size = 14} = settings;
console.log(mode, size);`,
  "javascript|Catch the failure": `const load = ok => new Promise((resolve, reject) => {
  if (ok) resolve('data');
  else reject(new Error('no signal'));
});
load(false)
  .catch(e => console.log(e.message))
  .finally(() => console.log('finished'));`,
  "javascript|All at once": `const wait = (ms, value) => new Promise(r => setTimeout(() => r(value), ms));
const results = await Promise.all([wait(200, 'a'), wait(100, 'b')]);
console.log(results);`,
  "javascript|Remember the answers": `function memo(fn) {
  const seen = new Map();
  return n => {
    if (!seen.has(n)) seen.set(n, fn(n));
    return seen.get(n);
  };
}
const square = memo(n => { console.log('working'); return n * n; });
console.log(square(4));
console.log(square(4));`,
};
