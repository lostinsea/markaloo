const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const out = process.env.EIGHT_OUT || 'C:\\qa\\eight';
const exe = process.env.EIGHT_EXE || 'C:\\qa\\installed\\Markaloo Visual Preview.exe';
const root = process.env.EIGHT_FIXTURE || 'C:\\qa\\canonical';
const zoom = Number(process.env.EIGHT_ZOOM || 140);
const names = (process.env.EIGHT_CASE || '').split(',').filter(Boolean);
const port = 9255;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const q = JSON.stringify;
let child, socket, seq = 0, activeRow;
const pending = new Map();
const command = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
});
const page = async expression => {
  const r = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const wait = async (name, expression) => {
  for (let i = 0; i < 250; i++) {
    try { if (await page(expression)) return; } catch {}
    await delay(75);
  }
  throw new Error(`Timed out: ${name}`);
};
const click = async selector => {
  const p = await page(`(()=>{const e=document.querySelector(${q(selector)}),r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  for (const [type, button, buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
};
const key = async (value, modifiers = 0) => {
  const special = { End:35, Home:36, ArrowLeft:37, ArrowUp:38, ArrowRight:39, ArrowDown:40, Enter:13, Backspace:8, Delete:46, Z:90, Y:89 };
  const punctuation = { '!': [49, 'Digit1', 8], ' ': [32, 'Space', 0], '-': [189, 'Minus', 0] };
  const [punctuationCode, punctuationName, punctuationModifier] = punctuation[value] || [];
  const code = special[value] ?? punctuationCode ?? (value.length === 1 ? value.toUpperCase().charCodeAt(0) : 0);
  if (!code) throw new Error(`Unknown key ${value}`);
  modifiers |= punctuationModifier || 0;
  const common = { key: value.length === 1 ? (punctuationCode ? value : value.toLowerCase()) : value,
    code: punctuationName || (value.length === 1 ? `Key${value.toUpperCase()}` : value), windowsVirtualKeyCode: code, modifiers };
  await command('Input.dispatchKeyEvent', { type:'keyDown', ...common, ...(value === 'Enter' ? { text:'\r', unmodifiedText:'\r' } : {}) });
  if (value.length === 1 && !(modifiers & 3)) await command('Input.dispatchKeyEvent', { type:'char', ...common, text:value, unmodifiedText:value });
  await command('Input.dispatchKeyEvent', { type:'keyUp', ...common });
};
const type = async text => { for (const c of text) await key(c); };
const exact = () => page('window.CustomTabs.snapshotExactEditorContent()');
const ready = () => wait('ready', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion');
const selector = text => `[...viewer.querySelectorAll('p[contenteditable=true],li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent.startsWith(${q(text)}))`;
const cell = (row,column) => `viewer.querySelectorAll('table')[1].rows[${row}].cells[${column}]`;
const replaceSecond = (source, anchor, replacement) => {
  const at=source.indexOf(anchor,source.indexOf(anchor)+anchor.length);
  assert.ok(at>0); return source.slice(0,at)+replacement+source.slice(at+anchor.length);
};
const raw = async at => {
  await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
  await ready();
};
const advanced = async () => { if(await page('advancedSequence===fileOpenSequence'))return; await click(control('advanced')); await wait('Advanced','advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length'); };
const visual = async () => { if(await page('advancedSequence!==fileOpenSequence'))return; await click('#exitEditBtn'); await ready(); };
const point = async (target, offset = 0) => page(`(()=>{const e=${target};e.scrollIntoView({block:'center',behavior:'instant'});const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n){n=e;left=0;}const r=document.createRange();r.setStart(n,left);r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};})()`);
const caret = async (target, offset = 0) => {
  const p = await point(target, offset);
  for (const [type, button, buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent', { type, x:p.x, y:p.y, button, buttons, clickCount:type==='mouseMoved'?0:1 });
};
const control = name => `#wysiwyg-surface [data-action=${name}]`;
const history = () => page(`({undo:undoHistory.length,redo:redoHistory.length,undoDisabled:document.querySelector(${q(control('undo'))}).disabled,redoDisabled:document.querySelector(${q(control('redo'))}).disabled})`);
const mutate = async () => page(`window.qaEight=[];window.qaEightTarget=null;window.qaEightObserver?.disconnect();window.qaEightObserver=new MutationObserver(entries=>{for(const e of entries)if(e.type==='childList'||e.type==='characterData')window.qaEight.push({target:e.target.id||e.target.tagName||e.target.parentElement?.tagName,targetHit:!!window.qaEightTarget&&(e.target===window.qaEightTarget||window.qaEightTarget.contains?.(e.target)),type:e.type,added:e.addedNodes?.length||0,removed:e.removedNodes?.length||0,t:performance.now()});});window.qaEightObserver.observe(viewer,{childList:true,characterData:true,subtree:true});`);
const mutations = () => page('window.qaEight');
const sourceCell = async () => page(`(()=>{const e=${cell(1,2)};return {text:e.textContent,html:e.innerHTML,active:document.activeElement===e,warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
const listState = () => page(`(()=>{const e=document.activeElement,n=e?.closest('li'),s=getSelection();return {tag:e?.tagName,li:n?.tagName,text:n?.textContent,html:n?.outerHTML,selection:s.toString(),anchor:s.anchorOffset,previous:e?.previousElementSibling?.textContent,parent:e?.parentElement?.tagName,warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
const paragraph = () => page(`(()=>{const e=${selector('Passage 038, checkpoint 01')};return {html:e?.outerHTML,text:e?.textContent};})()`);
const listText = text => `viewer.querySelectorAll('li').values().find(n=>n.textContent.startsWith(${q(text)}))`;
const focus = async (target, offset) => {
  await point(target,offset);
  const table=await page(`(()=>{const e=${target};return !!e.closest('td,th');})()`);
  if(table) await caret(`${target}.closest('td,th')`,0);
  await page(`(()=>{const e=${target};(e.closest('td,th')||e).focus({preventScroll:true});const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n){n=e;left=0;}const r=document.createRange();r.setStart(n,left);r.collapse(true);getSelection().removeAllRanges();getSelection().addRange(r);})()`);
};
const state = () => page(`(()=>{const e=document.activeElement,s=getSelection();return {tag:e?.tagName,cls:e?.className,text:e?.textContent?.slice(0,25),offset:s.focusOffset,lines:e?.querySelectorAll('br').length,warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
const advancedListTarget = (label,offset=label.length) => page(`(()=>{const label=${q(label)},offset=${offset};const rows=[...viewer.querySelectorAll('li')];let row=label.includes('[middle link]')?rows.find(r=>r.querySelector('a')?.textContent==='middle link'):null;if(!row)row=rows.find(r=>[...r.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.data.includes(label)||n.matches?.('[data-wysiwyg-list-host]')&&n.textContent.includes(label)));if(!row)throw Error('missing list target '+label);let node=[...row.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.data.includes(label)||n.matches?.('[data-wysiwyg-list-host]')&&n.textContent.includes(label));if(label.includes('[middle link]')){const a=row.querySelector('a');if(!a?.getAttribute('href'))return null;node=a.nextSibling;} if(!node)throw Error('missing mounted text '+label);const old=node.textContent,at=old.indexOf(label);window.qaListTarget=node;return {expression:'window.qaListTarget',expected:label.includes('[middle link]')?old+'Q':old.slice(0,at+offset)+'Q'+old.slice(at+offset)};})()`);
async function step(label, action, checks, target) {
  const start = Date.now(), event = await page('performance.now()');
  await mutate();
  if(target) await page(`(()=>{window.qaEightTarget=${target.expression};window.qaEightExpected=${q(target.expected)};})()`);
  await action();
  const mutation = await page(`new Promise(resolve=>{const o=new MutationObserver(()=>{if(window.qaEight.length){o.disconnect();resolve({t:performance.now(),roots:window.qaEight.filter(e=>e.target==='viewer').length});}});o.observe(viewer,{subtree:true,childList:true,characterData:true});if(window.qaEight.length){o.disconnect();resolve({t:performance.now(),roots:window.qaEight.filter(e=>e.target==='viewer').length});}else setTimeout(()=>{o.disconnect();resolve({t:performance.now(),roots:window.qaEight.filter(e=>e.target==='viewer').length,timeout:true});},1500);})`);
  const paint = await page('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()))))');
  await ready();
  const after = await exact();
  const final = await page(`({roots:window.qaEight.filter(e=>e.target==='viewer').length,target:window.qaEightTarget?.isConnected,hit:window.qaEight.some(e=>e.targetHit),text:window.qaEightTarget?.textContent})`);
  const result = {label,outer:Date.now()-start,mutation:Math.round(mutation.t-event),raf:Math.round(paint-event),roots:final.roots,mutationTimeout:!!mutation.timeout,source:after, ...(target&&{target:final.target,hit:final.hit,text:final.text})};
  if(target) {
    if(activeRow?.name==='advanced-table-screenshot') activeRow.result=result;
    if(activeRow?.name==='advanced-list-sections') {
      activeRow.items??=[]; activeRow.items.push({label,roots:final.roots,exact:after===activeRow.expectedSource,target:final.target,hit:final.hit});
    }
    assert.notEqual(mutation.timeout,true,`${label}: mutation timeout`);
    assert.equal(final.target,true,`${label}: mounted target`);
    assert.equal(final.hit,true,`${label}: target mutation`);
    assert.equal(final.text,target.expected,`${label}: mounted text`);
    assert.equal(final.roots,0,`${label}: viewer root mutation`);
    assert.ok(result.outer<1000 && result.raf<1000,`${label}: timing ${result.outer}/${result.raf}`);
  }
  if(checks) await checks(result);
  return result;
}
const write = row => fs.writeFileSync(path.join(out, `${row.name}.json`), JSON.stringify(row, null, 2));
async function open(name) {
  const dir = path.join(out, name); fs.mkdirSync(dir, { recursive:true });
  for (const file of ['wysiwyg-stress.md','markaloo-file.png','markaloo-icon.png','markaloo-logo.png'])
    fs.copyFileSync(path.join(root,file), path.join(dir,file));
  const file = path.join(dir,'wysiwyg-stress.md');
  child = spawn(exe, ['--no-sandbox','--force-device-scale-factor=1',`--remote-debugging-port=${port}`,`--user-data-dir=${path.join(dir,'profile')}`,file], { stdio:'ignore' });
  let target;
  for (let i=0;i<100&&!target;i++) {
    try { target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(item=>item.type==='page'); } catch {}
    if(!target) await delay(100);
  }
  assert.ok(target);
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=event=>{const m=JSON.parse(event.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}};
  await command('Page.enable');
  await wait('fixture', `currentFilePath===${q(file)}&&!!document.querySelector('#viewer h1')`);
  await wait('initial surface','!!visualSurface&&!readingRenderCompletion');
  await click('#toggleEdit'); await delay(800);
  if(!await page('isEditMode')) await click('#openEditorBtn');
  if(zoom!==100){await click('#menuBtn');await click('#viewBtn');for(let i=0;i<15&&await page('zoomLevel')!==zoom;i++)await click('#zoomIn');await click('#menuBtn');}
  assert.equal(await page('zoomLevel'),zoom);
  await wait('initial visual', '!!visualSurface&&!!document.querySelector("#wysiwyg-surface")?.getClientRects().length');
}
async function close() { if(socket){socket.close();socket=null;} if(child){child.kill();child=null;} await delay(600); }
const cases = new Map();
cases.set('history-boundaries', async row => {
  await page('historyClear()');
  row.initial=await history(); assert.deepEqual(row.initial,{undo:0,redo:0,undoDisabled:true,redoDisabled:true});
  const paragraphTarget=selector('Passage 054, checkpoint 01');
  await point(paragraphTarget,8); await page(`(()=>{const e=${paragraphTarget};e.focus({preventScroll:true});const r=document.createRange();r.setStart(e.firstChild,8);r.collapse(true);getSelection().removeAllRanges();getSelection().addRange(r);})()`);
  await type('Q'); await ready();
  row.input=await page('({active:document.activeElement?.tagName,text:document.activeElement?.textContent?.slice(0,25),selection:getSelection().anchorOffset})');
  await wait('history Q','undoHistory.length>0');
  row.after=await history(); assert.equal(row.after.undoDisabled,false); assert.equal(row.after.redoDisabled,true);
  await click(control('undo')); await ready(); row.undo=await history(); assert.equal(row.undo.undoDisabled,true); assert.equal(row.undo.redoDisabled,false);
  await click(control('redo')); await ready(); row.redo=await history(); assert.equal(row.redo.undoDisabled,false); assert.equal(row.redo.redoDisabled,true);
});
cases.set('empty-bullet', async row => {
  const baseline=await exact();
  row.baseline=baseline;
  await caret(selector('Bullet 008: inspect'),1); await key('End'); await key('Enter'); await ready();
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  const before=await exact(); row.beforeSource=before; row.sourceBefore=before.slice(before.indexOf('- Bullet 008'),before.indexOf('- Bullet 009')+65);
  const seam='    - Deeper observation\n- Bullet 009';
  assert.equal(before,baseline.replace(seam,'    - Deeper observation\n-\n- Bullet 009'));
  row.toolbarAttempt=true; await click(control('bullet')); await ready(); row.after=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML,warning:document.querySelector("#wysiwyg-surface [role=status]")?.textContent})'); row.afterSource=await exact();
  assert.equal(row.after.warning,''); assert.notEqual(row.after.html?.slice(0,3),'<li');
  row.sourceAfter=(await exact()).slice((await exact()).indexOf('- Bullet 008'),(await exact()).indexOf('- Bullet 009')+65);
  assert.equal(await exact(),baseline);
  assert.equal(row.after.text,'Bullet 008: inspect this entry before moving to the next block.');
});
cases.set('empty-numbered', async row => {
  const baseline=await exact();
  row.baseline=baseline;
  await caret(selector('Step 008: record'),1); await key('End'); await key('Enter'); await ready();
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  const before=await exact(); row.beforeSource=before; const a=before.indexOf('Step 008'), b=before.indexOf('Step 009',a); row.sourceBefore=before.slice(a,b+60);
  const seam='     2. Compare the second result\n9. Step 009';
  const expected=baseline.replace(seam,'     2. Compare the second result\n9.\n9. Step 009')
    .replace(/^(\d+)\. Step /gm,(all,n)=>Number(n)>=9?`${Number(n)+1}. Step `:all);
  assert.equal(before,expected);
  row.toolbarAttempt=true; await click(control('ordered')); await ready(); row.after=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML,warning:document.querySelector("#wysiwyg-surface [role=status]")?.textContent})'); row.afterSource=await exact();
  assert.equal(row.after.warning,''); assert.notEqual(row.after.html?.slice(0,3),'<li');
  const after=await exact(), c=after.indexOf('Step 008'), d=after.indexOf('Step 009',c); row.sourceAfter=after.slice(c,d+60);
  assert.equal(after,baseline);
  assert.equal(row.after.text,'Step 008: record the editing result and check Undo.');
});
cases.set('empty-second-child', async row => {
  await advanced(); const original=await exact(), at=original.indexOf('Passage 039, checkpoint 01:');
  const list='- Parent\n  - First\n\n  Middle prose\n\n  - Second\n  -\n- Next\n\n';
  await raw(at); await command('Input.insertText',{text:list}); await ready(); await visual();
  const baseline=await exact(); assert.equal(baseline,original.slice(0,at)+list+original.slice(at));
  const empty=`[...viewer.querySelectorAll('li')].find(n=>!n.textContent&&n.parentElement?.querySelector('li')?.textContent==='Second')`;
  await focus(`${empty}.querySelector('[data-wysiwyg-list-host]')`,0);
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  await click(control('bullet')); await ready(); row.after=await listState(); row.source=await exact();
  assert.equal(row.source,baseline.replace('  - Second\n  -\n- Next','  - Second\n- Next'));
  assert.equal(row.after.tag,'P'); assert.equal(row.after.previous,'Second'); assert.equal(row.after.parent,'UL');
});
cases.set('empty-first-link', async row => {
  await advanced(); const original=await exact(), at=original.indexOf('Passage 039, checkpoint 01:');
  const list='-\n- [Link](#middle-checkpoint) tail\n- Next\n\n';
  await raw(at); await command('Input.insertText',{text:list}); await ready(); await visual();
  const baseline=await exact(); assert.equal(baseline,original.slice(0,at)+list+original.slice(at));
  const empty=`[...viewer.querySelectorAll('li')].find(n=>!n.textContent&&n.nextElementSibling?.querySelector('a')?.textContent==='Link')`;
  await focus(`${empty}.querySelector('[data-wysiwyg-list-host]')`,0);
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  await click(control('bullet')); await ready(); row.source=await exact();
  row.after=await page(`(()=>{const e=document.activeElement,s=getSelection();return {text:e?.textContent,link:e?.nextSibling?.tagName,offset:s.anchorOffset};})()`);
  assert.equal(row.source,baseline.replace('-\n- [Link]','- [Link]'));
  assert.equal(row.after.text,''); assert.equal(row.after.link,'A'); assert.equal(row.after.offset,0);
});
cases.set('rendered-table', async row => {
  const target=cell(1,2), initial=await exact(); await caret(target,0);
  await type('Q'); await ready(); row.typed=await exact(); row.warning=await page('document.querySelector("#wysiwyg-surface [role=status]")?.textContent');
  assert.equal(row.warning,''); assert.equal(row.typed,replaceSecond(initial,'Duplicate row 001, field 03,','QDuplicate row 001, field 03,'));
  assert.equal((await sourceCell()).active,true);
});
cases.set('rendered-table-screenshot', async row => {
  const target=cell(1,2), initial=await exact(); await caret(target,0);
  await type('sdfsfdds'); await ready();
  const before=await exact(); row.afterFirst=before; row.firstCell=await sourceCell();
  const anchor='Duplicate row 001, field 03,';
  assert.equal(before,replaceSecond(initial,anchor,'sdfsfdds'+anchor)); assert.equal(row.firstCell.active,true);
  assert.equal(row.firstCell.text,'sdfsfddsDuplicate row 001, field 03, review state pending');
  await caret(target,8); await type('! cant type here'); await ready();
  row.after=await exact(); row.secondCell=await sourceCell(); row.warning=row.secondCell.warning;
  assert.equal(row.warning,''); assert.equal(row.after,replaceSecond(initial,anchor,'sdfsfdds!&#32;cant&#32;type&#32;here'+anchor));
  assert.equal(row.secondCell.active,true);
  assert.equal(row.secondCell.text,'sdfsfdds! cant type hereDuplicate row 001, field 03, review state pending');
});
cases.set('rendered-table-mixed', async row => {
  await advanced(); const original=await exact(), anchor='Duplicate row 001, field 03, review state pending';
  const mixed='Duplicate row 001, field 03, review state pending<br><ul><li>sdfsfdds</li><li>!<br>iew state pending</li></ul>';
  const initial=replaceSecond(original,anchor,mixed);
  await raw(0); await page(`markdownEditor.setSelectionRange(${original.indexOf(anchor,original.indexOf(anchor)+anchor.length)},${original.indexOf(anchor,original.indexOf(anchor)+anchor.length)+anchor.length})`);
  await command('Input.insertText',{text:mixed}); await ready(); await visual();
  assert.equal(await exact(),initial);
  const target=cell(1,2);
  await focus(`${target}.querySelectorAll('li')[0]`,8);
  row.setup=await page(`(()=>{const e=${target},s=getSelection();return {active:document.activeElement?.outerHTML.slice(0,100),td:document.activeElement===e,anchor:s.anchorNode?.parentElement?.outerHTML.slice(0,100),offset:s.anchorOffset};})()`);
  await type('Q'); await ready(); row.first=await sourceCell(); row.firstSource=await exact();
  assert.equal(row.firstSource,initial.replace('<li>sdfsfdds</li>','<li>sdfsfddsQ</li>')); assert.equal(row.first.warning,'');
  assert.equal(row.first.text,'Duplicate row 001, field 03, review state pendingsdfsfddsQ!iew state pending');
  await focus(`${target}.querySelectorAll('li')[1]`,1);
  await type(' cant type here'); await ready(); row.second=await sourceCell(); row.secondSource=await exact();
  assert.equal(row.secondSource,initial.replace('<li>sdfsfdds</li>','<li>sdfsfddsQ</li>').replace('<li>!<br>','<li>!&#32;cant&#32;type&#32;here<br>'));
  assert.equal(row.second.warning,'');
  assert.equal(row.second.text,'Duplicate row 001, field 03, review state pendingsdfsfddsQ! cant type hereiew state pending');
});
cases.set('advanced-table-cells', async row => {
  await advanced(); const source=await exact(); const table='Intake row 008';
  row.cells=[];
  for(let column=1;column<=16;column++){
    const field=String(column).padStart(2,'0'), text=`${table}, field ${field}, review state pending`;
    const at=source.indexOf(text)+text.length-8; assert.ok(at>=0);
    await raw(at); const result=await step(`cell-${column}`,()=>type('Q'),null,{expression:`viewer.querySelectorAll('table')[2].rows[8].cells[${column-1}]`,expected:text.slice(0,-8)+'Q'+text.slice(-8)});
    const after=result.source; row.cells.push({column,ms:result.outer,mutation:result.mutation,raf:result.raf,roots:result.roots,exact:after.includes(text.slice(0,-8)+'Q'+text.slice(-8))});
    await key('Z',2); await ready();
  }
  assert.ok(row.cells.every(c=>c.exact&&c.roots===0),JSON.stringify(row.cells));
});
cases.set('advanced-table-rows', async row => {
  await advanced(); const source=await exact(); row.rows=[];
  for(const rowNumber of [1,3,5,8,10,12]){
    const text=`Intake row ${String(rowNumber).padStart(3,'0')}, field 03, review state pending`;
    const at=source.indexOf(text)+text.length-8; assert.ok(at>=0);
    await raw(at); const result=await step(`row-${rowNumber}`,()=>type('Q'),null,{expression:`viewer.querySelectorAll('table')[2].rows[${rowNumber}].cells[2]`,expected:text.slice(0,-8)+'Q'+text.slice(-8)});
    const after=result.source; row.rows.push({row:rowNumber,ms:result.outer,mutation:result.mutation,raf:result.raf,roots:result.roots,exact:after.includes(text.slice(0,-8)+'Q'+text.slice(-8))});
    await key('Z',2); await ready();
  }
  assert.ok(row.rows.every(c=>c.exact&&c.roots===0),JSON.stringify(row.rows));
});
cases.set('advanced-table-all', async row => {
  await advanced(); const source=await exact(); row.cells=[];
  for(let r=1;r<=12;r++)for(let c=1;c<=16;c++){
    const text=`Intake row ${String(r).padStart(3,'0')}, field ${String(c).padStart(2,'0')}, review state pending`;
    const at=source.indexOf(text)+text.length; assert.ok(at>=text.length);
    await raw(at); const result=await step(`${r}-${c}`,()=>type(r===8&&c===3?' - D':'Q'),null,{expression:`viewer.querySelectorAll('table')[2].rows[${r}].cells[${c-1}]`,expected:text+(r===8&&c===3?' - D':'Q')});
    const addition=r===8&&c===3?' - D':'Q';
    const exactSource=result.source; row.cells.push({row:r,column:c,outer:result.outer,mutation:result.mutation,raf:result.raf,roots:result.roots,exact:exactSource===source.replace(text,text+addition)});
    await key('Z',2); await ready();
  }
  assert.ok(row.cells.every(c=>c.exact&&c.roots===0),JSON.stringify(row.cells.filter(c=>!c.exact||c.roots)));
});
cases.set('advanced-table-screenshot', async row => {
  await advanced(); await page('window.qaTableTrace=[]'); const source=await exact();
  const text='Intake row 008, field 03, review state pending';
  const at=source.indexOf(text)+text.length; await raw(at);
  const result=await step('screenshot',()=>type(' - D'),null,{expression:`viewer.querySelectorAll('table')[2].rows[8].cells[2]`,expected:text+' - D'}); row.result=result; row.trace=await page('window.qaTableTrace');
  assert.equal(result.source,source.replace(text,text+' - D')); assert.equal(result.roots,0);
});
cases.set('advanced-lists', async row => {
  await advanced(); const source=await exact(); row.items=[];
  for(const text of ['Bullet 008: inspect this entry before moving to the next block.','Step 008: record the editing result and check Undo.','Nested observation']){
    const at=source.indexOf(text)+8; assert.ok(at>=8);
    await raw(at); const target=await advancedListTarget(text,8); const result=await step(text,()=>type('Q'),null,target);
    const after=result.source; row.items.push({text,ms:result.outer,mutation:result.mutation,raf:result.raf,roots:result.roots,exact:after.includes(text.slice(0,8)+'Q'+text.slice(8))});
    await key('Z',2); await ready();
  }
  assert.ok(row.items.every(c=>c.exact&&c.roots===0),JSON.stringify(row.items));
});
cases.set('advanced-list-sections', async row => {
  await advanced(); await page('window.qaAdvancedTrace=[]'); const source=await exact(); row.items=[];
  const labels=['Bullet 001','Bullet 008','Bullet 016','Bullet 050','Bullet 100','Step 001','Step 008','Step 050','Step 100','Nested observation','Deeper observation','Nested check','Compare the second result','Confirm the document opened in Reading.','Edit a nested list item and undo the change.','Follow the [middle link][middle].'];
  for(const label of labels){
    const at=source.indexOf(label); assert.ok(at>=0,label);
    await raw(at+label.length); const target=await advancedListTarget(label); row.expectedSource=source.slice(0,at+label.length)+'Q'+source.slice(at+label.length); const result=await step(label,()=>type('Q'),null,target);
    const fallback=label==='Follow the [middle link][middle].'&&!target;
    if(fallback) await wait('fallback list text',`[...viewer.querySelectorAll('li')].some(n=>n.textContent.includes('Follow the middle link.Q'))`);
    const painted=await page(`(()=>{const row=[...viewer.querySelectorAll('li')].find(n=>n.textContent.includes(${q(fallback?'Follow the middle link':label)}));return row?.textContent;})()`);
    if(fallback) assert.ok(painted?.includes('Follow the middle link.Q'),`${label}: fallback text`);
    const item={label,outer:result.outer,mutation:result.mutation,raf:result.raf,roots:result.roots,exact:result.source===source.slice(0,at+label.length)+'Q'+source.slice(at+label.length),fallback,painted,trace:await page('window.qaAdvancedTrace.splice(0)')};
    const prior=row.items.find(entry=>entry.label===label); if(prior)Object.assign(prior,item);else row.items.push(item);
    await key('Z',2); await ready();
  }
  assert.ok(row.items.every(c=>c.exact&&(c.fallback||c.roots===0)),JSON.stringify(row.items.filter(c=>!c.exact||!c.fallback&&c.roots)));
});
cases.set('advanced-resolved-link', async row => {
  await advanced(); await page('window.qaAdvancedTrace=[]'); const original=await exact(), anchor='Follow the [middle link][middle].';
  const at=original.indexOf(anchor); assert.ok(at>0); await raw(at); await page(`markdownEditor.setSelectionRange(${at},${at+anchor.length})`);
  await command('Input.insertText',{text:'Follow the [middle link](#middle-checkpoint).'}); await ready();
  const source=await exact(), label='Follow the [middle link](#middle-checkpoint).', end=source.indexOf(label)+label.length;
  await raw(end); const target=await advancedListTarget('Follow the [middle link][middle].');
  assert.ok(target); const result=await step('resolved link',()=>type('Q'),null,target);
  assert.equal(result.source,source.replace(label,label+'Q'));
  assert.equal(result.roots,0);
});
cases.set('repeated-enter', async row => {
  await page('historyClear();window.qaGapPatchTrace={};window.qaHistoryTrace=[];');
  await focus(selector('Passage 054, checkpoint 01'),8);
  row.steps=[]; const source=await exact(), anchor='Passage 054, checkpoint 01';
  const split=source.replace(anchor,'Passage&#32;\n\n054, checkpoint 01');
  const states=[source,split,split,split.replace('&#32;\n\n054','&#32;\n\n\n\n054'),split.replace('&#32;\n\n054','&#32;\n\n\n\n\n054')];
  for(let i=1;i<=4;i++){
    const result=await step(`enter-${i}`,()=>key('Enter'));row.steps.push(result);result.state=await state();result.trace=await page('window.qaGapPatchTrace');
    assert.equal(result.source,states[i],`Enter ${i} source`);
    assert.equal(result.state.cls,i===1?'':'wysiwyg-gap'); assert.equal(result.state.offset,i===1?0:i-2);
    assert.equal(result.state.lines,i===1?0:i-1);
    assert.equal((await history()).undo,i===1||i===2?1:i-1);
  }
  for(let i=4;i>=1;i--){
    if(i===1){const start=Date.now();await key('Z',2);row.steps.push({label:'undo-1',outer:Date.now()-start,roots:0,noHistory:true});assert.equal(await exact(),source);assert.equal((await history()).undo,0);continue;}
    const result=await step(`undo-${i}`,()=>key('Z',2));row.steps.push(result);result.trace=await page('window.qaHistoryTrace.splice(0)');result.state=await state();
    assert.equal(result.source,i===2?states[0]:states[i-1],`Undo ${i}`);
    if(i===2){assert.equal(result.state.cls,'');assert.equal(result.state.offset,8);}
    else {assert.equal(result.state.cls,'wysiwyg-gap');assert.equal(result.state.lines,i===4?2:1);assert.equal(result.state.offset,i===4?1:0);}
  }
  assert.equal(await exact(),source);
  assert.ok(row.steps.filter(s=>['enter-3','enter-4','undo-4','undo-3','undo-2'].includes(s.label)).every(s=>s.roots===0&&s.outer<1000),JSON.stringify(row.steps.map(({label,outer,roots})=>({label,outer,roots}))));
});
cases.set('screenshot-history', async row => {
  await advanced(); const source=await exact(), at=source.indexOf('Passage 039, checkpoint 01:');
  const lines=Array.from({length:8},(_,i)=>`${i+1}. sdf${i===7?'asdfds':'dsaf'}`);
  await raw(at); await command('Input.insertText',{text:lines.join('\n')+'\n\n'}); await ready(); await visual();
  const target=selector('sdfdsaf'); await caret(target,3);
  row.steps=[]; const states=[await exact()];
  for(let i=0;i<3;i++){const result=await step(`enter-${i+1}`,()=>key('Enter'));row.steps.push(result);assert.notEqual(result.source,states.at(-1));states.push(result.source);}
  for(let i=0;i<3;i++){const result=await step(`undo-${i+1}`,()=>key('Z',2));row.steps.push(result);assert.equal(result.source,states[2-i]);}
  for(let i=0;i<3;i++){const result=await step(`redo-${i+1}`,()=>key('Y',2));row.steps.push(result);assert.equal(result.source,states[i+1]);}
  assert.ok(row.steps.every(s=>s.outer<1000),JSON.stringify(row.steps));
});
cases.set('screenshot-paragraph-history', async row => {
  await advanced(); const original=await exact(), at=original.indexOf('Passage 039, checkpoint 01:');
  const labels=['sdfdsaf','sadfasdf','sdfsadf','dasfasdf','sdfsdaf','sdfsdaf','sdfasdf','sadfasdfds'];
  const lines=labels.map((text,i)=>`${i+1}. ${text}`);
  await raw(at); await command('Input.insertText',{text:lines.join('\n')+'\n\n'}); await ready(); await visual();
  const baseline=await exact(); assert.ok(baseline.includes(lines.join('\n'))); await page('historyClear()');
  const target=selector('Passage 038, checkpoint 01');
  const length=await page(`(${target}).textContent.length`);
  await focus(target,length); row.steps=[];
  const listAt=baseline.indexOf('1. sdfdsaf');
  const states=[baseline,baseline,baseline.slice(0,listAt)+'\n\n'+baseline.slice(listAt),baseline.slice(0,listAt)+'\n\n\n'+baseline.slice(listAt)];
  for(let i=1;i<=3;i++){const result=await step(`enter-${i}`,()=>key('Enter'));row.steps.push(result);result.state=await state();assert.equal(result.source,states[i]);assert.equal(result.state.cls,'wysiwyg-gap');assert.equal(result.state.lines,i);assert.equal(result.state.offset,i-1);}
  for(let i=3;i>=1;i--){if(i===1){const start=Date.now();await key('Z',2);const current=await state();row.steps.push({label:'undo-1',outer:Date.now()-start,roots:0,noHistory:true,state:current});assert.equal(await exact(),baseline);assert.equal((await history()).undo,0);assert.equal(current.cls,'wysiwyg-gap');assert.equal(current.lines,1);assert.equal(current.offset,0);continue;}const result=await step(`undo-${i}`,()=>key('Z',2));row.steps.push(result);result.state=await state();assert.equal(result.source,states[i-1]);assert.equal(result.state.cls,'wysiwyg-gap');assert.equal(result.state.lines,i-1);assert.equal(result.state.offset,i-2);}
  for(let i=1;i<=3;i++){if(i===3){const start=Date.now();await key('Y',2);const current=await state();row.steps.push({label:'redo-3',outer:Date.now()-start,roots:0,noHistory:true,state:current});assert.equal(await exact(),states[3]);assert.equal((await history()).redo,0);assert.equal(current.cls,'wysiwyg-gap');assert.equal(current.lines,3);assert.equal(current.offset,2);continue;}const result=await step(`redo-${i}`,()=>key('Y',2));row.steps.push(result);result.state=await state();assert.equal(result.source,i===1?states[2]:states[3]);assert.equal(result.state.cls,'wysiwyg-gap');assert.equal(result.state.lines,i+1);assert.equal(result.state.offset,i);}
  assert.ok(row.steps.every(s=>s.outer<1000),JSON.stringify(row.steps.map(({label,outer,mutation,raf,roots})=>({label,outer,mutation,raf,roots}))));
});
cases.set('numbered-eight', async row => {
  await advanced(); const source=await exact(), anchor='Passage 038, checkpoint 13:';
  const at=source.indexOf('Passage 039, checkpoint 01:'); assert.ok(at>0);
  const lines=Array.from({length:8},(_,i)=>`${i+1}. sdf${i===7?'asdfds':'dsaf'}`);
  const labels=['sdfdsaf','sadfasdf','sdfsadf','dasfasdf','sdfsdaf','sdfsdaf','sdfasdf','sadfasdfds'];
  lines.forEach((line,i)=>{lines[i]=`${i+1}. ${labels[i]}`;});
  await raw(at); await command('Input.insertText',{text:lines.join('\n')+'\n\n'}); await ready(); await visual();
  const text=await exact(); assert.ok(text.includes(lines.join('\n')));
  await point(selector(labels[0]),0);
  const a=await page(`(()=>{const e=${selector(labels[0])},r=document.createRange();r.setStart(e.firstChild,0);r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left+2),y:Math.round(b.top+b.height/2)};})()`);
  const b=await page(`(()=>{const e=${selector(labels[7])},r=document.createRange();r.setStart(e.firstChild,e.firstChild.length);r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left+1),y:Math.round(b.top+b.height/2)};})()`);
  await page('window.qaDrag=[];for(const t of ["mousedown","mousemove","mouseup","selectionchange"])document.addEventListener(t,e=>{const s=getSelection();window.qaDrag.push({type:t,target:e.target?.tagName,text:s.toString(),a:s.anchorOffset,b:s.focusOffset});},true);');
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:a.x,y:a.y,button:'none',buttons:0});
  await command('Input.dispatchMouseEvent',{type:'mousePressed',x:a.x,y:a.y,button:'left',buttons:1,clickCount:1});
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:b.x,y:b.y,button:'none',buttons:1});
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.x,y:b.y,button:'left',buttons:0,clickCount:1});
  row.selected=await page('getSelection().toString()'); row.drag=await page('window.qaDrag'); await key('Backspace'); await ready();
  row.after=await exact(); row.warning=await page('document.querySelector("#wysiwyg-surface [role=status]")?.textContent');
  row.delta=[]; if(row.after!==source){let at=0;while(at<source.length&&source[at]===row.after[at])at++;let end=0;while(end<source.length-at&&end<row.after.length-at&&source[source.length-1-end]===row.after[row.after.length-1-end])end++;row.delta=[{at,before:source.slice(Math.max(0,at-35),source.length-end+35),after:row.after.slice(Math.max(0,at-35),row.after.length-end+35)}];}
  assert.equal(row.warning,''); assert.equal(row.after,source,JSON.stringify(row.delta));
});
cases.set('advanced-unresolved-link', async row => {
  await advanced(); const original=await exact(), anchor='Follow the [middle link][middle].';
  const at=original.indexOf(anchor); assert.ok(at>0);
  await raw(at); await page(`markdownEditor.setSelectionRange(${at},${at+anchor.length})`);
  await command('Input.insertText',{text:'Follow the [missing][ref].'}); await ready();
  const source=await exact(); assert.equal(source,original.replace(anchor,'Follow the [missing][ref].'));
  const end=source.indexOf('Follow the [missing][ref].')+'Follow the [missing][ref].'.length;
  await raw(end); await type('Q'); await ready(); row.source=await exact();
  row.rendered=await page(`(()=>{const r=[...viewer.querySelectorAll('li')].find(n=>n.textContent.includes('[missing][ref]'));return {text:r?.textContent,links:r?.querySelectorAll('a').length};})()`);
  assert.equal(row.source,source.replace('Follow the [missing][ref].','Follow the [missing][ref].Q'));
  assert.equal(row.rendered.links,0); assert.ok(row.rendered.text.includes('Follow the [missing][ref].Q'));
});
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const unknown=names.filter(name=>!cases.has(name)); if(unknown.length) throw new Error(`Unknown EIGHT_CASE: ${unknown.join(',')}`);
  for(const [name,fn] of cases){if(names.length&&!names.includes(name))continue;const row={name,zoom,status:'FAIL'};
    activeRow=row;try{await open(name);await fn(row);row.status='PASS';}catch(e){row.error=e.stack;try{row.debug=await page('({history:window.qaHistoryTrace,gap:window.qaGapPatchTrace,advanced:window.qaAdvancedTrace,lists:[...viewer.querySelectorAll("li")].filter(n=>n.textContent.includes("Follow")||n.textContent.includes("missing")).map(n=>n.outerHTML)})');}catch{}}finally{write(row);console.log(`${row.status} ${name}${row.error?'\n'+row.error:''}`);await close();}
    if(row.status!=='PASS') process.exitCode=1;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
