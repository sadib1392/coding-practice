# Practice Log — project context

This file is the session handoff. It carries the full working context from the
remote Claude Code sessions that built this app, so any local session can pick
up exactly where they left off. Keep it updated when architecture or
constraints change.

## What this is

A self-contained coding-practice PWA for a beginner (the repo owner) practising
~15 minutes a day. Python is the priority language; JavaScript, R, and Mermaid
are secondary. Live at **https://sadib1392.github.io/coding-practice/**,
deployed automatically by `.github/workflows/deploy-pages.yml` on every push to
`main` (it also enables Pages itself — no manual settings step).

Three things distinguish it from a flashcard app:

1. **Correctness is decided by executing the code**, not by opinion. Python
   runs on Pyodide, R runs on WebR, JavaScript runs in the browser engine — all
   WASM/native, CDN-loaded on demand. Output is diffed (via `norm()`) against an
   exact expected string.
2. **It works offline.** Service worker precaches the shell; footer buttons
   save the Python engine (~6 MB) and the R engine with every package the book
   uses (~65 MB) for use with no signal.
3. **Teaching comes before drilling.** Concept lessons with readings and
   warm-up problems, plus a chapter-by-chapter book course.
4. **Progress is gamified.** XP, levels, a daily goal, streaks, hearts, daily
   quests, badges, and a Duolingo-style chapter path. The rewards hang off real
   verified work — passing an exercise means the code ran and matched.

Non-goals, deliberately: no accounts, no backend, no build step, no npm
runtime dependencies, no analytics, no sync.

## Files

```
index.html              the entire app: markup, CSS, JS, lessons, exercises, game
book/ch01.js …ch24.js   Python book chapters (Automate the Boring Stuff, 3e)
book/r01.js …r29.js     R book chapters (R for Data Science, 2e)
sw.js                   service worker: shell precache + Pyodide/WebR runtime cache
manifest.webmanifest    PWA manifest
icon-*.png, apple-touch-icon.png
drill_solutions.js      one worked solution per drill, shown after grading
book_solutions.js       one per book exercise, R drill and Mermaid drill
tests/                  see "Testing"; run_all.mjs runs everything
.github/workflows/deploy-pages.yml   auto-deploy to GitHub Pages
```

## Current state (as of 2026-12-30)

Work reaches `main` through one rolling PR; check `git log origin/main` for
what is live. What the app does:

- **Concept ladder practice** (original app): `LANGS` / `LADDER` / `BANK` /
  `LESSONS`, graded drills, streaks, ledger, offline queue for Python.
- **Lessons** for all 42 ladder concepts (12 py / 10 js / 15 r / 5 mermaid):
  intro `i`, syntax pairs `s`, gotchas `w`.
- **Extended lessons cover all four languages** (42 concepts): every concept
  has `read` (3+ paragraphs) and `practice` (3 problems). Verification per
  language: Python via python3, R via WebR, **JS via a harness replicating the
  runJS console shim exactly** (strings raw, everything else JSON.stringify —
  arrays print as [1,2,3]; see tests/js_practice_verify.mjs), **Mermaid via
  real mermaid.parse verdicts captured in Chromium** (tests/mmd_verify.mjs;
  practice is predict-the-verdict, and two verdicts are deliberately
  "surprisingly VALID": bare state names and the old stateDiagram header).
- **R ladder is 15 concepts** covering base R and the tidyverse, with 3 BANK
  drills each (45). Every R drill carries a real expected output captured from
  WebR — they were all `o:null` before R could execute.
