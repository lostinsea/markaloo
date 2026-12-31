import assert from 'node:assert/strict';
import test from 'node:test';
import { TextSelection } from 'prosemirror-state';
import { commands, removeEmptyListTail } from './commands.mjs';
import { fidelity, neighbors } from './fixtures.mjs';
import { createSession, decodeMarkdown, listTextLocation, schema } from './source.mjs';
import { exactOffset, literalTextSpan, normalizedOffset, positionTransfer, transferSelection,
  visibleListRowOffset } from './presentation-position.mjs';

test('presentation offsets preserve UTF-16, BOM, and mixed line endings', () => {
  const source = '\uFEFFa\r\n😀b\rc\n';
  assert.deepEqual([0, 2, 3, 5, 7, 9].map(at => exactOffset(source, at)), [0, 2, 4, 6, 8, 10]);
  for (const at of [0, 2, 4, 6, 8, 10]) assert.equal(exactOffset(source, normalizedOffset(source, at)), at);
});

test('literal Visual caret spans are scoped to the exact heading and repeated list row', () => {
  const source = '\uFEFF### Same ###\r\n\r\n- Same\r\n- Same';
  assert.deepEqual(literalTextSpan(source, { from: 1, to: 13, type: 'heading' }, 'Same'), { from: 5, to: 9 });
  const list = { from: source.indexOf('- '), to: source.length, type: 'list' };
  assert.deepEqual(literalTextSpan(source, list, 'Same', 1, 2), { from: source.lastIndexOf('Same'), to: source.length });
  assert.equal(literalTextSpan(source, list, 'Same', 1, 1), null);
  assert.equal(literalTextSpan('**Same**', { from: 0, to: 8, type: 'paragraph' }, 'Same'), null);
});

test('a clipped list row uses the visible registered run, not the list start or duplicate text', () => {
  const source = '\uFEFF# Start\r\n\r\n- Same\r\n  - Same\n- Tail\r';
  const session = createSession(source);
  const block = session.renderedBlocks().find(block => block.listText);
  const body = {};
  const entry = { body, from: block.from, to: block.to };
  const plan = block.listText.items[0];
  const element = bottom => ({
    textContent: 'Same',
    getBoundingClientRect: () => ({ top: bottom - 12, bottom, height: 12 }),
  });
  const outer = element(10), stale = element(18), changed = element(20), nested = element(24);
  changed.textContent = 'Different';
  const bind = (part, root = body) => ({ block, part, root, text: part.text });
  const hosts = new Map([
    [outer, bind(plan.parts[0])],
    [stale, bind(plan.parts[0], {})],
    [changed, bind(plan.parts[0])],
    [nested, bind(plan.nested.items[0].parts[0])],
  ]);
  const clipped = { ...element(16), querySelectorAll: () => [outer, stale, changed] };
  const visible = { ...element(26), querySelectorAll: () => [nested] };
  const belowViewport = { ...element(53), querySelectorAll: () => assert.fail('Read past the viewport') };
  const spanFor = host => ({ from: host.block.from + host.part.from });
  const rows = [clipped, visible, belowViewport];
  const edge = { top: 10, bottom: 40 };
  const offset = visibleListRowOffset(rows, 0, edge, hosts, entry, spanFor);
  assert.equal(offset, source.lastIndexOf('Same'));
  assert.equal(normalizedOffset(source, offset), 21);
  assert.equal(visibleListRowOffset([clipped], 0, edge, hosts, entry, spanFor), null);
  hosts.delete(nested);
  assert.equal(visibleListRowOffset(rows, 0, edge, hosts, entry, spanFor), null);
});

test('replacement keeps offsets outside the edit and falls back near a removed anchor', () => {
  const transfer = positionTransfer('head\r\nlong obsolete\r\nTail', 'head\r\nnew\r\nTail');
  assert.equal(transfer(3), 3);
  assert.equal(transfer(22), 12);
  assert.equal(transfer(12), null);
  assert.equal(transfer(12, true), 6);
  assert.equal(positionTransfer('12345', 'abcd')(3, true), 3);
  assert.deepEqual(transferSelection('rm: tail', 'add: tail', { anchor: 8, head: 4 }), { anchor: 9, head: 5 });
  assert.equal(transferSelection('old: tail', 'new: tail', { anchor: 9, head: 2 }), null);
});

function select(session, from, to = from) {
  const { state } = session;
  assert.equal(session.submit(state.tr.setSelection(TextSelection.create(state.doc, from, to))).status, 'unchanged');
}

function command(session, name) {
  let result;
  assert.equal(commands.get(name)(session.state, tr => { result = session.submit(tr); }), true);
  return result;
}

function rejected(session, transaction) {
  const state = session.state, bytes = session.save();
  assert.equal(session.submit(transaction).status, 'rejected');
  assert.equal(session.state, state);
  assert.deepEqual(session.save(), bytes);
}

