import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import * as marked from 'marked';
import { TextSelection } from 'prosemirror-state';
import { commands, insertVisualText } from './commands.mjs';
import { createSession } from './source.mjs';

const require = createRequire(import.meta.url);
const tableMarked = require('../../src/table-marked.js');
const { parseEmojis } = require('../../src/emoji-parser.js');
const renderer = readFileSync(new URL('../../src/renderer.js', import.meta.url), 'utf8');
const scroll = readFileSync(new URL('../../src/editor-scroll.js', import.meta.url), 'utf8');
const surface = readFileSync(new URL('./markaloo.mjs', import.meta.url), 'utf8');

function between(text, start, end) {
  const first = text.indexOf(start), last = text.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, `missing source anchors: ${start}, ${end}`);
  return text.slice(first, last);
}

const sourceClass = between(scroll, '  class Source {', '    mark(html, descriptor) {') + '\n  }\n';
const upperBound = between(scroll, '  function upperBound(', '  function sliceView(');
const shipping = [
  ['marked.setOptions({', '// HTML ESCAPING AND SANITIZATION'],
  ['function readingAttributeSignature(', 'function retireReadingPresentation('],
  ['function normaliseReloadSnapshot(', 'function sameReloadDocument('],
  ['function isCurrentVisualSource(', 'function renderVisualSource('],
  ['function canPatchVisualProjection(', 'function keepsVisualCodeSpecialBlocks('],
  ['function admitVisualProjectionRange(', 'function beginProjectedViewerMutation('],
  ['function beginProjectedViewerMutation(', 'function isCanonicalPlainText('],
  ['function projectedImageInsertionSlot(', 'function patchVisualImageInsert('],
  ['function provesVisualGapParagraph(', 'function patchVisualGapParagraph('],
  ['function patchVisualGapParagraph(', 'function stageVisualProseRange('],
  ['function stageVisualProseRange(', 'function patchVisualCode('],
].map(([start, end]) => between(renderer, start, end)).join('\n');
const gapSurface = between(surface, '  function patchGapParagraph(', '  function exitList(');
const inputSurface = [
  ['function pointAt(', 'export function createSurface('],
  ['  function listTextCaret(', '  function selectionPoints('],
  ['  function submit(tr,', '  function restoreStyleCaret('],
  ['  function bindingUpdates(', '  function patchPlainText('],
  ['  function patchProseRange(', '  function patchImage('],
  ['  function presentResult(', '  function nextBoundary('],
  ['  function exitList(', '  function openReadOnlyCodeLanguage('],
  ["  viewer.addEventListener('beforeinput'", "  viewer.addEventListener('input'"],
].map(([start, end]) => between(surface, start, end)).join('\n');

function loadInputSurface(scope) {
  vm.runInContext(between(surface, '  const isContextualInsertion =', '  function hasGapCaret('), scope);
  assert.equal(vm.runInContext('typeof isContextualInsertion', scope), 'function',
    'undeclared sliced identifier: isContextualInsertion');
  vm.runInContext(inputSurface, scope);
}

