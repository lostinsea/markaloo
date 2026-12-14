import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { fidelity } from './fixtures.mjs';

const [, , ...args] = process.argv;
const edge = args.find(arg => !arg.startsWith('--'));
if (!edge) throw new Error('Supply the Edge executable path inside the disposable Windows Sandbox.');
const bench = args.includes('--bench');
const profileTyping = args.includes('--profile');
const traceTyping = args.includes('--trace');
const fallback = args.includes('--fallback');
const qualify = args.includes('--qualify');
const surface = args.includes('--surface');
const edit = fallback ? '!' : 'z';
if ((profileTyping || traceTyping || fallback || qualify) && !bench) {
  throw new Error('Profiling, fallback and qualification options require --bench.');
}
if (qualify && (profileTyping || traceTyping || fallback || surface)) {
  throw new Error('--qualify is an idle-only preflight; run it separately from diagnostic options.');
}
const out = await mkdtemp(join(tmpdir(), 'markaloo-wysiwyg-'));
const profile = join(out, 'edge');
const downloadDir = join(out, 'downloads');
await mkdir(downloadDir);
const server = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url)), '0'],
  { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });

async function until(read, label) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function file(path, writing = false) {
  try { return await readFile(path); }
  catch (error) {
    if (error.code !== 'ENOENT' && !(writing && error.code === 'EBUSY')) throw error;
  }
}

let browser, socket;
const pending = new Map();
let traceFinished;
let serial = 0;
function cdp(method, params = {}) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timed out: ${method}`)); }, 20000);
    pending.set(id, message => {
      clearTimeout(timer);
      if (message.error) reject(new Error(`${method}: ${message.error.message}`));
      else resolve(message.result);
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const reply = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (reply.exceptionDetails) throw new Error(reply.result.description ?? reply.exceptionDetails.text);
  return reply.result.value;
}

async function openMarkdown(path) {
  const { root } = await cdp('DOM.getDocument');
  const { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: '#open' });
  assert.ok(nodeId);
  await cdp('DOM.setFileInputFiles', { nodeId, files: [path] });
  await until(() => evaluate(`document.querySelector('#status').textContent.startsWith('Opened ')`), 'Markdown projection');
}

async function select(selector, from, to = from) {
  await evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    node.scrollIntoView({ block: 'center' });
    node.closest('.ProseMirror').focus({ preventScroll: true });
    const text = node.firstChild;
    document.getSelection().setBaseAndExtent(text, ${from}, text, ${to});
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  })()`);
}

