'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const q = JSON.stringify;
const out = process.env.REGRESSION_EVIDENCE || path.join(process.cwd(), 'regression-evidence');
const fixture = process.env.REGRESSION_FIXTURE || 'C:\\Markaloo-Testing\\wysiwyg-stress.md';
const exe = process.env.REGRESSION_EXE || 'C:\\Markaloo-Testing\\App\\Markaloo Visual Preview.exe';
const port = Number(process.env.REGRESSION_PORT || 9242);
const zoom = Number(process.env.REGRESSION_ZOOM || 140);
const app = process.env.REGRESSION_APP;
if (app) {
  const fonts = path.join(app, 'fonts');
  fs.mkdirSync(fonts, { recursive: true });
  for (const name of fs.readdirSync(path.join(app, 'assets', 'fonts')).filter(name => name.endsWith('.ttf') || name.endsWith('.txt'))) {
    const target = path.join(fonts, name);
    if (!fs.existsSync(target)) fs.copyFileSync(path.join(app, 'assets', 'fonts', name), target);
  }
}
fs.mkdirSync(out, { recursive: true });
const copy = path.join(out, 'fixture.md');
const original = fs.readFileSync(fixture, 'utf8');
const duplicate = 'Duplicate row 002, field 01, review state pending';
const at = original.lastIndexOf(duplicate);
assert.ok(at >= 0);
const shift = 'Duplicate row 003, field 02, review state pending';
const shifted = original.lastIndexOf(shift);
assert.ok(shifted >= 0);
let trial = original.slice(0, at) + 'QA table Alpha <ul><li>QA table Beta</li><li>QA table Gamma</li></ul> QA table Omega' +
  original.slice(at + duplicate.length);
const shiftAt = trial.lastIndexOf(shift);
trial = trial.slice(0, shiftAt) + 'QA shift Alpha <ul><li>QA shift Beta</li><li>QA shift Gamma</li></ul> QA shift Omega' +
  trial.slice(shiftAt + shift.length);
fs.writeFileSync(copy, trial + '\n\nQA ordinary bullet.\n\nQA ordinary ordered.\n');
for (const name of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
  fs.copyFileSync(path.join(path.dirname(fixture), name), path.join(out, name));
}
const args = ['--no-sandbox', `--force-device-scale-factor=${zoom / 100}`,
  `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(out, 'profile')}`];
