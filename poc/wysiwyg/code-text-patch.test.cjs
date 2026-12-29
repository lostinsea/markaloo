const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const surface = fs.readFileSync(path.join(__dirname, 'markaloo.mjs'), 'utf8');
const renderer = fs.readFileSync(path.join(__dirname, '../../src/renderer.js'), 'utf8');
function between(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
const patchSurface = between(surface, '  function patchPlainText(', '  function restoreCodeCaret(');
const patchRenderer = between(renderer, 'function patchVisualCodeText(', 'function patchVisualHistoryCode(');
const oldSource = '```\nQA OS generic\n```';
const newSource = '```\nQA OQS generic\n```';

function textElement(value) {
  const node = { nodeType: 3, data: value };
  const element = { tagName: 'CODE', childNodes: [node], firstChild: node, parentElement: null,
    get textContent() { return node.data; } };
  node.parentElement = element;
  return element;
}
function block(from, to, node) {
  return { from, to, type: 'code', position: from, node };
}
function codeNode(text, lang = '') {
  return { type: { spec: { code: true } }, attrs: { lang }, childCount: 1, firstChild: { isText: true },
    content: { size: text.length }, textContent: text };
}
function surfaceFixture() {
  const code = textElement('QA OS generic\n'), old = block(0, oldSource.length, codeNode('QA OS generic'));
  const next = block(0, newSource.length, codeNode('QA OQS generic'));
  const host = { element: code, block: old, node: old.node, text: code.textContent };
  const selection = { anchor: 9, head: 9 };
  const context = vm.createContext({
    Node: { TEXT_NODE: 3 }, active: host, mapping: { source: oldSource }, owner: 1,
    session: { source: newSource, renderedBlocks: () => [next], state: { selection } },
    document: { activeElement: code, getSelection: () => ({ setBaseAndExtent: (node, a, end, b) => {
      selection.restored = [node, a, end, b];
    } }) },
    bindingUpdates: () => [[host, next]], rebaseBindings: () => {}, revealCaret: () => {},
    callbacks: { patchCodeText: () => ({ patched: true }) },
  });
  vm.runInContext(`${patchSurface}\nglobalThis.patch=patchPlainText;`, context);
  return { context, code, host, selection, next };
}

test('generic Code text patches its mounted host and preserves the exact caret', () => {
  const f = surfaceFixture();
  assert.equal(f.context.patch({ from: 8, to: 8, insert: 'Q' }), true);
  assert.equal(f.host.node, f.next.node);
  assert.deepEqual(Array.from(f.selection.restored), [f.code.firstChild, 8, f.code.firstChild, 8]);
});

test('generic Code text refuses a different active host and a changed language', () => {
  const f = surfaceFixture();
  f.context.document.activeElement = {};
  assert.equal(f.context.patch({ from: 8, to: 8, insert: 'Q' }), false);
  const language = surfaceFixture();
  language.host.node.attrs.lang = 'javascript';
  assert.equal(language.context.patch({ from: 8, to: 8, insert: 'Q' }), false);
});

function rendererFixture() {
  const code = textElement('QA OS generic\n'), pre = { tagName: 'PRE', children: [code], dataset: {},
    parentElement: { tagName: 'DIV' } };
  code.parentElement = pre;
  const canonical = new WeakMap([[pre, 'canonical']]), generated = new WeakMap([[pre, {
    wrapper: pre.parentElement, code, controls: [] }]]);
  const entry = { ...block(0, oldSource.length, codeNode('QA OS generic')), body: pre };
  const projection = { source: oldSource, blocks: [entry] };
  const lexer = raw => [{ type: 'code', text: raw.slice(4, -4), lang: '' }];
  const context = vm.createContext({
    Node: { TEXT_NODE: 3 }, document: { activeElement: code, createElement: () => {
      const stage = {};
      Object.defineProperty(stage, 'innerHTML', { set(value) { stage.children = [value]; } });
      stage.firstElementChild = null;
      Object.defineProperty(stage, 'firstElementChild', { get() { return stage.children[0]; } });
      return stage;
    } },
    viewer: { contains: () => true }, canPatchVisualProjection: () => true,
    readingGeneratedContainers: generated, visualCanonical: canonical, marked: { lexer, parser: () => {
      const copy = textElement('QA OQS generic\n'), root = { tagName: 'PRE', children: [copy], dataset: {},
        get outerHTML() { return '<pre><code>' + copy.textContent + '</code></pre>'; } };
      copy.parentElement = root; root.firstElementChild = copy;
      return root;
    } },
    sanitizeHtml: value => value, parseEmojis: value => value, RAW_HTML_FENCE: 'not-present',
    _blockHash: () => 'hash', beginProjectedViewerMutation: () => {},
    admitVisualProjection: () => ({ patched: true }),
  });
  vm.runInContext(`${patchRenderer}\nglobalThis.patch=patchVisualCodeText;`, context);
  return { context, code, pre, canonical, generated, projection };
}

test('generic Code renderer keeps the mounted PRE, code text node and controls', () => {
  const f = rendererFixture();
  assert.deepEqual(f.context.patch(1, f.projection, f.code, 0, oldSource.length, 'QA OQS generic', newSource), { patched: true });
  assert.equal(f.code.textContent, 'QA OQS generic\n');
  assert.equal(f.pre.dataset.blockHash, 'hash');
  assert.equal(f.canonical.get(f.pre), '<pre><code>QA OQS generic\n</code></pre>');
});

test('generic Code renderer refuses a changed language or unmounted source', () => {
  const f = rendererFixture();
  f.projection.blocks[0].node.attrs.lang = 'javascript';
  assert.equal(f.context.patch(1, f.projection, f.code, 0, oldSource.length, 'QA OQS generic', newSource), null);
  const unmounted = rendererFixture();
  unmounted.context.viewer.contains = () => false;
  assert.equal(unmounted.context.patch(1, unmounted.projection, unmounted.code, 0, oldSource.length, 'QA OQS generic', newSource), null);
});