const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const text = selector => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent`);
const paste = value => evaluate(`(() => {
  const clipboard = new DataTransfer();
  clipboard.setData('text/plain', ${JSON.stringify(value)});
  const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: clipboard });
  document.querySelector('.ProseMirror').dispatchEvent(event);
  return event.defaultPrevented;
})()`);
async function key(key, modifiers = 0) {
  const special = { ArrowRight: 39, Enter: 13 }[key];
  const params = { key, code: special ? key : `Key${key.toUpperCase()}`, modifiers,
    windowsVirtualKeyCode: special ?? key.toUpperCase().charCodeAt(0) };
  await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...params });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
}

async function verification() {
  const input = join(out, 'fidelity.md');
  await writeFile(input, fidelity);
  await cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  await openMarkdown(input);
  assert.equal(await text('#dirty'), 'Unchanged');
  assert.ok(await evaluate(`
    document.querySelectorAll('main .opaque').length >= 7 &&
    !document.querySelector('main style, main [style], main u, main img') &&
    document.querySelector('[aria-label="Underline unavailable"]').disabled`));
  const paragraph = '.ProseMirror section:first-child > p';
  await select(paragraph, 1);
  await key('ArrowRight');
  assert.equal(await evaluate(`document.getSelection().anchorOffset`), 2);
  await click('#advanced');
  assert.match(await text('#status'), /existing split-pane/);
  assert.equal(await text('#dirty'), 'Unchanged');
  await click('#save');
  const downloaded = await until(() => file(join(downloadDir, 'fidelity.md')), 'download');
  assert.deepEqual(downloaded, Buffer.from(fidelity));

  await select(paragraph, 5);
  await cdp('Input.insertText', { text: '!' });
  await until(async () => (await text(paragraph)) === 'Alpha! beta 😀', 'native typing');
  assert.equal(await text('#dirty'), 'Modified since open');
  await key('z', 2);
  await until(async () => (await text(paragraph)) === 'Alpha beta 😀', 'keyboard undo');
  assert.equal(await text('#dirty'), 'Unchanged');
  await key('y', 2);
  await until(async () => (await text(paragraph)) === 'Alpha! beta 😀', 'keyboard redo');

  const format = name => click(`[data-command="${name}"]`);
  const undo = () => click('[data-history="undo"]');
  const section = '.ProseMirror section:first-child';
  await select(paragraph, 7, 11);
  await format('em');
  assert.equal(await text(`${paragraph} em`), 'beta');
  await undo();
  await format('h2');
  assert.equal(await text(`${section} h2`), 'Alpha! beta 😀');
  await undo();
  await format('ordered');
  assert.equal(await text(`${section} ol li`), 'Alpha! beta 😀');
  await select(`${section} ol li p`, 'Alpha! beta 😀'.length);
  await key('Enter');
  assert.equal(await evaluate(`document.querySelectorAll('${section} ol li').length`), 2);
  await cdp('Input.insertText', { text: 'New item' });
  await until(async () => (await text(`${section} ol li:nth-child(2)`)) === 'New item', 'second list item');
  await undo();
  await undo();
  await undo();
  await format('bullet');
  assert.equal(await text(`${section} ul li`), 'Alpha! beta 😀');
  await undo();
  await format('code');
  assert.equal(await text(`${section} pre code`), 'Alpha! beta 😀');
  await select(`${section} pre code`, 'Alpha! beta 😀'.length);
  assert.equal(await paste('\r\nNew code line'), true);
  assert.equal(await text(`${section} pre code`), 'Alpha! beta 😀\nNew code line');
  await undo();
  await undo();

  await select(paragraph, 5);
  assert.equal(await paste('one\ntwo'), true);
  assert.match(await text('#status'), /multiple lines inside a code block/);
  assert.equal(await text(paragraph), 'Alpha! beta 😀');

  await select(paragraph, 0, 5);
  const point = await evaluate(`(() => {
    const { x, y, width, height } = document.querySelector('[data-command="strong"]').getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  })()`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...point });
  }
  assert.equal(await text(`${paragraph} strong`), 'Alpha');

  await select(`${paragraph} strong`, 2);
  await evaluate(`(() => {
    window.imeEvents = [];
    for (const type of ['compositionstart', 'compositionend', 'beforeinput', 'input']) {
      document.addEventListener(type, event => imeEvents.push({
        type, input: event.inputType, composing: event.isComposing
      }), true);
    }
  })()`);
  await cdp('Input.imeSetComposition', { text: '仮', selectionStart: 1, selectionEnd: 1 });
  assert.match(await text('#status'), /IME (?:input )?is deferred/);
  assert.equal(await evaluate(`document.querySelector('#save').disabled`), true);
  await cdp('Input.insertText', { text: '漢' });
  try {
    await until(() => evaluate(`!document.querySelector('#save').disabled`), 'IME discard');
  } catch (error) {
    console.error('IME events:', await evaluate('window.imeEvents'));
    throw error;
  }
  assert.ok(await evaluate(`imeEvents.some(event => event.type === 'compositionstart') &&
    imeEvents.some(event => event.type === 'input' && !event.composing)`));
  assert.equal(await text(paragraph), 'Alpha! beta 😀');
  assert.equal(await text(`${paragraph} strong`), 'Alpha');

  const expected = fidelity.replace('Alpha beta 😀', '**Alpha**! beta 😀');
  await click('#save');
  await until(async () => {
    const actual = await file(join(downloadDir, 'fidelity.md'));
    const second = await file(join(downloadDir, 'fidelity (1).md'));
    return actual?.equals(Buffer.from(expected)) || second?.equals(Buffer.from(expected));
  }, 'exact edited bytes after composition');
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(out, 'verified.png'), Buffer.from(data, 'base64'));
  console.log('Browser fidelity, native typing, toolbar operations, keyboard undo/redo and IME discard passed.');
}

function summary(samples, rounded = true) {
  const sorted = samples.toSorted((a, b) => a - b);
  const percentile = p => {
    const value = sorted[Math.ceil(p * sorted.length) - 1];
    return rounded ? Number(value.toFixed(1)) : value;
  };
  return { n: samples.length, p50: percentile(0.5), p95: percentile(0.95) };
}

async function idleControl() {
  const samples = await evaluate(`(async () => {
    const samples = [];
    for (let i = 0; i < 66; i++) {
      const duration = await new Promise(resolve => requestAnimationFrame(() => {
        const start = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
      }));
      if (i >= 2) samples.push(duration);
    }
    return samples;
  })()`);
  return summary(samples, false);
}

async function installViewTrace() {
  await evaluate(`(async () => {
    const { EditorView } = await import('/node_modules/prosemirror-view/dist/index.js');
    const updateState = EditorView.prototype.updateState;
    EditorView.prototype.updateState = function (...args) {
      if (!window.pocTracingView) return updateState.apply(this, args);
      performance.mark('poc-view-start');
      try { return updateState.apply(this, args); }
      finally { performance.mark('poc-view-end'); }
    };
  })()`);
}

async function stopTrace() {
  const completed = new Promise(resolve => { traceFinished = resolve; });
  await cdp('Tracing.end');
  const timer = sleep(20000, null, { ref: false });
  const { stream, dataLossOccurred } = (await Promise.race([completed, timer])) ?? {};
  if (!stream) throw new Error('Chromium trace stream did not arrive');
  const chunks = [];
  try {
    assert.equal(dataLossOccurred, false, 'Chromium trace did not confirm lossless capture');
    let reply;
    do {
      reply = await cdp('IO.read', { handle: stream });
      chunks.push(Buffer.from(reply.data, reply.base64Encoded ? 'base64' : 'utf8'));
    } while (!reply.eof);
    const events = JSON.parse(Buffer.concat(chunks)).traceEvents;
    verifyTraceMarkers(events);
    return events;
  } finally {
    await cdp('IO.close', { handle: stream });
  }
}

function verifyTraceMarkers(events) {
  let previous;
  for (const name of ['poc-beforeinput', 'poc-view-start', 'poc-view-end',
    'poc-status-observed', 'poc-first-frame', 'poc-second-frame']) {
    const markers = events.filter(event => event.name === name);
    assert.equal(markers.length, 1, `Expected one Chromium trace marker: ${name}`);
    const [marker] = markers;
    assert.ok(Number.isFinite(marker.ts), `Missing Chromium trace timestamp: ${name}`);
    assert.ok(!previous || (marker.pid === previous.pid && marker.tid === previous.tid &&
      marker.ts > previous.ts), `Out-of-order or cross-thread Chromium trace marker: ${name}`);
    previous = marker;
  }
}

async function installSurfaceExperiment() {
  await evaluate(`(() => {
    const style = new CSSStyleSheet();
    style.replaceSync('.ProseMirror > section { content-visibility: auto; contain-intrinsic-block-size: auto 60px; }');
    window.pocSurfaceStyle = style;
    document.adoptedStyleSheets.push(window.pocSurfaceStyle);
  })()`);
}

async function verifySurfaceTarget(index, offset) {
  const state = await evaluate(`(() => {
    const target = window.benchTargets[${index}];
    const distant = window.benchTargets[${index === 0 ? 2 : 0}];
    const selection = document.getSelection();
    const active = document.activeElement === target.closest('.ProseMirror') &&
      selection.isCollapsed && selection.anchorNode === target.firstChild &&
      selection.anchorOffset === ${offset};
    const range = document.createRange();
    range.setStart(target.firstChild, ${offset - 1});
    range.setEnd(target.firstChild, ${offset});
    const { x, y, width, height } = range.getBoundingClientRect();
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    return {
      applied: getComputedStyle(target.parentElement).contentVisibility === 'auto',
      active: active && width > 0 && height > 0 && target.contains(hit),
      exposed: target.checkVisibility({ contentVisibilityAuto: true }),
      distantSkipped: !distant.checkVisibility({ contentVisibilityAuto: true }),
    };
  })()`);
  assert.ok(state.applied, 'surface experiment stylesheet must apply to editable sections');
  assert.ok(state.active && state.exposed, 'surface experiment needs a focused editor, exact selection and visible adjacent text');
  assert.ok(state.distantSkipped, 'surface experiment needs an offscreen paragraph actually skipped');
}

async function verifyDenseDownload(markdown, size, edits) {
  let expected = markdown;
  const offsets = edits.map(paragraph => {
    const line = `\n${paragraph}\n`;
    const at = markdown.indexOf(line);
    assert.ok(at >= 0 && at === markdown.lastIndexOf(line), 'edited benchmark paragraph must identify one complete source line');
    return at + 2;
  });
  assert.equal(new Set(offsets).size, 3, 'benchmark edits must target distinct source lines');
  for (const offset of offsets.sort((a, b) => b - a)) {
    expected = expected.slice(0, offset) + edit + expected.slice(offset);
  }
  await click('#save');
  const downloaded = await until(() => file(join(downloadDir, `dense-${size}.md`)), 'edited dense download');
  assert.deepEqual(downloaded, Buffer.from(expected));
}

async function compareSurfaceGeometry() {
  return evaluate(`(async () => {
    const settled = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const measure = async () => {
      const positions = [];
      document.getSelection().removeAllRanges();
      for (const index of [0, 1, 2, 0]) {
        const p = window.benchTargets[index];
        p.scrollIntoView({ block: 'center' });
        await settled();
        const rect = p.getBoundingClientRect();
        positions.push({ offset: Math.round(rect.top + scrollY), viewportTop: Math.round(rect.top),
          height: Math.round(rect.height), totalHeight: document.documentElement.scrollHeight });
      }
      return positions;
    };
    const reduced = await measure();
    const style = window.pocSurfaceStyle;
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== style);
    try { return { reduced, full: await measure() }; }
    finally { document.adoptedStyleSheets.push(style); }
  })()`);
}

async function benchmark() {
  const require = createRequire(import.meta.url);
  const { generate } = require('../../bench/corpus.js');
  const sizes = qualify || fallback || traceTyping ? [512, 1024] : [256, 512, 1024];
  await evaluate(`(() => {
    window.pocForeground = () => document.visibilityState === 'visible' && document.hasFocus();
    window.addEventListener('blur', () => { window.pocLostForeground = true; });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') window.pocLostForeground = true;
    });
  })()`);
  if (surface) await cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  for (const size of sizes) {
    const filename = join(out, `dense-${size}.md`);
    const markdown = generate('dense', size * 1024);
    await writeFile(filename, markdown);
    const mounting = [], typing = { start: [], middle: [], end: [] };
    const commits = { start: [], middle: [], end: [] };
    const frameGaps = { start: [], middle: [], end: [] };
    const validation = { local: 0, whole: 0 };
    const cpu = [];
    const traces = [];
    let preflightIdle;
    let candidateCount, blockCount;
    await evaluate('window.pocLostForeground = !window.pocForeground()');
    for (let sample = 0; sample < 8; sample++) {
      await evaluate(`(() => {
        document.querySelector('#status').textContent = 'Opening benchmark';
        const label = document.querySelector('#status');
        document.querySelector('#open').addEventListener('change', () => {
          const start = performance.now();
          const observer = new MutationObserver(() => {
            if (!label.textContent.startsWith('Opened ')) return;
            observer.disconnect();
            requestAnimationFrame(() => requestAnimationFrame(() => { window.mountMs = performance.now() - start; }));
          });
          observer.observe(label, { childList: true });
        }, { capture: true, once: true });
        window.mountMs = null;
      })()`);
      await openMarkdown(filename);
      const time = await until(() => evaluate('window.mountMs'), 'post-mount frame');
      if (sample) mounting.push(time);
      if (!sample) {
        preflightIdle = await idleControl();
        if (qualify) {
          const foreground = await evaluate('window.pocForeground() && !window.pocLostForeground');
          console.log(JSON.stringify({ bytes: Buffer.byteLength(markdown), preflightIdle,
            foreground, qualified: foreground && preflightIdle.p95 <= 40 }));
          break;
        }
      }
      const counts = await evaluate(`(() => {
        const candidates = [...document.querySelectorAll('.ProseMirror > section > p')]
          .filter(p => p.firstChild?.nodeType === Node.TEXT_NODE && /^[a-z]/i.test(p.firstChild.data));
        window.benchTargets = [candidates[0], candidates[Math.floor(candidates.length / 2)], candidates.at(-1)];
        return [candidates.length, document.querySelector('.ProseMirror').childElementCount];
      })()`);
      assert.ok(counts[0] > 3, 'corpus needs distinct writable paragraphs');
      [candidateCount, blockCount] = counts;
      const originals = surface && !sample ? await evaluate('window.benchTargets.map(p => p.textContent)') : null;
      for (const [index, area] of ['start', 'middle', 'end'].entries()) {
        const tracing = traceTyping && sample === 1;
        const expected = await evaluate(`(() => {
          const p = window.benchTargets[${index}];
          p.scrollIntoView({ block: 'center' });
          p.closest('.ProseMirror').focus({ preventScroll: true });
          document.getSelection().setBaseAndExtent(p.firstChild, 1, p.firstChild, 1);
          const original = p.textContent;
          window.typeMs = null;
          window.commitMs = null;
          p.closest('.ProseMirror').addEventListener('beforeinput', () => {
            const start = performance.now();
            if (${tracing}) {
              performance.mark('poc-beforeinput');
              window.pocTracingView = true;
            }
            const label = document.querySelector('#status');
            const observer = new MutationObserver(() => {
              observer.disconnect();
              if (label.textContent === 'Updated Markdown.') {
                window.commitMs = performance.now() - start;
                if (${tracing}) performance.mark('poc-status-observed');
              }
            });
            observer.observe(label, { childList: true });
            requestAnimationFrame(() => {
              const firstFrame = performance.now();
              if (${tracing}) performance.mark('poc-first-frame');
              requestAnimationFrame(() => {
                const secondFrame = performance.now();
                if (${tracing}) {
                  performance.mark('poc-second-frame');
                  window.pocTracingView = false;
                }
                window.typeMs = [secondFrame - start, window.commitMs, label.dataset.validation, secondFrame - firstFrame];
              });
            });
          }, { capture: true, once: true });
          return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(
            () => resolve(original.slice(0, 1) + ${JSON.stringify(edit)} + original.slice(1)))));
        })()`);
        if (surface && !sample) await verifySurfaceTarget(index, 1);
        if (profileTyping) await cdp('Profiler.start');
        if (tracing) await cdp('Tracing.start', {
          categories: 'devtools.timeline,blink.user_timing,cc',
          transferMode: 'ReturnAsStream',
        });
        await cdp('Input.insertText', { text: edit });
        const elapsed = await until(() => evaluate('window.typeMs'), 'post-typing frame');
        if (profileTyping) {
          const { profile } = await cdp('Profiler.stop');
          cpu.push({ sample, area, profile });
        }
        if (tracing) traces.push({ area, events: await stopTrace() });
        assert.equal(await evaluate(`window.benchTargets[${index}].textContent`), expected);
        assert.ok(Number.isFinite(elapsed[1]), 'paint sample needs a committed source transaction');
        assert.equal(elapsed[2], fallback ? 'whole' : 'local', 'sample used the intended validator');
        if (surface && !sample) await verifySurfaceTarget(index, 2);
        if (sample) {
          typing[area].push(elapsed[0]);
          commits[area].push(elapsed[1]);
          frameGaps[area].push(elapsed[3]);
          validation[elapsed[2]]++;
        }
      }
      if (originals) await verifyDenseDownload(markdown, size, originals);
      for (let i = 0; i < 3; i++) await key('z', 2);
      assert.equal(await text('#dirty'), 'Unchanged');
      if (originals) assert.deepEqual(await evaluate('window.benchTargets.map(p => p.textContent)'), originals);
    }
    if (qualify) continue;
    const byArea = (durations, rounded) => Object.fromEntries(
      Object.entries(durations).map(([area, samples]) => [area, summary(samples, rounded)]));
    const idle = await idleControl();
    const foreground = await evaluate('window.pocForeground() && !window.pocLostForeground');
    const geometry = surface ? await compareSurfaceGeometry() : null;
    console.log(JSON.stringify({ bytes: Buffer.byteLength(markdown), candidateCount, blockCount,
      ...(surface ? { surface: 'offscreen-sections', surfaceTargetsVerified: ['start', 'middle', 'end'], geometry } : {}),
      foreground, diagnostic: surface || profileTyping || traceTyping || !foreground || Math.max(preflightIdle.p95, idle.p95) > 40,
      mount: summary(mounting), typing: byArea(typing, false), commit: byArea(commits),
      frameGap: byArea(frameGaps), preflightIdle, idleFrames: idle, validation }));
    if (profileTyping) await writeFile(join(out, `typing-${size}.json`), JSON.stringify(cpu));
    if (traceTyping) await writeFile(join(out, `trace-${size}.json`), JSON.stringify(traces));
  }
}

try {
  const [line] = await once(server.stdout, 'data');
  const url = String(line).trim();
  browser = spawn(edge, [`--user-data-dir=${profile}`, '--remote-debugging-port=0',
    '--no-first-run', '--disable-background-networking', '--disable-component-update',
    '--window-size=1200,850', 'about:blank'], { stdio: 'ignore' });
  const port = await until(async () => {
    const portFile = await file(join(profile, 'DevToolsActivePort'), true);
    return parseInt(portFile?.toString() ?? '', 10);
  }, 'Edge debugging port');
  const info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Tracing.tracingComplete') {
      traceFinished?.(message.params);
      traceFinished = undefined;
    }
    const receive = pending.get(message.id);
    pending.delete(message.id);
    receive?.(message);
  });
  await cdp('Page.navigate', { url });
  await until(() => evaluate(`Boolean(document.querySelector('.ProseMirror'))`), 'editor boot');
  await cdp('Page.bringToFront');
  console.log(JSON.stringify(await evaluate(`({
    visible: document.visibilityState, focused: document.hasFocus(), scale: devicePixelRatio,
    viewport: [innerWidth, innerHeight], screen: [screen.width, screen.height]
  })`)));
  if (profileTyping) await cdp('Profiler.enable');
  if (traceTyping) await installViewTrace();
  if (surface) await installSurfaceExperiment();
  console.log(`${info.Browser}; Node ${process.version}; evidence ${out}`);
  await (bench ? benchmark() : verification());
} finally {
  socket?.close();
  browser?.kill();
  server.kill();
}