if (app) args.push(app);
args.push(copy);
const child = spawn(exe, args, { stdio: 'ignore' });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket, id = 0;
const runtimeErrors = [];
const pending = new Map(), rows = [];
function command(method, params = {}) {
  const key = ++id;
  return new Promise((resolve, reject) => { pending.set(key, { resolve, reject }); socket.send(JSON.stringify({ id: key, method, params })); });
}
async function page(expression) {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function wait(label, expression, timeout = 20000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try { if (await page(expression)) return; } catch {}
    await delay(50);
  }
  throw new Error(`Timed out: ${label}`);
}
const frame = () => page('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
const exact = () => page('window.CustomTabs.snapshotExactEditorContent()');
const action = name => `#wysiwyg-surface [data-action="${name}"]`;
const ready = () => wait('Visual settlement', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion');
async function mouse(type, p, buttons = 0, count = 1) {
  await command('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: count });
}
async function point(root, offset, scroll = true) {
  return page(`(()=>{const root=${root};if(${scroll})root.scrollIntoView({block:'center',behavior:'instant'});const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n){n=root;left=0;}const r=document.createRange();r.setStart(n,left);r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};})()`);
}
async function click(selector) {
  const p = await page(`(()=>{const e=document.querySelector(${q(selector)});const r=e.getBoundingClientRect();if(!e||e.disabled||!r.height)throw Error(${q(selector)});return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
  await mouse('mouseMoved', p); await mouse('mousePressed', p, 1); await mouse('mouseReleased', p);
  await frame();
}
async function key(key, modifiers = 0) {
  const codes = { Enter: 13, Delete: 46, Backspace: 8, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40, Z: 90, Y: 89 };
  const code = codes[key] || key.charCodeAt(0);
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: key.length === 1 ? key.toLowerCase() : key, code: key.length === 1 ? `Key${key}` : key, windowsVirtualKeyCode: code, modifiers });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: key.length === 1 ? key.toLowerCase() : key, code: key.length === 1 ? `Key${key}` : key, windowsVirtualKeyCode: code, modifiers });
}
const type = text => command('Input.insertText', { text });
async function select(root, start, end = start) {
  const p = await point(root, start);
  await mouse('mouseMoved', p); await mouse('mousePressed', p, 1); await mouse('mouseReleased', p);
  await page(`(()=>{const e=${root};const p=offset=>{const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(offset<=n.length)return [n,offset];offset-=n.length;}return [e,0];};getSelection().setBaseAndExtent(...p(${start}),...p(${end}));})()`);
  await frame();
}
async function drag(a, b) {
  await mouse('mouseMoved', a); await mouse('mousePressed', a, 1);
  await mouse('mouseMoved', { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }, 1);
  await frame(); await mouse('mouseMoved', b, 1); await frame(); await mouse('mouseReleased', b);
  await frame();
}
async function shiftSelect(root, offset, count) {
  await select(root, offset);
  for (let i = 0; i < count; i++) await key('ArrowRight', 8);
  await frame();
}
const find = text => `[...viewer.querySelectorAll('p[contenteditable=true],li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent===${q(text)})`;
const list = text => find(text);
const status = () => page(`document.querySelector('#wysiwyg-surface [role=status]')?.textContent??''`);
async function shot(name) {
  const image = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(image.data, 'base64'));
}
function save() { fs.writeFileSync(path.join(out, 'reported.json'), JSON.stringify(rows, null, 2)); }
async function check(name, operation) {
  const row = { name, status: 'FAIL' }; rows.push(row);
  try { await operation(row); row.status = 'PASS'; } catch (error) { row.error = error.stack; }
  console.log(`${row.status} ${name}${row.error ? '\n' + row.error : ''}`); save();
  try { await shot(name.replace(/[^a-z0-9]+/gi, '-')); } catch {}
}
async function setup() {
  const until = Date.now() + 30000;
  let entry;
  while (Date.now() < until) {
    try { entry = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(item => item.type === 'page'); if (entry) break; } catch {}
    await delay(100);
  }
  assert.ok(entry, 'native debugger target');
  socket = new WebSocket(entry.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data), p = pending.get(message.id);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails);
    if (message.method === 'Log.entryAdded') runtimeErrors.push(message.params.entry);
    if (!p) return; pending.delete(message.id);
    if (message.error) p.reject(new Error(message.error.message)); else p.resolve(message.result);
  };
  await command('Page.enable'); await command('Runtime.enable'); await command('Log.enable');
  try { await wait('fixture open', `currentFilePath===${q(copy)}&&document.querySelector('#viewer h1')`); }
  catch (error) {
    const state = await page(`({path:window.currentFilePath??null,preload:!!window.markaloo,custom:!!window.CustomTabs,lexical:(()=>{try{return typeof currentFilePath}catch(e){return e.message}})(),body:document.body?.innerText.slice(0,500),title:document.title,url:location.href})`);
    console.error('Fixture state', JSON.stringify(state), JSON.stringify(runtimeErrors)); await shot('fixture-failed'); throw error;
  }
  await wait('Visual runtime', '!!visualSurface&&!readingRenderCompletion');
  if (!await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length')) await click('#openEditorBtn');
  await wait('Visual owner', '!!document.querySelector("#wysiwyg-surface")?.getClientRects().length');
  await page(`zoomLevel=${zoom};updateZoom()`); await ready();
}
async function run() {
  await setup();
  await check('font', async row => {
    row.font = await page(`({body:getComputedStyle(document.body).fontFamily,heading:getComputedStyle(viewer.querySelector('h1')).fontFamily,table:getComputedStyle(viewer.querySelector('td')).fontFamily,faces:[...document.fonts].filter(f=>f.family.includes('Fira')).map(f=>({family:f.family,status:f.status})),width:(()=>{const c=document.createElement('canvas').getContext('2d');c.font='13px "Fira Code Local"';return c.measureText('mmmmmmmmmm').width;})()})`);
    assert.ok(row.font.faces.some(face => face.status === 'loaded'), JSON.stringify(row.font));
    assert.match(row.font.body, /Fira Code Local/);
  });
  await check('main-table-empty-toggle', async row => {
    const cell = `viewer.querySelectorAll('table')[1].rows[2].cells[0]`;
    const item = `${cell}.querySelector('li:last-child')`;
    const text = await page(`${item}.textContent`);
    await select(item, text.length);
    await key('Enter'); await ready();
    row.afterEnter = await page(`({cell:${cell}.outerHTML,selection:getSelection().focusNode?.nodeName,focus:document.activeElement?.outerHTML.slice(0,150)})`);
    assert.match(row.afterEnter.cell, /<li><br><\/li>/);
    await click(action('bullet')); await ready();
    row.afterToggle = await page(`({cell:${cell}.outerHTML,selection:getSelection().focusNode?.nodeName,offset:getSelection().focusOffset,focus:document.activeElement?.outerHTML.slice(0,150),status:document.querySelector('#wysiwyg-surface [role=status]').textContent})`);
    assert.equal(row.afterToggle.status, '');
    await type('Q'); await ready();
    row.afterType = await page(`({cell:${cell}.outerHTML,selection:getSelection().focusNode?.nodeName,status:document.querySelector('#wysiwyg-surface [role=status]').textContent})`);
    assert.equal(row.afterType.status, '');
    assert.match(row.afterType.cell, /Q/);
  });
  await check('main-table-ordered-sole-list', async row => {
    const cell = `viewer.querySelectorAll('table')[1].rows[3].cells[0]`;
    await select(cell, 0, (await page(`${cell}.textContent`)).length);
    await key('Delete'); await ready();
    await click(action('ordered')); await ready();
    await type('A'); await ready();
    await key('Enter'); await ready();
    await click(action('ordered')); await ready();
    row.after = await page(`({html:${cell}.outerHTML,status:document.querySelector('#wysiwyg-surface [role=status]').textContent})`);
    assert.equal(row.after.status, '');
    await type('Q'); await ready();
    row.typed = await page(`${cell}.outerHTML`);
    assert.match(row.typed, /Q/);
  });
  await check('main-table-whole-selection', async row => {
    const cell = `viewer.querySelectorAll('table')[1].rows[2].cells[0]`;
    const first = await point(cell, 0);
    const last = await page(`${cell}.lastChild.textContent`);
    const end = await point(cell, (await page(`${cell}.textContent`)).length, false);
    await page(`window.regressionTable=[];window.addEventListener('mousemove',e=>window.regressionTable.push({x:e.clientX,y:e.clientY,target:e.target.tagName,cell:e.target.closest('td')?.textContent}),true)`);
    await drag(first, end);
    row.selection = await page('getSelection().toString()');
    row.points = { first, end, last, events: await page('window.regressionTable') };
    assert.match(row.selection, /QA table Alpha/);
    assert.match(row.selection, /QA table Omega/);
    await key('Delete'); await ready();
    row.after = await page(`${cell}.textContent`);
    assert.equal(row.after, '');
  });
  await check('main-table-shift-selection', async row => {
    const cell = `viewer.querySelectorAll('table')[1].rows[3].cells[1]`;
    await shiftSelect(cell, 0, (await page(`${cell}.textContent`)).length + 8);
    row.selection = await page('getSelection().toString()');
    assert.match(row.selection, /QA shift Alpha/);
    assert.match(row.selection, /QA shift Omega/);
    await key('Delete'); await ready();
    assert.equal(await page(`${cell}.textContent`), '');
  });
  await check('lists-links-empty-toggle', async row => {
    const text = 'Nested observation';
    await select(list(text), text.length);
    await key('Enter'); await ready();
    await click(action('bullet')); await ready();
    row.status = await status();
    assert.equal(row.status, '');
    await type('Q'); await ready();
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
  });
  await check('lists-links-ordinary-empty-toggle', async row => {
    for (const kind of ['bullet', 'ordered']) {
      const text = `QA ordinary ${kind}.`;
      await select(list(text), 0);
      await click(action(kind)); await ready();
      await select(list(text), text.length);
      await key('Enter'); await ready();
      await click(action(kind)); await ready();
      assert.equal(await status(), '');
      await type('Q'); await ready();
      assert.equal(await page('document.activeElement?.textContent'), 'Q');
    }
  });
  await check('lists-links-multi-selection', async row => {
    const a = 'Bullet 006: inspect this entry before moving to the next block.', b = 'Bullet 008: inspect this entry before moving to the next block.';
    await select(list(a), 0);
    const left = await point(list(a), 0), right = await point(list(b), b.length, false);
    row.points = { left, right, hit: await page(`({a:document.elementFromPoint(${left.x},${left.y})?.outerHTML.slice(0,120),b:document.elementFromPoint(${right.x},${right.y})?.outerHTML.slice(0,120)})`) };
    await page(`window.regressionEvents=[];window.addEventListener('mousemove',e=>{const p=document.caretPositionFromPoint(e.clientX,e.clientY);window.regressionEvents.push({x:e.clientX,y:e.clientY,buttons:e.buttons,target:e.target.outerHTML?.slice(0,130),point:p?.offsetNode?.parentElement?.outerHTML?.slice(0,130),offset:p?.offset});},true)`);
    row.geometry = await page(`(()=>{const e=${list(b)},r=document.createRange();r.selectNodeContents(e);r.collapse(false);return {host:e.outerHTML.slice(0,130),rect:e.getBoundingClientRect().toJSON(),end:r.getBoundingClientRect().toJSON(),parent:e.parentElement.tagName};})()`);
    await drag(left, right);
    row.events = await page('window.regressionEvents');
    row.selection = await page(`({native:getSelection().toString(),held:CSS.highlights.get('markaloo-visual-drag')?[...CSS.highlights.get('markaloo-visual-drag')].map(r=>r.toString()).join(''):''})`);
    const middle = 'Bullet 007: inspect this entry before moving to the next block.';
    assert.equal(row.selection.held, `${a}\n${middle}\n${b}`);
    const before = await exact();
    await key('Delete'); await ready();
    const after = await exact();
    assert.equal(after, before.replace(`- ${a}\n- ${middle}\n- ${b}\n`, ''));
    assert.ok(after.includes('  - Nested observation'));
    row.after = after.split('\n').filter(line => /Bullet 00[56789]|Nested observation/.test(line)).slice(0, 8);
  });
  await check('lists-links-shift-selection', async row => {
    const a = 'Bullet 009: inspect this entry before moving to the next block.';
    const b = 'Bullet 010: inspect this entry before moving to the next block.';
    await page(`window.regressionKeys=[];viewer.addEventListener('keydown',e=>{if(e.key==='ArrowRight')setTimeout(()=>{const s=getSelection();window.regressionKeys.push({target:e.target.tagName,active:document.activeElement.tagName,prevented:e.defaultPrevented,a:s.anchorNode?.textContent?.slice(0,15),ao:s.anchorOffset,f:s.focusNode?.textContent?.slice(0,15),fo:s.focusOffset});},0);});`);
    await shiftSelect(list(a), 0, a.length + b.length + 1);
    row.keys = await page('window.regressionKeys.filter((e,i)=>i>55&&i<75)');
    row.selection = await page(`({native:getSelection().toString(),held:CSS.highlights.get('markaloo-visual-drag')?[...CSS.highlights.get('markaloo-visual-drag')].map(r=>r.toString()).join(''):''})`);
    assert.equal(row.selection.held, `${a}\n${b}`);
    const before = await exact();
    await key('Delete'); await ready();
    assert.equal(await exact(), before.replace(`- ${a}\n- ${b}\n`, ''));
  });
  await check('lists-links-shift-contraction', async row => {
    const a = 'Bullet 030: inspect this entry before moving to the next block.';
    await select(list(a), a.length);
    await key('ArrowRight', 8); await frame();
    await key('ArrowLeft', 8); await frame();
    await key('ArrowLeft', 8); await frame();
    row.selection = await page(`({native:getSelection().toString(),held:CSS.highlights.get('markaloo-visual-drag')?[...CSS.highlights.get('markaloo-visual-drag')].map(r=>r.toString()).join(''):'',active:document.activeElement?.textContent})`);
    assert.equal(row.selection.held, '');
    assert.equal(row.selection.native, '.');
    assert.equal(row.selection.active, a);
    await key('Delete'); await ready();
    assert.equal(await page(`${list(a.slice(0,-1))}?.textContent`), a.slice(0,-1));
  });
  await check('history-table-cycles', async row => {
    const cell = `viewer.querySelectorAll('table')[1].rows[3].cells[0]`;
    row.cycles = [];
    for (let i = 0; i < 6; i++) {
      const text = await page(`${cell}.textContent`);
      await select(cell, text.length);
      let at = Date.now(); await type('X'); await ready(); await frame(); const typed = Date.now() - at;
      at = Date.now(); if (i % 2) await click(action('undo')); else await key('Z', 2); await ready(); await frame(); const undo = Date.now() - at;
      assert.equal(await page(`${cell}.textContent`), text);
      at = Date.now(); if (i % 2) await click(action('redo')); else await key('Y', 2); await ready(); await frame(); const redo = Date.now() - at;
      assert.equal(await page(`${cell}.textContent`), text + 'X');
      at = Date.now(); await key('Backspace'); await ready(); await frame(); const deletion = Date.now() - at;
      const after = await page(`${cell}.textContent`);
      assert.equal(after, text);
      assert.ok(typed < 500 && undo < 500 && redo < 500 && deletion < 500, JSON.stringify({ typed, undo, redo, deletion }));
      row.cycles.push({ typed, undo, redo, deletion, after });
    }
    assert.ok(row.cycles.length === 6);
  });
  await check('advanced-locality', async row => {
    await click(action('advanced'));
    await wait('Advanced input', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
    await page(`window.qaAdvanced=[];window.visualAdvancedModes=[];window.qaHeading=viewer.querySelector('h1');window.qaObserver=new MutationObserver(entries=>{window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length})));});window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
    const items = [
      ['list', 'Bullet 020: inspect this entry before moving to the next block.'],
      ['table', 'Review row 005, field 02, review state pending'],
      ['mermaid', 'Intake check 00'],
      ['image', 'Markaloo logo'],
      ['seam', '## Lists and links'],
    ];
    row.items = [];
    for (const [kind, text] of items) {
      const source = await exact(), at = source.indexOf(text);
      if (at < 0) continue;
      const position = kind === 'seam' ? source.indexOf('\n\n', at) + 1 : at + (kind === 'mermaid' ? 3 : 1);
      await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${position},${position})`);
      await frame();
      await page('window.qaAdvanced=[]');
      const before = await page('({generation:renderGeneration,heading:viewer.querySelector("h1")===window.qaHeading,mutations:window.qaAdvanced.length})');
      const start = Date.now(); await type(kind === 'seam' ? '\nQ\n' : 'Q'); await ready(); await frame(); const elapsed = Date.now() - start;
      const after = await page('({generation:renderGeneration,heading:viewer.querySelector("h1")===window.qaHeading,mutations:window.qaAdvanced.length,roots:window.qaAdvanced.filter(e=>e.target==="viewer").length,rootNodes:window.qaAdvanced.filter(e=>e.target==="viewer").reduce((n,e)=>n+e.added+e.removed,0),modes:window.visualAdvancedModes.slice()})');
      row.items.push({ kind, elapsed, before, after });
      assert.equal(after.heading, true);
      assert.equal(after.generation - before.generation, 1);
      assert.ok(after.roots <= 1 && after.rootNodes <= 4, JSON.stringify({ kind, roots: after.roots, rootNodes: after.rootNodes }));
      assert.ok(elapsed < (kind === 'mermaid' ? 1500 : 500), JSON.stringify({ kind, elapsed }));
      if (kind === 'seam') assert.ok(after.modes.includes('seam-local'), JSON.stringify(after));
      await shot(`advanced-${kind}`);
      await key('Z', 2); await ready();
    }
    assert.equal(row.items.length, 5);
  });
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (rows.length && rows.some(row => row.status !== 'PASS')) process.exitCode = 1;
  if (socket) socket.close();
  child.kill();
});