class Element {
  constructor(tag, text = '') {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.parentElement = null;
    this.childNodes = [];
    this.dataset = {};
    this.attributes = [];
    this.classes = new Set();
    this.classList = { contains: name => this.classes.has(name) };
    if (text) this.append({ nodeType: 3, data: text });
  }
  append(node) {
    node.parentElement = this;
    this.childNodes.push(node);
  }
  insertBefore(node, reference) {
    const index = reference === null ? this.childNodes.length : this.childNodes.indexOf(reference);
    assert.notEqual(index, -1, 'insertion reference belongs to parent');
    this.insertions = (this.insertions || 0) + 1;
    node.parentElement = this;
    this.childNodes.splice(index, 0, node);
  }
  before(node) { this.parentElement.insertBefore(node, this); }
  remove() {
    const parent = this.parentElement;
    if (!parent) return;
    parent.childNodes.splice(parent.childNodes.indexOf(this), 1);
    this.parentElement = null;
  }
  closest(selector) {
    if (selector.split(',').some(name => this.classes.has(name.slice(1)))) return this;
    return this.parentElement?.closest(selector) ?? null;
  }
  set className(name) { this.classes = new Set(name.split(' ')); }
  get isContentEditable() { return this.contentEditable === 'true' || this.editable === true; }
  set isContentEditable(value) { this.editable = value; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get firstElementChild() { return this.childNodes.find(node => node.nodeType === 1) ?? null; }
  get textContent() { return this.childNodes.map(node => node.data ?? node.textContent).join(''); }
  get nextElementSibling() {
    return this.parentElement?.childNodes.slice(this.parentElement.childNodes.indexOf(this) + 1)
      .find(node => node.nodeType === 1) ?? null;
  }
  get previousElementSibling() {
    return this.parentElement?.childNodes.slice(0, this.parentElement.childNodes.indexOf(this))
      .findLast(node => node.nodeType === 1) ?? null;
  }
  get outerHTML() {
    const hash = this.dataset.blockHash ? ` data-block-hash="${this.dataset.blockHash}"` : '';
    const editable = this.contentEditable ? ` contenteditable="${this.contentEditable}"` : '';
    return `<${this.tagName.toLowerCase()}${hash}${editable}>${this.childNodes.map(node => node.data ?? node.outerHTML).join('')}</${this.tagName.toLowerCase()}>`;
  }
  hasChildNodes() { return this.childNodes.length > 0; }
  matches(selector) { return selector.split(',').includes(this.tagName.toLowerCase()); }
  contains(node) { return this === node || this.childNodes.some(child => child.contains?.(node)); }
  getElementsByClassName(name) {
    return this.childNodes.flatMap(child => child.nodeType !== 1 ? [] :
      [...(child.classes.has(name) ? [child] : []), ...child.getElementsByClassName(name)]);
  }
}

// Model only the paragraph shapes these fixtures stage, not general HTML.
function template() {
  return {
    content: new Element('fragment'),
    set innerHTML(html) {
      const plain = /^<p>([^<>]*)<\/p>\n?$/.exec(html);
      const emphasized = /^<p><em>([^<>]*)<\/em><\/p>\n?$/.exec(html);
      if (plain) this.content.append(new Element('p', plain[1]));
      if (emphasized) {
        const paragraph = new Element('p');
        paragraph.append(new Element('em', emphasized[1]));
        this.content.append(paragraph);
      }
    },
  };
}

function harness(before = 'Alpha\n\n\n\nOmega', from = 7, insert = 'New') {
  const viewer = new Element('main'), left = new Element('p', 'Alpha');
  const gap = new Element('p'), right = new Element('p', 'Omega');
  gap.classes.add('wysiwyg-gap');
  viewer.append(left); viewer.append(gap); viewer.append(right);
  const tab = {}, otherTab = {}, identity = { key: 'document-a' };
  const oldLeft = { body: left, from: 0, to: 5, type: 'paragraph' };
  const oldRight = { body: right, from: before.indexOf('Omega'), to: before.indexOf('Omega') + 5, type: 'paragraph' };
  const projection = { sequence: 12, generation: 4, tab, documentKey: identity.key,
    source: before, blocks: [oldLeft, oldRight], tableLinks: { preserved: true } };
  const source = before.slice(0, from) + insert + before.slice(from);
  const splice = { from, to: from, insert };
  const next = { from, to: from + insert.length, type: 'paragraph', node: { textContent: insert } };
  const previous = { from: oldLeft.from, to: oldLeft.to };
  const following = { from: oldRight.from + insert.length, to: oldRight.to + insert.length };
  const state = {
    tab, identity, source, live: true, flush: () => {}, sanitize: html => html, stages: 0,
  };
  const context = vm.createContext({
    window: { marked, MarkalooTableMarked: tableMarked, CustomTabs: { snapshotExactEditorContent: () => state.source } },
    marked, parseEmojis, crypto: { randomUUID }, attribute: 'data-test', identity: () => ({}),
    RAW_HTML_FENCE: /@@@html(?:\([^)\r\n]*\))?[ \t]*[\r\n]+([\s\S]*?)[\r\n][ \t]*@@@[ \t]*/g,
    MERMAID_FENCE: /```mermaid[\r\n]+([\s\S]*?)```/g,
    fileOpenSequence: 12, isEditMode: true, advancedSequence: null, readingRenderCompletion: null,
    renderGeneration: 4, visualRendered: projection, visualProjectedDraft: null,
    visualSurface: { owner: 12, composing: false }, frozenForShutdown: () => false,
    currentDocumentActionOwner: () => state.tab,
    currentSaveDocumentIdentity: () => state.identity, saveDocumentIdentityKey: value => value.key,
    notesPanel: { classList: { contains: () => false } }, searchPanel: { classList: { contains: () => false } },
    readingDisplay: false, noteViewerMutation: () => state.flush(), projectHeadingFolds() {}, viewer,
    readingCollapsibleSections: new WeakMap(), readingDiagramWrappers: new WeakMap(),
    readingGeneratedContainers: new WeakMap(), diagramFenceBodies: new WeakMap(),
    document: { createElement: tag => { assert.equal(tag, 'template'); return state.stage = template(); } },
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 }, sanitizeHtml: html => { state.stages++; return state.sanitize(html); },
    _blockHash: html => `hash:${html}`, visualCanonical: new WeakMap(),
  });
  vm.runInContext(`${upperBound}\n${sourceClass}\nglobalThis.makeSource = text => new Source(text);\n${shipping}`, context);
  context.editorScroll = { source: context.makeSource };
  return { context, viewer, left, right, gap, projection, oldLeft, oldRight, splice, next, source,
    previous, following, state, otherTab, call: () => context.patchVisualGapParagraph(
      12, projection, splice, next, source, previous, following, gap, () => state.live) };
}

