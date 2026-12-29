import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { TextSelection } from 'prosemirror-state';
import { createSession } from './source.mjs';
import { codeLanguageCommand, commands, insertVisualText } from './commands.mjs';
import { applyMermaid, mermaidTarget } from './contextual.mjs';
import { createOpaqueGuard } from './opaque-guard.mjs';
import emoji from '../../src/emoji-parser.js';

test('generic Code Q and Backspace qualify for mounted local text patching without weakening unsafe fences', () => {
  const source = 'Before\n\n```\nQA OS generic\n```\n\nAfter\n';
  const edit = createSession(source);
  const code = edit.renderedBlocks().find(entry => entry.type === 'code');
  assert.ok(code);
  selectSplitText(edit, code, 4);
  let result = edit.submit(insertVisualText(edit.state.tr, 'Q'));
  assert.equal(result.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, source.replace('QA OS generic', 'QA OQS generic'));
  result = edit.submit(edit.state.tr.deleteSelection().delete(edit.state.selection.from - 1, edit.state.selection.from));
  assert.equal(result.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, source);
  const unsafe = createSession(source);
  const target = unsafe.renderedBlocks().find(entry => entry.type === 'code');
  selectSplitText(unsafe, target, 4);
  unsafe.submit(insertVisualText(unsafe.state.tr, '\n```\n'));
  assert.equal(unsafe.validation, 'whole');
});

test('generic Code language and unsafe fence edits stay whole', () => {
  for (const source of ['```\nQA OS generic\n```', '```js\nQA OS generic\n```']) {
    const edit = createSession(source), code = edit.renderedBlocks().find(entry => entry.type === 'code');
    selectSplitText(edit, code, 4);
    edit.submit(insertVisualText(edit.state.tr, source.includes('```js') ? 'Q' : '\n```\n'));
    assert.equal(edit.validation, 'whole');
  }
});

test('generic Code ordinary literal syntax stays local while preprocessor fences stay whole', () => {
  const source = 'Before\n\n```\nvalue\n```\n\nAfter\n';
  const edit = createSession(source), code = edit.renderedBlocks().find(entry => entry.type === 'code');
  selectSplitText(edit, code, 5);
  const literal = ' = 1; const obj = {"key": [1, 2]};\t# note';
  assert.equal(edit.submit(insertVisualText(edit.state.tr, literal)).status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.ok(edit.source.includes('value' + literal));
  const unsafe = createSession(source), target = unsafe.renderedBlocks().find(entry => entry.type === 'code');
  selectSplitText(unsafe, target, 5);
  assert.equal(unsafe.submit(insertVisualText(unsafe.state.tr, '\n@@@html\n<div>x</div>\n@@@')).status, 'changed');
  assert.equal(unsafe.validation, 'whole');
});

test('generic Code multiline CRLF stays local and mixed endings remain opaque', () => {
  const source = 'Before\r\n\r\n```\r\nfirst\r\nsecond\r\n```\r\n\r\nAfter\r\n';
  const edit = createSession(source), code = edit.renderedBlocks().find(entry => entry.type === 'code');
  selectSplitText(edit, code, 2);
  assert.equal(edit.submit(insertVisualText(edit.state.tr, 'Q')).status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.ok(edit.source.includes('fiQrst\r\nsecond'));
  const mixed = createSession(source.replace('first\r\nsecond', 'first\nsecond'));
  const target = mixed.renderedBlocks().find(entry => entry.type === 'code');
  assert.equal(target.node, undefined);
  assert.equal(target.kind, 'Unsupported code');
});

test('generic Code cannot close an earlier unclosed raw HTML fence across blocks', () => {
  const source = '@@@html\n<div>unclosed\n\n```\n@@\n```\n\nAfter\n';
  const edit = createSession(source), code = edit.renderedBlocks().find(entry => entry.type === 'code');
  assert.ok(code);
  selectSplitText(edit, code, 2);
  assert.equal(edit.submit(insertVisualText(edit.state.tr, '@')).status, 'changed');
  assert.equal(edit.validation, 'whole');
});

function selectSplitText(session, block, offset, item = null, head = offset) {
  const { position, node } = block;
  let start = position + 1;
  if (item != null) {
    start += 2;
    for (let i = 0; i < item; i++) start += node.child(i).nodeSize;
  }
  session.submit(session.state.tr.setSelection(TextSelection.create(session.state.doc, start + offset, start + head)));
}

test('trusted Enter splits can be joined byte-for-byte at the recorded right-hand start', async t => {
  for (const { name, source, split, item } of [
    { name: 'paragraph', source: '\uFEFFAlphaBeta\r\n\r\nNext\n',
      split: '\uFEFFAlpha\r\n\r\nBeta\r\n\r\nNext\n', item: null },
    { name: 'bullet with continuation', source: '- Above\r\n- AlphaBeta\n- Below\r\n',
      split: '- Above\r\n- Alpha\n- Beta\n- Below\r\n', item: 1 },
    { name: 'ordered markers with mixed endings', source: '7. Above\r\n8. AlphaBeta\r9. Below\n',
      split: '7. Above\r\n8. Alpha\r9. Beta\r10. Below\n', item: 1 },
  ]) await t.test(name, () => {
    const edit = createSession(source);
    selectSplitText(edit, edit.renderedBlocks()[0], 5, item);
    let result;
    assert.ok(commands.get('enter')(edit.state, tr => { result = edit.submitSplit(tr); }));
    assert.equal(result.status, 'changed');
    assert.equal(edit.source, split);
    assert.ok(result.splitReceipt);

    // A real renderer repaint can reopen the split into separate sections.
    const rebound = createSession(split);
    const right = rebound.renderedBlocks()[item == null ? 1 : 0];
    const rightItem = item == null ? null : item + 1;
    selectSplitText(rebound, right, 2, rightItem, 0);
    assert.equal(rebound.joinSplit(result.splitReceipt), null, 'a backward selection starting at zero is not a join');
    selectSplitText(rebound, right, 0, rightItem);
    assert.equal(rebound.joinSplit({ source: split }), null, 'identical source is not proof of Enter');
    const joined = rebound.joinSplit(result.splitReceipt);
    assert.equal(joined?.status, 'changed');
    assert.deepEqual(Buffer.from(rebound.save()), Buffer.from(source));
    assert.equal(rebound.state.selection.$cursor?.parentOffset, 5);
    assert.equal(rebound.state.selection.$cursor.parent.textContent, 'AlphaBeta');
    assert.equal(rebound.history('undo'), true);
    assert.equal(rebound.source, split);
    assert.equal(rebound.state.selection.$cursor?.parentOffset, 0);
    assert.equal(rebound.history('redo'), true);
    assert.equal(rebound.source, source);
    assert.equal(rebound.state.selection.$cursor?.parentOffset, 5);
  });
});

test('an Enter receipt does not authorize an unrelated, protected, unmapped, or stale start', () => {
  const source = 'AlphaBeta\n\nFirst neighbor\n\n## Heading\n\nAfter heading\n\n' +
    '| A |\n| - |\n| B |\n\nAfter table\n\n```mermaid\ngraph TD\n```\n\nAfter Mermaid\n\n- outer\n  - nested\n';
  const edit = createSession(source);
  selectSplitText(edit, edit.renderedBlocks()[0], 5);
  let result;
  assert.ok(commands.get('enter')(edit.state, tr => { result = edit.submitSplit(tr); }));
  assert.equal(result.status, 'changed');
  const { splitReceipt } = result;
  assert.ok(splitReceipt);
  for (const text of ['Alpha', 'First neighbor', 'After heading', 'After table', 'After Mermaid']) {
    const block = edit.renderedBlocks().find(block => block.node?.textContent === text);
    assert.ok(block, text);
    selectSplitText(edit, block, 0);
    assert.equal(edit.joinSplit(splitReceipt), null, text);
  }
  assert.deepEqual(edit.renderedBlocks().filter(block => !block.node).map(block => block.kind),
    ['Table', 'Mermaid', 'Unsupported list']);
  const split = edit.source;
  const stale = createSession(split.replace('First neighbor', 'Other neighbor'));
  selectSplitText(stale, stale.renderedBlocks()[1], 0);
  assert.equal(stale.joinSplit(splitReceipt), null);
  assert.equal(edit.source, split);
});

test('Enter at the list tail leaves empty-item exit behavior intact', () => {
  const edit = createSession('- Alpha\n');
  selectSplitText(edit, edit.renderedBlocks()[0], 5, 0);
  let result;
  assert.ok(commands.get('enter')(edit.state, tr => { result = edit.submitSplit(tr); }));
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '- Alpha\n-\n');
  assert.equal(result.splitReceipt, undefined);
  assert.equal(edit.joinSplit(result.splitReceipt), null);
});

test('Enter at the start of a list item can rejoin it to the empty left item', () => {
  const source = '7. Above\r\n8. AlphaBeta\r9. Below\n';
  const edit = createSession(source);
  selectSplitText(edit, edit.renderedBlocks()[0], 0, 1);
  let result;
  assert.ok(commands.get('enter')(edit.state, tr => { result = edit.submitSplit(tr); }));
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '7. Above\r\n8.\r9. AlphaBeta\r10. Below\n');
  assert.equal(edit.state.selection.$cursor?.parentOffset, 0);
  assert.equal(edit.state.selection.$cursor.parent.textContent, 'AlphaBeta');
  assert.equal(edit.joinSplit(result.splitReceipt)?.status, 'changed');
  assert.equal(edit.source, source);
  assert.equal(edit.state.selection.$cursor?.parentOffset, 0);
  assert.equal(edit.state.selection.$cursor.parent.textContent, 'AlphaBeta');
});

test('mapped list Enter splits exact bytes without adopting descendants or normalizing custom ordinals', () => {
  const source = '\uFEFF7) AlphaBeta\r\n   - Child\n8) Next\r40) Custom\n';
  const expected = '\uFEFF7) Alpha\r\n   - Child\n8) Beta\n9) Next\r40) Custom\n';
  const edit = createSession(source);
  const block = edit.renderedBlocks()[0];
  const part = block.listText.items[0].parts[0];
  const result = edit.splitListText(block.from, part.run, 5);
  assert.equal(result.status, 'changed');
  assert.deepEqual(Buffer.from(edit.save()), Buffer.from(expected));
  assert.deepEqual(result.caret, { from: block.from, listTextRun: 2, anchor: 0, head: 0, reveal: true });
  assert.equal(edit.history('undo'), true);
  assert.equal(edit.source, source);
  assert.equal(edit.history('redo'), true);
  assert.equal(edit.source, expected);
});

