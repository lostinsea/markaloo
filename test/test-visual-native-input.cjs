'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const renderer = read('renderer.js');
const between = (start, end) => {
  const from = renderer.indexOf(start), to = renderer.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from);
  return renderer.slice(from, to);
};
const checks = [];
function check(name, operation) {
  try { operation(); checks.push(name); console.log(`PASS ${name}`); }
  catch (error) { console.log(`FAIL ${name}  -> ${error.message}`); console.error(error.stack); process.exitCode = 1; }
}

check('native editing moves are never dropped by global hover throttling', () => {
  const listeners = new Map();
  let timer = 0, cleared = 0;
  const document = {
    readyState: 'complete', hidden: false, hasFocus: () => true, querySelector: () => null,
    addEventListener: (name, handler) => listeners.set(name, handler),
  };
  const window = { markaloo: { onWindowVisibilityChanged() {} }, addEventListener() {} };
  vm.runInNewContext(read('custom-performance.js'), { document, window, console: { log() {} },
    setTimeout: () => ++timer, clearTimeout: () => cleared++ });
  const event = (target, x, buttons = 0) => ({
    target: { closest: selector => selector === '#viewer, #markdownEditor' && target !== 'outside' },
    clientX: x, clientY: 1, buttons, stopped: false, stopImmediatePropagation() { this.stopped = true; },
  });
  const move = listeners.get('mousemove');
  assert.equal(typeof move, 'function');
  const outside = event('outside', 100); move(outside); assert.equal(outside.stopped, false);
  const rapid = event('outside', 200); move(rapid); assert.equal(rapid.stopped, true);
  const viewer = event('#viewer', 201); move(viewer); assert.equal(viewer.stopped, true);
  const raw = event('#markdownEditor', 202); move(raw); assert.equal(raw.stopped, true);
  const held = event('outside', 202, 1); move(held); assert.equal(held.stopped, false);
  assert.equal(cleared, 1);
  document.hidden = true;
  const hidden = event('outside', 300); move(hidden); assert.equal(hidden.stopped, true);
  const editingHidden = event('#viewer', 301); move(editingHidden); assert.equal(editingHidden.stopped, true);
  const heldHidden = event('#viewer', 301, 1); move(heldHidden); assert.equal(heldHidden.stopped, false);
});

check('native Advanced heading list seam patches a single character without repaint', () => {
  const seam = between('function advancedSeamEdit(', 'function patchAdvancedSeam(');
  const patch = between('function patchAdvancedSeam(', 'function advancedTableCellEdit(');
  const helper = between('function advancedHeadingListParagraph(', 'function ownsAdvancedPreview(');
  const parent = { insertBefore() {} };
  const heading = { type: 'heading', from: 0, to: 8, body: { parentElement: parent } };
  const right = { type: 'list', from: 10, to: 26, body: { parentElement: parent } };
  const source = '## Lists\n\n- First\n- Second';
  const projection = { source, generation: 1, blocks: [heading, right] };
  const context = {
    visualRendered: projection, renderGeneration: 2, window: { visualAdvancedModes: [] },
    ownsAdvancedPreview: () => true, readingDiagramWrappers: new Map(), readingGeneratedContainers: new Map(),
    projectedImageInsertionSlot: () => ({ parent, reference: null }), beginProjectedViewerMutation() {},
    plainTextCanonical: (tag, text) => ({ tagName: tag.toUpperCase(), textContent: text, outerHTML: `<${tag}>${text}</${tag}>` }),
    visualCanonical: new Map(), admitVisualProjectionRange: (old, index, count, replacement) => ({ ...old, blocks: replacement }),
    tocTracking: { invalidate() {} }, resyncSearchAfterRender() {},
    marked: { lexer: value => value.includes('- First') ? [{ type: 'heading' },
      { type: 'paragraph', text: /\n([A-Za-z]+)\n/.exec(value)?.[1] }, { type: 'list' }] :
      [{ type: 'heading' }, { type: 'paragraph', text: 'Q\n2. First' }] },
  };
  vm.runInNewContext(`${helper}\n${seam}\n${patch}\nglobalThis.run=patchAdvancedSeam;globalThis.find=advancedSeamEdit;`, context);
  assert.equal(context.find(projection, '## Lists\nQX\n- First\n- Second').insert, 'QX');
  const result = context.run({}, projection, 2, null, {}, '## Lists\nQ\n- First\n- Second');
  assert.equal(result, true);
  assert.equal(context.window.visualAdvancedModes[0], 'seam-local');
  assert.equal(context.visualRendered.blocks[0].textContent, undefined);
  assert.equal(context.visualRendered.blocks[0].body.textContent, 'Q');
  const ordered = '## Lists\n\n2. First\n3. Second';
  const other = { source: ordered, generation: 1, blocks: [heading, { ...right, to: ordered.length }] };
  context.visualRendered = other;
  assert.equal(context.run({}, other, 2, null, {}, '## Lists\nQ\n2. First\n3. Second'), false);
});