test('Unicode prose remains local at early and late isolated paragraphs', () => {
  const text = 'Passage 002, checkpoint 01: ordinary text.';
  const padding = 'Middle paragraph\n\n'.repeat(120);
  const source = 'Before\n\n' + text + '\n\n' + padding + 'Passage 090, checkpoint 01: ordinary text.\n\nAfter';
  for (const marker of ['Passage 002', 'Passage 090']) {
    const edit = createSession(source), entry = edit.renderedBlocks().find(block => block.node?.textContent.startsWith(marker));
    const at = entry.position + 1 + 8;
    select(edit, at);
    assert.equal(edit.submit(edit.state.tr.insertText('e\u0301🙂')).status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, source.replace(marker + ', checkpoint', marker.slice(0, 8) + 'e\u0301🙂' + marker.slice(8) + ', checkpoint'));
    assert.equal(edit.state.selection.$from.parentOffset, 8 + 'e\u0301🙂'.length);
    select(edit, at + 'e\u0301🙂'.length - 2, at + 'e\u0301🙂'.length);
    assert.equal(edit.submit(edit.state.tr.deleteSelection()).status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.ok(edit.source.includes(marker.slice(0, 8) + 'e\u0301' + marker.slice(8)));
    select(edit, at + 1, at + 2);
    assert.equal(edit.submit(edit.state.tr.deleteSelection()).status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, source.replace(marker + ', checkpoint', marker.slice(0, 8) + 'e' + marker.slice(8) + ', checkpoint'));
  }
});

test('an empty sole numbered item locally owns escaped openers and painted spaces', () => {
  const source = 'Before\n\n1.\n\nPassage 065, checkpoint 01: ordinary text.\n\n[ref]: #ok';
  for (const [text, raw] of [['-', '\\-'], [' ', '&#32;']]) {
    const edit = createSession(source), entry = edit.renderedBlocks().find(block => block.type === 'list');
    select(edit, entry.position + 3);
    assert.equal(edit.submit(edit.state.tr.insertText(text)).status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, source.replace('1.', '1. ' + raw));
    assert.equal(edit.state.selection.$from.parent.textContent, text);
    assert.equal(edit.history('undo'), true);
    assert.equal(edit.source, source);
    assert.equal(edit.history('redo'), true);
    assert.equal(edit.source, source.replace('1.', '1. ' + raw));
  }
});

test('loose nested EOF Enter validates only its literal list and preserves the exact split and history', () => {
  const prefix = 'Intro\n\n' + 'Middle paragraph\n\n'.repeat(120);
  const source = prefix + '- Outer\n\n  - Child\n\n  - Sibling';
  const edit = createSession(source), block = edit.renderedBlocks().at(-1);
  assert.equal(block.kind, 'Unsupported list');
  assert.equal(block.listText.split, true);
  const child = block.listText.items[0].following[0].list.items[0].parts[0];
  assert.equal(child.text, 'Child');
  const result = edit.splitListText(block.from, child.run, 5);
  assert.equal(result.status, 'changed');
  assert.equal(edit.validation, 'local');
  const after = source.replace('  - Child\n\n  - Sibling', '  - Child\n  -\n\n  - Sibling');
  assert.equal(edit.source, after);
  assert.deepEqual(result.caret, { from: block.from, listTextRun: child.run + 1, anchor: 0, head: 0, reveal: true });
  assert.equal(edit.history('undo'), true);
  assert.equal(edit.source, source);
  assert.equal(edit.history('redo'), true);
  assert.equal(edit.source, after);
  assert.equal(edit.replaceListText(block.from, result.caret.listTextRun, 0, 0, 'Q').status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, after.replace('  -\n\n  - Sibling', '  - Q\n\n  - Sibling'));
  const protectedProse = createSession('Intro\n\n- Outer\n\n  Protected prose\n\n  - Child\n- Next');
  const protectedBlock = protectedProse.renderedBlocks().find(block => block.listText);
  const parent = protectedBlock.listText.items[0].parts[0];
  assert.equal(protectedProse.splitListText(protectedBlock.from, parent.run, 5).status, 'rejected');
  assert.equal(protectedProse.source, 'Intro\n\n- Outer\n\n  Protected prose\n\n  - Child\n- Next');
});

test('independent UTF-8 byte corpus survives open, rendered projection, navigation and save', () => {
  for (const input of [fidelity, '', '\ufeff\r\n\r\n', 'first\r\r# next\r', 'one\n\n\n\n',
    'a \\*literal\\* and __spelled differently__\r\n', 'a [reference]\n\n[reference]: /x\n\nb\n']) {
    const bytes = Buffer.from(input, 'utf8');
    const session = createSession(decodeMarkdown(bytes));
    session.state.doc.check();
    const last = TextSelection.atEnd(session.state.doc);
    assert.equal(session.submit(session.state.tr.setSelection(last)).status, 'unchanged');
    assert.deepEqual(Buffer.from(session.save()), bytes);
    assert.equal(session.dirty, false);
    assert.equal(session.canUndo, false);
  }
  const session = createSession(fidelity);
  const atoms = [];
  session.state.doc.forEach(node => { if (node.type.name === 'opaque') atoms.push(node.attrs.label); });
  for (const label of ['Table', 'Mermaid', 'Raw HTML/CSS', 'Link definition', 'Unsupported blockquote',
    'Unsupported list', 'Unsupported heading', 'Unsupported paragraph']) {
    assert.ok(atoms.includes(label), label);
  }
  assert.throws(() => decodeMarkdown(Uint8Array.of(0xc3, 0x28)), TypeError);
});

test('typing into a repeated paragraph edits only the selected occurrence, with UTF-16/BOM/CRLF intact', () => {
  const session = createSession(fidelity);
  let repeated;
  session.state.doc.forEach((node, offset) => {
    if (node.textContent === 'Alpha beta 😀') repeated = offset;
  });
  assert.ok(repeated > 0);
  const from = fidelity.lastIndexOf('😀');
  select(session, repeated + 2 + 'Alpha beta '.length, repeated + 2 + 'Alpha beta 😀'.length);
  assert.deepEqual(session.submit(session.state.tr.insertText('😃')),
    { status: 'changed', splice: { from, to: from + 2, insert: '😃' } });
  assert.equal(session.source, fidelity.slice(0, from) + '😃' + fidelity.slice(from + 2));
});

test('list text edits keep duplicate nested rows, mixed EOLs, task markers and reference links exact', () => {
  const source = '\ufeff# Heading\r\n\r\n- Parent one\r\n  - Same 😃\n- Parent two\r\n  - Same 😃\r\n\r\n' +
    '* [x] Keep this task\r\n* [ ] Follow the [middle link][middle].\r\n\r\n[middle]: #heading\r\n';
  const session = createSession(source);
  const at = source.indexOf('- Parent one');
  const to = source.lastIndexOf('😃');
  assert.deepEqual(session.replaceListText(at, 3, 5, 7, '🙂'),
    { status: 'changed', splice: { from: to, to: to + 2, insert: '🙂' } });
  const nested = source.slice(0, to) + '🙂' + source.slice(to + 2);
  assert.equal(session.source, nested);
  const task = nested.indexOf('* [x]');
  assert.equal(session.replaceListText(task, 1, 0, 6, 'Open').status, 'changed');
  const edited = nested.replace('Follow the', 'Open the');
  assert.deepEqual(Buffer.from(session.save()), Buffer.from(edited));
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, nested);
  assert.equal(session.history('redo'), true);
  assert.equal(session.source, edited);
});

