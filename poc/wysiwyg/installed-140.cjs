'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const scenario = require('./editor-140.cjs');

const executable = process.env.MARKALOO_PREVIEW_EXE;
const evidence = process.env.MARKALOO_INSTALLED_140_EVIDENCE;
const fixture = process.env.MARKALOO_INSTALLED_140_FIXTURE;
const zoom = process.env.MARKALOO_FOLLOWUP_SCALE === '1' ? 1 : process.env.MARKALOO_INSTALLED_140_CONTROL === '100' ? 1 : 1.4;
if (!executable || !evidence || !path.isAbsolute(executable) || !path.isAbsolute(evidence)) {
  throw new Error('Set MARKALOO_PREVIEW_EXE and MARKALOO_INSTALLED_140_EVIDENCE to absolute paths');
}
fs.mkdirSync(evidence, { recursive: true });
const file = fixture || path.join(evidence, 'editor-140.md');
if (fixture) {
  const profile = path.join(process.env.APPDATA, 'Markaloo Visual Preview');
  if (fs.existsSync(profile)) fs.renameSync(profile, path.join(evidence, `profile-before-${Date.now()}`));
} else fs.writeFileSync(file, scenario.fixture);
const port = 9237, endpoint = `http://127.0.0.1:${port}`;
const child = spawn(executable, ['--no-sandbox', `--force-device-scale-factor=${zoom}`,
  `--remote-debugging-port=${port}`, file], { stdio: 'ignore' });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const q = JSON.stringify;
let socket, next = 0;
const pending = new Map();
async function command(method, params = {}) {
  const id = ++next;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const response = await fetch(`${endpoint}/json/list`);
      const entry = (await response.json()).find(item => item.type === 'page' && item.webSocketDebuggerUrl);
      if (entry) return entry;
    } catch (error) { if (child.exitCode !== null) throw error; }
    await delay(100);
  }
  throw new Error('Installed application did not expose its native page');
}
async function page(expression) {
  const response = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}
const frame = () => page('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
async function waitPage(label, expression, timeout = 12000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (await page(expression)) return;
    await delay(35);
  }
  throw new Error(`Timed out: ${label}`);
}
const action = name => `#wysiwyg-surface [data-action="${name}"]`;
const click = selector => page(`(() => { const el=document.querySelector(${q(selector)});
  if (!el || el.disabled) throw new Error('Missing control'); el.click(); })()`);