check('native TOC restores original active weight without changing level sizes', () => {
  const css = read('styles.css');
  const active = css.match(/\.index-item\.active\s*\{([^}]+)\}/)[1];
  assert.match(active, /font-weight:\s*500/);
  assert.match(css, /\.index-item\.level-1\s*\{[^}]*font-size:\s*14px/s);
  assert.match(css, /\.index-item\.level-1\s*\{[^}]*font-weight:\s*600/s);
  assert.match(css, /\.index-item\.level-2\s*\{[^}]*font-size:\s*13px/s);
});

check('native Advanced history keeps exact caret across splice', () => {
  const method = between('function restoreAdvancedHistorySelection(', 'function historyUndo(');
  const context = { advancedSequence: 1, fileOpenSequence: 1, normaliseReloadSnapshot: value => value.replace(/\r\n?/g, '\n'),
    markdownEditor: { setSelectionRange(start, end) { this.range = [start, end]; } } };
  vm.runInNewContext(`${method}\nglobalThis.run=restoreAdvancedHistorySelection;`, context);
  context.run('aQXb', 'aQb', { start: 3, end: 3 });
  assert.deepEqual(Array.from(context.markdownEditor.range), [2, 2]);
  context.run('aQb', 'aQXb', { start: 2, end: 2 });
  assert.deepEqual(Array.from(context.markdownEditor.range), [3, 3]);
  context.run('aQXb', 'aQb', { start: 0, end: 1 });
  assert.deepEqual(Array.from(context.markdownEditor.range), [0, 1]);
});

