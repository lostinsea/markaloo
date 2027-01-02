const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const out = process.env.EIGHT_OUT || 'C:\\qa\\eight';
const exe = process.env.EIGHT_EXE || 'C:\\qa\\installed\\Markaloo Visual Preview.exe';
const root = process.env.EIGHT_FIXTURE || 'C:\\qa\\canonical';
const zoom = Number(process.env.EIGHT_ZOOM || 140);
const names = (process.env.EIGHT_CASE || '').split(',').filter(Boolean);
const port = Number(process.env.EIGHT_PORT || 9255);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const q = JSON.stringify;
let child, socket, seq = 0, activeRow;
const pending = new Map();
const command = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
});
const diagnostic = error => error?.stack ?? (typeof error === 'string' ? error : JSON.stringify(error));
async function browserCommand(method, params = {}) {
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  if (!version.webSocketDebuggerUrl) throw Error('Browser CDP endpoint unavailable');
  const browser = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{browser.onopen=resolve;browser.onerror=reject;});
  try {
    return await new Promise((resolve,reject)=>{
      browser.onmessage=event=>{const message=JSON.parse(event.data);if(message.id!==1)return;message.error?reject(Error(`${method}: ${JSON.stringify(message.error)}`)):resolve(message.result);};
      browser.send(JSON.stringify({id:1,method,params}));
    });
  } finally { browser.close(); }
}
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
  const p = await page(`(()=>{const e=document.querySelector(${q(selector)});if(!e)throw Error('missing click target '+${q(selector)});e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(h===e||e.contains(h)),visible:!!e.getClientRects().length&&r.width>0&&r.height>0,disabled:e.disabled===true,rect:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},inner:{width:innerWidth,height:innerHeight},tag:h?.tagName,id:h?.id,className:h?.className};})()`);
  assert.ok(p.visible&&!p.disabled&&p.hit&&p.x>=0&&p.x<p.inner.width&&p.y>=0&&p.y<p.inner.height,`click target ${selector}: ${JSON.stringify(p)}`);
  for (const [type, button, buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
};
const key = async (value, modifiers = 0) => {
  const special = { End:35, Home:36, ArrowLeft:37, ArrowUp:38, ArrowRight:39, ArrowDown:40, Enter:13, Backspace:8, Delete:46, Z:90, Y:89 };
  const punctuation = { '!': [49, 'Digit1', 8], ' ': [32, 'Space', 0], '-': [189, 'Minus', 0], '.': [190, 'Period', 0], '/': [191, 'Slash', 0],
    '(': [57, 'Digit9', 8], ')': [48, 'Digit0', 8], '"': [222, 'Quote', 8] };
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
const exactSelector = text => `[...viewer.querySelectorAll('p[contenteditable=true],li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent===${q(text)})`;
const cell = (row,column) => `viewer.querySelectorAll('table')[1].rows[${row}].cells[${column}]`;
const replaceSecond = (source, anchor, replacement) => {
  const at=source.indexOf(anchor,source.indexOf(anchor)+anchor.length);
  assert.ok(at>0); return source.slice(0,at)+replacement+source.slice(at+anchor.length);
};
const raw = async at => {
  const normalized=await page(`window.CustomTabs.snapshotExactEditorContent().slice(0,${at}).replace(/\\r\\n?/g,'\\n').length`);
  await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${normalized},${normalized})`);
  await ready();
};
const advanced = async () => {
  if(await page('indexPanel.classList.contains("visible")')) {
    await click('#closeIndex');
    await wait('TOC closed','!indexPanel.classList.contains("visible")');
  }
  if(await page('advancedSequence===fileOpenSequence'))return;
  await click(control('advanced')); await wait('Advanced','advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
};
const visual = async () => {
  if(await page('advancedSequence!==fileOpenSequence'))return;
  if(activeRow?.name==='contextual-task-history')await page(`window.qaVisualClick=[];for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])document.addEventListener(type,e=>{const b=e.target?.closest?.('#exitEditBtn'),x=e.clientX,y=e.clientY,rect=document.querySelector('#exitEditBtn')?.getBoundingClientRect();window.qaVisualClick.push({type:e.type,target:e.target?.tagName,id:e.target?.id,button:e.button,detail:e.detail,trusted:e.isTrusted,x,y,focus:document.activeElement?.id,advanced:advancedSequence,revision:editorModeRevision,exit:!!b,rect:rect&&{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom}});},true);`);
  const state=()=>page(`(()=>{const e=document.querySelector('#exitEditBtn'),r=e?.getBoundingClientRect(),x=r?.left+r?.width/2,y=r?.top+r?.height/2,h=Number.isFinite(x)&&Number.isFinite(y)?document.elementFromPoint(x,y):null,s=getSelection();return {advanced:advancedSequence,sequence:fileOpenSequence,revision:editorModeRevision,renderGeneration,rendered:visualRendered&&{source:visualRendered.source===window.CustomTabs.snapshotExactEditorContent(),generation:visualRendered.generation,sequence:visualRendered.sequence,tab:visualRendered.tab===currentDocumentActionOwner()},surface:!!visualSurface,hidden:document.querySelector('#wysiwyg-surface')?.hidden,editable:!!viewer.querySelector('[contenteditable=true]'),index:indexPanel.classList.contains('visible'),focus:document.activeElement?.id||document.activeElement?.tagName,selection:s.toString(),anchor:s.anchorOffset,exit:{rect:r&&{left:r.left,top:r.top,right:r.right,bottom:r.bottom},visible:!!e?.getClientRects().length,hit:!!h&&(h===e||e.contains(h)),tag:h?.tagName,id:h?.id,className:String(h?.className??'')}};})()`);
  if(activeRow?.name==='contextual-task-history')activeRow.visualBefore=await state();
  await wait('Advanced layout settled','!editorPanel.classList.contains("visual-advanced-opening-panel")');
  if(activeRow?.name==='contextual-task-history')activeRow.visualSettled=await state();
  await click('#exitEditBtn');
  if(activeRow?.name==='contextual-task-history'){activeRow.visualClicked=await state();activeRow.visualClick=await page('window.qaVisualClick');}
  await ready();
  try { await wait('Visual bindings','window.markaloo?.wysiwygPocEnabled===true&&advancedSequence!==fileOpenSequence&&!!visualSurface&&!document.querySelector("#wysiwyg-surface")?.hidden&&!!viewer.querySelector("[contenteditable=true]")'); }
  catch(error) { if(activeRow?.name==='contextual-task-history')activeRow.visualAfter=await state();throw error; }
  if(activeRow?.name==='contextual-task-history')activeRow.visualAfter=await state();
};
const point = async (target, offset = 0) => page(`(()=>{const e=${target};e.scrollIntoView({block:'center',behavior:'instant'});const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n){n=e;left=0;}const r=document.createRange();r.setStart(n,left);r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};})()`);
const caret = async (target, offset = 0) => {
  const p = await point(target, offset);
  for (const [type, button, buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent', { type, x:p.x, y:p.y, button, buttons, clickCount:type==='mouseMoved'?0:1 });
};
const control = name => `#wysiwyg-surface [data-action=${name}]`;
const history = () => page(`({undo:undoHistory.length,redo:redoHistory.length,undoDisabled:document.querySelector(${q(control('undo'))}).disabled,redoDisabled:document.querySelector(${q(control('redo'))}).disabled})`);
const mutate = async () => page(`window.qaEight=[];window.qaEightTarget=null;window.qaEightObserver?.disconnect();window.qaEightObserver=new MutationObserver(entries=>{for(const e of entries)if(e.type==='childList'||e.type==='characterData'||e.type==='attributes')window.qaEight.push({target:e.target.id||e.target.tagName||e.target.parentElement?.tagName,targetHit:!!window.qaEightTarget&&(e.target===window.qaEightTarget||window.qaEightTarget.contains?.(e.target)||[...e.removedNodes].some(n=>n===window.qaEightTarget||n.contains?.(window.qaEightTarget))),type:e.type,attribute:e.attributeName,added:e.addedNodes?.length||0,removed:e.removedNodes?.length||0,t:performance.now()});});window.qaEightObserver.observe(viewer,{childList:true,characterData:true,attributes:true,attributeFilter:['title','alt','src'],subtree:true});`);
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
const os = (mode,args=[]) => execFileSync(process.env.EIGHT_OS_EXE||path.join(__dirname,'human-input.exe'),[mode,...args],{encoding:'utf8',timeout:15000}).trim();
const osPoint = async (expression, offset=0, end=false) => {
  return page(`(()=>{const e=${expression};if(!e)throw Error('missing OS R1 target');e.scrollIntoView({block:'center',behavior:'instant'});const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n){n=e;left=0;}const r=document.createRange();r.setStart(n,left);r.collapse(true);const b=r.getBoundingClientRect(),x=Math.round(${end}?b.right:b.left),y=Math.round(b.top+b.height/2),hit=document.elementFromPoint(x,y),caret=document.caretPositionFromPoint(x,y);return {x,y,hit:hit?.tagName,hitText:hit?.textContent?.slice(0,60),caret:caret?.offsetNode?.parentElement?.tagName,offset:caret?.offset,node:n.nodeType===Node.TEXT_NODE?n.data:null,nodeOffset:left};})()`);
};
const r1DragPoint = (expression,offset,end=false) => page(`(()=>{const e=${expression};if(!e)throw Error('missing R1 glyph target');e.scrollIntoView({block:'center',behavior:'instant'});const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n||n.nodeType!==Node.TEXT_NODE)throw Error('missing R1 glyph text');const boundary=document.createRange();boundary.setStart(n,left);boundary.collapse(true);const b=boundary.getBoundingClientRect(),glyph=document.createRange();const at=${end}?left-1:left;if(at<0||at>=n.length)throw Error('missing R1 glyph');glyph.setStart(n,at);glyph.setEnd(n,at+1);const g=glyph.getBoundingClientRect(),y=Math.round(g.top+g.height/2),origin=${end}?g.right:g.left,steps=${end}?[-2,-1,0,-3,1,2]:[-2,-1,0,1,2,3];const probes=steps.map(delta=>{const x=Math.round(origin+delta),h=document.elementFromPoint(x,y),c=document.caretPositionFromPoint(x,y);return {delta,x,y,hit:h?.tagName,caret:c?.offsetNode?.parentElement?.tagName,offset:c?.offset,node:c?.offsetNode===n,inside:e.contains(h),glyph:{left:g.left,right:g.right,top:g.top,bottom:g.bottom},boundary:{left:b.left,right:b.right,top:b.top,bottom:b.bottom}};});const chosen=probes.find(p=>p.inside&&p.node&&p.offset===left);return {chosen,probes,node:n.data,nodeOffset:left,expected:left};})()`);
const osMouse = (window,p,flags) => os('mouse',['-X',String(window.x+p.x),'-Y',String(window.y+p.y),'-Flags',String(flags)]);
const osClickAt = async p => {const window=await osFocus();osMouse(window,p,0);await delay(100);osMouse(window,p,2);await delay(80);osMouse(window,p,4);await delay(100);};
const osDbl = async p => {
  const window=await osFocus();osMouse(window,p,0);await delay(100);osMouse(window,p,2);await delay(60);osMouse(window,p,4);await delay(90);osMouse(window,p,2);await delay(60);osMouse(window,p,4);await delay(150);
};
const osDrag = async (a,b) => {
  const window=await osFocus();osMouse(window,a,0);await delay(100);
  os('drag',['-X',String(window.x+a.x),'-Y',String(window.y+a.y),'-File',`${window.x+b.x},${window.y+b.y}`]);await delay(150);
};
const osKey = (name,flags=0) => {
  const vk={Enter:13,End:35,Home:36,Backspace:8,Delete:46,Shift:16,Ctrl:17,Z:90,Y:89,'!':49,' ':32,ArrowLeft:37,ArrowRight:39}[name]??name.toUpperCase().charCodeAt(0);
  os('key',['-Key',String(vk),'-Flags',String(flags)]);
};
const osType = async text => {
  for(const c of text){const shifted=/[A-Z!]/.test(c);if(shifted)osKey('Shift');osKey(c);await delay(35);osKey(c,2);if(shifted)osKey('Shift',2);await delay(60);}
};
const osHistory = async name => {osKey('Ctrl');osKey(name);await delay(50);osKey(name,2);osKey('Ctrl',2);await delay(100);};
const physicalState = () => page(`(()=>{const e=${cell(1,2)},s=getSelection(),n=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement;return {html:e.innerHTML,text:e.textContent,active:document.activeElement===e,focus:document.hasFocus(),selection:s.toString(),anchor:n?.outerHTML?.slice(0,140),offset:s.anchorOffset,focusOffset:s.focusOffset,warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
const physicalCaret = () => page(`(()=>{const e=${cell(1,2)},s=getSelection(),n=s.anchorNode;return {collapsed:s.isCollapsed,anchor:e===n,focus:e===s.focusNode,anchorOffset:s.anchorOffset,focusOffset:s.focusOffset,child:e===n?e.childNodes[s.anchorOffset]?.nodeName:n?.nodeType===Node.TEXT_NODE?n.nextSibling?.nodeName:n?.nextSibling?.nodeName,previous:e===n?e.childNodes[s.anchorOffset-1]?.nodeName:n?.nodeType===Node.TEXT_NODE?n.previousSibling?.nodeName:n?.previousSibling?.nodeName,next:e===n?e.childNodes[s.anchorOffset+1]?.nodeName:n?.nodeType===Node.TEXT_NODE?n.nextSibling?.nodeName:n?.nextSibling?.nodeName,text:n?.nodeType===Node.TEXT_NODE?n.data:null};})()`);
const physicalMonitor = () => page(`window.qaPhysical=[];for(const t of ['keydown','keyup','mousedown','mouseup','selectionchange','beforeinput','input'])document.addEventListener(t,e=>{const s=getSelection();window.qaPhysical.push({type:t,key:e.key,code:e.code,trusted:e.isTrusted,detail:e.detail,buttons:e.buttons,input:e.inputType,data:e.data,target:e.target?.tagName,text:s.toString(),a:s.anchorOffset,b:s.focusOffset,t:performance.now()});},true);`);
const physicalRecord = async (row,label) => {await delay(100);row.steps.push({label,state:await physicalState(),source:await exact(),events:await page('window.qaPhysical.splice(0)')});};
const osFocus = async () => {
  const state=JSON.parse(os('window'));
  if(state.handle!==state.foreground && !await page('document.hasFocus()')) execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'human-pacing.ps1'),'-Mode','markaloo'],{encoding:'utf8',timeout:15000});
  return JSON.parse(os('window'));
};
const selectionWitness = labels => page(`(()=>{const s=getSelection(),h=CSS.highlights.get('markaloo-visual-drag'),r=h?.values().next().value??(s.rangeCount?s.getRangeAt(0):null);const list=[...viewer.querySelectorAll('ol > li')].filter(n=>${q(labels)}.includes(n.textContent.trim()));const item=n=>(n?.nodeType===Node.ELEMENT_NODE?n:n?.parentElement)?.closest('li')?.textContent.trim();return {native:s.toString(),held:h?[...h].map(r=>r.toString()).join(''):'',start:item(r?.startContainer),end:item(r?.endContainer),startOffset:r?.startOffset,endOffset:r?.endOffset,items:list.filter(n=>r?.intersectsNode(n)).map(n=>n.textContent.trim()),focus:document.hasFocus(),active:document.activeElement?.textContent?.slice(0,50),warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
const osEndpoint = async (label,end=false) => {
  const target=`[...viewer.querySelectorAll('li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent===${q(label)})`;
  return page(`(()=>{const e=${target};if(!e)throw Error('missing OS list '+${q(label)});const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(n.length)break;if(!n)throw Error('missing OS text '+${q(label)});const at=${end}?n.length-1:0,r=document.createRange();r.setStart(n,at);r.setEnd(n,at+1);const b=r.getBoundingClientRect(),x=Math.round(${end}?b.right+1:b.left+Math.min(4,b.width/2)),y=Math.round(b.top+b.height/2),hit=document.elementFromPoint(x,y),caret=document.caretPositionFromPoint(x,y);return {x,y,hit:hit?.tagName,hitText:hit?.textContent?.slice(0,50),caret:caret?.offsetNode?.parentElement?.tagName,offset:caret?.offset,rect:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},inner:{width:innerWidth,height:innerHeight}};})()`);
};
const osDragLabels = async (labels,row) => {
  await point(selector(labels[0]),0);
  const visible = await page(`(()=>{const first=${selector(labels[0])},last=${selector(labels.at(-1))},s=getViewerScroller(),box=s.getBoundingClientRect();if(!first||!last)throw Error('missing list drag endpoints');const a=first.getBoundingClientRect(),b=last.getBoundingClientRect(),top=box.top+20,bottom=Math.min(box.bottom,innerHeight)-20;if(b.bottom>bottom||a.top<top){s.scrollTop+=(b.bottom>bottom?b.bottom-bottom:a.top-top)/(s.currentCSSZoom||1);}const ar=first.getBoundingClientRect(),br=last.getBoundingClientRect();return {a:{top:ar.top,bottom:ar.bottom},b:{top:br.top,bottom:br.bottom},top,bottom,scroll:s.scrollTop};})()`);
  const cdp=process.env.EIGHT_NO_OS==='1';
  const a=await osEndpoint(labels[0]), b=await osEndpoint(labels.at(-1),true), window=cdp?null:await osFocus();
  row.inputMethod=cdp?'CDP trusted pointer (not physical OS input)':'physical OS input';
  row.endpoints={a,b,window,visible};
  assert.equal(a.hit,'LI'); assert.equal(b.hit,'LI');
  assert.ok(a.y>=0&&a.y<a.inner.height&&b.y>=0&&b.y<b.inner.height,JSON.stringify(row.endpoints));
  if(cdp) assert.ok(a.inner.width>500&&a.inner.height>400,JSON.stringify(a.inner));
  else assert.ok(window.clientWidth>500&&window.clientHeight>400,JSON.stringify(window));
  assert.equal(await page('document.hasFocus()'),true);
  await page(`window.qaOsDrag=[];for(const t of ['mousedown','mousemove','mouseup','selectionchange'])document.addEventListener(t,e=>{const s=getSelection();window.qaOsDrag.push({type:t,trusted:e.isTrusted,buttons:e.buttons,x:e.clientX,y:e.clientY,target:e.target?.tagName,text:s.toString(),a:s.anchorOffset,b:s.focusOffset});},true);`);
  if(cdp) {
    await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:a.x,y:a.y,button:'none',buttons:0});
    await command('Input.dispatchMouseEvent',{type:'mousePressed',x:a.x,y:a.y,button:'left',buttons:1,clickCount:1,modifiers:0});
    for(let i=1;i<=12;i++) {
      await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:a.x+(b.x-a.x)*i/12,y:a.y+(b.y-a.y)*i/12,button:'none',buttons:1});
      await delay(30);
    }
    await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.x,y:b.y,button:'left',buttons:0,clickCount:1});
  } else {
    os('mouse',['-X',String(window.x+a.x),'-Y',String(window.y+a.y),'-Flags','0']);
    await delay(150);
    os('drag',['-X',String(window.x+a.x),'-Y',String(window.y+a.y),'-File',`${window.x+b.x},${window.y+b.y}`]);
  }
  await delay(150);
  row.events=await page('window.qaOsDrag');
  row.selection=await selectionWitness(labels);
  assert.ok(row.events.some(e=>e.type==='mousedown'&&e.trusted));
  assert.ok(row.events.filter(e=>e.type==='mousemove'&&e.buttons===1&&e.trusted).length>=5);
  assert.ok(row.events.some(e=>e.type==='mouseup'&&e.trusted));
  assert.deepEqual(row.selection.items,labels,JSON.stringify(row.selection));
  assert.equal(row.selection.start,labels[0]); assert.equal(row.selection.end,labels.at(-1));
  for(const label of labels) assert.ok((row.selection.held||row.selection.native).includes(label),`${label} absent: ${JSON.stringify(row.selection)}`);
};
const advancedListTarget = (label,offset=label.length) => page(`(()=>{const label=${q(label)},offset=${offset};const rows=[...viewer.querySelectorAll('li')];let row=label.includes('[middle link]')?rows.find(r=>r.querySelector('a')?.textContent==='middle link'):null;if(!row)row=rows.find(r=>[...r.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.data.includes(label)||n.matches?.('[data-wysiwyg-list-host]')&&n.textContent.includes(label)));if(!row)throw Error('missing list target '+label);let node=[...row.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.data.includes(label)||n.matches?.('[data-wysiwyg-list-host]')&&n.textContent.includes(label));if(label.includes('[middle link]')){const a=row.querySelector('a');if(!a?.getAttribute('href'))return null;node=a.nextSibling;} if(!node)throw Error('missing mounted text '+label);const old=node.textContent,at=old.indexOf(label);window.qaListTarget=node;return {expression:'window.qaListTarget',expected:label.includes('[middle link]')?old+'Q':old.slice(0,at+offset)+'Q'+old.slice(at+offset)};})()`);
async function step(label, action, checks, target) {
  const start = Date.now(), event = await page('performance.now()');
  await mutate();
  const mounted=await page(`(()=>{const explicit=${target ? 'true' : 'false'};if(explicit)window.qaEightTarget=${target?.expression || 'null'};else {const s=getSelection(),n=s?.anchorNode,e=n?.nodeType===Node.ELEMENT_NODE?n:n?.parentElement,active=document.activeElement,selected=e&&viewer.contains(e)?e.closest('td,th,li,p,h1,h2,h3,h4,h5,h6,pre')||e:null;if(active===markdownEditor){const at=markdownEditor.selectionStart;window.qaEightTarget=visualRendered?.blocks?.find(b=>b.from<=at&&at<=b.to)?.body??null;}else window.qaEightTarget=selected||(viewer.contains(active)&&active!==viewer?active:null);}return !!window.qaEightTarget&&window.qaEightTarget!==viewer&&viewer.contains(window.qaEightTarget);})()`);
  if(target) assert.equal(mounted,true,`${label}: target was not mounted before action`);
  const actionStart=Date.now();
  await action();
  const actionEnd=Date.now();
  const mutation = await page(`new Promise(resolve=>{let done=false;const finish=timeout=>{if(done)return;done=true;o.disconnect();clearTimeout(timer);resolve({t:performance.now(),timeout});};const found=()=>${mounted ? 'window.qaEight.some(e=>e.targetHit)' : 'window.qaEight.length>0'};const o=new MutationObserver(()=>{if(found())finish(false);});o.observe(viewer,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','alt','src']});const timer=setTimeout(()=>finish(true),1500);if(found())finish(false);})`);
  const paint = await page('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()))))');
  await ready();
  const after = await exact();
  const final = await page(`({roots:window.qaEight.filter(e=>e.target==='viewer').length,target:window.qaEightTarget?.isConnected,hit:window.qaEight.some(e=>e.targetHit),text:window.qaEightTarget?.textContent,anyAt:window.qaEight[0]?.t??null,targetAt:window.qaEight.find(e=>e.targetHit)?.t??null})`);
  const result = {label,outer:Date.now()-start,mutation:Math.round(mutation.t-event),raf:Math.round(paint-event),roots:final.roots,
    actionOuter:actionEnd-actionStart,
    anyMutation:final.anyAt===null?null:Math.round(final.anyAt-event),
    targetMutation:final.targetAt===null?null:Math.round(final.targetAt-event),
    mutationTimeout:!!mutation.timeout,source:after,targetMounted:mounted,target:final.target??false,hit:final.hit,text:final.text,
    expectedText:target?.expected??null,expectText:!!target&&Object.hasOwn(target,'expected')};
  if(target) {
    if(activeRow?.name==='advanced-table-screenshot') activeRow.result=result;
    if(activeRow?.name==='advanced-list-sections') {
      activeRow.items??=[]; activeRow.items.push({label,roots:final.roots,exact:after===activeRow.expectedSource,target:final.target,hit:final.hit});
    }
  }
  if(checks) await checks(result);
  return result;
}
const timed = async (row,label,action,target) => {
  const result = await step(label,action,null,target);
  const receipt=compact(result);
  (row.steps ??= []).push(receipt);
  result.receipt=receipt;
  return result;
};
const timedWithoutMutation = async (row,label,action) => {
  const start=Date.now(), event=await page('performance.now()');
  await mutate(); await action();
  const paint=await page('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()))))');
  const mutations=await page('window.qaEight');
  const result={label,outer:Date.now()-start,raf:Math.round(paint-event),
    mutation:mutations.length?Math.round(mutations[0].t-event):null,
    anyMutation:mutations.length?Math.round(mutations[0].t-event):null,targetMutation:null,
    roots:mutations.filter(e=>e.target==='viewer').length,mutationTimeout:false,mutationRequired:false};
  (row.steps ??= []).push(result); return result;
};
const write = row => fs.writeFileSync(path.join(out, `${row.name}.json`), JSON.stringify(row, null, 2));
const shot = async name => {
  const result=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  fs.writeFileSync(path.join(out,`${name}.png`),Buffer.from(result.data,'base64'));
};
async function open(name, reuse = false) {
  const dir = path.join(out, name); fs.mkdirSync(dir, { recursive:true });
  for (const file of ['wysiwyg-stress.md','markaloo-file.png','markaloo-icon.png','markaloo-logo.png'])
    if(!process.env.EIGHT_ATTACH && !reuse) fs.copyFileSync(path.join(root,file), path.join(dir,file));
  const file = process.env.EIGHT_FILE || path.join(dir,'wysiwyg-stress.md');
  if(process.env.EIGHT_CRLF&&!process.env.EIGHT_ATTACH)fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/\r?\n/g,'\r\n'));
  if(!process.env.EIGHT_ATTACH) {
    child = spawn(exe, [...(process.env.EIGHT_APP?[process.env.EIGHT_APP]:[]),'--no-sandbox','--force-device-scale-factor=1',`--remote-debugging-port=${port}`,`--user-data-dir=${path.join(dir,'profile')}`,file], { stdio:'ignore', env:process.env });
    if(Number.isInteger(child.pid) && child.pid>0) {
      console.log(`@@EIGHT_CHILD_PID@@${JSON.stringify({pid:child.pid,parentPid:process.pid,executable:path.resolve(exe),token:process.env.EIGHT_PID_TOKEN??null})}`);
    } else child.once('error',()=>{});
  }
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
  const viewport = await page('({width:innerWidth,height:innerHeight,screenWidth:screen.availWidth,screenHeight:screen.availHeight})');
  if (viewport.width < 1100 || viewport.height < 740) {
    try {
      const bounds = await browserCommand('Browser.getWindowForTarget', { targetId: target.id });
      if (bounds?.windowId !== undefined) {
        const { bounds: current } = await browserCommand('Browser.getWindowBounds', { windowId: bounds.windowId });
        if (current.windowState === 'minimized') await browserCommand('Browser.setWindowBounds', { windowId: bounds.windowId, bounds: { windowState: 'normal' } });
        await browserCommand('Browser.setWindowBounds', { windowId: bounds.windowId, bounds: { width: 1200, height: 800 } });
      }
    } catch (error) {
      if (activeRow) activeRow.viewportWarning = diagnostic(error);
    }
  }
  const measured = await page('({width:innerWidth,height:innerHeight,screenWidth:screen.availWidth,screenHeight:screen.availHeight})');
  if (activeRow) activeRow.viewport = measured;
  assert.ok(measured.width>=900&&measured.height>=600,`Native viewport too small: ${JSON.stringify(measured)}`);
  await wait('fixture', `currentFilePath===${q(file)}&&!!document.querySelector('#viewer h1')`);
  await wait('initial surface','!!visualSurface&&!readingRenderCompletion');
  if(!await page('isEditMode')) await click('#openEditorBtn');
  await wait('editor open','isEditMode===true');
  if(zoom!==100){await click('#menuBtn');await click('#viewBtn');for(let i=0;i<15&&await page('zoomLevel')!==zoom;i++)await click('#zoomIn');await click('#menuBtn');}
  assert.equal(await page('zoomLevel'),zoom);
  await wait('initial visual', '!!visualSurface&&!!document.querySelector("#wysiwyg-surface")?.getClientRects().length');
  if(process.env.EIGHT_VIEWPORT) {
    const match=/^(\d+)x(\d+)$/.exec(process.env.EIGHT_VIEWPORT);
    if(!match)throw Error('EIGHT_VIEWPORT must be WIDTHxHEIGHT');
    const width=Number(match[1]),height=Number(match[2]);
    if(width<900||height<600)throw Error('EIGHT_VIEWPORT is below the native matrix minimum');
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await page('new Promise(resolve=>{let frames=8;const next=()=>--frames?requestAnimationFrame(next):resolve();requestAnimationFrame(next);})');
    await wait('viewport table breakout','typeof tableBreakoutCoalesceTimer==="undefined"||tableBreakoutCoalesceTimer===null');
    const measured=await page('({width:innerWidth,height:innerHeight,screenWidth:screen.availWidth,screenHeight:screen.availHeight})');
    if(activeRow)activeRow.viewport=measured;
    assert.equal(measured.width,width);assert.equal(measured.height,height);
  }
  if(activeRow)activeRow.viewport=await page('({width:innerWidth,height:innerHeight,screenWidth:screen.availWidth,screenHeight:screen.availHeight})');
}
async function close() { if(socket){socket.close();socket=null;} if(child){child.kill();child=null;} await delay(600); }
const cases = new Map();
const newState = () => page(`(()=>{const s=getSelection(),e=document.activeElement;return {active:e?.tagName,text:e?.textContent?.slice(0,60),offset:s.anchorOffset,focusOffset:s.focusOffset,selection:s.toString(),warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
const newRecord = async (row,label) => {await delay(100);row.steps.push({label,state:await newState(),source:await exact()});};
const newGap = async (row,kind) => {
  const source=await exact(), marker='Passage 065, checkpoint 01:';
  const at=source.indexOf(marker);assert.ok(at>0);
  row.selectionBaseline=source;
  await advanced();await raw(at);await command('Input.insertText',{text:'- This is a test\n- This is a tes\n- tere\n\n'});await ready();await visual();
  const target=selector('This is a test'), len=await page(`(()=>{const e=${target};return e?.textContent.length??0;})()`);
  await focus(target,len);await key('Enter');await ready();
  if(kind==='bullet'){await click(control('bullet'));await ready();if(process.env.EIGHT_GAP_Q) {await type('Q');await ready();}}
  await newRecord(row,'gap setup');
  row.gapDom=await page(`(()=>{const e=${target};return {html:e?.outerHTML,li:e?.closest('li')?.outerHTML,all:[...viewer.querySelectorAll('li')].filter(n=>n.textContent.includes('This is a test')||n.textContent==='tere').map(n=>n.outerHTML)};})()`);
};
const listMatches = (marker,mode='exact') => `[...viewer.querySelectorAll('li')].filter(e=>${mode==='prefix'?`e.textContent.trimStart().startsWith(${q(marker)})`:`e.textContent.trim()===${q(marker)}`})`;
const listRoot = (marker,mode='exact') => `(()=>{const rows=${listMatches(marker,mode)};return rows.length===1?rows[0].parentElement:null;})()`;
async function listReplacement(row,result,expectedSource,marker,tag,options={}) {
  assert.equal(await exact(),expectedSource);
  const proof=await page(`(()=>{const rows=${listMatches(marker,options.mode||'exact')},li=rows[0],root=li?.parentElement,s=getSelection(),anchor=s.anchorNode;let caretOffset=null;if(li?.contains(anchor)){const r=document.createRange();r.selectNodeContents(li);r.setEnd(anchor,s.anchorOffset);caretOffset=r.toString().length;}return {kind:'anchored-list-edit',caseName:${q(row.name)},operation:${q(result.label)},marker:${q(marker)},mode:${q(options.mode||'exact')},count:rows.length,originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,replacementTag:root?.tagName??null,mounted:!!root?.isConnected&&viewer.contains(root),distinct:!!root&&root!==window.qaEightTarget,itemText:li?.textContent.trim()??null,previousText:li?.previousElementSibling?.textContent.trim()??null,nextText:li?.nextElementSibling?.textContent.trim()??null,followingText:li?.nextElementSibling?.nextElementSibling?.textContent.trim()??null,childCount:root?.children.length??0,link:root?.querySelector('a')?.getAttribute('href')??null,emoji:!!root?.textContent.includes('🎉'),caretCollapsed:s.isCollapsed,caretOffset,rawCaretExact:${options.rawCaret===undefined?'null':`markdownEditor.selectionStart===${options.rawCaret}&&markdownEditor.selectionEnd===${options.rawCaret}`}};})()`);
  proof.sourceExact=result.source===expectedSource;
  assert.equal(proof.count,1,JSON.stringify(proof));
  assert.equal(proof.originalTag,tag,JSON.stringify(proof));
  assert.equal(proof.replacementTag,tag,JSON.stringify(proof));
  assert.equal(proof.mounted,true,JSON.stringify(proof));
  assert.equal(proof.sourceExact,true,JSON.stringify(proof));
  if(options.rawCaret!==undefined)assert.equal(proof.rawCaretExact,true,JSON.stringify(proof));
  if(options.next!==undefined)assert.equal(proof.nextText,options.next,JSON.stringify(proof));
  if(options.previous!==undefined)assert.equal(proof.previousText,options.previous,JSON.stringify(proof));
  if(options.following!==undefined)assert.equal(proof.followingText,options.following,JSON.stringify(proof));
  if(options.caret!==undefined){assert.equal(proof.caretCollapsed,true,JSON.stringify(proof));assert.equal(proof.caretOffset,options.caret,JSON.stringify(proof));}
  if(options.children!==undefined)assert.equal(proof.childCount,options.children,JSON.stringify(proof));
  if(options.rich){assert.equal(proof.link,'/path',JSON.stringify(proof));assert.equal(proof.emoji,true,JSON.stringify(proof));}
  (result.receipt||result).replacement=proof;
}
for(const kind of ['bullet','plain']) cases.set(`new-gap-${kind}`,async row=>{
  row.steps=[];await newGap(row,kind);const before=await exact();await page('window.qaListDelete=[]');
  const a=`[...viewer.querySelectorAll('li')].find(n=>n.textContent==='This is a test')`,b=`[...viewer.querySelectorAll('li')].find(n=>n.textContent==='tere')`;
  await page(`(${a}).scrollIntoView({block:'center',behavior:'instant'})`);
  const ap=await page(`(()=>{const e=${a};e.scrollIntoView({block:'center',behavior:'instant'});const r=document.createRange();r.setStart(e.firstChild,0);r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left+3),y:Math.round(b.top+b.height/2)};})()`),bp=await page(`(()=>{const e=${b},r=document.createRange();r.setStart(e.firstChild,3);r.setEnd(e.firstChild,4);const b=r.getBoundingClientRect();return {x:Math.round(b.right+1),y:Math.round(b.top+b.height/2)};})()`);await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:ap.x,y:ap.y,button:'none',buttons:0});await command('Input.dispatchMouseEvent',{type:'mousePressed',x:ap.x,y:ap.y,button:'left',buttons:1,clickCount:1});
  await delay(100);
  for(let i=1;i<=8;i++){await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:ap.x+(bp.x-ap.x)*i/8,y:ap.y+(bp.y-ap.y)*i/8,button:'none',buttons:1});await delay(50);}
  await delay(100);await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:bp.x,y:bp.y,button:'left',buttons:0,clickCount:1});
  await newRecord(row,'selection');
  row.selectionWitness=await page(`(()=>{const s=getSelection(),h=CSS.highlights.get('markaloo-visual-drag'),ranges=h?[...h]:s.rangeCount?[s.getRangeAt(0)]:[],items=[...viewer.querySelectorAll('li')].filter(e=>e.textContent.trim()&&ranges.some(r=>r.intersectsNode(e))).map(e=>e.textContent.trim()),endpoint=(node,offset)=>{const li=(node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement)?.closest('li');if(!li)return null;const r=document.createRange();r.selectNodeContents(li);r.setEnd(node,offset);return {text:li.textContent.trim(),offset:r.toString().length};};return {text:ranges.map(r=>r.toString()).join(''),items,start:ranges.length?endpoint(ranges[0].startContainer,ranges[0].startOffset):null,end:ranges.length?endpoint(ranges.at(-1).endContainer,ranges.at(-1).endOffset):null};})()`);
  row.selected=row.selectionWitness.text;
  assert.deepEqual(row.selectionWitness.items,['This is a test','This is a tes','tere']);
  assert.deepEqual(row.selectionWitness.start,{text:'This is a test',offset:0});
  assert.deepEqual(row.selectionWitness.end,{text:'tere',offset:4});
  assert.equal(row.selected.replace(/\s/g,''),'ThisisatestThisisatestere');
  const deletion=await step('Backspace',()=>key('Backspace'));row.steps.push(deletion);await ready();await newRecord(row,'Backspace');
  row.drag=await page(`(()=>{const s=getSelection(),h=CSS.highlights.get('markaloo-visual-drag');return {text:s.toString(),anchor:s.anchorNode?.parentElement?.outerHTML,focus:s.focusNode?.parentElement?.outerHTML,held:h?[...h].map(r=>r.toString()):[]};})()`);
  row.warning=row.steps.at(-1).state.warning;row.trace=await page('window.qaListDelete');row.after=await exact();assert.equal(row.warning,'');assert.notEqual(row.after,before);assert.equal(row.after,row.selectionBaseline);assert.equal(deletion.roots,0);
  row.caret=await page(`(()=>{const s=getSelection(),marker=${selector('Passage 065, checkpoint 01:')};if(!s.rangeCount||!marker)return {valid:false};const r=s.getRangeAt(0),anchor=s.anchorNode,parent=anchor?.parentElement,container=marker.parentNode,index=[...container.childNodes].indexOf(marker),describe=n=>n?{nodeType:n.nodeType,nodeName:n.nodeName,tag:n.nodeType===Node.ELEMENT_NODE?n.tagName:n.parentElement?.tagName,id:n.nodeType===Node.ELEMENT_NODE?n.id:n.parentElement?.id,className:String(n.nodeType===Node.ELEMENT_NODE?n.className??'':n.parentElement?.className??''),text:(n.textContent??'').slice(0,120),children:n.childNodes?.length??0,index:n.parentNode?[...n.parentNode.childNodes].indexOf(n):-1}:null;let markerOffset=null;if(marker.contains(anchor)){const prefix=document.createRange();prefix.selectNodeContents(marker);prefix.setEnd(anchor,s.anchorOffset);markerOffset=prefix.toString().length;}const boundary=anchor===container&&s.anchorOffset===index||markerOffset===0;const section=marker.closest('.collapsible-section');return {valid:true,collapsed:s.isCollapsed,inside:viewer.contains(anchor)||anchor===viewer,anchor:describe(anchor),anchorOffset:s.anchorOffset,focus:describe(s.focusNode),focusOffset:s.focusOffset,anchorParent:describe(parent),marker:describe(marker),markerMounted:marker.isConnected&&viewer.contains(marker),markerParent:describe(container),markerIndex:index,markerOffset,section:section?.getAttribute('data-for-header')??null,previous:describe(marker.previousElementSibling),next:describe(marker.nextElementSibling),sameParent:anchor?.parentNode===container,relation:anchor?.compareDocumentPosition(marker)??null,boundary};})()`);
  assert.equal(row.caret.valid,true,JSON.stringify(row.caret));
  assert.equal(row.caret.collapsed,true,JSON.stringify(row.caret));
  assert.equal(row.caret.inside,true,JSON.stringify(row.caret));
  assert.equal(row.caret.boundary,true,JSON.stringify(row.caret));
  assert.equal(row.caret.markerMounted,true,JSON.stringify(row.caret));
  deletion.replacement={kind:'selection-deletion',sourceExact:row.after===row.selectionBaseline,
    selection:row.selectionWitness.items,markerMounted:row.caret.markerMounted,
    markerText:row.caret.marker.text,caretCollapsed:row.caret.collapsed,caretBoundary:row.caret.boundary};
});
cases.set('new-advanced-enter',async row=>{
  await advanced();await page('window.qaAdvancedTrace=[]');const source=await exact(),label='Bullet 008: inspect this entry before moving to the next block.';
  const at=source.indexOf(label)+label.length;assert.ok(at>label.length);await raw(at);
  const result=await step('enter',()=>key('Enter'),null,{expression:listRoot(label,'prefix'),observationOnly:true});row.steps=[result];row.after=await exact();row.roots=result.roots;row.trace=await page('window.qaAdvancedTrace');
  const expected=source.slice(0,at)+'\n'+source.slice(at),rawCaret=source.slice(0,at).replace(/\r\n?/g,'\n').length+1;
  assert.equal(row.after,expected);
  await listReplacement(row,result,expected,label,'UL',{mode:'prefix',rawCaret});assert.ok(row.roots<=2);
});
cases.set('new-advanced-table-end',async row=>{
  await advanced();const source=await exact(),text='Intake row 008, field 03, review state pending';
  const found=source.indexOf(text);assert.ok(found>=0);const at=found+text.length;await raw(at);
  const result=await step('end',()=>type('Q'),null,{expression:`viewer.querySelectorAll('table')[2].rows[8].cells[2]`,expected:text+'Q'});
  row.steps=[result];row.after=await exact();assert.equal(row.after,source.replace(text,text+'Q'));
});
for(const kind of ['bullet','numbered','task']) cases.set(`new-advanced-roundtrip-${kind}`,async row=>{
  await advanced();await page('window.qaAdvancedTrace=[]');let source=await exact();const text=kind==='bullet'?'Bullet 008: inspect this entry before moving to the next block.':kind==='numbered'?'Step 008: record the editing result and check Undo.':'Confirm the document opened in Reading.';
  const start=source.indexOf(text);assert.ok(start>=0,text);const at=source.indexOf('\n',start);assert.ok(at>start);
  const taskMatches=`[...viewer.querySelectorAll('li')].filter(e=>e.textContent.trim()===${q(text)})`;
  if(kind==='task')assert.equal(await page(`${taskMatches}.length`),1,'canonical task target must be unique');
  await raw(at);const enter=await step('enter',()=>key('Enter'),null,{expression:kind==='task'?`${taskMatches}[0]`:listRoot(text,'prefix'),observationOnly:true});row.steps=[enter];row.advanced=await page('window.qaAdvancedTrace');assert.equal(await exact(),source.slice(0,at)+'\n'+source.slice(at));
  const rawCaret=source.slice(0,at).replace(/\r\n?/g,'\n').length+1;
  assert.deepEqual(await page('({start:markdownEditor.selectionStart,end:markdownEditor.selectionEnd})'),{start:rawCaret,end:rawCaret});
  if(kind!=='task')await listReplacement(row,enter,source.slice(0,at)+'\n'+source.slice(at),text,kind==='bullet'?'UL':'OL',{mode:'prefix',rawCaret});
  if(kind==='task') {
    enter.replacement=await page(`(()=>{const matches=${taskMatches},e=matches[0],box=e?.querySelector('input[type=checkbox]');return {kind:'task-enter',count:matches.length,mounted:!!e?.isConnected&&viewer.contains(e),text:e?.textContent.trim()??null,checked:box?.checked??null,distinct:!!e&&e!==window.qaEightTarget,originalDetached:!window.qaEightTarget?.isConnected};})()`);
    enter.replacement.sourceExact=await exact()===source.slice(0,at)+'\n'+source.slice(at);
    enter.replacement.caretExact=await page(`markdownEditor.selectionStart===${rawCaret}&&markdownEditor.selectionEnd===${rawCaret}`);
    assert.equal(enter.replacement.count,1,JSON.stringify(enter.replacement));
    assert.equal(enter.replacement.mounted,true,JSON.stringify(enter.replacement));
    assert.equal(enter.replacement.text,text,JSON.stringify(enter.replacement));
    assert.equal(enter.replacement.checked,true,JSON.stringify(enter.replacement));
    assert.equal(enter.replacement.sourceExact,true,JSON.stringify(enter.replacement));
    assert.equal(enter.replacement.caretExact,true,JSON.stringify(enter.replacement));
    if(!enter.target)assert.ok(enter.replacement.distinct&&enter.replacement.originalDetached,JSON.stringify(enter.replacement));
  }
  await visual();await ready();
  const target=selector(text);
  await wait('Visual list host',`!!(${target})`);
  const len=await page(`(()=>{const e=${target};return e?.textContent.length??0;})()`);assert.ok(len);
  await focus(target,len);await page(`window.qaListDelete=[];window.qaNewEvents=[];for(const t of ['beforeinput','input','keydown','keypress'])document.addEventListener(t,e=>window.qaNewEvents.push({t,key:e.key,data:e.data,input:e.inputType,trusted:e.isTrusted,target:e.target?.outerHTML?.slice(0,150)}),true);`);
  row.visual=await page(`({surface:document.querySelector('#wysiwyg-surface')?.hidden,advanced:advancedSequence===fileOpenSequence,edit:isEditMode,reading:!!readingRenderCompletion,focus:document.activeElement?.outerHTML?.slice(0,120)})`);
  const old=await exact();const edit=await step('visual',()=>type('Q'),null,kind==='task'?{expression:target,observationOnly:true}:null);row.steps.push(edit);row.events=await page('window.qaNewEvents');row.trace=await page('window.qaListDelete');
  const visualAt=old.indexOf(text);assert.ok(visualAt>=0);
  assert.equal(await exact(),old.slice(0,visualAt+text.length)+'Q'+old.slice(visualAt+text.length));
  if(kind==='task')assert.ok(await page(`!!(${selector(text+'Q')})`),'edited task must be rendered');
  row.functionalVerified=true;
  const violations=[];
  if(enter.roots>2)violations.push(`enter roots=${enter.roots}`);
  if(edit.roots!==0)violations.push(`visual roots=${edit.roots}`);
  for(const sample of [enter,edit]) {
    if(sample.outer>=1000||sample.raf>=1000||sample.mutationTimeout)violations.push(`${sample.label} timing=${sample.outer}/${sample.raf} timeout=${sample.mutationTimeout}`);
    if(kind==='task'&&(!sample.hit||!Number.isFinite(sample.targetMutation)||sample.targetMutation>=1000))violations.push(`${sample.label} targetHit=${sample.hit} targetMutation=${sample.targetMutation}`);
  }
  if(violations.length){row.failureKind='performance';throw Error(violations.join('; '));}
});
for(const location of ['start','middle','end','padding','replacement']) cases.set(`new-table-${location}`,async row=>{
  await advanced();await page('window.qaTableTrace=[]');const source=await exact(),text='Intake row 008, field 03, review state pending',at=source.indexOf(text);
  assert.ok(at>=0);
  const position=location==='start'?at:location==='middle'?at+13:location==='padding'?at+text.length+1:at+text.length;
  await raw(position);if(location==='replacement')await page(`markdownEditor.setSelectionRange(${position-7},${position})`);
  const expected=location==='replacement'?text.slice(0,-7)+'changed':location==='padding'?text+' Q':text.slice(0,position-at)+'Q'+text.slice(position-at);
  const result=await step(location,()=>type(location==='replacement'?'changed':'Q'),null,{expression:`viewer.querySelectorAll('table')[2].rows[8].cells[2]`,expected});row.steps=[result];row.trace=await page('window.qaTableTrace');
  assert.equal(await exact(),location==='replacement'?source.slice(0,position-7)+'changed'+source.slice(position):source.slice(0,position)+'Q'+source.slice(position));
});
async function newFirstListWitness(row,result,before,kind) {
  const after=await exact();let start=0;while(start<before.length&&before[start]===after[start])start++;
  let end=0;while(end<before.length-start&&end<after.length-start&&before[before.length-1-end]===after[after.length-1-end])end++;
  const removed=before.slice(start,before.length-end),inserted=after.slice(start,after.length-end);
  const lo=before.indexOf('This is a test'),hi=before.indexOf('tere',lo);
  const sourceBoundaryExact=before===after || lo>=0&&hi>lo&&start>=lo&&start<=hi&&/^[\s0-9.*+\-]*$/.test(removed+inserted)&&
    before.slice(0,start)===after.slice(0,start)&&before.slice(before.length-end)===after.slice(after.length-end);
  const proof=await page(`(()=>{const s=getSelection(),n=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement,li=n?.closest('li'),block=li||n?.closest('p'),replacement=${kind==='bullet'?'block':'li?.parentElement'};return {kind:'new-first-list',caseName:${q(row.name)},originalTag:window.qaFirstOriginal?.tagName??null,originalDetached:!window.qaFirstOriginal?.isConnected,replacementTag:replacement?.tagName??null,mounted:!!replacement?.isConnected&&viewer.contains(replacement),distinct:!!replacement&&replacement!==window.qaFirstOriginal,emptyItem:!!block&&block.textContent.trim()==='',caretCollapsed:s.isCollapsed,caretInItem:!!block&&(s.anchorNode===block||block.contains(s.anchorNode)),caretOffset:s.anchorOffset};})()`);
  proof.sourceBoundaryExact=sourceBoundaryExact;
  assert.equal(proof.replacementTag,kind==='bullet'?'P':'OL',JSON.stringify(proof));
  assert.equal(proof.mounted,true,JSON.stringify(proof));
  assert.equal(proof.emptyItem,true,JSON.stringify(proof));
  assert.equal(proof.caretCollapsed,true,JSON.stringify(proof));
  assert.equal(proof.caretInItem,true,JSON.stringify(proof));
  assert.equal(proof.caretOffset,0,JSON.stringify(proof));
  assert.equal(proof.sourceBoundaryExact,true,JSON.stringify({proof,start,removed,inserted}));
  result.replacement=proof;
}
for(const kind of ['paragraph','bullet','numbered']) cases.set(`new-first-${kind}`,async row=>{
  row.steps=[];await newGap(row,'plain');await page('window.qaListDelete=[];window.qaContextTrace=[];window.qaAdvancedTrace=[]');
  const target=exactSelector('This is a tes');
  const len=await page(`(()=>{const e=${target};return e?.textContent.length??0;})()`);await focus(target,len);
  if(kind==='paragraph'){
    const before=await exact(),seam='- This is a tes\n- tere',at=before.indexOf(seam);
    assert.ok(at>=0&&before.indexOf(seam,at+seam.length)<0,'paragraph list seam must be unique');
    const entered=before.slice(0,at)+seam.replace('\n- tere','\n-\n- tere')+before.slice(at+seam.length);
    const typed=before.slice(0,at)+seam.replace('\n- tere','\n- Q\n- tere')+before.slice(at+seam.length);
    const targetRoot={expression:listRoot('This is a tes'),observationOnly:true};
    const enter=await step('enter',()=>key('Enter'),null,targetRoot);row.steps.push(enter);
    await listReplacement(row,enter,entered,'This is a tes','UL',{next:'',following:'tere'});
    const first=await step('first',()=>type('Q'),null,targetRoot);row.steps.push(first);
    await listReplacement(row,first,typed,'This is a tes','UL',{next:'Q',following:'tere'});assert.equal(first.roots,0);
    const last=await step('last',()=>key('Backspace'),null,targetRoot);row.steps.push(last);
    await listReplacement(row,last,entered,'This is a tes','UL',{next:'',following:'tere'});assert.equal(last.roots,0);
    const undo=await step('undo',()=>click(control('undo')),null,targetRoot);row.steps.push(undo);await ready();
    await listReplacement(row,undo,typed,'This is a tes','UL',{next:'Q',following:'tere'});
    const redo=await step('redo',()=>click(control('redo')),null,targetRoot);row.steps.push(redo);await ready();
    await listReplacement(row,redo,entered,'This is a tes','UL',{next:'',following:'tere'});
    row.trace=await page('window.qaListDelete');row.context=await page('window.qaContextTrace');row.advanced=await page('window.qaAdvancedTrace');
    assert.ok(undo.roots<=4);assert.ok(redo.roots<=4);return;
  }
  else {await key('Enter');await ready();const beforeToolbar=await exact();const old=await page(`(()=>{const s=getSelection(),n=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement,second=[...viewer.querySelectorAll('li')].find(e=>e.textContent==='This is a tes'),empty=[...(second?.parentElement?.children||[])].find(e=>!e.textContent.trim()&&e.previousElementSibling===second);window.qaFirstOriginal=empty||n?.closest('li,p');window.qaFirstParent=window.qaFirstOriginal?.parentElement?.parentElement;return {tag:window.qaFirstOriginal?.tagName,mounted:!!window.qaFirstOriginal?.isConnected&&viewer.contains(window.qaFirstOriginal)};})()`);assert.ok(['LI','P'].includes(old.tag)&&old.mounted,JSON.stringify(old));const parent={expression:'window.qaFirstParent',observationOnly:true};const toolbar=await step('toolbar',()=>click(control(kind==='bullet'?'bullet':'ordered')),null,parent);row.steps.push(toolbar);await ready();if(kind==='numbered')await wait('numbered DOM',`[...viewer.querySelectorAll('ol')].some(root=>root.children.length===1&&!root.textContent.trim()&&root.previousElementSibling?.textContent.includes('This is a tes')&&root.nextElementSibling?.textContent.includes('tere'))`);await newFirstListWitness(row,toolbar,beforeToolbar,kind);row.before=await newState();row.preSource=await exact();row.dom=await page(`document.activeElement?.parentElement?.tagName+':'+document.activeElement?.outerHTML.slice(0,150)`);const first=await step('first',()=>type('Q'),null,parent);row.steps.push(first);}
  const source=await exact();row.trace=await page('window.qaListDelete');assert.ok(source.includes('Q'));assert.equal(row.steps.at(-1).roots,0);
  const before=await exact(),parent={expression:'window.qaFirstParent',observationOnly:true};const undo=await step('undo',()=>click(control('undo')),null,parent);row.steps.push(undo);await ready();const redo=await step('redo',()=>click(control('redo')),null,parent);row.steps.push(redo);await ready();row.context=await page('window.qaContextTrace');row.advanced=await page('window.qaAdvancedTrace');assert.equal(await exact(),before);assert.ok(undo.roots<=4);assert.ok(redo.roots<=4);
  if(kind==='numbered'){
    const q=selector('Q');await focus(q,1);
    const parent={expression:'window.qaFirstParent',observationOnly:true};
    const enter=await step('enter',()=>key('Enter'),null,parent);row.steps.push(enter);
    row.numberedEnter=await page(`(()=>{const list=[...viewer.querySelectorAll('ol')].find(n=>n.children[0]?.textContent==='Q'),s=getSelection(),li=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement;return {mounted:!!list?.isConnected&&viewer.contains(list),items:[...(list?.children||[])].map(n=>n.textContent),caret:s.isCollapsed&&li?.closest('li')===list?.children[1]};})()`);
    assert.deepEqual(row.numberedEnter,{mounted:true,items:['Q',''],caret:true});
    const next=await step('next',()=>type('Z'),null,parent);row.steps.push(next);
    row.numberedNext=await page(`(()=>{const list=[...viewer.querySelectorAll('ol')].find(n=>n.children[0]?.textContent==='Q'),s=getSelection(),li=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement;return {mounted:!!list?.isConnected&&viewer.contains(list),items:[...(list?.children||[])].map(n=>n.textContent),caret:s.isCollapsed&&li?.closest('li')===list?.children[1]&&s.anchorOffset===1};})()`);
    assert.deepEqual(row.numberedNext,{mounted:true,items:['Q','Z'],caret:true});
    row.trace=await page('window.qaListDelete');assert.ok((await exact()).includes('2. Z'));assert.equal(enter.roots,0);assert.equal(next.roots,0);
  }
});
cases.set('new-plain-gap',async row=>{
  row.steps=[];await page('window.qaContextTrace=[]');await advanced();const source=await exact(),marker='Passage 065, checkpoint 01:',at=source.indexOf(marker);assert.ok(at>0);
  await raw(at);await command('Input.insertText',{text:'This is a test\n\nThis is a tes\n\ntere\n\n'});await ready();await visual();await ready();
  const target=exactSelector('This is a tes'),len=await page(`(()=>{const e=${target};return e?.textContent.length??0;})()`);assert.ok(len);
  await focus(target,len);
  await page(`window.qaPlainGapParent=(${target})?.parentElement;window.qaPlainGapOriginal=${target};`);
  const enter=await step('enter',()=>key('Enter'),null,{expression:'window.qaPlainGapParent',observationOnly:true});row.steps.push(enter);
  assert.equal(await exact(),source.replace('Passage 065, checkpoint 01:','This is a test\n\nThis is a tes\n\ntere\n\nPassage 065, checkpoint 01:'));
  row.enterWitness=await page(`(()=>{const s=getSelection(),n=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement,p=n?.closest('p');return {mounted:!!p?.isConnected&&viewer.contains(p),distinct:p!==window.qaPlainGapOriginal,empty:p?.textContent==='',caret:s.isCollapsed&&s.anchorOffset===0,originalMounted:!!window.qaPlainGapOriginal?.isConnected};})()`);
  assert.deepEqual(row.enterWitness,{mounted:true,distinct:true,empty:true,caret:true,originalMounted:true});
  const parent={expression:'window.qaPlainGapParent',observationOnly:true};
  const first=await step('first',()=>type('Q'),null,parent);row.steps.push(first);const typed=await exact();
  assert.equal(typed,source.replace('Passage 065, checkpoint 01:','This is a test\n\nThis is a tes\n\nQ\n\ntere\n\nPassage 065, checkpoint 01:'));
  const last=await step('last',()=>key('Backspace'),null,parent);row.steps.push(last);assert.equal(await exact(),typed.replace('\n\nQ\n\n','\n\n\n\n'));
  const before=await exact(),undo=await step('undo',()=>click(control('undo')),null,parent);row.steps.push(undo);await ready();
  const redo=await step('redo',()=>click(control('redo')),null,parent);row.steps.push(redo);await ready();row.context=await page('window.qaContextTrace');assert.equal(await exact(),before);
  for(const item of row.steps)assert.equal(item.roots,0,item.label);
});
cases.set('new-numbered-target',async row=>{
  await advanced();const source=await exact(),marker='Passage 065, checkpoint 01:',at=source.indexOf(marker);
  await raw(at);await command('Input.insertText',{text:'1.\n\nDivider\n\n- top\n-\n- bottom\n\n'});await ready();await visual();await ready();
  const target=`[...viewer.querySelectorAll('ul')].find(n=>n.textContent.includes('top')&&n.textContent.includes('bottom')).children[1]`;
  await focus(target,0);await click(control('ordered'));await ready();await timed(row,'type',()=>type('Q'));await ready();
  row.after=await exact();assert.ok(row.after.includes('1.\n\nDivider\n\n- top\n\n1. Q\n\n- bottom'),row.after.slice(at-10,at+100));assert.equal((await newState()).warning,'');
});
cases.set('new-advanced-structure',async row=>{
  await advanced();const source=await exact(),marker='Passage 065, checkpoint 01:',at=source.indexOf(marker);
  await raw(at);await command('Input.insertText',{text:'- alpha\n  ---\n- beta\n\n'});await ready();
  const old=await exact(),position=old.indexOf('- alpha')+'- alpha'.length;await raw(position);
  const edit=await timed(row,'enter',()=>key('Enter'),{expression:listRoot('alpha'),observationOnly:true});await ready();
  await listReplacement(row,edit,old.slice(0,position)+'\n'+old.slice(position),'alpha','UL',{rawCaret:position+1});
  row.dom=await page(`(()=>{const ul=[...viewer.querySelectorAll('ul')].find(n=>n.textContent.includes('alpha')&&n.textContent.includes('beta'));return {heading:!!ul?.querySelector('h2'),rule:!!ul?.querySelector('hr'),html:ul?.outerHTML};})()`);
  assert.equal(row.dom.heading,false);assert.equal(row.dom.rule,true);
});
cases.set('new-numbered-unicode',async row=>{
  await advanced();const source=await exact(),marker='Passage 065, checkpoint 01:',at=source.indexOf(marker);
  assert.ok(at>=0);
  await raw(at);await command('Input.insertText',{text:'1.\n\n'});await ready();await visual();await ready();
  assert.equal(await exact(),source.slice(0,at)+'1.\n\n'+source.slice(at));
  const target=`[...viewer.querySelectorAll('ol')].find(n=>n.children.length===1&&!n.textContent.trim()).firstElementChild`;
  await focus(target,0);const edit=await timed(row,'unicode',()=>command('Input.insertText',{text:'é'}),{expression:`(${target}).parentElement`,observationOnly:true});await ready();
  const expected=source.slice(0,at)+'1. é\n\n'+source.slice(at);
  await listReplacement(row,edit,expected,'é','OL',{children:1,caret:1});assert.equal((await newState()).warning,'');
  await key('Backspace');await ready();await click(control('ordered'));await ready();
  assert.ok(!(await exact()).includes('1.\n\nPassage 065'));
});
cases.set('new-numbered-special',async row=>{
  await advanced();const source=await exact(),at=source.indexOf('Passage 065, checkpoint 01:');
  await raw(at);await command('Input.insertText',{text:'1.\n\n'});await ready();await visual();await ready();
  const target=`[...viewer.querySelectorAll('ol')].find(n=>n.children.length===1&&!n.textContent.trim()).firstElementChild`;
  await focus(target,0);
  const edit=await timed(row,'special',()=>key('-'),{expression:`(${target}).parentElement`,observationOnly:true});await ready();
  await listReplacement(row,edit,source.slice(0,at)+'1. \\-\n\n'+source.slice(at),'-','OL',{children:1,caret:1});
  assert.ok((await exact()).includes('1. \\-'));
  await key('Backspace');await ready();await delay(300);await focus(target,0);await key(' ');await ready();row.after=await exact();assert.ok(row.after.includes('1. &#32;'),row.after.slice(at-10,at+80));
});
cases.set('new-advanced-eof',async row=>{
  await advanced();const source=await exact();await raw(source.length);await command('Input.insertText',{text:'\n\n- alpha\n- beta'});await ready();
  const old=await exact(),start=old.lastIndexOf('- beta');assert.ok(start>=0);
  const at=start+'- beta'.length;assert.equal(at,old.length);await raw(at);
  await timed(row,'raw-enter',()=>key('Enter'));
  assert.equal(await exact(),old.slice(0,at)+'\n'+old.slice(at));
  assert.deepEqual(await page('({start:markdownEditor.selectionStart,end:markdownEditor.selectionEnd})'),{start:at+1,end:at+1});
  await visual();await ready();
  const baseline=await exact(),beta=baseline.lastIndexOf('- beta');assert.ok(beta>=0);
  const target=selector('beta');await focus(target,4);
  const edit=await timed(row,'type',()=>type('Q'),{expression:listRoot('beta'),observationOnly:true});await ready();
  const expected=baseline.slice(0,beta+'- beta'.length)+'Q'+baseline.slice(beta+'- beta'.length);
  await listReplacement(row,edit,expected,'betaQ','UL',{children:2,previous:'alpha',caret:5});
});
cases.set('new-advanced-rich',async row=>{
  await advanced();const source=await exact(),at=source.indexOf('Passage 065, checkpoint 01:');
  await raw(at);await command('Input.insertText',{text:'- alpha\n- [docs][qaRef]\n- :tada:\n\n[qaRef]: /path\n\n'});await ready();
  const old=await exact(),start=old.indexOf('- alpha');assert.ok(start>=0);const position=start+'- alpha'.length;await raw(position);
  const enter=await timed(row,'enter',()=>key('Enter'),{expression:listRoot('alpha'),observationOnly:true});await ready();
  const expected=old.slice(0,position)+'\n'+old.slice(position),rawCaret=old.slice(0,position).replace(/\r\n?/g,'\n').length+1;
  await listReplacement(row,enter,expected,'alpha','UL',{rawCaret,rich:true});
  row.rich=await page(`(()=>{const ul=[...viewer.querySelectorAll('ul')].find(n=>n.textContent.includes('alpha')&&n.textContent.includes('docs'));return {link:ul?.querySelector('a')?.getAttribute('href'),text:ul?.textContent};})()`);
  assert.equal(row.rich.link,'/path');assert.ok(!row.rich.text.includes(':tada:'));
});
const compact = result => ({label:result.label,outer:result.outer,actionOuter:result.actionOuter,mutation:result.mutation,anyMutation:result.anyMutation,targetMutation:result.targetMutation,targetMounted:result.targetMounted,target:result.target,hit:result.hit,raf:result.raf,roots:result.roots,timeout:result.mutationTimeout,mutationRequired:result.mutationRequired,expectedText:result.expectedText,expectText:result.expectText,text:result.text,replacement:result.replacement});
const pointerAt = async (x,y) => {
  for(const [type,button,buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent',{type,x,y,button,buttons,clickCount:type==='mouseMoved'?0:1});
};
const contextualPoint = async expression => {
  const p=await page(`(()=>{const e=${expression};if(!e)throw Error('missing contextual target');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:Math.round(r.left+12),y:Math.round(r.top+r.height/2)};})()`);
  await pointerAt(p.x,p.y);
};
const historyCycle = async (row,before,after,check,zeroRoots=true,witness=null) => {
  for(const [label,action,expected] of [['undo',()=>click(control('undo')),before],['redo',()=>click(control('redo')),after]]) {
    row.historyEntry=await page(`({type:typeof undoHistory.at(-1),poc:window.markaloo?.wysiwygPocEnabled,visual:!!visualSurface,source:visualRendered?.source===window.CustomTabs.snapshotExactEditorContent(),generation:renderGeneration,visualGeneration:visualRendered?.generation,reading:!!readingRenderCompletion})`);
    const result=await step(label,action,null,witness?.target(label)); const record=compact(result);row.steps.push(record);
    assert.equal(result.source,expected,`${row.name} ${label} exact`);
    if(check) await check(label);
    if(witness)record.replacement=await witness.capture(label,result,expected);
    if(zeroRoots)record.rootLimit=0;
  }
};
const paragraphRaw = (source,number) => {
  const marker=`Passage ${String(number).padStart(3,'0')}, checkpoint 01:`;
  const at=source.indexOf(marker); assert.ok(at>=0,marker);
  const end=source.indexOf('\n',at); return {marker,at,text:source.slice(at,end<0?source.length:end)};
};
const codeWitness = async (item,operation,sourceExact) => {
  const wantCode=operation!=='undo',oldTag=wantCode?'P':'PRE',newTag=wantCode?'PRE':'P';
  const proof=await page(`(()=>{const matches=${wantCode?`[...viewer.querySelectorAll('pre')].filter(e=>e.querySelector('code')?.textContent.includes(${q(item.marker)}))`:`[...viewer.querySelectorAll('p')].filter(e=>e.textContent.startsWith(${q(item.marker)}))`},e=matches[0],value=${wantCode?"e?.querySelector('code')?.textContent":"e?.textContent"};return {kind:'contextual-code',operation:${q(operation)},marker:${q(item.marker)},originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,replacementTag:e?.tagName??null,mounted:!!e?.isConnected&&viewer.contains(e),distinct:!!e&&e!==window.qaEightTarget,count:matches.length,contentExact:value===${q(item.text)}||value===${q(item.text+'\n')}};})()`);
  proof.sourceExact=sourceExact;
  assert.equal(proof.originalTag,oldTag,JSON.stringify(proof));
  assert.equal(proof.replacementTag,newTag,JSON.stringify(proof));
  assert.equal(proof.count,1,JSON.stringify(proof));
  assert.equal(proof.mounted,true,JSON.stringify(proof));
  assert.equal(proof.contentExact,true,JSON.stringify(proof));
  assert.equal(proof.sourceExact,true,JSON.stringify(proof));
  return proof;
};
const paragraphRoot = text => `(()=>{const rows=[...viewer.querySelectorAll('p')].filter(e=>e.textContent===${q(text)});return rows.length===1?rows[0]:null;})()`;
const paragraphWitness = async (rowName,operation,marker,text,sourceExact) => {
  const proof=await page(`(()=>{const rows=[...viewer.querySelectorAll('p')].filter(e=>e.textContent===${q(text)}),e=rows[0];return {kind:'paragraph-history',caseName:${q(rowName)},operation:${q(operation)},marker:${q(marker)},count:rows.length,originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,replacementTag:e?.tagName??null,mounted:!!e?.isConnected&&viewer.contains(e),distinct:!!e&&e!==window.qaEightTarget,text:e?.textContent??null,expectedText:${q(text)}};})()`);
  proof.sourceExact=sourceExact;
  assert.equal(proof.count,1,JSON.stringify(proof));assert.equal(proof.mounted,true,JSON.stringify(proof));
  assert.equal(proof.originalTag,'P',JSON.stringify(proof));assert.equal(proof.replacementTag,'P',JSON.stringify(proof));
  assert.equal(proof.text,text,JSON.stringify(proof));assert.equal(proof.sourceExact,true,JSON.stringify(proof));
  return proof;
};
const mediaExpression = (kind,index) => kind==='image'?`viewer.querySelectorAll('img')[${index}]`:`document.querySelectorAll('.mermaid-container')[${index}]`;
const mediaWitness = async (kind,index,expected,sourceExact,attribute='text',forbidden=null) => {
  if(kind==='mermaid')await wait('expected Mermaid content',`(${mediaExpression(kind,index)})?.textContent.includes(${q(expected)})`);
  const proof=await page(`(()=>{const e=${mediaExpression(kind,index)},value=${kind==='image'?`e?.getAttribute(${q(attribute)})`:'e?.textContent'};return {kind:'contextual-media',media:${q(kind)},index:${index},attribute:${q(attribute)},expected:${q(expected)},forbidden:${q(forbidden)},value:value??null,originalDetached:!window.qaEightTarget?.isConnected,mounted:!!e?.isConnected&&viewer.contains(e),distinct:!!e&&e!==window.qaEightTarget,originalTag:window.qaEightTarget?.tagName??null,replacementTag:e?.tagName??null};})()`);
  proof.sourceExact=sourceExact;
  assert.equal(proof.mounted,true,JSON.stringify(proof));
  assert.ok(kind==='mermaid'?proof.value?.includes(expected):proof.value===expected,JSON.stringify(proof));
  if(forbidden)assert.ok(!proof.value?.includes(forbidden),JSON.stringify(proof));
  assert.equal(proof.sourceExact,true,JSON.stringify(proof));
  return proof;
};
const mediaHistory = (kind,index,beforeValue,afterValue,attribute='text') => ({
  target:()=>({expression:mediaExpression(kind,index),observationOnly:true}),
  capture:(label,result,expected)=>mediaWitness(kind,index,label==='undo'?beforeValue:afterValue,result.source===expected,attribute,label==='undo'&&kind==='mermaid'?afterValue:null)
});
const mermaidInsertion = (before,after,label,index) => {
  let at=0;while(at<before.length&&before[at]===after[at])at++;
  assert.equal(after,before.slice(0,at)+'Q'+before.slice(at));
  assert.equal(before.slice(at-label.length,at),label);
  const fences=[...before.matchAll(/^```mermaid[^\n]*\n[\s\S]*?^```/gm)],block=fences[index];
  assert.ok(block&&at>=block.index&&at<block.index+block[0].length,`Mermaid insertion outside block ${index}`);
};
for(const number of [2,90]) {
  cases.set(`contextual-paragraph-${number}`,async row=>{
    await page('historyClear()'); const before=await exact(), item=paragraphRaw(before,number);
    await focus(selector(item.marker),8); const action=await step('type',()=>type('Q')); row.steps=[compact(action)];
    const after=before.replace(item.marker,item.marker.slice(0,8)+'Q'+item.marker.slice(8));
    const changedMarker=item.marker.slice(0,8)+'Q'+item.marker.slice(8),changedText=item.text.replace(item.marker,changedMarker);
    assert.equal(action.source,after); await historyCycle(row,before,after,null,true,{
      target:label=>({expression:paragraphRoot(label==='undo'?changedText:item.text),observationOnly:true}),
      capture:(label,result,expected)=>paragraphWitness(row.name,label,label==='undo'?item.marker:changedMarker,
        label==='undo'?item.text:changedText,result.source===expected)
    });
  });
  cases.set(`contextual-blank-${number}`,async row=>{
    await page('historyClear();window.qaHistoryTrace=[];window.qaGapPatchTrace={};'); const before=await exact(), item=paragraphRaw(before,number);
    await focus(selector(item.marker),8); row.steps=[];
    const split=before.replace(item.marker,`Passage&#32;\n\n${String(number).padStart(3,'0')}, checkpoint 01:`);
    const states=[before,split,split,split.replace('&#32;\n\n','&#32;\n\n\n\n'),split.replace('&#32;\n\n','&#32;\n\n\n\n\n')];
    for(let i=1;i<=4;i++){
      await page(`window.qaBlankTarget=document.activeElement!==viewer&&viewer.contains(document.activeElement)?document.activeElement.parentElement:null;`);
      const r=await step(`enter-${i}`,()=>key('Enter'),null,await page('!!window.qaBlankTarget')?{expression:'window.qaBlankTarget',observationOnly:true}:null);
      row.steps.push(compact(r));assert.equal(r.source,states[i]);
    }
    for(let i=4;i>=2;i--){
      await page(`window.qaBlankTarget=document.activeElement!==viewer&&viewer.contains(document.activeElement)?document.activeElement.parentElement:null;`);
      const r=await step(`undo-${i}`,()=>key('Z',2),null,await page('!!window.qaBlankTarget')?{expression:'window.qaBlankTarget',observationOnly:true}:null);
      row.steps.push(compact(r));assert.equal(r.source,i===2?before:states[i-1]);assert.equal(r.roots,0);assert.ok(r.outer<1000);
      if(i===2) assert.equal(await page(`!!(${selector(item.marker)})`),true);
    }
    for(let i=1;i<=3;i++){
      await page(`window.qaBlankTarget=document.activeElement!==viewer&&viewer.contains(document.activeElement)?document.activeElement.parentElement:null;`);
      const r=await step(`redo-${i}`,()=>key('Y',2),null,await page('!!window.qaBlankTarget')?{expression:'window.qaBlankTarget',observationOnly:true}:null);
      row.steps.push(compact(r));row.trace=await page('window.qaHistoryTrace.splice(0)');assert.equal(r.source,i===1?states[1]:i===2?states[3]:states[4]);assert.equal(r.roots,0);assert.ok(r.outer<1000);
    }
  });
  cases.set(`contextual-code-${number}`,async row=>{
    await page('historyClear()'); const before=await exact(), item=paragraphRaw(before,number);
    await focus(selector(item.marker),8);await page(`window.qaCodeOriginal=${selector(item.marker)}`);assert.equal(await page('window.qaCodeOriginal?.tagName'),'P');
    await click(control('code')); await wait('Code dialog','document.querySelector("#wysiwyg-surface dialog")?.open');
    const edit=await step('code',()=>click('#wysiwyg-surface dialog button[type=submit]'),null,{expression:'window.qaCodeOriginal',observationOnly:true}); row.steps=[compact(edit)];
    const after=await exact(); assert.equal(after,before.replace(item.text,'```\n'+item.text+'\n```'));
    row.steps[0].replacement=await codeWitness(item,'code',edit.source===after);
    await historyCycle(row,before,after,async label=>{
      const text=await page(`(()=>{const p=[...viewer.querySelectorAll('pre > code')].find(n=>n.textContent.includes(${q(item.marker)}));return p?.textContent;})()`);
      assert.equal(!!text,label==='redo');
    },true,{
      target:label=>({expression:label==='undo'?`[...viewer.querySelectorAll('pre')].find(e=>e.querySelector('code')?.textContent.includes(${q(item.marker)}))`:selector(item.marker),observationOnly:true}),
      capture:(label,result,expected)=>codeWitness(item,label,result.source===expected)
    });
  });
}
for(const [kind,number] of [['Bullet',8],['Bullet',90],['Step',8],['Step',90]]) {
  cases.set(`contextual-${kind.toLowerCase()}-${number}`,async row=>{
    await page('historyClear()'); const before=await exact(), label=`${kind} ${String(number).padStart(3,'0')}:`;
    const target=selector(label); await focus(target,8); const edit=await step('type',()=>type('Q')); row.steps=[compact(edit)];
    const at=before.indexOf(label); assert.ok(at>=0); const after=before.slice(0,at+8)+'Q'+before.slice(at+8);
    assert.equal(edit.source,after); await historyCycle(row,before,after);
  });
}
for(const [name,table,rowIndex,column,label] of [
  ['duplicate',1,1,2,'Duplicate row 001, field 03, review state pending'],
  ['intake',2,50,15,'Intake row 050, field 16, review state pending'],
  ['review',3,85,19,'Review row 085, field 20, review state pending'],
]) {
  cases.set(`contextual-table-${name}`,async row=>{
    await page('historyClear()'); const before=await exact(), target=`viewer.querySelectorAll('table')[${table}].rows[${rowIndex}].cells[${column}]`;
    await focus(target,0); const edit=await step('type',()=>type('Q')); row.steps=[compact(edit)];
    const at=name==='duplicate'?before.lastIndexOf(label):before.indexOf(label); assert.ok(at>=0);
    const after=before.slice(0,at)+'Q'+before.slice(at);
    assert.equal(edit.source,after); await historyCycle(row,before,after);
  });
}
for(const [name,index,label] of [['duplicate',1,'Reading'],['large',2,'Intake check 00']]) {
  cases.set(`contextual-mermaid-${name}`,async row=>{
    await page('historyClear();window.qaContextTrace=[];'); const before=await exact();
    await contextualPoint(`document.querySelectorAll('.mermaid-container')[${index}]`);
    await click(control('Mermaid')); await wait('Mermaid dialog','mermaidTemplateOverlay.classList.contains("visible")');
    const body=await page('mermaidTemplateCode.value'); const at=body.indexOf(label); assert.ok(at>=0);
    await page(`mermaidTemplateCode.focus();mermaidTemplateCode.setSelectionRange(${at+label.length},${at+label.length})`);
    await type('Q'); const edit=await step('mermaid',()=>click('#mermaidTemplateInsertBtn'),null,{expression:mediaExpression('mermaid',index),observationOnly:true}); row.steps=[compact(edit)];
    const after=await exact();mermaidInsertion(before,after,label,index);
    row.steps[0].replacement=await mediaWitness('mermaid',index,label+'Q',edit.source===after);
    await historyCycle(row,before,after,null,false,mediaHistory('mermaid',index,label,label+'Q'));
  });
}
for(const [name,index] of [['first',0],['last',3]]) {
  cases.set(`contextual-image-${name}`,async row=>{
    await page('historyClear();window.qaContextTrace=[];'); const before=await exact(), expression=`viewer.querySelectorAll('img')[${index}]`;
    await page(`(()=>{const e=${expression};e.scrollIntoView({block:'center',behavior:'instant'});e.focus({preventScroll:true});})()`);
    await key('Enter'); await wait('Image dialog','document.querySelector("#wysiwyg-surface dialog")?.open');
    await page(`(()=>{const e=document.querySelector('#wysiwyg-surface dialog input[name=title]');e.focus();e.setSelectionRange(e.value.length,e.value.length);})()`);
    await type('Q'); const edit=await step('image',()=>click('#wysiwyg-surface dialog button[type=submit]'),null,{expression,observationOnly:true}); row.steps=[compact(edit)];
    const after=await exact(),needle='![Markaloo logo](markaloo-logo.png "Local logo")',at=index===0?before.indexOf(needle):before.lastIndexOf(needle);
    assert.ok(at>=0);assert.equal(after,before.slice(0,at)+needle.replace('Local logo','Local logoQ')+before.slice(at+needle.length));
    row.steps[0].replacement=await mediaWitness('image',index,'Local logoQ',edit.source===after,'title');
    await historyCycle(row,before,after,null,false,mediaHistory('image',index,'Local logo','Local logoQ','title'));
  });
}
cases.set('history-boundaries', async row => {
  await page('historyClear()');
  row.initial=await history(); assert.deepEqual(row.initial,{undo:0,redo:0,undoDisabled:true,redoDisabled:true});
  const paragraphTarget=selector('Passage 054, checkpoint 01');
  await point(paragraphTarget,8); await page(`(()=>{const e=${paragraphTarget};e.focus({preventScroll:true});const r=document.createRange();r.setStart(e.firstChild,8);r.collapse(true);getSelection().removeAllRanges();getSelection().addRange(r);})()`);
  await timed(row,'type',()=>type('Q')); await ready();
  row.input=await page('({active:document.activeElement?.tagName,text:document.activeElement?.textContent?.slice(0,25),selection:getSelection().anchorOffset})');
  await wait('history Q','undoHistory.length>0');
  row.after=await history(); assert.equal(row.after.undoDisabled,false); assert.equal(row.after.redoDisabled,true);
  await click(control('undo')); await ready(); row.undo=await history(); assert.equal(row.undo.undoDisabled,true); assert.equal(row.undo.redoDisabled,false);
  await click(control('redo')); await ready(); row.redo=await history(); assert.equal(row.redo.undoDisabled,false); assert.equal(row.redo.redoDisabled,true);
});
async function captureEmptyListTarget() {
  const found=await page(`(()=>{const s=getSelection(),n=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement;window.qaEmptyOriginal=n?.closest('li');return {tag:window.qaEmptyOriginal?.tagName,text:window.qaEmptyOriginal?.textContent.trim(),mounted:!!window.qaEmptyOriginal?.isConnected&&viewer.contains(window.qaEmptyOriginal)};})()`);
  assert.deepEqual(found,{tag:'LI',text:'',mounted:true});
}
const wrappedEmptyListEnd = (point,label) => point.inside&&point.active&&point.collapsed&&point.logical>1&&point.logical<label.length&&
  point.previous?.height>0&&point.next?.height>0&&point.caret?.height>0&&
  point.next.top-point.previous.top>=Math.min(point.previous.height,point.next.height)*0.5&&
  Math.abs(point.caret.top-point.previous.top)<=Math.max(2,point.previous.height/4);
