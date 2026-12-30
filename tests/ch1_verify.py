# Every example shown in book/ch01.js, run and compared with the output the
# chapter prints under it. The examples are read from the chapter file, so an
# edit to one without the other fails here.
import builtins, contextlib, io, json, os, re, sys
from solutions import sol

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '..', 'book', 'ch01.js'), encoding='utf-8').read()
STR = r'"(?:[^"\\]|\\.)*"'
blocks = [json.loads(b) for b in re.findall(r'\["code",(%s)' % STR, src)]
exercises = [(json.loads(t), json.loads(o)) for t, o in re.findall(r'\{ c:%s, t:(%s).*?\n\s*o:(%s)' % (STR, STR, STR), src, re.S)]

fails = 0
def check(label, got, want):
    global fails
    ok = got == want
    fails += not ok
    print('ok  ' if ok else 'FAIL', label)
    if not ok:
        print('     got: ', repr(got))
        print('     want:', repr(want))

def printed(code, answers=()):
    buf, left, real = io.StringIO(), iter(answers), builtins.input
    builtins.input = lambda prompt='': next(left)
    try:
        with contextlib.redirect_stdout(buf):
            exec(code, {'__name__': '__main__'})
    finally:
        builtins.input = real
    return buf.getvalue().rstrip('\n')

# Shell examples: each >>> line, then what the shell answers.
ns, shell = {}, [b for b in blocks if b.startswith('>>> ')]
for b in shell:
    for part in re.split(r'^>>> ', b, flags=re.M)[1:]:
        line, _, want = part.partition('\n')
        try:
            try:
                value = eval(line, ns)
                got = '' if value is None else repr(value)
            except SyntaxError:
                exec(line, ns)
                got = ''
        except Exception as ex:
            got = f'{type(ex).__name__}: {ex}'
        check('>>> ' + line, got, want.rstrip('\n'))

# The first program, and the sample run below it (the reader types Al and 4).
scripts = [b for b in blocks if not b.startswith('>>> ')]
check('one program and its sample run', len(scripts), 2)
check('hello.py', printed(scripts[0], ['Al', '4']), scripts[1])

check('four exercises', len(exercises), 4)
for title, want in exercises:
    check('exercise: ' + title, printed(sol('ch01', title)), want)

# Values the ten questions and their answers rely on.
for expr, want in [("'spam' + 'spamspam'", "'spamspamspam'"), ("'spam' * 3", "'spamspamspam'"), ("len('automate')", '8'),
                   ("str(99)", "'99'"), ("int('99')", '99'), ('int(7.9)', '7'), ('float(7)', '7.0'),
                   ("'I ate ' + str(99) + ' burritos'", "'I ate 99 burritos'")]:
    check('question: ' + expr, repr(eval(expr)), want)
try:
    "I ate " + 99
    check('question: text + number', 'no error', 'TypeError')
except TypeError:
    check('question: text + number', 'TypeError', 'TypeError')
sys.exit(1 if fails else 0)