test('mapped list toggles split exact sibling bytes, preserve starts and replay direction', () => {
  const source = '\ufeff# Heading\r\n\r\n7. Alpha\r\n1. Beta\n1. Gamma\r\n' +
    '1. Delta\r\n    - Keep this child\r\n\r\nAfter\r\n';
  const cases = [
    [1, 2, true, '7. Alpha\r\n\r\nBeta\n\nGamma\r\n\r\n10. Delta\r\n    - Keep this child'],
    [2, 1, false, '7. Alpha\r\n\r\n- Beta\n- Gamma\r\n\r\n10. Delta\r\n    - Keep this child'],
    [0, 0, true, 'Alpha\r\n\r\n8. Beta\n1. Gamma\r\n1. Delta\r\n    - Keep this child'],
  ];
  const from = source.indexOf('7. Alpha');
  for (const [a, b, ordered, middle] of cases) {
    const session = createSession(source);
    const result = session.toggleMappedList(from, { run: a, offset: 2 }, { run: b, offset: 2 }, ordered);
    const expected = source.slice(0, from) + middle + source.slice(source.indexOf('\r\n\r\nAfter'));
    assert.equal(result.status, 'changed', result.reason);
    assert.equal(session.source, expected);
    assert.deepEqual(result.caret.listToggle.map(point => point.offset), [2, 2]);
    assert.equal(Math.sign(result.caret.listToggle[1].from - result.caret.listToggle[0].from),
      ordered && a !== b ? 1 : 0);
    if (!ordered) assert.deepEqual(result.caret.listToggle.map(point => point.route), [[1, -1], [0, -1]]);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
    assert.equal(session.history('redo'), true);
    assert.equal(session.source, expected);
    assert.deepEqual(Buffer.from(createSession(expected).save()), Buffer.from(session.save()));
  }
  const nested = '- Parent\r\n  1. Upper\r\n  1. Select me\n  1. Lower\r\n- Next';
  const session = createSession(nested);
  assert.equal(session.toggleMappedList(0, { run: 2, offset: 3 }, { run: 2, offset: 3 }, true).status, 'changed');
  const split = '- Parent\r\n  1. Upper\r\n\r\n  Select me\n\n  3. Lower\r\n- Next';
  assert.equal(session.source, split);
  const reopened = createSession(split);
  const lower = reopened.renderedBlocks()[0].listText.items[0].following[2].list.items[0].parts[0].run;
  assert.equal(reopened.toggleMappedList(0, { run: lower, offset: 3 }, { run: lower, offset: 3 }, false).status, 'changed');
  assert.equal(reopened.source, split.replace('3. Lower', '- Lower'));
  const tasks = '- [X] First\r\n- [ ] Follow the [link][ref].\n- [x] Last\r\n\r\n[ref]: #ok\r\n';
  for (const [ordered, expected] of [
    [true, '- [X] First\r\n\r\n1. [ ] Follow the [link][ref].\n\n- [x] Last\r\n\r\n[ref]: #ok\r\n'],
    [false, '- [X] First\r\n\r\n[ ] Follow the [link][ref].\n\n- [x] Last\r\n\r\n[ref]: #ok\r\n'],
  ]) {
    const session = createSession(tasks);
    assert.equal(session.toggleMappedList(0, { run: 1, offset: 3 }, { run: 2, offset: 1 }, ordered).status, 'changed');
    assert.equal(session.source, expected);
  }
  const interrupted = createSession('Intro\r\n- [x] First\r\n- [ ] Second\r\n');
  assert.equal(interrupted.toggleMappedList(7, { run: 0, offset: 2 }, { run: 0, offset: 2 }, false).status, 'changed');
  assert.equal(interrupted.source, 'Intro\r\n\r\n[x] First\r\n\r\n- [ ] Second\r\n');
  const trailing = createSession('- [ ] Tail \n');
  const tail = { run: 0, offset: 5 };
  const result = trailing.toggleMappedList(0, tail, tail, true);
  assert.equal(result.status, 'changed');
  assert.equal(trailing.source, '1. [ ] Tail \n');
  assert.equal(result.caret.listToggle[0].offset, 6);
  const emptyParentInput = '- Parent\n  - First\n-\n  - Child\n- Other';
  const emptyParent = createSession(emptyParentInput);
  assert.equal(emptyParent.toggleMappedList(0, { run: 3, offset: 2 }, { run: 3, offset: 2 }, true).status, 'changed');
  assert.equal(emptyParent.source, emptyParentInput.replace('  - Child', '  1. Child'));
  const emptyMiddle = createSession('- [x] First\n-\n- [ ] Last\n');
  assert.equal(emptyMiddle.toggleMappedList(0, { run: 0, offset: 2 }, { run: 2, offset: 2 }, true).status, 'changed');
  assert.equal(emptyMiddle.source, '1. [x] First\n2.\n3. [ ] Last\n');
  const edgeTasks = createSession('- [x] First\n- [x] Second\n- [ ] Last\n');
  const snapped = edgeTasks.toggleMappedList(0, { run: 2, offset: 2 }, { run: 0, offset: 5 }, true);
  assert.equal(snapped.status, 'changed');
  assert.equal(edgeTasks.source, '- [x] First\n\n1. [x] Second\n2. [ ] Last\n');
  assert.deepEqual(snapped.caret.listToggle[1], { from: 13, route: [0, -1], offset: 1, preferNext: true });
  const onlyChild = createSession('- Parent\n  - Child\n- Other');
  assert.equal(onlyChild.toggleMappedList(0, { run: 1, offset: 2 }, { run: 1, offset: 2 }, false).status, 'changed');
  assert.equal(onlyChild.source, '- Parent\n\n  Child\n- Other');
  const other = { run: 1, offset: 2 };
  const afterChild = createSession(onlyChild.source);
  assert.equal(afterChild.toggleMappedList(0, other, other, true).status, 'changed');
  assert.equal(afterChild.source, '- Parent\n\n  Child\n\n1. Other');
  const enter = createSession(onlyChild.source);
  assert.equal(enter.splitListText(0, 1, 2).status, 'changed');
  assert.equal(enter.source, '- Parent\n\n  Child\n- Ot\n- her');
  const alternate = createSession('* [x] Task\n* Plain');
  assert.equal(alternate.toggleMappedList(0, { run: 0, offset: 2 }, { run: 0, offset: 2 }, false).status, 'changed');
  const kept = alternate.renderedBlocks().at(-1);
  assert.equal(kept.listText.items[0].parts[0].text, 'Plain');
  assert.equal(alternate.toggleMappedList(kept.from, { run: 0, offset: 2 }, { run: 0, offset: 2 }, true).status, 'changed');
  assert.equal(alternate.source, '[x] Task\n\n1. Plain');
  const linkStart = createSession('- [x] First\n- [x] [Link](#link) Second\n- [ ] Last\n');
  const acrossLink = linkStart.toggleMappedList(0, { run: 3, offset: 2 }, { run: 0, offset: 5 }, true);
  assert.equal(acrossLink.status, 'changed');
  assert.equal(acrossLink.caret.listToggle[1].beforeLink, true);
});

test('mapped list toggles reject unrelated endpoints and nonrepresentable or protected Markdown', () => {
  const point = (run, offset = 2) => ({ run, offset });
  const cases = [
    ['- Parent\n  - Child\n- Other', point(0), point(1), false],
    ['- Parent\n  - Child\n- Other', point(0), point(0), true],
    ['- Parent\n  - Child\n- Other', point(0), point(0), false],
    ['- [x] Safe', point(0), point(0), true, () => [{ from: 1, to: 4 }]],
    ['- Parent with\n  a continuation\n  - Child', point(0), point(0), true],
    ['- [ ] Follow [this][ref].\n\n[ref]: #ok', point(0, 9), point(0, 9), false],
    ['- [x] Check\n\n[x]: #ok', point(0), point(0), false],
    ['- [ ] **rich**', point(0), point(0), true],
  ];
  const positive = createSession('- [x] Safe');
  assert.ok(positive.renderedBlocks()[0].listText);
  assert.equal(positive.renderedBlocks()[0].kind, 'Unsupported list');
  for (const [input, a, b, ordered, opaqueRanges] of cases) {
    const session = createSession(input, { opaqueRanges });
    const state = session.state;
    assert.equal(session.toggleMappedList(0, a, b, ordered).status, 'rejected', input);
    assert.equal(session.state, state);
    assert.equal(session.source, input);
    assert.equal(session.canUndo, false);
  }
  const retained = '- Parent\n\n  Protected prose\n\n  - Child\n- Next\n\n[ref]: #ok\n';
  const split = createSession(retained);
  assert.equal(split.renderedBlocks()[0].listText.items[0].following[1].list.items[0].parts[0].text, 'Child');
  assert.equal(split.replaceListText(0, 1, 0, 5, '[label][ref]').status, 'rejected');
  assert.equal(split.source, retained);
});

test('all three nested arrow targets retain their exact source coordinates after reopening', () => {
  const source = '\ufeffPlain before\r\n\r\n- Outer parent\n  - Nested child\r\n    - Deeper child\n\nAfter nested';
  const at = source.indexOf('- Outer parent');
  const targets = ['Outer parent', 'Nested child', 'Deeper child'];
  const listRuns = session => {
    let item = session.renderedBlocks().find(block => block.from === at).listText.items[0];
    return targets.map(() => {
      const { run, from, text } = item.parts[0];
      item = item.nested?.items[0];
      return [run, at + from, text];
    });
  };
  const before = targets.map((text, run) => [run, source.indexOf(text), text]);
  assert.deepEqual(listRuns(createSession(source)), before);
  for (const [run, from, text] of before) {
    const session = createSession(source);
    const end = from + text.length;
    assert.deepEqual(session.replaceListText(at, run, text.length, text.length, 'X'),
      { status: 'changed', splice: { from: end, to: end, insert: 'X' } });
    const saved = session.save();
    assert.deepEqual(Buffer.from(saved), Buffer.from(source.slice(0, end) + 'X' + source.slice(end)));
    assert.deepEqual(listRuns(createSession(decodeMarkdown(saved))), before.map(([id, start, label]) =>
      [id, start + Number(id > run), id === run ? label + 'X' : label]));
  }
});

