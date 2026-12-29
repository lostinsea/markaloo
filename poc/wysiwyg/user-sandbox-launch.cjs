const fs = require('node:fs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const fixture = 'C:\\qa\\canonical\\wysiwyg-stress.md';
const expected = 'BA45A0489FAA969F040E7B33D0699ADD357F4680438586E255F0A81BE2966300';
const main = async () => {
  assert.equal(fs.statSync(fixture).size, 526366);
  assert.equal(hash(fixture), expected);
  const targets = await (await fetch('http://127.0.0.1:9242/json/list')).json();
  const target = targets.find(item => item.type === 'page');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const data = JSON.parse(event.data), waiter = pending.get(data.id);
    if (waiter) { pending.delete(data.id); data.error ? waiter.reject(data.error) : waiter.resolve(data.result); }
  };
  const command = (method, params = {}) => new Promise((resolve, reject) => {
    const key = ++id; pending.set(key, { resolve, reject }); socket.send(JSON.stringify({ id: key, method, params }));
  });
  const page = async expression => {
    const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const click = async selector => {
    const point = await page(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    for (const [type, button, buttons] of [['mouseMoved', 'none', 0], ['mousePressed', 'left', 1], ['mouseReleased', 'left', 0]])
      await command('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
  };
  for (let i = 0; i < 100; i++) {
    if (await page(`currentFilePath===${JSON.stringify(fixture)}&&!!document.querySelector('#viewer h1')&&!readingRenderCompletion`)) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(await page('currentFilePath'), fixture);
  if (await page('zoomLevel') !== 140) {
    await click('#menuBtn'); await click('#viewBtn');
    for (let i = 0; i < 15 && await page('zoomLevel') !== 140; i++) {
      const before = await page('zoomLevel');
      await click(before < 140 ? '#zoomIn' : '#zoomOut');
      assert.notEqual(await page('zoomLevel'), before);
    }
    await click('#menuBtn');
  }
  assert.equal(await page('zoomLevel'), 140);
  assert.equal(await page('window.devicePixelRatio'), 1);
  const state = await page(`({path:currentFilePath,title:document.title,heading:document.querySelector('#viewer h1')?.textContent,zoom:zoomLevel,mode:isEditMode,open:document.querySelector('#viewer')?.getClientRects().length,source:typeof getActiveMarkdown==='function'?getActiveMarkdown().length:originalMarkdown.length})`);
  assert.equal(state.open > 0, true);
  assert.ok(state.source >= 526364 && state.source <= 526366);
  const screenshot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync('C:\\qa\\user-sandbox.png', Buffer.from(screenshot.data, 'base64'));
  fs.writeFileSync('C:\\qa\\user-sandbox.json', JSON.stringify({ revision: 'eabfed396921bb7f12cbb913a9912fc3cac1ae23', fixture, fixtureHash: expected, state }, null, 2));
  console.log(JSON.stringify(state));
  socket.close();
  setTimeout(() => process.exit(0), 100).unref();
};
main().catch(error => { console.error(error); process.exitCode = 1; });