test('shipping gate inserts exactly one paragraph and admits zero replacements', () => {
  const f = harness();
  const result = f.call();
  assert.ok(result);
  assert.equal(f.viewer.insertions, 1);
  assert.deepEqual(f.viewer.childNodes, [f.left, result.body, f.gap, f.right]);
  assert.equal(result.body.firstChild.data, 'New');
  assert.equal(result.projection.source, f.source);
  assert.equal(result.projection.blocks.length, 3);
  assert.equal(result.projection.blocks[0], f.oldLeft);
  assert.equal(result.projection.blocks[2].body, f.oldRight.body);
  assert.notEqual(result.projection.blocks[2], f.oldRight);
  assert.deepEqual([f.oldRight.from, f.oldRight.to], [9, 14]);
  assert.deepEqual(Array.from(result.projection.blocks, block => [block.from, block.to]),
    [[0, 5], [7, 10], [12, 17]]);
  assert.equal(result.projection.tableLinks, f.projection.tableLinks);
  assert.equal(f.context.visualRendered, result.projection);
  assert.equal(f.context.visualCanonical.get(result.body), result.body.outerHTML);
});

test('ordinary gap insertion uses the isolated renderer route only at the retained blank boundary', () => {
  const f = harness('Alpha\n\nOmega', 7, 'N\n\n');
  f.next.to = 8;
  f.next.node.textContent = 'N';
  f.context.provesVisualGapParagraph = () => { throw new Error('unexpected whole renderer proof'); };
  const result = f.context.patchVisualGapParagraph(12, f.projection, f.splice, f.next, f.source,
    f.previous, f.following, f.gap, () => f.state.live, true);
  assert.ok(result);
  assert.deepEqual(f.viewer.childNodes, [f.left, result.body, f.gap, f.right]);
  assert.equal(result.body.textContent, 'N');

  const unsafe = harness('Alpha\nOmega', 6, 'N\n\n');
  unsafe.next.to = 7;
  unsafe.next.node.textContent = 'N';
  assert.equal(unsafe.context.patchVisualGapParagraph(12, unsafe.projection, unsafe.splice, unsafe.next,
    unsafe.source, unsafe.previous, unsafe.following, unsafe.gap, () => unsafe.state.live, true), null);
  assert.equal(unsafe.viewer.insertions, undefined);
});