test('list text refuses structural, protected and stale edits without changing history', () => {
  const source = '# Heading\n\n- Parent one\n  - Nested child\n\n* [x] Follow the [middle link][middle].\n\n[middle]: #heading\n';
  const at = source.indexOf('- Parent'), task = source.indexOf('* [x]');
  const session = createSession(source);
  assert.equal(createSession(source).replaceListText(at, 1, 0, 1, 'X').status, 'changed');
  assert.equal(createSession(source).replaceListText(task, 0, 0, 1, 'X').status, 'changed');
  for (const args of [[at, 1, 0, 0, '- '], [at, 1, 0, 0, '\nAnother item'], [at, 1, 0, 12, '', true],
    [task, 0, 0, 6, '**Follow**'], [at + 1, 1, 0, 1, 'X']]) {
    assert.equal(session.replaceListText(...args).status, 'rejected');
    assert.equal(session.source, source);
    assert.equal(session.canUndo, false);
  }
  const protectedList = createSession(source, { opaqueRanges: () => [{ from: at + 2, to: at + 8 }] });
  assert.equal(protectedList.replaceListText(at, 1, 0, 1, 'X').status, 'rejected');
  assert.equal(protectedList.source, source);
});

test('explicit final list grapheme deletion preserves the exact item and its editable empty slot', () => {
  const head = '\ufeff# Heading\r\n\r\n', tail = '\r\n\r\n## Neighbor\n\nUnchanged.\n';
  const cases = [
    ['- Q\r\n- Parent\n  - Child', 0, 'Q', ''],
    ['- Before\r\n- Q\r\n  - Child\n- After', 1, 'Q', ''],
    ['1. Parent\r\n   1. First\n   2. Q\r\n2. Next', 2, 'Q', ''],
    ['1. Parent\r\n   - First\n   - Q\r\n     - Child\r\n2. Next', 2, 'Q', '&#x20;'],
    ['7. Parent\r\n   - Nested\n8. Q', 2, 'Q', ''],
    ['- [X] e\u0301\r\n- [ ] Next', 0, 'e\u0301', '&#x20;'],
    ['- [x] First\r\n- [ ] 👩‍💻', 1, '👩‍💻', '&#x20;'],
  ];
  for (const [raw, run, grapheme, emptySpelling] of cases) {
    const session = createSession(head + raw + tail);
    const listPart = edit => {
      const block = edit.renderedBlocks().find(block => block.from === head.length);
      assert.equal(block.kind, 'Unsupported list');
      return listTextLocation(block.listText, run);
    };
    const before = listPart(session);
    assert.equal(before.part.text, grapheme);
    const from = head.length + before.part.from, to = from + grapheme.length;
    const source = session.source;
    const expected = source.slice(0, from) + emptySpelling + source.slice(to);
    assert.deepEqual(session.replaceListText(head.length, run, 0, grapheme.length, '', true),
      { status: 'changed', splice: { from, to, insert: emptySpelling } });
    assert.deepEqual(Buffer.from(session.save()), Buffer.from(expected));
    const after = listPart(session);
    assert.equal(after.part.text, '');
    assert.equal(after.item.checked, before.item.checked);
    assert.equal(after.item.line.marker, before.item.line.marker);
    assert.deepEqual(after.path, before.path);
    assert.equal(session.replaceListText(head.length, run, 0, 0, '').status, 'unchanged');
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
    assert.equal(session.canUndo, false);
    assert.equal(session.history('redo'), true);
    assert.equal(session.source, expected);
    const reopened = createSession(decodeMarkdown(session.save()));
    assert.deepEqual(listPart(reopened), after);
    assert.equal(reopened.replaceListText(head.length, run, 0, 0, 'R').status, 'changed');
    assert.equal(reopened.source, source.slice(0, from) + 'R' + source.slice(to));
  }
});

test('final list deletion does not authorize protected or non-Backspace edits', () => {
  const source = '- [x] Q[keep][link]\n- [ ] Q\n\n[link]: #target\n';
  const session = createSession(source);
  for (const [run, insert, finalBackspace] of [[0, '', true], [1, ' ', true], [1, '', false]]) {
    assert.equal(session.replaceListText(0, run, 0, 1, insert, finalBackspace).status, 'rejected');
    assert.deepEqual(Buffer.from(session.save()), Buffer.from(source));
    assert.equal(session.canUndo, false);
  }
});

test('final list deletion keeps a mapped row at EOF without adding a newline', () => {
  const cases = [
    ['- Parent\r\n  - Child\r\n-', 'Q'],
    ['7. Parent\n   - Child\n8.', 'e\u0301'],
    ['+', 'Q'],
    ['3)', 'Q'],
    ['+', 'Q', 'Intro\r\n'],
    ['+', 'Q', '| A | B |\n| --- | --- |\n'],
  ];
  for (const [marker, grapheme, prefix = ''] of cases) {
    const source = `${prefix}${marker} ${grapheme}`;
    const expected = prefix ? `${prefix}${marker} &#x20;` : marker;
    const run = edit => {
      const block = edit.renderedBlocks().find(block => block.from === prefix.length);
      assert.equal(block.kind, 'Unsupported list');
      return block.listText.items.at(-1).parts[0];
    };
    const session = createSession(source);
    const before = run(session);
    assert.equal(before.text, grapheme);
    assert.deepEqual(session.replaceListText(prefix.length, before.run, 0, grapheme.length, '', true), {
      status: 'changed', splice: { from: prefix.length + marker.length + Number(!!prefix),
        to: source.length, insert: prefix ? '&#x20;' : '' },
    });
    assert.deepEqual(Buffer.from(session.save()), Buffer.from(expected));
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
    assert.equal(session.history('redo'), true);
    const reopened = createSession(decodeMarkdown(session.save()));
    const after = run(reopened);
    assert.equal(after.run, before.run);
    assert.equal(after.text, '');
    assert.equal(reopened.replaceListText(prefix.length, after.run, 0, 0, grapheme).status, 'changed');
    assert.equal(reopened.source, source);
  }
});

test('completing an HTML entity cannot replace the rendered list text or retire its caret host', () => {
  const source = '- [x] Type &amp\n- [ ] Keep this sibling';
  const session = createSession(source);
  assert.equal(session.replaceListText(0, 0, 9, 9, '!').status, 'changed');
  assert.equal(session.history('undo'), true);
  assert.equal(session.replaceListText(0, 0, 9, 9, ';').status, 'rejected');
  assert.equal(session.source, source);
  assert.equal(session.canUndo, false);
  assert.equal(session.canRedo, true);
});

