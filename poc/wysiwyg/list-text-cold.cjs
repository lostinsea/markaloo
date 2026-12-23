'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const q = JSON.stringify;

async function within(label, timeout, work) {
  let timer;
  try {
    return await Promise.race([work(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Renderer did not respond: ${label}`)), timeout);
    })]);
  } finally { clearTimeout(timer); }
}

module.exports = async ({ target, win, evidence, open, page, frame, waitPage, exact }) => {
  assert.ok(['paragraph', 'bullet'].includes(target), 'Use --list-text-cold=paragraph or --list-text-cold=bullet');
  const bytes = gunzipSync(fs.readFileSync(path.join(__dirname, '../../bench/c07/fixture.md.gz')));
  assert.equal(bytes.length, 526366);
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash, 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const source = bytes.toString('utf8');
  const paragraph = target === 'paragraph';
  const text = paragraph ? 'Duplicate target: review this block without touching its identical neighbor.' :
    'Bullet 090: inspect this entry before moving to the next block.';
  const from = paragraph ? 548 : 361958;
  assert.equal(source.slice(from, from + text.length), text);
  if (paragraph) assert.ok(source.indexOf(text, from + text.length) > from, 'the exact span is not unique by text');
  else assert.equal(source.slice(from - 2, from), '- ');
  const offset = text.indexOf(paragraph ? 'review' : 'inspect') + 2;
  const key = 'x';
  const changed = text.slice(0, offset) + key + text.slice(offset);
  const splice = from + offset;
  const draft = source.slice(0, splice) + key + source.slice(splice);
  const file = path.join(evidence, 'list-text-cold.md');
  fs.writeFileSync(file, bytes);
  for (const [asset, name] of [['logo.png', 'markaloo-logo.png'], ['app-icon.png', 'markaloo-icon.png'],
    ['file-icon.png', 'markaloo-file.png']]) {
    fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
  }
  const report = result => fs.writeFileSync(path.join(evidence, `list-text-cold-${target}.json`),
    JSON.stringify({ target, fixture: hash, from, offset, splice, ...result }, null, 2));
  const ready = '!readingRenderCompletion && visualRendered?.sequence === fileOpenSequence && ' +
    'visualRendered.generation === renderGeneration && visualSurface?.owner === fileOpenSequence && ' +
    'visualRendered.source === window.CustomTabs.snapshotExactEditorContent()';
  const prepare = () => page(`(() => {
    const block = () => visualRendered?.blocks.find(entry => ${paragraph ?
      `entry.type === 'paragraph' && entry.from === ${from}` :
      `entry.type === 'list' && entry.from <= ${from - 2} && entry.to >= ${from + text.length}`});
    const origin = block();
    const matches = ${paragraph ? '[origin?.body]' :
      `[...(origin?.body.querySelectorAll('li > span[contenteditable=true]') ?? [])]
        .filter(host => host.textContent === ${q(text)})`};
    const [host] = matches;
    const node = host?.firstChild;
    if (matches.length !== 1 || !host?.isContentEditable || host === document.activeElement ||
        host.childNodes.length !== 1 || node.nodeType !== Node.TEXT_NODE || node.data !== ${q(text)} ||
        (${paragraph} && (host.tagName !== 'P' || origin.to !== ${from + text.length}))) {
      throw new Error('Missing fresh, exact editable ${target} mapping');
    }
    const row = ${paragraph} ? -1 : [...origin.body.children].indexOf(host.parentElement);
    if (!${paragraph} && row !== 89) throw new Error('Bullet 090 is not the 90th item of its mapped list');
    const locate = () => ${paragraph ? 'block()?.body' :
      "block()?.body.children[row]?.querySelector(':scope > span[contenteditable=true]')"};
    window.coldListText = { block, locate, origin, host, node };
    host.scrollIntoView({ block: 'center', behavior: 'instant' });
  })()`);
  const arm = () => page(`(async () => {
    const module = await import('marked');
    const { block, locate, origin, host, node } = window.coldListText;
    if (!(${ready}) || block() !== origin || document.activeElement === host || !host.isConnected) {
      throw new Error('Visual projection or focus changed before the first click');
    }
    const range = document.createRange();
    range.setStart(node, ${offset - 1});
    range.setEnd(node, ${offset + 1});
    const rect = range.getBoundingClientRect();
    const y = Math.round((rect.top + rect.bottom) / 2);
    let point;
    for (let x = Math.ceil(rect.left); x < rect.right; x++) {
      if (document.elementFromPoint(x, y) !== host) continue;
      const caret = document.caretPositionFromPoint(x, y);
      if (caret?.offsetNode === node && caret.offset === ${offset}) {
        point = { x, y };
        break;
      }
    }
    if (!point) throw new Error('Cannot hit the exact interior caret with native coordinates');

    const generation = renderGeneration, lexed = [], events = [];
    const maxLex = origin.to - origin.from + ${key.length} + 2;
    const restores = [...new Set([marked.Lexer, module.Lexer])].map(Lexer => {
      const lex = Lexer.prototype.lex;
      Lexer.prototype.lex = function (text, ...rest) {
        lexed.push(text.length);
        return lex.call(this, text, ...rest);
      };
      return () => { Lexer.prototype.lex = lex; };
    });
    const status = document.querySelector('#wysiwyg-surface [role="status"]');
    let input, keyDown, released, observer, raf, dom, nextFrame;
    const caretAt = (body, text, offset) => {
      const sel = getSelection();
      return text?.nodeType === Node.TEXT_NODE && document.activeElement === body && sel.isCollapsed &&
        sel.anchorNode === text && sel.focusNode === text && sel.anchorOffset === offset && sel.focusOffset === offset;
    };
    const draft = ${q(draft)};
    const state = () => {
      const body = locate(), text = body?.firstChild;
      return {
        events: events.slice(), lexed: lexed.slice(), maxLex, renders: renderGeneration - generation,
        dom, raf: nextFrame,
        prevented: input?.defaultPrevented ?? null, keyPrevented: keyDown?.defaultPrevented ?? null,
        validation: status.dataset.validation, message: status.textContent,
        mounted: block()?.body === origin.body && body === host && viewer.contains(host) && text === node,
        text: text?.data, caret: caretAt(body, text, ${offset + key.length}),
        exact: window.CustomTabs.snapshotExactEditorContent() === draft, projected: visualRendered?.source === draft,
      };
    };
    const pointer = event => {
      events.push({ type: event.type, trusted: event.isTrusted, target: event.target === host,
        button: event.button, detail: event.detail, point: event.clientX === point.x && event.clientY === point.y });
    };
    const keyboard = event => {
      const down = event.type === 'keydown';
      if (down) keyDown ??= event;
      else released = true;
      events.push({ type: event.type, trusted: event.isTrusted, target: event.target === host,
        key: event.key, ...(down && { clickCaret: caretAt(host, node, ${offset}) }) });
    };
    const listen = event => {
      const start = performance.now();
      events.push({ type: event.type, trusted: event.isTrusted, target: event.target === host,
        operation: event.inputType, key: event.data, clickCaret: caretAt(host, node, ${offset}) });
      if (input) return;
      input = event;
      const check = () => {
        const elapsed = performance.now() - start;
        const body = locate(), text = body?.firstChild;
        if (raf != null || !event.defaultPrevented || text?.data !== ${q(changed)} ||
            !caretAt(body, text, ${offset + key.length}) ||
            visualRendered?.source !== draft || window.CustomTabs.snapshotExactEditorContent() !== draft) return;
        observer.disconnect();
        dom = elapsed;
        raf = requestAnimationFrame(() => { nextFrame = performance.now() - start; });
      };
      observer = new MutationObserver(check);
      observer.observe(viewer, { subtree: true, characterData: true, childList: true });
      queueMicrotask(check);
    };
    window.addEventListener('mousedown', pointer, true);
    window.addEventListener('mouseup', pointer, true);
    window.addEventListener('keydown', keyboard, true);
    window.addEventListener('keyup', keyboard, true);
    window.addEventListener('beforeinput', listen, true);
    window.coldListText.state = state;
    window.coldListText.done = () => released && nextFrame != null;
    window.coldListText.stop = () => {
      observer?.disconnect();
      if (raf != null) cancelAnimationFrame(raf);
      window.removeEventListener('mousedown', pointer, true);
      window.removeEventListener('mouseup', pointer, true);
      window.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('keyup', keyboard, true);
      window.removeEventListener('beforeinput', listen, true);
      restores.forEach(restore => restore());
    };
    return point;
  })()`);
  let phase = 'projection';
  try {
    await open(file, 'Markaloo Visual Stress Document');
    await waitPage('cold Visual projection owns the exact open document', ready, 24000);
    assert.equal(await exact(), source);
    await prepare();
    await frame();
    phase = 'hit test';
    assert.equal(win.webContents.getZoomFactor(), 1, 'client coordinates must match native input coordinates');
    const point = await arm();
    phase = 'native input';
    for (const type of ['mouseDown', 'mouseUp']) {
      win.webContents.sendInputEvent({ ...point, type, button: 'left', clickCount: 1 });
    }
    for (const type of ['keyDown', 'char', 'keyUp']) {
      win.webContents.sendInputEvent({ type, keyCode: key });
    }
    await within('cold key completion', 9000, () =>
      waitPage('first trusted key projected exact text and caret', 'window.coldListText.done()', 8000));
    phase = 'result';
    const seen = await within('cold key result', 2000, () => page('window.coldListText.state()'));
    assert.deepEqual(seen.events, [
      { type: 'mousedown', trusted: true, target: true, button: 0, detail: 1, point: true },
      { type: 'mouseup', trusted: true, target: true, button: 0, detail: 1, point: true },
      { type: 'keydown', trusted: true, target: true, key, clickCaret: true },
      { type: 'beforeinput', trusted: true, target: true, operation: 'insertText', key, clickCaret: true },
      { type: 'keyup', trusted: true, target: true, key },
    ]);
    assert.equal(seen.keyPrevented, false);
    assert.ok(seen.prevented && seen.exact && seen.projected && seen.mounted && seen.caret);
    assert.equal(seen.text, changed);
    assert.equal(seen.validation, 'local');
    assert.equal(seen.renders, 0, 'no full projection');
    const totalLex = seen.lexed.reduce((sum, length) => sum + length, 0);
    assert.ok(totalLex > 0 && totalLex <= seen.maxLex,
      `lexer input is bounded by the edited block: ${q(seen.lexed)}, total limit ${seen.maxLex}`);
    assert.ok(Number.isFinite(seen.raf) && seen.raf >= seen.dom && seen.dom >= 0);
    assert.deepEqual(fs.readFileSync(file), bytes, 'the first key did not Save');
    report(seen);
    console.log(`COLD TYPING ${target} dom=${seen.dom.toFixed(1)}ms raf=${seen.raf.toFixed(1)}ms ` +
      `lexed=${q(seen.lexed)} renders=${seen.renders}`);
    console.log(`PASS ${target} first trusted click and key splice the exact source in place`);
    return [true];
  } catch (error) {
    console.error(error.stack);
    let state, observationError;
    try { state = await within('cold key diagnostics', 2000, () => page('window.coldListText?.state?.()')); }
    catch (error) { observationError = error.stack; }
    report({ phase, ...state, error: error.stack, observationError });
    return [false];
  } finally {
    if (phase === 'native input' || phase === 'result') {
      await within('cold key cleanup', 2000, () => page('window.coldListText.stop()'));
    }
  }
};
