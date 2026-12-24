'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const { parseEmojis } = require(path.join(__dirname, '..', '..', 'src', 'emoji-parser.js'));

const read = file => fs.readFileSync(path.join(__dirname, '..', '..', 'src', file), 'utf8').replace(/\r\n/g, '\n');
const renderer = read('renderer.js');
const scroll = read('editor-scroll.js');
const section = (source, start, end) => {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `${start} ... ${end}`);
  return source.slice(from, to);
};
const renderSource = [
  ['const TIMING =', '\n};'],
  ['function viewBookmarkEntries', 'function viewBookmarkFixedTableY'],
  ['const MAX_UNDO_HISTORY =', 'function updateEditorHistoryControls'],
  ['function cancelEditorScrollRestore', 'function retainCurrentDocumentEditor'],
  ['function renderAdvancedPlacement', 'function startAdvancedPlacement'],
  ['function currentAdvancedPosition', 'function switchVisualPresentation'],
  ['function admitVisualProjection(', 'function patchVisualPlainText'],
  ['function captureExactInput', '// Capture programmatic key edits'],
  ['function recordEditorInputHistory', "markdownEditor.addEventListener('click'"],
  ['// Live preview with fast debounce', '// Sync editor textarea'],
  ['function rootMermaidFencesMatch', '// ---- Incremental DOM patching helpers'],
  ['function _blockHash', '// Wrappers that post-processing'],
  ['// Smart render dispatcher', '// Full render pipeline'],
  ['const codeBlockCopySources', 'function bindCodeBlockCopy'],
].map(([start, end], i) => section(renderer, start, end) + (i === 0 ? '\n};' : '')).join('\n');
const scrollSource = section(scroll, 'const shiftedPreviewViews', 'function normalizedRangeBoundary');
const formatting = read('inline-formatting.js');
const exactSplice = section(formatting, '  function sourceView(', '  function projectContainer(') +
  section(formatting, '  function spliceInput(', '  // Only edited cells');
const normalize = text => text.replace(/\r\n?/g, '\n');
const basis = '# Title\r\n\r\nPlain prose, first checkpoint.\r\n\nNeighbor stays mounted.\r\n\r\n```mermaid\r\ngraph TD\r\n```\r\n';
const target = 'Plain prose, first checkpoint.';
const neighbor = 'Neighbor stays mounted.';
const at = basis.indexOf(target);

function paragraph(text = '') {
  const node = { data: text, nodeType: 3, get length() { return this.data.length; } };
  const element = {
    tagName: 'P', nodeType: 1, childNodes: [node], firstChild: node, dataset: {}, isConnected: true,
    get attributes() { return this.dataset.blockHash ? [{ name: 'data-block-hash', value: this.dataset.blockHash }] : []; },
    get textContent() { return node.data; },
    set textContent(value) { node.data = value; },
    get innerHTML() { return node.data; },
    get outerHTML() {
      return `<p${this.dataset.blockHash ? ` data-block-hash="${this.dataset.blockHash}"` : ''}>${node.data}</p>`;
    },
  };
  node.parentNode = element;
  return element;
}

