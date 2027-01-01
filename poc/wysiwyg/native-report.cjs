'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');
const { execFileSync } = require('node:child_process');

const q = JSON.stringify;
const out = process.env.NATIVE_REPORT_OUT;
const root = process.env.NATIVE_REPORT_FIXTURE;
const exe = process.env.NATIVE_REPORT_EXE;
const zoom = Number(process.env.NATIVE_REPORT_ZOOM || 140);
const port = Number(process.env.NATIVE_REPORT_PORT || 9242);
const app = process.env.NATIVE_REPORT_APP;
const suite = process.env.NATIVE_REPORT_SUITE || 'baseline';
const samples = Number(process.env.NATIVE_REPORT_SAMPLES || 1);
const sampleMode = process.env.NATIVE_REPORT_SAMPLE_MODE || 'single';
const revision = process.env.NATIVE_REPORT_REVISION || null;
const official = revision === '826f3dc006201a739a443961b3b1f8b8fb4f3c16';
const manifest = {
  'wysiwyg-stress.md': [526366, 'BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300'],
  'markaloo-file.png': [109363, '7D0F051CFFE8442F9270826282426E0FB4E882A31F17CD4F10F147CEE96BDD1D'],
  'markaloo-icon.png': [238151, 'DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989'],
  'markaloo-logo.png': [238151, 'DC9000006510AA46FD5DDDEB6EED1CF1103A6C188DB780131493E0C76823F989'],
};
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const rows = [], pending = new Map(), runtime = [];
let child, socket, id = 0, trial, trialId = 0, r7SetupFile;
let binary, rowOsCursor;