async function pointer(selector, { scroll = true } = {}) {
  const point = await page(`(() => { const el=document.querySelector(${q(selector)});
    if (${scroll} || el.getBoundingClientRect().top<0) el.scrollIntoView({block:'center',behavior:'instant'}); const r=el.getBoundingClientRect();
    const point={x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};
    const hit=document.elementFromPoint(point.x,point.y);
    if (!el.contains(hit)) throw new Error('Native pointer target is not hit: '+${q(selector)}+' '+JSON.stringify({point,hit:hit?.outerHTML?.slice(0,150),rect:r.toJSON()}));
    return point; })()`);
  await win.webContents.sendInputEvent({ type: 'mouseMoved', ...point });
  await win.webContents.sendInputEvent({ type: 'mouseDown', ...point, button: 'left', clickCount: 1 });
  await win.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: 1 });
  await frame();
}
async function drag(start, end) {
  await win.webContents.sendInputEvent({ ...start, type: 'mouseDown', button: 'left', clickCount: 1 });
  await win.webContents.sendInputEvent({ x: Math.round((start.x + end.x) / 2), y: Math.round((start.y + end.y) / 2),
    type: 'mouseMove', modifiers: ['leftButtonDown'] });
  await frame();
  await win.webContents.sendInputEvent({ ...end, type: 'mouseMove', modifiers: ['leftButtonDown'] });
  await frame();
  await win.webContents.sendInputEvent({ ...end, type: 'mouseUp', button: 'left', clickCount: 1 });
  await frame();
}
const keys = { Enter: [13, 'Enter'], Backspace: [8, 'Backspace'], Delete: [46, 'Delete'], Escape: [27, 'Escape'],
  F: [70, 'f'], Z: [90, 'z'], Y: [89, 'y'], B: [66, 'b'], I: [73, 'i'], U: [85, 'u'], S: [83, 's'],
  r: [82, 'r'],
  ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'] };
const win = { webContents: {
  async sendInputEvent(event) {
    if (event.type === 'mouseWheel') {
      await command('Input.dispatchMouseEvent', { type: 'mouseWheel', x: event.x, y: event.y,
        deltaX: event.deltaX || 0, deltaY: event.deltaY || 0 });
    } else if (event.type === 'mouseDown' || event.type === 'mouseUp' || event.type === 'mouseMoved' || event.type === 'mouseMove') {
      await command('Input.dispatchMouseEvent', { type: event.type === 'mouseDown' ? 'mousePressed' :
        event.type === 'mouseUp' ? 'mouseReleased' : 'mouseMoved',
        x: event.x, y: event.y, ...(event.type === 'mouseMoved' || event.type === 'mouseMove' ?
          { buttons: event.buttons || (event.modifiers?.includes('leftButtonDown') ? 1 : 0) } :
          { button: event.button, clickCount: event.clickCount }) });
    } else {
      const [windowsVirtualKeyCode, key] = keys[event.keyCode] || [0, event.keyCode];
      await command('Input.dispatchKeyEvent', { type: event.type === 'keyDown' ? 'keyDown' : 'keyUp',
        key, code: /^[A-Z]$/.test(event.keyCode) ? `Key${event.keyCode}` : key,
        modifiers: (event.modifiers || []).reduce((mask, modifier) => mask | ({ ctrl: 2, shift: 8, alt: 1 }[modifier] || 0), 0),
        windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode });
    }
  },
  async insertText(text) { await command('Input.insertText', { text }); },
  async imeSetComposition(text) { await command('Input.imeSetComposition', {
    text, selectionStart: text.length, selectionEnd: text.length,
  }); },
} };
async function shortcut(key, ...modifiers) {
  await win.webContents.sendInputEvent({ type: 'keyDown', keyCode: key, modifiers });
  await win.webContents.sendInputEvent({ type: 'keyUp', keyCode: key, modifiers });
}
async function screenshot(name) {
  const shot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(evidence, name), Buffer.from(shot.data, 'base64'));
}
async function open(name, heading) {
  assert.equal(name, file);
  await waitPage(`installed ${heading}`, `currentFilePath === ${q(file)} && document.querySelector('#viewer h1')?.textContent === ${q(heading)}`);
  await waitPage('installed Reading and Visual settled', '!readingRenderCompletion && !loadingScreen.classList.contains("active") && !openEditorBtn.disabled && typeof visualSurface !== "undefined" && !!visualSurface', 24000);
  if (!await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length')) {
    await pointer('#openEditorBtn');
  }
  await waitPage('installed Visual owner', '!!document.querySelector("#wysiwyg-surface")?.getClientRects().length', 24000);
}
(async () => {
  const entry = await target();
  socket = new WebSocket(entry.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data), request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  };
  await command('Page.enable');
  await command('Runtime.enable');
  await waitPage('installed product runtime', `!!window.markaloo && window.markaloo.visualPreviewPackaged === true &&
    !!window.CustomTabs && typeof currentFilePath !== "undefined"`);
  const run = process.env.MARKALOO_ADVANCED_CASE ? require('./advanced-gaps.cjs').run :
    process.env.MARKALOO_INSTALLED_FOLLOWUP ? require('./followup-140.cjs') :
    process.env.MARKALOO_INSTALLED_140_APPLICATION ? require('./application-matrix.cjs') :
    process.env.MARKALOO_TIMING_CASE ? require('./timing-matrix.cjs') :
    process.env.MARKALOO_INSTALLED_140_MANUAL ? require('./manual-140.cjs') :
    fixture ? require('./perf-140.cjs') : scenario;
  const results = await run({ win, evidence, fixture, action, open, page, frame, waitPage, pointer, drag, click, shortcut,
    exact: () => page('window.CustomTabs.snapshotExactEditorContent()'), screenshot });
  assert.ok(results.length && results.every(Boolean));
  console.log(`INSTALLED 140: ${results.length} passed`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  socket?.close();
  if (child.exitCode === null) child.kill();
});