test('trusted list Enter and printable input project only the list and place the caret', () => {
  for (const stale of [false, true]) {
    const suffixText = 'Omega\n\n[ref]: /path';
    const f = harness(`- Ne\n\n${suffixText}`, 4, '');
    const previous = f.projection.blocks[0], suffix = f.projection.blocks[1];
    const old = previous.body;
    previous.to = 4;
    previous.type = 'list';
    const list = text => {
      const body = new Element('ul');
      for (const value of text) {
        const item = new Element('li', value);
        item.getAttribute = name => name === 'contenteditable' ? item.contentEditable ?? null : null;
        item.removeAttribute = name => {
          assert.equal(name, 'contenteditable');
          delete item.contentEditable;
        };
        if (item.firstChild) item.firstChild.length = value.length;
        body.append(item);
      }
      body.cloneNode = () => {
        const clone = list(body.children.map(item => item.textContent));
        for (const [index, item] of body.children.entries()) clone.children[index].contentEditable = item.contentEditable;
        clone.dataset = { ...body.dataset };
        return clone;
      };
      body.removeAttribute = name => assert.equal(name, 'contenteditable');
      body.replaceWith = next => { body.before(next); body.remove(); };
      Object.defineProperty(body, 'children', { get: () => body.childNodes.filter(node => node.nodeType === 1) });
      return body;
    };
    const mounted = list(['Ne']);
    old.before(mounted);
    old.remove();
    previous.body = mounted;
    f.context.visualCanonical.set(mounted, mounted.outerHTML);
    mounted.children[0].contentEditable = 'true';
    assert.notEqual(f.context.visualCanonical.get(mounted), mounted.outerHTML);
    let expected = '';
    f.context.document.createElement = tag => {
      assert.equal(tag, 'div');
      return {
        children: [], childNodes: [],
        set innerHTML(html) {
          assert.equal(html, `<ul>\n<li>Ne</li>\n<li>${expected.replaceAll("'", '&#39;')}</li>\n</ul>\n`);
          this.children = this.childNodes = [list(['Ne', expected])];
          for (const item of this.children[0].children) item.focus = () => { focused = item; };
        },
      };
    };
    let beforeinput, focused = mounted.children[0], redraws = 0, prevented = 0, focusOffset = 2;
    Object.defineProperty(f.context.document, 'activeElement', { get: () => focused });
    let focusNode = focused.firstChild;
    const selection = { setBaseAndExtent(a, offset, b, head) {
      assert.deepEqual([a, offset], [b, head]);
      focusNode = b; focusOffset = head;
    } };
    const session = createSession(f.projection.source, {
      acceptChange(before, after) { assert.equal(before, f.state.source); f.state.source = after; return true; },
    });
    const block = session.renderedBlocks()[0], position = block.position + 3, node = block.node.firstChild.firstChild;
    session.submit(session.state.tr.setSelection(TextSelection.create(session.state.doc, position + 2)));
    const hosts = new Map([[focused, { element: focused, block, node, position, item: 0 }]]);
    const scope = vm.createContext({
      session, commands, insertVisualText, hosts, imageHosts: new Map(), listTextHosts: new Map(), mapping: f.projection, owner: 12,
      gap: null, active: hosts.get(focused), blockedImage: false, composing: false, tableInput: null,
      contextTarget: null, dragStart: null, shell: { hidden: false }, status: { dataset: {} },
      scroller: { scrollTop: 0, scrollLeft: 0 }, Node: f.context.Node, NodeFilter: { SHOW_TEXT: 4 },
      viewer: Object.assign(f.viewer, { addEventListener(type, handler) { assert.equal(type, 'beforeinput'); beforeinput = handler; } }),
      document: { getSelection: () => selection, createTreeWalker(element) {
        const nodes = element.childNodes.filter(child => child.nodeType === 3);
        return { nextNode: () => nodes.shift() };
      } },
      current: () => true, notify: reason => assert.equal(reason, ''), selectedTableCell: () => null,
      mappedSelection: () => null, mappedPoint: () => null,
      cellCommands: new Map(), selectionPoints: () => null, hostFor: element => hosts.get(element),
      readSelection: host => host, cancelMouseDrag() {}, selectImage() {}, revealCaret() {},
      place() { return true; }, redraw() { redraws++; },
      callbacks: { stageProseRange: f.context.stageVisualProseRange, noteAttribute() {} },
    });
    loadInputSurface(scope);
    f.state.flush = () => { if (stale) f.context.renderGeneration++; };
    const input = (inputType, data) => beforeinput({
      target: focused, isTrusted: true, inputType, data, preventDefault() { prevented++; },
    });
    input('insertParagraph');
    assert.equal(session.source, `- Ne\n-\n\n${suffixText}`);
    if (stale) {
      assert.equal(redraws, 1);
      assert.ok(f.viewer.contains(mounted));
    } else {
      assert.equal(focusNode, focused, 'empty item gets its own caret');
      assert.equal(focusOffset, 0);
      assert.equal(hosts.get(focused)?.item, 1);
      for (const letter of "don't") {
        expected += letter;
        input('insertText', letter);
        assert.equal(session.source, `- Ne\n- ${expected}\n\n${suffixText}`);
        assert.equal(focusNode, focused.firstChild);
        assert.equal(focusOffset, expected.length);
        assert.equal(scope.mapping.blocks[1].body, suffix.body);
        assert.equal(scope.mapping.blocks[1].from, session.source.indexOf('Omega'));
      }
      assert.equal(redraws, 0);
      assert.equal(prevented, 6);
      assert.equal(f.state.stages, 6);
      assert.ok(!f.viewer.contains(mounted));
    }
  }
});

const refusals = {
  'equal text but another tab': f => { f.state.tab = f.otherTab; },
  'equal text but another document': f => { f.state.identity = { key: 'document-b' }; },
  'stale visual owner': f => { f.context.visualSurface.owner++; },
  'stale render generation': f => { f.context.renderGeneration++; },
  'stale projection identity': f => { f.context.visualRendered = { ...f.projection }; },
  'source snapshot mismatch': f => { f.state.source += '!'; },
  'source splice mismatch': f => { f.splice.insert = 'No'; },
  'nonzero splice': f => { f.splice.to++; },
  'extra gap': f => { const extra = new Element('p'); extra.classes.add('wysiwyg-gap'); f.viewer.append(extra); },
  'gap shifted after following block': f => {
    f.viewer.childNodes = [f.left, f.right, f.gap];
  },
  'interior gap': f => {
    const wrapper = new Element('div');
    f.viewer.childNodes = [f.left, wrapper, f.right]; wrapper.parentElement = f.viewer;
    wrapper.append(f.gap);
  },
  'wrong wrapper ownership': f => {
    const wrapper = new Element('div'); wrapper.append(f.left);
    f.viewer.childNodes = [wrapper, f.gap, f.right]; wrapper.parentElement = f.viewer;
    f.context.readingGeneratedContainers.set(f.left, { wrapper: f.right });
  },
  'ambiguous extra sibling': f => {
    const extra = new Element('div'); extra.parentElement = f.viewer;
    f.viewer.childNodes.splice(2, 0, extra);
  },
  'invalid staged shape': f => { f.state.sanitize = () => '<p><em>New</em></p>'; },
  'wrong source block shape': f => { f.next.type = 'heading'; },
  'selection is no longer live': f => { f.state.live = false; },
};