async function emptyListEndpoint(row,label) {
  const target=exactSelector(label),e=await page(`(()=>{const e=${target};return e?{tag:e.tagName,text:e.textContent,editable:e.isContentEditable}:null;})()`);
  assert.deepEqual(e,{tag:'SPAN',text:label,editable:true},JSON.stringify(e));
  await caret(target,1);await key('End');
  const witness=()=>page(`(()=>{const e=${target},s=getSelection(),n=s.focusNode,r=document.createRange();if(!e?.contains(n))return {inside:false,tag:n?.nodeName,offset:s.focusOffset};r.selectNodeContents(e);r.setEnd(n,s.focusOffset);const logical=r.toString().length,text=e.firstChild,rect=(a,b)=>{const g=document.createRange();g.setStart(text,a);if(b===a)g.collapse(true);else g.setEnd(text,b);const bounds=[...g.getClientRects()].find(q=>q.height>0)||g.getBoundingClientRect();return {left:bounds.left,right:bounds.right,top:bounds.top,bottom:bounds.bottom,height:bounds.height};};let previous=logical-1,next=logical;if(text?.nodeType===Node.TEXT_NODE){while(previous>0&&/\\s/.test(text.data[previous]))previous--;while(next<text.length-1&&/\\s/.test(text.data[next]))next++;}const geometry=text?.nodeType===Node.TEXT_NODE?{previous:previous>=0?rect(previous,previous+1):null,next:next<text.length?rect(next,next+1):null,caret:rect(logical,logical)}:{};return {inside:true,tag:n?.nodeName,offset:s.focusOffset,logical,expected:e.textContent.length,collapsed:s.isCollapsed,active:document.activeElement===e,...geometry};})()`);
  row.endpoint={end:await witness()};
  if(row.endpoint.end.inside&&row.endpoint.end.active&&row.endpoint.end.collapsed&&row.endpoint.end.logical!==label.length) {
    // End follows a visual wrapped line in narrow hosted viewports; setup must
    // reach the authored end before Enter, not split before the trailing word.
    assert.equal(wrappedEmptyListEnd(row.endpoint.end,label),true,JSON.stringify(row.endpoint));
    await focus(target,label.length);
    row.endpoint.corrected=await witness();
  }
  const point=row.endpoint.corrected||row.endpoint.end;
  assert.equal(point.inside,true,JSON.stringify(row.endpoint));assert.equal(point.logical,label.length,JSON.stringify(row.endpoint));
  assert.equal(point.collapsed,true,JSON.stringify(row.endpoint));assert.equal(point.active,true,JSON.stringify(row.endpoint));
}
async function emptyListWitness(row,sample,expectedSource,neighborText) {
  const proof=await page(`(()=>{const active=document.activeElement,s=getSelection(),neighbor=${row.name==='empty-second-child'?"active?.previousElementSibling":row.name==='empty-first-link'?"active?.nextSibling":"active"};return {kind:'empty-list-toolbar',caseName:${q(row.name)},originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,distinct:!!neighbor&&neighbor!==window.qaEightTarget,neighborTag:neighbor?.nodeType===Node.ELEMENT_NODE?neighbor.tagName:null,neighborText:neighbor?.textContent?.trim()??null,neighborMounted:!!neighbor?.isConnected&&viewer.contains(neighbor),activeMounted:!!active?.isConnected&&viewer.contains(active),caretCollapsed:s.isCollapsed,caretInActive:!!active&&(s.anchorNode===active||active.contains(s.anchorNode))};})()`);
  proof.sourceExact=await exact()===expectedSource;
  assert.equal(proof.neighborText,neighborText,JSON.stringify(proof));
  assert.equal(proof.neighborMounted,true,JSON.stringify(proof));
  assert.equal(proof.activeMounted,true,JSON.stringify(proof));
  assert.equal(proof.caretCollapsed,true,JSON.stringify(proof));
  assert.equal(proof.caretInActive,true,JSON.stringify(proof));
  assert.equal(proof.sourceExact,true,JSON.stringify(proof));
  sample.receipt.replacement=proof;
}
cases.set('empty-bullet', async row => {
  const baseline=await exact();
  row.baseline=baseline;
  await emptyListEndpoint(row,'Bullet 008: inspect this entry before moving to the next block.'); await key('Enter'); await ready();
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  const before=await exact(); row.beforeSource=before; row.sourceBefore=before.slice(before.indexOf('- Bullet 008'),before.indexOf('- Bullet 009')+65);
  const seam='    - Deeper observation\n- Bullet 009';
  assert.equal(before,baseline.replace(seam,'    - Deeper observation\n-\n- Bullet 009'));
  await captureEmptyListTarget();row.toolbarAttempt=true; const toolbar=await timed(row,'toolbar',()=>click(control('bullet')),{expression:'window.qaEmptyOriginal',observationOnly:true}); await ready(); row.after=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML,warning:document.querySelector("#wysiwyg-surface [role=status]")?.textContent})'); row.afterSource=await exact();
  assert.equal(row.after.warning,''); assert.notEqual(row.after.html?.slice(0,3),'<li');
  row.sourceAfter=(await exact()).slice((await exact()).indexOf('- Bullet 008'),(await exact()).indexOf('- Bullet 009')+65);
  assert.equal(await exact(),baseline);
  assert.equal(row.after.text,'Bullet 008: inspect this entry before moving to the next block.');
  await emptyListWitness(row,toolbar,baseline,'Bullet 008: inspect this entry before moving to the next block.');
});
cases.set('empty-numbered', async row => {
  const baseline=await exact();
  row.baseline=baseline;
  await emptyListEndpoint(row,'Step 008: record the editing result and check Undo.'); await key('Enter'); await ready();
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  const before=await exact(); row.beforeSource=before; const a=before.indexOf('Step 008'), b=before.indexOf('Step 009',a); row.sourceBefore=before.slice(a,b+60);
  const seam='     2. Compare the second result\n9. Step 009';
  const expected=baseline.replace(seam,'     2. Compare the second result\n9.\n9. Step 009')
    .replace(/^(\d+)\. Step /gm,(all,n)=>Number(n)>=9?`${Number(n)+1}. Step `:all);
  assert.equal(before,expected);
  await captureEmptyListTarget();row.toolbarAttempt=true; const toolbar=await timed(row,'toolbar',()=>click(control('ordered')),{expression:'window.qaEmptyOriginal',observationOnly:true}); await ready(); row.after=await page('({text:document.activeElement?.textContent,html:document.activeElement?.outerHTML,warning:document.querySelector("#wysiwyg-surface [role=status]")?.textContent})'); row.afterSource=await exact();
  assert.equal(row.after.warning,''); assert.notEqual(row.after.html?.slice(0,3),'<li');
  const after=await exact(), c=after.indexOf('Step 008'), d=after.indexOf('Step 009',c); row.sourceAfter=after.slice(c,d+60);
  assert.equal(after,baseline);
  assert.equal(row.after.text,'Step 008: record the editing result and check Undo.');
  await emptyListWitness(row,toolbar,baseline,'Step 008: record the editing result and check Undo.');
});
cases.set('empty-second-child', async row => {
  await advanced(); const original=await exact(), at=original.indexOf('Passage 039, checkpoint 01:');
  const list='- Parent\n  - First\n\n  Middle prose\n\n  - Second\n  -\n- Next\n\n';
  await raw(at); await command('Input.insertText',{text:list}); await ready(); await visual();
  const baseline=await exact(); assert.equal(baseline,original.slice(0,at)+list+original.slice(at));
  const empty=`[...viewer.querySelectorAll('li')].find(n=>!n.textContent&&n.parentElement?.querySelector('li')?.textContent==='Second')`;
  await focus(`${empty}.querySelector('[data-wysiwyg-list-host]')`,0);
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  await captureEmptyListTarget();const toolbar=await timed(row,'toolbar',()=>click(control('bullet')),{expression:'window.qaEmptyOriginal',observationOnly:true}); await ready(); row.after=await listState(); row.source=await exact();
  assert.equal(row.source,baseline.replace('  - Second\n  -\n- Next','  - Second\n- Next'));
  assert.equal(row.after.tag,'P'); assert.equal(row.after.previous,'Second'); assert.equal(row.after.parent,'UL');
  await emptyListWitness(row,toolbar,baseline.replace('  - Second\n  -\n- Next','  - Second\n- Next'),'Second');
});
cases.set('empty-first-link', async row => {
  await advanced(); const original=await exact(), at=original.indexOf('Passage 039, checkpoint 01:');
  const list='-\n- [Link](#middle-checkpoint) tail\n- Next\n\n';
  await raw(at); await command('Input.insertText',{text:list}); await ready(); await visual();
  const baseline=await exact(); assert.equal(baseline,original.slice(0,at)+list+original.slice(at));
  const empty=`[...viewer.querySelectorAll('li')].find(n=>!n.textContent&&n.nextElementSibling?.querySelector('a')?.textContent==='Link')`;
  await focus(`${empty}.querySelector('[data-wysiwyg-list-host]')`,0);
  row.before=await listState(); assert.equal(row.before.li,'LI'); assert.equal(row.before.text,'');
  await captureEmptyListTarget();const toolbar=await timed(row,'toolbar',()=>click(control('bullet')),{expression:'window.qaEmptyOriginal',observationOnly:true}); await ready(); row.source=await exact();
  row.after=await page(`(()=>{const e=document.activeElement,s=getSelection();return {text:e?.textContent,link:e?.nextSibling?.tagName,offset:s.anchorOffset};})()`);
  assert.equal(row.source,baseline.replace('-\n- [Link]','- [Link]'));
  assert.equal(row.after.text,''); assert.equal(row.after.link,'A'); assert.equal(row.after.offset,0);
  await emptyListWitness(row,toolbar,baseline.replace('-\n- [Link]','- [Link]'),'Link');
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
  const edit=await timed(row,'type',()=>type('Q'),{expression:target,observationOnly:true}); await ready(); row.first=await sourceCell(); row.firstSource=await exact();
  const expected=initial.replace('<li>sdfsfdds</li>','<li>sdfsfddsQ</li>');assert.equal(row.firstSource,expected); assert.equal(row.first.warning,'');
  assert.equal(row.first.text,'Duplicate row 001, field 03, review state pendingsdfsfddsQ!iew state pending');
  edit.receipt.replacement=await page(`(()=>{const e=${target},first=e?.querySelectorAll('li')[0];return {kind:'mixed-table-type',caseName:'rendered-table-mixed',operation:'type',table:1,row:1,column:2,originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,replacementTag:e?.tagName??null,mounted:!!e?.isConnected&&viewer.contains(e),distinct:!!e&&e!==window.qaEightTarget,text:e?.textContent??null,firstItem:first?.textContent??null};})()`);
  edit.receipt.replacement.sourceExact=edit.source===expected;
  assert.equal(edit.receipt.replacement.mounted,true,JSON.stringify(edit.receipt.replacement));
  assert.equal(edit.receipt.replacement.firstItem,'sdfsfddsQ',JSON.stringify(edit.receipt.replacement));
  await focus(`${target}.querySelectorAll('li')[1]`,1);
  await type(' cant type here'); await ready(); row.second=await sourceCell(); row.secondSource=await exact();
  assert.equal(row.secondSource,initial.replace('<li>sdfsfdds</li>','<li>sdfsfddsQ</li>').replace('<li>!<br>','<li>!&#32;cant&#32;type&#32;here<br>'));
  assert.equal(row.second.warning,'');
  assert.equal(row.second.text,'Duplicate row 001, field 03, review state pendingsdfsfddsQ! cant type hereiew state pending');
});
cases.set('rendered-table-native-mixed', async row => {
  const target=cell(1,2), initial=await exact(), old='Duplicate row 001, field 03, review state pending';
  await caret(target,old.length); await type(' sdfsfdds'); await ready();
  const p=await point(target,old.length+4);
  for(const count of [1,2])for(const [type,button,buttons] of [['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button,buttons,clickCount:count});
  row.selection=await page('({text:getSelection().toString(),active:document.activeElement?.tagName})');
  assert.equal(row.selection.text,'sdfsfdds');
  await click(control('bullet')); await ready();
  row.list=await sourceCell(); row.listSource=await exact();
  assert.ok(row.list.html.includes('<ul>')&&row.list.html.includes('sdfsfdds'),JSON.stringify(row.list));
  await key('End'); await key('Enter'); await ready();
  row.empty=await page(`(()=>{const e=${target},s=getSelection();return {html:e.innerHTML,active:document.activeElement===e,li:s.anchorNode?.parentElement?.closest('li')?.outerHTML};})()`);
  await type('! cant type here'); await ready();
  row.after=await sourceCell(); row.source=await exact();
  await shot(row.name);
  assert.equal(row.after.warning,''); assert.equal(row.after.active,true);
  assert.ok(row.after.text.includes('sdfsfdds! cant type here'),JSON.stringify(row.after));
  assert.ok(row.source.includes('sdfsfdds')&&row.source.includes('!&#32;cant&#32;type&#32;here'),row.source.slice(row.source.lastIndexOf(old),row.source.lastIndexOf(old)+200));
});
for(const variant of ['plain','after-bullet','after-undo','screenshot-position']) {
  cases.set(`physical-r1-${variant}`,async row=>{
    const target=cell(1,2),old='Duplicate row 001, field 03, review state pending';
    row.steps=[];row.baseline=await exact();row.fixtureHash=crypto.createHash('sha256').update(row.baseline).digest('hex');
    assert.equal(row.fixtureHash,'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    await physicalMonitor();
    const p=await osPoint(target,old.length); await osClickAt(p); await physicalRecord(row,'cell click');
    assert.equal(row.steps.at(-1).state.active,true);
    await osType(' sdfsfdds'); await physicalRecord(row,'type sdfsfdds');
    assert.ok(row.steps.at(-1).state.text.includes('sdfsfdds'));
    const word=await osPoint(target,old.length+4); await osDbl(word); await physicalRecord(row,'double click word');
    assert.equal(row.steps.at(-1).state.selection,'sdfsfdds');
    const bullet=await page(`(()=>{const e=document.querySelector(${q(control('bullet'))}),r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    await osClickAt(bullet); await physicalRecord(row,'Bullet toolbar');
    assert.ok(row.steps.at(-1).state.html.includes('<ul>')&&row.steps.at(-1).state.html.includes('sdfsfdds'));
    osKey('End');await delay(80);osKey('End',2);await delay(100);
    osKey('Enter');await delay(70);osKey('Enter',2);await physicalRecord(row,'Enter empty item');
    assert.ok(row.steps.at(-1).state.html.includes('<li>'),JSON.stringify(row.steps.at(-1)));
    if(variant==='after-undo'){
      await osHistory('Z');await physicalRecord(row,'Undo empty Enter');
      await osHistory('Y');await physicalRecord(row,'Redo empty Enter');
    }
    if(variant==='screenshot-position'){
      const next=await osPoint(`${target}.querySelectorAll('li')[1]`,0);await osClickAt(next);await physicalRecord(row,'click empty list item');
    }
    await osType('! cant type here');await physicalRecord(row,'type exact warning text');
    assert.ok(row.steps.at(-1).state.text.includes('! cant type here'),JSON.stringify(row.steps.at(-1)));
    if(variant==='after-bullet'||variant==='after-undo'){
      await osHistory('Z');await physicalRecord(row,'Undo exact text');
      await osHistory('Y');await physicalRecord(row,'Redo exact text');
    }
    if(variant==='screenshot-position'){
      const word=await osPoint(`${target}.querySelectorAll('li')[0]`,3);await osDbl(word);await physicalRecord(row,'redouble click word');
      await osClickAt(await osPoint(`${target}.querySelectorAll('li')[1]`,0));await physicalRecord(row,'click after redouble');
    }
    row.warning=row.steps.find(step=>step.state.warning)?.state.warning??'';
    row.trusted=row.steps.flatMap(step=>step.events).some(event=>event.type==='keydown'&&event.key==='!'&&event.trusted);
    assert.equal(row.trusted,true);
    assert.equal(row.warning,'');
    await shot(row.name);
  });
}
cases.set('physical-r1-middle',async row=>{
      const target=cell(1,2),old='Duplicate row 001, field 03, review state pending';
      row.steps=[];row.baseline=await exact();row.fixtureHash=crypto.createHash('sha256').update(row.baseline).digest('hex');
      assert.equal(row.fixtureHash,'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
      await physicalMonitor();
      const start=old.indexOf('field'),end=start+5;
      const a=await osPoint(target,start),b=await osPoint(target,end);
      await osDrag(a,b);await physicalRecord(row,'select middle chars');
      assert.equal(row.steps.at(-1).state.selection,'field');
      const bullet=await page(`(()=>{const e=document.querySelector(${q(control('bullet'))}),r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
      await osClickAt(bullet);await physicalRecord(row,'Bullet middle selection');
      assert.ok(row.steps.at(-1).state.html.includes('<ul>'));
      assert.ok(row.steps.at(-1).state.html.includes('Duplicate row 001,'));
      assert.ok(row.steps.at(-1).state.html.includes('03, review state pending'));
      await osType('sdfsfdds');await physicalRecord(row,'type first list item');
      osKey('Enter');await delay(70);osKey('Enter',2);await physicalRecord(row,'Enter after first list item');
      await osType('! cant type here');await physicalRecord(row,'type second list item');
      osKey('Enter');await delay(70);osKey('Enter',2);await physicalRecord(row,'Enter empty last item');
      assert.ok(row.steps.at(-1).state.html.includes('<li><br>')||row.steps.at(-1).state.html.includes('<li></li>'),JSON.stringify(row.steps.at(-1)));
      await osClickAt(bullet);await physicalRecord(row,'Bullet empty last item');
      const after=await physicalState();row.afterBullet=after;
      assert.ok(!after.html.includes('<li><br>')&&!after.html.includes('<li></li>'),JSON.stringify(after));
      row.caretJump=await page(`(()=>{const s=getSelection(),e=s.focusNode?.nodeType===Node.ELEMENT_NODE?s.focusNode:s.focusNode?.parentElement;return {tag:e?.tagName,text:e?.textContent,offset:s.focusOffset,html:e?.outerHTML?.slice(0,260)};})()`);
      assert.equal(row.caretJump.tag,'TD');assert.equal(row.caretJump.offset,2);
      assert.equal(row.caretJump.tag,'TD');assert.equal(row.caretJump.offset,2);
      const empty=await page(`(()=>{const e=${target},l=e.querySelector('ul'),r=e.getBoundingClientRect(),n=l?.nextSibling,b=n?.nodeType===Node.TEXT_NODE?document.createRange():null;if(b){b.setStart(n,0);b.collapse(true);const q=b.getBoundingClientRect();return {x:Math.round(q.left+3),y:Math.round(q.top+q.height/2),text:n.data,html:e.innerHTML};}const q=l?.getBoundingClientRect();return {x:Math.round(q.left+8),y:Math.round(q.bottom+8),html:e.innerHTML};})()`);
      row.emptyPoint=empty;      await osClickAt(empty);await physicalRecord(row,'click empty line above trailing prose');
      const clicked=await physicalCaret();row.clickedCaret=clicked;
      assert.deepEqual(clicked,{collapsed:true,anchor:true,focus:true,anchorOffset:2,focusOffset:2,child:'BR',previous:'UL',next:'#text',text:null});
      const before=await exact(), prior=await physicalState();
      const br='</ul><br> 03, review state pending';
      assert.ok(before.includes(br));assert.ok(prior.html.includes('<br> 03, review state pending'));
      await osType('!');await physicalRecord(row,'type in empty former bullet');
      row.warning=row.steps.find(step=>step.state.warning)?.state.warning??'';
      row.trusted=row.steps.flatMap(step=>step.events).some(event=>event.type==='keydown'&&event.key==='!'&&event.trusted);
      assert.equal(row.trusted,true);
      await shot(row.name);
      row.finalCaret=await physicalCaret();
      row.finalSource=await exact();
      if(row.warning) {
        assert.equal(row.warning,'This edit cannot be applied safely in the rendered table. Use Edit Table or Advanced.');
        assert.equal(row.finalSource,before); assert.equal(row.steps.at(-1).state.html,prior.html);
      } else {
        assert.equal(row.finalSource,before.replace(br,'</ul>!<br> 03, review state pending'));
        assert.equal(row.steps.at(-1).state.html,prior.html.replace('<br> 03, review state pending','!<br> 03, review state pending'));
        assert.deepEqual(row.finalCaret,{collapsed:true,anchor:false,focus:false,anchorOffset:1,focusOffset:1,child:'BR',previous:'UL',next:'BR',text:'!'});
      }
      assert.equal(row.warning,'');
});
for(const index of [0,1]) cases.set(index===0?'table-middle-empty-r1':'table-middle-empty-r1-second',async row=>{
  const target=`viewer.querySelectorAll("table")[${index}].rows[1].cells[2]`;
  const old='Duplicate row 001, field 03, review state pending';
  const baseline=await exact();
  assert.ok(baseline.indexOf(old)>=0&&baseline.indexOf(old,baseline.indexOf(old)+old.length)>baseline.indexOf(old));
  const at=index===0?baseline.indexOf(old):baseline.indexOf(old,baseline.indexOf(old)+old.length);
  const cellState=()=>page(`(()=>{const e=${target},s=getSelection(),n=s.focusNode?.nodeType===Node.ELEMENT_NODE?s.focusNode:s.focusNode?.parentElement;return {html:e.innerHTML,text:e.textContent,selection:s.toString(),caret:s.focusOffset,tag:n?.tagName,active:document.activeElement===e,warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent};})()`);
  const clickAt=async p=>{for(const [type,button,buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])await command('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button,buttons,clickCount:type==='mouseMoved'?0:1});};
  const start=old.indexOf('field'),end=start+5;
  row.initial=await page(`(()=>{const e=${target};return {active:document.activeElement===e,editable:e.isContentEditable,whiteSpace:getComputedStyle(e).whiteSpace};})()`);
  assert.deepEqual(row.initial,{active:false,editable:false,whiteSpace:'break-spaces'});
  row.tablePolicy=await page(`(()=>{const mapped=${target}.closest('table'),raw=[...viewer.querySelectorAll('table')].find(t=>t.textContent.includes('Raw HTML')),cell=raw?.querySelector('td');return {mapped:mapped.hasAttribute('data-wysiwyg-table'),raw:!!raw,rawMarked:raw?.hasAttribute('data-wysiwyg-table'),rawWhitespace:cell&&getComputedStyle(cell).whiteSpace,rawNowrap:cell?.classList.contains('nowrap-col'),rawWrapAnyway:raw?.classList.contains('wrap-anyway')};})()`);
  assert.equal(row.tablePolicy.mapped,true);assert.equal(row.tablePolicy.raw,true);assert.equal(row.tablePolicy.rawMarked,false);
  assert.equal(row.tablePolicy.rawWhitespace,row.tablePolicy.rawNowrap&&!row.tablePolicy.rawWrapAnyway?'nowrap':'normal');
  const startGlyph=await r1DragPoint(target,start),endGlyph=await r1DragPoint(target,end,true);
  row.glyphs={start:startGlyph,end:endGlyph};
  const a=startGlyph.chosen,b=endGlyph.chosen;
  assert.ok(a&&b,JSON.stringify(row.glyphs));assert.equal(a.offset,start);assert.equal(b.offset,end);
  row.attempts=[];
  await page(`window.qaR1Events=[];for(const type of ['mousedown','mousemove','mouseup','selectionchange'])document.addEventListener(type,e=>{const c=typeof e.clientX==='number'?document.caretPositionFromPoint(e.clientX,e.clientY):null,cell=viewer.querySelectorAll("table")[${index}].rows[1].cells[2],n=cell.firstChild,r=document.createRange(),g=()=>{const b=r.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom};};if(n?.nodeType===Node.TEXT_NODE){r.setStart(n,19);r.setEnd(n,20);var start=g();r.setStart(n,23);r.setEnd(n,24);var end=g();}const box=cell.getBoundingClientRect(),scroller=getViewerScroller(),anc=[];for(let p=cell;p&&p!==document.documentElement;p=p.parentElement){const s=getComputedStyle(p);anc.push({tag:p.tagName,cls:p.className,left:p.scrollLeft,top:p.scrollTop,overflow:s.overflowX,display:s.display,textAlign:s.textAlign,whiteSpace:s.whiteSpace});}window.qaR1Events.push({type:e.type,button:e.button,buttons:e.buttons,detail:e.detail,trusted:e.isTrusted,x:e.clientX,y:e.clientY,target:e.target?.tagName,cell:e.target?.closest?.('td,th')?.tagName,editable:e.target?.closest?.('td,th')?.isContentEditable,focus:document.activeElement?.tagName,caret:c?.offset,selection:getSelection().toString(),offset:getSelection().focusOffset,start,end,box:{left:box.left,right:box.right,top:box.top,bottom:box.bottom},scroll:{left:scroller.scrollLeft,top:scroller.scrollTop},anc});},true);`);
  const attempt={index:0,button:'none',a,b};
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:a.x,y:a.y,button:'none',buttons:0});
  await command('Input.dispatchMouseEvent',{type:'mousePressed',x:a.x,y:a.y,button:'left',buttons:1,clickCount:1});
  await delay(100);
  attempt.press=await cellState();
  for(let i=1;i<=12;i++){await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:a.x+(b.x-a.x)*i/12,y:a.y+(b.y-a.y)*i/12,button:'none',buttons:1,modifiers:0});await delay(45);}
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:b.x,y:b.y,button:'none',buttons:1,modifiers:0});
  await delay(100);
  await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:b.x,y:b.y,button:'left',buttons:0,clickCount:1});
  await delay(100);
  attempt.selection=await cellState();attempt.events=await page('window.qaR1Events');
  row.attempts.push(attempt);row.press=attempt.press;row.selection=attempt.selection;row.endpoints={a,b};row.events=attempt.events;
  assert.ok(row.events.some(e=>e.type==='mousedown'&&e.trusted&&e.detail===1),JSON.stringify(row.events));
  assert.ok(row.events.filter(e=>e.type==='mousemove'&&e.buttons===1&&e.trusted).length>=5,JSON.stringify(row.events));
  assert.ok(row.events.some(e=>e.type==='mouseup'&&e.trusted),JSON.stringify(row.events));
  assert.equal(row.selection?.selection,'field',JSON.stringify({glyphs:row.glyphs,attempts:row.attempts}));
  await click(control('bullet'));await ready();
  row.list=await cellState();assert.ok(row.list.html.includes('<ul>')&&row.list.html.includes('Duplicate row 001,')&&row.list.html.includes('03, review state pending'),JSON.stringify(row.list));
  await type('sdfsfdds');await ready();await key('Enter');await ready();
  await type('! cant type here');await ready();await key('Enter');await ready();
  row.empty=await cellState();assert.ok(row.empty.html.includes('<li><br>')||row.empty.html.includes('<li></li>'),JSON.stringify(row.empty));
  await click(control('bullet'));await ready();
  row.afterBullet=await cellState();assert.equal(row.afterBullet.warning,'');assert.ok(!row.afterBullet.html.includes('<li><br>')&&!row.afterBullet.html.includes('<li></li>'),JSON.stringify(row.afterBullet));
  const empty=await page(`(()=>{const e=${target},l=e.querySelector('ul'),n=l?.nextSibling;if(n?.nodeName!=='BR')throw Error('missing authored break after list');e.scrollIntoView({block:'center',behavior:'instant'});const cell=e.getBoundingClientRect(),list=l.getBoundingClientRect(),br=n.getBoundingClientRect(),x=Math.round(list.left+8),y=Math.round(list.bottom+8),hit=document.elementFromPoint(x,y);return {x,y,hit:hit?.tagName,cell:{left:cell.left,top:cell.top,right:cell.right,bottom:cell.bottom},list:{left:list.left,top:list.top,right:list.right,bottom:list.bottom},br:{left:br.left,top:br.top,right:br.right,bottom:br.bottom},html:e.innerHTML};})()`);
  row.emptyPoint=empty;await clickAt(empty);
  row.clicked=await cellState();assert.equal(row.clicked.tag,'TD');assert.equal(row.clicked.caret,2);
  const before=await exact(),anchor='</ul><br> 03, review state pending';
  const first=baseline.indexOf(old),second=baseline.indexOf(old,first+old.length);
  assert.ok(before.includes(anchor));assert.equal(before.indexOf(anchor),before.lastIndexOf(anchor));
  const occurrence=before.indexOf(anchor);
  const editedOccurrence=before.indexOf('sdfsfdds');
  assert.ok(index===0?editedOccurrence<second:editedOccurrence>second,JSON.stringify({index,occurrence,editedOccurrence,first,second}));
  await page(`window.qaR1Input=[];document.addEventListener('keydown',e=>window.qaR1Input.push({key:e.key,trusted:e.isTrusted,start:e.timeStamp}),true);document.addEventListener('beforeinput',e=>{const item=window.qaR1Input.at(-1);if(e.inputType==='insertText'&&item&&item.key.toLowerCase()===e.data?.toLowerCase()){item.data=e.data;item.before=performance.now();item.beforeTrusted=e.isTrusted;}},true);const finish=(e,type)=>{const item=window.qaR1Input.at(-1);if(e.inputType!=='insertText'||!item||item.key.toLowerCase()!==e.data?.toLowerCase()||item.boundary==='input')return;if(type==='beforeinput'&&!e.defaultPrevented)return;item.boundary=type;item.prevented=e.defaultPrevented;item.end=performance.now();if(type==='input')item.inputTrusted=e.isTrusted;requestAnimationFrame(()=>requestAnimationFrame(()=>item.raf=performance.now()));};document.addEventListener('beforeinput',e=>finish(e,'beforeinput'));document.addEventListener('input',e=>finish(e,'input'));`);
  const action=await timed(row,'type',()=>type('T'));
  const rest=await step('remaining',()=>type('rying to type here'));
  row.diagnostics=[compact(rest)];
  await page('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  row.inputTiming=await page('window.qaR1Input');
  assert.deepEqual(row.inputTiming.map(item=>item.data),[...'Trying to type here']);
  assert.ok(row.inputTiming.every(item=>item.trusted&&item.beforeTrusted&&(item.boundary==='beforeinput'&&item.prevented||item.boundary==='input'&&item.inputTrusted)&&Number.isFinite(item.start)&&Number.isFinite(item.before)&&Number.isFinite(item.end)&&Number.isFinite(item.raf)),JSON.stringify(row.inputTiming));
  await ready();row.final=await cellState();row.source=await exact();
  assert.equal(row.final.warning,'');assert.equal(row.final.tag,'TD');
  assert.equal(row.source,before.replace(anchor,'</ul>Trying&#32;to&#32;type&#32;here<br> 03, review state pending'));
  assert.equal(row.source.slice(0,at),before.slice(0,at));
  const neighbor=index===0?second:first;
  assert.ok(row.source.includes(old,neighbor+(index===0?'Trying&#32;to&#32;type&#32;here'.length:0)));
  assert.equal(row.final.html.includes('Trying to type here'),true);
  assert.equal(action.roots,0);assert.equal(rest.roots,0);
  await click(control('undo'));await ready();
  assert.equal(await exact(),before.replace(anchor,'</ul>Trying&#32;to&#32;type&#32;her<br> 03, review state pending'));
  await click(control('redo'));await ready();
  assert.equal(await exact(),row.source);
  row.manualPolicy=await page(`(()=>{const e=${target},table=e.closest('table'),hadCell=e.classList.contains('nowrap-col'),hadTable=table.classList.contains('table-manually-sized');e.classList.add('nowrap-col');table.classList.add('table-manually-sized');const before=getComputedStyle(e).whiteSpace;e.focus({preventScroll:true});const after=getComputedStyle(e).whiteSpace;if(!hadCell)e.classList.remove('nowrap-col');if(!hadTable)table.classList.remove('table-manually-sized');return {before,after};})()`);
  assert.deepEqual(row.manualPolicy,{before:'break-spaces',after:'break-spaces'});
  row.trailingSpace=[];
  const endAnchor='Trying&#32;to&#32;type&#32;here<br> 03, review state pending';
  for(const mode of ['manual','wrap']) {
    const setup=await page(`(()=>{const e=${target},table=e.closest('table'),hadCell=e.classList.contains('nowrap-col'),hadManual=table.classList.contains('table-manually-sized'),hadWrap=table.classList.contains('wrap-anyway');e.classList.add('nowrap-col');if(${q(mode)}==='manual'){table.classList.add('table-manually-sized');table.classList.remove('wrap-anyway');}else{table.classList.remove('table-manually-sized');table.classList.add('wrap-anyway');}return {hadCell,hadManual,hadWrap,length:e.textContent.length,whiteSpace:getComputedStyle(e).whiteSpace};})()`);
    assert.equal(setup.whiteSpace,'break-spaces');
    await focus(target,setup.length);
    const geometry=()=>page(`(()=>{const s=getSelection(),r=s.rangeCount?s.getRangeAt(0).cloneRange():null;if(!r)return null;r.collapse(false);const b=r.getBoundingClientRect();return {x:b.left,y:b.top,height:b.height,collapsed:s.isCollapsed,offset:s.focusOffset};})()`);
    const before=await geometry();
    await type(' ');await ready();
    const after=await geometry(),source=await exact();
    row.trailingSpace.push({mode,before,after,source:source===row.source.replace(endAnchor,endAnchor+'&#32;')});
    assert.equal(source,row.source.replace(endAnchor,endAnchor+'&#32;'));
    assert.ok(before&&after&&after.collapsed&&(after.x-before.x>2||after.y-before.y>Math.max(2,before.height/2)),JSON.stringify(row.trailingSpace.at(-1)));
    await click(control('undo'));await ready();assert.equal(await exact(),row.source);
    await page(`(()=>{const e=${target},table=e.closest('table'),setup=${q(setup)};if(!setup.hadCell)e.classList.remove('nowrap-col');if(!setup.hadManual)table.classList.remove('table-manually-sized');if(!setup.hadWrap)table.classList.remove('wrap-anyway');if(setup.hadManual)table.classList.add('table-manually-sized');if(setup.hadWrap)table.classList.add('wrap-anyway');})()`);
  }
});
cases.set('physical-r1-sole',async row=>{
  row.steps=[];await physicalMonitor();
  await advanced();const original=await exact(),at=original.indexOf('Passage 039, checkpoint 01:');
  const table='| Sole | Keep |\n| --- | --- |\n| <ul><li><br></li></ul> after | Keep |\n\n';
  await raw(at);await command('Input.insertText',{text:table});await ready();await visual();
  const target=`[...viewer.querySelectorAll('table')].find(t=>t.rows[0].cells[0].textContent==='Sole').rows[1].cells[0]`;
  const p=await page(`(()=>{const e=${target}.querySelector('li');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:Math.round(r.left+3),y:Math.round(r.top+r.height/2)};})()`);await osClickAt(p);await physicalRecord(row,'sole list caret');
  const bullet=await page(`(()=>{const e=document.querySelector(${q(control('bullet'))}),r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
  await osClickAt(bullet);await physicalRecord(row,'sole Bullet off');
  row.warning=await page(`document.querySelector(${q('#wysiwyg-surface [role=status]')})?.textContent`);
  const state=await page(`(()=>{const e=${target},s=getSelection();return {html:e.innerHTML,caret:s.focusOffset,anchor:e===s.anchorNode,focus:e===s.focusNode};})()`);
  row.caret=state;assert.equal(state.html,'<br> after');assert.equal(state.caret,0);
  await osType('!');await physicalRecord(row,'type after sole unwrap');
  row.source=await exact();assert.ok(row.source.includes('<br>! after'));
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
  await advanced(); const source=await exact(); row.cells=[];await page('window.qaTableTrace=[];window.qaAdvancedTrace=[]');
  for(let r=1;r<=12;r++)for(let c=1;c<=16;c++){
    const text=`Intake row ${String(r).padStart(3,'0')}, field ${String(c).padStart(2,'0')}, review state pending`;
    const at=source.indexOf(text)+text.length; assert.ok(at>=text.length);
    await raw(at); const result=await step(`${r}-${c}`,()=>type(r===8&&c===3?' - D':'Q'),null,{expression:`viewer.querySelectorAll('table')[2].rows[${r}].cells[${c-1}]`,expected:text+(r===8&&c===3?' - D':'Q')});
    const addition=r===8&&c===3?' - D':'Q';
    const exactSource=result.source; row.cells.push({row:r,column:c,outer:result.outer,actionOuter:result.actionOuter,mutation:result.mutation,anyMutation:result.anyMutation,targetMutation:result.targetMutation,targetMounted:result.targetMounted,target:result.target,hit:result.hit,expectedText:result.expectedText,expectText:result.expectText,text:result.text,timeout:result.mutationTimeout,raf:result.raf,roots:result.roots,exact:exactSource===source.replace(text,text+addition)});
    if(r===8&&c===3)row.trace=await page('({table:window.qaTableTrace,advanced:window.qaAdvancedTrace,scroll:editorScroll.diagnostics()})');
    await key('Z',2); await ready();
  }
  assert.ok(row.cells.every(c=>c.exact),JSON.stringify(row.cells.filter(c=>!c.exact)));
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
    await raw(at+label.length); const target=label==='Follow the [middle link][middle].'?
      {expression:`(()=>{const li=[...viewer.querySelectorAll('li')].find(n=>n.querySelector('a')?.textContent==='middle link'||n.textContent.trim().includes('Follow the [middle link][middle].'));return li?.parentElement??null;})()`,observationOnly:true}:await advancedListTarget(label);
    row.expectedSource=source.slice(0,at+label.length)+'Q'+source.slice(at+label.length); const result=await step(label,()=>type('Q'),null,target);
    const fallback=label==='Follow the [middle link][middle].'&&!target;
    if(fallback) await wait('fallback list text',`[...viewer.querySelectorAll('li')].some(n=>n.textContent.includes('Follow the middle link.Q'))`);
    const painted=await page(`(()=>{const row=[...viewer.querySelectorAll('li')].find(n=>n.textContent.includes(${q(fallback?'Follow the middle link':label)}));return row?.textContent;})()`);
    if(fallback) assert.ok(painted?.includes('Follow the middle link.Q'),`${label}: fallback text`);
    const item={label,outer:result.outer,mutation:result.mutation,anyMutation:result.anyMutation,targetMutation:result.targetMutation,targetMounted:result.targetMounted,target:result.target,hit:result.hit,expectedText:result.expectedText,expectText:result.expectText,text:result.text,timeout:result.mutationTimeout,raf:result.raf,roots:result.roots,rootLimit:fallback?undefined:0,exact:result.source===source.slice(0,at+label.length)+'Q'+source.slice(at+label.length),fallback,painted,trace:await page('window.qaAdvancedTrace.splice(0)')};
    if(label==='Follow the [middle link][middle].') {
      await listReplacement(row,result,row.expectedSource,'Follow the middle link.Q','UL',{rawCaret:at+label.length+1});
      item.replacement=result.replacement;
    }
    const prior=row.items.find(entry=>entry.label===label); if(prior)Object.assign(prior,item);else row.items.push(item);
    await key('Z',2); await ready();
  }
  assert.ok(row.items.every(c=>c.exact),JSON.stringify(row.items.filter(c=>!c.exact)));
});
cases.set('advanced-resolved-link', async row => {
  await advanced(); await page('window.qaAdvancedTrace=[]'); const original=await exact(), anchor='Follow the [middle link][middle].';
  const at=original.indexOf(anchor); assert.ok(at>0); await raw(at); await page(`markdownEditor.setSelectionRange(${at},${at+anchor.length})`);
  await command('Input.insertText',{text:'Follow the [middle link](#middle-checkpoint).'}); await ready();
  const source=await exact(), label='Follow the [middle link](#middle-checkpoint).', end=source.indexOf(label)+label.length;
  await raw(end); const target=await advancedListTarget('Follow the [middle link][middle].');
  assert.ok(target);   const result=await step('resolved link',()=>type('Q'),null,target); row.steps=[compact(result)];
  assert.equal(result.source,source.replace(label,label+'Q'));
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
async function numberedEight(row,visualEntry=false) {
  const labels=['sdfdsaf','sadfasdf','sdfsadf','dasfasdf','sdfsdaf','sdfsdaf','sdfasdf','sadfasdfds'];
  let source=await exact();
  const anchor='Passage 038, checkpoint 13:';
  const at=source.indexOf('Passage 039, checkpoint 01:'); assert.ok(at>0);
  const lines=labels.map((text,i)=>`${i+1}. ${text}`);
  if(visualEntry&&source.includes(lines.join('\n'))) throw new Error('Visual R8 setup is preseeded; start from the canonical source');
  if(visualEntry){
    assert.equal(source,fs.readFileSync(path.join(root,'wysiwyg-stress.md'),'utf8'),'Visual R8 must start from canonical');
    row.setup={mode:'visual',baselineHash:crypto.createHash('sha256').update(source).digest('hex'),
      actions:['Enter','type first','Shift+Home','Numbered','Enter/type x7']};
    const target=selector('Passage 038, checkpoint 01');
    const length=await page(`(${target}).textContent.length`);
    await focus(target,length); await key('Enter'); await ready();
    await type(labels[0]); await ready(); await key('Home',8); await click(control('ordered')); await ready();
    for(const label of labels.slice(1)){await key('End');await key('Enter');await type(label);await ready();}
    row.setup.created=true;
  }else{
    await advanced(); await raw(at); await command('Input.insertText',{text:lines.join('\n')+'\n\n'}); await ready(); await visual();
  }
  const text=await exact(); assert.ok(text.includes(lines.join('\n')));
  await osDragLabels(labels,row);
  row.selected=row.selection.held||row.selection.native;
  await shot(`${row.name}-selected`);
  const found=await page(`(()=>{const labels=${q(labels)},matches=[...viewer.querySelectorAll('ol')].filter(e=>{const rows=[...e.children].filter(n=>n.tagName==='LI').map(n=>n.textContent.trim());return rows.length===labels.length&&rows.every((v,i)=>v===labels[i]);});window.qaNumberedOriginal=matches[0];return {count:matches.length,mounted:!!matches[0]?.isConnected&&viewer.contains(matches[0])};})()`);
  assert.deepEqual(found,{count:1,mounted:true});
  const deletion=await timed(row,'delete',async()=>{if(process.env.EIGHT_NO_OS==='1') await key('Backspace'); else {os('key',['-Key','8','-Flags','0']); os('key',['-Key','8','-Flags','2']);}},{expression:'window.qaNumberedOriginal',observationOnly:true});
  row.after=await exact(); row.warning=await page('document.querySelector("#wysiwyg-surface [role=status]")?.textContent');
  await shot(`${row.name}-after`);
  row.delta=[]; if(row.after!==source){let at=0;while(at<source.length&&source[at]===row.after[at])at++;let end=0;while(end<source.length-at&&end<row.after.length-at&&source[source.length-1-end]===row.after[row.after.length-1-end])end++;row.delta=[{at,before:source.slice(Math.max(0,at-35),source.length-end+35),after:row.after.slice(Math.max(0,at-35),row.after.length-end+35)}];}
  assert.equal(row.warning,''); assert.equal(row.after,source,JSON.stringify(row.delta));
  const marker=visualEntry?'Passage 038, checkpoint 01':'Passage 039, checkpoint 01:',side=visualEntry?'end':'start';
  const proof=await page(`(()=>{const e=${selector(marker)},s=getSelection(),a=s.anchorNode,parent=e?.parentNode,index=parent?[...parent.childNodes].indexOf(e):-1;let offset=null;if(e?.contains(a)){const r=document.createRange();r.selectNodeContents(e);r.setEnd(a,s.anchorOffset);offset=r.toString().length;}const boundary=!!e&&(a===parent&&s.anchorOffset===index+${side==='end'?1:0}||offset===${side==='end'?'e.textContent.length':'0'});return {kind:'numbered-deletion',caseName:${q(row.name)},originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,distinct:!!e&&e!==window.qaEightTarget,marker:${q(marker)},markerMounted:!!e?.isConnected&&viewer.contains(e),caretCollapsed:s.isCollapsed,caretInside:viewer.contains(a)||a===viewer,caretBoundary:boundary};})()`);
  proof.sourceExact=row.after===source;proof.selection=row.selection.items;
  assert.equal(proof.markerMounted,true,JSON.stringify(proof));
  assert.equal(proof.caretCollapsed,true,JSON.stringify(proof));
  assert.equal(proof.caretInside,true,JSON.stringify(proof));
  assert.equal(proof.caretBoundary,true,JSON.stringify(proof));
  deletion.receipt.replacement=proof;
}
cases.set('numbered-eight',row=>numberedEight(row,false));
cases.set('numbered-eight-visual',row=>numberedEight(row,true));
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
cases.set('contextual-plain-list',async row=>{
  await advanced(); const original=await exact(),at=original.indexOf('Passage 039, checkpoint 01:');
  const list='- Alpha\n- Beta\n- Gamma\n\n';
  await raw(at);await command('Input.insertText',{text:list});await ready();await visual();
  const baseline=await exact();assert.equal(baseline,original.slice(0,at)+list+original.slice(at));await page('historyClear()');
  await focus(selector('Alpha'),2);const edit=await timed(row,'type',()=>type('Q'),{expression:listRoot('Alpha'),observationOnly:true});await ready();
  await listReplacement(row,edit,baseline.replace('Alpha','AlQpha'),'AlQpha','UL',{children:3,next:'Beta',following:'Gamma',caret:3});
  await click(control('undo'));await ready();assert.equal(await exact(),baseline);
  await type('R');await ready();assert.equal(await exact(),baseline.replace('Alpha','AlRpha'));
  await click(control('undo'));await ready();assert.equal(await exact(),baseline);
  await click(control('redo'));await ready();assert.equal(await exact(),baseline.replace('Alpha','AlRpha'));
  await type('S');await ready();row.source=await exact();assert.equal(row.source,baseline.replace('Alpha','AlRSpha'));
  row.rendered=await page(`(${selector('AlRSpha')})?.textContent`);assert.equal(row.rendered,'AlRSpha');
});
cases.set('contextual-task-history',async row=>{
  await page('historyClear()');const before=await exact(),label='Confirm the document opened in Reading.';
  const at=before.indexOf(label);assert.ok(at>=0);
  await focus(selector(label),label.length);await timed(row,'type',()=>type('Q'));await ready();
  assert.equal(await exact(),before.slice(0,at+label.length)+'Q'+before.slice(at+label.length));
  await click(control('undo'));await ready();assert.equal(await exact(),before);
  await click(control('redo'));await ready();assert.equal(await exact(),before.slice(0,at+label.length)+'Q'+before.slice(at+label.length));
  await advanced();await visual();
  const state=await page(`(()=>{const row=[...viewer.querySelectorAll('li')].find(n=>n.textContent.includes(${q(label)})),box=row?.querySelector('input[type=checkbox]'),spacing=box?.nextSibling,host=[...(row?.children||[])].find(n=>n.matches('[data-wysiwyg-list-host]'));return {box:box?.tagName,spacing:spacing?.nodeType===Node.TEXT_NODE?spacing.data:null,host:host?.textContent??null,text:row?.textContent};})()`);
  row.state=state;assert.equal(state.box,'INPUT');assert.ok(state.spacing===' '||state.host===label+'Q',JSON.stringify(state));assert.ok(state.text.includes(label+'Q'));
  await focus(selector(label),label.length+1);await type('R');await ready();
  assert.equal(await exact(),before.slice(0,at+label.length)+'QR'+before.slice(at+label.length));
});
cases.set('contextual-image-path',async row=>{
  await page('historyClear()');const before=await exact(),expression=`viewer.querySelectorAll('img')[0]`;
  await page(`(()=>{const e=${expression};e.scrollIntoView({block:'center',behavior:'instant'});e.focus({preventScroll:true});})()`);
  await key('Enter');await wait('Image dialog','document.querySelector("#wysiwyg-surface dialog")?.open');
  await page(`(()=>{const e=document.querySelector('#wysiwyg-surface dialog input[name=path]');e.focus();e.setSelectionRange(0,0);})()`);
  await type('./');const image=await timed(row,'image',()=>click('#wysiwyg-surface dialog button[type=submit]'),{expression,observationOnly:true});await ready();
  const after=await exact();row.source=after;const expected=before.replace('markaloo-logo.png','<./markaloo-logo.png>');
  if(after!==expected){let at=0;while(at<after.length&&at<expected.length&&after[at]===expected[at])at++;row.delta={at,actual:after.slice(at-30,at+80),expected:expected.slice(at-30,at+80)};}
  assert.equal(after,expected,JSON.stringify(row.delta));
  row.after=await page(`(${expression}).getAttribute('data-original-src')`);assert.equal(row.after,'./markaloo-logo.png');
  image.receipt.replacement=await mediaWitness('image',0,'./markaloo-logo.png',image.source===expected,'data-original-src');
  await click(control('undo'));await ready();assert.equal(await exact(),before);
  row.undo=await page(`(${expression}).getAttribute('data-original-src')`);assert.equal(row.undo,'markaloo-logo.png');
  await click(control('redo'));await ready();assert.equal(await exact(),after);
  row.redo=await page(`(${expression}).getAttribute('data-original-src')`);assert.equal(row.redo,'./markaloo-logo.png');
});
cases.set('contextual-mermaid-cylinder',async row=>{
  await advanced();const original=await exact(),at=original.indexOf('A[Reading]'),second=original.indexOf('A[Reading]',at+1);
  assert.ok(second>at);await raw(second);await page(`markdownEditor.setSelectionRange(${second},${second+'A[Reading]'.length})`);
  await command('Input.insertText',{text:'A[(Reading)]'});await ready();await visual();
  const before=await exact();assert.equal(before,original.slice(0,second)+'A[(Reading)]'+original.slice(second+'A[Reading]'.length));
  await page('historyClear()');await contextualPoint(`document.querySelectorAll('.mermaid-container')[1]`);
  await click(control('Mermaid'));await wait('Mermaid dialog','mermaidTemplateOverlay.classList.contains("visible")');
  const body=await page('mermaidTemplateCode.value'),start=body.indexOf('Reading');await page(`mermaidTemplateCode.focus();mermaidTemplateCode.setSelectionRange(${start},${start+7})`);
  await type('Database replica');const edit=await timed(row,'mermaid',()=>click('#mermaidTemplateInsertBtn'),{expression:mediaExpression('mermaid',1),observationOnly:true});await ready();
  const after=await exact();assert.equal(after,before.replace('A[(Reading)]','A[(Database replica)]'));
  edit.receipt.replacement=await mediaWitness('mermaid',1,'Database replica',edit.source===after);
  await click(control('undo'));await ready();assert.equal(await exact(),before);
  await click(control('redo'));await ready();assert.equal(await exact(),after);
  row.rendered=await page(`(()=>{const p=document.querySelectorAll('.mermaid-container')[1];return {text:p?.textContent,svg:!!p?.querySelector('svg')};})()`);
  assert.equal(row.rendered.svg,true);assert.ok(row.rendered.text.includes('Database replica'));
});
cases.set('contextual-mermaid-invalid-dialog',async row=>{
  await contextualPoint(`document.querySelectorAll('.mermaid-container')[1]`);
  await click(control('Mermaid'));await wait('Mermaid dialog','mermaidTemplateOverlay.classList.contains("visible")');
  const before=await exact();
  await page(`mermaidTemplateCode.focus();mermaidTemplateCode.value='invalid diagram';`);
  await click('#mermaidTemplateInsertBtn');
  await wait('visible invalid Mermaid dialog','!!mermaidTemplatePreviewEl.querySelector(".mermaid-preview-error")');
  assert.equal(await exact(),before);
  assert.equal(await page('mermaidTemplateOverlay.classList.contains("visible")'),true);
  row.error=await page('mermaidTemplatePreviewEl.querySelector(".mermaid-preview-error").textContent');
  assert.ok(row.error);
});
cases.set('contextual-mermaid-stage-error',async row=>{
  await advanced();const original=await exact(),at=original.indexOf('A[Reading]'),second=original.indexOf('A[Reading]',at+1);
  assert.ok(second>at);await raw(second);await page(`markdownEditor.setSelectionRange(${second},${second+'A[Reading]'.length})`);
  await command('Input.insertText',{text:'A[(Reading)]'});await ready();await visual();
  const before=await exact();await contextualPoint(`document.querySelectorAll('.mermaid-container')[1]`);
  await click(control('Mermaid'));await wait('Mermaid dialog','mermaidTemplateOverlay.classList.contains("visible")');
  const body=await page('mermaidTemplateCode.value'),start=body.indexOf('Reading');
  await page(`mermaidTemplateCode.focus();mermaidTemplateCode.setSelectionRange(${start},${start+7})`);
  await type('Database replica');
  await page(`window.qaStageErrors={fallback:0};const fallback=renderMermaidDialogDraft;renderMermaidDialogDraft=(...args)=>{window.qaStageErrors.fallback++;return fallback(...args);};measureMermaidAtDocumentScale=async()=>{const clone=document.createElement('div'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),text=document.createElementNS('http://www.w3.org/2000/svg','text');svg.setAttribute('aria-roledescription','error');text.setAttribute('class','error-text');text.textContent='explicit stage SVG failure';svg.append(text);clone.append(svg);return [{clone}];};`);
  await click('#mermaidTemplateInsertBtn');
  await wait('visible staged SVG error','mermaidTemplatePreviewEl.textContent.includes("explicit stage SVG failure")');
  assert.equal(await exact(),before);
  assert.equal(await page('mermaidTemplateOverlay.classList.contains("visible")'),true);
  assert.equal(await page('window.qaStageErrors.fallback'),0);
  row.error=await page('mermaidTemplatePreviewEl.textContent');
});
cases.set('contextual-mermaid-parentheses',async row=>{
  await advanced();const original=await exact(),at=original.indexOf('A[Reading]'),second=original.indexOf('A[Reading]',at+1);
  assert.ok(second>at);await raw(second);await page(`markdownEditor.setSelectionRange(${second},${second+'A[Reading]'.length})`);
  await command('Input.insertText',{text:'A[Database replica]'});await ready();
  const baseline=await exact(),invalid='A[DB (x)]',start=baseline.indexOf('A[Database replica]')+'A['.length;
  await raw(start);await page(`markdownEditor.setSelectionRange(${start},${start+'Database replica'.length})`);
  const edit=await timed(row,'type',()=>type('DB (x)'),{expression:mediaExpression('mermaid',1),observationOnly:true});await ready();
  const source=await exact();assert.equal(source,baseline.replace('A[Database replica]',invalid));
  await wait('Mermaid syntax error',`(()=>{const p=document.querySelectorAll('.mermaid-container')[1],s=p?.querySelector('svg');return s?.getAttribute('aria-roledescription')==='error'||p?.querySelector('.mermaid-error')||p?.textContent.includes('Syntax error');})()`);
  row.rendered=await page(`(()=>{const p=document.querySelectorAll('.mermaid-container')[1],s=p?.querySelector('svg'),key=p?.querySelector('pre')?.dataset.mermaidSrc;const cache=key&&mermaidSvgCache.get(key);return {text:p?.textContent,role:s?.getAttribute('aria-roledescription'),key,cache:cache??null};})()`);
  assert.ok(row.rendered.role==='error'||row.rendered.text.includes('Syntax error'),JSON.stringify(row.rendered));
  assert.ok(!row.rendered.cache||!row.rendered.cache.includes('Database replica'),JSON.stringify(row.rendered));
  assert.ok(!row.rendered.cache||row.rendered.cache.includes('error')||row.rendered.cache.includes('Syntax'),JSON.stringify(row.rendered));
  edit.receipt.replacement=await page(`(()=>{const e=${mediaExpression('mermaid',1)},svg=e?.querySelector('svg');return {kind:'mermaid-error',index:1,originalDetached:!window.qaEightTarget?.isConnected,mounted:!!e?.isConnected&&viewer.contains(e),distinct:!!e&&e!==window.qaEightTarget,originalTag:window.qaEightTarget?.tagName??null,replacementTag:e?.tagName??null,error:svg?.getAttribute('aria-roledescription')==='error'||!!e?.querySelector('.mermaid-error')||!!e?.textContent.includes('Syntax error')};})()`);
  edit.receipt.replacement.sourceExact=edit.source===baseline.replace('A[Database replica]',invalid);
  assert.equal(edit.receipt.replacement.mounted,true,JSON.stringify(edit.receipt.replacement));
  assert.equal(edit.receipt.replacement.error,true,JSON.stringify(edit.receipt.replacement));
  await raw(start);await key('"');await raw(start+7);await key('"');await ready();
  await wait('quoted Mermaid label',`(()=>{const p=document.querySelectorAll('.mermaid-container')[1],s=p?.querySelector('svg');return s?.getAttribute('aria-roledescription')!=='error'&&p?.textContent.includes('DB (x)');})()`);
  row.quoted=await page(`(()=>{const p=document.querySelectorAll('.mermaid-container')[1],s=p?.querySelector('svg');return {role:s?.getAttribute('aria-roledescription'),text:p?.textContent};})()`);
  assert.notEqual(row.quoted.role,'error');assert.ok(row.quoted.text.includes('DB (x)'));
});
cases.set('heading-toc',async row=>{
  const before=await exact(), heading='Beginning checkpoint', sourceHeading='## '+heading;
  const at=before.indexOf(sourceHeading);assert.ok(at>=0);
  assert.ok(await page(`indexList.textContent.includes(${q(heading)})`));
  await page('historyClear()');await advanced();await raw(at+sourceHeading.length);
  await timed(row,'heading',()=>type('Q'));
  const after=before.slice(0,at+sourceHeading.length)+'Q'+before.slice(at+sourceHeading.length);
  assert.equal(await exact(),after);
  await wait('edited heading',`[...viewer.querySelectorAll('h2')].some(e=>e.textContent===${q(heading+'Q')})`);
  await wait('updated TOC',`indexList.textContent.includes(${q(heading+'Q')})`);
  await visual();await click(control('undo'));await ready();
  assert.equal(await exact(),before);
  await wait('undo TOC',`indexList.textContent.includes(${q(heading)})&&!indexList.textContent.includes(${q(heading+'Q')})`);
  await click(control('redo'));await ready();assert.equal(await exact(),after);
  await wait('redo TOC',`indexList.textContent.includes(${q(heading+'Q')})`);
});
cases.set('save-roundtrip',async row=>{
  const file=path.join(out,row.name,'wysiwyg-stress.md'),before=await exact();
  assert.equal(fs.readFileSync(file,'utf8'),before);
  const marker='Passage 002, checkpoint 01:',at=before.indexOf(marker);assert.ok(at>=0);
  await focus(selector(marker),8);await timed(row,'edit',()=>type('Q'));
  const after=before.slice(0,at+8)+'Q'+before.slice(at+8);assert.equal(await exact(),after);
  assert.notEqual(fs.readFileSync(file,'utf8'),after);
  await timedWithoutMutation(row,'save',async()=>{
    await click(control('save'));
    for(let i=0;i<200;i++){
      if(fs.readFileSync(file,'utf8')===after && await page('!hasUnsavedChanges&&!hasPendingSaveFor(currentFilePath)')) return;
      await delay(25);
    }
    throw Error('Save did not settle with exact disk bytes');
  });
  assert.deepEqual(fs.readFileSync(file),Buffer.from(after,'utf8'));
  await close();await open(row.name,true);
  assert.equal(await exact(),after);
  assert.deepEqual(fs.readFileSync(file),Buffer.from(after,'utf8'));
});
cases.set('paragraph-unicode',async row=>{
  const inserted='e\u0301🙂';
  for(const number of [2,90]){
    const before=await exact(),marker=`Passage ${String(number).padStart(3,'0')}, checkpoint 01:`,at=before.indexOf(marker);
    assert.ok(at>=0);await focus(selector(marker),8);
    await timed(row,`unicode-${number}`,()=>command('Input.insertText',{text:inserted}));
    assert.equal(await exact(),before.slice(0,at+8)+inserted+before.slice(at+8));
    const editedMarker=marker.slice(0,8)+inserted+marker.slice(8);
    const selection=await page(`(()=>{const e=${selector(editedMarker)},s=getSelection(),r=document.createRange();if(!e||!e.contains(s.focusNode))throw Error('Unicode caret left edited paragraph');r.selectNodeContents(e);r.setEnd(s.focusNode,s.focusOffset);return {collapsed:s.isCollapsed,offset:r.toString().length};})()`);
    assert.deepEqual(selection,{collapsed:true,offset:8+inserted.length});
    await timed(row,`delete-emoji-${number}`,()=>key('Backspace'));
    assert.equal(await exact(),before.slice(0,at+8)+'e\u0301'+before.slice(at+8));
    await timed(row,`delete-combining-${number}`,()=>key('Backspace'));
    assert.equal(await exact(),before);
  }
});
cases.set('loose-list-eof',async row=>{
  const original=await exact(),addition='\n\n- Outer\n\n  - Child\n\n  - Sibling';
  await advanced();await raw(original.length);await command('Input.insertText',{text:addition});await ready();await visual();
  const before=await exact();assert.equal(before,original+addition);await page('historyClear()');
  const target=selector('Child');
  assert.equal(await page(`!!(${target})?.closest('ul')?.closest('li')`),true);
  await focus(target,5);await timed(row,'type',()=>type('Q'));
  const after=before.replace('  - Child\n','  - ChildQ\n');assert.notEqual(after,before);assert.equal(await exact(),after);
  await timed(row,'delete',()=>key('Backspace'));assert.equal(await exact(),before);
  await click(control('undo'));await ready();assert.equal(await exact(),after);
  await click(control('redo'));await ready();assert.equal(await exact(),before);
  await focus(target,5);await page(`window.qaLooseOriginal=(${target})?.closest('ul')`);assert.equal(await page('window.qaLooseOriginal?.tagName'),'UL');
  const enter=await timed(row,'enter',()=>key('Enter'),{expression:'window.qaLooseOriginal',observationOnly:true});
  const split=before.replace('  - Child\n\n  - Sibling','  - Child\n  -\n\n  - Sibling');
  assert.notEqual(split,before);assert.equal(await exact(),split);
  enter.receipt.replacement=await page(`(()=>{const matches=[...viewer.querySelectorAll('ul')].filter(e=>{const rows=[...e.children].filter(n=>n.tagName==='LI').map(n=>n.textContent.trim());return rows.length===3&&rows[0]==='Child'&&rows[1]===''&&rows[2]==='Sibling';}),e=matches[0],s=getSelection(),node=s.anchorNode?.nodeType===Node.ELEMENT_NODE?s.anchorNode:s.anchorNode?.parentElement,li=node?.closest('li');return {kind:'loose-eof-enter',originalTag:window.qaEightTarget?.tagName??null,originalDetached:!window.qaEightTarget?.isConnected,replacementTag:e?.tagName??null,mounted:!!e?.isConnected&&viewer.contains(e),distinct:!!e&&e!==window.qaEightTarget,count:matches.length,emptyCaret:!!li&&e?.contains(li)&&li.textContent.trim()===''&&s.isCollapsed&&s.anchorOffset===0};})()`);
  enter.receipt.replacement.sourceExact=enter.source===split;
  assert.equal(enter.receipt.replacement.count,1,JSON.stringify(enter.receipt.replacement));
  assert.equal(enter.receipt.replacement.mounted,true,JSON.stringify(enter.receipt.replacement));
  assert.equal(enter.receipt.replacement.emptyCaret,true,JSON.stringify(enter.receipt.replacement));
  await click(control('undo'));await ready();assert.equal(await exact(),before);
  await click(control('redo'));await ready();assert.equal(await exact(),split);
});
function probeCellPadding(cell, expectedOffset) {
  const rect=cell.getBoundingClientRect(),style=getComputedStyle(cell);
  const bottom=parseFloat(style.paddingBottom),left=parseFloat(style.paddingLeft);
  const borderBottom=parseFloat(style.borderBottomWidth),borderLeft=parseFloat(style.borderLeftWidth),borderRight=parseFloat(style.borderRightWidth);
  const walker=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);let node,last;
  while(node=walker.nextNode())last=node;
  if(!last)throw Error('missing cell text');
  const range=document.createRange();range.setStart(last,last.length);range.collapse(true);
  const caretRect=range.getBoundingClientRect(),candidates=[];
  const describe=element=>element?{tag:element.tagName,id:element.id,className:String(element.className??''),
    cell:element.closest?.('td,th')?.cellIndex??null,ownCell:element===cell||element.closest?.('td,th')===cell}:null;
  const sample=(kind,x,y,padding)=>{
    const inside=x>rect.left&&x<rect.right&&y>rect.top&&y<rect.bottom&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight;
    const hit=inside?document.elementFromPoint(x,y):null,position=inside?document.caretPositionFromPoint(x,y):null;
    let textOffset=null;
    if(position&&(position.offsetNode===cell||cell.contains(position.offsetNode))) {
      const prefix=document.createRange();prefix.selectNodeContents(cell);prefix.setEnd(position.offsetNode,position.offset);
      textOffset=prefix.toString().length;
    }
    candidates.push({kind,x,y,padding,inside,hit:describe(hit),
      caret:position?{nodeName:position.offsetNode?.nodeName??null,offset:position.offset,textOffset}:null,
      stack:inside?document.elementsFromPoint(x,y).slice(0,5).map(describe):[]});
  };
  if(bottom>1)for(const yFraction of [.5,.25,.75]) {
    const y=rect.bottom-borderBottom-bottom*yFraction;
    for(const xFraction of [.5,.65,.35,.75,.25]) {
      const x=rect.left+borderLeft+(rect.width-borderLeft-borderRight)*xFraction;
      sample('bottom',x,y,bottom);
    }
  }
  if(left>1)for(const fraction of [.5,.25,.75]) {
    const x=rect.left+borderLeft+left*fraction;
    for(const y of [caretRect.top+caretRect.height/2,rect.bottom-borderBottom-bottom/2])sample('left',x,y,left);
  }
  const usable=candidates.filter(candidate=>candidate.inside&&candidate.hit?.ownCell);
  const preferred=usable.filter(candidate=>candidate.kind==='bottom');
  const chosen=preferred.find(candidate=>candidate.caret?.textOffset===expectedOffset)??preferred[0]??
    usable.find(candidate=>candidate.caret?.textOffset===expectedOffset)??usable[0]??null;
  return {paddingBottom:bottom,paddingLeft:left,borderBottom,borderLeft,borderRight,
    rect:{left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom},
    caretRect:{left:caretRect.left,right:caretRect.right,top:caretRect.top,bottom:caretRect.bottom},
    viewport:{width:innerWidth,height:innerHeight},candidates,chosen,
    popup:document.querySelector('#tableCellDialog')?.open??false};
}
cases.set('visual-table-padding',async row=>{
  const before=await exact(),old='Duplicate row 001, field 03, review state pending',target=cell(1,2);
  assert.equal(await page(`(${target}).textContent`),old);
  await focus(target,old.length-7);
  await page(`(()=>{const e=${target},s=getSelection(),r=document.createRange(),w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n=w.nextNode();if(!n||n.data!==${q(old)})throw Error('unexpected cell text structure');r.setStart(n,n.length-7);r.setEnd(n,n.length);s.removeAllRanges();s.addRange(r);})()`);
  assert.equal(await page('getSelection().toString()'),'pending');
  await timed(row,'replacement',()=>command('Input.insertText',{text:'changed'}));
  const replaced=replaceSecond(before,old,old.replace('pending','changed'));assert.equal(await exact(),replaced);
  await page(`(${target}).scrollIntoView({block:'center',inline:'center',behavior:'instant'})`);
  row.paddingPoint=await page(`(${probeCellPadding.toString()})(${target},${old.length})`);
  assert.ok(row.paddingPoint.chosen&&!row.paddingPoint.popup,JSON.stringify(row.paddingPoint));
  await page(`window.qaPaddingClick=null;document.addEventListener('click',event=>{const cell=${target},hit=event.target;window.qaPaddingClick={trusted:event.isTrusted,tag:hit?.tagName,id:hit?.id,className:String(hit?.className??''),ownCell:hit===cell||hit?.closest?.('td,th')===cell};},{capture:true,once:true});`);
  const {x,y}=row.paddingPoint.chosen;
  for(const [type,button,buttons] of [['mouseMoved','none',0],['mousePressed','left',1],['mouseReleased','left',0]])
    await command('Input.dispatchMouseEvent',{type,x,y,button,buttons,clickCount:type==='mouseMoved'?0:1});
  row.paddingClick=await page(`(()=>{const e=${target},s=getSelection(),r=document.createRange();if(!s.rangeCount||!e.contains(s.anchorNode))return {event:window.qaPaddingClick,inside:false};r.selectNodeContents(e);r.setEnd(s.anchorNode,s.anchorOffset);return {event:window.qaPaddingClick,inside:true,collapsed:s.isCollapsed,offset:r.toString().length,active:document.activeElement===e,popup:document.querySelector('#tableCellDialog')?.open??false};})()`);
  assert.deepEqual(row.paddingClick,{event:row.paddingClick.event,inside:true,collapsed:true,offset:old.length,active:true,popup:false});
  assert.equal(row.paddingClick.event?.trusted,true);
  assert.equal(row.paddingClick.event?.ownCell,true);
  await timed(row,'padding-boundary',()=>type('Q'));
  assert.equal(await exact(),replaceSecond(before,old,old.replace('pending','changedQ')));
});
async function primeWarm(row) {
  const pid=child?.pid;assert.ok(Number.isInteger(pid)&&pid>0);
  const before=await exact(),disk=fs.readFileSync(path.join(out,row.name,'wysiwyg-stress.md'),'utf8');
  assert.equal(before,disk,'warm priming must start with the unchanged fixture');
  const marker='Passage 002, checkpoint 01:',at=before.indexOf(marker);
  assert.ok(at>=0);await page('historyClear()');await focus(selector(marker),8);await type('Q');await ready();
  assert.equal(await exact(),before.slice(0,at+8)+'Q'+before.slice(at+8));
  await click(control('undo'));await ready();assert.equal(await exact(),before);
  assert.equal(fs.readFileSync(path.join(out,row.name,'wysiwyg-stress.md'),'utf8'),disk);
  await page('historyClear()');await wait('primed history reset','undoHistory.length===0&&redoHistory.length===0&&document.querySelector("#wysiwyg-surface [data-action=undo]").disabled&&document.querySelector("#wysiwyg-surface [data-action=redo]").disabled');assert.deepEqual(await history(),{undo:0,redo:0,undoDisabled:true,redoDisabled:true});
  assert.ok(await page(`!!(${selector(marker)})&&visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()`));
  assert.equal(child?.pid,pid);assert.equal(child?.exitCode,null);
  row.prime={verified:true,fixtureHash:crypto.createHash('sha256').update(before).digest('hex').toUpperCase(),appPid:pid};
}
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const unknown=names.filter(name=>!cases.has(name)); if(unknown.length) throw new Error(`Unknown EIGHT_CASE: ${unknown.join(',')}`);
  for(const [name,fn] of cases){if(names.length&&!names.includes(name))continue;const row={name,zoom,status:'FAIL'};
    activeRow=row;try{await open(name);row.appPid=child?.pid??null;if(process.env.EIGHT_WARM==='1')await primeWarm(row);assert.equal(child?.pid??null,row.appPid);await fn(row);row.status='PASS';}catch(e){row.error=diagnostic(e);try{row.debug=await page('({history:window.qaHistoryTrace,gap:window.qaGapPatchTrace,advanced:window.qaAdvancedTrace,context:window.qaContextTrace,lists:[...viewer.querySelectorAll("li")].filter(n=>n.textContent.includes("Follow")||n.textContent.includes("missing")).map(n=>n.outerHTML)})');}catch{}}finally{write(row);console.log(`${row.status} ${name}${row.error?'\n'+row.error:''}`);await close();}
    if(row.status!=='PASS') process.exitCode=1;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