test('a trailing space in the final task stays writable and can be followed by the next letter', () => {
  const source = '- [x] First task\r\n- [ ] Last task\r\n\r\n## Next';
  const session = createSession(source);
  const end = 'Last task'.length;
  assert.equal(session.replaceListText(0, 1, end, end, ' ').status, 'changed');
  assert.equal(session.source, source.replace('Last task', 'Last task '));
  assert.equal(session.replaceListText(0, 1, end + 1, end + 1, 'a').status, 'changed');
  assert.equal(session.source, source.replace('Last task', 'Last task a'));
  assert.equal(session.history('undo'), true);
  assert.equal(session.replaceListText(0, 1, end, end + 1, '').status, 'changed');
  assert.equal(session.source, source);
});

test('toolbar commands produce deterministic source splices and the requested rendering', async t => {
  const tail = `\r\n\r\n${neighbors}`;
  const cases = [
    ['strong', [2, 7], '**Alpha** beta', { from: 0, to: 5, insert: '**Alpha**' }, 'strong'],
    ['em', [8, 12], 'Alpha *beta*', { from: 6, to: 10, insert: '*beta*' }, 'em'],
    ['h2', [2], '## Alpha beta', { from: 0, to: 0, insert: '## ' }, 'heading'],
    ['bullet', [2], '- Alpha beta', { from: 0, to: 0, insert: '- ' }, 'bullet_list'],
    ['ordered', [2], '1. Alpha beta', { from: 0, to: 0, insert: '1. ' }, 'ordered_list'],
    ['code', [2], '```\r\nAlpha beta\r\n```', { from: 0, to: 10, insert: '```\r\nAlpha beta\r\n```' }, 'code_block'],
  ];
  for (const [name, range, expected, splice, node] of cases) {
    await t.test(name, () => {
      const session = createSession('Alpha beta' + tail);
      select(session, ...range);
      assert.deepEqual(command(session, name), { status: 'changed', splice });
      assert.equal(session.source, expected + tail);
      assert.match(session.state.doc.firstChild.toString(), new RegExp(`\\b${node}\\(`));
      assert.ok(createSession(session.source).state.doc.firstChild.content.eq(session.state.doc.firstChild.content));
    });
  }
});

test('an edit that would change a neighbor or reach across an atom is rejected atomically', () => {
  const seam = createSession('# Editable\n[reference]: /x');
  assert.equal(seam.state.doc.lastChild.type.name, 'opaque');
  select(seam, 2);
  const before = seam.state;
  // A heading changed to a paragraph would absorb the next definition.
  assert.equal(command(seam, 'paragraph').status, 'rejected');
  assert.equal(seam.source, '# Editable\n[reference]: /x');
  assert.equal(seam.state, before);

  const session = createSession('First\n\n<style>.x{color:red}</style>\n\nSecond');
  const end = TextSelection.atEnd(session.state.doc).head;
  select(session, 2, end);
  rejected(session, session.state.tr.deleteSelection());
  assert.equal(command(session, 'h1').status, 'rejected');
  assert.equal(session.source, 'First\n\n<style>.x{color:red}</style>\n\nSecond');
});

test('newly typed HTML/CSS-like text is literal; underline is not a visual command', () => {
  const session = createSession('Alpha beta');
  select(session, 12);
  const typed = ' <span style="color:red">x</span>';
  assert.equal(session.submit(session.state.tr.insertText(typed)).status, 'changed');
  assert.equal(session.source, 'Alpha beta \\<span style="color:red">x\\</span>');
  assert.equal(session.state.doc.textContent, 'Alpha beta' + typed);
  const reopened = createSession(session.source);
  assert.equal(reopened.state.doc.firstChild.type.name, 'section');
  assert.ok(reopened.state.doc.eq(session.state.doc));
  assert.equal(commands.has('underline'), false);
});

test('existing inline underline HTML is opaque and survives typing and Undo beside it', () => {
  const source = '\uFEFFAlpha beta.\r\n\r\nKeep <u class="authored">these words</u> exactly.\n';
  const session = createSession(source);
  assert.equal(session.sectionRange(1)?.kind, 'Unsupported paragraph');
  select(session, 4);
  assert.equal(session.submit(session.state.tr.insertText('z')).status, 'changed');
  assert.equal(session.source, source.replace('Alpha', 'Alzpha'));
  assert.equal(session.history('undo'), true);
  assert.deepEqual(Buffer.from(session.save()), Buffer.from(source));
});

test('switching a reopened fragment back rejoins adjacent compatible ordered lists without renumbering', () => {
  const tail = '\r\n\r\n# Untouched';
  for (const [suffix, expected] of [['9. Omega', '7. Alpha\r\n8. Beta\r\n9. Omega'], ['11. Omega', null]]) {
    const source = '\uFEFF7. Alpha\r\n\r\n- Beta\r\n\r\n' + suffix + tail;
    const session = createSession(source);
    const betaOffset = session.state.doc.firstChild.nodeSize + 6;
    select(session, betaOffset);
    assert.equal(session.state.selection.$cursor?.parent.textContent, 'Beta');
    const result = session.submitRange(betaOffset, betaOffset, commands.get('ordered'), undefined, schema.nodes.ordered_list);
    assert.equal(result.status, expected ? 'changed' : 'unchanged');
    assert.equal(session.source, expected ? '\uFEFF' + expected + tail : source);
    assert.equal(session.state.selection.$cursor?.parent.textContent, 'Beta');
    assert.equal(session.state.selection.$cursor?.parentOffset, 2);
    assert.equal(session.canUndo, Boolean(expected));
  }
});

test('body list marker changes keep mixed adjacent lists and reopened history byte-exact', () => {
  const prefix = '\uFEFF# Résumé\r\n\r\n* Parent\n  * Child\r\n\r\n';
  const suffix = '\r\n# Adjacent heading\n\nKeep *these* bytes.\r\n';
  const bullet = '- Left A\r\n- Left B';
  const right = '3. Right A\n4. Right B';
  const original = prefix + bullet + '\r\n \t\n' + right + suffix;
  const ordered = prefix + '1. Left A\r\n2. Left B\r\n' + right + suffix;
  const plain = prefix + 'Left A\r\n\r\n2. Left B\r\n' + right + suffix;
  const split = prefix + '- Left A\r\n- Left B\r\n\r\n' + right + suffix;
  const joinsOnLeft = prefix + '1. Right A\r2. Right B\r\n \n' + bullet + suffix;
  const joinedOnLeft = prefix + '1. Right A\r2. Right B\r\n3. Left A\r\n4. Left B' + suffix;
  const convert = (source, name, start, end = start) => {
    const session = createSession(source);
    const blocks = session.renderedBlocks();
    assert.ok(blocks.some(block => block.kind === 'Unsupported list' && block.listText));
    const point = label => {
      for (const { node, position } of blocks) {
        let found;
        if (node?.type !== schema.nodes.bullet_list && node?.type !== schema.nodes.ordered_list) continue;
        node.forEach((item, offset) => {
          if (item.textContent === label) found = position + offset + 4;
        });
        if (found != null) return found;
      }
      assert.fail(`Missing writable item: ${label}`);
    };
    const anchor = point(start), head = point(end);
    const type = name === 'ordered' ? schema.nodes.ordered_list : schema.nodes.bullet_list;
    assert.equal(session.submitRange(anchor, head, commands.get(name), undefined, type).status, 'changed');
    return session;
  };
  for (const [source, action, start, end, expected] of [
    [original, 'ordered', 'Left B', 'Left A', ordered],
    [ordered, 'ordered', 'Left A', 'Left A', plain],
    [ordered, 'bullet', 'Left A', 'Left B', split],
    [joinsOnLeft, 'ordered', 'Left A', 'Left B', joinedOnLeft],
  ]) {
    const session = convert(source, action, start, end);
    assert.deepEqual(Buffer.from(session.save()), Buffer.from(expected));
    assert.equal(session.state.selection.$anchor.parent.textContent, start);
    assert.equal(session.state.selection.$head.parent.textContent, end);
    assert.equal(session.history('undo'), true);
    assert.deepEqual(Buffer.from(session.save()), Buffer.from(source));
    assert.equal(session.history('redo'), true);
    const reopened = createSession(decodeMarkdown(session.save()));
    assert.deepEqual(Buffer.from(reopened.save()), Buffer.from(expected));
    assert.ok(reopened.renderedBlocks().some(block => block.kind === 'writable' &&
      block.node.textContent.includes('Right A')));
  }
});