check('native mixed history uses targeted list patch and snapshot restore', () => {
  assert.match(renderer, /if \(viewport\?\.visualHistoryList && patchVisualListHistory/);
  assert.match(renderer, /visualSurface\.restoreListHistory\(snapshot, source, visualRendered\)/);
  assert.match(read('../poc/wysiwyg/markaloo.mjs'), /session\?\.restore\(snapshot\)/);
});

check('native Advanced Mermaid seam is tried before fence replacement', () => {
  const start = renderer.indexOf('function patchAdvancedPreview(');
  const seam = renderer.indexOf('if (patchAdvancedSeam(entry, projection, generation, permit, owner, source)) return true;', start);
  const fence = renderer.indexOf('if (projection.blocks.some(block => block.type === \'mermaid\'', start);
  assert.ok(seam >= 0 && fence > seam && renderer.slice(seam, seam + 95).startsWith('if (patchAdvancedSeam'));
});

check('native paused Mermaid seam preserves blank and paragraph deletion', () => {
  assert.match(renderer, /if \(delta === 1 && source\[prefix\] === '\\n'/);
  assert.match(renderer, /if \(paragraph && delta < 0/);
  assert.match(renderer, /const mermaidParagraph = projection\.blocks\.find/);
});

check('native Mermaid continuation keeps middle insertion and deletion exact', () => {
  assert.match(renderer, /const body = continuing\.body, old = body\.textContent, offset = at - continuing\.from/);
  assert.match(renderer, /old\.slice\(0, offset\) \+ insert \+ old\.slice\(deleting \? oldEnd - continuing\.from : offset\)/);
  assert.match(renderer, /const paragraphs = projection\.blocks\.filter/);
  assert.match(renderer, /paragraphs\.length === 1/);
});

check('native Mermaid punctuation preserves a mounted paragraph at exact fences', () => {
  const helper = between('function advancedMermaidParagraph(', 'function advancedPlainParagraph(');
  const context = {};
  vm.runInNewContext(`${helper}\nglobalThis.run=advancedMermaidParagraph;`, context);
  const left = { type: 'mermaid', from: 0, to: 1 }, paragraph = { type: 'paragraph', from: 3, to: 7 },
    right = { type: 'mermaid', from: 9, to: 10 };
  assert.equal(context.run({ blocks: [left, paragraph, right] }, paragraph), true);
  assert.equal(context.run({ blocks: [left, paragraph, { ...right, from: 8 }] }, paragraph), false);
  assert.equal(context.run({ blocks: [left, paragraph, { type: 'list', from: 9 }] }, paragraph), false);
  assert.match(renderer, /seamContinuation = heading && list \|\| advancedMermaidParagraph\(projection, block\)/);
  assert.match(renderer, /seamContinuation && !editorScroll\.matchesSource\(projection\.source\)/);
});

check('native Mermaid history restores exact grouped deletion and Redo', () => {
  const seam = between('function advancedSeamEdit(', 'function patchAdvancedSeam(');
  const context = {};
  vm.runInNewContext(`${seam}\nglobalThis.run=advancedSeamEdit;`, context);
  const left = { type: 'mermaid', from: 0, to: 1 }, right = { type: 'mermaid', from: 3, to: 4 };
  const original = { source: 'A\n\nB', blocks: [left, right] };
  const redo = context.run(original, 'A\n\nQ\nB');
  assert.equal(redo?.mermaidText, true);
  assert.equal(redo?.at, 3);
  assert.equal(redo?.insert, 'Q');
  const paragraph = { type: 'paragraph', from: 3, to: 4 };
  const grouped = { source: 'A\n\nQ\nB', blocks: [left, paragraph, { ...right, from: 5, to: 6 }] };
  assert.equal(context.run(grouped, 'A\n\nB')?.removing, paragraph);
});

check('native Mermaid exact splice rejects replacement and unsafe Markdown', () => {
  const seam = between('function advancedSeamEdit(', 'function patchAdvancedSeam(');
  const context = {};
  vm.runInNewContext(`${seam}\nglobalThis.run=advancedSeamEdit;`, context);
  const left = { type: 'mermaid', from: 0, to: 1 }, paragraph = { type: 'paragraph', from: 3, to: 5 },
    right = { type: 'mermaid', from: 7, to: 8 };
  assert.equal(context.run({ source: 'A\n\nQX\n\nB', blocks: [left, paragraph, right] }, 'A\n\nQYZ\n\nB'), null);
  assert.equal(context.run({ source: 'A\n\nQ\n\nB', blocks: [left, { ...paragraph, to: 4 }, { ...right, from: 6, to: 7 }] },
    'A\n\n\n\nB')?.removing?.from, 3);
  assert.match(renderer, /prefix === before\.length - suffix/);
  assert.match(renderer, /source === before\.slice\(0, prefix\) \+ source\.slice\(prefix, prefix \+ delta\) \+ before\.slice\(prefix\)/);
  assert.match(renderer, /old !== expected \|\| next !== text \|\| parseEmojis\(text\) !== text/);
  assert.match(renderer, /https\?:\\\/\\\/\|www\\\./);
});

check('native R7 literal list conversions validate only their exact roots', () => {
  const source = read('../poc/wysiwyg/source.mjs');
  assert.match(source, /validateLocalListConversion\(current, owner, before, changed, original, replacement\)/);
  assert.match(source, /const unwrapped = list\(old\) && changed\.childCount === 3/);
  assert.match(source, /const wrapped = old === nodes\.paragraph && changed\.childCount === 1/);
  assert.match(source, /neighbor\(current\.records\[first - 1\], next\[0\]\)/);
  assert.match(source, /local\.count \?\? count/);
});

console.log(`=== ${checks.length}/12 passed ===`);