function harness(initial = basis) {
  const at = initial.indexOf(target);
  const targetNode = paragraph(target), neighborNode = paragraph(neighbor), diagram = {};
  const mounted = [targetNode, neighborNode, diagram];
  const listeners = new Map(), timers = new Map(), frames = [], trace = [], lex = [], wholeRenders = [], undo = [];
  const tab = {}, replacementTab = {};
  const editor = {
    value: normalize(initial), selectionStart: normalize(initial.slice(0, at)).length,
    get selectionEnd() { return this.selectionStart; },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
  };
  let exact = initial, owner = tab, frozen = false, onRetire = null;
  const pre = {}, foreignPre = {};
  const canonical = new WeakMap(), seals = new WeakMap(), readingBodies = new WeakMap();
  const table = { querySelectorAll: () => [pre, foreignPre] };
  let timerId = 0, preview, committed, context;
  const hidden = { classList: { contains: () => false } };
  const settle = () => [editor.selectionStart, editor.selectionEnd];
  const record = (phase, draft = exact) => trace.push({
    phase, draft, caret: settle(), text: mounted[0].textContent,
    nodes: [mounted[0], mounted[0].firstChild, ...mounted.slice(1)],
  });
  const block = (body, raw) => ({ body, type: 'paragraph', from: initial.indexOf(raw), to: initial.indexOf(raw) + raw.length });
  const span = raw => ({ start: normalize(initial.slice(0, initial.indexOf(raw))).length,
    end: normalize(initial.slice(0, initial.indexOf(raw) + raw.length)).length });
  const run = (display, start) => ({ from: 0, display, view: { text: display, at: i => start + i, exact: () => true } });
  const group = (element, text) => ({ element, text, runs: [run(text, span(text).start)],
    tag: element.tagName, canonical: null, presented: text, owners: [] });
  const lexer = text => {
    lex.push(text);
    const inline = /^www\./.test(text) ? 'link' : 'text';
    return [{ type: 'paragraph', raw: text, tokens: [{ type: inline, raw: text, text }] }];
  };
  const render = (mode, text, generation) => {
    wholeRenders.push({ mode, text });
    lexer(text);
    const line = normalize(text).split('\n')[2];
    mounted[0] = paragraph(line);
    vm.runInContext(`visualRendered = { ...visualRendered, generation: ${generation}, source: ${JSON.stringify(text)} }`, context);
    return Promise.resolve();
  };
  const base = {
    markdownEditor: editor, document: { createElement: () => paragraph(), createRange: () => ({ setStart() {}, setEnd() {} }) },
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    viewer: { isConnected: true, contains: node => mounted.includes(node) || mounted.some(body => body.firstChild === node),
      querySelector: () => null, querySelectorAll: () => [] },
    notesPanel: hidden, searchPanel: hidden, visualCanonical: canonical, marked: { lexer }, mermaidSvgCache: new Map(),
    window: { markaloo: { wysiwygPocEnabled: true }, CustomTabs: {
      snapshotExactEditorContent: () => exact, adoptExactEditorContent: text => (exact = text, true),
      hasActiveEditorDraftChanges: () => exact !== initial,
    } },
    currentDocumentActionOwner: () => owner, captureVisualFieldOwner: () => owner,
    isVisualFieldOwnerCurrent: captured => captured === owner,
    isEditMode: true, advancedSequence: 1, fileOpenSequence: 1, editorModeRevision: 1, frozenForShutdown: () => frozen,
    advancedPosition: { tab, revision: 1, sequence: 1, source: initial, saved: {}, intent: {} },
    visualRendered: { tab, sequence: 1, generation: 1, source: initial, blocks: [
      block(targetNode, target), block(neighborNode, neighbor),
    ] },
    renderGeneration: 1, readingRenderCompletion: null, readingDisplay: null,
    visibleMermaidRedraw: null, mermaidSettleResolve: null,
    readingPresentationContext: () => ({}), visualProjectedDraft: null, visualSurface: null,
    previewDebounceTimer: null, pendingEditorScrollRestore: null, advancedScrollPrime: null, advancedScrollRelease: null,
    advancedPositionTimer: null, advancedLayoutTimer: null,
    setTimeout(fn, delay) { timers.set(++timerId, { fn, delay }); return timerId; },
    clearTimeout(id) { if (timers.has(id)) timers.get(id).canceled = true; },
    requestAnimationFrame: fn => frames.push(fn),
    tableColumnSizing: { reset() {} }, tableCellSession: null, hideDocumentContextMenus() {},
    hasVisualFieldDraft: () => false, readingViewport: {
      invalidate() {}, capturePermit: () => ({}), isPermitCurrent: () => true, isIntentCurrent: () => true,
    },
    normaliseReloadSnapshot: normalize, sameReloadDocument: (a, b) => normalize(a) === normalize(b), parseEmojis,
    mayMutateRendererDocument: () => !frozen, setDocumentDirtyState() {}, noteActiveContentMutation() {},
    historyPushExact: text => undo.push(text), headingFolds: { advance() {} }, updateEditorHistoryControls() {},
    holdPresentationAnchoring: () => () => {}, positionPresentationViewport: () => record('settled'),
    retireReadingPresentation() { context.readingDisplay = null; onRetire?.(); },
    captureReadingAdmission(source, generation) { return { source, generation, tab, selection: 1 }; },
    admitReadingPresentation(source, associations, admission, bookmarks) {
      assert.strictEqual(source, admission.source);
      context.readingDisplay = { ...admission, associations, bookmarks };
    },
    publishReadingPresentation(source) {
      assert.strictEqual(source, context.readingDisplay.source);
      assert.ok(readingBodies.get(source)?.size > 0);
      Object.assign(context.readingDisplay, { finalized: true, published: true });
    },
    noteViewerMutation() {}, projectHeadingFolds() {}, tocTracking: { invalidate() {} }, resyncSearchAfterRender() {},
    renderLightFormat: (...args) => (render('light', ...args), true),
    renderMarkdownFull: (...args) => render('full', ...args),
    active: () => true, frozen: () => frozen, identity: () => context.fileOpenSequence,
    editor, sourceTextReceipts: seals, textReceipts: new WeakMap(), pendingSource: true, invalidate() {}, readingBodies,
    usable: () => !context.pendingSource && committed,
    textNodes(root) {
      const leaves = (root === context.viewer ? mounted : [root]).map(body => body.firstChild).filter(Boolean);
      let text = '';
      const nodes = leaves.map(node => {
        const entry = { node, start: text.length };
        text += node.data;
        return entry;
      });
      return { nodes, text };
    },
    Source: class {
      constructor(value) {
        this.original = value;
        this.source = normalize(value);
        this.selection = context.fileOpenSequence;
        this.readingTextSpecs = new WeakMap();
      }
    },
    get committed() { return committed; },
    set committed(source) { committed = source; },
  };
  context = vm.createContext(base);
  const readingTree = section(scroll, 'function readingTree(', 'function readingHighlight');
  const readingBounds = section(scroll, 'const readingBounds =', '\n');
  const captureTextRange = section(scroll, 'function normalizedRangeBoundary(', 'function schedule()');
  vm.runInContext([renderSource, scrollSource, exactSplice, readingTree, readingBounds, captureTextRange, `
    const normalise = normaliseReloadSnapshot;
    const MarkalooTableCells = { normalise, spliceInput };
    const editorScroll = { start() {}, preparePlainPreviewUpdate };
    const preview = viewer;
    _lastRenderedContent = visualRendered.source;
    for (const { body } of visualRendered.blocks) {
      const canonical = plainTextCanonical('P', body.textContent);
      body.dataset.blockHash = canonical.dataset.blockHash;
      visualCanonical.set(body, canonical.outerHTML);
    }
  `].join('\n'), context);
  committed = {
    original: initial, source: normalize(initial), selection: 1, warnings: new Set(),
    bindings: [[targetNode, target], [neighborNode, neighbor]].map(([element, raw]) =>
      ({ element, root: true, kind: 'paragraph', ...span(raw), lines: [] })),
    textGroups: [group(targetNode, target), group(neighborNode, neighbor)],
    editableTables: new Map([[table, { ...span('graph TD') }]]),
  };
  seals.set(committed, { groups: committed.textGroups, gaps: [{ start: span(target).end, end: span(neighbor).start }] });
  const associations = [targetNode, neighborNode].map((body, i) => {
    const fresh = paragraph(body.textContent);
    fresh.dataset.blockHash = body.dataset.blockHash;
    const descriptor = { ...committed.bindings[i], view: committed.textGroups[i].runs[0].view };
    return { fresh, body, descriptor, specs: committed.textGroups[i] };
  });
  readingBodies.set(committed, new Map(associations.map(({ fresh, body, descriptor, specs }) => [fresh, {
    fresh, adopted: body, specs, tree: context.readingTree(fresh), bindings: [{ node: fresh, descriptor }],
  }])));
  const graph = span('graph TD');
  context.readingDisplay = { finalized: true, published: true, generation: 1, tab, selection: 1,
    source: committed, associations, bookmarks: [...associations, { kind: 'diagram', ...graph }] };
  const original = committed;
  context.pre = pre;
  context.foreignPre = foreignPre;
  vm.runInContext('codeBlockCopySources.set(pre, new WeakRef(committed)); codeBlockCopySources.set(foreignPre, new WeakRef({}));', context);
  return {
    readSource: () => exact, trace, lex, wholeRenders, undo, table, projection: () => context.visualRendered,
    nodes: [targetNode, targetNode.firstChild, neighborNode, diagram], committed: () => committed,
    reading: () => context.readingDisplay,
    readingProofs: () => [...readingBodies.get(committed).values()],
    textBookmarks: (start, end) => context.viewBookmarkEntries(context.readingDisplay, { kind: 'text', start, end }),
    crossParagraphSelection: () => context.captureTextRange({
      comparePoint: () => 0, commonAncestorContainer: context.viewer,
      startContainer: targetNode.firstChild, startOffset: 1, endContainer: neighborNode.firstChild, endOffset: 3,
    }),
    copySources: () => vm.runInContext('[codeBlockCopySources.get(pre).deref(), codeBlockCopySources.get(foreignPre).deref()]', context),
    original,
    markThemeBusy(kind) { context[kind] = {}; },
    disableLocalPatch() { context.patchAdvancedPreview = () => false; },
    edit(from, to, insert) {
      editor.selectionStart = normalize(exact.slice(0, from)).length;
      Object.defineProperty(editor, 'selectionEnd', { configurable: true, value: normalize(exact.slice(0, to)).length });
      context.captureExactInput({ inputType: 'insertText' });
      editor.value = editor.value.slice(0, editor.selectionStart) + insert + editor.value.slice(editor.selectionEnd);
      editor.selectionStart += insert.length;
      Object.defineProperty(editor, 'selectionEnd', { configurable: true, value: editor.selectionStart });
      for (const listener of listeners.get('input')) listener();
      preview = context.previewDebounceTimer;
      record('input');
      assert.equal(timers.get(preview).delay, 100);
      return preview;
    },
    cancel() { vm.runInContext('cancelEditorDeferredWork(); editorModeRevision++', context); },
    switchTab() { owner = replacementTab; context.fileOpenSequence++; },
    retireWith(fn) { onRetire = fn; },
    async fire(id = preview, force = false) {
      const timer = timers.get(id);
      assert.ok(timer);
      if (!timer.canceled || force) {
        record('timer');
        timer.fn();
      }
      await new Promise(setImmediate);
    },
    frame() { context.requestAnimationFrame(() => record('frame')); frames.shift()(); },
  };
}