test('a reopened mixed list supports Enter and an exact zero-width gap, but not a mixed-ending paragraph unwrap', () => {
  const source = '1. Left\r\n2.\n3. Right\r\n4. Tail';
  const session = createSession(source);
  const before = Buffer.from(source);
  const gap = session.emptyListGap(0, 1);
  assert.equal(gap?.from, source.indexOf('2.'));
  assert.deepEqual(Buffer.from(session.save()), before);
  assert.equal(session.canUndo, false);
  const table = '| Head |\n| --- |\n| Cell |';
  const proposed = gap.plan('Table', table);
  assert.equal(proposed?.candidate, '1. Left\r\n\r\n' + table + '\n\n3. Right\r\n4. Tail');
  assert.equal(session.replaceEmptyListItem(0, 1, 'Plain').status, 'changed');
  assert.equal(session.source, '1. Left\r\n\r\nPlain\n\n3. Right\r\n4. Tail');
  assert.equal(session.history('undo'), true);
  assert.deepEqual(Buffer.from(session.save()), before);
  select(session, 4 + 'Left'.length);
  assert.equal(command(session, 'enter').status, 'changed');
  assert.equal(session.source, '1. Left\r\n2.\r\n3.\n4. Right\r\n5. Tail');

  const continuation = createSession('1. Alpha\r\ncontinuation\n2. Beta\r\n3. Gamma');
  select(continuation, 6);
  assert.equal(command(continuation, 'enter').status, 'changed');
  assert.equal(continuation.source, '1. Al\r\n2. pha\r\ncontinuation\n3. Beta\r\n4. Gamma');

  const lazy = '- First\r\nsecond\nthird\n- Last';
  const multiline = createSession(lazy);
  select(multiline, 4);
  assert.equal(command(multiline, 'bullet').status, 'rejected');
  assert.deepEqual(Buffer.from(multiline.save()), Buffer.from(lazy));
});

test('list removal adds only the separator needed by the affected seam', () => {
  const original = 'Before\r\n- First\r\n- Second\n- Third\n1. Right\n2. Last';
  const session = createSession(original);
  const list = session.renderedBlocks()[1];
  select(session, list.position + 3, list.position + list.node.nodeSize - 3);
  assert.equal(command(session, 'bullet').status, 'changed');
  assert.equal(session.source, 'Before\r\n\r\nFirst\r\n\r\nSecond\n\nThird\n1. Right\n2. Last');

  const marker = createSession('- First\r\n- Second\n-\r\nAfter');
  const tail = marker.renderedBlocks()[0];
  select(marker, tail.position + tail.node.nodeSize - 3);
  assert.equal(marker.state.selection.$cursor?.parent.textContent, '');
  let result;
  assert.equal(removeEmptyListTail(marker.state, tr => { result = marker.submit(tr); }), true);
  assert.equal(result.status, 'changed');
  assert.equal(marker.source, '- First\r\n- Second\n\r\nAfter');
});

test('removing the first list marker does not merge its text into preceding prose', () => {
  for (const eol of ['\n', '\r\n', '\r']) {
    const source = ['Intro', '- Alpha', '- Beta'].join(eol);
    const session = createSession(source);
    select(session, session.state.doc.firstChild.nodeSize + 6);
    assert.equal(session.state.selection.$cursor?.parent.textContent, 'Alpha');
    assert.equal(command(session, 'bullet').status, 'changed');
    assert.equal(session.source, ['Intro', 'Alpha', '- Beta'].join(eol + eol));
    assert.equal(session.state.selection.$cursor?.parentOffset, 2);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
});

test('body list buttons split only the selected run and preserve ordered continuation', () => {
  const tail = '\r\n\r\n# Untouched';
  for (const [source, action, expected] of [
    ['- Alpha\r\n- Beta\r\n- Omega', 'bullet', '- Alpha\r\n\r\nBeta\r\n\r\n- Omega'],
    ['- Alpha\r\n- Beta\r\n- Omega', 'ordered', '- Alpha\r\n\r\n1. Beta\r\n\r\n- Omega'],
    ['7. Alpha\r\n8. Beta\r\n9. Omega', 'ordered', '7. Alpha\r\n\r\nBeta\r\n\r\n9. Omega'],
    ['7. Alpha\r\n8. Beta\r\n9. Omega', 'bullet', '7. Alpha\r\n\r\n- Beta\r\n\r\n9. Omega'],
  ]) {
    const session = createSession('\uFEFF' + source + tail);
    select(session, 4 + session.state.doc.firstChild.firstChild.firstChild.nodeSize + 2);
    assert.equal(session.state.selection.$cursor?.parent.textContent, 'Beta');
    assert.equal(command(session, action).status, 'changed', action);
    assert.equal(session.source, '\uFEFF' + expected + tail);
    assert.equal(session.state.selection.$cursor?.parent.textContent, 'Beta');
    assert.equal(session.state.selection.$cursor?.parentOffset, 2);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, '\uFEFF' + source + tail);
    assert.equal(session.history('redo'), true);
    assert.equal(session.source, '\uFEFF' + expected + tail);
  }
});

test('body list conversion preserves a backward run and excludes the untouched endpoint item', () => {
  const session = createSession('- A\n- Beta\n- Gamma\n- Delta');
  const start = [], list = session.state.doc.firstChild.firstChild;
  list.forEach((item, offset) => start.push(4 + offset));
  session.submit(session.state.tr.setSelection(TextSelection.create(session.state.doc, start[3], start[1] + 1)));
  assert.equal(command(session, 'ordered').status, 'changed');
  assert.equal(session.source, '- A\n\n1. Beta\n2. Gamma\n\n- Delta');
  const { $anchor, $head } = session.state.selection;
  assert.deepEqual([$anchor.parent.textContent, $anchor.parentOffset], ['Gamma', 5]);
  assert.deepEqual([$head.parent.textContent, $head.parentOffset], ['Beta', 1]);
});

test('body list conversion refuses a cross-structure selection and leaves protected nested source intact', () => {
  const original = '- A\n- B\n\nPlain\n\n- Parent\n  - Child\n    - Grandchild\n- Neighbor\n';
  const session = createSession(original);
  const [list, plain] = session.renderedBlocks();
  const a = list.position + 3, b = plain.position + 2;
  const result = session.submitRange(a, b, commands.get('ordered'));
  assert.notEqual(result.status, 'changed');
  assert.equal(session.source, original);
  assert.equal(session.sectionRange(2)?.kind, 'Unsupported list');
});