test('mapped list Enter admits an empty task continuation that can still be typed into after reopening', () => {
  const edit = createSession('- [X] Alpha\r\n- [ ] Next');
  const result = edit.splitListText(0, 0, 5);
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '- [X] Alpha\r\n- [ ] &#x20;\r\n- [ ] Next');
  const reopened = createSession(edit.source);
  const continuation = reopened.renderedBlocks()[0].listText.items[1];
  assert.equal(continuation.checked, false);
  assert.equal(reopened.replaceListText(0, continuation.parts[0].run, 0, 0, 'Beta').status, 'changed');
  assert.equal(reopened.source, '- [X] Alpha\r\n- [ ] Beta\r\n- [ ] Next');
});

test('mapped task Enter distinguishes one moved space from an empty task', () => {
  const edit = createSession('- [x] Alpha\n- [ ] Next \n- [ ] Other');
  const result = edit.splitListText(0, 1, 4);
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '- [x] Alpha\n- [ ] Next\n- [ ] &#32;\n- [ ] Other');
  const reopened = createSession(edit.source);
  const item = reopened.renderedBlocks()[0].listText.items[2];
  assert.equal(item.checked, false);
  assert.equal(item.parts[0].text, ' ');
});

test('mapped list Enter cannot repurpose an unmapped child or reinterpret an inline token', () => {
  for (const [source, offset] of [
    ['- Parent with a continuation\n  on a second physical line.\n  - Unsupported child.', 4],
    ['-  Parent\n   - Unsupported child.', 4],
    ['- Parent - item\n  - Child', 7],
  ]) {
    const edit = createSession(source);
    const result = edit.splitListText(0, 0, offset);
    assert.equal(result.status, 'rejected');
    assert.equal(edit.source, source);
    assert.equal(edit.canUndo, false);
  }
});

test('mapped task Enter cannot activate a literal shortcode at the seam', () => {
  const source = '- [ ] :bogus:star:\n- [ ] Neighbor';
  const edit = createSession(source, { expandShortcodes: emoji.parseEmojis });
  assert.equal(emoji.parseEmojis(source), source);
  assert.notEqual(emoji.parseEmojis(':star:'), ':star:');
  assert.equal(edit.splitListText(0, 0, 6).status, 'rejected');
  assert.equal(edit.source, source);
  assert.equal(edit.canUndo, false);
});

test('a heading IME repair cannot reclaim focus after newer in-viewer navigation', async t => {
  const module = readFileSync(new URL('./markaloo.mjs', import.meta.url), 'utf8');
  const functions = ['watchCaretNavigation', 'finishComposition', 'restoreCaret'].map(name => {
    const body = new RegExp(`^  function ${name}\\([^]*?^  }`, 'm').exec(module);
    assert.ok(body, `cannot replay the actual ${name} handoff`);
    return body[0];
  }).join('\n');
  function replay(navigate) {
    const source = '## Offscreen heading';
    const heading = {}, link = {};
    const document = { body: {}, activeElement: heading, hasFocus: () => true };
    const frame = [], listeners = [];
    let finishRender;
    const context = createContext({
      AbortController, document, session: { source }, owner: 1, composing: true,
      compositionFinish: null, compositionCaret: { from: 0, focus: heading, heading: true, viewport: null },
      compositionErrorRevision: 0,
      repairNeeded: true, pendingCaret: null, requestAnimationFrame: run => frame.push(run),
      callbacks: { render: () => new Promise(resolve => { finishRender = resolve; }) },
      window: { addEventListener: (type, run, options) => listeners.push({ type, run, ...options }) },
      viewer: { contains: node => node === heading || node === link },
      hosts: new Map([[heading, { element: heading, block: { from: 0 } }]]),
      place: host => { document.activeElement = host.element; },
    });
    const deliver = (eventType, event) => {
      for (const { type, run, signal } of listeners) {
        if (type === eventType && !signal.aborted) run({ ...event, isTrusted: true });
      }
    };
    runInContext(functions + '\nfinishComposition("end");', context);
    assert.equal(frame.length, 1, 'a repair really was scheduled');
    if (navigate === 'PageDown before repair') {
      // The gesture can move the selection while focus still belongs to the old heading.
      deliver('keydown', { key: 'PageDown', target: heading });
    }
    frame[0]();
    assert.ok(finishRender, 'the renderer really is parked before rebinding');
    if (navigate !== 'PageDown before repair') assert.ok(context.pendingCaret, 'the old caret was queued');
    let expected = heading;
    if (navigate === 'pointer during repair') {
      deliver('pointerdown', { target: link });
      document.activeElement = expected = link;
    } else if (navigate !== 'PageDown before repair') {
      document.activeElement = document.body;
      if (navigate === 'Space during repair') {
        deliver('keydown', { key: ' ', target: document.body });
        expected = document.body;
      } else if (navigate === 'wheel during repair') {
        deliver('wheel', { deltaY: 400, target: document.body });
        expected = document.body;
      }
    }
    runInContext('restoreCaret(pendingCaret);', context);
    assert.equal(document.activeElement, expected, 'repair must respect newer focus or leave the scrolled body alone');
    if (navigate === 'PageDown before repair') assert.equal(context.pendingCaret, null, 'the newer key retires the old selection');
    assert.equal(context.session.source, source);
    finishRender();
  }
  for (const navigate of ['control', 'PageDown before repair', 'pointer during repair', 'Space during repair', 'wheel during repair']) {
    await t.test(navigate, () => replay(navigate));
  }
});

test('a mounted last-letter removal keeps both owned Mermaid wrappers and rebases the suffix', () => {
  const renderer = readFileSync(new URL('../../src/renderer.js', import.meta.url), 'utf8');
  const functions = ['projectedImageInsertionSlot', 'stageVisualMermaidParagraphRemoval', 'admitVisualProjectionRange']
    .map(name => {
      const match = new RegExp(`^function ${name}\\([^]*?^}`, 'm').exec(renderer);
      assert.ok(match, `cannot replay ${name}`);
      return match[0];
    }).join('\n');
  function scenario(change) {
    const root = {};
    const make = (tagName, parentElement = root) => ({
      tagName, parentElement, attributes: [], dataset: {},
      hasChildNodes: () => false, matches: () => false,
      get nextElementSibling() { return order[order.indexOf(this) + 1] ?? null; },
      get previousElementSibling() { return order[order.indexOf(this) - 1] ?? null; },
      remove() { order.splice(order.indexOf(this), 1); this.parentElement = null; },
    });
    const pad = () => Object.assign(make('P'), { attributes: [{}], dataset: { blockHash: '<p></p>' } });
    const left = make('DIV'), right = make('DIV'), letter = Object.assign(make('P'), { textContent: 'x' });
    const order = change === 'no-canonical-pads' ? [left, letter, right] : [pad(), left, pad(), letter, pad(), right, pad()];
    const originalOrder = order.slice();
    const a = make('PRE', left), b = make('PRE', right);
    const blocks = [
      { from: 0, to: 14, body: a, type: 'mermaid' },
      { from: 16, to: 17, body: letter, type: 'paragraph' },
      { from: 19, to: 33, body: b, type: 'mermaid' },
    ];
    const source = '```mermaid\n```\n\nx\n\n```mermaid\n```';
    const after = source.slice(0, 16) + source.slice(17);
    const projection = { source, blocks, sequence: 1, tableLinks: {} };
    const document = { activeElement: letter };
    let liveProjection = projection;
    const diagramFenceBodies = new Map([[a, 'A'], [b, 'B']]);
    const readingDiagramWrappers = new Map([[a, left], [b, right]]);
    const context = createContext({
      projection, document, diagramFenceBodies, readingDiagramWrappers, after, letter,
      viewer: Object.assign(root, { contains: body => body === a || body === b }),
      readingGeneratedContainers: new Map(), readingCollapsibleSections: new Map(),
      _blockHash: text => text, isCanonicalPlainText: body => body === letter && body.canonical !== false,
      canPatchVisualProjection: (owner, value, text) => owner === 1 && value === liveProjection && text === after,
      beginProjectedViewerMutation() { if (change === 'focus-during-mutation') document.activeElement = null; },
      visualProjectedDraft: null, visualRendered: projection, projectHeadingFolds() {},
      block: { ...blocks[1], node: { textContent: 'x' } },
    });
    assert.equal(source[16], 'x');
    if (change === 'missing-fence') diagramFenceBodies.delete(b);
    if (change === 'unexpected-sibling') order.splice(4, 0, make('DIV'));
    if (change === 'stale-paragraph') letter.canonical = false;
    let splice = { from: 16, to: 17, insert: '' };
    if (change === 'wrong-splice') splice = { ...splice, to: 18 };
    context.splice = splice;
    const stage = runInContext(`${functions}
stageVisualMermaidParagraphRemoval(1, projection, splice, block, after, letter);`, context);
    if (!['focus-during-mutation', 'stale-stage', 'control', 'no-canonical-pads', 'owner-changes-on-remove'].includes(change)) {
      assert.equal(stage, null, `${change} must request a redraw before touching the DOM`);
      assert.ok(order.includes(letter));
      return;
    }
    assert.equal(typeof stage, 'function', 'both renderer-owned fence slots were proved');
    if (change === 'stale-stage') liveProjection = { ...projection };
    const newer = { ...projection, sequence: 2 };
    if (change === 'owner-changes-on-remove') {
      const remove = letter.remove.bind(letter);
      letter.remove = () => { remove(); liveProjection = context.visualRendered = newer; };
    }
    const updated = stage();
    if (change === 'stale-stage') {
      assert.equal(updated, null, 'a replacement projection retires the staged removal');
      assert.deepEqual(order, originalOrder);
      return;
    }
    if (change === 'focus-during-mutation') {
      assert.equal(updated, null, 'retiring the renderer may invalidate the staged focus');
      assert.deepEqual(order, originalOrder);
      return;
    }
    if (change === 'owner-changes-on-remove') {
      assert.equal(updated, null, 'removal cannot publish into a replacement owner');
      assert.equal(context.visualRendered, newer);
      assert.equal(context.visualProjectedDraft, null);
      assert.deepEqual(order, originalOrder.filter(node => node !== letter));
      return;
    }
    assert.ok(updated?.projection, 'admitted removal has a new projection');
    assert.deepEqual(order, originalOrder.filter(node => node !== letter), 'only the paragraph is removed');
    if (change === 'no-canonical-pads') assert.equal(updated.gapSlot, null, 'legacy Delete cannot certify this insertion slot');
    else {
      assert.equal(updated.gapSlot.parent, root);
      assert.equal(updated.gapSlot.reference, originalOrder[4], 'gap stays before the right fence pad');
    }
    assert.equal(updated.projection.blocks[0], blocks[0]);
    assert.equal(updated.projection.blocks[1].body, b);
    assert.equal(updated.projection.blocks[1].from, 18);
    assert.equal(updated.projection.blocks[1].to, 32);
    assert.equal(updated.projection.source, after);
    assert.equal(updated.projection.tableLinks, projection.tableLinks);
  }
  for (const change of ['control', 'no-canonical-pads', 'missing-fence', 'unexpected-sibling', 'stale-paragraph',
    'wrong-splice', 'stale-stage', 'focus-during-mutation', 'owner-changes-on-remove']) {
    scenario(change);
  }
});