test('first Advanced character uses the exact draft and preserves mounted nodes through the next frame', async () => {
  const h = harness();
  const draft = 'Z' + target;
  const expected = basis.slice(0, at) + 'Z' + basis.slice(at);
  h.edit(at, at, 'Z');
  await h.fire();
  h.frame();
  assert.deepEqual(h.trace.map(({ phase, draft, text }) => [phase, draft, text]), [
    ['input', expected, target], ['timer', expected, target], ['settled', expected, draft], ['frame', expected, draft],
  ]);
  const caret = normalize(basis.slice(0, at)).length + 1;
  for (const event of h.trace) {
    assert.deepEqual(event.caret, [caret, caret]);
    h.nodes.forEach((node, i) => assert.strictEqual(event.nodes[i], node));
  }
  assert.deepEqual(h.lex, [draft]);
  assert.deepEqual(h.wholeRenders, []);
  assert.equal(h.projection().source, expected);
  assert.equal(h.committed().original, expected);
  assert.equal(h.committed().textGroups[1].runs[0].view.at(0), normalize(expected).indexOf(neighbor));
  assert.equal(h.committed().editableTables.get(h.table).start, normalize(expected).indexOf('graph TD'));
  assert.equal(h.reading().published, true);
  assert.strictEqual(h.reading().source, h.committed());
  assert.equal(h.reading().bookmarks.at(-1).start, normalize(expected).indexOf('graph TD'));
  assert.equal(h.readingProofs()[0].tree.children[0], draft);
  assert.equal(h.readingProofs()[1].specs.runs[0].view.at(0), normalize(expected).indexOf(neighbor));
  for (const [text, node] of [[draft, h.nodes[0]], [neighbor, h.nodes[2]]]) {
    const start = normalize(expected).indexOf(text), entries = h.textBookmarks(start, start + text.length);
    assert.equal(entries.length, 1);
    assert.strictEqual(entries[0].body, node);
  }
  const selection = h.crossParagraphSelection();
  assert.ok(selection, 'The rebased separator still covers the Preview selection');
  assert.equal(selection.source.slice(selection.start, selection.end), `${target}\n\nNei`);
  assert.strictEqual(h.copySources()[0], h.committed());
  assert.notStrictEqual(h.copySources()[1], h.committed());
  assert.notStrictEqual(h.copySources()[0], h.original);
  assert.deepEqual(h.undo, [basis]);
});

