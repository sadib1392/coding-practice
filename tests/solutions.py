# Reference solutions live in book_solutions.js, the same file the app shows
# them from, so the verify scripts and the app cannot drift apart.
import json, os
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'book_solutions.js'), encoding='utf-8').read()
_all = json.loads(_src[_src.index('window.BOOK_SOLUTIONS = ') + len('window.BOOK_SOLUTIONS = '):].rstrip().rstrip(';'))


def sol(chapter, title):
    return _all[chapter + '|' + title]