test('the erased Mermaid paragraph reopens the exact reusable gap only after matching bindings', () => {
  const surface = readFileSync(new URL('./markaloo.mjs', import.meta.url), 'utf8');
  const functions = ['bindingUpdates', 'rebaseBindings', 'reopenMermaidGap'].map(name => {
    const match = new RegExp(`^  function ${name}\\([^]*?^  }`, 'm').exec(surface);
    assert.ok(match, `cannot replay ${name}`);
    return match[0];
  }).join('\n');
  for (const change of ['control', 'stale-binding', 'not-focused', 'lost-focus']) {
    const element = {}, image = {}, caret = {};
    const removed = { block: { from: 15, to: 16, position: 20, type: 'paragraph' }, element };
    const original = { from: 32, to: 35, position: 26, kind: 'Image' };
    const binding = { block: original, position: 28 };
    const shifted = { ...original, from: 31, to: 34, position: 21 };
    const list = { from: 40, to: 60, type: 'list', kind: 'Unsupported list', listText: {} };
    const listBinding = { block: list, run: 0 };
    const shiftedList = { ...list, from: 39, to: 59 };
    const old = { source: 'x' }, next = { source: '' };
    const gapSlot = { parent: {}, reference: {} };
    const calls = [];
    const selection = { isCollapsed: true, focusNode: caret, focusOffset: 0 };
    const document = { activeElement: change === 'not-focused' ? {} : element, getSelection: () => selection };
    const context = createContext({
      owner: 1, mapping: old, session: { source: '', renderedBlocks: () => change === 'stale-binding' ? [] : [shifted, shiftedList] },
      document, hosts: new Map([[element, removed]]), imageHosts: new Map([[image, binding]]),
      listTextHosts: new Map([[{}, listBinding]]),
      gap: null, removed, splice: { from: 15, to: 16 }, cancelMouseDrag() {},
      callbacks: { stageMermaidParagraphRemoval: () => () => { calls.push('apply'); return { projection: next, gapSlot }; } },
      openGap(...args) {
        calls.push(args);
        context.gap = { element: caret };
        if (change !== 'lost-focus') document.activeElement = caret;
      },
    });
    const applied = runInContext(`${functions}\nreopenMermaidGap(splice, removed);`, context);
    assert.equal(applied, change === 'control', 'only a focused, collapsed gap is a completed handoff');
    if (change === 'stale-binding' || change === 'not-focused') {
      assert.deepEqual(calls, []);
      assert.equal(context.mapping, old);
      continue;
    }
    assert.deepEqual(calls, ['apply', [15, null, true, true, gapSlot]]);
    assert.equal(context.hosts.has(element), false);
    assert.equal(binding.block, shifted);
    assert.equal(binding.position, 23);
    assert.equal(listBinding.block, shiftedList);
    assert.equal(context.mapping, next);
  }
});

test('a proven contextual replacement preserves other PM nodes and rebases following edits', () => {
  const table = '| Name | Value |\r\n| --- | --- |\r\n| Duplicate | 7 |';
  const source = `\uFEFFBefore.\n\n${table}\r\n\r\n${table}\n\nAfter.`;
  const session = createSession(source);
  const [, first, second, following] = session.renderedBlocks();
  const { doc } = session.state;
  const candidate = source.slice(0, second.from) + table.replace('Duplicate', 'Updated duplicate') +
    source.slice(second.to);
  assert.equal(session.replaceContextualBlock(first, candidate), null);
  assert.equal(session.replaceContextualBlock(second, candidate.replace('After.', 'Elsewhere.')), null);
  assert.equal(session.replaceContextualBlock(second, candidate, () => false).status, 'rejected');
  assert.equal(session.state.doc, doc);
  assert.equal(session.canUndo, false);
  assert.equal(session.replaceContextualBlock(second, candidate).status, 'changed');
  assert.equal(session.source, candidate);
  assert.equal(session.state.doc.child(1), doc.child(1));
  assert.notEqual(session.state.doc.child(2), doc.child(2));
  assert.equal(session.state.doc.child(3), doc.child(3));
  const later = session.renderedBlocks().at(-1);
  assert.equal(later.from, following.from + candidate.length - source.length);
  assert.equal(later.position, following.position);
  assert.equal(session.submitRange(later.position + 'After'.length + 1,
    later.position + 'After'.length + 1, (state, dispatch) => dispatch(insertVisualText(state.tr, '!'))).status, 'changed');
  assert.equal(session.source, candidate.replace('After.', 'After!.'));
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, candidate);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
});

test('an isolated one-line table cell change agrees with the whole-source path', () => {
  const table = '| Left | Right |\r\n| --- | --- |\n| first x\\|y | keep |';
  const source = `\uFEFFBefore.\r\n\r\n${table}\r\n\r\nAfter.\n\n<div>Keep opaque</div>\r\n`;
  const candidate = source.replace('first x', '**first** x');
  const local = createSession(source), reference = createSession(source);
  const target = local.renderedBlocks()[1];
  assert.equal(target.kind, 'Table');
  assert.equal(local.replaceContextualBlock({ ...target, localTableCell: true }, candidate).status, 'changed');
  assert.equal(local.validation, 'local');
  assert.equal(reference.replaceContextualBlock(target, candidate).status, 'changed');
  assert.equal(reference.validation, 'whole');
  assert.equal(local.source, reference.source);
  assert.ok(local.state.doc.eq(reference.state.doc));
  assert.deepEqual(local.renderedBlocks().map(({ from, to, kind }) => ({ from, to, kind })),
    reference.renderedBlocks().map(({ from, to, kind }) => ({ from, to, kind })));
  assert.equal(local.history('undo'), true);
  assert.equal(local.source, source);
  const structural = source.replace('| first x\\|y | keep |', '| first | keep |\n| another | row |');
  assert.equal(local.replaceContextualBlock({ ...target, localTableCell: true }, structural).status, 'changed');
  assert.equal(local.validation, 'whole', 'new physical lines may not use the local cell witness');
});

test('choosing a code language keeps the fenced body, mixed neighbors and exact Undo', () => {
  const source = '\uFEFF# Code\r\n\r\nprint("hello")\n\n```js\r\nlet a = 1;\r\nlet b = 2;\r\n```\r\n\r\nNext.';
  const session = createSession(source);
  const prose = session.renderedBlocks()[1];
  assert.equal(session.submitRange(prose.position + 2, prose.position + 3, codeLanguageCommand('python')).status, 'changed');
  const converted = source.replace('print("hello")', '```python\nprint("hello")\n```');
  assert.equal(session.source, converted);
  const code = session.renderedBlocks()[2];
  assert.equal(session.updateCodeLanguage(code.from, code.to, '').status, 'changed');
  const plain = converted.replace('```js', '```');
  assert.equal(session.source, plain);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, converted);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, converted);
  assert.deepEqual(session.save(), new TextEncoder().encode(converted));
  assert.equal(codeLanguageCommand('mermaid'), null);
});

test('a tilde fence can relabel a mixed-ending body without changing any other bytes', () => {
  const fence = '  ~~~~  JS \t\r\n  let x = 1;\n  let y = 2;\r\n  ~~~~';
  const source = `\uFEFF# Code\r\n\r\n${fence}\n\n${fence}\r\n\r\nAfter.`;
  const session = createSession(source);
  const [, first, second] = session.renderedBlocks();
  assert.equal(second.kind, 'Unsupported code', 'the body cannot use the writable projection');
  assert.deepEqual(session.codeTarget(second), { language: 'JS', editable: true });
  assert.equal(session.updateCodeLanguage(first.from, second.to, 'python').status, 'rejected');
  assert.equal(session.updateCodeLanguage(second.from, second.to, 'mermaid').status, 'rejected');
  assert.equal(session.updateCodeLanguage(second.from, second.to, 'JS').status, 'unchanged');
  assert.equal(session.canUndo, false);
  const label = source.lastIndexOf('JS');
  const result = session.updateCodeLanguage(second.from, second.to, 'python');
  assert.deepEqual(result, { status: 'changed', splice: { from: label, to: label + 2, insert: 'python' } });
  const expected = source.slice(0, label) + 'python' + source.slice(label + 2);
  assert.equal(session.source, expected);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, expected);

  const protectedSession = createSession(source, { opaqueRanges: () => [{ from: second.from, to: second.to }] });
  assert.equal(protectedSession.codeTarget(second).editable, false);
  assert.equal(protectedSession.updateCodeLanguage(second.from, second.to, 'python').status, 'rejected');
});