test('a burst admits only the latest timer and retains one exact undo checkpoint', async () => {
  const h = harness();
  const first = h.edit(at, at, 'A');
  const latest = h.edit(at + 1, at + 1, 'B');
  await h.fire(first, true);
  assert.deepEqual(h.lex, []);
  await h.fire(latest);
  assert.deepEqual(h.lex, [`AB${target}`]);
  assert.deepEqual(h.wholeRenders, []);
  assert.equal(h.trace.filter(entry => entry.phase === 'settled').length, 1);
  assert.deepEqual(h.undo, [basis]);
});

test('forcing the same prose edit through the old renderer trips the no-whole-render and identity controls', async () => {
  const h = harness();
  h.disableLocalPatch();
  h.edit(at, at, 'Z');
  await h.fire();
  assert.deepEqual(h.wholeRenders, [{ mode: 'light', text: h.readSource() }]);
  assert.ok(h.lex.includes(h.readSource()));
  assert.notStrictEqual(h.trace.at(-1).nodes[0], h.nodes[0]);
  assert.equal(h.trace.at(-1).text, 'Z' + target);
  assert.deepEqual(h.undo, [basis]);
});

test('leave, switch, and reentrant retirement do not paint stale work', async () => {
  for (const how of ['leave', 'switch', 'during-retirement']) {
    const h = harness();
    h.edit(at, at, 'Z');
    if (how === 'leave') h.cancel();
    if (how === 'switch') h.switchTab();
    if (how === 'during-retirement') h.retireWith(() => h.switchTab());
    await h.fire(undefined, true);
    assert.deepEqual(h.wholeRenders, [], how);
    assert.equal(h.nodes[0].textContent, target, how);
    assert.equal(h.trace.some(entry => entry.phase === 'settled'), false, how);
  }
});

