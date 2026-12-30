# Every "predict the output" problem in the Python lessons: runs the code and
# compares what it prints with the answer index.html shows. Reads both from
# index.html, so an edited lesson cannot drift from its answer.
import contextlib, io, json, os, re, sys, tempfile

here = os.path.dirname(os.path.abspath(__file__))
html = open(os.path.join(here, '..', 'index.html'), encoding='utf-8').read()
start = html.index('const LESSONS = {')
at = lambda lang: re.compile(r'^\s*%s:\s*\{' % lang, re.M).search(html, start).start()
python = html[at('python'):at('javascript')]
STR = r'"(?:[^"\\]|\\.)*"'
problems = [(json.loads(c), json.loads(o)) for c, o in re.findall(r'\{code:(%s),out:(%s)' % (STR, STR), python)]
claimed = python.count('{code:')

fails = 0
if len(problems) != claimed or claimed < 36:
    fails += 1
    print(f'FAIL read {len(problems)} of {claimed} problems (at least 36 expected)')
os.chdir(tempfile.mkdtemp())
for code, want in problems:
    buf = io.StringIO()
    try:
        with contextlib.redirect_stdout(buf):
            exec(code, {'__name__': '__main__'})
        got = buf.getvalue().rstrip('\n')
    except Exception as ex:
        got = buf.getvalue() + f'{type(ex).__name__}: {ex}'
    ok = got == want
    fails += not ok
    print('ok  ' if ok else 'FAIL', repr(code[:60]))
    if not ok:
        print('     got: ', repr(got))
        print('     want:', repr(want))
print(f'{len(problems)} problems,', f'{fails} FAILED' if fails else 'all match')
sys.exit(1 if fails else 0)