test('an isolated bare-label relabel agrees with the full validator without rescanning protected source', () => {
  const fence = '```js\r\nconst value = 1;\n```';
  const protectedText = 'Protected bytes.';
  const source = `\uFEFF# Code\r\n\r\n${fence}\n\n${fence}\r\n\r\n${protectedText}\n\nTail.`;
  const scans = [];
  const witness = createOpaqueGuard(text => {
    scans.push(text);
    const from = text.indexOf(protectedText);
    return [{ from, to: from + protectedText.length }];
  });
  const local = createSession(source, {
    opaqueRanges: witness.ranges,
    keepsSpecialBlocks() { assert.fail('ordinary bare-label splice must not run the full prepass'); },
    acceptChange(before, after, validation, splice) {
      assert.equal(validation, 'local');
      const admit = witness.prepare(before, after, splice);
      assert.ok(admit);
      admit();
      return true;
    },
  });
  const full = createSession(source, { fullValidation: true, opaqueRanges: text => {
    const from = text.indexOf(protectedText);
    return [{ from, to: from + protectedText.length }];
  } });
  const [, first, second, , tail] = local.renderedBlocks();
  assert.equal(second.node, undefined);
  const result = local.updateCodeLanguage(second.from, second.to, 'python');
  assert.equal(result.status, 'changed');
  assert.deepEqual(result, full.updateCodeLanguage(second.from, second.to, 'python'));
  assert.equal(local.validation, 'local');
  assert.equal(full.validation, 'whole');
  assert.equal(local.source, source.slice(0, second.from) + source.slice(second.from).replace('```js', '```python'));
  assert.ok(local.state.doc.eq(full.state.doc));
  const [, unchanged, changed, , following] = local.renderedBlocks();
  assert.deepEqual(unchanged, first);
  assert.equal(changed.node, undefined);
  assert.equal(following.node, tail.node);
  assert.deepEqual(witness.ranges(local.source), [{ from: local.source.indexOf(protectedText),
    to: local.source.indexOf(protectedText) + protectedText.length }]);
  assert.deepEqual(scans, [source]);
});

test('a renderer veto checks exact code changes before source adoption', () => {
  const source = '\uFEFFAbout ```mermaid\r\n\r\nalpha\n\n```js\nlet x = 1;\n```';
  let commits = 0;
  const session = createSession(source, { acceptChange: () => { commits++; return true; } });
  const [, prose, code] = session.renderedBlocks();
  const candidates = [];
  const veto = (before, after, { from, to, insert }) => {
    assert.equal(before, source);
    assert.equal(after, before.slice(0, from) + insert + before.slice(to));
    candidates.push(after);
    return false;
  };
  assert.equal(session.submitRange(prose.position + 2, prose.position + 2, codeLanguageCommand(''), veto).status,
    'rejected');
  assert.equal(session.updateCodeLanguage(code.from, code.to, 'python', veto).status, 'rejected');
  assert.deepEqual(candidates, [
    source.replace('alpha', '```\nalpha\n```'),
    source.replace('```js', '```python'),
  ]);
  assert.equal(commits, 0);
  assert.equal(session.source, source);
});

test('adding a JavaScript label still needs whole-source and special-block validation', () => {
  const source = '# Code\r\n\r\n```\r\nconst answer = 42;\r\n```\r\n\r\n```mermaid\r\ngraph TD\r\nA --> B\r\n```';
  const expected = source.replace('```\r\n', '```javascript\r\n');
  let allowed = false, guardRuns = 0, adoptions = 0;
  const session = createSession(source, {
    keepsSpecialBlocks(before, after, splice) {
      guardRuns++;
      assert.equal(before, source);
      assert.equal(after, expected);
      assert.deepEqual(splice, { from: source.indexOf('```') + 3, to: source.indexOf('```') + 3,
        insert: 'javascript' });
      return allowed;
    },
    acceptChange(before, after, validation) {
      adoptions++;
      assert.equal(validation, 'whole');
      return true;
    },
  });
  const [, code] = session.renderedBlocks();
  const edit = () => session.updateCodeLanguage(code.from, code.to, 'javascript', undefined, { code: {} });
  assert.equal(edit().status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(adoptions, 0);
  allowed = true;
  assert.equal(edit().status, 'changed');
  assert.equal(session.source, expected);
  assert.equal(guardRuns, 2);
  assert.equal(adoptions, 1);
});

function inlineCode(session, from, to, { block = 0, ...options } = {}) {
  const start = session.renderedBlocks()[block].position + 1;
  return session.toggleInlineCode(start + from, start + to, options);
}

test('inline Code wraps the exact reverse selection and reopens without rewriting a duplicate or opaque bytes', () => {
  const source = '\uFEFFBefore word word after.\r\n\r\n<div>Keep this verbatim.</div>\n';
  const session = createSession(source);
  const result = inlineCode(session, 16, 12);
  assert.equal(result.status, 'changed');
  assert.equal(session.validation, 'local');
  assert.deepEqual(result.splice, { from: 13, to: 17, insert: '`word`' });
  const expected = source.replace('word word', 'word `word`');
  assert.equal(session.source, expected);
  assert.equal(session.state.selection.anchor - session.state.selection.head, 4);
  const reopened = createSession(expected);
  const paragraph = reopened.renderedBlocks()[0].node;
  assert.equal(paragraph.child(1).text, 'word');
  assert.equal(paragraph.child(1).marks[0].type.name, 'code');
  assert.deepEqual(reopened.save(), new TextEncoder().encode(expected));
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, expected);
  assert.equal(inlineCode(session, 12, 16).status, 'changed');
  assert.equal(session.source, source);
});

test('inline Code retains encoded neighbors, uses safe delimiters, and unwraps just part of a run', () => {
  const source = 'Before \\`tick\\` after&#32;';
  const session = createSession(source);
  assert.equal(inlineCode(session, 7, 13).status, 'changed');
  assert.equal(session.source, 'Before `` `tick` `` after&#32;');
  assert.equal(inlineCode(session, 8, 12).status, 'changed');
  assert.equal(session.source, 'Before `` ` ``tick`` ` `` after&#32;');
  assert.equal(createSession(session.source).renderedBlocks()[0].node.textContent, 'Before `tick` after ');

  const spaces = createSession('Before word after.');
  assert.equal(inlineCode(spaces, 6, 12).status, 'changed');
  assert.equal(spaces.source, 'Before`  word  `after.');
});

test('inline Code refuses cross-host, multi-line, mixed mark, full paragraph, split surrogate and composition edits', () => {
  const original = 'Alpha 😀 with **bold**.\r\n\r\nNext line\ncontinues here.\n\nLast paragraph.';
  const session = createSession(original);
  const [first, second] = session.renderedBlocks();
  for (const [from, to, reason, options] of [
    [1, 5, 'composing', { composing: true }], [6, 7, 'projection'], [9, 15, 'codeWrapped'],
    [0, first.node.content.size, 'codeSelection'], [2, 13, 'projection', { block: 1 }],
  ]) {
    const result = inlineCode(session, from, to, options);
    assert.equal(result.status, 'rejected');
    assert.equal(result.reasonCode, reason);
  }
  assert.equal(session.toggleInlineCode(first.position + 2, second.position + 3).status, 'rejected');
  assert.equal(session.source, original);
  assert.equal(session.canUndo, false);
  assert.equal(inlineCode(session, 0, 5).status, 'changed');
});