test('Enter appends a new writable item to bullet and numbered lists', async t => {
  for (const [kind, first, second] of [['bullet', '-', '-'], ['ordered', '1.', '2.']]) {
    await t.test(kind, () => {
      const tail = '\r\n\r\n# Untouched';
      const session = createSession('Alpha' + tail);
      select(session, 7);
      assert.equal(command(session, kind).status, 'changed');
      assert.equal(command(session, 'enter').status, 'changed');
      assert.equal(session.source, `${first} Alpha\r\n${second}${tail}`);
      assert.ok(createSession(session.source).state.doc.eq(session.state.doc));
      assert.equal(session.submit(session.state.tr.insertText('Beta')).status, 'changed');
      assert.equal(session.source, `${first} Alpha\r\n${second} Beta${tail}`);
      assert.ok(createSession(session.source).state.doc.eq(session.state.doc));
    });
  }
});

test('Backspace removes only an empty trailing item from a flat list', () => {
  const tail = '\r\n\r\nKeep <u>this</u> exact.\n';
  for (const [first, second] of [['-', '-'], ['7.', '8.']]) {
    const source = `\uFEFF${first} Alpha\r\n${second}${tail}`;
    const session = createSession(source);
    const list = session.state.doc.firstChild.firstChild;
    assert.equal(list.childCount, 2);
    select(session, 4 + list.firstChild.nodeSize);
    assert.equal(session.state.selection.$cursor?.parent.textContent, '');
    assert.equal(removeEmptyListTail(session.state, tr => {
      assert.equal(session.submit(tr).status, 'changed');
    }), true);
    assert.equal(session.source, `\uFEFF${first} Alpha${tail}`);
    const cursor = session.state.selection.$cursor;
    assert.equal(cursor?.parent.textContent, 'Alpha');
    assert.equal(cursor.parentOffset, 'Alpha'.length);
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
  for (const source of ['-', '-\n- Alpha', '- Alpha\n-\n- Omega', '- Alpha\n- Omega']) {
    const session = createSession(source);
    const list = session.state.doc.firstChild.firstChild;
    assert.equal(list.type.name, 'bullet_list');
    select(session, ['-', '-\n- Alpha'].includes(source) ? 4 : 4 + list.firstChild.nodeSize);
    assert.equal(removeEmptyListTail(session.state, () => assert.fail('Unexpected deletion')), false);
    assert.equal(session.source, source);
  }
});

test('removing an empty list tail preserves a paragraph across a single-newline seam', () => {
  for (const [first, second, before, separator] of [
    ['-', '-', '\n', '\n'], ['7.', '8.', '\r\n', '\r\n'], ['-', '-', '\r', '\r\n'],
  ]) {
    const following = `\nNext paragraph.\r\n\r\nKeep <u>this</u> exact.\n`;
    const source = `\uFEFF${first} Alpha${before}${second}${following}`;
    const session = createSession(source);
    const list = session.state.doc.firstChild.firstChild;
    assert.equal(list.childCount, 2);
    assert.equal(session.state.doc.child(1).textContent, 'Next paragraph.');
    select(session, 4 + list.firstChild.nodeSize);
    assert.equal(removeEmptyListTail(session.state, tr => {
      assert.equal(session.submit(tr).status, 'changed');
    }), true);
    const prefix = `\uFEFF${first} Alpha`;
    assert.equal(session.source, prefix + separator + following);
    assert.equal(session.sectionRange(0).to, prefix.length);
    assert.equal(session.sectionRange(1).from, prefix.length + separator.length + 1);
    assert.ok(createSession(session.source).state.doc.eq(session.state.doc));
    assert.equal(session.history('undo'), true);
    assert.equal(session.source, source);
  }
});

test('prose commands refuse to flatten multiline code, including a partial selection', () => {
  const source = '\uFEFFBefore.\r\n\r\n```js\r\nSome\r\n words.\r\n```\r\n\r\nKeep <u>this</u> exact.\n';
  const session = createSession(source);
  let codeStart;
  session.state.doc.descendants((node, at) => {
    if (node.type.name === 'code_block') codeStart = at + 1;
  });
  assert.ok(Number.isInteger(codeStart));

  for (const [from, to] of [[codeStart + 1, codeStart + 1], [2, codeStart + 2]]) {
    select(session, from, to);
    for (const name of ['paragraph', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      const state = session.state;
      assert.equal(commands.get(name)(state), false, name);
      assert.equal(commands.get(name)(state, () => assert.fail(`Dispatched ${name}`)), false, name);
      assert.equal(session.state, state);
    }
    assert.equal(session.source, source);
    assert.equal(session.canUndo, false);
  }
  select(session, codeStart + 1);
  for (const name of ['bullet', 'ordered']) {
    assert.equal(commands.get(name)(session.state, () => assert.fail(`Dispatched ${name}`)), false, name);
  }

  for (const [name, expected] of [['paragraph', 'Some words.'], ['h2', '## Some words.']]) {
    const single = '```js\r\nSome words.\r\n```\r\n\r\n# Later';
    const next = createSession(single);
    select(next, 5);
    assert.equal(command(next, name).status, 'changed');
    assert.equal(next.source, expected + '\r\n\r\n# Later');
    assert.equal(next.history('undo'), true);
    assert.equal(next.source, single);
  }
});

test('one visual mark can contain another without rewriting its neighbor', () => {
  const tail = '\r\n\r\n' + neighbors;
  const session = createSession('Alpha beta gamma' + tail);
  select(session, 8, 12);
  assert.equal(command(session, 'strong').status, 'changed');
  select(session, 2, 12);
  assert.equal(command(session, 'em').status, 'changed');
  assert.equal(session.source, '*Alpha **beta*** gamma' + tail);
  assert.ok(createSession(session.source).state.doc.eq(session.state.doc));
});

test('mixed delimiters preserve a contained intraword mark and unrelated italic spelling', () => {
  const session = createSession('Use APIv2 and *outside*\r\n\r\n# Untouched');
  select(session, 2, 11);
  assert.equal(command(session, 'em').status, 'changed');
  select(session, 6, 9);
  assert.equal(command(session, 'strong').status, 'changed');
  assert.equal(session.source, '_Use **API**v2_ and *outside*\r\n\r\n# Untouched');
  assert.ok(createSession(session.source).state.doc.eq(session.state.doc));
});

test('isolated partial heading marks agree with the whole proof at each ATX level', () => {
  for (let level = 1; level <= 6; level++) {
    const marker = '#'.repeat(level);
    const source = `\ufeff${marker} Alpha beta gamma\r\n\r\n# Later\r\n`;
    for (const [name, delimiter] of [['strong', '**'], ['em', '*']]) {
      const local = createSession(source), whole = createSession(source, { fullValidation: true });
      for (const session of [local, whole]) {
        select(session, 12, 8);
        assert.equal(command(session, name).status, 'changed');
        assert.equal(session.source, source.replace('beta', `${delimiter}beta${delimiter}`));
        assert.deepEqual([session.state.selection.anchor, session.state.selection.head], [12, 8]);
        assert.equal(session.renderedBlocks()[1].from, session.source.indexOf('# Later'));
        assert.ok(createSession(session.source).state.doc.eq(session.state.doc));
      }
      assert.equal(local.validation, 'local');
      assert.equal(whole.validation, 'whole');
      assert.ok(local.state.doc.eq(whole.state.doc));
    }
  }
});

test('heading emphasis respects mixed delimiters and leaves inline code on the whole proof', () => {
  const source = '#### *Use APIv2* and *outside*\r\n\r\n# Later';
  const nested = createSession(source);
  select(nested, 6, 9);
  assert.equal(command(nested, 'strong').status, 'changed');
  assert.equal(nested.validation, 'local');
  assert.equal(nested.source, '#### _Use **API**v2_ and *outside*\r\n\r\n# Later');
  select(nested, 3, 5);
  const before = nested.state, edited = nested.source;
  assert.equal(command(nested, 'em').status, 'rejected');
  assert.equal(nested.source, edited);
  assert.equal(nested.state, before);
  select(nested, 6, 9);
  assert.equal(command(nested, 'strong').status, 'changed');
  assert.equal(nested.source, source);

  const code = createSession('###### Alpha beta and `code`\r\n\r\n# Later');
  select(code, 8, 12);
  assert.equal(command(code, 'em').status, 'changed');
  assert.equal(code.validation, 'whole');
  assert.equal(code.source, '###### Alpha *beta* and `code`\r\n\r\n# Later');
});

test('IME-tagged transactions and stale views cannot commit; exact undo and redo restore both models', () => {
  const source = 'Alpha beta\r\n\r\n<style>body{color:red}</style>';
  const session = createSession(source);
  select(session, 12);
  rejected(session, session.state.tr.insertText('composition').setMeta('composition', 1));
  const stale = session.state.tr.insertText('stale');
  assert.equal(session.submit(session.state.tr.insertText('!')).status, 'changed');
  const edited = session.state.doc;
  rejected(session, stale);
  assert.equal(session.history('undo'), true);
  assert.equal(session.source, source);
  assert.equal(session.dirty, false);
  assert.equal(session.history('redo'), true);
  assert.equal(session.state.doc, edited);
  assert.equal(session.source, source.replace('beta', 'beta!'));
  assert.equal(session.history('undo'), true);
  assert.equal(session.submit(session.state.tr.insertText('?')).status, 'changed');
  assert.equal(session.history('redo'), false);
});

function compareSessions(source) {
  const local = createSession(source), whole = createSession(source, { fullValidation: true });
  const compare = () => {
    assert.equal(local.source, whole.source);
    assert.deepEqual(local.save(), whole.save());
    assert.ok(local.state.doc.eq(whole.state.doc));
    assert.ok(local.state.selection.eq(whole.state.selection));
    for (const key of ['dirty', 'canUndo', 'canRedo']) assert.equal(local[key], whole[key]);
  };
  return {
    local,
    edit(index, start, end, insert, path) {
      function apply(session) {
        let offset = 0;
        for (let i = 0; i < index; i++) offset += session.state.doc.child(i).nodeSize;
        select(session, offset + 2 + start, offset + 2 + end);
        return session.submit(session.state.tr.insertText(insert));
      }
      const result = apply(local);
      assert.deepEqual(result, apply(whole));
      assert.equal(result.status, 'changed');
      assert.equal(local.validation, path);
      assert.equal(whole.validation, 'whole');
      compare();
    },
    history(direction) {
      const result = local.history(direction);
      assert.equal(result, whole.history(direction));
      compare();
      return result;
    },
  };
}

test('cached word edits match full validation across shifted opaque neighbors and history', () => {
  const text = 'Alpha beta 1.';
  const between = `\r\n\r\n${neighbors}\r\n\r`;
  const source = '\ufeff' + text + between + text;
  const replay = compareSessions(source);
  const last = replay.local.state.doc.childCount - 1;
  assert.ok(last > 5);
  assert.deepEqual(replay.local.save(), new TextEncoder().encode(source));
  replay.edit(0, 1, 1, 'zz', 'local');
  replay.edit(last, 1, 3, 'u', 'local');
  replay.edit(0, 1, 3, '', 'local');
  replay.edit(last, 1, 2, 'x', 'local');
  assert.equal(replay.local.source, '\ufeffAlpha beta 1.' + between + 'Axha beta 1.');
  for (let i = 0; i < 4; i++) assert.equal(replay.history('undo'), true);
  assert.equal(replay.local.source, source);
  for (let i = 0; i < 4; i++) assert.equal(replay.history('redo'), true);
  assert.equal(replay.history('undo'), true);
  replay.edit(last, 0, 0, 'Z', 'local');
  assert.equal(replay.history('redo'), false);
  replay.edit(0, 1, 1, 'z', 'local');
});

test('uncertified syntax and single line-ending seams still take the full validator', () => {
  const cases = [
    ['Alpha beta\n# Next', 0, 1, 'z'],
    ['Alpha beta\r\n# Next', 0, 1, 'z'],
    ['# Prior\nAlpha beta', 1, 1, 'z'],
    ['# Prior\r\nAlpha beta', 1, 1, 'z'],
    ['Alpha *beta*\n\n# Next', 0, 1, 'z'],
    ['Alpha beta\n\n# Next', 0, 1, '!'],
    ['## End checkpoint\nNext paragraph', 0, 3, 'X'],
    ['## End *checkpoint*\n\nNext paragraph', 0, 3, 'X'],
  ];
  for (const [source, section, offset, insert] of cases) {
    compareSessions(source).edit(section, offset, offset, insert, 'whole');
  }
  compareSessions('Alpha beta 😀\r\n\r\n# Next').edit(0, 1, 1, 'z', 'local');
  compareSessions('Alpha beta\n\n# Next').edit(0, 1, 1, 'é', 'local');
});

test('cached ATX heading edits agree with whole validation across exact history', () => {
  const prefix = '\uFEFF## End checkpoint\r\n\r\n' + neighbors + '\n\n';
  for (const ending of ['', '\n', '\r\n']) {
    const source = prefix + '## End checkpoint' + ending;
    const replay = compareSessions(source);
    const last = replay.local.state.doc.childCount - 1;
    replay.edit(last, 14, 14, 'X', 'local');
    replay.edit(last, 14, 15, '', 'local');
    replay.edit(last, 4, 14, 'note', 'local');
    assert.equal(replay.local.source, prefix + '## End note' + ending);
    assert.ok(replay.history('undo'));
    assert.equal(replay.local.source, source);
    assert.ok(replay.history('redo'));
    assert.equal(replay.local.source, prefix + '## End note' + ending);
  }
});

test('ordinary punctuation and edge spaces retain exact paragraph projection and opaque neighbors', () => {
  const paragraph = 'Passage 001, checkpoint 01: review table geometry.';
  const after = '\r\n\r\n' + neighbors;
  const replay = compareSessions(paragraph + after);
  replay.edit(0, 0, 0, ' ', 'local');
  replay.edit(0, paragraph.length + 1, paragraph.length + 1, ' ', 'local');
  replay.edit(0, 12, 12, ' ', 'local');
  assert.equal(replay.local.source, '&#32;Passage 001 , checkpoint 01: review table geometry.&#32;' + after);
  for (let i = 0; i < 3; i++) assert.equal(replay.history('undo'), true);
  assert.equal(replay.local.source, paragraph + after);
});