for (const [name, mutate] of Object.entries(refusals)) {
  test(`refuses ${name} without insertion or admission`, () => {
    const f = harness(); mutate(f);
    // A deliberately stale projection is already different before invocation.
    const visualBefore = f.context.visualRendered;
    const children = [...f.viewer.childNodes];
    const result = f.call();
    if (name === 'invalid staged shape') {
      assert.equal(f.state.stages, 1, 'staging was reached');
      const staged = f.state.stage.content;
      assert.equal(staged.childNodes.length, 1);
      const body = staged.firstElementChild;
      assert.equal(body?.tagName, 'P', 'the staged paragraph exists');
      assert.equal(body.attributes.length, 0);
      assert.equal(body.childNodes.length, 1);
      assert.equal(body.firstChild.tagName, 'EM', 'the sole child is an element, not plain text');
      assert.equal(body.textContent, f.splice.insert, 'the nested element preserves the expected text');
    }
    assert.equal(result, null);
    assert.deepEqual(f.viewer.childNodes, children);
    assert.equal(f.viewer.insertions || 0, 0);
    assert.equal(f.context.visualRendered, visualBefore);
    assert.equal(f.context.visualProjectedDraft, null);
    assert.deepEqual(f.projection.blocks, [f.oldLeft, f.oldRight]);
  });
}

test('refuses marked text despite an exact plain-source splice', () => {
  const f = harness('Alpha\n\n\n\nOmega', 7, 'New *x*');
  assert.equal(f.call(), null);
  assert.equal(f.state.stages, 0);
  assert.equal(f.viewer.insertions || 0, 0);
  assert.equal(f.context.visualRendered, f.projection);
  assert.equal(f.context.visualProjectedDraft, null);
});

test('real slot accepts a correctly owned following wrapper', () => {
  const f = harness(), wrapper = new Element('div');
  wrapper.append(f.right); wrapper.parentElement = f.viewer;
  f.viewer.childNodes = [f.left, f.gap, wrapper];
  f.context.readingGeneratedContainers.set(f.right, { wrapper });
  const slot = f.context.projectedImageInsertionSlot(f.oldLeft, f.oldRight, f.gap);
  assert.equal(slot.parent, f.viewer);
  assert.equal(slot.reference, wrapper);
  const result = f.call();
  assert.ok(result);
  assert.deepEqual(f.viewer.childNodes, [f.left, result.body, f.gap, wrapper]);
});

function foldedFenceHarness() {
  const fence = '```mermaid\nA-->B\n```';
  const before = `# Objects\n\n${fence}\n\n\n\nOmega`;
  const f = harness(before, before.indexOf('\n\nOmega'));
  const heading = new Element('h1', 'Objects'), section = new Element('div');
  const pre = new Element('pre', 'A-->B'), wrapper = new Element('div');
  const pads = [new Element('p'), new Element('p')];
  for (const pad of pads) {
    pad.dataset.blockHash = f.context._blockHash('<p></p>');
    pad.attributes.push({ name: 'data-block-hash', value: pad.dataset.blockHash });
  }
  section.attributes.push({ name: 'class', value: 'collapsible-section' });
  f.context.readingCollapsibleSections.set(heading, {
    section, attributes: f.context.readingAttributeSignature(section),
  });
  wrapper.append(pre);
  f.context.diagramFenceBodies.set(pre, pre.textContent);
  f.context.readingDiagramWrappers.set(pre, wrapper);
  f.viewer.childNodes = [];
  f.viewer.append(heading); f.viewer.append(section);
  for (const node of [pads[0], wrapper, pads[1], f.gap, f.right]) section.append(node);
  const fenceAt = before.indexOf(fence);
  Object.assign(f.oldLeft, { body: pre, from: fenceAt, to: fenceAt + fence.length, type: 'mermaid' });
  Object.assign(f.previous, { from: f.oldLeft.from, to: f.oldLeft.to });
  f.projection.blocks.unshift({ body: heading, from: 0, to: before.indexOf('\n'), type: 'heading' });
  const slot = () => f.context.projectedImageInsertionSlot(f.oldLeft, f.oldRight, f.gap, true);
  return { ...f, heading, section, wrapper, pads, slot };
}