test('inline Code gives the renderer a veto before publishing fence-like spans', () => {
  const source = 'Use \\`\\`tick\\`\\` here.\r\n\r\n<div>Keep raw</div>';
  const candidate = 'Use ``` ``tick`` ``` here.\r\n\r\n<div>Keep raw</div>';
  let commits = 0;
  const session = createSession(source, { acceptChange: () => { commits++; return true; } });
  assert.equal(inlineCode(session, 4, 12, { keepsSpecialBlocks(before, after, { from, to, insert }) {
    assert.equal(before, source);
    assert.equal(after, candidate);
    assert.equal(before.slice(0, from) + insert + before.slice(to), candidate);
    return false;
  } }).status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(commits, 0);
  assert.equal(inlineCode(session, 4, 12).status, 'changed');
  assert.equal(session.validation, 'whole');
  assert.equal(session.source, candidate);
  assert.equal(commits, 1);
});

test('ordinary typing inside inline code cannot grow a delimiter and reinterpret a neighboring block', () => {
  const source = 'Literal ```mermaid\n\nUse `` `tick` `` here.';
  let commits = 0, checks = 0;
  const session = createSession(source, {
    acceptChange: () => { commits++; return true; },
    keepsSpecialBlocks(before, after) {
      checks++;
      assert.equal(before, source);
      assert.match(after, /Use ``` /);
      return false;
    },
  });
  const prose = session.renderedBlocks()[1];
  const at = prose.position + 6;
  const place = () => {
    const { state } = session;
    session.submit(state.tr.setSelection(TextSelection.create(state.doc, at)));
  };
  place();
  assert.equal(session.submit(session.state.tr.insertText('`')).status, 'rejected');
  assert.equal(checks, 1);
  assert.equal(commits, 0);
  assert.equal(session.source, source);
});

test('inline Code targets an individual paragraph even after a joint formatting edit', () => {
  const source = 'First word\n\nSecond paragraph.\r\n\r\n<div>Keep raw</div>';
  const session = createSession(source);
  const [first, second] = session.renderedBlocks();
  assert.equal(session.submitRange(first.position + 7, second.position + 7, commands.get('strong')).status, 'changed');
  assert.equal(session.source, 'First **word**\n\n**Second** paragraph.\r\n\r\n<div>Keep raw</div>');
  assert.equal(inlineCode(session, 0, 5).status, 'changed');
  assert.equal(inlineCode(session, 7, 16, { block: 1 }).status, 'changed');
  assert.equal(session.source, '`First` **word**\n\n**Second** `paragraph`.\r\n\r\n<div>Keep raw</div>');
});

test('inline Code permits neighboring mentions and unwraps autolinks as literal text', () => {
  const mention = createSession('Ping @alice tomorrow.');
  assert.equal(inlineCode(mention, 12, 20).status, 'changed');
  assert.equal(mention.source, 'Ping @alice `tomorrow`.');
  for (const [url, raw] of [['https://example.com', 'https\\://example.com'],
    ['https://www.example.com/', 'https\\://www\\.example.com/'],
    ['https://example.com/a@b.com', 'https\\://example.com/a\\@b.com'],
    ['a@www.example.com', 'a\\@www\\.example.com'],
    ['a@www.example.com@b.com', 'a\\@www\\.example.com\\@b.com'],
    ['https://www.example.com/login?redirect=https://www.example.org&user=alice@example.net',
      'https\\://www\\.example.com/login?redirect=https\\://www\\.example.org&user=alice\\@example.net'],
    ['www.example.com', 'www\\.example.com'], ['me.name@example.com', 'me.name\\@example.com']]) {
    const original = `Read \`${url}\` now.`;
    const session = createSession(original);
    assert.equal(inlineCode(session, 5, 5 + url.length).status, 'changed');
    assert.equal(session.source, `Read ${raw} now.`);
    assert.equal(createSession(session.source).renderedBlocks()[0].node.textContent, `Read ${url} now.`);
    assert.equal(inlineCode(session, 5, 5 + url.length).status, 'changed');
    assert.equal(session.source, original);
  }
});

test('inline Code unwraps against adjoining prose without editing outside the span', () => {
  const original = 'Read https\\://example.com now.';
  const session = createSession(original);
  assert.equal(inlineCode(session, 5, 13).status, 'changed');
  assert.equal(session.source, 'Read `https://`example.com now.');
  assert.equal(inlineCode(session, 5, 13).status, 'changed');
  assert.equal(session.source, original);

  const scoped = createSession('Use `https://registry.npmjs.org`/@scope/pkg for installation.');
  assert.equal(inlineCode(scoped, 4, 30).status, 'changed');
  assert.equal(scoped.source, 'Use https\\://registry.npmjs.org/@scope/pkg for installation.');

  const unsafe = 'Read https:`//example.com` now.';
  const protectedPrefix = createSession(unsafe);
  assert.equal(inlineCode(protectedPrefix, 11, 24).status, 'rejected');
  assert.equal(protectedPrefix.source, unsafe);
});

test('a long inline span retains the baseline autolink passes when escaping grows the text', () => {
  const links = 'https://www.example.net?redirect=https://www.example.org '.repeat(700).trimEnd();
  const escaped = 'https\\://www\\.example.net?redirect=https\\://www\\.example.org '.repeat(700).trimEnd();
  const session = createSession('Read `' + links + '` now.');
  assert.equal(inlineCode(session, 5, 5 + links.length).status, 'changed');
  assert.equal(session.source, 'Read ' + escaped + ' now.');
});

test('typing inside inline code retains the code span but typing at its right edge is prose', () => {
  const session = createSession('Run git');
  assert.equal(inlineCode(session, 4, 7).status, 'changed');
  const base = session.renderedBlocks()[0].position + 1;
  const atRight = session.state.tr.setSelection(TextSelection.create(session.state.doc, base + 7));
  assert.equal(session.submit(insertVisualText(atRight, ' now.')).status, 'changed');
  assert.equal(session.source, 'Run `git` now.');
  const within = session.state.tr.setSelection(TextSelection.create(session.state.doc, base + 5));
  assert.equal(session.submit(insertVisualText(within, 'x')).status, 'changed');
  assert.equal(session.source, 'Run `gxit` now.');
  const replaceTail = session.state.tr.setSelection(TextSelection.create(session.state.doc, base + 8, base + 7));
  assert.equal(session.submit(insertVisualText(replaceTail, 'z')).status, 'changed');
  assert.equal(session.source, 'Run `gxiz` now.');
  const replaceSpan = session.state.tr.setSelection(TextSelection.create(session.state.doc, base + 4, base + 8));
  assert.equal(session.submit(insertVisualText(replaceSpan, 'pnpm')).status, 'changed');
  assert.equal(session.source, 'Run `pnpm` now.');
});

test('typing over two separate code runs does not merge them through the replacement', () => {
  const session = createSession('Run `git` and `npm` now.');
  const base = session.renderedBlocks()[0].position + 1;
  const tr = session.state.tr.setSelection(TextSelection.create(session.state.doc, base + 5, base + 14));
  assert.equal(session.submit(insertVisualText(tr, 'X')).status, 'changed');
  assert.equal(session.source, 'Run `g`X`m` now.');
});

test('inline Code reverses its own toggle on literal paragraph-opening punctuation', () => {
  for (const [original, end] of [['#tag for release.', 1], ['-flag for release.', 1], ['1.2 for release.', 2]]) {
    const session = createSession(original);
    assert.equal(inlineCode(session, 0, end).status, 'changed');
    assert.equal(session.source, '`' + original.slice(0, end) + '`' + original.slice(end));
    assert.equal(inlineCode(session, 0, end).status, 'changed');
    assert.equal(session.source, original);
  }
});

test('image edits bind the chosen duplicate, preserve unchanged spelling, and Undo exact mixed EOLs', () => {
  const image = `![Example](<local image.png> 'Original title')`;
  const source = `\uFEFF# Images\r\n\r\n${image}\r\n\r\n${image}\n\n[Next](#images)\n`;
  const session = createSession(source);
  const [, first, second] = session.renderedBlocks();
  const { path, alt, title } = session.imageTarget(second);
  assert.deepEqual({ path, alt, title }, { path: 'local image.png', alt: 'Example', title: 'Original title' });
  assert.equal(session.updateImage(second.from, second.to, { path, alt, title }).status, 'unchanged');
  assert.equal(session.canUndo, false);
  assert.equal(session.updateImage(first.from, second.to, { path, alt: 'Wrong span', title }).status, 'rejected');
  assert.equal(session.updateImage(second.from, second.to, { path, alt: 'Selected [example]', title }).status, 'changed');
  const edited = source.slice(0, second.from) + String.raw`![Selected \[example\]](<local image.png> 'Original title')` +
    source.slice(second.to);
  assert.equal(session.source, edited);
  const updated = session.renderedBlocks()[2];
  assert.equal(session.updateImage(updated.from, updated.to, null).status, 'changed');
  assert.equal(session.source, source.slice(0, second.from) + source.slice(second.to));
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, edited);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.deepEqual(session.save(), new TextEncoder().encode(source));
});

test('image insertion uses a safe block seam and rejects shares, injected syntax, and protected targets', () => {
  const source = '\uFEFF# Images\r\n\r\n![Reference][asset]\n\n[asset]: photo.png\n';
  const session = createSession(source);
  const [, reference] = session.renderedBlocks();
  assert.equal(session.imageTarget(reference), null);
  assert.equal(session.updateImage(reference.from, reference.to, null).status, 'rejected');
  for (const path of ['//host/share/file.png', '\\\\host\\share\\file.png', 'file://host/a.png', 'C:/%2fhost/a.png',
    'file:////host/a.png', 'file:///%5chost/a.png', 'file:///home/test/logo.png', '/C:relative.png',
    'javascript:alert(1)', 'https://user:pass@example.invalid/x.png', 'local.png>\n\n# Injection']) {
    assert.equal(session.insertImage(reference.from, { path, alt: 'Logo', title: '' }).status, 'rejected', path);
  }
  assert.equal(session.canUndo, false);
  const at = reference.from;
  assert.equal(session.insertImage(at, { path: 'images\\local photo.png', alt: 'Local', title: 'Title "quoted"' }).status, 'changed');
  const expected = source.slice(0, at) + String.raw`![Local](<images/local photo.png> "Title \"quoted\"")` + '\n\n' + source.slice(at);
  assert.equal(session.source, expected);
  const last = createSession('\uFEFF');
  assert.equal(last.insertImage(1, { path: 'https://example.invalid/a.png', alt: '', title: '' }).status, 'changed');
  assert.equal(last.source, '\uFEFF![](<https://example.invalid/a.png>)');
});

test('image insertion passes the zero-width splice and viewport through reusable-gap retry', () => {
  const source = '\uFEFF# Section\r\n\r\nNext\n';
  const at = source.indexOf('Next');
  const insert = '![Logo](<logo.png>)\n\n';
  const after = source.slice(0, at) + insert + source.slice(at);
  const viewport = { before: null, after: null };
  const commits = [];
  const session = createSession(source, {
    acceptChange: (...args) => { commits.push(args); return true; },
  });
  const result = session.insertImage(at, { path: 'logo.png', alt: 'Logo', title: '' }, true, viewport);
  assert.equal(result.status, 'changed');
  assert.equal(result.imageStart, at);
  assert.equal(session.source, after);
  assert.deepEqual(commits, [[source, after, 'whole', { from: at, to: at, insert }, viewport]]);
  assert.equal(commits[0][4], viewport);
});

test('standalone images can keep balanced paths, parenthesized titles, and absolute local paths', () => {
  for (const [authored, path = authored] of [
    ['logos/logo(2026).png'], ['/home/test/logo(2026).png'], ['file:///C:/images/logo.png'],
    [String.raw`logos/logo\(2026\).png`, 'logos/logo(2026).png'],
  ]) {
    const raw = `![Logo](${authored} (Original title))`;
    const source = `\uFEFF${raw}\r\n\r\nNext.`;
    const session = createSession(source);
    const [image] = session.renderedBlocks();
    assert.equal(session.imageTarget(image)?.path, path);
    assert.equal(session.updateImage(image.from, image.to, { path, alt: 'New logo', title: 'Original title' }).status,
      'changed');
    assert.equal(session.source, source.replace('[Logo]', '[New logo]'));
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
});

test('a backward selection formats two paragraphs and preserves the exact mixed-EOL gap', () => {
  const source = '\uFEFFAlpha\r\n\nBeta\n\n<div>Keep</div>\r\n\r\nFinal.';
  const session = createSession(source);
  const [alpha, beta] = session.renderedBlocks();
  const from = alpha.position + 2, to = beta.position + 4;
  assert.equal(session.submitRange(to, from, commands.get('strong')).status, 'changed');
  assert.equal(session.source, '\uFEFFA**lpha**\r\n\n**Bet**a\n\n<div>Keep</div>\r\n\r\nFinal.');
  const { anchor, head } = session.state.selection;
  assert.ok(anchor > head);
  assert.equal(session.submitRange(anchor, head, commands.get('h2')).status, 'changed');
  assert.equal(session.source, '\uFEFF## A**lpha**\r\n\n## **Bet**a\n\n<div>Keep</div>\r\n\r\nFinal.');
  assert.equal(session.history('undo'), true);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, '\uFEFFA**lpha**\r\n\n**Bet**a\n\n<div>Keep</div>\r\n\r\nFinal.');
});

test('wrapping two paragraphs changes only their range, and cannot cross a protected block', () => {
  const source = '\uFEFFAlpha\r\n\r\nBeta\n\n<div>Keep</div>\n\nFinal.';
  const session = createSession(source);
  const [alpha, beta, , final] = session.renderedBlocks();
  assert.equal(session.submitRange(alpha.position + 1, final.position + 3, commands.get('ordered')).status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(session.canUndo, false);
  assert.equal(session.submitRange(alpha.position + 1, beta.position + 5, commands.get('ordered')).status, 'changed');
  assert.equal(session.source, '\uFEFF1. Alpha\r\n2. Beta\n\n<div>Keep</div>\n\nFinal.');
});

test('a backward partial list selection across three paragraphs preserves unopened and unselected bytes', () => {
  const source = '\uFEFFLeft some prose\r\n\r\n**Middle**\n\nOther text right\r\n\r\n<div>Keep</div>\n';
  const session = createSession(source);
  const [first, , last] = session.renderedBlocks();
  const start = first.position + 1 + 'Left '.length;
  const end = last.position + 1 + 'Other text'.length;
  const expected = '\uFEFFLeft \r\n\r\n1. some prose\r\n2. **Middle**\r\n3. Other text\r\n\r\n' +
    ' right\r\n\r\n<div>Keep</div>\n';
  const result = session.submitRange(end, start, commands.get('ordered'));
  assert.equal(result.status, 'changed');
  assert.equal(session.source, expected);
  assert.equal(result.splice.from, source.indexOf('some prose'), 'the raw unselected prefix is outside the splice');
  assert.equal(result.splice.to, source.indexOf(' right'), 'the raw unselected suffix is outside the splice');
  const { $anchor, $head } = session.state.selection;
  assert.deepEqual([$anchor.parent.textContent, $anchor.parentOffset, $head.parent.textContent, $head.parentOffset],
    ['Other text', 10, 'some prose', 0]);
  const reopened = createSession(expected);
  assert.deepEqual(reopened.renderedBlocks().map(block => block.kind), ['writable', 'writable', 'writable', 'Raw HTML/CSS']);
  assert.equal(reopened.source, expected);
  assert.ok(session.history('undo'));
  assert.equal(session.source, source);
  assert.ok(session.history('redo'));
  assert.equal(session.source, expected);
});

test('a partial list does not create an item for an endpoint with no selected text', () => {
  const source = 'Earlier\r\n\r\n\r\nNext middle\n\n<div>Keep</div>';
  const session = createSession(source);
  const [earlier, next] = session.renderedBlocks();
  assert.equal(session.submitRange(earlier.position + 8, next.position + 5, commands.get('bullet')).status, 'changed');
  assert.equal(session.source, 'Earlier\r\n\r\n\r\n- Next\n\n middle\n\n<div>Keep</div>');
});

test('a partial list cannot take ownership when preserving the raw suffix would continue the list item', () => {
  const source = 'Left some\n\nNext  right\n\n<div>Keep</div>';
  const session = createSession(source);
  const [left, next] = session.renderedBlocks();
  assert.equal(session.submitRange(left.position + 6, next.position + 5, commands.get('bullet')).status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(session.canUndo, false);
});

test('ordinary edits preserve literal spaces at unselected paragraph edges', () => {
  const source = ' Alpha \r\n\r\nOther after ';
  const session = createSession(source);
  const [alpha] = session.renderedBlocks();
  const caret = alpha.position + 3;
  assert.equal(session.submitRange(caret, caret, (state, dispatch) => dispatch(state.tr.insertText('X'))).status,
    'changed');
  assert.equal(session.source, ' AXlpha \r\n\r\nOther after ');
  const [changed, other] = session.renderedBlocks();
  assert.equal(session.submitRange(changed.position + 2, other.position + 6, commands.get('strong')).status,
    'changed');
  assert.equal(session.source, ' **AXlpha&#32;**\r\n\r\n**Other** after ');
});

test('a later paragraph join preserves the raw outer spaces outside the deleted range', () => {
  const session = createSession(' right\r\n\r\nFinal ');
  const [left, right] = session.renderedBlocks();
  assert.equal(session.submitRange(left.position + 3, right.position + 4,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
  assert.equal(session.source, ' ral ');
});

test('a later paragraph join does not replace a retained entity with a deleted literal space', () => {
  const session = createSession('   Alpha\n\n&#32;Final ');
  const [left, right] = session.renderedBlocks();
  assert.equal(session.submitRange(left.position + 2, right.position + 1,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
  assert.equal(session.source, ' &#32;Final ');
  assert.equal(createSession(session.source).renderedBlocks()[0].kind, 'writable');
});

test('a join refuses to move an untouched space entity into an unsupported paragraph interior', () => {
  for (const source of [' Alpha\n\n&#32;Final', 'Alpha\n\n&#32;Final', '**Alpha**\n\n**&#32;Final**']) {
    const session = createSession(source);
    const [left, right] = session.renderedBlocks();
    assert.equal(session.submitRange(left.position + 1 + left.node.content.size, right.position + 1,
      (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'rejected');
    assert.equal(session.source, source);
    assert.equal(session.canUndo, false);
  }
});

test('a join preserves an interior hash in a retained suffix without adding an escape', () => {
  const session = createSession('&#32;Left some\n\nRight # tail');
  const [left, right] = session.renderedBlocks();
  const result = session.submitRange(left.position + 7, right.position + 7,
    (state, dispatch) => dispatch(state.tr.deleteSelection()));
  assert.equal(result.status, 'changed');
  assert.equal(session.source, '&#32;Left # tail');
  assert.equal(createSession(session.source).renderedBlocks()[0].kind, 'writable');
});

for (const prefix of ['#', '##', '-', '+', '1.', '1)']) {
  test(`a join keeps the exact ${prefix} prefix before a marked space entity`, () => {
    const original = `${prefix}Alpha\n\n**Right&#32;**`;
    const expected = `${prefix}**Right&#32;**`;
    const session = createSession(original);
    const [left, right] = session.renderedBlocks();
    assert.equal(left.kind, 'writable');
    assert.equal(right.kind, 'writable');
    const result = session.submitRange(left.position + 1 + prefix.length, right.position + 1,
      (state, dispatch) => dispatch(state.tr.deleteSelection()));
    assert.equal(result.status, 'changed');
    assert.equal(session.source, expected);
    assert.equal(createSession(session.source).renderedBlocks()[0].kind, 'writable');
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, original);
    assert.equal(session.history('redo'), true);
    assert.equal(session.source, expected);
  });
}

test('a join refuses to discard the retained backslash of a paragraph-opening escape', () => {
  const original = '\\# Alpha\n\n**Right&#32;**';
  const session = createSession(original);
  const [left, right] = session.renderedBlocks();
  assert.equal(left.kind, 'writable');
  assert.equal(right.kind, 'writable');
  assert.equal(session.submitRange(left.position + 2, right.position + 1,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'rejected');
  assert.equal(session.source, original);
  assert.equal(session.canUndo, false);
});

test('a typed join can recreate the left paragraph without keeping its deleted seam', () => {
  const original = '&#32;**Left Xtail**\n\n**Right tail**';
  const session = createSession(original);
  const [left, right] = session.renderedBlocks();
  const result = session.submitRange(left.position + 7, right.position + 7,
    (state, dispatch) => dispatch(state.tr.insertText('X')));
  const expected = '&#32;**Left Xtail**';
  assert.equal(result.status, 'changed');
  assert.equal(session.source, expected);
  assert.equal(createSession(expected).renderedBlocks()[0].kind, 'writable');
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, original);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, expected);
});

test('typing over a partial paragraph range keeps both raw outside edges', () => {
  const session = createSession(' Left some\r\n\r\nRight tail ');
  const [left, right] = session.renderedBlocks();
  assert.equal(session.submitRange(left.position + 7, right.position + 6,
    (state, dispatch) => dispatch(state.tr.insertText('X'))).status, 'changed');
  assert.equal(session.source, ' Left X tail ');
  assert.equal(createSession(session.source).renderedBlocks()[0].kind, 'writable');
});

test('a range join preserves the edge entity and continues one mark through the seam', () => {
  for (const middle of ['', 'X']) {
    const original = '&#32;**Left some**\n\n**Right tail**';
    const session = createSession(original);
    const [left, right] = session.renderedBlocks();
    const result = session.submitRange(left.position + 7, right.position + 6, (state, dispatch) =>
      dispatch(middle ? state.tr.insertText(middle) : state.tr.deleteSelection()));
    assert.equal(result.status, 'changed');
    const expected = `&#32;**Left ${middle} tail**`;
    assert.equal(session.source, expected);
    assert.equal(createSession(expected).renderedBlocks()[0].kind, 'writable');
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, original);
    assert.equal(session.history('redo'), true);
    assert.equal(session.source, expected);
  }
});

test('a same-text paragraph join recognizes retained literal edges and the surviving EOL', () => {
  const session = createSession(' Same line\ncontinued\n\n&#32;Same line\r\ncontinued');
  const [left, right] = session.renderedBlocks();
  assert.equal(session.submitRange(left.position + 6, right.position + 6,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
  assert.equal(session.source, ' Same line\r\ncontinued');
});

test('a partial list balances intersected marks without changing the retained Markdown', () => {
  const source = '\uFEFF**Beforechosen**\r\n\r\n*Otherafter*\r\n';
  const session = createSession(source);
  const [left, right] = session.renderedBlocks();
  const result = session.submitRange(left.position + 7, right.position + 6, commands.get('bullet'));
  assert.equal(result.status, 'changed');
  assert.equal(session.source, '\uFEFF**Before**\r\n\r\n- **chosen**\r\n- *Other*\r\n\r\n*after*\r\n');
  assert.equal(result.splice.from, source.indexOf('chosen'));
  assert.equal(result.splice.to, source.indexOf('after'));
  assert.deepEqual(createSession(session.source).renderedBlocks().map(block => block.kind),
    ['writable', 'writable', 'writable']);
});

test('a partial list preserves line breaks that precede or follow the selected text', () => {
  const source = 'First line\r\nBefore chosen\r\n\r\nOther after\nLast line';
  const session = createSession(source);
  const [left, right] = session.renderedBlocks();
  assert.equal(session.submitRange(left.position + 1 + 'First line\nBefore '.length, right.position + 6,
    commands.get('bullet')).status, 'changed');
  assert.equal(session.source, 'First line\r\nBefore \r\n\r\n- chosen\r\n- Other\r\n\r\n after\nLast line');
  assert.deepEqual(createSession(session.source).renderedBlocks().map(block => block.kind),
    ['writable', 'writable', 'writable']);
});

test('erasing a whole paragraph leaves both adjacent separators and opaque bytes intact', () => {
  const source = '\uFEFF# First\r\n\r\nx\n\n<div>Keep</div>\n';
  const session = createSession(source);
  const [, paragraph, opaque] = session.renderedBlocks();
  assert.equal(session.removeParagraphs(opaque.from).status, 'rejected');
  assert.equal(session.removeParagraphs(paragraph.from).status, 'changed');
  assert.equal(session.source, source.replace('x', ''));
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, source.replace('x', ''));
  assert.equal(session.insertParagraph(paragraph.from, 'y', true).status, 'changed');
  assert.equal(session.source, source.replace('x', 'y'));
});

test('only an erased gap can reopen a CR-LF seam without changing its neighbors', () => {
  for (const [before, after] of [['\r\r', '\n\n'], ['\r', '\n']]) {
    const source = `\uFEFF# First${before}X${after}## Next`;
    const session = createSession(source);
    const [, paragraph] = session.renderedBlocks();
    assert.equal(session.removeParagraphs(paragraph.from).status, 'changed');
    assert.equal(session.insertParagraph(paragraph.from, 'Y').status, 'rejected');
    assert.equal(session.source, source.replace('X', ''));
    assert.equal(session.insertParagraph(paragraph.from, 'Y', true).status, 'changed');
    assert.equal(session.source, source.replace('X', 'Y'));
  }
});

test('a range deletion preserves surviving blocks and separators at either edge of a merged section', () => {
  const source = '\uFEFFAlpha\r\n\nBeta\n\nGamma';
  for (const [keepFirst, expected, next] of [
    [true, '\uFEFFAlpha\r\n\n\n\nGamma', '\uFEFFAlphaZ\r\n\n\n\nGamma'],
    [false, '\uFEFF\n\nGamma', '\uFEFF\n\nZGamma'],
  ]) {
    const session = createSession(source);
    const [alpha, beta, gamma] = session.renderedBlocks();
    const [anchor, head] = keepFirst ? [alpha.position + 6, beta.position + 5] :
      [gamma.position + 1, alpha.position + 1];
    assert.equal(session.submitRange(anchor, head, (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
    assert.equal(session.source, expected);
    assert.equal(session.submit(session.state.tr.insertText('Z')).status, 'changed');
    assert.equal(session.source, next);
    assert.equal(session.history('undo'), true);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
});

test('erasing a paragraph cannot merge its neighboring lists and directs the author to Advanced', () => {
  const source = '- One\n\nX\n\n- Two';
  const session = createSession(source);
  const [, paragraph] = session.renderedBlocks();
  assert.deepEqual(session.removeParagraphs(paragraph.from), {
    status: 'rejected',
    reason: 'Erasing this text would change neighboring Markdown. Use Advanced to remove it.',
  });
  assert.equal(session.source, source);
  assert.equal(session.canUndo, false);
});

test('a range deletion follows the selected duplicate and leaves both mixed-EOL separators in place', () => {
  const source = 'Same text\r\n\r\nSame text\n\nNext';
  const session = createSession(source);
  const [first, second] = session.renderedBlocks();
  assert.equal(first.node.textContent, second.node.textContent);
  assert.equal(session.submitRange(first.position + 1, second.position + 1,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
  assert.equal(session.source, '\r\n\r\nSame text\n\nNext');
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
});

test('a same-text paragraph join deletes only the selected mixed-EOL span and keeps the caret', () => {
  const source = 'Same text\r\n\r\nSame text\n\nNext';
  const session = createSession(source);
  const [first, second] = session.renderedBlocks();
  assert.equal(session.submitRange(first.position + 5, second.position + 5,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
  assert.equal(session.source, 'Same text\n\nNext');
  assert.equal(session.state.selection.$head.parentOffset, 4);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
});

test('a same-text multiline join keeps the exact line ending of the surviving suffix', () => {
  for (const [firstEnding, secondEnding, backward] of [['\r\n', '\n', false], ['\n', '\r\n', true]]) {
    const source = `Same line${firstEnding}continued${firstEnding}${firstEnding}Same line${secondEnding}continued\n\nNext`;
    const expected = `Same line${secondEnding}continued\n\nNext`;
    const session = createSession(source);
    const [first, second] = session.renderedBlocks();
    const points = [first.position + 5, second.position + 5];
    if (backward) points.reverse();
    assert.equal(session.submitRange(...points, (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'changed');
    assert.equal(session.source, expected);
    assert.equal(session.state.selection.$head.parentOffset, 4);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
    assert.equal(session.history('redo'), true);
    assert.equal(session.source, expected);
  }
});

test('a same-text join does not normalize retained endings on both sides to make the block writable', () => {
  const firstText = 'Same line\r\nmiddle\r\ncontinued';
  const secondText = 'Same line\nmiddle\ncontinued';
  const source = `${firstText}\r\n\r\n${secondText}\n\nNext`;
  const session = createSession(source);
  const [first, second] = session.renderedBlocks();
  const offset = 'Same line\nmid'.length;
  assert.equal(session.submitRange(first.position + 1 + offset, second.position + 1 + offset,
    (state, dispatch) => dispatch(state.tr.deleteSelection())).status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(session.canUndo, false);
});

test('a later list wrap does not normalize the separator to an unselected block in the same section', () => {
  const session = createSession('Alpha\n\nBeta\r\n\r\n\r\nGamma');
  const [alpha, , gamma] = session.renderedBlocks();
  assert.equal(session.submitRange(alpha.position + 1, gamma.position + 6, commands.get('strong')).status, 'changed');
  const [first, second] = session.renderedBlocks();
  assert.equal(session.submitRange(first.position + 1, second.position + 5, commands.get('bullet')).status, 'changed');
  assert.equal(session.source, '- **Alpha**\n- **Beta**\r\n\r\n\r\n**Gamma**');
});

test('fully selected paragraphs can be removed atomically with neighbors and BOM unchanged', () => {
  const source = '\uFEFF# First\r\n\r\nAlpha\n\nBeta\r\n\r\nGamma';
  const session = createSession(source);
  const [, alpha, beta] = session.renderedBlocks();
  assert.equal(session.removeParagraphs(alpha.from, beta.from).status, 'changed');
  assert.equal(session.source, '\uFEFF# First\r\n\r\n\r\n\r\nGamma');
  assert.equal(session.insertParagraph(alpha.from, 'New', true).status, 'changed');
  assert.equal(session.source, '\uFEFF# First\r\n\r\nNew\r\n\r\nGamma');
  assert.equal(session.history('undo'), true);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
});

test('host adoption must succeed before the visual source and state move', () => {
  const source = '\uFEFFSome words.\r\n\r\n<div>Keep</div>\n';
  let owned = source, accept = false, calls = 0;
  const session = createSession(source, { acceptChange(before, after) {
    calls++;
    assert.equal(before, owned);
    if (!accept) return false;
    owned = after;
    return true;
  } });
  const { state } = session;
  session.submit(state.tr.setSelection(TextSelection.create(state.doc, 4)));
  assert.equal(calls, 0);
  assert.equal(session.submit(session.state.tr.insertText('x')).status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(session.state.doc, state.doc);
  accept = true;
  assert.equal(session.submit(session.state.tr.insertText('x')).status, 'changed');
  assert.equal(owned, source.replace('Some', 'Soxme'));
  assert.equal(session.source, owned);
  assert.equal(session.history('undo'), false, 'the integration has one host-owned history');
});

test('a writable gap after an opaque block inserts an exact standalone paragraph', () => {
  const table = '| Name | Value |\r\n| --- | --- |\r\n| Same | 7 |';
  const diagram = '```mermaid\nflowchart LR\n  A --> B\n```';
  const image = '![logo](logo.png)';
  const source = `\uFEFF${table}\r\n\r\n${table}\n\n${diagram}\r\n\r\n${image}\n\n${table}\r\n`;
  for (const [at, paragraph, expected] of [
    [1, 'At the start.', `\uFEFFAt the start.\r\n\r\n${source.slice(1)}`],
    [source.indexOf(table, 2), 'Between tables.', source.replace(`\r\n\r\n${table}`, `\r\n\r\nBetween tables.\r\n\r\n${table}`)],
    [source.indexOf(diagram), 'Between the table and diagram.', source.replace(diagram, `Between the table and diagram.\n\n${diagram}`)],
    [source.lastIndexOf(table), 'After the image.', source.slice(0, source.lastIndexOf(table)) + `After the image.\r\n\r\n${table}\r\n`],
    [source.length, 'At the end.', source + '\r\nAt the end.'],
  ]) {
    let changes = 0;
    const session = createSession(source, { acceptChange(before, after, _validation, splice) {
      changes++;
      assert.equal(before, source);
      assert.equal(before.slice(0, splice.from) + splice.insert + before.slice(splice.to), after);
      return true;
    } });
    assert.equal(session.insertParagraph(at, paragraph).status, 'changed');
    assert.equal(session.source, expected);
    assert.equal(changes, 1);
  }
});

test('gap input rejects interior positions and preserves source on host refusal', () => {
  const source = '\uFEFF<div>Locked content.</div>\r\n\r\nSome words.';
  let changes = 0;
  const session = createSession(source, { acceptChange() { changes++; return false; } });
  assert.equal(session.insertParagraph(source.indexOf('Locked'), 'New text.').status, 'rejected');
  assert.equal(session.insertParagraph(1, 'New text.').status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(changes, 1);
});

test('blank lines extend only the selected source seam and roundtrip with exact EOLs', () => {
  for (const ending of ['\n', '\r\n', '\r']) {
    const prefix = `\uFEFFBefore.${ending.repeat(2)}`;
    const suffix = '## After\n\nKept.';
    const source = prefix + suffix;
    const edit = createSession(source);
    const at = prefix.length;
    assert.deepEqual(edit.insertBlankLines(at, 2), {
      status: 'changed', splice: { from: at, to: at, insert: ending.repeat(2) },
      lines: [at, at + ending.length],
    });
    const twice = prefix + ending.repeat(2) + suffix;
    assert.equal(edit.source, twice);
    assert.equal(edit.insertBlankLines(at + ending.length * 2, 1).status, 'changed');
    assert.equal(edit.source, prefix + ending.repeat(3) + suffix);
    assert.equal(edit.history('undo'), true);
    assert.equal(edit.source, twice);
    assert.equal(edit.history('undo'), true);
    assert.equal(edit.source, source);
    assert.equal(edit.history('redo'), true);
    assert.equal(Buffer.from(createSession(edit.source).save()).toString(), twice);
  }
});

test('blank lines at EOF preserve the final block and refuse an interior list seam', () => {
  const eof = createSession('\uFEFFLast paragraph.');
  const at = eof.source.length;
  assert.deepEqual(eof.insertBlankLines(at, 2).lines, [at + 1, at + 2]);
  assert.equal(eof.insertBlankLines(at + 2, 1).status, 'changed');
  assert.equal(eof.source, '\uFEFFLast paragraph.\n\n\n');
  const source = '- One\r\n-\r\n- Three\r\n\r\n## Next\n';
  const edit = createSession(source);
  assert.equal(edit.insertBlankLines(source.indexOf('-\r\n'), 2, true).status, 'rejected');
  assert.equal(edit.insertBlankLines(source.indexOf('\n'), 2, true).status, 'rejected');
  assert.equal(edit.source, source);
  assert.equal(edit.canUndo, false);
});

test('blank lines preserve existing spaces and tabs in the separator', () => {
  const prefix = 'Before.\n \t\n', suffix = '## After\n';
  const edit = createSession(prefix + suffix);
  assert.equal(edit.insertBlankLines(prefix.length, 2).status, 'changed');
  assert.equal(edit.source, prefix + '\n\n' + suffix);
  for (const stop of [0, 1]) {
    const eof = createSession(prefix + '    ');
    const at = eof.source.length;
    const { lines } = eof.insertBlankLines(at, 2);
    assert.deepEqual(lines, [at + 1, at + 2]);
    assert.equal(eof.insertParagraph(lines[stop], 'Typed.', true).status, 'changed');
    assert.equal(eof.source, prefix + '    ' + '\n'.repeat(stop + 1) + 'Typed.' + '\n'.repeat(1 - stop));
  }
});

test('adding EOF prose terminates trailing indentation without removing it', () => {
  for (const [source, ending] of [['\uFEFF# Keep\r\n\r\n    ', '\r\n'], ['\uFEFF  ', '\n']]) {
    const session = createSession(source);
    assert.equal(session.insertParagraph(source.length, 'At the end.').status, 'changed');
    assert.equal(session.source, `${source}${ending}At the end.`);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
});

test('a visual text transaction cannot create a shortcode that changes its rendered text', () => {
  const source = '\uFEFFSome words.\r\n';
  const session = createSession(source, { expandShortcodes: emoji.parseEmojis });
  const setEnd = () => {
    const { state } = session;
    session.submit(state.tr.setSelection(TextSelection.create(state.doc, 13)));
  };
  setEnd();
  assert.equal(session.submit(session.state.tr.insertText(':star:')).status, 'rejected');
  assert.equal(session.insertParagraph(source.length, ':star:').status, 'rejected');
  assert.equal(session.canUndo, false);
  assert.equal(session.source, source);
  assert.equal(session.insertParagraph(source.length, '★').status, 'changed');
  assert.equal(session.source, source + '\r\n★');
});

test('a writable list item can change beside an unchanged shortcode', () => {
  const source = '- :star: done\r\n- Todo\r\n';
  const session = createSession(source, { expandShortcodes: emoji.parseEmojis });
  const list = session.renderedBlocks()[0];
  const end = list.position + list.node.child(0).nodeSize + 3 + 'Todo'.length;
  session.submit(session.state.tr.setSelection(TextSelection.create(session.state.doc, end)));
  assert.equal(session.submit(session.state.tr.insertText(' today')).status, 'changed');
  assert.equal(session.source, '- :star: done\r\n- Todo today\r\n');
  assert.equal(session.submit(session.state.tr.insertText(' :star:')).status, 'rejected');
  assert.equal(session.source, '- :star: done\r\n- Todo today\r\n');
});

test('a visual code edit cannot create a shortcode that changes the rendered code text', () => {
  const source = '```js\r\nconst text = "";\r\n```\r\n';
  const session = createSession(source, { expandShortcodes: emoji.parseEmojis });
  const code = session.renderedBlocks()[0];
  const at = code.position + 1 + 'const text = "'.length;
  assert.equal(session.submit(session.state.tr.insertText(':star:', at, at)).status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(session.submit(session.state.tr.insertText('star', at, at)).status, 'changed');
  assert.equal(session.source, source.replace('""', '"star"'));
});

test('typing after exiting a middle list item makes an exact split with no renumbering', () => {
  const source = '\uFEFF7. Alpha\r\n8.\r\n9. Keep\n\n<div>Keep</div>\n';
  const session = createSession(source);
  const { state } = session;
  const block = session.renderedBlocks()[0];
  const item = block.position + block.node.child(0).nodeSize + 3;
  session.submit(state.tr.setSelection(TextSelection.create(state.doc, item)));
  assert.equal(session.replaceEmptyListItem(block.from, 0, 'No').status, 'rejected');
  const result = session.replaceEmptyListItem(block.from, 1, 'Outside the list.');
  assert.equal(result.status, 'changed');
  assert.equal(session.source, '\uFEFF7. Alpha\r\n\r\nOutside the list.\r\n\r\n9. Keep\n\n<div>Keep</div>\n');
  assert.equal(session.source.slice(result.paragraphStart, result.paragraphStart + 17), 'Outside the list.');
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
});

test('a list Gap addresses its lexer-owned marker after a lazy continuation', () => {
  const source = '\uFEFF- Prefix\r\ncontinuation\r\n- Alpha\r\n-\r\n- Beta\n\n<div>Keep</div>\n';
  const session = createSession(source);
  const gap = session.emptyListGap(1, 2);
  assert.equal(gap?.from, source.indexOf('-\r\n'));
  const atom = '```mermaid\nflowchart LR\nA --> B\n```';
  const expected = source.replace('\r\n-\r\n', `\r\n\r\n${atom.replace(/\n/g, '\r\n')}\r\n\r\n`);
  assert.equal(gap.plan('Mermaid', atom)?.candidate, expected);
  assert.equal(gap.plan('Mermaid', `${atom}\n\nExtra paragraph`), null);
  assert.equal(session.emptyListGap(1, 1), null);
  assert.equal(session.source, source, 'planning has no source or history effect');
  assert.equal(session.canUndo, false);
});

test('a first list Gap separates the atom from a preceding list on a single newline', () => {
  const source = '1. Previous\n-\n- Next';
  const session = createSession(source);
  const from = source.indexOf('-\n');
  const gap = session.emptyListGap(from, 0);
  const atom = '| Header |\n| --- |';
  assert.deepEqual(gap?.plan('Table', atom)?.splice, { from, to: from + 1, insert: `\n${atom}\n` });
  assert.equal(gap.plan('Table', atom)?.candidate, `1. Previous\n\n${atom}\n\n- Next`);
});

test('exiting a sole empty list removes only its marker, then permits prose before the next block', () => {
  for (const marker of ['-', '7.']) {
    const source = `\uFEFF# Keep\r\n\r\n${marker}\r\n\r\n<p>Locked</p>\n`;
    const session = createSession(source);
    const from = source.indexOf(marker);
    assert.equal(session.removeSoleEmptyList(from).status, 'changed');
    const without = source.slice(0, from) + source.slice(from + marker.length);
    assert.equal(session.source, without);
    assert.equal(session.insertParagraph(without.indexOf('<p>'), 'Outside the list.').status, 'changed');
    assert.equal(session.source, without.replace('<p>', 'Outside the list.\n\n<p>'));
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, without);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
});

test('contextual range survives a preceding visual split and addresses the second duplicate', () => {
  const block = '```mermaid\r\nflowchart LR\r\n  A --> B\r\n```';
  const source = `Some words.\r\n\r\n${block}\n\n${block}\r\n\r\n<section>Keep</section>`;
  const session = createSession(source);
  const state = session.state;
  const position = 6;
  session.submit(state.tr.setSelection(TextSelection.create(state.doc, position)));
  assert.equal(session.submit(session.state.tr.split(position)).status, 'changed');
  const range = session.sectionRange(2);
  assert.equal(range.kind, 'Mermaid');
  assert.equal(range.from, session.source.lastIndexOf(block));
  assert.equal(mermaidTarget(session.source, range).body, 'flowchart LR\r\n  A --> B');
  assert.equal(applyMermaid(session.source, range, 'flowchart LR\n  A --> B'), session.source);
  const candidate = applyMermaid(session.source, range, 'flowchart LR\n  A --> C');
  assert.equal(candidate, session.source.slice(0, range.from) +
    block.replace('A --> B', 'A --> C') + session.source.slice(range.to));
  assert.equal(applyMermaid(session.source, range, 'flowchart LR\n```\n# Escaped'), null);
});

test('Mermaid insertion preserves an opaque adjacent block and rejects an opaque anchor', () => {
  const source = '\uFEFFSome words.\r\n\r\n<div>Keep</div>\n';
  const session = createSession(source);
  const range = session.sectionRange(0);
  const code = 'flowchart LR\nA --> B';
  assert.equal(applyMermaid(source, range, code), source.slice(0, range.to) +
    '\r\n\r\n```mermaid\r\nflowchart LR\r\nA --> B\r\n```\r\n\r\n' + source.slice(range.to));
  assert.equal(applyMermaid(source, session.sectionRange(1), code), null);
});

test('host-protected ranges cannot project Stock Marked paragraphs as writable', () => {
  const raw = '@@@html\n\nProtected words.\n\n@@@';
  const source = `Some words.\r\n\r\n${raw}\n`;
  const from = source.indexOf(raw);
  const session = createSession(source, { opaqueRanges: () => [{ from, to: from + raw.length }] });
  assert.equal(session.sectionRange(0).kind, 'writable');
  assert.deepEqual([1, 2, 3].map(index => session.sectionRange(index).kind),
    Array(3).fill('Protected Markaloo source'));
  assert.equal(session.source, source);
});

test('opaque guard reuses only the exact admitted baseline, and scans whole candidates', () => {
  const original = 'Alpha [keep] Beta';
  const calls = [];
  const guard = createOpaqueGuard(source => {
    calls.push(source);
    return [...source.matchAll(/\[[^\]]+\]/g)].map(match =>
      ({ from: match.index, to: match.index + match[0].length }));
  });
  assert.deepEqual(guard.ranges(original), [{ from: 6, to: 12 }]);
  const edited = 'Alxpha [keep] Beta';
  const accept = guard.prepare(original, edited, { from: 2, to: 2, insert: 'x' });
  assert.equal(guard.prepare(original, 'Alpha [keexp] Beta', { from: 10, to: 10, insert: 'x' }), null);
  accept();
  assert.deepEqual(guard.ranges(edited), [{ from: 7, to: 13 }]);
  const rejected = 'Alxpha [changed] Beta';
  assert.equal(guard.prepare(edited, rejected), null);
  const proposed = 'Alxpha [keep] **Beta**';
  assert.equal(typeof guard.prepare(edited, proposed), 'function');
  const next = 'Alxpha [keep] *Beta*';
  guard.prepare(edited, next)();
  assert.deepEqual(guard.ranges(next), [{ from: 7, to: 13 }]);
  assert.deepEqual(calls, [original, rejected, proposed, next]);
});