test('fence edits and block structure changes use the existing render fallback', async () => {
  for (const [from, to, text, mode] of [
    [basis.indexOf('graph TD'), basis.indexOf('graph TD') + 8, 'graph LR', 'full'],
    [at, at, '# ', 'light'], [at, at + target.length, 'www.example.com', 'light'],
  ]) {
    const h = harness();
    h.edit(from, to, text);
    await h.fire();
    assert.deepEqual(h.wholeRenders, [{ mode, text: h.readSource() }]);
    assert.ok(h.lex.includes(h.readSource()));
    assert.equal(h.trace.at(-1).phase, 'settled');
  }
});

test('a local patch preserves light Mermaid eligibility for the next structural edit', async () => {
  const h = harness();
  h.edit(at, at, 'Z');
  await h.fire();
  assert.deepEqual(h.wholeRenders, []);
  h.edit(at, at, '# ');
  await h.fire();
  assert.deepEqual(h.wholeRenders, [{ mode: 'light', text: h.readSource() }]);
});

test('prose defers to the full render while either Mermaid theme batch is outstanding', async () => {
  for (const kind of ['visibleMermaidRedraw', 'mermaidSettleResolve']) {
    const h = harness();
    h.markThemeBusy(kind);
    h.edit(at, at, 'Z');
    await h.fire();
    assert.deepEqual(h.wholeRenders, [{ mode: 'full', text: h.readSource() }], kind);
  }
});

for (const kind of ['visibleMermaidRedraw', 'mermaidSettleResolve']) {
  test(`HTML Mermaid forces the full renderer during ${kind}`, async () => {
    const html = basis.replace('```mermaid\r\ngraph TD\r\n```', '<pre class="mermaid">graph TD</pre>');
    assert.ok(html.includes('<pre class="mermaid">graph TD</pre>'));
    assert.doesNotMatch(html, /```mermaid/i);
    const idle = harness(html);
    idle.disableLocalPatch();
    idle.edit(at, at, 'Z');
    await idle.fire();
    assert.deepEqual(idle.wholeRenders, [{ mode: 'light', text: idle.readSource() }]);

    const busy = harness(html);
    busy.markThemeBusy(kind);
    busy.edit(at, at, 'Z');
    await busy.fire();
    assert.deepEqual(busy.wholeRenders, [{ mode: 'full', text: busy.readSource() }]);
  });
}

test('completing an emoji shortcode falls back to the preprocessing renderer', async () => {
  const h = harness();
  h.edit(at, at + target.length, 'Hello :smile');
  await h.fire();
  assert.deepEqual(h.wholeRenders, []);
  const atColon = at + 'Hello :smile'.length;
  h.edit(atColon, atColon, ':');
  await h.fire();
  assert.deepEqual(h.wholeRenders, [{ mode: 'light', text: h.readSource() }]);
});