test('real slot inserts inside an owned fold after both Mermaid fence pads', () => {
  const f = foldedFenceHarness();
  const slot = f.slot();
  assert.ok(slot, 'the production gate recognizes the mounted fold and pads');
  assert.equal(slot.parent, f.section);
  assert.equal(slot.reference, f.right);
  assert.equal(slot.left, f.wrapper);
  assert.equal(slot.leftPads?.before, f.pads[0]);
  assert.equal(slot.leftPads?.after, f.pads[1]);
  const result = f.call();
  assert.ok(result);
  assert.equal(f.section.insertions, 1);
  assert.deepEqual(f.viewer.childNodes, [f.heading, f.section]);
  assert.deepEqual(f.section.childNodes, [f.pads[0], f.wrapper, f.pads[1], result.body, f.gap, f.right]);
  assert.equal(result.projection.blocks[2].body, result.body);
});

test('refuses a stale owned fold signature after mutation flush', () => {
  const f = foldedFenceHarness();
  assert.equal(f.slot()?.parent, f.section, 'the fold is canonical before flushing');
  const children = [...f.section.childNodes];
  let flushed = 0;
  f.state.flush = () => {
    flushed++;
    f.section.attributes[0].value = 'collapsible-section collapsed';
  };
  const result = f.call();
  assert.equal(flushed, 1, 'fixture reached the mutation flush');
  assert.equal(f.slot(), null, 'the same fold is now noncanonical');
  assert.equal(result, null);
  assert.equal(f.section.insertions || 0, 0);
  assert.deepEqual(f.section.childNodes, children);
  assert.equal(f.context.visualRendered, f.projection);
  assert.equal(f.context.visualProjectedDraft, null);
});

for (const [name, mutate] of Object.entries({
  owner: f => { f.state.tab = f.otherTab; },
  document: f => { f.state.identity = { key: 'document-b' }; },
  focus: f => { f.state.live = false; },
  slot: f => { f.viewer.childNodes = [f.left, f.right, f.gap]; },
  generation: f => { f.context.renderGeneration++; },
})) {
  test(`rechecks ${name} after mutation flush`, () => {
    const f = harness(); let flushed = 0;
    f.state.flush = () => { flushed++; mutate(f); };
    assert.equal(f.call(), null);
    assert.equal(flushed, 1, 'fixture reached the mutation flush');
    assert.equal(f.viewer.insertions || 0, 0);
    assert.equal(f.context.visualRendered, f.projection);
    assert.equal(f.context.visualProjectedDraft, null);
    assert.deepEqual(f.projection.blocks, [f.oldLeft, f.oldRight]);
  });
}

test('real Source preprocessing and table-aware Marked validate independent boundaries', async t => {
  const f = harness();
  const prove = (before, marker, insert = 'New') => {
    const from = before.indexOf(marker);
    assert.notEqual(from, -1);
    const after = before.slice(0, from) + insert + before.slice(from);
    return f.context.provesVisualGapParagraph(before, after, from, insert, from, insert);
  };
  for (const [name, before, marker, expected] of [
    ['CRLF and BOM', '\ufeffAlpha\r\n\r\n\r\n\r\nOmega', '\r\n\r\nOmega', true],
    ['emoji expansion outside the edit', ':star:\n\n\n\nOmega', '\n\nOmega', true],
    ['reference definition', 'Alpha\n\n\n\nOmega\n\n[id]: /x', '\n\nOmega', false],
    ['literal special placeholder', 'Alpha\n\n\n\nOmega MERMAID_BLOCK_0_0_', '\n\nOmega', false],
    ['unclosed fence consumes insertion', '```\nAlpha\n\n\n\nOmega', '\n\nOmega', false],
    ['closed Mermaid fence outside the edit', '```mermaid\nA-->B\n```\n\n\n\nOmega', '\n\nOmega', true],
    ['inside Mermaid fence', '```mermaid\nA\n\n\n\nOmega\n```', '\n\nOmega', false],
    ['closed raw HTML fence outside the edit', '@@@html\n<b>A</b>\n@@@\n\n\n\nOmega', '\n\nOmega', true],
  ]) {
    await t.test(name, () => assert.equal(prove(before, marker), expected));
  }
  await t.test('protected raw table rejects insertion inside and preserves emoji shortcode', () => {
    const before = '| ```rust\n:star:\n\n\n\nOmega';
    const prepared = f.context.makeSource(before);
    prepared.prepare(parseEmojis, marked, f.context.RAW_HTML_FENCE);
    assert.equal(prepared.protected.length, 1, 'fixture is a real protected table');
    assert.ok(prepared.text.includes(':star:'), 'emoji expansion did not enter the protected table');
    assert.equal(prove(before, '\n\nOmega'), false);
  });
});

