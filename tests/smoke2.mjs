import { JSDOM } from 'jsdom';
import fs from 'fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://sadib1392.github.io/coding-practice/' });
const w = dom.window, d = w.document;
if (!w.matchMedia) w.matchMedia = () => ({ matches:false, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} });
// jsdom has no layout; give ranges a non-zero rect so the highlight button logic runs
w.Range.prototype.getBoundingClientRect = () => ({ width:40, height:16, left:10, right:50, top:30, bottom:46, x:10, y:30 });
w.Element.prototype.getBoundingClientRect = w.Element.prototype.getBoundingClientRect || (() => ({width:80,height:30,left:0,top:0,right:80,bottom:30}));

let fails=0;
const check=(c,m)=>{ if(!c){console.log('  FAIL:',m);fails++;} else console.log('  ok:',m); };
const clickText=t=>{ const b=[...d.querySelectorAll('button')].find(b=>b.textContent.trim().toLowerCase().includes(t.toLowerCase())); if(!b) throw new Error('no button: '+t); b.click(); return b; };
const wait=ms=>new Promise(r=>w.setTimeout(r,ms));
const KEY='practicelog.offline.v1';

setTimeout(async ()=>{
 try{
  // open a lesson (python default, first concept)
  clickText('teach me this');
  const card=d.querySelector('#lessoncard');
  check(!!card, 'lesson card present');
  const txt=card.textContent;
  check(txt.includes('Reading'), 'has Reading section');
  check(txt.includes('Syntax'), 'has Syntax section');
  check(txt.includes('Common mistakes'), 'has Common mistakes section');
  check(txt.includes('Practice'), 'has Practice section');

  // reading paragraphs are highlightable prose blocks
  const hlBlocks=card.querySelectorAll('[data-hl]');
  check(hlBlocks.length>=8, `highlightable prose blocks present (${hlBlocks.length})`);

  // practice reveal: output hidden until revealed
  const revealBtn=[...card.querySelectorAll('button')].find(b=>b.textContent.includes('Reveal output'));
  check(!!revealBtn, 'reveal button present');
  // find its answer container (next sibling div)
  const ansBefore=revealBtn.parentNode.querySelector('div[style*="display:none"], div[style*="display: none"]');
  check(!!ansBefore, 'practice answer hidden before reveal');
  revealBtn.click();
  const shownAns=revealBtn.parentNode.querySelector('div');
  check(shownAns && shownAns.style.display==='block', 'practice answer shown after reveal');
  check(revealBtn.textContent.includes('Hide'), 'reveal button toggles to Hide');

  // ---- highlight round-trip ----
  const para=d.querySelector('#lessoncard p[data-hl]');
  check(!!para, 'found a highlightable paragraph');
  const tnode=para.firstChild; // single text node before any marks
  const full=para.textContent;
  const range=d.createRange();
  range.setStart(tnode,0); range.setEnd(tnode,7);
  const expected=full.slice(0,7);
  const sel=w.getSelection(); sel.removeAllRanges(); sel.addRange(range);

  // user releases selection -> button appears -> user taps Highlight
  d.dispatchEvent(new w.Event('mouseup'));
  await wait(30);
  const hlbtn=d.querySelector('#hlbtn');
  check(!!hlbtn && hlbtn.style.display==='block', 'Highlight button appears on selection');
  hlbtn.click();
  await wait(20);

  const mark=d.querySelector('#lessoncard mark.hl');
  check(!!mark, 'a <mark> highlight is rendered');
  check(mark && mark.textContent===expected, `highlight covers the selected text ("${mark&&mark.textContent}" == "${expected}")`);

  // persisted to localStorage (single writer, inside S)
  const saved=JSON.parse(w.localStorage.getItem(KEY));
  const hlKeys=Object.keys(saved.highlights||{});
  check(hlKeys.length>=1, 'highlight persisted into S.highlights');

  // reload a fresh DOM, seeding storage BEFORE the app script reads it
  const savedJSON=w.localStorage.getItem(KEY);
  const dom2=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://sadib1392.github.io/coding-practice/',
    beforeParse(win){ try{ win.localStorage.setItem(KEY, savedJSON); }catch(e){} }});
  const w2=dom2.window,d2=dom2.window.document;
  if(!w2.matchMedia) w2.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
  await new Promise(r=>setTimeout(r,300));
  const teach2=[...d2.querySelectorAll('button')].find(b=>b.textContent.toLowerCase().includes('teach me this'));
  teach2 && teach2.click();
  const restored=d2.querySelector('#lessoncard mark.hl');
  check(!!restored, 'highlight restored after reload from storage');
  check(restored && restored.textContent===expected, 'restored highlight covers the right text');

  // remove: click the mark -> highlight gone
  mark.click();
  await wait(20);
  check(!d.querySelector('#lessoncard mark.hl'), 'clicking a highlight removes it');
  const saved2=JSON.parse(w.localStorage.getItem(KEY));
  check(Object.keys(saved2.highlights||{}).length===0, 'removal persisted (highlights cleared)');

  // --- every language now has the deep tier: read + practice ---
  clickText('JS'); clickText('teach me this');
  let lc=d.querySelector('#lessoncard').textContent;
  check(lc.includes('Reading') && lc.includes('Practice · predict the output'), 'JS lesson has Reading and Practice sections');
  const jsReveal=[...d.querySelectorAll('#lessoncard button')].find(b=>b.textContent.includes('Reveal output'));
  jsReveal.click();
  check(d.querySelector('#lessoncard').textContent.includes('number string boolean'), 'JS practice reveals a runJS-verified output');
  clickText('MMD'); clickText('teach me this');
  lc=d.querySelector('#lessoncard').textContent;
  check(lc.includes('Reading') && lc.includes('Practice · predict the verdict'), 'Mermaid lesson has Reading and predict-the-verdict practice');
  const mmdReveal=[...d.querySelectorAll('#lessoncard button')].find(b=>b.textContent.includes('Reveal output'));
  mmdReveal.click();
  check(d.querySelector('#lessoncard').textContent.includes('VALID: parses as flowchart-v2'), 'Mermaid practice reveals a parser-captured verdict');

  // --- predictions are checked ---
  {
    clickText('JS'); clickText('teach me this');
    const box=d.querySelector('#lessoncard .prob'), ta=box.querySelector('textarea.pred'), btn=box.querySelector('button');
    const type=(t)=>{ ta.value=t; ta.dispatchEvent(new w.Event('input')); };
    check(btn.textContent==='Reveal output', 'with nothing written the button just reveals');
    const before=JSON.stringify(w.localStorage);
    type('6\nnumber number boolean'); check(btn.textContent==='Check my prediction', 'writing a prediction offers to check it');
    btn.click(); check(/✗/.test(box.querySelector('.verd').textContent)&&/number string boolean/.test(box.textContent), 'a wrong prediction is marked wrong and shows the output');
    type('6\nnumber string boolean'); check(btn.textContent==='Check my prediction', 'changing it closes the answer');
    btn.click(); check(box.querySelector('.verd').textContent==='✓ Right.', 'a right prediction is marked right');
    check(JSON.stringify(w.localStorage)===before, 'predictions are stored nowhere');
    w.eval('render()'); check(d.querySelector('#lessoncard textarea.pred').value.startsWith('6'), 'a redraw keeps what you wrote');
    const cp=(a,b)=>w.eval('checkPrediction')(a,b,'python');
    check(cp("[\u2018a\u2019, \u2018b\u2019]","['a', 'b']")[0], 'curly quotes from a phone keyboard count as straight');
    check(cp('1 2','1\n2')[0]&&/line breaks/.test(cp('1 2','1\n2')[1]), 'spacing alone is not a wrong prediction');
    check(!cp('[a, b]',"['a', 'b']")[0]&&/quotes/.test(cp('[a, b]',"['a', 'b']")[1]), 'missing quotes are named');
    check(/^Line 2 /.test(cp('3.5\n3.5\n1','3.5\n3\n1')[1]), 'the wrong line is named');
    check(!cp('3','3.0')[0], '3 for 3.0 is wrong: the type is the lesson');
    check(w.eval('checkPrediction')('2 4 6','[1] 2 4 6','r')[0] && !cp('2 4 6','[1] 2 4 6')[0], 'R answers may leave out the [1]');
    clickText('MMD'); clickText('teach me this');
    const mb=d.querySelector('#lessoncard .prob'); [...mb.querySelectorAll('button')].find(b=>b.textContent==='It fails').click();
    check(/✗/.test(mb.querySelector('.verd').textContent), 'a wrong Mermaid verdict is marked wrong');
    [...mb.querySelectorAll('button')].find(b=>b.textContent==='It parses').click();
    check(/✓/.test(mb.querySelector('.verd').textContent), 'a right one is marked right');
  }

  // Highlights saved while the readings still had em dashes.
  const at=(saved,txt)=>{ const r=w.eval(`anchorRange([0,3,${JSON.stringify(saved)}],${JSON.stringify(txt)})`); return r?txt.slice(r[0],r[1]):null; };
  check(at('a view \u2014 not a list','What you get is a view, not a list at all.')==='a view, not a list', 'a highlight saved across a dash finds the comma that replaced it');
  check(at('verbs \u2014 filter, select \u2014 and','Three verbs (filter, select), and more.')==='verbs (filter, select), and', 'and brackets');
  check(at('gone \u2014 for good','Nothing of the kind here.')===null, 'and stays undrawn when the words are gone');

  // Adding one to a paragraph that was edited since the others were saved.
  {
    w.eval('S.highlights={k:[[0,5,"delta"],[2,6,"gone words"],[8,12,"alpha"]]}');
    const p=d.createElement('p'); p.setAttribute('data-hl','k'); d.body.append(p);
    w.eval('hlSpans("k","alpha beta gamma delta").forEach(x=>document.querySelector("[data-hl=k]").append(x))');
    const marks=()=>[...p.querySelectorAll('mark')].map(m=>m.textContent).join();
    check(marks()==='alpha,delta', 'moved highlights are all drawn, whatever order they were saved in: '+marks());
    const tn=[...p.childNodes].find(n=>/beta/.test(n.textContent)), rg=d.createRange(), at0=tn.textContent.indexOf('beta');
    rg.setStart(tn,at0); rg.setEnd(tn,at0+4); const sl=w.getSelection(); sl.removeAllRanges(); sl.addRange(rg);
    w.eval('applyHighlight()');
    check(marks()==='alpha,beta,delta', 'a new highlight leaves the older ones on their own words: '+marks());
    check(w.eval('S.highlights.k.some(r=>r[2]==="gone words")'), 'and one whose words are gone is kept in your notes');
    p.remove();
  }

  console.log(fails===0?'\nSMOKE2: ALL PASS':`\nSMOKE2: ${fails} FAILURE(S)`);
  process.exit(fails===0?0:1);
 }catch(e){ console.log('SMOKE2 ERROR:', e.stack||e.message); process.exit(2); }
}, 500);
