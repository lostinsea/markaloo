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
let child, socket, seq = 0;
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
  const code = { Enter:13, Backspace:8, Delete:46, Z:90, Y:89 }[value] ?? value.toUpperCase().charCodeAt(0);
  const common = { key: value.length === 1 ? value.toLowerCase() : value, code: value.length === 1 ? `Key${value.toUpperCase()}` : value, windowsVirtualKeyCode: code, modifiers };
  await command('Input.dispatchKeyEvent', { type:'keyDown', ...common, ...(value === 'Enter' ? { text:'\r', unmodifiedText:'\r' } : {}) });
  if (value.length === 1 && !(modifiers & 3)) await command('Input.dispatchKeyEvent', { type:'char', ...common, text:value, unmodifiedText:value });
  await command('Input.dispatchKeyEvent', { type:'keyUp', ...common });
};
const type = async text => { for (const c of text) await key(c); };
const exact = () => page('window.CustomTabs.snapshotExactEditorContent()');
const ready = () => wait('ready', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion');
const selector = text => `[...viewer.querySelectorAll('p[contenteditable=true],li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent.startsWith(${q(text)}))`;
const cell = (row,column) => `viewer.querySelectorAll('table')[1].rows[${row}].cells[${column}]`;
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
const mutate = async () => page(`window.qaEight=[];window.qaEightObserver?.disconnect();window.qaEightObserver=new MutationObserver(entries=>{for(const e of entries)if(e.type==='childList')window.qaEight.push({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length,t:performance.now()});});window.qaEightObserver.observe(viewer,{childList:true,subtree:true});`);
const mutations = () => page('window.qaEight');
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
  await caret(selector('Bullet 008: inspect'),1); await key('End'); await key('Enter'); await ready();
  row.before=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML})');
  await click(control('bullet')); await ready(); row.after=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML,warning:document.querySelector("#wysiwyg-surface [role=status]")?.textContent})');
  assert.equal(row.after.warning,''); assert.notEqual(row.after.html?.slice(0,3),'<li');
});
cases.set('empty-numbered', async row => {
  await caret(selector('Step 008: record'),1); await key('End'); await key('Enter'); await ready();
  row.before=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML})');
  await click(control('ordered')); await ready(); row.after=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML,warning:document.querySelector("#wysiwyg-surface [role=status]")?.textContent})');
  assert.equal(row.after.warning,''); assert.notEqual(row.after.html?.slice(0,3),'<li');
});
cases.set('rendered-table', async row => {
  const target=cell(1,2), initial=await exact(); await caret(target,0);
  await type('Q'); await ready(); row.typed=await exact(); row.warning=await page('document.querySelector("#wysiwyg-surface [role=status]")?.textContent');
  assert.equal(row.warning,''); assert.notEqual(row.typed,initial);
});
cases.set('rendered-table-screenshot', async row => {
  const target=cell(1,2), initial=await exact(); await caret(target,0);
  await type('sdfsfdds'); await ready();
  const before=await exact(); row.afterFirst=before;
  await caret(target,0); await type('! cant type here'); await ready();
  row.after=await exact(); row.warning=await page('document.querySelector("#wysiwyg-surface [role=status]")?.textContent');
  assert.equal(row.warning,''); assert.notEqual(row.after,initial);
});
cases.set('advanced-table-cells', async row => {
  await advanced(); const source=await exact(); const table='Intake row 008';
  row.cells=[];
  for(let column=1;column<=16;column++){
    const field=String(column).padStart(2,'0'), text=`${table}, field ${field}, review state pending`;
    const at=source.indexOf(text)+text.length-8; assert.ok(at>=0);
    await raw(at); await mutate(); const start=Date.now(); await type('Q'); await ready();
    const after=await exact(), items=await mutations();
    row.cells.push({column,ms:Date.now()-start,roots:items.filter(e=>e.target==='viewer').length,exact:after.includes(text.slice(0,-8)+'Q'+text.slice(-8))});
    await key('Z',2); await ready();
  }
  assert.ok(row.cells.every(c=>c.exact&&c.roots===0),JSON.stringify(row.cells));
});
cases.set('advanced-table-rows', async row => {
  await advanced(); const source=await exact(); row.rows=[];
  for(const rowNumber of [1,3,5,8,10,12]){
    const text=`Intake row ${String(rowNumber).padStart(3,'0')}, field 03, review state pending`;
    const at=source.indexOf(text)+text.length-8; assert.ok(at>=0);
    await raw(at); await mutate(); const start=Date.now(); await type('Q'); await ready();
    const after=await exact(), items=await mutations();
    row.rows.push({row:rowNumber,ms:Date.now()-start,roots:items.filter(e=>e.target==='viewer').length,exact:after.includes(text.slice(0,-8)+'Q'+text.slice(-8))});
    await key('Z',2); await ready();
  }
  assert.ok(row.rows.every(c=>c.exact&&c.roots===0),JSON.stringify(row.rows));
});
cases.set('advanced-lists', async row => {
  await advanced(); const source=await exact(); row.items=[];
  for(const text of ['Bullet 008: inspect this entry before moving to the next block.','Step 008: record the editing result and check Undo.','Nested observation']){
    const at=source.indexOf(text)+8; assert.ok(at>=8);
    await raw(at); await mutate(); const start=Date.now(); await type('Q'); await ready();
    const after=await exact(), items=await mutations();
    row.items.push({text,ms:Date.now()-start,roots:items.filter(e=>e.target==='viewer').length,exact:after.includes(text.slice(0,8)+'Q'+text.slice(8))});
    await key('Z',2); await ready();
  }
  assert.ok(row.items.every(c=>c.exact&&c.roots===0),JSON.stringify(row.items));
});
cases.set('repeated-enter', async row => {
  await caret(selector('Passage 054, checkpoint 01'),8);
  row.steps=[]; const source=await exact();
  for(let i=1;i<=4;i++){await mutate();const start=Date.now();await key('Enter');await ready();row.steps.push({i,ms:Date.now()-start,roots:(await mutations()).filter(e=>e.target==='viewer').length});}
  for(let i=4;i>=1;i--){const start=Date.now();await key('Z',2);await ready();row.steps.push({undo:i,ms:Date.now()-start,roots:(await mutations()).filter(e=>e.target==='viewer').length});}
  assert.equal(await exact(),source);
});
cases.set('screenshot-history', async row => {
  await advanced(); const source=await exact(), at=source.indexOf('Passage 039, checkpoint 01:');
  const lines=Array.from({length:8},(_,i)=>`${i+1}. sdf${i===7?'asdfds':'dsaf'}`);
  await raw(at); await command('Input.insertText',{text:lines.join('\n')+'\n\n'}); await ready(); await visual();
  const target=selector('sdfdsaf'); await caret(target,3);
  row.steps=[];
  for(let i=0;i<3;i++){const start=Date.now();await key('Enter');await ready();row.steps.push({enter:i+1,ms:Date.now()-start});}
  for(let i=0;i<3;i++){const start=Date.now();await key('Z',2);await ready();row.steps.push({undo:i+1,ms:Date.now()-start});}
  for(let i=0;i<3;i++){const start=Date.now();await key('Y',2);await ready();row.steps.push({redo:i+1,ms:Date.now()-start});}
  assert.ok(row.steps.every(s=>s.ms<1000),JSON.stringify(row.steps));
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
  assert.equal(row.warning,'');     assert.equal(row.after.replace(/\n{3,}/g,'\n\n'),text.replace(lines.join('\n')+'\n\n','').replace(/\n{3,}/g,'\n\n'));
});
async function main(){
  fs.mkdirSync(out,{recursive:true});
  for(const [name,fn] of cases){if(names.length&&!names.includes(name))continue;const row={name,zoom,status:'FAIL'};
    try{await open(name);await fn(row);row.status='PASS';}catch(e){row.error=e.stack;}finally{write(row);console.log(`${row.status} ${name}${row.error?'\n'+row.error:''}`);await close();}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
