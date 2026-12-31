// What the app says about a failed R run, checked against real WebR errors:
// the plain sentence for each common mistake (ERROR_NOTES_R) and the full
// tidyverse message WebR leaves out of its transcript (R_DETAIL). Both are
// read out of index.html, so this tests what the app ships.
import fs from 'node:fs';
import { makeR } from './rverify.mjs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (name, end) => { const a = html.indexOf(`const ${name}=`); return html.slice(a + `const ${name}=`.length, html.indexOf(end, a) + end.length - 1); };
const NOTES = new Function('return ' + grab('ERROR_NOTES_R', '\n];'))();
const DETAIL = new Function('return ' + grab('R_DETAIL', '})`;'))();
let bad = 0;
const check = (ok, m) => { if (!ok) bad++; console.log((ok ? '  ok   ' : '  FAIL ') + m); };

const r = await makeR(['dplyr', 'tibble', 'tidyr']);
async function detail(code) {
  const s = await new r.webR.Shelter();
  try {
    const cap = await s.captureR(DETAIL, { env: { src: code }, captureConditions: false });
    return cap.output.filter((o) => o.type === 'stdout').map((o) => o.data).join('\n').trim();
  } finally { s.purge(); }
}
const cases = [
  ['x <- c(1,2', 'Unfinished code'], ['x <- "abc\nprint(x)', 'Unfinished code'], ['x <- 5 |>', 'Unfinished code'],
  ['x <- c(1 2)', 'Syntax'], ['x <- 5\nx y', 'Syntax'], ['}', 'Syntax'],
  ['pritn(1)', 'Unknown function'], ['library(zzz)', 'Unknown package'], ['print(nmes)', 'Unknown name'],
  ['mtcars[, "zz"]', 'Unknown column'], ['"a" + 1', 'Not a number'], ['sqrt("a")', 'Not a number'],
  ['x <- 1:3; x[[5]]', 'No such position'], ['if (NA) 1', 'NA in a condition'], ['if (c(TRUE, FALSE)) 1', 'Too many answers'],
  ['mean()', 'Missing argument'], ['f <- function(x) x; f(1, 2)', 'Extra argument'], ['c(1)$a', '$ on a vector'],
  ['data.frame(a = 1:2, b = 1:3)', 'Lengths do not match'], ['d <- data.frame(a = 1:2); d$b <- d$zz * 2', 'Lengths do not match'],
  ['n <- 1; if (n = 0) 1', 'Unexpected ='], ['x <- c(1, 2)\n|> sum()', 'Pipe on a new line'], ['c(1, 4) |> sqrt', 'Pipe'],
  ['x <- "\\d"', 'Backslash'], ['seq[1]', 'Brackets on a function'], ['sum("a")', 'Not numbers'], ['sum(points)', 'Not a column'],
  ['seq("2024-01-01", by = "month", length.out = 3)', 'Not a number or a date'],
  // Tidyverse: WebR's transcript has the headline only, so these need the detail.
  ['mtcars |> dplyr::select(zz)', 'Unknown column', 'Column `zz` doesn\'t exist'],
  ['mtcars |> dplyr::filter(mpgg > 3)', 'Unknown name', "object 'mpgg' not found"],
  ['mtcars |> dplyr::filter(mpg = 3)', '= in a condition', 'Did you mean `mpg == 3`?'],
  ['tibble::tibble(a = 1:2, b = 1:3)', 'Lengths do not match', 'Column `b`'],
  ['mtcars |> dplyr::mutate(x = c(1, 2))', 'Lengths do not match', 'must be size 32 or 1'],
  ['tidyr::pivot_longer(data.frame(name = "A", q1 = 1), q1)', 'Two columns, one name'],
  ['stop("own message")', null],
];
for (const [code, label, want] of cases) {
  const o = await r.runRaw(code), full = /<text>:/.test(o.errorLine || '') ? '' : await detail(code);
  const n = NOTES.find(([re]) => re.test(full.includes('\n') ? full : o.errorLine || ''));
  check(o.errored && (n ? n[1] : null) === label && (!want || full.includes(want)), `${JSON.stringify(code)}: ${label || 'no note'}${want ? ', and the full message' : ''}` + ((n ? n[1] : null) === label ? '' : `, got ${n && n[1]} (${o.errorLine})`));
}
// Reading the detail leaves the learner's session as it was.
await r.runRaw('n <- 1'); await detail('n <- n + 1; dplyr::select(mtcars, zz)');
check((await r.runRaw('n')).output === '[1] 1', 'the second pass changes no variable of yours');
// A graded run starts clean and leaves the Try it boxes as they were. The app
// records search() at boot; here it is recorded before anything is attached.
const src = html.slice(html.indexOf('const R_CLEAR='), html.indexOf('\nasync function runRTurn'));
const [ASIDE, BACK] = new Function(src + '\nreturn [R_ASIDE, R_BACK];')();
await r.runRaw('for (p in grep("package:(dplyr|tibble|tidyr)", search(), value = TRUE)) detach(p, character.only = TRUE)');
await r.runRaw('options(practice.base = search())');
await r.runRaw('library(dplyr); mine <- 41');
await r.runRaw(ASIDE);
check((await r.runRaw('mine')).errored && (await r.runRaw('count(data.frame(a = 1), a)')).errored, 'a graded run sees no variable and no package from an earlier run');
await r.runRaw('left <- 1; library(tibble)');
await r.runRaw(BACK);
const after = await r.runRaw('mine + 1; exists("left"); "package:tibble" %in% search(); nrow(count(data.frame(a = 1), a))');
check(after.output === '[1] 42\n[1] FALSE\n[1] FALSE\n[1] 1', 'afterwards your variables and packages are back, and the graded run left nothing: ' + JSON.stringify(after.output));
console.log(bad ? `R ERROR CHECK: ${bad} FAILED` : 'R ERROR CHECK: ALL PASS');
await r.close(); process.exit(bad ? 1 : 0);