test('Mermaid placeholder rejects a paragraph the raw lexer sees after the fence', () => {
  const f = harness();
  const fence = '```mermaid\nflowchart LR\nA-->B\n```\n';
  const before = fence + '\nOmega', from = fence.length, insert = 'New\n';
  const after = before.slice(0, from) + insert + before.slice(from);
  const tokens = tableMarked.create(marked).lexer(after);
  const blocks = tokens.filter(token => token.type !== 'space');
  assert.deepEqual(blocks.map(({ type, text }) => [type, text]),
    [['code', 'flowchart LR\nA-->B'], ['paragraph', 'New'], ['paragraph', 'Omega']]);
  const paragraphAt = tokens.slice(0, tokens.indexOf(blocks[1]))
    .reduce((offset, token) => offset + token.raw.length, 0);
  assert.equal(paragraphAt, from);
  assert.equal(f.context.provesVisualGapParagraph(before, after, from, insert, paragraphAt, 'New'), false,
    'one LF joins New to the Mermaid placeholder');
});

for (const scenario of ['accept', 'owner refusal', 'focus lost during flush', 'ordinary heading gap']) {
  test(`shipping useGap: ${scenario}, one source commit`, () => {
    const ordinary = scenario === 'ordinary heading gap';
    const f = ordinary ? harness('# Alpha\n\nOmega **now**', 9, '') : harness();
    let commits = 0, redraws = 0, patches = 0, clears = 0, placements = 0, focused = true, flushes = 0;
    const refuse = scenario !== 'accept' && !ordinary;
    if (ordinary) {
      f.left.tagName = 'H1';
      f.oldLeft.to = 7;
      f.oldLeft.type = 'heading';
      f.oldRight.to = f.projection.source.length;
      const section = new Element('section');
      f.gap.remove(); f.right.remove();
      f.viewer.append(section); section.append(f.gap); section.append(f.right);
      f.context.readingCollapsibleSections.set(f.left, {
        section, attributes: f.context.readingAttributeSignature(section),
      });
      f.context.provesVisualGapParagraph = () => { throw new Error('unexpected whole renderer proof'); };
    }
    const session = createSession(f.projection.source, {
      acceptChange: (before, after) => { commits++; f.state.source = after; return true; },
    });
    f.gap.isContentEditable = true;
    f.gap.append(new Element('br'));
    const target = { at: ordinary ? 9 : 7, element: f.gap, interior: null, reuseGap: !ordinary };
    if (scenario === 'owner refusal') f.state.identity = { key: 'another-document' };
    f.state.flush = () => { flushes++; if (scenario === 'focus lost during flush') focused = false; };
    let scope;
    scope = vm.createContext({
      TextSelection, gap: target, mapping: f.projection, session, owner: 12, composing: false,
      shell: { hidden: false }, viewer: f.viewer, hosts: new Map(), imageHosts: new Map(), listTextHosts: new Map(),
      document: { activeElement: f.gap, hasFocus: () => focused,
        getSelection: () => ({ isCollapsed: true, anchorNode: f.gap, anchorOffset: 0 }) },
      bindingUpdates: () => [], notify: () => {}, rebaseBindings: () => {},
      clearGap: () => { clears++; scope.gap = null; },
      redraw: () => { redraws++; },
      addHost: body => body, place: () => { placements++; },
      callbacks: { patchGapParagraph: (...args) => { patches++; return f.context.patchVisualGapParagraph(...args); } },
    });
    vm.runInContext(gapSurface, scope);
    if (ordinary) {
      let handler, prevented = false;
      f.viewer.addEventListener = (_, callback) => { handler = callback; };
      scope.current = () => true;
      scope.tableInput = null;
      scope.cancelMouseDrag = () => {};
      loadInputSurface(scope);
      handler({ isTrusted: true, target: f.gap, inputType: 'insertText', data: 'N',
        preventDefault() { prevented = true; } });
      assert.ok(prevented);
      assert.equal(session.validation, 'local');
      assert.equal(f.gap.parentElement.firstElementChild.textContent, 'N');
    } else scope.useGap('New');
    assert.equal(commits, 1);
    assert.equal(session.source, ordinary ? '# Alpha\n\nN\n\nOmega **now**' : 'Alpha\n\nNew\n\nOmega');
    assert.equal(patches, 1, 'surface reached the actual shipping gate');
    assert.equal(clears, 1);
    assert.equal(redraws, Number(refuse));
    assert.equal(placements, Number(!refuse));
    assert.equal((ordinary ? f.gap.parentElement : f.viewer).insertions || 0, Number(!refuse));
    assert.equal(f.context.visualRendered === f.projection, refuse);
    assert.equal(scope.mapping === f.projection, refuse);
    assert.equal(flushes, Number(scenario !== 'owner refusal'));
  });
}