- **Predictions are checked**: under each lesson problem you write what the code
  prints and `checkPrediction()` compares it (curly quotes from a phone keyboard,
  spacing and R's `[1]` are forgiven). Mermaid problems have It parses / It fails.
  Kept in memory (`predMem`), stored nowhere, no XP.
- **Text highlighting**: select prose in lessons or book → floating Highlight
  button → saved as character-offset ranges in `S.highlights`, keyed per prose
  block; tap a highlight to remove. Survives reload.
- **Two book courses** (BOOK tab shows the book for the current language tab):
  - **Python** — *Automate the Boring Stuff with Python* (3e), Al Sweigart.
    **All 24 chapters complete** (ch01–ch24).
  - **R** — *R for Data Science* (2e), Wickham/Çetinkaya-Rundel/Grolemund.
    **All 29 chapters complete** (r01–r29).
  Both use **original lesson text** (see "Book content policy"). Every chapter
  has 6–9 sections, exactly 10 reveal-answer questions, and exactly 4 graded
  exercises mapped to that language's ladder concepts. R chapters may carry a
  `pkgs` array naming the WebR packages their exercises need. Per-section
  mark-as-read, progress meters, a "pick up where you left off" card, and a
  chapter path with crowns.
- **3e chapter map differs from older editions** (verified against the live
  3e TOC): ch2 is if-else only (truthiness moved to ch3), ch3 Loops, ch4
  Functions, ch5 Debugging, ch6 Lists, ch7 Dictionaries, ch8 Strings, ch9
  Regex, ch10 Files, ch11 Organizing Files, ch12 CLI Programs, ch13 Web
  Scraping, ch14 Excel, ch15 Google Sheets, ch16 SQLite, ch17 PDF/Word,
  ch18 CSV/JSON/XML, ch19 Time/Scheduling, ch20 Email/Texts/Push, ch21
  Graphs/Images, ch22 OCR, ch23 Keyboard/Mouse, ch24 TTS/Speech.
- **Third-party-library chapters (13–15, 17, 19–24) follow a strict
  honesty policy**: the library workflow is taught with an in-chapter
  disclosure note (desktop Python only — cannot run in this app), library
  calls whose output could not be honestly captured are shown output-free
  (never fabricated), outputs that ARE shown were captured from real runs
  in scratch venvs (bs4, openpyxl, pypdf/python-docx, Pillow/Matplotlib),
  and every graded exercise is stdlib-only so it runs in Pyodide. ch16
  (sqlite3) and ch18 (csv/json/xml) are stdlib and fully runnable in-app.
- **Chapters are NOT gated** — any chapter can be started at any time. The
  owner has been offered locked progression and hasn't asked for it.
- **Write-in question answers** (owner's July 27 ask): every book question has
  a `textarea.qans` above its Reveal button; answers persist in `S.book.ans`
  and restore on reload. They save 0.7s after typing stops, on change, on
  reveal, and are flushed on `visibilitychange`/`pagehide` (a phone can drop
  the page before a blur). A "Saved" label confirms each one.
- **Failed-exercise feedback** (owner's July 27 ask): when a book exercise is
  proven wrong **by execution** (never on a static/queued grade), the grade
  card appends a WHERE TO LOOK hint naming the chapter — and the exact section
  plus a tie-back sentence when the exercise carries `sec`/`fb` — with a
  "Reread" button that jumps there. **Every exercise in all 53 chapters
  carries `sec`/`fb`, and every question carries `sec`** (backfilled
  2026-10-19); `shape_check` now requires them. Reread from an exercise shows
  a "Back to your exercise" pill; the landing section briefly highlights.
- **Missed-question pointer**: marking a question "Missed it" shows WHERE TO
  LOOK with the question's `sec` and a Reread button, plus a "Back to
  question N" pill (`showBackPill`). The ledger's "Questions to revisit" card
  lists every Missed-it question across both books (`missedQuestions()`), and
  the chapter path shows "N to revisit".
- **Drill feedback**: a wrong ladder drill points at its concept's lesson
  (opens above the task, draft kept). A MISMATCH names the first differing
  line (`firstDiff`, same normalisation as `norm`). A Python crash names the
  learner's failing line from the innermost `File "<exec>"` frame
  (`errorLine`) with a button that selects it; `runPython` keeps the
  learner's frames and drops Pyodide internals and caret-only lines.
- **Code editing** (`wireEditor`, one module for every code box): Tab /
  Shift+Tab indent, Escape releases Tab, Enter auto-indents after `:` or an
  open bracket, Ctrl/Cmd+Enter runs. On touch screens a shared `#keybar`
  (Run key first, then Tab keys and per-language symbols) sits above the
  on-screen keyboard via `visualViewport`. A focused field that ends up under
  the keyboard is scrolled back into view. Fields are 16px on touch screens
  so iOS does not zoom on focus.
- **Phone layout**: under 560px the nav is two full-width rows (languages,
  views); on touch screens every control is at least 44px; body, toasts,
  overlay, key bar and pills respect all four safe-area insets.
- `openBook()` now derives the language from the chapter id (`bookLangOf`);
  it previously forced python, which broke opening R chapters directly.
- **Question self-checks**: after revealing a book answer, "I had it" /
  "Missed it" buttons record `S.book.quiz[chId][qi]` (true/false). Score shows
  in the questions header and on the chapter path. **Self-marks pay no XP** —
  rewards hang off executed code only — and do not affect `chapterDone`.
- **Free-run code, no grading**: `runnerEl(lang,{pkgs})` renders a
  textarea + Run + output block. Placed as "Try it yourself" below every
  chapter's exercises (book language, chapter `pkgs` honored) and as a
  "Playground" card on the practice view for the current language tab. The R
  runner also auto-installs packages named in `library()`/`require()` calls.
  **Mermaid renders** from the one-file CDN build (`loadMermaid`,
  `renderMermaid`; theme follows the app theme), kept in the RUNTIME cache.
  Do not switch to the module build: Safari fetches a module's own imports past
  the service worker, so it never loads offline on an iPhone.
- **Mermaid is graded by its own parser** (`mermaid.parse`), then by required
  pieces of the diagram. A diagram that does not parse fails with the parser's
  message. The mark tops out at 4/5, because a valid diagram can still say the
  wrong thing. With no parser available the static checks apply, capped at 3/5.
- **`>>>` prompt mode**: Python "Try it yourself" boxes can echo each
  expression's value the way the book's prompt examples do.
- **Try-it buttons on book examples**: a chapter may carry `files` (sample
  files written before a run) and `noRun` (examples that cannot run in the
  app). `tests/book_run_check.mjs` runs every other example in the app.
- **Due for review** (`REVIEW_AFTER` = 10 days since the last pass, from
  `reviewDates`): listed in the ledger and mixed into drills. The ledger also
  shows 12 weeks of history and the date of the last export (`S.lastExport`).
- **No em dashes in app text.** `shape_check` fails on one.
- **Reading view**: `codeSpans()` sets code words in prose in the code font as a
  paragraph is drawn (`CODE_WORDS`; the stored text and highlight offsets do
  not change, and Safari before 16.4 gets plain text). `chapterBar()` is the bar
  that names the section you are in and jumps to others.
- **Screens open on the next step**: Practice puts an open exercise or the
  exercise button first; the Book tab puts `continueCard()` first.
- Nav is three tabs: PRACTICE / BOOK / LEDGER, plus language tabs.
- `SHELL` in `sw.js` and `APP_VERSION` in `index.html` move together with every
  shell change; `tests/sw_check.mjs` enforces it. An open app that sees a newer
  worker offers a reload.
- **Themes**: Light (default) / Dark / System, chosen in the ledger. See the
  theme constraint under "Hard constraints".

## Architecture (index.html, one script block, in order)

| Section | Contents |
|---|---|
| `LANGS` | per-language metadata; `runs` is `"native"`, `"pyodide"`, `"webr"`, or `false` |
| `LADDER` | ordered concept list per language |
| `BANK` | ladder exercises |
| `LESSONS` | lessons (`i`, `s`, `w`, `read`, `practice`) |
| book consts | `BOOKS` (python + r), `curBook()`, `bookChapters()`, `chapterById()` |
| storage | `S`, `persist()`, key `practicelog.offline.v1` |
| theme | `applyTheme()`, `resolvedTheme()`, `setTheme()`, `watchSystemTheme()`; a small script in `<head>` sets the saved theme before the first paint (reads storage, never writes) |
| game | `XP`, `levelInfo`, hearts, quests, `BADGES`, `awardXP`, `sfx`, `toast` |
| helpers | `el()`, `norm()`, `clone()` (JSON-based) |
| execution | `runPython`, `runJS`, `bootPython`, `bootR`, `runR`, `ensureRPkgs` |
| static checks | `lint`, `gradeIt` |
| actions | `teach`, `newTask`, `submit`, `logSession`, `drainQueue` |
| book actions | `openBook`, `markRead`, `startBookExercise`, `firstUnread`, `ensureBook` |
| PWA | SW registration, `cacheRuntime` |
| search | `searchBooks` (ranked, both books and every lesson), `snippet`, `drawSearch` |
| highlighting | `hlSpans`, `hlElK`/`hlEl`, `applyHighlight`, `wireHighlighting` |
| render | `render`, `renderStats`, `drawToasts`, `drawParty`, `confetti`, `renderBook`, `renderChapter`, `renderLesson`, `renderTask`, `renderRun`, `renderGrade`, `renderLedger` |

### Game mechanics (index.html, `/* ============ game ============ */`)

| Piece | Behaviour |
|---|---|
| XP | `XP` table: section 4, exercise 12 (repeat 4), drill 10, chapter 40, quest 20, goal 15. Combo adds up to +10. |
| Levels | `levelInfo(xp)`; level *l* costs `100+(l-1)*50`, so the curve widens. |
| Daily goal | `S.game.goal` (20/50/100, set in the ledger). Met once per day, pays a bonus. |
| Hearts | 5 max, one back every 20 min. A **failed graded attempt** costs one; at zero, grading is blocked but **reading is never blocked**. Fully switchable off in the ledger. |
| Quests | 3 per day, chosen from a hash of the date so a reload never reshuffles them. |
| Badges | 13 in `BADGES`, checked after every award. |
| Feedback | `sfx()` synthesises tones with WebAudio (no audio files), `buzz()` vibrates, `toast()` queues a pill, `party` drives the full-screen celebration, `confetti()` is canvas-drawn. All guarded; confetti also respects `prefers-reduced-motion`. |

The chapter path shows progression but **does not gate** chapters — the owner
asked for that explicitly. The next unfinished chapter pulses instead.

### A run in progress (rules that each came from a real bug)

- `submitRun()` captures `held` (the exercise) and `lang` before its first
  await. Search and the back gesture can change `S.lang` during a run, so
  nothing after an await may read `S.lang` or `task` to decide who gets credit.
- `runGoing()` is the guard for anything that replaces the open exercise. Call
  it first in any new function that sets `task`.
- `runPython` and `runR` each queue their runs (`pyChain`, `rChain`): one at a
  time, in order. Never call `runPythonNow` or `runRTurn` directly.
- WebR's `installPackages()` never throws, so `ensureRPkgs` asks R what it can
  find and returns the missing ones. A graded run then queues the submission.
  Pyodide's equivalent is `exec.missing`. A missing download is never a wrong
  answer.
- `drainQueue()` takes an entry out of `S.queue` before paying for it.
- Python text without a final newline waits in Python's own buffer; `flush()`
  in `pyRunner` pushes it out after every run. `sys.stdout.flush()` does not.
- A `storage` listener takes up what another tab saved, keeping this tab's
  draft. `freshen()` brings hearts, goal and streak up to date when the app is
  reopened, without redrawing anything you could be typing in.

### State shape (`S`, single localStorage key)

```js
S = {
  lang, sessions[], streak{count,last}, lastExport,
  solid{lang:[concepts]}, shaky{...},
  queue[],                          // Python submissions awaiting a runtime
                                    // entries carry book:chId|null for credit
  draft:{k,lang,book,t,code}|null,  // unsubmitted code for one exercise (k = taskKey)
  solutions{ "lang|book|title": code }, // last passing code per exercise; drills have book ""
  lessonsRead{ "lang|concept": date },  // "Mark lesson as read" (pays XP.lesson once)
  highlights{ key: [[start,end,text?],...] },  // key: "python|loops|r0" or "book|ch01|s2|b1";
                                    // text (newer ranges) lets a highlight re-find its words
  book{ last:{ch,sec}|null, read:{ch01:{0:true,...}}, ex:{ch01:["Exercise title",...]},
        ans:{ch01:{0:"the learner's written answer",...}},     // write-in question answers
        quiz:{ch01:{0:true,1:false,...}} },                    // self-check marks (no XP)
  game{ xp, day, todayXp, goal, hearts, heartTs, freezes, combo, bestCombo,
        quests:{day,items[]}, badges:{id:date}, hist:{date:xp}, goalDays,
        lastGoalDay, opts:{hearts,sound,motion,text} }   // text: "s"|"m"|"l" reading size
}
```
Day keys (`today()`) are the device's **local** date since 2026-12-12; older
UTC keys that run ahead are folded into today by `fixFutureDays()`.
`ensureGame()` backfills and rolls the day over; every game mutation still
routes through `persist()`.
`blank` defines defaults; a top-level backfill loop migrates old stored states.

### Book chapter data shape (`book/chNN.js`)

```js
window.BOOK = window.BOOK || { chapters: {} };
window.BOOK.chapters.chNN = {
  n, title, src,                       // src links to the original chapter
  blurb,
  sections: [ { t, body: [ ["p",text] | ["code",text] | ["note",text] ] } ],
  questions: [ { sec, q, a } ],        // reveal-style self-checks; sec is the
                                       // section that answers it ("Missed it")
  files, noRun,                        // optional, see "Try-it buttons" above
  exercises: [ { c, t, b, o, h:[3], book:"chNN",
                 sec, fb } ]    // BANK-shaped, graded. sec is the index of the
                                // section that teaches this exercise, fb one or
                                // two sentences on the likely mistake (never the
                                // answer or the expected output). Both feed the
                                // WHERE TO LOOK feedback in renderGrade.
                                // shape_check REQUIRES sec on every question and
                                // sec + fb on every exercise.
};
```
Exercise `c` maps to a `LADDER.python` concept so passing also advances the
ladder. `logSession` and `drainQueue` both credit `S.book.ex[chId]` on pass.

All 24 chapters exist, so there is nothing left to add. **To edit a
chapter**: change `book/chNN.js`, keep every shown output execution-true
(update `tests/chN_verify.py` and run it), run `node tests/shape_check.mjs
chNN` and `node tests/smoke3.mjs`, and bump `SHELL`. If a chapter were ever
added or removed: `<script src>` tag in index.html before the main script,
id in `BOOK_ORDER`, file in `APP_FILES` in sw.js, bump `SHELL`.

### R execution (WebR)

`bootR()` dynamically imports WebR 0.6.0 from `webr.r-wasm.org`;
`runR(code, pkgs)` installs any missing packages then runs through `captureR`
with **`captureConditions:false`**, which is deliberate: an R error then lands
in the transcript as the `Error: ...` line R itself prints (matching a real
console) instead of throwing, and `runR` flags it by spotting that line.

Runs stop after 30 seconds (`R_LIMIT_MS`), or 90 on the run that first loads a
package, and R restarts on the next run.
A failed run also carries `detail`, the full tidyverse message: WebR's
transcript has only the headline (`select(zz)` prints `Error: ` and nothing
more), so `rDetail()` runs quick failures once more with output discarded and
reads the condition. It is shown, never graded; the transcript is unchanged.
`explainError(lang, run)` adds one sentence per common mistake in Python, R and
JavaScript; `py_error_check`, `r_error_check` and `js_error_check` run each one
in the real engine. `diffReason()` does the same for a wrong output.
Offline: WebR asks for `translations/DESCRIPTION` with a HEAD request before it
starts, which a cache cannot answer, so `sw.js` answers it (`runtimeHead`).
Package lists go network first, package files cache first.

Verified facts, not assumptions:
- WebR needs **no cross-origin isolation**, so it works on GitHub Pages. Tested
  with `crossOriginIsolated === false`.
- WebR's R is **4.6.0** — local R on this machine is 4.3.2 with different
  package versions, so **never capture chapter output from local R**. Use
  `tests/rverify.mjs`, which drives the same WebR from Node.
- ggplot2 there is **4.x / S7-based**: `p$labels$x` is NULL until draw time;
  use `get_labs(p)$x`. `length(p$layers)`, `class(p$layers[[1]]$geom)[1]` and
  `nrow(p$data)` are reliable. Printing a plot object emits **no text**, so no
  exercise may end on a bare plot object.
- `geom_histogram`'s geom class is `GeomBar`; `binwidth` lives in `stat_params`.
- ggplot2 4.x does not pull in tibble — list `"tibble"` in `pkgs` if you use it.
- `library(dplyr)` prints an attach banner, and `runR` installs a chapter's
  `pkgs` but does **not** attach them, so exercises call `library()` themselves
  and use `suppressMessages()` when the graded transcript should hold only the
  learner's own output.
- dplyr there is 1.2.1, whose regroup message differs from the familiar 1.1.x
  wording. `getwd()` is `/home/web_user`; relative-path file I/O works; the
  global env and filesystem persist between Try it runs, so blocks needing a clean
  slate start with `rm(list = ls())` and file writes are idempotent.
  **Graded runs start clean**: `runRTurn` sets aside variables and attached
  packages (`R_ASIDE`), runs, then puts them back (`R_BACK`). Files stay.
- **Errors print as `Error: <message>`** — WebR drops the `Error in <call> :`
  prefix desktop R shows, and rlang's multi-line bullets do not survive
  `captureConditions:false`. To teach the full message, catch it and print
  `conditionMessage(e)` (or `conditionMessage(e$parent)` for purrr/dplyr).
  `traceback()` returns `No traceback available`. Warnings print *before* the
  value here, and carry their call even though errors do not.
- Printing a ggplot emits no text **unless drawing raises a warning**, in which
  case the warning is the entire output.

**Package availability in WebR, probed rather than assumed.** Installs: dplyr,
tidyr, tibble, ggplot2, stringr, forcats, lubridate, purrr, readr, readxl,
writexl, DBI, RSQLite, dbplyr, duckdb, jsonlite, rvest, xml2, nanoparquet,
googlesheets4, styler, lintr. **Does not install: `arrow`** — note that
`installPackages(['arrow'])` returns *without throwing* and the package is
simply absent afterwards, so check `packageVersion()` rather than trusting the
call. googlesheets4 installs but needs network plus browser OAuth, so it stays
output-free. Chapters 22 (arrow) and 24's network fetches are the only
library workflows taught output-free; everything else runs for real.

## Book content policy (important)

**Both books are original prose. Neither may be copied.**

- *Automate the Boring Stuff* (3e): the pages state no Creative Commons
  license, so its terms are unknown and no text may be copied. The site is
  reachable from local sessions and useful read-only for chapter structure.
- *R for Data Science* (2e): licensed **CC BY-NC-ND 3.0** (verified on the
  site, 2026-07-23). **ND means NoDerivatives** — a close paraphrase is a
  derivative work, so the same rule applies with the license now confirmed
  rather than merely unknown. Curriculum structure (a list of topics) is not
  copyrightable; the words are.

**Owner request on file (July 27 log): "do not deviate too much from the
original text. do not summarize."** Resolution: verbatim or near-verbatim text
cannot be added for either book under the verified terms above — that part of
the request must not be implemented by copying or close paraphrase, in any
session. What CAN honor its spirit: keep readings full prose that covers every
topic the original chapter covers (no thin summaries), keep the original-
chapter link prominent in every chapter, and deepen any section that skimps.
If the owner obtains permission from a rights holder, revisit; until then this
is settled policy, not an open question.

**All chapter text is original prose written for this app**,
following the book's chapter-by-chapter curriculum, credited to Al Sweigart
and linked to each original chapter. If the owner wants verbatim book text
embedded, first verify the 3e license terms on the site (earlier editions were
CC BY-NC-SA), then swap the data files and note changes; ShareAlike/attribution
would apply. Until verified, keep writing original text.

## Hard constraints — do not violate

- **No build step.** No npm runtime deps, no bundler. App logic stays in
  index.html; book chapters are plain data script files (this is content, not
  a module split).
- **No `localStorage` writes outside `persist()`.** One key, one writer.
- **Bump `SHELL` in sw.js** whenever the app shell (index.html, book files,
  icons) changes, or users get stale caches.
- **Do not use `structuredClone`** (broke on the owner's browser). Use `clone()`.
- **Guard every browser API** — `matchMedia`, `scrollIntoView`, `localStorage`,
  `getSelection` have all failed somewhere. Feature-detect first.
- **Themes are opt-in, never automatic.** Light is the default and keeps
  `color-scheme: light only` — the fix for the owner's device force-inverting
  the page. Dark is a designed palette under `:root[data-theme="dark"]`, chosen
  in the ledger (Light / Dark / System); only "System" consults the device.
  The `prefers-color-scheme: dark` re-assertion block still exists but every
  rule is scoped `html:not([data-theme="dark"])`, so an OS-imposed dark theme is
  still overridden while a deliberately chosen one is not. `smoke4.mjs` asserts
  a dark-preferring device does NOT darken the app on the Light setting. That
  block uses `!important`, so a new class that colours a `.card`, `pre` or
  `textarea` needs its own line there; `layout_check` compares every colour.
- **Components must not hardcode colours.** Use the semantic pairs —
  `--fill`/`--onFill` (ink-coloured buttons and pills), `--onAccent` (text on a
  teal or gold fill), `--hl`/`--onHl` (highlights), `--knobShadow`. A literal
  `#fff` on a `var(--ink)` background inverts into unreadable text in dark.
- Text contrast stays ≥ WCAG AA **in both palettes**, checked by
  `node tests/contrast_check.mjs`, which parses the variables out of index.html.
  Note: `--soft` and `--gold` were previously **below** AA (3.48:1 and 4.49:1)
  despite this file claiming otherwise, and were darkened to #69716C and
  #976708. If the owner asks for lighter muted type again, that is the tradeoff
  being requested — it is one line, but it drops below AA.
- **Every expected output must be captured by executing the code** — reference
  solutions for exercises, REPL results in readings, predict-the-output
  answers. Never write outputs from memory. `tests/ch1_verify.py` and
  `tests/practice_verify.py` show the pattern.
- Hints escalate: tier 1 nudges, tier 2 names the concept, tier 3 is
  pseudocode but **never the complete answer**.
- Lesson/book register: direct, no encouragement, no exclamation marks,
  gotchas phrased as the mistake the learner will actually make.

## Testing

**One command runs everything:** `node tests/run_all.mjs` (add `--fast` to
skip the WebR and real-browser suites). It finds Python 3.12 and prints one pass/fail table.
`tests/hint_check.mjs` fails if a tier-3 hint prints its exercise's answer or
quotes most of the solution, or if a brief leaves out a name the output needs;
`tests/sw_check.mjs` fails if a book file is missing from one of the three
lists, or shell files changed since origin/main without a SHELL bump. WebR
and Mermaid are pinned (0.6.0, 11.17.2): install `webr@0.6.0` to match.

**Checks in a real browser** (playwright-core plus Chrome, through
`tests/browser.mjs`): `layout_check` (sideways scrolling, 44px targets, text
size and contrast), `tap_check` (3,000 random taps, as a new
learner and with a long history; run it after changing navigation or a
redraw), `js_error_check`, `pyodide_check` (worker, 5 s stop, prompt mode), `mmd_grade_check`, `book_run_check` (every book example, lesson answer
and solution in the app's own runner), `ch_pyodide_check` (the chapter verify
scripts inside Pyodide) and `offline_check` (saves R, Python and Mermaid, cuts
the network, runs all three). `BROWSER=webkit` runs any of them on Safari's engine, the
one on the owner's iPhone; run it after touching a runner or the service
worker. `PYODIDE=<version>` tries a newer Pyodide without changing the app.
Playwright's `setOffline` does not cut a service worker's requests, which is
why `offline_check` uses its own proxy.

No framework; jsdom harnesses in `tests/`. Setup: `npm install jsdom webr`
(both dev-only and gitignored; `webr` drives the R verify scripts). Run the
Python verifiers with Python 3.11+ (Pyodide is 3.12): on 3.9, ch4 and ch21
fail on error-message wording that changed in 3.10/3.11, not on content.
As of 2026-12-30, repo.r-wasm.org's RSQLite build does not load on WebR 0.6.0
("could not load dynamic lib"). The app and `tests/rverify.mjs` both install
the packages in `R_UNIVERSE` (DBI and RSQLite, from r-dbi.r-universe.dev;
mixing sources breaks RSQLite) from
R-universe instead, so R ch21 runs and `rch21_verify.mjs` passes all 74
checks on 0.6.0. Keep the two `R_UNIVERSE` maps in step. If a package's
compiled library ever fails to load, the app refuses to grade (no heart) and
rch21 skips with the reason. Install all dev packages in ONE command
(`npm install jsdom webr playwright-core mermaid@11 --no-save`): a later
`--no-save` install of one package prunes the others. `tests/mmd_verify.mjs`
uses mermaid@11 (the app's version), runs from `tests/` with `tests/node_modules`
linked to the root one, and takes a local Chrome via `CHROMIUM=...`. To run
the Python verifiers with zero skips, use a Python 3.12 venv with
beautifulsoup4, openpyxl, pypdf, python-docx, pillow, matplotlib, pyperclip.
Run from repo root:

```bash
node tests/smoke.mjs    # core: renders, lesson shows, JS drill PASS 5/5, wrong answer MISMATCH
node tests/smoke2.mjs   # lessons: reading/practice sections, reveal toggle, highlight round-trip
node tests/smoke3.mjs   # book: deep flows + auto-checks EVERY wired chapter (both books)
node tests/smoke4.mjs   # game + theme: XP, hearts, quests, badges, levels, celebration
node tests/contrast_check.mjs     # WCAG AA for both palettes (parses the CSS variables)
node tests/shape_check.mjs        # data contract for all book/ch*.js (counts, concepts, register)
for n in $(seq 1 29); do [ -f "tests/rch${n}_verify.mjs" ] && (node "tests/rch${n}_verify.mjs" >/dev/null || echo "r$n FAIL"); done
python3 tests/practice_verify.py  # Python lesson problems: runs the code in index.html, compares its answers
python3 tests/ch1_verify.py       # chapter 1: every example read from book/ch01.js and run
for n in $(seq 2 24); do python3 "tests/ch${n}_verify.py" > /dev/null || echo "ch$n FAIL"; done
```

ch2–ch24 verify scripts are self-checking (exit 1 on drift). Checks that
need a third-party lib (bs4, openpyxl, pypdf/python-docx, Pillow/Matplotlib)
skip gracefully with a printed skip line when the lib is absent — the
battery is green on a stdlib-only machine. All suites must pass before
pushing. Always test the failing case too — a grader that passes everything
is worse than no grader. Note: jsdom skips external `<script src>`; smoke3
reads every `book/ch*.js` and evals them in `beforeParse` to replicate real
script order, so new chapters need no smoke3 edits. It now loads `book/r*.js`
too and runs the same render-count loop over the R book, including one
Missed-it pointer per question.

## Deploy

Push to `main` → workflow deploys to GitHub Pages automatically. The owner
works on mobile and merges PRs from the GitHub app; branch-then-PR has been
the pattern. iOS install: Safari only → Add to Home Screen; then "Save
Python for offline" on wifi ("Save R for offline" too, for the R book).

## Known limitations — do not "fix" silently

- Mermaid marks stop at 4/5 (see "Mermaid is graded by its own parser").
- Pyodide cache is evictable (iOS ~7 weeks unused); the cache button
  reappearing is intended.
- Progress is device-local; "Export progress" is the backup.
- `runJS` runs `jsRunCore` (new Function) inside a Web Worker with a 5 s
  limit, so a runaway loop is stopped and drill code cannot touch the app;
  without Worker support it falls back to the page. Still only for code the
  learner wrote. Python runs in its own classic worker with the same limit:
  `terminate()` and a restart, no cross-origin isolation. Pyodide 314 drops
  classic workers, so an upgrade needs a module worker.
- Graded Python runs use a fresh globals dict (`runPython(code,{fresh:true})`);
  free runners share state. stderr is kept apart (`exec.warnings`).
- Grading compares line by line (`sameOutput`): leading spaces and line
  breaks count, trailing spaces and end blank lines do not. `norm()` remains
  only to detect "right text, wrong spacing".
- WebR is pinned to v0.6.0 and Mermaid to 11.17.2; bump them together with a
  full verify run. Drill worked solutions live in `drill_solutions.js`
  (checked by `tests/drill_verify.mjs`).
- JS runner waits a fixed 700 ms for async output; keep drill delays < 500 ms.

### Pyodide runtime facts (verified by real testing during the book build)

- `shelve` does not import in Pyodide 0.26.4 (`No module named 'dbm'`).
- `FileNotFoundError` reports `[Errno 44]` in Pyodide vs `[Errno 2]` locally
  (WASI errno); ch10 discloses this in prose.
- `zipfile` `compress_size` differs across zlib builds — never assert exact
  compressed sizes.
- The Pyodide filesystem persists across submissions within one session:
  `shutil.move(file, existing_folder)` raises `shutil.Error` on a rerun, so
  book exercises use full-destination-path moves and idempotent 'w' writes.
- `subprocess`, threading, network, clipboard, and GUI libraries are absent
  or non-functional in the app; chapters that teach them disclose it.

## Roadmap (owner's priorities)

1. ~~Python book chapters~~ **DONE: all 24 3e chapters.**
2. ~~WebR execution for R~~ **DONE: R runs and is graded by execution.**
3. ~~R book~~ **DONE: all 29 r4ds 2e chapters,** plus the 15-concept R ladder
   with lessons and drills. Future book work is edits, not additions.
4. ~~Extend `read`/`practice` to JS and Mermaid~~ **DONE: all 42 concepts in
   all four languages carry the deep tier, outputs/verdicts verified.**
5. More BANK drills. Python has the most; `while` loops and string
   formatting were the thin spots the owner named.
6. Gamification follow-ups the owner has NOT asked for, so do not add
   unprompted: locked chapter progression (the path deliberately does not gate),
   streak-freeze spending UI, and any leaderboard (there is no backend, and a
   fabricated one would be dishonest — the weekly chart is the owner's own
   history on purpose).