function write() {
  fs.writeFileSync(path.join(out, 'native-report.json'), JSON.stringify({ zoom, suite, revision, binary, rows, runtime }, null, 2));
}
function verify(directory) {
  return Object.fromEntries(Object.entries(manifest).map(([name, [size, hash]]) => {
    const file = path.join(directory, name), actual = fs.statSync(file).size, sha = digest(file);
    assert.equal(actual, size, name);
    assert.equal(sha, hash, name);
    return [name, { size: actual, sha }];
  }));
}
function copy(name, setup) {
  const destination = path.join(out, name);
  fs.mkdirSync(destination, { recursive: true });
  for (const file of Object.keys(manifest)) fs.copyFileSync(path.join(root, file), path.join(destination, file));
  if (setup) {
    const [size, sha] = manifest['wysiwyg-stress.md'];
    assert.equal(fs.statSync(path.join(destination, 'wysiwyg-stress.md')).size, size);
    assert.equal(digest(path.join(destination, 'wysiwyg-stress.md')), sha);
    fs.copyFileSync(setup, path.join(destination, 'wysiwyg-stress.md'));
    for (const [file, [bytes, hash]] of Object.entries(manifest).slice(1)) {
      assert.equal(fs.statSync(path.join(destination, file)).size, bytes);
      assert.equal(digest(path.join(destination, file)), hash);
    }
  } else verify(destination);
  return destination;
}
function command(method, params = {}) {
  const key = ++id;
  return new Promise((resolve, reject) => {
    pending.set(key, { resolve, reject });
    socket.send(JSON.stringify({ id: key, method, params }));
  });
}
async function page(expression) {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function wait(label, expression, timeout = 30000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    try { if (await page(expression)) return; } catch {}
    await delay(75);
  }
  throw new Error(`Timed out: ${label}`);
}
async function frames() {
  await page('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
}
async function mouse(type, p, buttons = 0, count = 1) {
  await command('Input.dispatchMouseEvent', { type, x: p.x, y: p.y,
    button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: count });
}
async function point(selector, offset = 0, scroll = true) {
  return page(`(()=>{const root=${selector};if(!root)throw Error('missing point target');if(${scroll})root.scrollIntoView({block:'center',behavior:'instant'});const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n,left=${offset};while(n=w.nextNode()){if(left<=n.length)break;left-=n.length;}if(!n){n=root;left=0;}const r=document.createRange();r.setStart(n,left);r.collapse(true);let b=r.getBoundingClientRect();if(${scroll}&&b.height&&(b.top<75||b.bottom>innerHeight-20)){const s=getViewerScroller(),box=s.getBoundingClientRect();s.scrollTop+=(b.top-(box.top+box.height/2))/s.currentCSSZoom;b=r.getBoundingClientRect();}if(!b.height)throw Error('point has no paint');return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};})()`);
}
async function target(selector) {
  return page(`(()=>{const e=document.querySelector(${q(selector)});if(!e)throw Error(${q(selector)});const r=e.getBoundingClientRect();if(!r.height)throw Error('hidden '+${q(selector)});const p={x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};const hit=document.elementFromPoint(p.x,p.y);if(!e.contains(hit))throw Error('covered '+${q(selector)}+' '+hit?.outerHTML.slice(0,150));return p;})()`);
}
async function click(selector) {
  const p = await target(selector);
  await mouse('mouseMoved', p);
  await mouse('mousePressed', p, 1);
  await mouse('mouseReleased', p);
  await frames();
}
async function clickPoint(p, count = 1) {
  await mouse('mouseMoved', p);
  await mouse('mousePressed', p, 1, count);
  await mouse('mouseReleased', p, 0, count);
  await frames();
}
async function selectText(selector, from = 0, to = null, backward = false, endMargin = 0) {
  const text = await page(`${selector}.textContent`);
  if (to == null) to = text.length;
  const a = await point(selector, from), b = await point(selector, to, false);
  if (to === text.length) b.x += endMargin;
  await page(`window.nativeDrag=[];window.nativeDragListener??=e=>{const s=getSelection(),p=Number.isFinite(e.clientX)?document.caretPositionFromPoint(e.clientX,e.clientY):null;window.nativeDrag.push({type:e.type,x:e.clientX,y:e.clientY,buttons:e.buttons,detail:e.detail,trusted:e.isTrusted,target:e.target.outerHTML?.slice(0,110),hit:p&&{node:p.offsetNode?.nodeName,text:p.offsetNode?.textContent?.slice(0,20),offset:p.offset,parent:p.offsetNode?.parentElement?.tagName},anchor:s.anchorNode?.textContent?.slice(0,20),ao:s.anchorOffset,focus:s.focusNode?.textContent?.slice(0,20),fo:s.focusOffset});};for(const type of ['mousedown','mousemove','mouseup','selectionchange','dragstart','pointermove']){window.addEventListener(type,window.nativeDragListener,true);window.addEventListener(type,window.nativeDragListener);}if(!window.nativePrototype){window.nativePrototype=true;for(const method of ['stopPropagation','stopImmediatePropagation','preventDefault']){const fn=Event.prototype[method];Event.prototype[method]=function(){if(this.type==='mousemove'&&this.buttons)window.nativeDrag.push({method,stack:new Error().stack});return fn.call(this);};}}`);
  if (backward) await drag(b, a); else await drag(a, b);
  await frames();
  return { a, b, events: await page('window.nativeDrag'), selected: await selection() };
}
async function drag(a, b) {
  await mouse('mouseMoved', a);
  await mouse('mousePressed', a, 1);
  await mouse('mouseMoved', { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }, 1);
  await frames();
  await mouse('mouseMoved', b, 1);
  await frames();
  await mouse('mouseReleased', b);
  await frames();
}
async function key(key, modifiers = 0) {
  const codes = { Enter: 13, Delete: 46, Backspace: 8, ArrowLeft: 37, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40, End: 35, Z: 90, Y: 89, A: 65, '.': 190, ' ': 32 };
  const names = { '.': 'Period', ' ': 'Space' };
  const punctuation = { '&': [55, 'Digit7', 8], '*': [56, 'Digit8', 8], ':': [186, 'Semicolon', 8],
    '/': [191, 'Slash', 0], '\\': [220, 'Backslash', 0], ';': [186, 'Semicolon', 0],
    ',': [188, 'Comma', 0], '-': [189, 'Minus', 0], '=': [187, 'Equal', 0], '!': [49, 'Digit1', 8] };
  if (punctuation[key]) {
    const [virtual, code, shift] = punctuation[key];
    codes[key] = virtual; names[key] = code; modifiers |= shift;
  }
  const code = codes[key] ?? key.toUpperCase().charCodeAt(0);
  const value = key.length === 1 ? key.toLowerCase() : key;
  const common = { key: value, code: names[key] ?? (key.length === 1 ? (/\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`) : key),
    windowsVirtualKeyCode: code, modifiers };
  await command('Input.dispatchKeyEvent', { type: 'keyDown', ...common, ...(key === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}) });
  if (key.length === 1 && !(modifiers & 3)) await command('Input.dispatchKeyEvent', { type: 'char', ...common, text: key, unmodifiedText: key });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
}
async function type(text) {
  for (const char of text) await key(char);
}
async function shot(name) {
  const data = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const png = Buffer.from(data.data, 'base64');
  fs.writeFileSync(path.join(out, `${name}.png`), png);
  return png;
}
async function shotClip(name, rect) {
  const x = Math.max(0, rect.left - 20), y = Math.max(0, rect.top - 20);
  const data = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
    clip: { x, y, width: rect.width + 40, height: rect.height + 40, scale: 6 } });
  const png = Buffer.from(data.data, 'base64');
  fs.writeFileSync(path.join(out, `${name}.png`), png);
  return png;
}
function pixels(png) {
  let width, height, type, offset = 8;
  const chunks = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset), kind = png.toString('ascii', offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (kind === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9]; }
    if (kind === 'IDAT') chunks.push(data);
    offset += 12 + length;
  }
  assert.ok(type === 2 || type === 6, `unsupported screenshot color ${type}`);
  const channels = type === 6 ? 4 : 3, stride = width * channels, raw = zlib.inflateSync(Buffer.concat(chunks));
  const rows = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], row = Buffer.alloc(stride), prior = rows[y - 1];
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0, b = prior?.[x] ?? 0, c = x >= channels ? prior?.[x - channels] ?? 0 : 0;
      let p = 0;
      if (filter === 1) p = a;
      if (filter === 2) p = b;
      if (filter === 3) p = Math.floor((a + b) / 2);
      if (filter === 4) {
        const estimate = a + b - c, pa = Math.abs(estimate - a), pb = Math.abs(estimate - b), pc = Math.abs(estimate - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[x] = raw[y * (stride + 1) + 1 + x] + p;
    }
    rows.push(row);
  }
  return { width, height, channels, rows };
}
async function painted(name, selector, targets = []) {
  const rects = await page(`(()=>{const read=e=>{const r=e.getClientRects?[...e.getClientRects()]:[e.getBoundingClientRect()];return r.map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}));};return ${targets.length ? `[${targets.join(',')}].map(read)` : `[read(${selector})]`};})()`);
  const flat = rects.flat();
  assert.ok(flat.some(rect => rect.width > 0 && rect.height > 0), `${name}: no painted geometry`);
  const image = pixels(await shot(name));
  const lines = rects.map(group => {
    let blue = 0;
    for (const rect of group) for (let y = Math.max(0, Math.ceil(rect.y)); y < Math.min(image.height, rect.y + rect.height); y++) {
      for (let x = Math.max(0, Math.ceil(rect.x)); x < Math.min(image.width, rect.x + rect.width); x++) {
        const offset = x * image.channels, row = image.rows[y];
        if (row[offset + 2] > row[offset] + 35 && row[offset + 2] > row[offset + 1] + 10 && row[offset + 2] > 100) blue++;
      }
    }
    return blue;
  });
  assert.ok(lines.every(blue => blue > 5), `${name}: screenshot lacks blue selection on each target ${JSON.stringify({ lines, rects })}`);
  return { lines, rects };
}
const control = name => `#wysiwyg-surface [data-action="${name}"]`;
const list = text => `[...viewer.querySelectorAll('li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent===${q(text)})`;
const paragraph = text => `[...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith(${q(text)}))`;
const cell = (row, column) => `viewer.querySelectorAll('table')[1].rows[${row}].cells[${column}]`;
const exact = () => page('window.CustomTabs.snapshotExactEditorContent()');
const selection = () => page(`(()=>{const s=getSelection(),r=s.rangeCount?s.getRangeAt(0):null;const h=CSS.highlights.get('markaloo-visual-drag');return {text:s.toString(),anchor:s.anchorNode?.nodeName,anchorOffset:s.anchorOffset,focus:s.focusNode?.nodeName,focusOffset:s.focusOffset,active:document.activeElement?.outerHTML.slice(0,180),held:h?[...h].map(r=>r.toString()).join(''):'',range:r?.toString(),status:document.querySelector('#wysiwyg-surface [role=status]')?.textContent??''};})()`);
const ready = () => wait('Visual settlement', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion');
async function advanced() {
  if (await page('advancedSequence===fileOpenSequence')) return;
  await click(control('advanced'));
  await wait('Advanced', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
}
async function visual() {
  if (await page('advancedSequence!==fileOpenSequence')) return;
  await click('#exitEditBtn');
  await wait('Visual', 'advancedSequence!==fileOpenSequence&&!!document.querySelector("#wysiwyg-surface")?.getClientRects().length');
  await ready();
}
async function rawCaret(at, settle = 800) {
  if (settle) await delay(settle);
  else await wait('Raw caret ready', 'markdownEditor.getClientRects().length&&editorScroll.matchesSource(window.CustomTabs.snapshotExactEditorContent())');
  const geometry = `(()=>{const e=markdownEditor,s=getComputedStyle(e),r=e.getBoundingClientRect(),m=document.createElement('div');m.style.cssText='position:absolute;left:-10000px;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;box-sizing:border-box;';for(const k of ['fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','tabSize','paddingTop','paddingBottom','paddingLeft','paddingRight'])m.style[k]=s[k];m.style.width=e.clientWidth+'px';m.append(document.createTextNode(e.value.slice(0,${at})));const marker=document.createElement('span');marker.textContent='\\u200b';m.append(marker);document.body.append(m);const offset=marker.getBoundingClientRect().top-m.getBoundingClientRect().top;const horizontal=marker.getBoundingClientRect().left-m.getBoundingClientRect().left;const line=parseFloat(s.lineHeight);e.scrollTop=Math.max(0,offset-(e.clientHeight/2));const top=r.top+(offset-e.scrollTop+line/2)*e.currentCSSZoom;const x=r.left+(horizontal+1)*e.currentCSSZoom;const p={x:Math.round(x),y:Math.round(top),offset,scroll:e.scrollTop,hit:document.elementFromPoint(Math.round(x),Math.round(top))?.id};m.remove();return p;})()`;
  let p = await page(geometry), attempts = 1;
  if (!settle) for (let i = 0; i < 60 && p.hit !== 'markdownEditor'; i++) {
    await frames(); p = await page(geometry); attempts++;
  }
  p.attempts = attempts;
  await clickPoint(p);
  const state = await page('({start:markdownEditor.selectionStart,end:markdownEditor.selectionEnd,active:document.activeElement.id})');
  assert.equal(state.active, 'markdownEditor', JSON.stringify({ p, state }));
  assert.equal(state.start, at, JSON.stringify({ p, state }));
  assert.equal(state.end, at, JSON.stringify({ p, state }));
  return { p, state };
}
async function caret(selector, offset) {
  const p = await point(selector, offset);
  await clickPoint(p);
}
async function shift(selector, from, count) {
  await caret(selector, from);
  for (let i = 0; i < count; i++) await key('ArrowRight', 8);
  await frames();
}
async function openTrial(setup) {
  trial = copy(`trial-${++trialId}`, setup);
  const file = path.join(trial, 'wysiwyg-stress.md');
  const instancePort = port + Number(process.env.NATIVE_REPORT_PORT_OFFSET || 0);
  if (process.env.NATIVE_REPORT_MATRIX === '1') {
    const warm = process.env.NATIVE_REPORT_SAMPLE_MODE === 'warm';
    if (warm && process.env.NATIVE_REPORT_SAMPLES && Number(process.env.NATIVE_REPORT_SAMPLES) < 2) throw new Error('warm matrix requires samples');
  }
  const args = ['--no-sandbox', '--force-device-scale-factor=1', `--remote-debugging-port=${instancePort}`,
    `--user-data-dir=${path.join(trial, 'profile')}`];
  if (app) args.push(app);
  args.push(file);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  if (app) env.MARKALOO_WYSIWYG_POC = '1';
  child = spawn(exe, args, { stdio: 'ignore', env });
  let entry;
  for (let i = 0; i < 150 && !entry; i++) {
    try { entry = (await (await fetch(`http://127.0.0.1:${instancePort}/json/list`)).json()).find(item => item.type === 'page'); } catch {}
    if (!entry) await delay(100);
  }
  assert.ok(entry, 'debugger page');
  socket = new WebSocket(entry.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data), p = pending.get(message.id);
    if (message.method === 'Runtime.exceptionThrown') runtime.push(message.params.exceptionDetails);
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') runtime.push(message.params.entry);
    if (p) { pending.delete(message.id); if (message.error) p.reject(new Error(message.error.message)); else p.resolve(message.result); }
  };
  await command('Page.enable'); await command('Runtime.enable'); await command('Log.enable');
  await wait('fixture', `currentFilePath===${q(file)}&&document.querySelector('#viewer h1')`);
  await wait('Visual runtime', '!!visualSurface&&!readingRenderCompletion');
  if (!await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length')) await click('#openEditorBtn');
  await wait('Visual owner', '!!document.querySelector("#wysiwyg-surface")?.getClientRects().length');
  if (zoom !== 100) {
    await click('#menuBtn');
    await click('#viewBtn');
    const displayed = () => page('document.querySelector("#zoomReset")?.textContent.trim()');
    while ((await displayed()) !== `${zoom}%`) {
      const before = await displayed();
      await click('#zoomIn');
      const after = await displayed();
      assert.notEqual(after, before, 'app zoom did not change');
    }
    await click('#menuBtn');
  }
  assert.equal(await page('zoomLevel'), zoom, 'application zoom');
  assert.equal(await page('window.devicePixelRatio'), 1, 'Electron scale must be 1');
  await ready();
}
async function closeTrial() {
  if (socket) { socket.close(); socket = null; }
  if (child) { child.kill(); child = null; }
  await delay(600);
}
function caseFilter() {
  return (process.env.NATIVE_REPORT_CASE || '').split(',').filter(Boolean);
}
async function check(name, operation) {
  if (caseFilter().length && !caseFilter().includes(name)) return;
  const setup = name.startsWith('matrix-r7-') && r7SetupFile ? r7SetupFile :
    name.startsWith('history-modified') || name.startsWith('human-r11-modified') || name.startsWith('os-r11-modified') ? process.env.NATIVE_REPORT_MODIFIED : null;
  if (name.startsWith('history-modified') || name.startsWith('human-r11-modified') || name.startsWith('os-r11-modified')) {
    if (!setup) {
      if (caseFilter().includes(name)) {
        rows.push({ name, zoom, status: 'FAIL', error: 'set NATIVE_REPORT_MODIFIED to the exact user-modified fixture' });
        write();
      }
      return;
    }
    assert.equal(fs.statSync(setup).size, 526386);
    assert.equal(digest(setup), '94AF357AB9FB0F5736FC4C52344160A48FE7CF7D8170A1CF864124F307D8164E');
  }
  if (sampleMode === 'cold' && samples > 1) {
    for (let i = 1; i <= samples; i++) {
      const row = { name, zoom, sample: i, population: 'cold', status: 'FAIL' };
      rows.push(row);
      try { await openTrial(setup); await shot(`${name}-${zoom}-cold-${i}-before`); await operation(row); row.status = row.baseline ? 'BASELINE' : row.failure ? 'FAIL' : row.unverified ? 'UNVERIFIED' : 'PASS'; }
      catch (error) { row.error = error.stack; }
      console.log(`${row.status} ${name} ${zoom} cold-${i}${row.error ? '\n' + row.error : ''}`);
      try { await shot(`${name}-${zoom}-cold-${i}-after`); } catch {}
      write(); await closeTrial();
    }
    return;
  }
  const row = { name, zoom, status: 'FAIL', ...(samples > 1 ? { population: 'warm', samples } : {}) };
  rows.push(row);
  try {
    await openTrial(setup);
    await shot(`${name}-${zoom}-before`);
    if (samples > 1) {
      row.samples = [];
      if (sampleMode === 'warm' && name === 'raw-table-latency') {
        await advanced(); await delay(800); await visual(); await frames();
      }
      if (sampleMode === 'warm' && (name.startsWith('list-latency-') || name.startsWith('paragraph-latency-') ||
          name.startsWith('matrix-r7-') && name !== 'matrix-r7-chain')) {
        await operation({ name, zoom, sample: 0, status: 'PRIME' });
        const baseline = fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8');
        for (let attempt = 0; attempt < 15 && await exact() !== baseline; attempt++) {
          await key('Z', 2); await ready();
        }
        assert.equal(await exact(), baseline, 'warm prime baseline');
      }
      for (let i = 1; i <= samples; i++) {
        const sample = { name, zoom, sample: i, status: 'FAIL' };
        try {
          if (i > 1 && (name.startsWith('list-latency-') || name.startsWith('paragraph-latency-') ||
              name.startsWith('matrix-r7-') && name !== 'matrix-r7-chain')) {
            const baseline = fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8');
            for (let attempt = 0; attempt < 15 && await exact() !== baseline; attempt++) {
              await key('Z', 2); await ready();
            }
            assert.equal(await exact(), baseline, 'warm sample baseline');
          }
          await operation(sample); sample.status = sample.baseline ? 'BASELINE' : sample.failure ? 'FAIL' : sample.unverified ? 'UNVERIFIED' : 'PASS';
        } catch (error) { sample.error = error.stack; }
        row.samples.push(sample);
        console.log(`${sample.status} ${name} ${zoom} warm-${i}${sample.error ? '\n' + sample.error : ''}`);
        try { await shot(`${name}-${zoom}-warm-${i}-after`); } catch {}
        write();
        if (i < samples && sample.status === 'PASS') {
          await key('Z', 2); await ready();
        }
      }
      assert.ok(row.samples.every(sample => sample.status === 'PASS' || sample.status === 'BASELINE' || sample.status === 'UNVERIFIED'), 'warm samples failed');
      row.baseline = row.samples.every(sample => sample.baseline);
      row.unverified = row.samples.some(sample => sample.unverified);
      row.failure = row.samples.some(sample => sample.failure);
    } else await operation(row);
    row.status = row.baseline ? 'BASELINE' : row.failure ? 'FAIL' : row.unverified ? 'UNVERIFIED' : 'PASS';
  } catch (error) { row.error = error.stack; }
  console.log(`${row.status} ${name} ${zoom}${row.error ? '\n' + row.error : ''}`);
  try { await shot(`${name}-${zoom}-after`); } catch {}
  write();
  if (name.startsWith('human-') || name.startsWith('os-')) try { nativePacing('stop'); } catch {}
  await closeTrial();
}
function statistics(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return { n: sorted.length, p50: sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95: sorted[Math.max(0, Math.ceil(sorted.length * .95) - 1)] };
}
function assertSplice(actual, expected, label) {
  if (actual === expected) return;
  let start = 0;
  while (start < actual.length && start < expected.length && actual[start] === expected[start]) start++;
  let end = 0;
  while (end < actual.length - start && end < expected.length - start &&
    actual[actual.length - end - 1] === expected[expected.length - end - 1]) end++;
  assert.equal(actual.slice(start, actual.length - end), expected.slice(start, expected.length - end),
    `${label} at ${start}: ${JSON.stringify({ actual: actual.slice(Math.max(0, start - 30), start + 65),
      expected: expected.slice(Math.max(0, start - 30), start + 65) })}`);
}
async function nativeActionTiming(keyName, operation, selector, kind, expected = 'true') {
  await page(`(()=>{const target=${selector},owner=${q(kind)}==='list'?target.closest('ul,ol'):${q(kind)}==='list-text'?target.closest('li')??target:target;const wrapper=owner?.parentElement;const block=visualRendered?.blocks.find(b=>b.body===target||b.body.contains(target));window.qaActionTiming={trigger:null,mutation:null,raf:null,keyRaf:null,roots:0,generation:renderGeneration,target:target.tagName,owner:owner?.tagName,wrapper:wrapper?.tagName,block:block?.type,mutations:[]};window.qaActionObserver?.disconnect();window.qaActionListener?.abort();window.qaActionListener=new AbortController();const owns=e=>{if(!target||!owner)return false;if(e.target===target||target.contains(e.target)||e.target===owner||owner.contains(e.target))return true;if(${q(kind)}==='list'&&block?.body&&(e.target===block.body||block.body.contains(e.target)))return true;if(${q(kind)}!=='list-text'&&e.target===wrapper&&e.type==='childList')return [...e.addedNodes,...e.removedNodes].some(n=>n===target||n===owner||n.nodeType===Node.ELEMENT_NODE&&n.matches(${q(kind)}==='list'?'ul,ol':${q(kind)}==='paragraph'?'p':'pre,svg'));return false;};window.qaActionObserver=new MutationObserver(entries=>{const t=window.qaActionTiming;if(t.trigger===null)return;for(const e of entries){t.mutations.push({target:e.target.tagName||e.target.nodeName,parent:e.target.parentElement?.tagName,added:[...e.addedNodes??[]].map(n=>n.tagName||n.nodeName),removed:[...e.removedNodes??[]].map(n=>n.tagName||n.nodeName),owned:owns(e)});if(e.target===viewer)t.roots++;if(t.mutation===null&&owns(e)&&(${expected})&&(e.type==='characterData'||e.type==='childList')&&(e.addedNodes?.length||e.removedNodes?.length||e.type==='characterData')){t.mutation=performance.now();t.mutated=e.target.tagName||e.target.nodeName;requestAnimationFrame(()=>{if(t.raf===null)t.raf=performance.now();});}}});window.qaActionObserver.observe(viewer,{childList:true,characterData:true,subtree:true});document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key.toLowerCase()===${q(keyName.toLowerCase())}){window.qaActionTiming.trigger=performance.now();requestAnimationFrame(()=>{if(window.qaActionTiming.keyRaf===null)window.qaActionTiming.keyRaf=performance.now();});}},{capture:true,signal:window.qaActionListener.signal});})()`);
  await operation(); await ready(); await frames();
  const state = await page('({trigger:window.qaActionTiming.trigger,mutation:window.qaActionTiming.mutation,raf:window.qaActionTiming.raf,keyRaf:window.qaActionTiming.keyRaf,roots:window.qaActionTiming.roots,generation:renderGeneration-window.qaActionTiming.generation,target:window.qaActionTiming.target,owner:window.qaActionTiming.owner,block:window.qaActionTiming.block,mutated:window.qaActionTiming.mutated,mutations:window.qaActionTiming.mutations})');
  assert.ok(Number.isFinite(state.trigger) && Number.isFinite(state.mutation) && Number.isFinite(state.raf), JSON.stringify(state));
  return { response: Math.round((state.mutation - state.trigger) * 10) / 10,
    raf: Math.round((state.raf - state.mutation) * 10) / 10,
    keyRaf: Math.round((state.keyRaf - state.trigger) * 10) / 10,
    roots: state.roots, generation: state.generation, target: state.target, owner: state.owner, mutated: state.mutated };
}
async function mermaidLabelFit(at, text) {
  return page(`(()=>{const pre=visualRendered.blocks.find(b=>b.type==='mermaid'&&b.from<=${at}&&${at}<=b.to)?.body,svg=pre?.querySelector('svg'),node=[...svg?.querySelectorAll('g.node')??[]].find(n=>n.id.includes('-n0-')),label=node?.querySelector('.nodeLabel')||node?.querySelector('text'),foreign=label?.closest('foreignObject'),box=node?.querySelector('rect');if(!label||!foreign||!box)return {found:false};const range=document.createRange();range.selectNodeContents(label);const viewport=foreign.getBoundingClientRect(),nodeBounds=box.getBoundingClientRect();const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);return {found:true,text:label.textContent,svg:!!svg,viewport:{left:viewport.left,right:viewport.right,width:viewport.width},node:{left:nodeBounds.left,right:nodeBounds.right,top:nodeBounds.top,bottom:nodeBounds.bottom,width:nodeBounds.width,height:nodeBounds.height},rects:rects.map(r=>({left:r.left,right:r.right,width:r.width})),fits:rects.length>0&&rects.every(r=>r.left>=viewport.left-1&&r.right<=viewport.right+1),nodeFits:rects.length>0&&rects.every(r=>r.left>=nodeBounds.left-1&&r.right<=nodeBounds.right+1),centered:Math.abs((viewport.left+viewport.right)/2-(nodeBounds.left+nodeBounds.right)/2)<=1,expected:${q(text)}};})()`);
}
async function timingCase(name, setup, action) {
  await check(name, async row => {
    if (sampleMode === 'warm' && row.sample > 1) {
      const source = await exact();
      if (source !== fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8')) {
        for (let i = 0; i < 15 && await page('!document.querySelector("#wysiwyg-surface [data-action=undo]")?.disabled'); i++) {
          await key('Z', 2); await ready();
          if (await exact() === fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8')) break;
        }
      }
    }
    await setup();
    if (name.startsWith('matrix-r7-')) {
      await page('window.qaR7=[];window.qaR7Events=[];window.qaR7Generation=renderGeneration;window.qaR7Observer?.disconnect();window.qaR7Observer=new MutationObserver(entries=>{for(const e of entries)if(e.type==="childList"&&viewer.contains(e.target)||e.type==="childList"&&e.target===viewer||e.type==="characterData"&&viewer.contains(e.target)||e.type==="attributes")window.qaR7Events.push({kind:"mutation",t:performance.now(),target:e.target.id||e.target.tagName||e.target.nodeName,root:e.target===viewer,added:e.addedNodes?.length??0,removed:e.removedNodes?.length??0});window.qaR7.push(...entries.filter(e=>e.type==="childList"&&e.target===viewer));});window.qaR7Observer.observe(viewer,{childList:true,subtree:true,characterData:true});window.qaR7Observer.observe(document.querySelector("#wysiwyg-surface [role=status]"),{attributes:true,attributeFilter:["data-validation"]});window.qaR7Listener?.abort();window.qaR7Listener=new AbortController();for(const type of ["pointerdown","click","keydown"])document.addEventListener(type,e=>{if(e.target.closest?.("[data-action]")||e.target.closest?.("[contenteditable=true]")){window.qaR7Events.push({kind:type,t:performance.now(),action:e.target.closest?.("[data-action]")?.dataset.action,key:e.key});if(type==="click"||type==="keydown")requestAnimationFrame(()=>window.qaR7Events.push({kind:"raf",t:performance.now()}));}},{capture:true,signal:window.qaR7Listener.signal});');
    }
    const at = Date.now(); await action(row); await ready(); await frames();
    row.ms = Date.now() - at;
    if (name.startsWith('matrix-r7-')) {
      row.events = await page('({origin:performance.timeOrigin,events:window.qaR7Events})');
      row.dispatch = at;
      const trigger = row.events.events.find(event => name === 'matrix-r7-enter' ? event.kind === 'keydown' && event.key === 'Enter' :
        name === 'matrix-r7-key' ? event.kind === 'keydown' && event.key === 'q' : event.kind === 'click');
      const mutation = row.events.events.find(event => event.kind === 'mutation' && trigger && event.t >= trigger.t && event.target !== 'SPAN' &&
        (event.added || event.removed || event.target === '#text'));
      const raf = row.events.events.find(event => event.kind === 'raf' && trigger && event.t >= trigger.t);
      if (trigger && mutation) row.responseMs = Math.round((mutation.t - trigger.t) * 10) / 10;
      if (trigger && raf) row.rafMs = Math.round((raf.t - trigger.t) * 10) / 10;
      row.validation = await page('document.querySelector("#wysiwyg-surface [role=status]")?.dataset.validation');
      row.roots = await page('window.qaR7.length');
      row.generationDelta = await page('renderGeneration-window.qaR7Generation');
      assert.equal(row.validation, 'local');
      assert.equal(row.roots, 0);
      assert.equal(row.generationDelta, 0);
      assert.ok(Number.isFinite(row.responseMs), JSON.stringify(row.events));
    }
    assert.ok(row.ms < 1000, `${name}: ${row.ms}`);
  });
}
const r7Text = ['QA140 left', 'QA140 middle', 'QA140 right'];
async function r7Setup() {
  await advanced();
  const source = await exact(), at = source.indexOf('\n\n', source.indexOf('Passage 054, checkpoint 01')) + 1;
  assert.ok(at > 0);
  await rawCaret(at); await key('Enter'); await type(r7Text[0]); await key('Enter'); await ready(); await visual();
  await selectText(paragraph(r7Text[0])); await click(control('bullet')); await ready();
  await caret(list(r7Text[0]), r7Text[0].length); await key('Enter'); await ready();
  await type(r7Text[1]); await key('Enter'); await ready(); await type(r7Text[2]); await ready();
  const after = await exact();
  assert.ok(after.includes(`- ${r7Text[0]}\n- ${r7Text[1]}\n- ${r7Text[2]}`), after.slice(at, at + 120));
  return after;
}
async function ensureR7Setup() {
  if (r7SetupFile) return;
  await openTrial();
  await r7Setup();
  await click(control('save')); await ready();
  const saved = fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8');
  assert.equal(saved, await exact());
  assert.notEqual(digest(path.join(trial, 'wysiwyg-stress.md')), manifest['wysiwyg-stress.md'][1]);
  r7SetupFile = path.join(out, 'r7-setup.md');
  fs.copyFileSync(path.join(trial, 'wysiwyg-stress.md'), r7SetupFile);
  fs.writeFileSync(path.join(out, 'r7-setup.json'), JSON.stringify({ sha256: digest(r7SetupFile),
    bytes: fs.statSync(r7SetupFile).size, source: saved.slice(saved.indexOf(r7Text[0]) - 10, saved.indexOf(r7Text[2]) + r7Text[2].length + 10) }, null, 2));
  await closeTrial();
}
async function r7Middle() {
  await caret(list(r7Text[1]), 3);
  assert.equal(await page('document.activeElement?.textContent'), r7Text[1]);
}
async function r7Off() {
  await click(control('bullet')); await ready();
  assert.equal(await page(`document.querySelector(${q(control('bullet'))}).ariaPressed`), 'false');
  assert.equal(await page(`document.querySelector(${q(control('ordered'))}).ariaPressed`), 'false');
  assert.match(await exact(), /(?:^|\n)QA140 middle(?:\n|$)/);
}
async function r7On() {
  await click(control('ordered')); await ready();
  assert.equal(await page(`document.querySelector(${q(control('ordered'))}).ariaPressed`), 'true');
  assert.match(await exact(), /(?:^|\n)1\. QA140 middle(?:\n|$)/);
}
async function r7Enter() {
  await key('End'); await key('Enter'); await ready();
  assert.equal(await page('document.activeElement?.textContent'), '');
  const source = await exact();
  assert.match(source.slice(source.indexOf(r7Text[1]), source.indexOf(r7Text[2])), /(?:^|\n)2\.(?: |\n|$)/);
}
async function r7Key() {
  await type('Q'); await ready();
  assert.equal(await page('document.activeElement?.textContent'), 'Q');
  const source = await exact();
  assert.match(source.slice(source.indexOf(r7Text[1]), source.indexOf(r7Text[2])), /(?:^|\n)2\. Q(?:\n|$)/);
}
async function r7Neighbors(row) {
  row.neighbors = await page(`(()=>{const s=window.CustomTabs.snapshotExactEditorContent();return [${r7Text.map(q).join(',')}].map(t=>({text:t,line:s.split('\\n').find(l=>l.includes(t))}));})()`);
  assert.equal(row.neighbors[0].line, '- QA140 left');
  assert.equal(row.neighbors[2].line, '- QA140 right');
}
async function r3Setup() {
  const selector = cell(2, 0); await selectText(selector); await click(control('bullet')); await ready();
  const item = `${selector}.querySelector('li')`; await caret(item, await page(`${item}.textContent.length`));
  await key('Enter'); await ready(); await type('Second'); await ready(); await key('Enter'); await ready();
  assert.equal(await page(`${selector}.querySelectorAll('li').length`), 3);
  await click(control('bullet')); await ready();
  assert.equal(await page(`${selector}.querySelectorAll('li').length`), 2);
  assert.equal(await page(`${selector}.lastElementChild.tagName`), 'BR');
}
async function r3Click(below) {
  const selector = cell(2, 0);
  const point = await page(`(()=>{const e=${selector},u=e.querySelector('ul'),l=u.querySelector('li:last-child'),r=l.getBoundingClientRect(),c=e.getBoundingClientRect(),s=getComputedStyle(e),line=parseFloat(s.lineHeight);return {x:Math.round(r.left+2),y:Math.round(r.bottom+line*(.5+Number(${below}))),bottom:r.bottom,cell:c.toJSON(),line,hit:document.elementFromPoint(Math.round(r.left+2),Math.round(r.bottom+line*(.5+Number(${below}))))?.outerHTML.slice(0,150)};})()`);
  assert.ok(point.y < point.cell.bottom, JSON.stringify(point));
  await clickPoint(point);
  const state = await selection();
  assert.equal(state.status, '');
  assert.ok(state.active?.includes('<td'), JSON.stringify(state));
  assert.equal(state.anchor, 'TD');
  assert.equal(state.anchorOffset, 2);
  return { point, state, below };
}
async function nativeMixedTable(row, direction, keyName) {
  const selector = cell(1, 0);
  const original = await exact();
  const old = 'Duplicate row 001, field 01, review state pending';
  const at = original.lastIndexOf(old);
  assert.ok(at >= 0);
  const replacement = 'Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega';
  await advanced();
  await rawCaret(at);
  await page(`markdownEditor.setSelectionRange(${at},${at + old.length})`);
  // The fixture-only splice is not an observed user action; drag and deletion below are trusted.
  await command('Input.insertText', { text: replacement });
  await ready();
  await visual();
  const before = await exact();
  assert.equal(before, original.slice(0, at) + replacement + original.slice(at + old.length));
  assert.equal(await page(`${selector}.querySelectorAll('li').length`), 2);
  let dragResult;
  if (direction === 'shift') {
    await caret(selector, 0);
    const length = await page(`${selector}.textContent.length`);
    for (let index = 0; index < length + 12; index++) {
      await key('ArrowRight', 8);
      if ((await selection()).text.includes('Omega')) break;
    }
    dragResult = { selected: await selection(), mode: 'trusted Shift+ArrowRight' };
  } else {
    dragResult = await selectText(selector, 0, await page(`${selector}.textContent.length`), direction === 'backward', 20);
    assert.ok(dragResult.events.some(event => event.type === 'mousedown' && event.trusted));
    assert.ok(dragResult.events.some(event => event.type === 'mousemove' && event.buttons === 1 && event.trusted));
    assert.ok(dragResult.events.some(event => event.type === 'mouseup' && event.trusted));
  }
  row.drag = dragResult;
  assert.match(dragResult.selected.text, /Alpha/);
  assert.match(dragResult.selected.text, /Beta/);
  assert.match(dragResult.selected.text, /Gamma/);
  assert.match(dragResult.selected.text, /Omega/);
  row.paint = await painted(`mixed-table-${direction}-${keyName}-${zoom}`, 'getSelection().getRangeAt(0)',
    [`${selector}.querySelector('li:first-child')`, `${selector}.querySelector('li:last-child')`]);
  const start = Date.now();
  await key(keyName); await ready(); await frames();
  row.ms = Date.now() - start;
  const empty = before.replace(replacement, '');
  assert.equal(await exact(), empty);
  assert.equal(await page(`${selector}.textContent`), '');
  await type('Q'); await ready();
  row.edit = await exact();
  assertSplice(row.edit, empty.slice(0, at + 1) + 'Q' + empty.slice(at + 1), 'table Q');
  await key('Z', 2); await ready();
  assert.equal(await exact(), empty);
  await key('Z', 2); await ready();
  assert.equal(await exact(), before);
  await key('Y', 2); await ready();
  assert.equal(await exact(), empty);
  await key('Y', 2); await ready();
  assert.equal(await exact(), row.edit);
}
async function nativeMixedSave(row) {
  const selector = cell(1, 0), original = await exact();
  const old = 'Duplicate row 001, field 01, review state pending';
  const at = original.lastIndexOf(old);
  const replacement = 'Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega';
  assert.ok(at >= 0);
  await advanced(); await rawCaret(at);
  await page(`markdownEditor.setSelectionRange(${at},${at + old.length})`);
  await command('Input.insertText', { text: replacement });
  await ready(); await visual();
  const before = await exact();
  assertSplice(before, original.slice(0, at) + replacement + original.slice(at + old.length), 'Save setup');
  await selectText(selector, 0, await page(`${selector}.textContent.length`), false, 20);
  assert.match((await selection()).text, /Omega/);
  await key('Delete'); await ready();
  const empty = before.replace(replacement, '');
  assertSplice(await exact(), empty, 'Save deletion');
  await click(control('save')); await ready();
  for (let attempt = 0; attempt < 100 && fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8') !== empty; attempt++) await delay(50);
  const disk = fs.readFileSync(path.join(trial, 'wysiwyg-stress.md'), 'utf8');
  assertSplice(disk, empty, 'saved mixed cell');
  const saved = path.join(out, 'mixed-table-saved.md');
  fs.copyFileSync(path.join(trial, 'wysiwyg-stress.md'), saved);
  row.saved = { bytes: fs.statSync(saved).size, hash: digest(saved) };
  await closeTrial();
  await openTrial(saved);
  assertSplice(await exact(), empty, 'reopened mixed cell');
  assert.equal(await page(`${selector}.textContent`), '');
  assert.equal(await page(`${cell(1, 1)}.textContent`), 'Duplicate row 001, field 02, review state pending');
}
async function nativeCodeHistory(row) {
  const text = 'QA history standalone';
  await advanced();
  const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
  await rawCaret(at);
  await command('Input.insertText', { text: text + '\n\n' });
  await ready(); await visual();
  await caret(paragraph(text), 4);
  const before = await exact();
  assertSplice(before, original.slice(0, at) + text + '\n\n' + original.slice(at), 'code history setup');
  row.initialHistory = await page('({undo:undoHistory.length,redo:redoHistory.length})');
  // File-open/initial editor state is not an empty-stack trial; explicitly reset it before the boundary control.
  await page('historyClear()');
  assert.equal(await page('document.querySelector("#undoButton").disabled'), true);
  assert.equal(await page('document.querySelector("#redoButton").disabled'), true);
  await click(control('undo')); await click(control('redo'));
  assert.equal(await exact(), before);
  await click(control('code'));
  await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
  await click('#wysiwyg-surface dialog button[type=submit]');
  await ready();
  const after = await exact();
  assertSplice(after, before.replace(text, '```\n' + text + '\n```'), 'generic history');
  row.before = before.slice(before.indexOf('Passage 054'), before.indexOf('Passage 054') + 140);
  row.after = after.slice(after.indexOf('Passage 054') - 20, after.indexOf('Passage 054') + 150);
  const times = [];
  for (const [name, operation, expected] of [
    ['toolbar-undo', () => click(control('undo')), before],
    ['toolbar-redo', () => click(control('redo')), after],
    ['keyboard-undo', () => key('Z', 2), before],
    ['keyboard-redo', () => key('Y', 2), after],
    ['keyboard-undo-again', () => key('Z', 2), before],
    ['keyboard-redo-again', () => key('Y', 2), after],
    ['keyboard-undo-final', () => key('Z', 2), before],
  ]) {
    const start = Date.now();
    await operation(); await ready(); await frames();
    const ms = Date.now() - start;
    times.push({ name, ms, exact: await exact() === expected });
    assert.equal(await exact(), expected, name);
    assert.ok(ms < 500, `${name}: ${ms}`);
  }
  assert.equal(await page('document.querySelector("#redoButton").disabled'), false);
  row.newCaret = await selection();
  await type('Q'); await ready();
  assert.equal(await page('document.querySelector("#redoButton").disabled'), true);
  assert.ok(Number.isInteger(row.newCaret.anchorOffset) && row.newCaret.anchorOffset >= 0 &&
    row.newCaret.anchorOffset <= text.length);
  const typedAt = at + row.newCaret.anchorOffset;
  assertSplice(await exact(), before.slice(0, typedAt) + 'Q' + before.slice(typedAt), 'new edit clears redo');
  row.times = times;
}
async function nativeListLatency(row, variant) {
  const text = 'Bullet 008: inspect this entry before moving to the next block.';
  const selector = list(text);
  if (variant === 'new') {
    await caret(selector, text.length); await key('End');
    const before = await exact();
    const start = Date.now(); const enterTiming = await nativeActionTiming('Enter', () => key('Enter'), selector, 'list',
      `document.activeElement?.closest('li')&&document.activeElement.textContent===''`);
    row.enter = Date.now() - start;
    row.enterEvent = enterTiming.response; row.enterRaf = enterTiming.raf; row.enterRoots = enterTiming.roots;
    const empty = await exact();
    row.empty = empty.slice(empty.indexOf(text), empty.indexOf(text) + text.length + 35);
    const at = before.indexOf('\n- Bullet 009');
    assert.ok(at >= 0);
    assertSplice(empty, before.slice(0, at) + '\n-' + before.slice(at), 'list Enter');
    const keyStart = Date.now(); const firstTiming = await nativeActionTiming('Q', () => type('Q'), 'document.activeElement', 'list-text',
      `document.activeElement?.textContent==='Q'`);
    row.first = Date.now() - keyStart;
    row.firstEvent = firstTiming.response; row.firstRaf = firstTiming.raf; row.firstRoots = firstTiming.roots;
    assertSplice(await exact(), empty.slice(0, at + 2) + ' Q' + empty.slice(at + 2), 'list Q');
    assert.ok(row.enter < 1000 && row.first < 1000);
    return;
  }
  await caret(selector, 1); await key('End', 8); await key('Delete'); await ready();
  const one = await exact();
  assert.ok(one.includes('- B\n'));
  const start = Date.now(); const lastTiming = await nativeActionTiming('Backspace', () => key('Backspace'), 'document.activeElement', 'list-text',
    `document.activeElement?.closest('li')&&document.activeElement.textContent===''`);
  row.last = Date.now() - start;
  row.lastEvent = lastTiming.response; row.lastRaf = lastTiming.raf; row.lastRoots = lastTiming.roots;
  const empty = await exact();
  assert.equal(empty, one.replace('- B\n', '- \n'));
  const keyStart = Date.now(); const firstTiming = await nativeActionTiming('Q', () => type('Q'), 'document.activeElement', 'list-text',
    `document.activeElement?.textContent==='Q'`);
  row.first = Date.now() - keyStart;
  row.firstEvent = firstTiming.response; row.firstRaf = firstTiming.raf; row.firstRoots = firstTiming.roots;
  assert.equal(await exact(), empty.replace('- \n', '- Q\n'));
  assert.ok(row.last < 1000 && row.first < 1000);
  await key('Z', 2); await ready(); assert.equal(await exact(), empty);
  await key('Y', 2); await ready(); assert.equal(await exact(), empty.replace('- \n', '- Q\n'));
}
async function nativeParagraphLatency(row, variant) {
  const selector = paragraph('Passage 054, checkpoint 01');
  const text = await page(`${selector}.textContent`);
  const before = await exact(), start = before.indexOf(text);
  const offset = variant === 'end' ? text.length : 8;
  assert.ok(start >= 0);
  await caret(selector, variant === 'end' ? offset - 1 : offset);
  if (variant === 'end') await key('ArrowRight');
  row.caret = await selection();
  const enter = Date.now(); const enterTiming = await nativeActionTiming('Enter', () => key('Enter'), selector, 'paragraph',
    variant === 'end' ? `document.activeElement?.textContent===''` :
      `document.activeElement?.textContent.startsWith('054, checkpoint')`);
  row.enter = Date.now() - enter;
  row.enterEvent = enterTiming.response; row.enterRaf = enterTiming.raf; row.enterRoots = enterTiming.roots;
  const split = await exact();
  row.split = split.slice(start + offset - 15, start + offset + 20);
  const expected = variant === 'end' ? before : before.slice(0, start + offset - 1) + '&#32;\n\n' + before.slice(start + offset);
  assertSplice(split, expected, 'paragraph Enter');
  const first = Date.now(); const firstTiming = await nativeActionTiming('Q', () => type('Q'), 'document.activeElement', 'paragraph',
    `document.activeElement?.textContent.startsWith('Q')`);
  row.first = Date.now() - first;
  row.firstEvent = firstTiming.response; row.firstRaf = firstTiming.raf; row.firstRoots = firstTiming.roots;
  const typed = await exact();
  const insert = variant === 'end' ? start + offset : split.indexOf('\n\n', start + offset - 1) + 2;
  const addition = variant === 'end' ? '\n\nQ' : 'Q';
  assertSplice(typed, split.slice(0, insert) + addition + split.slice(insert), 'paragraph Q');
  assert.ok(row.enter < 1000 && row.first < 1000);
  await key('Z', 2); await ready(); assert.equal(await exact(), split);
  await key('Y', 2); await ready(); assert.equal(await exact(), typed);
}
async function nativeEmptyNumbered(row) {
  const selector = cell(1, 0);
  await selectText(selector); await key('Delete'); await ready();
  const before = await exact();
  const p = await page(`(()=>{const e=${selector},r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
  await clickPoint(p);
  await click(control('ordered')); await ready();
  row.created = await page(`${selector}.outerHTML`);
  assert.match(row.created, /<ol><li><br><\/li><\/ol>/);
  const created = await exact();
  assertSplice(created.replace('<ol><li><br></li></ol>', ''), before, 'empty Numbered source');
  await type('Q'); await ready();
  row.typed = await page(`${selector}.outerHTML`);
  assert.match(row.typed, /<li>Q<\/li>/);
  const after = await exact();
  assertSplice(after.replace('<ol><li>Q</li></ol>', ''), before, 'typed Numbered source');
  await key('Z', 2); await ready();
  assertSplice(await exact(), created, 'empty Numbered typing Undo');
  await key('Z', 2); await ready();
  assert.equal(await exact(), before);
  await key('Y', 2); await ready();
  assertSplice(await exact(), created, 'empty Numbered Redo');
  await key('Y', 2); await ready();
  assertSplice(await exact(), after, 'empty Numbered typing Redo');
}
async function nativeStandaloneCode(row) {
  const text = 'QA standalone code history';
  await advanced();
  const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
  assert.ok(at >= 0);
  await rawCaret(at);
  // Setup-only splice: the toolbar action and history inputs below are native.
  await command('Input.insertText', { text: text + '\n\n' });
  await ready(); await visual();
  const before = await exact();
  assertSplice(before, original.slice(0, at) + text + '\n\n' + original.slice(at), 'code setup');
  await caret(paragraph(text), 4);
  const start = Date.now(); await click(control('code'));
  await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
  await click('#wysiwyg-surface dialog button[type=submit]'); await ready(); await frames();
  row.apply = Date.now() - start;
  const after = await exact();
  row.source = after.slice(at - 10, at + 95);
  assertSplice(after, before.replace(text, '```\n' + text + '\n```'), 'generic standalone');
  const times = [];
  for (const [name, operation, expected] of [
    ['toolbar-undo', () => click(control('undo')), before],
    ['toolbar-redo', () => click(control('redo')), after],
    ['keyboard-undo', () => key('Z', 2), before],
    ['keyboard-redo', () => key('Y', 2), after],
  ]) {
    const at = Date.now(); await operation(); await ready(); await frames();
    times.push({ name, ms: Date.now() - at, exact: await exact() === expected });
    assertSplice(await exact(), expected, name);
  }
  row.times = times;
}
async function nativeRapidCode(row, mode) {
  const tight = mode.startsWith('tight-'), inputMode = tight ? mode.slice(6) : mode;
  const text = 'QA rapid generic history';
  await advanced();
  const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
  await rawCaret(at);
  await command('Input.insertText', { text: text + '\n\n' });
  await ready(); await visual();
  const baseline = await exact();
  await caret(paragraph(text), 4);
  await click(control('code'));
  await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
  await click('#wysiwyg-surface dialog button[type=submit]'); await ready();
  const code = await exact();
  assertSplice(code, baseline.replace(text, '```\n' + text + '\n```'), 'rapid code setup');
  await caret(paragraph('Passage 054, checkpoint 01'), 8);
  await type('Q'); await ready();
  const qSource = await exact();
  await type('W'); await ready();
  const w = await exact();
  assert.ok(new Set([baseline, code, qSource, w]).size === 4);
  row.history = await page('({undo:undoHistory.length,redo:redoHistory.length})');
  assert.ok(row.history.undo >= 3, JSON.stringify(row.history));
  const snapshots = [baseline, code, qSource, w], actions = [];
  for (const [name, expected] of [['undo', [qSource, code, baseline]], ['redo', [code, qSource, w]]]) {
    for (let index = 0; index < 3; index++) {
      const start = Date.now();
      if (inputMode === 'keyboard') await key(name === 'undo' ? 'Z' : 'Y', 2);
      else {
        const p = await target(control(name));
        await mouse('mouseMoved', p); await mouse('mousePressed', p, 1); await mouse('mouseReleased', p);
      }
      const actual = await exact();
      actions.push({ name, index, ms: Date.now() - start, exact: actual === expected[index] });
      assertSplice(actual, expected[index], `rapid ${name} ${index}`);
    }
    await ready(); await frames();
  }
  row.actions = actions;
  row.snapshots = snapshots.map(source => source.length);
  row.queued = [];
  for (const [name, expected] of [['undo', baseline], ['redo', w]]) {
    const started = Date.now();
    const p = inputMode === 'toolbar' ? await target(control(name)) : null;
    await page(`window.qaHistoryBurst=[];window.qaHistoryListener?.abort();window.qaHistoryListener=new AbortController();for(const type of ['click','keydown'])document.addEventListener(type,e=>{const action=e.target.closest?.('[data-action]')?.dataset.action;if((type==='click'&&action===${q(name)})||(type==='keydown'&&e.ctrlKey&&e.key.toLowerCase()===${q(name === 'undo' ? 'z' : 'y')}))window.qaHistoryBurst.push({t:performance.now(),trusted:e.isTrusted,action,exact:window.CustomTabs.snapshotExactEditorContent().length,rendered:visualRendered?.source.length,rendering:undoRedoRendering});},{capture:true,signal:window.qaHistoryListener.signal});`);
    const inputs = [];
    if (tight && inputMode === 'toolbar') inputs.push(command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'none', buttons: 0 }));
    for (let index = 0; index < 3; index++) {
      if (inputMode === 'keyboard') {
        const letter = name === 'undo' ? 'Z' : 'Y', code = name === 'undo' ? 90 : 89;
        const common = { key: letter.toLowerCase(), code: `Key${letter}`, windowsVirtualKeyCode: code, modifiers: 2 };
        inputs.push(command('Input.dispatchKeyEvent', { type: 'keyDown', ...common, ...(tight && index > 0 ? { autoRepeat: true } : {}) }));
        if (!tight || index === 2) inputs.push(command('Input.dispatchKeyEvent', { type: 'keyUp', ...common }));
      }
      else {
        if (!tight) inputs.push(command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'none', buttons: 0 }));
        inputs.push(command('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 }));
        inputs.push(command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 }));
      }
    }
    await Promise.all(inputs);
    const events = await page('window.qaHistoryBurst');
    const gaps = events.slice(1).map((event, index) => Math.round((event.t - events[index].t) * 10) / 10);
    const overlap = events.some(event => event.rendering || event.exact !== event.rendered);
    row.queued.push({ name, events, gaps, overlap, tight });
    assert.equal(events.length, 3, JSON.stringify(events));
    assert.ok(events.every(event => event.trusted), JSON.stringify(events));
    assert.ok(events[2].t - events[0].t < 200, JSON.stringify(events));
    if (!overlap || tight && gaps.some(gap => gap < 15 || gap > 30)) row.unverified = true;
    await ready(); await frames();
    assertSplice(await exact(), expected, `truly queued ${name}`);
    row.queued.push({ name, total: Date.now() - started });
  }
  row.queuedStatus = row.unverified ? 'UNVERIFIED' : 'PASS';
}
async function nativeOrdinaryMixed(row, keyName) {
  const text = '- QA ordinary A\n1. QA ordered B\n2. QA ordered C\n- QA ordinary D';
  await advanced();
  const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
  await rawCaret(at);
  await command('Input.insertText', { text: text + '\n\n' });
  await ready(); await visual();
  const before = await exact();
  assertSplice(before, original.slice(0, at) + text + '\n\n' + original.slice(at), 'ordinary mixed setup');
  const a = list('QA ordinary A'), b = list('QA ordered C');
  await selectText(a, 0, 0);
  const left = await point(a, 0), right = await point(b, (await page(`${b}.textContent.length`)), false);
  await drag(left, right);
  row.selection = await selection();
  assert.match(row.selection.held || row.selection.text, /QA ordinary A/);
  assert.match(row.selection.held || row.selection.text, /QA ordered B/);
  assert.match(row.selection.held || row.selection.text, /QA ordered C/);
  const start = Date.now(); await key(keyName); await ready(); await frames();
  row.ms = Date.now() - start;
  const expected = before.replace('- QA ordinary A\n1. QA ordered B\n2. QA ordered C\n', '');
  assertSplice(await exact(), expected, 'ordinary mixed deletion');
  await key('Z', 2); await ready(); assertSplice(await exact(), before, 'ordinary mixed Undo');
  await key('Y', 2); await ready(); assertSplice(await exact(), expected, 'ordinary mixed Redo');
}
async function nativeTableRecovery(row) {
  const text = 'QA recovery generic';
  await advanced();
  const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
  await rawCaret(at); await command('Input.insertText', { text: text + '\n\n' }); await ready(); await visual();
  await caret(paragraph(text), 4); await click(control('code'));
  await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
  await click('#wysiwyg-surface dialog button[type=submit]'); await ready();
  const selector = cell(2, 0), baseline = await exact();
  const old = await page(`${selector}.textContent`), cellAt = baseline.lastIndexOf(old);
  assert.ok(cellAt >= 0);
  row.cycles = [];
  for (let index = 0; index < 6; index++) {
    await caret(selector, 0);
    const typed = Date.now(); await type('Q'); await ready(); await frames();
    const typedMs = Date.now() - typed, after = await exact();
    assertSplice(after, baseline.slice(0, cellAt) + 'Q' + baseline.slice(cellAt), `table recovery intended Q ${index}`);
    assert.equal(await page(`${selector}.textContent`), 'Q' + old);
    const undo = Date.now();
    if (index % 2) await click(control('undo')); else await key('Z', 2);
    await ready(); await frames(); const undoMs = Date.now() - undo;
    assertSplice(await exact(), baseline, `table recovery Undo ${index}`);
    assert.equal(await page(`${selector}.textContent`), old);
    const redo = Date.now();
    if (index % 2) await click(control('redo')); else await key('Y', 2);
    await ready(); await frames(); const redoMs = Date.now() - redo;
    assertSplice(await exact(), after, `table recovery Redo ${index}`);
    assert.equal(await page(`${selector}.textContent`), 'Q' + old);
    const deletion = Date.now(); await key('Backspace'); await ready(); await frames();
    const deletedMs = Date.now() - deletion;
    assertSplice(await exact(), baseline, `table recovery Backspace ${index}`);
    assert.equal(await page(`${selector}.textContent`), old);
    row.cycles.push({ index, typedMs, undoMs, redoMs, deletedMs });
  }
  assert.ok(row.cycles.every(cycle => cycle.typedMs < 1000 && cycle.undoMs < 1000 &&
    cycle.redoMs < 1000 && cycle.deletedMs < 1000), JSON.stringify(row.cycles));
}
  function nativePacing(mode, args = []) {
    const compiled = process.env.NATIVE_REPORT_OS_EXE || path.join(__dirname, 'human-input.exe');
    if (['mouse', 'key', 'window', 'cursor', 'drag', 'burst'].includes(mode) && fs.existsSync(compiled))
      return execFileSync(compiled, [mode, ...args], { encoding: 'utf8', timeout: 15000 }).trim();
    const script = process.env.NATIVE_REPORT_PACING || path.join(__dirname, 'human-pacing.ps1');
    return execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Mode', mode, ...args],
      { encoding: 'utf8', timeout: 15000 }).trim();
  }
  async function osMouse(p, flags) {
    const rect = JSON.parse(nativePacing('window'));
    const coords = { x: rect.x + p.x, y: rect.y + p.y, rect };
    if (flags === 1) {
      const position = nativePacing('cursor');
      if (position) rowOsCursor = position;
    }
    const state = nativePacing('mouse', ['-X', String(Math.round(coords.x)), '-Y', String(Math.round(coords.y)), '-Flags', String(flags)]);
    if (state !== '1') throw new Error(`OS mouse SendInput returned ${state}`);
    if (flags === 1) await delay(30);
  }
  async function osDragWindow(a, b) {
    const state = JSON.parse(nativePacing('window'));
    return nativePacing('drag', ['-X', String(state.x + a.x), '-Y', String(state.y + a.y), '-File', `${state.x + b.x},${state.y + b.y}`]);
  }
  async function osTrustedEvents() {
    await page(`window.qaOsEvents=[];window.qaOsListener?.abort();window.qaOsListener=new AbortController();for(const type of ['mousedown','mousemove','mouseup','keydown','keyup','beforeinput','input'])document.addEventListener(type,e=>{window.qaOsEvents.push({type,key:e.key,ctrl:e.ctrlKey,shift:e.shiftKey,buttons:e.buttons,trusted:e.isTrusted,x:e.clientX,y:e.clientY,target:e.target.tagName,text:e.target.textContent?.slice(0,65),data:e.data,input:e.inputType,t:performance.now()});},{capture:true,signal:window.qaOsListener.signal});`);
  }
  async function osKey(name, flags = 0) {
    const codes = { Enter: 13, Backspace: 8, Delete: 46, Z: 90, Y: 89, Q: 81, '16': 16, '17': 17 };
    nativePacing('key', ['-Key', String(codes[name] ?? name.toUpperCase().charCodeAt(0)), '-Flags', String(flags)]);
  }
  async function osHistory(name) {
    await osKey('17'); await osKey(name); await osKey(name, 2); await osKey('17', 2);
  }
  async function osHistoryTiming(name, expected) {
    await page(`(()=>{window.qaOsHistoryTiming??=[];const kind=${q(name)},expected=${q(expected.length)};const run={kind,events:[]};window.qaOsHistoryTiming.push(run);const listener=new AbortController();document.addEventListener('keydown',e=>{if(e.key.toLowerCase()===kind.toLowerCase()&&e.ctrlKey)run.events.push({type:'key',t:performance.now(),trusted:e.isTrusted});},{capture:true,signal:listener.signal});const observer=new MutationObserver(()=>{if(run.events.some(e=>e.type==='mutation'))return;run.events.push({type:'mutation',t:performance.now()});requestAnimationFrame(()=>run.events.push({type:'raf',t:performance.now()}));});observer.observe(viewer,{subtree:true,childList:true,characterData:true});const interval=setInterval(()=>{if(window.CustomTabs.snapshotExactEditorContent().length===expected){run.events.push({type:'source',t:performance.now()});clearInterval(interval);observer.disconnect();listener.abort();}},10);})()`);
    await osHistory(name); await ready(); await frames();
  }
  async function osClick(p) { await osMouse(p, 2); await osMouse(p, 4); await frames(); }
  async function osDrag(a, b) {
    await osMouse(a, 0);
    await osMouse(a, 2);
    await delay(150);
    for (let i = 1; i <= 3; i++) {
      await osMouse({ x: Math.round(a.x + (b.x - a.x) * i / 3), y: Math.round(a.y + (b.y - a.y) * i / 3) }, 1);
      await delay(30);
    }
    await osMouse(b, 4);
  }
  async function osType(text) {
    for (const char of text) {
      const shift = /[A-Z]/.test(char);
      if (shift) await osKey('16');
      await osKey(char); await osKey(char, 2);
      if (shift) await osKey('16', 2);
    }
  }
  async function osTextPoint(selector, end = false) {
    return page(`(()=>{const root=${selector};if(!root)throw Error('missing OS text target');const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(n.length)break;}if(!n)throw Error('missing OS text node');const at=${end}?n.length-1:0;const r=document.createRange();r.setStart(n,at);r.setEnd(n,at+1);const b=r.getBoundingClientRect();const x=Math.round(${end}?b.right+1:b.left+Math.min(4,b.width/2));const y=Math.round(b.top+b.height/2);const hit=document.elementFromPoint(x,y);const caret=document.caretPositionFromPoint(x,y);return {x,y,hit:hit?.tagName,hitText:hit?.textContent?.slice(0,65),caret:caret?.offsetNode?.parentElement?.tagName,caretOffset:caret?.offset,rect:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},root:root.tagName,rootText:root.textContent,screenX:window.screenX,screenY:window.screenY,outer:window.outerHeight,inner:window.innerHeight};})()`);
  }
  async function paceFocus(row, label) {
    const state = await page('({focus:document.hasFocus(),visibility:document.visibilityState,active:document.activeElement?.tagName,caret:getSelection().anchorOffset})');
    row.focus.push({ label, ...state, at: Date.now() });
    return state;
  }
  async function paceMonitor(row) {
    await page(`window.qaPace=[];for(const type of ['focus','blur','visibilitychange']){window.addEventListener(type,()=>window.qaPace.push({type,focus:document.hasFocus(),visibility:document.visibilityState,t:performance.now()}));}window.qaPaceCpu=[];const start=performance.now();let before=start;window.qaPaceTimer=setInterval(()=>{const now=performance.now();window.qaPaceCpu.push({at:now,delta:now-before});before=now;},1000);`);
    row.focus = []; row.probes = []; row.notes = [];
    await paceFocus(row, 'initial');
  }
  async function paceAway(row, seconds, typeNotes = true) {
    const note = path.join(out, `notes-${row.name}-${row.sample ?? 'single'}-${seconds}.txt`);
    fs.writeFileSync(note, 'QA notes\n');
    const pid = nativePacing('start', ['-File', note]);
    row.notes.push({ pid, file: note, seconds });
    await wait('Markaloo blur', 'document.hasFocus()===false');
    await paceFocus(row, `away-${seconds}`);
    if (typeNotes) {
      const text = 'notes from a separate native app.';
      nativePacing('type', ['-File', note, '-Text', text, '-Delay', '180']);
      row.notes.at(-1).typed = text;
    }
    await delay(seconds * 1000);
    row.notes.at(-1).stillAway = await paceFocus(row, `dwell-${seconds}`);
    assert.equal(row.notes.at(-1).stillAway.focus, false);
    nativePacing('markaloo', ['-File', String(child.pid)]);
    await wait('Markaloo restored', 'document.hasFocus()===true');
    await paceFocus(row, `returned-${seconds}`);
    row.events = await page('window.qaPace');
    row.cpu = await page('window.qaPaceCpu');
  }
  async function paceProbe(row, label, target, restoreClick, os = false) {
    const selector = target === 'table' ? cell(2, 0) : paragraph('Passage 054, checkpoint 01');
    const before = await exact();
    const oldText = await page(`(()=>{const e=${selector};if(!e)return null;return e.textContent;})()`);
    assert.notEqual(oldText, null, `${label}: intended paragraph is absent`);
    if (restoreClick) {
      if (os) { const p = await point(selector, target === 'table' ? 0 : 8); await osClick(p); }
      else await caret(selector, target === 'table' ? 0 : 8);
    }
    if (restoreClick && target === 'paragraph') {
      await frames();
      const focused = await page(`(()=>{const s=getSelection(),e=document.activeElement;return !!e&&e.matches('p[contenteditable=true]')&&e.contains(s.anchorNode)&&e.contains(s.focusNode);})()`);
      if (!focused) {
        if (os) { const p = await point(selector, 8); await osClick(p); }
        else await caret(selector, 8);
        await frames();
      }
    }
    const state = await selection();
    const presentation = await page('visualSurface.capturePresentationSelection()');
    if (restoreClick && target === 'paragraph') {
      row.paragraphExplicit = { state, presentation };
      assert.ok(presentation, JSON.stringify(row.paragraphExplicit));
    }
    if (!restoreClick && target === 'paragraph' && !presentation &&
        !state.active?.includes('QA human pacing generic') && !state.active?.includes('QA OS generic')) {
      row.probes.push({ label, target, restoreClick, state, presentation, noRestoredCaret: true });
      return;
    }
    row.probes.push({ label: `${label}-setup`, target, restoreClick, state, presentation });
    const eventStart = Date.now();
    if (label === 'returned') {
      const codeText = state.active?.includes('QA OS generic') || state.active?.includes('QA human pacing generic') ?
        await page('document.activeElement.textContent') : null;
      const expectedQ = codeText ? codeText.slice(0, state.anchorOffset) + 'Q' + codeText.slice(state.anchorOffset) : null;
      await page(`window.qaPaceInput=[];window.qaPaceMut=[];window.qaPaceRoots=[];window.qaPaceRender=[];window.qaPaceCode=document.activeElement;window.qaPacePhase=null;if(!window.qaPaceRenderFn){window.qaPaceRenderFn=window.renderMarkdown;window.renderMarkdown=function(...args){window.qaPaceRender?.push({source:args[0].length,mode:args[1],t:performance.now()});return window.qaPaceRenderFn(...args);};}window.qaPaceInputListener?.abort();window.qaPaceInputListener=new AbortController();for(const type of ['keydown','beforeinput','input'])document.addEventListener(type,e=>{if(e.key?.toLowerCase()==='q'||e.key==='Backspace'||type!=='keydown')window.qaPaceInput.push({type,key:e.key,input:e.inputType,trusted:e.isTrusted,target:e.target.tagName,t:performance.now()});if(type==='keydown'&&e.key?.toLowerCase()==='q')window.qaPacePhase='Q';if(type==='keydown'&&e.key==='Backspace')window.qaPacePhase='base';},{capture:true,signal:window.qaPaceInputListener.signal});window.qaPaceObserver?.disconnect();{const base=${q(codeText)},qtext=${q(expectedQ)};let last='';window.qaPaceObserver=new MutationObserver(entries=>{for(const entry of entries)if(entry.type==='childList'&&entry.target===viewer)window.qaPaceRoots.push({added:entry.addedNodes.length,removed:entry.removedNodes.length,t:performance.now()});const e=window.qaPaceCode,t=e?.textContent;if(base===null||e?.tagName!=='CODE'||last===t)return;last=t;const expected=window.qaPacePhase;if(expected!=='Q'&&expected!=='base'||expected==='Q'&&t!==qtext||expected==='base'&&t!==base)return;const own=entries.some(entry=>entry.target===e||entry.target===e.firstChild);if(!own)return;const record={t:performance.now(),text:t,expected,original:e===document.activeElement,key:expected==='Q'?'Q':'Backspace'};window.qaPaceMut.push(record);requestAnimationFrame(()=>window.qaPaceMut.push({t:performance.now(),expected:record.expected,type:'raf',original:record.original,key:record.key}));});window.qaPaceObserver.observe(viewer,{subtree:true,childList:true,characterData:true});}`);
    }
    const start = Date.now(); if (os) await osType('Q'); else await type('Q'); await ready(); await frames();
    const typed = Date.now() - start, after = await exact();
    if (label === 'returned') row.inputEvents = await page('window.qaPaceInput');
    row.eventStart = eventStart;
    const offset = target === 'table' ? before.lastIndexOf(oldText) : before.indexOf('Passage 054, checkpoint 01') + 8;
    if (!restoreClick && (presentation?.anchor != null || state.active?.includes('QA human pacing generic') || state.active?.includes('QA OS generic'))) {
      const codeText = state.active?.includes('QA human pacing generic') ? 'QA human pacing generic' :
        state.active?.includes('QA OS generic') ? 'QA OS generic' : null;
      const sourceOffset = codeText ? before.indexOf(codeText) + state.anchorOffset : presentation.anchor;
      assert.ok(Number.isInteger(sourceOffset) && sourceOffset >= 0);
      assertSplice(after, before.slice(0, sourceOffset) + 'Q' + before.slice(sourceOffset), `${label} restored caret Q`);
      const del = Date.now(); if (os) { await osKey('Backspace'); await osKey('Backspace', 2); } else await key('Backspace'); await ready(); await frames();
      assertSplice(await exact(), before, `${label} restored caret Backspace`);
      row.probes.push({ label, target, restoreClick, typed, deleted: Date.now() - del, state, restored: true });
      if (label === 'returned') {
        row.inputEvents = await page('window.qaPaceInput'); row.mutationEvents = await page('window.qaPaceMut');
        row.rootMutations = await page('window.qaPaceRoots'); row.renderCalls = await page('window.qaPaceRender');
        if (process.env.NATIVE_REPORT_CODE_LOCAL === '1') {
          assert.equal(row.rootMutations.length, 0, JSON.stringify(row.rootMutations));
          assert.equal(row.renderCalls.length, 0, JSON.stringify(row.renderCalls));
          for (const [key, expected] of [['Q', 'Q'], ['Backspace', 'base']]) {
            const event = row.inputEvents.find(event => event.type === 'keydown' && event.key === key);
            const mutation = row.mutationEvents.find(event => event.expected === expected && event.type !== 'raf');
            const raf = row.mutationEvents.find(event => event.expected === expected && event.type === 'raf');
            assert.ok(event?.trusted && mutation?.original && mutation.key === key && mutation.t >= event.t &&
              mutation.t - event.t < 500 && raf?.original && raf.t >= mutation.t && raf.t - event.t < 500,
              JSON.stringify({ key, event, mutation, raf }));
          }
        }
      }
      return;
    }
    assertSplice(after, before.slice(0, offset) + 'Q' + before.slice(offset), `${label} ${target} Q`);
    const del = Date.now(); if (os) { await osKey('Backspace'); await osKey('Backspace', 2); } else await key('Backspace'); await ready(); await frames();
    const deleted = Date.now() - del;
    assertSplice(await exact(), before, `${label} ${target} Backspace`);
    row.probes.push({ label, target, restoreClick, typed, deleted, state });
  }
  async function osHumanPacing(row, kind) {
    await paceMonitor(row);
    await osTrustedEvents();
    let codeStates;
    if (kind === 'r11') {
      const a = 'Bullet 006: inspect this entry before moving to the next block.';
      const ordered = '1. Bindana\n2. rsDfsadf\n3. sdfsdf';
      await advanced(); const source = await exact(), at = source.indexOf('\n', source.indexOf(a));
      await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
      for (const char of '\n' + ordered) if (char === '\n') await key('Enter'); else await key(char);
      await ready(); await visual();
      const inserted = await exact();
      assert.ok(inserted.includes(`- ${a}\n${ordered}\n`), 'OS R11 inserted ordered setup');
      await point(list(a), 0);
      const actualLeft = await osTextPoint(list(a));
      const actualRight = await osTextPoint(list('sdfsdf'), true);
      row.osEndpoints = { left: actualLeft, right: actualRight };
      row.osWindow = JSON.parse(nativePacing('window'));
      assert.equal(actualLeft.hit, 'LI', JSON.stringify(row.osEndpoints));
      assert.equal(actualRight.hit, 'LI', JSON.stringify(row.osEndpoints));
      const osScreen = await page(`(()=>{const s=window.screen;return {width:s.width,height:s.height,outerWidth:window.outerWidth,outerHeight:window.outerHeight,scale:devicePixelRatio};})()`);
      row.osScreen = osScreen;
      const backward = row.name.endsWith('backward');
      await osDragWindow(...(backward ? [actualRight, actualLeft] : [actualLeft, actualRight]));
      await frames();
      row.selection = await selection();
      row.osEvents = await page('window.qaOsEvents');
      row.osCursor = rowOsCursor;
      await shot(`${row.name}-${zoom}-${row.sample ?? 'single'}-drag`);
      assert.ok(row.osEvents.some(e => e.type === 'mousedown' && e.trusted));
      assert.ok(row.osEvents.some(e => e.type === 'mousemove' && e.buttons === 1 && e.trusted));
      assert.ok(row.osEvents.some(e => e.type === 'mousedown' && e.target === 'LI' && e.text === (backward ? 'sdfsdf' : a)), JSON.stringify(row.osEvents.filter(e => e.type === 'mousedown')));
      assert.match(row.selection.held || row.selection.text, /sdfsdf/);
      assert.equal((row.selection.held || row.selection.text).split('\n').filter(Boolean).join('\n'), `${a}\nBindana\nrsDfsadf\nsdfsdf`);
      await osKey('Delete'); await osKey('Delete', 2); await ready();
      const after = await exact();
      assertSplice(after, inserted.replace(`- ${a}\n${ordered}\n`, ''), 'OS R11 delete');
      const afterDelete = await exact();
      await osHistory('Z'); await ready();
      assertSplice(await exact(), inserted, 'OS R11 Undo');
      await osHistory('Y'); await ready();
      assertSplice(await exact(), afterDelete, 'OS R11 Redo');
      row.osEvents = await page('window.qaOsEvents');
      assert.ok(row.osEvents.some(e => e.type === 'keydown' && e.key === 'z' && e.ctrl && e.trusted), JSON.stringify(row.osEvents.filter(e => e.type === 'keydown')));
    } else {
      const text = 'QA OS generic';
      await advanced(); const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
      await rawCaret(at); await command('Input.insertText', { text: text + '\n\n' }); await ready(); await visual();
      const setupSource = await exact();
      await caret(paragraph(text), 4);
      await osClick(await target(control('code')));
      await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
      await osClick(await target('#wysiwyg-surface dialog button[type=submit]')); await ready();
      const formatted = await exact();
      assert.notEqual(formatted, setupSource);
      codeStates = { setupSource, formatted };
      await wait('OS toolbar Undo', `!document.querySelector(${q(control('undo'))}).disabled`);
      await osClick(await target(control('undo'))); await ready();
      assertSplice(await exact(), setupSource, 'OS R12 toolbar Undo');
      await wait('OS toolbar Redo', `!document.querySelector(${q(control('redo'))}).disabled`);
      row.osRedo = await page(`({disabled:document.querySelector(${q(control('redo'))}).disabled,source:window.CustomTabs.snapshotExactEditorContent().length,history:{undo:undoHistory.length,redo:redoHistory.length}})`);
      const redoPoint = await target(control('redo')); row.osRedo.point = redoPoint;
      await osClick(redoPoint); await ready();
      row.osEvents = await page('window.qaOsEvents');
      row.osRedoAfter = await page(`({disabled:document.querySelector(${q(control('redo'))}).disabled,source:window.CustomTabs.snapshotExactEditorContent().length,history:{undo:undoHistory.length,redo:redoHistory.length}})`);
      assertSplice(await exact(), formatted, 'OS R12 toolbar Redo');
      await osHistory('Z'); await ready(); assertSplice(await exact(), setupSource, 'OS R12 key Undo');
      await osHistory('Y'); await ready(); assertSplice(await exact(), formatted, 'OS R12 key Redo');
      row.code = { text, at };
    }
    const dwell = Number(process.env.NATIVE_REPORT_DWELL || 5);
    const mode = process.env.NATIVE_REPORT_PACING_MODE || 'away';
    if (mode === 'away') await paceAway(row, dwell, process.env.NATIVE_REPORT_NOTES !== '0');
    else {
      await paceFocus(row, `focused-idle-${dwell}`);
      await delay(dwell * 1000);
      const focused = await paceFocus(row, `focused-return-${dwell}`);
      assert.equal(focused.focus, true, 'focused idle lost Markaloo foreground; not a product history failure');
    }
    if (kind === 'r12') {
      const undo = Date.now(); await osHistoryTiming('Z', codeStates.setupSource); const undoMs = Date.now() - undo;
      assertSplice(await exact(), codeStates.setupSource, 'OS R12 post-focus Undo');
      const redo = Date.now(); await osHistoryTiming('Y', codeStates.formatted); const redoMs = Date.now() - redo;
      assertSplice(await exact(), codeStates.formatted, 'OS R12 post-focus Redo');
      row.historyAfterFocus = { undoMs, redoMs, events: await page('window.qaOsHistoryTiming') };
      if (process.env.NATIVE_REPORT_RAPID === '1') {
        row.rapidOnly = true;
        const selector = paragraph('Passage 054, checkpoint 01');
        await osClick(await point(selector, 8));
        await osType('Q'); await ready(); const qSource = await exact();
        await osType('W'); await ready(); const wSource = await exact();
        assert.ok(new Set([codeStates.setupSource, codeStates.formatted, qSource, wSource]).size === 4);
        row.rapid = [];
        for (const [name, key, expected] of [['undo', 90, codeStates.setupSource], ['redo', 89, wSource]]) {
          await page(`window.qaOsBurst=[];window.qaOsBurstListener?.abort();window.qaOsBurstListener=new AbortController();document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key.toLowerCase()===${q(name === 'undo' ? 'z' : 'y')})window.qaOsBurst.push({t:performance.now(),trusted:e.isTrusted,exact:window.CustomTabs.snapshotExactEditorContent().length,rendered:visualRendered?.source.length,rendering:undoRedoRendering});},{capture:true,signal:window.qaOsBurstListener.signal});`);
          nativePacing('burst', ['-Key', String(key), '-Delay', String(Number(process.env.NATIVE_REPORT_RAPID_DELAY || 10))]);
          const events = await page('window.qaOsBurst');
          const gaps = events.slice(1).map((event, index) => Math.round((event.t - events[index].t) * 10) / 10);
          const overlap = events.some(event => event.rendering || event.exact !== event.rendered);
          row.rapid.push({ name, events, gaps, overlap });
          assert.equal(events.length, 3, JSON.stringify(events));
          assert.ok(events.every(event => event.trusted), JSON.stringify(events));
          if (!overlap) row.unverified = true;
          await ready(); await frames();
          assertSplice(await exact(), expected, `OS R12 rapid ${name}`);
        }
        await osHistory('Z'); await ready(); await osHistory('Z'); await ready();
        assertSplice(await exact(), codeStates.formatted, 'OS R12 rapid recovery baseline');
      }
    }
    await paceProbe(row, 'returned', 'paragraph', false, true);
    await paceProbe(row, 'explicit', 'paragraph', true, true);
    await paceProbe(row, 'explicit', 'table', true, true);
    if (kind === 'r11') row.restoredCaret = !row.probes.some(probe => probe.noRestoredCaret);
    if (kind === 'r12' && !row.rapidOnly) assert.ok(!row.probes.some(probe => probe.noRestoredCaret), 'R12 OS restored Code caret');
    row.osEvents = await page('window.qaOsEvents');
    assert.ok(row.osEvents.some(e => e.type === 'keydown' && e.key?.toLowerCase() === 'q' && e.trusted && e.target !== 'TEXTAREA'), JSON.stringify(row.osEvents.filter(e => e.type === 'keydown')));
    assert.ok(row.osEvents.some(e => e.type === 'keydown' && e.key === 'Backspace' && e.trusted), JSON.stringify(row.osEvents.filter(e => e.type === 'keydown')));
    nativePacing('stop');
  }
  async function humanPacing(row, kind) {
    await paceMonitor(row);
    if (kind === 'r11') {
      const a = 'Bullet 006: inspect this entry before moving to the next block.';
      const ordered = '1. Bindana\n2. rsDfsadf\n3. sdfsdf';
      await advanced(); const source = await exact(), at = source.indexOf('\n', source.indexOf(a));
      await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
      for (const char of '\n' + ordered) if (char === '\n') await key('Enter'); else await key(char);
      await ready(); await visual();
      const left = await point(list(a), 0), right = await point(list('sdfsdf'), 6, false);
      await drag(left, right);
      assert.match((await selection()).held || (await selection()).text, /sdfsdf/);
      await key('Delete'); await ready();
      const after = await exact(); assertSplice(after, source.replace(`- ${a}\n`, ''), 'human R11 delete');
      await key('Z', 2); await ready(); await key('Y', 2); await ready();
      assertSplice(await exact(), after, 'human R11 history');
    } else {
      const text = 'QA human pacing generic';
      await advanced(); const original = await exact(), at = original.indexOf('Passage 054, checkpoint 01');
      await rawCaret(at); await command('Input.insertText', { text: text + '\n\n' }); await ready(); await visual();
      await caret(paragraph(text), 4);
      await click(control('code')); await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
      await click('#wysiwyg-surface dialog button[type=submit]'); await ready();
      const before = await exact();
      await click(control('undo')); await ready(); await delay(500);
      await key('Y', 2); await ready(); await delay(800);
      assertSplice(await exact(), before, 'human R12 toolbar/keyboard');
      row.code = { text, at };
    }
    const dwell = Number(process.env.NATIVE_REPORT_DWELL || 10);
    const mode = process.env.NATIVE_REPORT_PACING_MODE || 'away';
    if (mode === 'away') {
      await paceAway(row, dwell);
      await paceProbe(row, 'returned', 'paragraph', false);
      await paceProbe(row, 'explicit', 'paragraph', true);
      await paceProbe(row, 'explicit', 'table', true);
      if (kind === 'r11') row.restoredCaret = !row.probes.some(probe => probe.noRestoredCaret);
    } else {
      await paceFocus(row, `focused-idle-${dwell}`);
      await delay(dwell * 1000);
      await paceFocus(row, `focused-return-${dwell}`);
      await paceProbe(row, 'focused', 'paragraph', true);
    }
    if (kind === 'r12') {
      await key('Z', 2); await ready();
      assert.ok((await exact()).includes(row.code.text));
    }
    nativePacing('stop');
  }
async function nativeImmediateTable(row) {
  const selector = cell(2, 0), original = await page(`${selector}.textContent`);
  await selectText(selector); await click(control('bullet')); await ready();
  const item = `${selector}.querySelector('li')`;
  await caret(item, (await page(`${item}.textContent.length`))); await key('Enter'); await ready();
  await type('Second'); await ready(); await key('Enter'); await ready();
  const before = await exact();
  const needle = '<li><br></li></ul>', at = before.lastIndexOf(needle);
  assert.ok(at >= 0);
  const p = await target(control('bullet'));
  await mouse('mouseMoved', p); await mouse('mousePressed', p, 1); await mouse('mouseReleased', p);
  const keyStart = Date.now(); await type('Q'); await ready(); await frames();
  row.first = Date.now() - keyStart;
  const expected = before.slice(0, at) + '</ul><br>Q' + before.slice(at + needle.length);
  assertSplice(await exact(), expected, 'immediate R3 Q');
  assert.equal((await selection()).status, '');
  assert.ok((await page(`${selector}.textContent`)).includes(original));
  await key('Z', 2); await ready();
  assertSplice(await exact(), before.slice(0, at) + '</ul><br>' + before.slice(at + needle.length), 'immediate R3 Undo');
  await key('Y', 2); await ready();
  assertSplice(await exact(), expected, 'immediate R3 Redo');
}
async function emptyHeaderSetup() {
  const selector = cell(0, 0), original = await exact(), old = 'Field 01';
  const at = original.lastIndexOf(`| ${old} | Field 02 | Field 03 |\n`);
  assert.ok(at >= 0);
  const offset = at + 2;
  await advanced(); await rawCaret(offset);
  await page(`markdownEditor.setSelectionRange(${offset},${offset + old.length})`);
  await key('Delete'); await ready(); await visual();
  const before = await exact();
  assertSplice(before, original.slice(0, offset) + original.slice(offset + old.length), 'empty header setup');
  assert.equal(await page(`${selector}.textContent`), '');
  return { selector, before };
}
async function nativeHeaderList(row, popup) {
  const { selector, before } = await emptyHeaderSetup();
  const center = await page(`(()=>{const e=${selector};e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),hit:document.elementFromPoint(Math.round(r.left+r.width/2),Math.round(r.top+r.height/2))?.tagName};})()`);
  await clickPoint(center);
  if (popup) {
    row.toolbar = await page(`(()=>{const b=document.querySelector(${q(control('Table'))});return {disabled:b.disabled,title:b.title,description:b.ariaDescription,active:document.activeElement?.tagName,selection:getSelection().anchorNode?.parentElement?.tagName};})()`);
    await click(control('Table')); await wait('header popup', 'document.querySelector("#tableCellDialog")?.open');
    const grid = `document.querySelector('#tableCellGrid [data-table-cell]')`;
    const p = await page(`(()=>{const e=${grid},r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    await clickPoint(p); await click('#tableCellFormatActions [data-table-cell-format=number]');
    row.created = await page(`${grid}.innerHTML`);
    assert.equal(await page(`!!${grid}.querySelector('ol>li>br')`), true);
    await type('Q'); row.typed = await page(`${grid}.innerHTML`);
    assert.equal(await page(`${grid}.querySelector('li')?.textContent`), 'Q');
    await click('#tableCellUpdate'); await ready();
  } else {
    await click(control('ordered')); await ready();
    row.created = await page(`${selector}.outerHTML`);
    assert.match(row.created, /<ol><li><br><\/li><\/ol>/);
    await type('Q'); await ready();
    row.typed = await page(`${selector}.outerHTML`);
    assert.match(row.typed, /<li>Q<\/li>/);
  }
  const after = await exact();
  assertSplice(after.replace('<ol><li>Q</li></ol>', ''), before, 'empty header exact source');
}
async function main() {
  assert.ok(out && root && exe, 'set NATIVE_REPORT_OUT, NATIVE_REPORT_FIXTURE and NATIVE_REPORT_EXE');
  fs.mkdirSync(out, { recursive: true });
  binary = { exe, exeHash: digest(exe), asar: path.join(path.dirname(exe), 'resources', 'app.asar'), app: app || null };
  binary.asarHash = digest(binary.asar);
  if (official) {
    assert.equal(app, undefined, 'official revision cannot use a source override');
    assert.equal(binary.exeHash, '61933F60ABA04420182612C7E5379EBAE688AE820FAA7EBC6AB2C754018F68CB');
    assert.equal(binary.asarHash, 'AB46C70989A0FE91532E215A00705D71394D28E9C8CB2AE7599AE657A6201B57');
  }
  if (revision === '96e9c64f22b00ccdb36f5908008ab13230aa031e' && process.env.NATIVE_REPORT_PATCHED === '1') {
    assert.equal(binary.exeHash, '61933F60ABA04420182612C7E5379EBAE688AE820FAA7EBC6AB2C754018F68CB');
    assert.equal(binary.asarHash, 'D4D3D494703152DC9824BE47E16C60B1C80EA5A38BFAF3F7D76CE948A762C4DB');
  }
  if (process.env.NATIVE_REPORT_CODE_LOCAL === '1') {
    assert.equal(revision, 'code-text-candidate', 'Code local gate requires the exact candidate revision');
    assert.equal(binary.exeHash, '61933F60ABA04420182612C7E5379EBAE688AE820FAA7EBC6AB2C754018F68CB');
    assert.equal(binary.asarHash, '3371C296BF12702B1A0ADB8F7644F05DB15241DCE8C6FB6FE09E67A67FD42C95');
  }
  const originals = verify(root);
  fs.writeFileSync(path.join(out, 'originals.json'), JSON.stringify(originals, null, 2));
  for (const [name, kind] of [['human-r11-canonical', 'r11'], ['human-r11-modified', 'r11'], ['human-r12', 'r12']])
    await check(name, row => humanPacing(row, kind));
  for (const [name, kind] of [['os-r11-canonical', 'r11'], ['os-r11-modified', 'r11'],
    ['os-r11-modified-backward', 'r11'], ['os-r12', 'r12']])
    await check(name, row => osHumanPacing(row, kind));
  if (process.env.NATIVE_REPORT_MATRIX === '1') {
    const selected = process.env.NATIVE_REPORT_CASE;
    if (!selected) throw new Error('Set NATIVE_REPORT_CASE to a comma-separated timing case list');
  }
  if (process.env.NATIVE_REPORT_MATRIX === '1') {
    if (caseFilter().some(name => name.startsWith('matrix-r7-'))) await ensureR7Setup();
    await check('matrix-r1-functional', async row => {
      const selector = cell(2, 0), source = await exact(), target = await point(selector, 3);
      await clickPoint(target, 2); await delay(1000);
      row.selected = await selection(); row.popup = await page('!!document.querySelector("#tableCellDialog")?.open');
      assert.equal(row.selected.text, 'Duplicate'); assert.equal(row.popup, false); assert.equal(await exact(), source);
    });
    await timingCase('matrix-r2', async () => {
      const selector = cell(2, 0);
      if (await page(`${selector}.textContent`) === '') { await key('Z', 2); await ready(); }
      await selectText(selector); await click(control('bullet')); await ready();
      const item = `${selector}.querySelector('li')`; await caret(item, (await page(`${item}.textContent.length`)));
      await key('Enter'); await ready(); await type('Second'); await ready(); await selectText(selector);
    }, async row => { await key('Delete'); row.after = await page(`${cell(2, 0)}.textContent`); assert.equal(row.after, ''); });
    await timingCase('matrix-r3', async () => {
      const selector = cell(2, 0); await selectText(selector); await click(control('bullet')); await ready();
      const item = `${selector}.querySelector('li')`; await caret(item, (await page(`${item}.textContent.length`)));
      await key('Enter'); await ready(); await type('Second'); await ready(); await key('Enter'); await ready();
      await click(control('bullet')); await ready();
    }, async row => { await type('Q'); row.text = await page(`${cell(2, 0)}.textContent`); assert.match(row.text, /Q/); });
    for (const [name, below] of [['matrix-r3-click-immediate', false], ['matrix-r3-click-below', true]]) {
      await timingCase(name, r3Setup, async row => {
        const start = Date.now(); row.click = await r3Click(below); row.clickMs = Date.now() - start;
        await type('Q'); await ready();
        row.html = await page(`${cell(2, 0)}.outerHTML`);
        row.source = await exact();
        assert.match(row.html, /Q/);
        assert.match(row.html, /<\/ul><br>Q<\/td>/);
        assert.equal(await page(`${cell(2, 0)}.querySelectorAll('li').length`), 2);
        assert.equal((await selection()).status, '');
      });
    }
    await timingCase('matrix-r4', async () => {
      await advanced(); const source = await exact(); const at = source.lastIndexOf('Duplicate row 001, field 01, review state pending') + 12;
      await rawCaret(at);
    }, async row => { const before = await exact(); await type('Q'); const source = await exact(); row.source = source !== before && source.includes('Q'); assert.equal(row.source, true); });
    await timingCase('matrix-r5', async () => {
      const text = 'Bullet 008: inspect this entry before moving to the next block.';
      await caret(list(text), text.length); await key('End'); await key('Enter'); await ready();
    }, async row => { await type('Q'); row.active = await page('document.activeElement?.textContent'); assert.equal(row.active, 'Q'); });
    await timingCase('matrix-r6', async () => {
      const selector = paragraph('Passage 054, checkpoint 01'); await caret(selector, 8); await key('Enter'); await ready();
    }, async row => { await type('Q'); row.active = await page('document.activeElement?.textContent'); assert.match(row.active, /^Q/); });
    await timingCase('matrix-r7', async () => {
      const text = 'Bullet 008: inspect this entry before moving to the next block.';
      await caret(list(text), text.length); await key('End'); await click(control('bullet')); await ready();
    }, async row => { await click(control('ordered')); row.pressed = await page(`document.querySelector(${q(control('ordered'))}).ariaPressed`); assert.equal(row.pressed, 'true'); });
    await timingCase('matrix-r7-bullet-off', r7Middle, async row => {
      await r7Off(); await r7Neighbors(row);
    });
    await timingCase('matrix-r7-numbered', async () => { await r7Middle(); await r7Off(); }, async row => {
      await r7On(); await r7Neighbors(row);
    });
    await timingCase('matrix-r7-enter', async () => { await r7Middle(); await r7Off(); await r7On(); }, async row => {
      await r7Enter(); await r7Neighbors(row);
    });
    await timingCase('matrix-r7-key', async () => { await r7Middle(); await r7Off(); await r7On(); await r7Enter(); }, async row => {
      await r7Key(); await r7Neighbors(row);
    });
    await check('matrix-r7-chain', async row => {
      await r7Middle();
      for (const [name, action] of [['bullet-off', r7Off], ['numbered', r7On], ['enter', r7Enter], ['key', r7Key]]) {
        const start = Date.now(); await action(); await frames(); row[name] = Date.now() - start;
      }
      await r7Neighbors(row);
    });
    assert.deepEqual(runtime, [], 'native runtime errors');
    if (samples > 1) {
      const groups = new Map();
      for (const row of rows) {
        if (!groups.has(row.name)) groups.set(row.name, []);
        if (row.samples) groups.get(row.name).push(...row.samples.map(sample => sample.responseMs ?? sample.ms).filter(Number.isFinite));
        else if (Number.isFinite(row.responseMs ?? row.ms)) groups.get(row.name).push(row.responseMs ?? row.ms);
      }
      const summaries = Object.fromEntries([...groups].map(([name, values]) => {
        const summary = statistics(values);
        return [name, { ...summary, ...(name.startsWith('matrix-r7-') && name !== 'matrix-r7-chain' &&
          { endpoint: 'trusted event to first viewer mutation',
            gate: { p50: 100, p95: 200, pass: summary.p50 <= 100 && summary.p95 <= 200 } }) }];
      }));
      fs.writeFileSync(path.join(out, 'timing-summary.json'), JSON.stringify(summaries, null, 2));
      for (const [name, summary] of Object.entries(summaries)) {
        if (summary.gate && !summary.gate.pass) {
          for (const row of rows.filter(row => row.name === name)) {
            row.status = 'FAIL';
            row.error = `Aggregate R7 gate failed: p50 ${summary.p50} <= 100 ms, p95 ${summary.p95} <= 200 ms`;
          }
        }
      }
      write();
    }
    const unknown = caseFilter().filter(name => !rows.some(row => row.name === name));
    if (unknown.length) throw new Error(`Unknown native case: ${unknown.join(',')}`);
    return;
  }
  await check('toc-font', async row => {
    if (!await page('document.querySelector("#indexPanel").classList.contains("visible")')) await click('#toggleTocBtn');
    await delay(350);
    await page('document.querySelector(".index-list").scrollTop=0');
    await click('#indexPanel .index-item.level-2');
    await delay(350);
    row.toc = await page(`(()=>{const e=document.querySelector('.index-item.level-2'),h=document.querySelector('.index-header'),a=document.querySelector('.index-item.active');return {zoom:zoomLevel,scale:devicePixelRatio,body:getComputedStyle(document.body).fontFamily,heading:getComputedStyle(viewer.querySelector('h1')).fontFamily,header:{size:getComputedStyle(h).fontSize,line:getComputedStyle(h).lineHeight},item:{size:getComputedStyle(e).fontSize,line:getComputedStyle(e).lineHeight,family:getComputedStyle(e).fontFamily,weight:getComputedStyle(e).fontWeight},active:a&&{text:a.textContent,weight:getComputedStyle(a).fontWeight},faces:[...document.fonts].filter(f=>f.family.includes('Fira')).map(f=>({family:f.family,status:f.status}))};})()`);
    assert.equal(await page('document.querySelector(".index-item.level-2").classList.contains("active")'), true);
    assert.match(row.toc.item.family, /Fira Code Local/);
    assert.ok(row.toc.faces.some(face => face.status === 'loaded'));
    if (suite === 'baseline') {
      row.baseline = true;
      assert.equal(row.toc.active?.weight, '400');
    } else assert.equal(row.toc.active?.weight, '500');
    await shot(`toc-${zoom}-visible`);
    await click('#indexPanel .index-item.level-1');
    await delay(350);
    row.h1 = await page(`(()=>{const e=document.querySelector('.index-item.level-1.active');return e&&{text:e.textContent,size:getComputedStyle(e).fontSize,weight:getComputedStyle(e).fontWeight};})()`);
    assert.equal(row.h1?.weight, '600');
    row.levels = await page(`(()=>{const parent=document.querySelector('.index-list');const levels={};for(const level of [0,1,2,3,4,5,6]){const selector=level?'.index-item.level-'+level:'.index-item';let e=level?parent.querySelector(selector):null;const cloned=!e;if(!e){e=document.createElement('button');e.className='index-item'+(level?' level-'+level:'');parent.append(e);}const s=getComputedStyle(e);levels[level]={size:s.fontSize,weight:s.fontWeight,cloned};if(cloned)e.remove();}return levels;})()`);
    assert.deepEqual(Object.values(row.levels).map(level => level.size), ['13px', '14px', '13px', '12px', '12px', '11px', '11px']);
    await shot(`toc-h1-${zoom}-visible`);
  });
  await check('table-bullet', async row => {
    const selector = cell(2, 0);
    const original = await page(`${selector}.textContent`);
    const initial = await exact();
    await selectText(selector);
    await click(control('bullet')); await ready();
    assert.equal(await page(`${selector}.querySelectorAll('li').length`), 1);
    const item = `${selector}.querySelector('li')`;
    const length = await page(`${item}.textContent.length`);
    await caret(item, length);
    await key('Enter'); await ready();
    assert.equal(await page(`${selector}.querySelectorAll('li').length`), 2);
    await type('Second'); await ready();
    await key('Enter'); await ready();
    assert.equal(await page(`${selector}.querySelectorAll('li').length`), 3);
    row.enter = await page(`${selector}.outerHTML`);
    await click(control('bullet')); await ready();
    row.first = await selection();
    row.html = await page(`${selector}.outerHTML`);
    row.afterToggleSource = await exact();
    await delay(900);
    await type('Q'); await ready();
    row.typed = { html: await page(`${selector}.outerHTML`), selection: await selection() };
    row.typedSource = await exact();
    assert.equal(row.typed.selection.status, '');
    assert.match(row.typed.html, /Q/);
    assert.match(row.typed.html, /<ul>/);
    assert.match(row.typed.html, /<\/ul><br>Q/);
    assert.match(row.typed.html, new RegExp(original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    const at = row.afterToggleSource.indexOf('<ul><li>' + original);
    const br = row.afterToggleSource.indexOf('<br>', at);
    assert.ok(at >= 0 && br > at);
    assert.equal(row.typedSource, row.afterToggleSource.slice(0, br + 4) + 'Q' + row.afterToggleSource.slice(br + 4));
    await key('Z', 2); await ready(); assert.equal(await exact(), row.afterToggleSource);
    await key('Y', 2); await ready(); assert.equal(await exact(), row.typedSource);
    assert.notEqual(row.typedSource, initial);
  });
  await check('table-bullet-immediate', nativeImmediateTable);
  await check('table-list-selection', async row => {
    const selector = cell(2, 0);
    const original = await page(`${selector}.textContent`);
    await selectText(selector);
    await click(control('bullet')); await ready();
    const item = `${selector}.querySelector('li')`;
    await caret(item, (await page(`${item}.textContent.length`)));
    await key('Enter'); await ready();
    await type('Second'); await ready();
    assert.equal(await page(`${selector}.querySelectorAll('li').length`), 2);
    const before = await exact();
    row.drag = await selectText(selector);
    row.selected = await selection();
    assert.match(row.selected.text, new RegExp(original.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.match(row.selected.text, /Second/);
    row.paint = await painted(`table-list-selection-${zoom}-selected`, 'getSelection().getRangeAt(0)',
      [`${selector}.querySelector('li:first-child')`, `${selector}.querySelector('li:last-child')`]);
    await key('Delete'); await ready();
    row.after = await page(`${selector}.textContent`);
    assert.equal(row.after, '');
    const raw = `<ul><li>${original}</li><li>Second</li></ul>`;
    assert.equal(await exact(), before.replace(raw, ''));
    await key('Z', 2); await ready(); assert.equal(await exact(), before);
    await key('Y', 2); await ready(); assert.equal(await exact(), before.replace(raw, ''));
  });
  await check('table-word-double-click', async row => {
    const selector = cell(2, 0);
    const p = await point(selector, 11);
    await clickPoint(p);
    await clickPoint(p, 2);
    row.selected = await selection();
    row.popup = await page('!!document.querySelector("#tableCellDialog")?.open');
    assert.equal(row.popup, false);
    assert.equal(row.selected.text, 'row');
  });
  await check('table-duplicate-double-click', async row => {
    const selector = cell(1, 0), before = await exact();
    await clickPoint(await point(selector, 3), 2); await delay(1000);
    row.selected = await selection();
    row.popup = await page('!!document.querySelector("#tableCellDialog")?.open');
    assert.equal(row.selected.text, 'Duplicate');
    assert.equal(row.popup, false);
    assert.equal(await exact(), before);
  });
  await check('main-empty-numbered', nativeEmptyNumbered);
  await check('header-empty-numbered', row => nativeHeaderList(row, false));
  await check('header-popup-empty-numbered', row => nativeHeaderList(row, true));
  await check('table-padding-positive', async row => {
    const selector = cell(1, 0), before = await exact();
    const p = await page(`(()=>{const e=${selector};e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:Math.round(r.right-10),y:Math.round(r.top+r.height/2),hit:document.elementFromPoint(Math.round(r.right-10),Math.round(r.top+r.height/2))?.tagName};})()`);
    assert.equal(p.hit, 'TD');
    await clickPoint(p, 2); await delay(200);
    row.paddingPopup = await page('!!document.querySelector("#tableCellDialog")?.open');
    assert.equal(row.paddingPopup, false);
    row.toolbar = await page(`(()=>{const b=document.querySelector(${q(control('Table'))});return {disabled:b.disabled,title:b.title,description:b.ariaDescription,active:document.activeElement?.tagName,selection:getSelection().anchorNode?.parentElement?.tagName};})()`);
    if (row.toolbar.disabled) {
      await clickPoint(await point(selector, 3));
      row.explicitAfterTextClick = true;
      row.toolbar = await page(`(()=>{const b=document.querySelector(${q(control('Table'))});return {disabled:b.disabled,title:b.title,description:b.ariaDescription,active:document.activeElement?.tagName,selection:getSelection().anchorNode?.parentElement?.tagName};})()`);
    }
    assert.equal(row.toolbar.disabled, false);
    await click(control('Table')); await wait('explicit Table popup', 'document.querySelector("#tableCellDialog")?.open');
    row.explicitPopup = true;
    await click('#tableCellCancel');
    assert.equal(await exact(), before);
  });
  await check('table-empty-double-click', async row => {
    const selector = cell(2, 0);
    await selectText(selector);
    await key('Delete'); await ready();
    const p = await page(`(()=>{const e=${selector},r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    await clickPoint(p);
    await clickPoint(p, 2);
    row.popup = await page('!!document.querySelector("#tableCellDialog")?.open');
    assert.equal(row.popup, false);
    await click(control('bullet')); await ready();
    row.created = await page(`${selector}.outerHTML`);
    assert.match(row.created, /<ul><li><br><\/li><\/ul>/);
    await type('Q'); await ready();
    row.typed = await page(`${selector}.outerHTML`);
    assert.match(row.typed, /<li>Q<\/li>/);
  });
  for (const kind of ['bullet', 'number']) await check(`table-popup-empty-${kind}`, async row => {
    const selector = cell(2, 0);
    await selectText(selector); await key('Delete'); await ready();
    const main = await page(`(()=>{const e=${selector},r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    await clickPoint(main);
    await click(control('Table'));
    await wait('Table dialog', 'document.querySelector("#tableCellDialog")?.open');
    const popup = `document.querySelectorAll('#tableCellGrid [data-table-cell]')[6]`;
    const p = await page(`(()=>{const e=${popup},r=e.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    await clickPoint(p);
    await click(`#tableCellFormatActions [data-table-cell-format=${kind}]`);
    row.created = await page(`${popup}.innerHTML`);
    const tag = kind === 'bullet' ? 'ul' : 'ol';
    assert.equal(await page(`!!${popup}.querySelector('${tag}>li>br')`), true);
    row.marker = await page(`(()=>{const e=${popup}.querySelector('${tag}'),s=getComputedStyle(e);return {tag:e.tagName,listStyle:s.listStyleType,display:s.display,marker:e.querySelector('li')?.textContent};})()`);
    assert.equal(row.marker.listStyle, kind === 'bullet' ? 'disc' : 'decimal');
    await type('Q');
    row.typed = await page(`${popup}.innerHTML`);
    assert.equal(await page(`${popup}.querySelector('li')?.textContent`), 'Q');
    await click('#tableCellUpdate'); await ready();
    row.source = await exact();
    assert.ok(row.source.includes(`<${tag}><li>Q</li></${tag}>`));
    await key('Z', 2); await ready();
    assert.equal(await exact(), row.source.replace(`<${tag}><li>Q</li></${tag}>`, ''));
    await key('Y', 2); await ready();
    assert.equal(await exact(), row.source);
  });
  await check('table-selection', async row => {
    const selector = cell(2, 0);
    const length = await page(`${selector}.textContent.length`);
    const a = await point(selector, 0), b = await point(selector, length, false);
    await drag(a, b);
    row.selected = await selection();
    assert.equal(row.selected.text, await page(`${selector}.textContent`));
    await key('Delete'); await ready();
    row.after = await page(`${selector}.textContent`);
    assert.equal(row.after, '');
  });
  for (const direction of ['forward', 'backward', 'shift'])
    for (const keyName of ['Delete', 'Backspace'])
      await check(`mixed-table-${direction}-${keyName.toLowerCase()}`, row => nativeMixedTable(row, direction, keyName));
  await check('mixed-table-save', nativeMixedSave);
  for (const keyName of ['Delete', 'Backspace'])
    await check(`ordinary-mixed-${keyName.toLowerCase()}`, row => nativeOrdinaryMixed(row, keyName));
  await check('table-recovery-cycles', nativeTableRecovery);
  await check('code-history-matrix', nativeCodeHistory);
  await check('code-standalone', nativeStandaloneCode);
  for (const mode of ['toolbar', 'keyboard', 'tight-toolbar', 'tight-keyboard'])
    await check(`code-rapid-${mode}`, row => nativeRapidCode(row, mode));
  for (const variant of ['new', 'last']) await check(`list-latency-${variant}`, row => nativeListLatency(row, variant));
  for (const variant of ['end', 'middle']) await check(`paragraph-latency-${variant}`, row => nativeParagraphLatency(row, variant));
  for (const mode of ['shift', 'control-a']) await check(`table-list-${mode}`, async row => {
    const selector = cell(2, 0), original = await page(`${selector}.textContent`);
    await selectText(selector); await click(control('bullet')); await ready();
    const item = `${selector}.querySelector('li')`;
    await caret(item, (await page(`${item}.textContent.length`))); await key('Enter'); await ready();
    await type('Second'); await ready();
    if (mode === 'shift') {
      await caret(item, 0);
      for (let i = 0; i < original.length + 7; i++) await key('ArrowRight', 8);
    } else {
      await caret(item, 0); await key('A', 2);
    }
    await frames();
    row.selected = await selection();
    assert.equal(row.selected.text, original + '\nSecond');
    await key('Delete'); await ready();
    assert.equal(await page(`${selector}.textContent`), '');
  });
  await check('lists-empty', async row => {
    const text = 'Nested observation';
    const selector = list(text);
    await caret(selector, text.length);
    await key('End'); await frames();
    row.caret = await selection();
    await key('Enter'); await ready();
    row.enter = await selection();
    await click(control('bullet')); await ready();
    row.toggle = await selection();
    await type('Q'); await ready();
    row.typed = await selection();
    assert.equal(row.typed.status, '');
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
  });
  await check('lists-mapped-numbered-empty', async row => {
    const text = 'Step 008: record the editing result and check Undo.', selector = list(text);
    await caret(selector, text.length); await key('End'); await key('Enter'); await ready();
    row.enter = await selection();
    assert.equal(await page('document.activeElement?.textContent'), '');
    await click(control('ordered')); await ready();
    row.toggle = await selection();
    await type('Q'); await ready();
    row.typed = await selection();
    assert.equal(row.typed.status, '');
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
  });
  await check('lists-multiple', async row => {
    const a = 'Bullet 006: inspect this entry before moving to the next block.';
    const b = 'Bullet 007: inspect this entry before moving to the next block.';
    const left = await point(list(a), 0), right = await point(list(b), b.length);
    const a2 = await point(list(a), 0), b2 = await point(list(b), b.length, false);
    await drag(a2, b2);
    row.points = { left, right, a2, b2 };
    row.selected = await selection();
    assert.match(row.selected.held || row.selected.text, /Bullet 006/);
    assert.match(row.selected.held || row.selected.text, /Bullet 007/);
    const before = await exact();
    await key('Delete'); await ready();
    row.after = (await exact()).split('\n').filter(line => /Bullet 00[56789]|Nested observation/.test(line)).slice(0, 8);
    assert.equal(await exact(), before.replace(`- ${a}\n- ${b}\n`, ''));
  });
  await check('lists-first-last', async row => {
    row.items = [];
    for (const text of ['Bullet 008: inspect this entry before moving to the next block.',
      'Step 008: record the editing result and check Undo.']) {
      const selector = list(text);
      await caret(selector, text.length); await key('End');
      const before = await exact();
      const start = Date.now(); await type('Q'); await ready(); const typed = Date.now() - start;
      assert.notEqual(await exact(), before);
      const deletion = Date.now(); await key('Backspace'); await ready(); const deleted = Date.now() - deletion;
      assert.equal(await exact(), before);
      row.items.push({ text, typed, deleted });
      assert.ok(typed < 1000 && deleted < 1000, JSON.stringify({ text, typed, deleted }));
    }
  });
  await check('lists-ordered-empty', async row => {
    const text = 'QA ordered paragraph.';
    await advanced();
    const source = await exact();
    await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${source.length},${source.length})`);
    for (const char of '\n\n' + text) if (char === '\n') await key('Enter'); else await key(char);
    await ready();
    await visual();
    const selector = paragraph(text);
    await selectText(selector);
    await click(control('ordered')); await ready();
    const item = list(text);
    await caret(item, text.length);
    await key('Enter'); await ready();
    row.enter = await selection();
    await click(control('ordered')); await ready();
    row.toggle = await selection();
    await type('Q'); await ready();
    row.typed = await selection();
    assert.equal(row.typed.status, '');
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
  });
  await check('list-toggle-middle', async row => {
    const text = 'QA middle paragraph.';
    await advanced();
    const source = await exact();
    await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${source.length},${source.length})`);
    for (const char of '\n\n' + text) if (char === '\n') await key('Enter'); else await key(char);
    await ready(); await visual();
    await selectText(paragraph(text)); await click(control('bullet')); await ready();
    await caret(list(text), text.length); await key('Enter'); await ready();
    await type('Second'); await key('Enter'); await ready(); await type('Third'); await ready();
    await caret(list('Second'), 3);
    const off = Date.now(); await click(control('bullet')); await ready(); row.offMs = Date.now() - off;
    row.off = await page(`({bullet:document.querySelector(${q(control('bullet'))}).ariaPressed,ordered:document.querySelector(${q(control('ordered'))}).ariaPressed,active:document.activeElement?.textContent})`);
    assert.equal(row.off.bullet, 'false');
    assert.equal(row.off.ordered, 'false');
    const on = Date.now(); await click(control('ordered')); await ready(); row.onMs = Date.now() - on;
    row.on = await page(`({ordered:document.querySelector(${q(control('ordered'))}).ariaPressed,active:document.activeElement?.textContent})`);
    const sourceAfter = await exact();
    row.source = sourceAfter.slice(sourceAfter.indexOf(text) - 10, sourceAfter.indexOf('Third') + 15);
    assert.equal(await page('document.activeElement?.textContent'), 'Second');
    assert.equal(row.on.ordered, 'true');
    assert.match(row.source, /(?:^|\n)\d+\. Second/);
    await key('End'); await key('Enter'); await ready(); await type('Q'); await ready();
    row.enter = await page(`({ordered:document.querySelector(${q(control('ordered'))}).ariaPressed,active:document.activeElement?.textContent})`);
    assert.equal(row.enter.ordered, 'true');
    assert.equal(row.enter.active, 'Q');
    assert.ok(row.offMs < 1000 && row.onMs < 1000, JSON.stringify(row));
  });
  for (const direction of ['forward', 'backward']) for (const keyName of ['Delete', 'Backspace'])
    await check(`lists-mixed-${direction}${keyName === 'Backspace' ? '-backspace' : ''}`, async row => {
    const a = 'Bullet 006: inspect this entry before moving to the next block.';
    const b = 'Bullet 007: inspect this entry before moving to the next block.';
    const ordered = '1. Bindana\n2. rsDfsadf\n3. sdfsdf';
    await advanced();
    const source = await exact(), at = source.indexOf('\n', source.indexOf(a));
    assert.ok(at >= 0);
    await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
    for (const char of '\n' + ordered) if (char === '\n') await key('Enter'); else await key(char);
    await ready();
    await visual();
    const before = await exact();
    row.setup = before.slice(before.indexOf(a) - 10, before.indexOf(b) + b.length + 10);
    assert.ok(before.includes(`- ${a}\n${ordered}\n- ${b}`));
    const left = await point(list(a), 0), right = await point(list('sdfsdf'), 6, false);
    await drag(...(direction === 'forward' ? [left, right] : [right, left]));
    row.selected = await selection();
    row.paint = await painted(`lists-mixed-${direction}-${keyName}-${zoom}-selection`,
      `CSS.highlights.get('markaloo-visual-drag')?[...CSS.highlights.get('markaloo-visual-drag')][0]:getSelection().getRangeAt(0)`,
      [list(a), list('Bindana'), list('rsDfsadf'), list('sdfsdf')]);
    assert.equal((row.selected.held || row.selected.text).split('\n').filter(Boolean).join('\n'),
      `${a}\nBindana\nrsDfsadf\nsdfsdf`);
    const start = Date.now();
    await key(keyName); await ready();
    row.ms = Date.now() - start;
    row.warning = await page(`document.querySelector('#wysiwyg-surface [role=status]')?.textContent??''`);
    row.after = await exact();
    assert.equal(row.after, before.replace(`- ${a}\n${ordered}\n`, ''));
    assert.ok(row.after.includes(`- ${b}`));
    row.beforeUndo = await page('({active:document.activeElement?.id||document.activeElement?.tagName,disabled:document.querySelector("#wysiwyg-surface [data-action=undo]")?.disabled,stack:undoHistory.map(e=>typeof e==="string"?e.length:e.source.length),current:window.CustomTabs.snapshotExactEditorContent().length,edit:isEditMode,composing:editorHistoryComposing(),may:mayMutateRendererDocument("shortcut-undo"),visual:isCurrentVisualSource(fileOpenSequence,window.CustomTabs.snapshotExactEditorContent())})');
    await page(`window.nativeHistoryKeys=[];window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='z')window.nativeHistoryKeys.push({key:e.key,ctrl:e.ctrlKey,mod:e.metaKey,target:e.target.id||e.target.tagName,trusted:e.isTrusted,prevented:e.defaultPrevented});},true);`);
    await page(`viewer.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='z')window.nativeHistoryKeys.push({phase:'viewer',prevented:e.defaultPrevented,hidden:document.querySelector('#wysiwyg-surface').hidden});});`);
    await key('Z', 2); await ready();
    row.undo = await exact();
    row.keys = await page('window.nativeHistoryKeys');
    row.afterUndo = await page('({stack:undoHistory.map(e=>typeof e==="string"?e.length:e.source.length),redo:redoHistory.map(e=>typeof e==="string"?e.length:e.source.length),current:window.CustomTabs.snapshotExactEditorContent().length})');
    assert.equal(await exact(), before);
    await key('Y', 2); await ready();
    assert.equal(await exact(), row.after);
  });
  for (const name of ['history-stall', 'history-modified', 'history-modified-backward',
    'history-modified-backspace', 'history-modified-after-history']) await check(name, async row => {
    const a = 'Bullet 006: inspect this entry before moving to the next block.';
    const ordered = '1. Bindana\n2. rsDfsadf\n3. sdfsdf';
    await advanced();
    const source = await exact(), at = source.indexOf('\n', source.indexOf(a));
    await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
    for (const char of '\n' + ordered) if (char === '\n') await key('Enter'); else await key(char);
    await ready(); await visual();
    if (name.endsWith('after-history')) {
      const selector = paragraph('Passage 054, checkpoint 01');
      await caret(selector, 8); await type('Q'); await ready();
      await key('Z', 2); await ready(); await key('Y', 2); await ready(); await key('Z', 2); await ready();
    }
    const left = await point(list(a), 0), right = await point(list('sdfsdf'), 6, false);
    await drag(...(name.endsWith('backward') ? [right, left] : [left, right]));
    assert.match((await selection()).held || (await selection()).text, /sdfsdf/);
    row.selection = await selection();
    const prior = await exact();
    const start = Date.now(); await key(name.endsWith('backspace') ? 'Backspace' : 'Delete'); await ready();
    row.deleteMs = Date.now() - start;
    const after = await exact();
    row.refused = after === prior;
    assert.equal((row.selection.held || row.selection.text).split('\n').filter(Boolean).join('\n'),
      `${a}\nBindana\nrsDfsadf\nsdfsdf`);
    if (!row.refused) assertSplice(after, prior.replace(`- ${a}\n${ordered}\n`, ''), 'modified mixed deletion');
    if (name.startsWith('history-modified')) row.fixtureHash = digest(process.env.NATIVE_REPORT_MODIFIED);
    row.historyMode = await page(`visualListHistoryMode(${q(after)},${q(prior)})`);
    await page(`window.visualHistoryModes=[];window.visualHistoryTiming=[];for(const [object,name] of [[window,'renderMarkdown'],[window,'patchViewerDOM'],[visualSurface,'show']]){if(typeof object[name]!=='function')continue;const fn=object[name];object[name]=function(...args){const t=performance.now();const result=fn.apply(this,args);window.visualHistoryTiming.push({name,ms:performance.now()-t});return result;};}`);
    if (!row.refused) {
      const undo = Date.now(); await key('Z', 2); await ready(); row.undoMs = Date.now() - undo;
      assert.equal(await exact(), prior);
      const redo = Date.now(); await key('Y', 2); await ready(); row.redoMs = Date.now() - redo;
      row.historyModes = await page('window.visualHistoryModes');
      row.historyTiming = await page('window.visualHistoryTiming');
      assert.equal(await exact(), after);
    }
    row.probes = []; row.screenshots = [];
    row.fixture = name.startsWith('history-modified') ? 'U526386' : 'C526366';
    const probeStart = Date.now();
    for (const seconds of [1, 5, 10, 20]) {
      await delay(Math.max(0, seconds * 1000 - (Date.now() - probeStart)));
      const selector = cell(2, 0);
      await caret(selector, 0);
      const dispatch = Date.now(); await type('Q'); await ready(); await frames();
      const typed = Date.now() - dispatch;
      assert.match(await page(`${selector}.textContent`), /^Q/);
      const deletion = Date.now(); await key('Backspace'); await ready(); await frames();
      const deleted = Date.now() - deletion;
      assert.equal(await exact(), after);
      let paragraphSelector = paragraph('Passage 054, checkpoint 01');
      let paragraphText = await page(`${paragraphSelector}.textContent`), paragraphAt = after.indexOf(paragraphText);
      assert.ok(paragraphAt >= 0);
      const paragraphPoint = await point(paragraphSelector, 8); await frames(); await clickPoint(paragraphPoint);
      let paragraphCaret = await selection();
      const owns = () => page(`(()=>{const s=getSelection(),a=document.activeElement;return !!a&&a.matches('p[contenteditable=true]')&&a.contains(s.anchorNode)&&a.contains(s.focusNode);})()`);
      if (!await owns()) { await clickPoint(paragraphPoint); await frames(); paragraphCaret = await selection(); }
      row.paragraphCaret = { point: paragraphPoint, state: paragraphCaret };
      assert.ok(paragraphCaret.active?.includes('<p'), JSON.stringify(row.paragraphCaret));
      assert.ok(Number.isInteger(paragraphCaret.anchorOffset), JSON.stringify(row.paragraphCaret));
      assert.equal(await owns(), true, JSON.stringify(row.paragraphCaret));
      row.paragraphCaret.presentation = await page('visualSurface.capturePresentationSelection()');
      if (!row.paragraphCaret.presentation) {
        await clickPoint(paragraphPoint); await frames();
        row.paragraphCaret.presentation = await page('visualSurface.capturePresentationSelection()');
      }
      assert.ok(row.paragraphCaret.presentation, JSON.stringify(row.paragraphCaret));
      assert.ok(row.paragraphCaret.presentation, JSON.stringify(row.paragraphCaret));
      await page(`window.qaParagraphEvents=[];window.qaParagraphListener?.abort();window.qaParagraphListener=new AbortController();for(const type of ['keydown','beforeinput','input'])document.addEventListener(type,e=>{if(e.key?.toLowerCase()==='q'||type!=='keydown')window.qaParagraphEvents.push({type,key:e.key,data:e.data,input:e.inputType,trusted:e.isTrusted,target:e.target.tagName,focus:document.hasFocus(),composing:visualSurface?.composing,history:editorHistoryComposing(),owner:visualSurface?.owner===fileOpenSequence,hidden:document.querySelector('#wysiwyg-surface').hidden,edit:isEditMode,rendered:visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()});},{capture:true,signal:window.qaParagraphListener.signal});`);
      const paragraphDispatch = Date.now(); await type('Q'); await ready(); await frames();
      const paragraphTyped = Date.now() - paragraphDispatch;
      const paragraphOffset = paragraphAt + paragraphCaret.anchorOffset;
      row.paragraphAfter = { source: await exact(), dom: await page('document.activeElement?.textContent'),
        events: await page('window.qaParagraphEvents'), selection: await selection() };
      assertSplice(await exact(), after.slice(0, paragraphOffset) + 'Q' + after.slice(paragraphOffset), 'post-deletion paragraph Q');
      const paragraphDeletion = Date.now(); await key('Backspace'); await ready(); await frames();
      const paragraphDeleted = Date.now() - paragraphDeletion;
      assertSplice(await exact(), after, 'post-deletion paragraph Backspace');
      row.probes.push({ seconds, at: dispatch - probeStart, fromDelete: dispatch - start, typed, deleted,
        paragraphTyped, paragraphDeleted });
      const screenshot = `history-${name}-${zoom}-${row.sample ?? 'single'}-${seconds}`;
      row.screenshots.push(`${screenshot}.png`);
      await shot(screenshot);
    }
    assert.ok(row.deleteMs < 1000 && (row.refused || row.undoMs < 1000 && row.redoMs < 1000) &&
      row.probes.every(probe => probe.typed < 1000 && probe.deleted < 1000 &&
        probe.paragraphTyped < 1000 && probe.paragraphDeleted < 1000),
      JSON.stringify({ deleteMs: row.deleteMs, undoMs: row.undoMs, redoMs: row.redoMs, probes: row.probes }));
    assert.equal(row.refused, false, 'native mixed Delete refused; recovery probes retained');
  });
  await check('generic-code-history', async row => {
    const selector = paragraph('Passage 054, checkpoint 01');
    await caret(selector, 8);
    const before = await exact();
    row.caret = await selection();
    await click(control('code'));
    row.toolbar = await page(`({disabled:document.querySelector(${q(control('code'))})?.disabled,dialog:document.querySelector('#wysiwyg-surface dialog')?.open,status:document.querySelector('#wysiwyg-surface [role=status]')?.textContent})`);
    await wait('Code dialog', 'document.querySelector("#wysiwyg-surface dialog")?.open');
    await click('#wysiwyg-surface dialog button[type=submit]');
    await ready();
    const after = await exact();
    row.applied = after !== before;
    assert.equal(row.applied, true);
    assert.ok(!after.includes('```generic'));
    await shot(`generic-code-${zoom}-applied`);
    const times = [];
    for (const [name, operation, expected] of [
      ['toolbar-undo', () => click(control('undo')), before],
      ['toolbar-redo', () => click(control('redo')), after],
      ['keyboard-undo', () => key('Z', 2), before],
      ['keyboard-redo', () => key('Y', 2), after],
    ]) {
      const start = Date.now(); await operation(); await ready(); await frames();
      times.push({ name, ms: Date.now() - start, exact: await exact() === expected });
      assert.equal(await exact(), expected, name);
    }
    row.times = times;
    assert.ok(times.every(item => item.ms < 1000), JSON.stringify(times));
  });
  await check('advanced-locality', async row => {
    const entry = Date.now();
    await click(control('advanced'));
    await wait('Advanced', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
    row.entryMs = Date.now() - entry;
    assert.ok(row.entryMs < 1000, `Advanced entry ${row.entryMs}`);
    row.items = [];
    const cases = [['list', 'Bullet 020: inspect this entry before moving to the next block.'],
      ['table', 'Review row 005, field 02, review state pending'], ['mermaid', 'Intake check 00'],
      ['image', 'Markaloo logo'], ['seam', '## Lists and links']];
    for (const [kind, text] of cases) {
      const source = await exact(), at = source.indexOf(text);
      if (at < 0) { row.items.push({ kind, missing: true }); continue; }
      const position = kind === 'seam' ? source.indexOf('\n\n', at) + 1 : at + 1;
      await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${position},${position});window.qaAdvanced=[];window.visualAdvancedModes=[];window.qaHeading=viewer.querySelector('h1');window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
      await frames();
      const before = await page('({generation:renderGeneration,heading:viewer.querySelector("h1")===window.qaHeading})');
      const started = Date.now();
      if (kind === 'seam') {
        await key('Enter'); await type('Q'); await key('Enter');
      } else await type('Q');
      await ready();
      await frames();
      const after = await page('({generation:renderGeneration,heading:viewer.querySelector("h1")===window.qaHeading,mutations:window.qaAdvanced.length,roots:window.qaAdvanced.filter(e=>e.target==="viewer").length,rootNodes:window.qaAdvanced.filter(e=>e.target==="viewer").reduce((n,e)=>n+e.added+e.removed,0),modes:window.visualAdvancedModes.slice()})');
      row.items.push({ kind, ms: Date.now() - started, before, after });
      await shot(`advanced-${kind}-${zoom}`);
      await key('Z', 2); await ready();
    }
    for (const item of row.items) {
      assert.equal(item.after.heading, true, item.kind);
      assert.equal(item.after.generation - item.before.generation, 1, item.kind);
      assert.ok(item.after.roots <= 1 && item.after.rootNodes <= 4, `${item.kind}: ${JSON.stringify(item.after)}`);
    }
  });
  await check('advanced-single-seam', async row => {
    await advanced();
    const source = await exact(), heading = source.indexOf('## Lists and links');
    const at = source.indexOf('\n\n', heading) + 1;
    assert.ok(heading >= 0 && at > heading);
    assert.ok(source.slice(heading, at + 80).includes('Bullet 001'));
    row.native = await rawCaret(at);
    await page(`window.qaAdvanced=[];window.visualAdvancedModes=[];window.qaHeading=viewer.querySelector('h1');window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
    await frames();
    const start = Date.now(); await type('Q'); await ready(); await frames();
    row.ms = Date.now() - start;
    row.after = await page('({heading:viewer.querySelector("h1")===window.qaHeading,roots:window.qaAdvanced.filter(e=>e.target==="viewer").length,rootNodes:window.qaAdvanced.filter(e=>e.target==="viewer").reduce((n,e)=>n+e.added+e.removed,0),modes:window.visualAdvancedModes.slice()})');
    assert.equal(await exact(), source.slice(0, at) + 'Q' + source.slice(at));
    assert.equal(row.after.heading, true);
    assert.equal(row.after.roots, 0);
    assert.equal(row.after.rootNodes, 0);
    assert.ok(row.after.modes.includes('seam-local'));
  });
  await check('advanced-seam-sequence', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('\n\n', source.indexOf('## Lists and links')) + 1;
    row.native = await rawCaret(at);
    await page(`window.qaAdvanced=[];window.visualAdvancedModes=[];window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
    row.steps = [];
    const step = async (name, action, expected) => {
      await page('window.qaAdvanced=[];window.visualAdvancedModes=[]');
      const pre = await page(`(()=>{const p=visualRendered,edit=advancedPlainParagraph(p,${q(expected)});return {edit:edit&&{from:edit.block.from,to:edit.block.to,text:edit.text},scroll:editorScroll.matchesSource(p.source),blocks:p.blocks.filter(b=>b.type==='heading'&&b.body.textContent==='Lists and links'||b.type==='paragraph'&&b.body.textContent==='Q'||b.type==='list'&&b.body.textContent.includes('Bullet 001')).map(b=>({type:b.type,from:b.from,to:b.to,text:b.body.textContent.slice(0,15)}))};})()`);
      const start = Date.now(); await action(); await ready(); await frames();
      const state = await page('({roots:window.qaAdvanced.filter(e=>e.target==="viewer").length,rootNodes:window.qaAdvanced.filter(e=>e.target==="viewer").reduce((n,e)=>n+e.added+e.removed,0),modes:window.visualAdvancedModes.slice()})');
      row.steps.push({ name, ms: Date.now() - start, pre, ...state });
      assert.equal(await exact(), expected, name);
      assert.equal(state.roots, 0, name);
      assert.equal(state.rootNodes, 0, name);
      assert.ok(state.modes.includes('seam-local'), name);
    };
    const single = source.slice(0, at) + 'Q' + source.slice(at);
    const qx = source.slice(0, at) + 'QX' + source.slice(at);
    const space = source.slice(0, at) + 'QX ' + source.slice(at);
    await step('first', () => type('Q'), single);
    await delay(900);
    await step('second', () => type('X'), qx);
    await step('undo', () => key('Z', 2), single);
    await step('redo', () => key('Y', 2), qx);
    await step('space', () => type(' '), space);
    await step('space-backspace', () => key('Backspace'), qx);
    await step('backspace', () => key('Backspace'), single);
    await step('final-backspace', () => key('Backspace'), source);
  });
  await check('advanced-mermaid-paused', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1;
    await rawCaret(at);
    await page(`window.qaAdvanced=[];window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
    const step = async (name, action, expected) => {
      await page('window.qaAdvanced=[]');
      const start = Date.now(); await action(); await ready(); await frames();
      const roots = await page('window.qaAdvanced.filter(e=>e.target==="viewer").length');
      row[name] = { ms: Date.now() - start, roots };
      if (name === 'undo') row.debug = await page(`(()=>{const p=visualRendered;return {source:p.source.slice(195980,196015),blocks:p.blocks.filter(b=>b.from>195960&&b.from<196030).map(b=>({type:b.type,from:b.from,to:b.to,text:b.body.textContent.slice(0,20)})),expected:${q(expected)}.slice(195980,196015),entry:advancedPosition&&{source:advancedPosition.source.slice(195980,196015)},generation:renderGeneration};})()`);
      assert.equal(await exact(), expected, name);
      assert.equal(roots, 0, name);
    };
    const enter = source.slice(0, at) + '\n' + source.slice(at);
    const single = source.slice(0, at) + '\nQ' + source.slice(at);
    const qx = source.slice(0, at) + '\nQX' + source.slice(at);
    await step('enter', () => key('Enter'), enter);
    await delay(450);
    await step('q', () => type('Q'), single);
    await delay(450);
    await step('x', () => type('X'), qx);
    await delay(450);
    await step('backspace', () => key('Backspace'), single);
    await step('undo', () => key('Z', 2), source);
    await delay(450);
    await step('redo', () => key('Y', 2), single);
  });
  await check('advanced-mermaid-middle', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1;
    await rawCaret(at); await key('Enter'); await type('Q'); await key('Enter'); await ready();
    const base = await exact(), start = base.indexOf('\nQ\n', at);
    await rawCaret(start + 2); await type('X'); await ready();
    const qx = await exact(), qAt = qx.indexOf('\nQX\n', at);
    await rawCaret(qAt + 1); await type('A'); await ready();
    assert.equal(await exact(), qx.slice(0, qAt + 1) + 'A' + qx.slice(qAt + 1));
    row.middle = await page(`visualRendered.blocks.find(b=>b.type==='paragraph'&&b.from===${qAt+1})?.body.textContent`);
    assert.equal(row.middle, 'AQX');
    await rawCaret(qAt + 2); await key('Delete'); await ready();
    assert.equal(await exact(), qx.slice(0, qAt + 1) + 'A' + qx.slice(qAt + 2));
    row.deleted = await page(`visualRendered.blocks.find(b=>b.type==='paragraph'&&b.from===${qAt+1})?.body.textContent`);
    assert.equal(row.deleted, 'AX');
  });
  await check('advanced-mermaid-characters', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1;
    await rawCaret(at); await key('Enter'); await type('Q'); await key('Enter'); await ready();
    const base = await exact(), start = base.indexOf('\nQ\n', at);
    await rawCaret(start + 2);
    row.items = [];
    let offset = start + 2;
    for (const char of [' ', '1', '.']) {
      await delay(450);
      const before = await exact();
      await page('window.qaAdvanced=[];window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==="childList").map(e=>({target:e.target.id||e.target.tagName}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});');
      const begin = Date.now(); await type(char); await ready(); await frames();
      const roots = await page('window.qaAdvanced.filter(e=>e.target==="viewer").length');
      const target = await page(`visualRendered.blocks.find(b=>b.type==='paragraph'&&b.from===${start+1})?.body.textContent`);
      row.items.push({ char, ms: Date.now() - begin, roots, target });
      if (char === '.') row.debug = await page(`(()=>{const p=visualRendered;return {blocks:p.blocks.filter(b=>b.type==='paragraph'&&b.from>${start-10}&&b.from<${start+10}).map(b=>({from:b.from,to:b.to,text:b.body.textContent})),modes:window.visualAdvancedModes};})()`);
      assert.equal(await exact(), before.slice(0, offset) + char + before.slice(offset));
      assert.equal(roots, 0);
      assert.equal(target, before.slice(start + 1, offset) + char);
      offset++;
    }
  });
  await check('advanced-mermaid-replacement', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1;
    await rawCaret(at); await key('Enter'); await type('QX'); await key('Enter'); await ready();
    const before = await exact(), start = before.indexOf('\nQX\n', at) + 2;
    await rawCaret(start);
    await key('ArrowRight', 8);
    await type('YZ'); await ready();
    assert.equal(await exact(), before.slice(0, start) + 'YZ' + before.slice(start + 1));
    row.text = await page(`visualRendered.blocks.find(b=>b.type==='paragraph'&&b.from===${start-1})?.body.textContent`);
    assert.equal(row.text, 'QYZ');
  });
  await check('advanced-mermaid-final-delete', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1;
    await rawCaret(at); await key('Enter'); await type('Q'); await key('Enter'); await ready();
    const before = await exact(), start = before.indexOf('\nQ\n', at);
    await rawCaret(start + 2); await key('Backspace'); await ready();
    assert.equal(await exact(), before.slice(0, start + 1) + before.slice(start + 2));
    row.count = await page(`visualRendered.blocks.filter(b=>b.type==='paragraph'&&b.from===${start+1}).length`);
    assert.equal(row.count, 0);
  });
  for (const [name, input, replace, selector, value] of [
    ['bullet', '- ', false, 'li', 'Q'],
    ['numbered', '1. ', false, 'li', 'Q'],
    ['url', 'https://example.invalid', true, 'a', 'https://example.invalid'],
    ['emoji', ':smile:', true, 'p', '😄'],
    ['escape', '\\*', false, 'p', '*Q'],
    ['entity', '&amp;', false, 'p', '&Q'],
  ]) {
    await check(`advanced-mermaid-semantic-${name}`, async row => {
      await advanced();
      const source = await exact(), at = source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1;
      await rawCaret(at); await key('Enter'); await type('Q'); await key('Enter'); await ready();
      const before = await exact(), start = before.indexOf('\nQ\n', at) + 1;
      await rawCaret(start);
      if (replace) await key('ArrowRight', 8);
      await type(input); await ready(); await frames();
      const expected = before.slice(0, start) + input + before.slice(start + Number(replace));
      const actual = await exact();
      assert.equal(actual.slice(start - 8, start + input.length + 8), expected.slice(start - 8, start + input.length + 8));
      assert.equal(actual, expected);
      row.text = await page(`(()=>{const p=visualRendered,b=p.blocks.find(b=>b.type!=='mermaid'&&b.from<=${start}&&${start}<b.to);const n=b?.body.matches(${q(selector)})?b.body:b?.body.querySelector(${q(selector)});return {type:b?.type,text:n?.textContent,href:n?.getAttribute('href')};})()`);
      assert.equal(row.text.text, value);
      if (name === 'url') assert.equal(row.text.href, input);
      if (name === 'bullet' || name === 'numbered') assert.equal(row.text.type, 'list');
    });
  }
  await check('advanced-native-caret', async row => {
    await advanced();
    await delay(800);
    const source = await exact();
    const p = await page(`(()=>{const e=markdownEditor,style=getComputedStyle(e),r=e.getBoundingClientRect(),c=document.createElement('canvas').getContext('2d');c.font=style.font;const scale=e.currentCSSZoom;const p={x:Math.round(r.left+(parseFloat(style.paddingLeft)+c.measureText('# M').width-1)*scale),y:Math.round(r.top+(parseFloat(style.paddingTop)+parseFloat(style.lineHeight)/2)*scale)};return {...p,rect:r.toJSON(),scale,font:style.font,hit:document.elementFromPoint(p.x,p.y)?.id};})()`);
    row.point = p;
    await clickPoint(p);
    row.caret = await page('({start:markdownEditor.selectionStart,end:markdownEditor.selectionEnd,active:document.activeElement.id})');
    assert.equal(row.caret.active, 'markdownEditor');
    assert.equal(row.caret.start, 3);
    assert.equal(row.caret.end, 3);
    await type('Q'); await ready();
    assert.equal(await exact(), source.slice(0, 3) + 'Q' + source.slice(3));
  });
  await check('advanced-ordinary-ready', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('Passage 054, checkpoint 01');
    await wait('ready Advanced scroll map', 'editorScroll.matchesSource(window.CustomTabs.snapshotExactEditorContent())');
    row.native = await rawCaret(at);
    await page(`window.qaAdvanced=[];window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
    const start = Date.now(); await type('Q'); await ready(); await frames(); row.ms = Date.now() - start;
    row.roots = await page('window.qaAdvanced.filter(e=>e.target==="viewer").length');
    assert.equal(await exact(), source.slice(0, at) + 'Q' + source.slice(at));
    assert.equal(row.roots, 0);
  });
  for (const kind of ['table-gap', 'image-gap', 'mermaid-gap', 'mermaid-inside', 'ordinary-space']) {
    await check(`advanced-${kind}`, async row => {
      await advanced();
      const source = await exact();
      const loc = kind === 'table-gap' ? source.indexOf('\n\n| Field 01', source.indexOf('## Tables')) + 1 :
        kind === 'image-gap' ? source.indexOf('\n\n![', source.indexOf('## Images')) + 1 :
        kind === 'mermaid-gap' ? source.indexOf('\n\n```mermaid', source.indexOf('```mermaid', source.indexOf('## Diagrams')) + 1) + 1 :
        kind === 'mermaid-inside' ? source.indexOf('Intake check 00') + 5 :
        source.indexOf('Passage 054, checkpoint 01') + 7;
      assert.ok(loc > 0, `${kind}: target not found`);
      await wait('ready Advanced scroll map', 'editorScroll.matchesSource(window.CustomTabs.snapshotExactEditorContent())');
      row.native = await rawCaret(loc);
      if (kind === 'mermaid-gap') {
        row.seam = await page(`(()=>{const p=visualRendered,s=${q(source)},at=${loc},r=p.blocks.find(b=>b.from>=at+1),l=p.blocks.findLast(b=>b.to<=at-1);const slot=projectedImageInsertionSlot(l,r,null);return {at,around:s.slice(at-15,at+15),left:l&&{type:l.type,from:l.from,to:l.to,tag:l.body.tagName},right:r&&{type:r.type,from:r.from,to:r.to,tag:r.body.tagName},slot:slot&&{parent:slot.parent?.tagName,reference:slot.reference?.tagName,left:slot.left?.tagName,right:slot.right?.tagName}};})()`);
      }
      await page(`window.qaAdvanced=[];window.visualAdvancedModes=[];window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
      const start = Date.now();
      if (kind.endsWith('gap')) { await key('Enter'); await type('Q'); await key('Enter'); }
      else if (kind === 'ordinary-space') await type(' ');
      else await type('Q');
      await ready(); await frames();
      row.ms = Date.now() - start;
      row.roots = await page('window.qaAdvanced.filter(e=>e.target==="viewer").length');
      row.rootNodes = await page('window.qaAdvanced.filter(e=>e.target==="viewer").reduce((n,e)=>n+e.added+e.removed,0)');
      row.modes = await page('window.visualAdvancedModes.slice()');
      const inserted = kind.endsWith('gap') ? '\nQ\n' : kind === 'ordinary-space' ? ' ' : 'Q';
      assert.equal(await exact(), source.slice(0, loc) + inserted + source.slice(loc));
      if (kind.endsWith('gap') || kind === 'ordinary-space') assert.equal(row.roots, 0, kind);
      if (kind === 'mermaid-inside') assert.ok(row.roots <= 1 && row.rootNodes <= 4, kind);
      await shot(`advanced-${kind}-${zoom}`);
    });
  }
  await check('advanced-mermaid-inside-event', async row => {
    await advanced();
    const source = await exact(), loc = source.indexOf('Intake check 00') + 5;
    assert.ok(loc > 5);
    await wait('ready Advanced scroll map', 'editorScroll.matchesSource(window.CustomTabs.snapshotExactEditorContent())');
    row.native = await rawCaret(loc);
    const selector = `visualRendered.blocks.find(b=>b.type==='mermaid'&&b.from<=${loc}&&${loc}<=b.to)?.body`;
    assert.equal(await page(`!!${selector}`), true);
    await page(`window.qaMermaidSvg=${selector}.querySelector('svg')`);
    row.labelDiagnostics = await page(`(()=>{const pre=${selector},svg=pre.querySelector('svg'),nodes=[...svg.querySelectorAll('g.node')].filter(n=>n.id.includes('n0'));return {svg:!!svg,nodes:nodes.map(n=>{const label=n.querySelector('.nodeLabel')||n.querySelector('text'),rect=n.querySelector('rect'),foreign=label?.closest('foreignObject'),s=label&&getComputedStyle(label),c=document.createElement('canvas').getContext('2d');if(s)c.font=s.font||s.fontSize+' '+s.fontFamily;return {id:n.id,label:label?.textContent,tag:label?.tagName,font:s?.font,labelWidth:label?.getBoundingClientRect().width,nodeWidth:rect?.getBoundingClientRect().width,foreignWidth:foreign?.width?.baseVal?.value,rectWidth:rect?.width?.baseVal?.value,scale:label?.currentCSSZoom,old:c?.measureText('Intake check 00').width,next:c?.measureText('IntakQe check 00').width};})};})()`);
    await page(`(()=>{for(const [object,name,fn] of window.qaMermaidWrapped??[])object[name]=fn;window.qaMermaidWrapped=[];window.qaMermaidPhases=[];for(const [object,name,label] of [[window,'patchAdvancedMermaid','patch'],[window,'queueMermaidWork','queue'],[window,'measureMermaidAtDocumentScale','measure'],[window.mermaid,'run','mermaid.run']]){if(!object||typeof object[name]!=='function')continue;const fn=object[name];window.qaMermaidWrapped.push([object,name,fn]);object[name]=function(...args){const start=performance.now();window.qaMermaidPhases.push({name:label,phase:'start',t:start});const result=fn.apply(this,args);if(result&&typeof result.then==='function')return result.finally(()=>window.qaMermaidPhases.push({name:label,phase:'end',t:performance.now()}));window.qaMermaidPhases.push({name:label,phase:'end',t:performance.now()});return result;};}})()`);
    const start = Date.now();
    const timing = await nativeActionTiming('Q', async () => {
      await type('Q'); row.rawInput = Date.now() - start;
    }, selector, 'mermaid');
    row.ms = Date.now() - start; row.event = timing.response; row.raf = timing.raf; row.keyRaf = timing.keyRaf;
    row.roots = timing.roots; row.generation = timing.generation;
    row.phases = await page('window.qaMermaidPhases');
    row.mounted = await page(`window.qaMermaidSvg===${selector}.querySelector('svg')`);
    row.mermaidRuns = row.phases.filter(phase => phase.name === 'mermaid.run' && phase.phase === 'start').length;
    row.fit = await mermaidLabelFit(loc, 'IntakQe check 00');
    assertSplice(await exact(), source.slice(0, loc) + 'Q' + source.slice(loc), 'Mermaid exact raw edit');
    assert.ok(row.rawInput < 200 && row.raf < 100, JSON.stringify(row));
    row.gate = { rawInput: 200, previewMutation: 600, mutationToRaf: 100, previewPass: row.event <= 600 };
    if (!official) {
      assert.equal(row.mounted, true);
      assert.equal(row.mermaidRuns, 0);
      assert.equal(row.fit.text, row.fit.expected);
      assert.equal(row.fit.fits, true);
      assert.equal(row.fit.nodeFits, true);
      assert.equal(row.fit.centered, true);
    }
    if (samples < 5 && !row.gate.previewPass) {
      row.failure = true; row.error = `Mermaid preview mutation ${row.event}ms exceeds 600ms`;
    }
    await page(`(()=>{const pre=${selector},svg=pre.querySelector('svg'),node=[...svg.querySelectorAll('g.node')].find(n=>n.id.includes('-n0-'));node?.scrollIntoView({block:'center',inline:'center',behavior:'instant'});})()`);
    const screenshot = `advanced-mermaid-inside-event-${zoom}-${row.sample ?? 'single'}`;
    row.screenshot = `${screenshot}.png`;
    await shot(screenshot);
    if (row.fit?.node?.height > 0) {
      const clip = `${screenshot}-node`;
      row.nodeScreenshot = `${clip}.png`;
      await shotClip(clip, row.fit.node);
    }
  });
  await check('advanced-mermaid-overflow', async row => {
    await advanced();
    const source = await exact(), at = source.indexOf('Intake check 00');
    assert.ok(at >= 0);
    await rawCaret(at);
    await page(`window.qaMermaidSvg=visualRendered.blocks.find(b=>b.type==='mermaid'&&b.from<=${at}&&${at}<=b.to)?.body.querySelector('svg');window.qaMermaidPhases=[];for(const [object,name,label] of [[window,'patchAdvancedMermaid','patch'],[window,'queueMermaidWork','queue'],[window,'measureMermaidAtDocumentScale','measure'],[window.mermaid,'run','mermaid.run']]){if(!object||typeof object[name]!=='function')continue;const fn=object[name];object[name]=function(...args){window.qaMermaidPhases.push({name:label,phase:'start',t:performance.now()});const result=fn.apply(this,args);if(result&&typeof result.then==='function')return result.finally(()=>window.qaMermaidPhases.push({name:label,phase:'end',t:performance.now()}));window.qaMermaidPhases.push({name:label,phase:'end',t:performance.now()});return result;};}`);
    const replacement = 'Intake check 00 with a deliberately much wider label that cannot fit the mounted node';
    for (let index = 0; index < 'Intake check 00'.length; index++) await key('ArrowRight', 8);
    await type(replacement);
    await ready(); await frames();
    row.source = await exact();
    assertSplice(row.source, source.slice(0, at) + replacement + source.slice(at + 'Intake check 00'.length), 'Mermaid overflow exact source');
    row.rendered = await page(`(()=>{const pre=visualRendered.blocks.find(b=>b.type==='mermaid'&&b.from<=${at}&&${at}<=b.to)?.body;return [...pre.querySelectorAll('.nodeLabel')].some(n=>n.textContent===${q(replacement)});})()`);
    assert.equal(row.rendered, true);
    row.phases = await page('window.qaMermaidPhases');
    row.mermaidRuns = row.phases.filter(phase => phase.name === 'mermaid.run' && phase.phase === 'start').length;
    row.mounted = await page(`window.qaMermaidSvg===visualRendered.blocks.find(b=>b.type==='mermaid'&&b.from<=${at}&&${at}<=b.to)?.body.querySelector('svg')`);
    row.fit = await mermaidLabelFit(at, replacement);
    assert.equal(row.mermaidRuns > 0, true);
    assert.equal(row.mounted, false);
    assert.equal(row.fit.text, replacement);
    assert.equal(row.fit.fits, true);
    assert.equal(row.fit.nodeFits, true);
    assert.equal(row.fit.centered, true);
  });
  await check('raw-table-first-usable', async row => {
    const start = Date.now(); await advanced();
    row.entry = Date.now() - start;
    const source = await exact(), at = source.lastIndexOf('Duplicate row 001, field 01, review state pending') + 12;
    row.native = await rawCaret(at, 0);
    const keyStart = Date.now(); await type('Q');
    const inserted = await exact(); row.input = Date.now() - keyStart;
    assertSplice(inserted, source.slice(0, at) + 'Q' + source.slice(at), 'first usable Raw Q');
    row.endpoint = 'first usable native caret; no fixed 800ms wait';
    assert.ok(row.input < 200, JSON.stringify(row));
  });
  await check('raw-table-latency', async row => {
    if (samples > 1) { await delay(800); await visual(); }
    assert.equal(await page('!!editorPanel.getClientRects().length'), false);
    await page(`(()=>{window.qaAdvancedEntry={trigger:null,visible:null};window.qaAdvancedEntryObserver?.disconnect();window.qaAdvancedEntryListener?.abort();window.qaAdvancedEntryListener=new AbortController();const record=()=>{if(window.qaAdvancedEntry.trigger!==null&&window.qaAdvancedEntry.visible===null&&editorPanel.getClientRects().length)window.qaAdvancedEntry.visible=performance.now();};window.qaAdvancedEntryObserver=new MutationObserver(record);window.qaAdvancedEntryObserver.observe(editorPanel,{attributes:true,subtree:false});window.qaAdvancedEntryObserver.observe(contentWrapper,{attributes:true,subtree:false});document.addEventListener('click',e=>{if(e.target.closest?.('[data-action=advanced]')){window.qaAdvancedEntry.trigger=performance.now();record();requestAnimationFrame(record);}},{capture:true,signal:window.qaAdvancedEntryListener.signal});})()`);
    const start = Date.now();
    await advanced();
    row.driverEntry = Date.now() - start;
    const event = await page('window.qaAdvancedEntry');
    assert.ok(Number.isFinite(event.trigger) && Number.isFinite(event.visible), JSON.stringify(event));
    row.entry = Math.round((event.visible - event.trigger) * 10) / 10;
    await wait('Advanced split layout', 'contentWrapper.classList.contains("split-view")');
    row.layout = Date.now() - start;
    const source = await exact(), at = source.lastIndexOf('Duplicate row 001, field 01, review state pending') + 12;
    await rawCaret(at);
    await page(`window.qaAdvanced=[];window.qaObserver?.disconnect();window.qaObserver=new MutationObserver(entries=>window.qaAdvanced.push(...entries.filter(e=>e.type==='childList').map(e=>({target:e.target.id||e.target.tagName,added:e.addedNodes.length,removed:e.removedNodes.length}))));window.qaObserver.observe(viewer,{childList:true,subtree:true});`);
    const keyStart = Date.now(); await type('Q');
    const inserted = await exact();
    row.input = Date.now() - keyStart;
    row.inputEndpoint = 'post-layout; fixed rawCaret settle retained as control';
    assertSplice(inserted, source.slice(0, at) + 'Q' + source.slice(at), 'Raw immediate key');
    await ready(); await frames(); row.edit = Date.now() - keyStart;
    row.roots = await page('window.qaAdvanced.filter(e=>e.target==="viewer").length');
    assert.equal(await exact(), source.slice(0, at) + 'Q' + source.slice(at));
    assert.equal(row.roots, 0);
    assert.ok(row.entry < 1000 && row.input < 200 && row.edit < 1000, JSON.stringify(row));
  });
  assert.deepEqual(verify(root), originals);
  assert.deepEqual(runtime, [], 'native runtime errors');
  if (process.env.NATIVE_REPORT_CASE) {
    const unknown = process.env.NATIVE_REPORT_CASE.split(',').filter(name => !rows.some(row => row.name === name));
    if (unknown.length) throw new Error(`Unknown native case: ${unknown.join(',')}`);
  }
  if (samples > 1) {
    const groups = new Map();
    for (const row of rows) {
      const name = row.name;
      const values = Array.isArray(row.samples) ? row.samples : [row];
      for (const sample of values) for (const metric of ['ms', 'enter', 'first', 'last', 'enterEvent', 'firstEvent', 'lastEvent', 'enterRaf', 'firstRaf', 'lastRaf', 'entry', 'input', 'edit', 'event', 'raf']) {
        if (!Number.isFinite(sample[metric])) continue;
        const key = metric === 'ms' ? name : `${name}.${metric}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(sample[metric]);
      }
    }
    const summary = Object.fromEntries([...groups].map(([name, values]) => [name, statistics(values)]));
    fs.writeFileSync(path.join(out, 'timing-summary.json'), JSON.stringify(summary, null, 2));
    for (const [name, result] of Object.entries(summary)) {
      if ((name.startsWith('list-latency-') || name.startsWith('paragraph-latency-')) &&
          result.n >= 5) {
        const eventMetric = name.endsWith('Event');
        const outerMetric = name.endsWith('.enter') || name.endsWith('.first') || name.endsWith('.last');
        if (outerMetric) continue;
        result.gate = { p50: 100, p95: 200, pass: result.p50 <= 100 && result.p95 <= 200,
          endpoint: eventMetric ? 'trusted key to intended target mutation' : 'intended target mutation to next RAF' };
        if (result.gate.pass) continue;
        for (const row of rows.filter(row => name.startsWith(row.name))) {
          row.status = 'FAIL'; row.error = `${name}: p50 ${result.p50}, p95 ${result.p95}`;
        }
      }
      if (name === 'raw-table-latency.input' && result.n >= 5) {
        result.gate = { p50: 100, p95: 200, pass: result.p50 <= 100 && result.p95 <= 200 };
        if (!result.gate.pass) for (const row of rows.filter(row => row.name === 'raw-table-latency')) {
          row.status = 'FAIL'; row.error = `${name}: p50 ${result.p50}, p95 ${result.p95}`;
        }
      }
      if (name === 'raw-table-latency.entry' && result.n >= 5) {
        result.gate = { p50: 300, p95: 500, pass: result.p50 <= 300 && result.p95 <= 500 };
        if (!result.gate.pass) for (const row of rows.filter(row => row.name === 'raw-table-latency')) {
          row.status = 'FAIL'; row.error = `${name}: p50 ${result.p50}, p95 ${result.p95}`;
        }
      }
      if (name === 'advanced-mermaid-inside-event.event' && result.n >= 5) {
        result.gate = { p50: 500, p95: 600, pass: result.p50 <= 500 && result.p95 <= 600 };
        if (!result.gate.pass) for (const row of rows.filter(row => row.name === 'advanced-mermaid-inside-event')) {
          row.status = 'FAIL'; row.error = `${name}: p50 ${result.p50}, p95 ${result.p95}`;
        }
      }
    }
    fs.writeFileSync(path.join(out, 'timing-summary.json'), JSON.stringify(summary, null, 2));
    write();
  }
}

function archiveHeader(input) {
  const size = input.readUInt32LE(12);
  const json = input.toString('utf8', 16, 16 + size).replace(/\0+$/, '');
  return { size, json, header: JSON.parse(json), base: 8 + input.readUInt32LE(4) };
}

function extract(source, destination) {
  const input = fs.readFileSync(source);
  const { header, base } = archiveHeader(input);
  function visit(node, directory) {
    for (const [name, entry] of Object.entries(node.files || {})) {
      const target = path.join(directory, name);
      if (entry.files) {
        fs.mkdirSync(target, { recursive: true });
        visit(entry, target);
      } else if (entry.link) {
        fs.symlinkSync(entry.link, target, 'dir');
      } else {
        fs.writeFileSync(target, input.subarray(base + Number(entry.offset), base + Number(entry.offset) + entry.size));
      }
    }
  }
  fs.mkdirSync(destination, { recursive: true });
  visit(header, destination);
}

function repack(source, destination, overrides) {
  const input = fs.readFileSync(source), { header, base } = archiveHeader(input);
  const contents = [];
  let offset = 0;
  function visit(node, prefix = '') {
    for (const [name, entry] of Object.entries(node.files || {})) {
      const file = prefix + name;
      if (entry.files) visit(entry, file + '/');
      else if (!entry.link) {
        const data = overrides[file] ? fs.readFileSync(overrides[file]) :
          input.subarray(base + Number(entry.offset), base + Number(entry.offset) + entry.size);
        entry.size = data.length; entry.offset = String(offset);
        contents.push(data); offset += data.length;
      }
    }
  }
  visit(header);
  const json = Buffer.from(JSON.stringify(header));
  const size = json.length;
  const head = Buffer.alloc(17 + size);
  head.writeUInt32LE(4, 0); head.writeUInt32LE(size + 9, 4);
  head.writeUInt32LE(size + 5, 8); head.writeUInt32LE(size, 12);
  json.copy(head, 16);
  fs.writeFileSync(destination, Buffer.concat([head, ...contents]));
}

if (process.argv.includes('--extract')) {
  extract(process.argv[process.argv.indexOf('--extract') + 1], process.argv[process.argv.indexOf('--extract') + 2]);
} else if (process.argv.includes('--repack')) {
  const index = process.argv.indexOf('--repack');
  const overrides = Object.fromEntries(Object.entries({
    'src/renderer.js': process.env.NATIVE_REPORT_RENDERER,
    'src/editor-scroll.js': process.env.NATIVE_REPORT_SCROLL,
    'src/inline-formatting.js': process.env.NATIVE_REPORT_INLINE,
    'src/custom-performance.js': process.env.NATIVE_REPORT_PERFORMANCE,
    'src/styles.css': process.env.NATIVE_REPORT_STYLES,
    'poc/wysiwyg/markaloo.css': process.env.NATIVE_REPORT_VISUAL_STYLES,
    'poc/wysiwyg/markaloo.mjs': process.env.NATIVE_REPORT_SURFACE,
    'poc/wysiwyg/source.mjs': process.env.NATIVE_REPORT_SOURCE,
  }).filter(([, value]) => value));
  repack(process.argv[index + 1], process.argv[index + 2], overrides);
} else main().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => {
  await closeTrial();
  if (rows.some(row => row.status !== 'PASS' && row.status !== 'BASELINE' && row.status !== 'UNVERIFIED')) process.exitCode = 1;
});
