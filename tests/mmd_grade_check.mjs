// Mermaid drills are graded by Mermaid's own parser plus a checklist per
// drill (MMD_CHECKS in index.html). This runs every reference answer and a
// set of wrong ones through the app's own runMermaid() and gradeIt() in
// Chrome. A grader that passes everything is worse than none, so each wrong
// answer names the one check it must fail.
// Needs playwright-core, Chrome and a connection (Mermaid loads from its CDN).
import { open, checker } from './browser.mjs';

const WRONG = [
  ['Login flow', 'flowchart LR\n A[Start] --> B[Enter password]\n B --> C{Correct?}\n C -->|Yes| D[Access granted]\n C -->|No| B', 'It is a top-down flowchart'],
  ['Login flow', 'flowchart TD\n A[Start] --> B[Enter password]\n B --> C{Correct?}\n C -->|Yes| D[Access granted]\n C -->|No| E[Locked]', 'A wrong one comes back to Enter password'],
  ['Login flow', 'flowchart TD\n A[Start] --> B[Enter password]\n B --> A\n B --> C[Try again]', 'It has nodes labelled Start, Enter password and Access granted'],
  ['Login flow', 'flowchart TD\n A[Start] --> B[Enter password]\n B --> B\n B --> C[Other]\n D[Access granted]', 'A correct password reaches Access granted'],
  ['Four shapes', 'flowchart LR\n A[One] --> B(Two) --> C{Three} --> D[Four]', 'It has a circle'],
  ['Four shapes', 'flowchart LR\n A[One] --> B(Two)\n A --> C{Three}\n A --> D((Four))', 'They connect in one line'],
  ['Dotted and thick', 'flowchart TD\n A --> B\n B -.-> C\n C --> A', 'One arrow is thick'],
  ['Dotted and thick', 'flowchart TD\n A --> B\n B -.-> C\n C ==> D', 'It has three nodes'],
  ['Dotted and thick', 'flowchart TD\n A --> B\n B -.- C\n C ==> A', 'One arrow is dotted'],
  ['Request and reply', 'sequenceDiagram\n User->>Server: Get data\n Server->>User: Data', 'The reply is dashed'],
  ['Request and reply', 'sequenceDiagram\n User-->>Server: Get data\n Server-->>User: Data', 'The user sends the server a solid message'],
  ['Request and reply', 'flowchart LR\n User --> Server\n Server -.-> User', 'It is a sequence diagram'],
  ['Order lifecycle', 'stateDiagram-v2\n [*] --> Pending\n Pending --> Shipped\n Shipped --> Delivered\n Shipped --> Cancelled', 'Pending can go to Cancelled'],
  ['Order lifecycle', 'stateDiagram-v2\n Pending --> Shipped\n Pending --> Cancelled\n Delivered --> Shipped', 'Shipped moves to Delivered'],
];
// Other right answers a learner might well write.
const RIGHT = [
  ['Login flow', 'graph TD\n s([Start]) --> p{"Enter password"}\n p -- correct --> ok[Access granted]\n p -- wrong --> p'],
  ['Dotted and thick', 'flowchart LR\n A --> B\n A -.-> C\n B ==> C'],
  ['Request and reply', 'sequenceDiagram\n participant U as User\n participant S as Server\n U->>S: Data please\n S-->>U: Here'],
  ['Order lifecycle', 'stateDiagram\n state "Pending" as p\n [*] --> p\n p --> Shipped\n Shipped --> Delivered\n p --> Canceled\n Delivered --> [*]'],
];
const { check, done } = checker('MERMAID GRADE CHECK');
const { browser, url, close } = await open();
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.goto(url);
  const titles = await page.evaluate(() => BANK.mermaid.map((x) => x.t));
  const run = (t, code) => page.evaluate(async ([t, code]) => {
    const r = await runMermaid(code, t), g = gradeIt('mermaid', code, r, BANK.mermaid.find((x) => x.t === t));
    return { ok: r.ok, bad: r.checks.filter((c) => !c[1]).map((c) => c[0]), n: r.checks.length, svg: !!r.svg, score: g.scores.correctness, mastered: g.mastered };
  }, [t, code]);
  for (const t of titles) {
    const ref = await page.evaluate((t) => BOOK_SOLUTIONS['mermaid|' + t], t);
    const r = ref ? await run(t, ref) : {};
    check(r.ok && r.n > 0 && r.bad.length === 0 && r.score === 4 && r.mastered && r.svg, `"${t}": the reference answer passes with 4 of 5, and draws`);
  }
  for (const [t, code] of RIGHT) { const r = await run(t, code); check(r.mastered, `"${t}": another right answer passes${r.bad && r.bad.length ? ' (failed: ' + r.bad.join('; ') + ')' : ''}`); }
  for (const [t, code, want] of WRONG) { const r = await run(t, code); check(r.ok && !r.mastered && r.score === 2 && r.bad.includes(want), `"${t}": fails "${want}"`); }
  const broken = await run('Login flow', 'flowchart TD\n A[Start --> B');
  check(!broken.ok && broken.score === 1 && !broken.mastered, 'source that does not parse scores 1');
  // Passing through the real screen clears the concept.
  await page.evaluate(() => { S.lang = 'mermaid'; view = 'practice'; Math.random = () => 0; newTask(); });
  await page.fill('#code', await page.evaluate(() => BOOK_SOLUTIONS['mermaid|' + task.t]));
  await page.evaluate(() => submit());
  check(await page.evaluate(() => S.solid.mermaid.includes(LADDER.mermaid[0]) && nextConcept() === LADDER.mermaid[1]), 'a passing diagram clears its concept, and the next one comes up');
} finally { await close(); }
done();