test('retyping in the exact gap reopened by mounted Mermaid Delete does not redraw', () => {
  const fenceA = '```mermaid\nA-->B\n```', fenceB = '```mermaid\nC-->D\n```';
  const imageSource = '![Unrelated](untouched.jpg)';
  const prefix = `${fenceA}\n\n`, suffix = `\n\n${fenceB}\n\n${imageSource}`;
  const before = `${prefix}x${suffix}`, at = prefix.length;
  const f = harness(before, at, 'y');
  const commits = [];
  const session = createSession(before, {
    acceptChange: (old, source) => { commits.push([old, source]); f.state.source = source; return true; },
  });
  const [left, target, right, imageBlock] = session.renderedBlocks();
  assert.equal(target.from, at, 'the source model owns the exact inter-fence paragraph');
  assert.equal(imageBlock.kind, 'Image');
  const letter = new Element('p', 'x'), image = new Element('img');
  const mountFence = (block, text) => {
    const body = new Element('pre', text), wrapper = new Element('div');
    const pads = [new Element('p'), new Element('p')];
    wrapper.classes.add('mermaid-container');
    wrapper.append(body);
    for (const pad of pads) {
      pad.dataset.blockHash = f.context._blockHash('<p></p>');
      pad.attributes.push({ name: 'data-block-hash', value: pad.dataset.blockHash });
    }
    f.context.readingDiagramWrappers.set(body, wrapper);
    f.context.diagramFenceBodies.set(body, text);
    return { entry: { from: block.from, to: block.to, type: 'mermaid', body }, nodes: [pads[0], wrapper, pads[1]] };
  };
  const a = mountFence(left, 'A-->B'), b = mountFence(right, 'C-->D');
  f.projection.blocks = [a.entry, { from: at, to: at + 1, type: 'paragraph', body: letter },
    b.entry, { from: imageBlock.from, to: imageBlock.to, type: 'paragraph', body: image }];
  f.viewer.childNodes = [];
  for (const node of [...a.nodes, letter, ...b.nodes, image]) f.viewer.append(node);
  const document = f.context.document, templateElement = document.createElement;
  const selection = { isCollapsed: true, collapse(node, offset) {
    this.anchorNode = this.focusNode = node;
    this.anchorOffset = this.focusOffset = offset;
  } };
  Object.assign(document, {
    activeElement: letter, hasFocus: () => true, getSelection: () => selection,
    createElement(tag) {
      if (tag === 'template') return templateElement(tag);
      const node = new Element(tag);
      node.focus = () => { document.activeElement = node; };
      return node;
    },
  });
  f.context.isCanonicalPlainText = body => body === letter && body.textContent === 'x';
  const removed = { block: target, element: letter };
  let redraws = 0, insertionAttempts = 0, placement;
  const imageBinding = { block: imageBlock, position: imageBlock.position };
  const scope = vm.createContext({
    TextSelection, gap: null, gapRevision: 0, mapping: f.projection, session, owner: 12, composing: false,
    shell: { hidden: false }, viewer: f.viewer, hosts: new Map([[letter, removed]]),
    imageHosts: new Map([[image, imageBinding]]), listTextHosts: new Map(), document,
    blockedImage: false, active: null, contextTarget: null,
    cancelMouseDrag() {}, selectImage() {}, notify() {}, redraw: () => { redraws++; },
    addHost: body => body, place: (body, offset) => { placement = { body, offset }; },
    callbacks: {
      current: (owner, source) => owner === 12 && source === f.state.source,
      expandAncestors() {},
      stageMermaidParagraphRemoval: f.context.stageVisualMermaidParagraphRemoval,
      patchGapParagraph: (...args) => { insertionAttempts++; return f.context.patchVisualGapParagraph(...args); },
    },
  });
  vm.runInContext([
    between(surface, '  const current = () => !shell.hidden', '  function retireBindings('),
    between(surface, '  function bindingUpdates(', '  function patchPlainText('),
    between(surface, '  function topBody(', '  function patchGapParagraph('),
    gapSurface,
  ].join('\n'), scope);

  const result = session.removeParagraphs(at);
  assert.equal(result.status, 'changed');
  const deleted = prefix + suffix;
  assert.equal(session.source, deleted);
  assert.equal(scope.reopenMermaidGap(result.splice, removed), true, 'mounted Delete really reopened the gap');
  assert.equal(scope.gap.at, at);
  assert.equal(document.activeElement, scope.gap.element);
  assert.equal(f.viewer.contains(letter), false);

  scope.useGap('y');
  const expected = `${prefix}y${suffix}`;
  assert.deepEqual(commits, [[before, deleted], [deleted, expected]]);
  assert.equal(session.source, expected);
  assert.equal(insertionAttempts, 1, 'retype reached strict renderer admission');
  assert.equal(redraws, 0, 'retyping at the restored gap does not redraw');
  assert.equal(scope.mapping.source, expected);
  assert.equal(scope.gap, null);
  assert.equal(placement.offset, 1);
  assert.equal(placement.body.textContent, 'y');
  assert.deepEqual(f.viewer.childNodes, [...a.nodes, placement.body, ...b.nodes, image]);
  assert.equal(scope.imageHosts.get(image), imageBinding);
  assert.equal(imageBinding.block.from, imageBlock.from);
});
