import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
function between(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
const surface = read('./markaloo.mjs'), formatting = read('../../src/inline-formatting.js'), renderer = read('../../src/renderer.js');
const doubleClick = between(surface, 'function tableWordDoubleClick(', 'function matchesProse(');
const whole = between(formatting, '  function planVisualCellInput(', '  function visualFrameSource(');
const submit = between(surface, '  function submitRange(', '  const projectsProse');
const advanced = between(renderer, 'function renderAdvancedPlacement(', 'function startAdvancedPlacement(');

test('140 editor source controls remain independently executable', () => {
  assert.equal(typeof doubleClick, 'string');
  assert.equal(typeof whole, 'string');
  assert.equal(typeof submit, 'string');
  assert.equal(typeof advanced, 'string');
});

test('140 word double-click selects painted text but not table padding', () => {
  const range = { collapsed: false, startContainer: {}, endContainer: {}, toString: () => 'Beta',
    getClientRects: () => [{ left: 10, top: 10, width: 20, height: 10, right: 30, bottom: 20 }] };
  const selection = { rangeCount: 1, getRangeAt: () => range };
  const cell = { contains: () => true };
  const context = vm.createContext({ Node: { TEXT_NODE: 3 }, document: { caretPositionFromPoint: () => null } });
  vm.runInContext(`${doubleClick}\nglobalThis.run=tableWordDoubleClick;`, context);
  assert.equal(context.run({ detail: 2, clientX: 20, clientY: 15 }, cell, selection), true);
  assert.equal(context.run({ detail: 2, clientX: 80, clientY: 15 }, cell, selection), false);
  assert.equal(context.run({ detail: 1, clientX: 20, clientY: 15 }, cell, selection), false);
});

test('140 whole-cell deletion clears list frames and keeps an empty-root caret', () => {
  let cleared = false;
  const child = { copy: { nodeType: 3, data: 'Beta' }, start: 1, end: 5 };
  const shape = { top: { children: [child], end: 8 }, root: { replaceChildren() { cleared = true; } }, groups: [] };
  const context = vm.createContext({ Node: { TEXT_NODE: 3 } });
  vm.runInContext(`${whole}\nglobalThis.run=planVisualCellInput;`, context);
  const result = context.run(shape, 0, 8, 'deleteContentForward', null, () => assert.fail('whole deletion must not encode text'));
  assert.equal(result.whole, true);
  assert.equal(result.newSource, '');
  assert.deepEqual(Array.from(result.caret.path), []);
  assert.equal(result.caret.offset, 0);
  assert.equal(cleared, true);
});

test('140 middle list conversion requests a mounted flat-list projection', () => {
  const block = { type: 'list', from: 10, to: 40 };
  const host = { block, position: 0 };
  let range;
  const context = vm.createContext({
    writableRange: () => true, gap: null, schema: { nodes: { bullet_list: 'bullet', ordered_list: 'ordered' } },
    session: { submitRange: () => ({ status: 'changed' }) },
    presentResult: (result, caret, code, value) => { range = value; return result; }, formatResult: result => result,
  });
  vm.runInContext(`${submit}\nglobalThis.run=submitRange;`, context);
  assert.equal(context.run({ start: host, end: host, anchor: 0, head: 2 }, () => {}, true, 'bullet').status, 'changed');
  assert.equal(range.flatList, true);
  assert.equal(range.listConversion, true);
});

test('140 Advanced entry reuses an exact mounted preview without rendering again', () => {
  let positioned = 0, released = 0, rendered = 0;
  const entry = { source: 'same', tab: {}, revision: 1, sequence: 1, saved: {}, intent: {} };
  const context = vm.createContext({
    visualRendered: { source: 'same', tab: entry.tab, sequence: 1, generation: 1 },
    renderGeneration: 1, readingRenderCompletion: null, editorPreviewMermaidBusy: () => false,
    notesPanel: { classList: { contains: () => false } }, searchPanel: { classList: { contains: () => false } },
    positionPresentationViewport: () => positioned++, renderMarkdown: () => rendered++,
  });
  vm.runInContext(`${advanced}\nglobalThis.run=renderAdvancedPlacement;`, context);
  context.run(entry, () => released++, 'full');
  assert.deepEqual([positioned, released, rendered], [1, 1, 0]);
});
