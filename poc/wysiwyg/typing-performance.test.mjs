import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { Lexer, marked } from 'marked';
import { TextSelection } from 'prosemirror-state';
import { commands, insertVisualText } from './commands.mjs';
import { createOpaqueGuard } from './opaque-guard.mjs';
import { createSession, decodeMarkdown, listTextLocation } from './source.mjs';
import tableMarked from '../../src/table-marked.js';
import emoji from '../../src/emoji-parser.js';

const fixture = process.env.MARKALOO_VISUAL_STRESS_FIXTURE;
const RAW_HTML_FENCE = /@@@html(?:\([^)\r\n]*\))?[ \t]*[\r\n]+([\s\S]*?)[\r\n][ \t]*@@@[ \t]*/g;

function exercise(source, fullValidation = false) {
  const spans = createOpaqueGuard(exact => [
    ...Array.from(exact.matchAll(new RegExp(RAW_HTML_FENCE)), match =>
      ({ from: match.index, to: match.index + match[0].length })),
    ...tableMarked.protectedRanges(exact, marked, RAW_HTML_FENCE)
      .map(({ start, end }) => ({ from: start, to: end })),
  ].sort((a, b) => a.from - b.from));
  const edit = createSession(source, {
    opaqueRanges: spans.ranges,
    expandShortcodes: emoji.parseEmojis,
    keepsSpecialBlocks() { throw new Error('Plain input unexpectedly reached the special-fence witness'); },
    acceptChange(before, after, validation, splice) {
      assert.equal(after, before.slice(0, splice.from) + splice.insert + before.slice(splice.to));
      const admit = spans.prepare(before, after, validation === 'local' ? splice : null);
      assert.ok(admit);
      admit();
      return true;
    },
    fullValidation,
  });
  const heading = edit.renderedBlocks()[0];
  assert.equal(heading.node.textContent, 'Markaloo Visual Stress Document');
  const at = edit.renderedBlocks()[1].from;
  const work = {};
  const lex = Lexer.lex;
  let whole = 0;
  Lexer.lex = function (text, ...args) {
    if (text.length > 4096) whole++;
    return lex.call(this, text, ...args);
  };
  function step(name, operation) {
    const start = performance.now(), previous = whole;
    const result = operation();
    work[name] = { ms: performance.now() - start, wholeLexes: whole - previous, validation: edit.validation };
    assert.equal(result.status, 'changed', result.reason);
    return result;
  }
  const submitText = text => edit.submit(insertVisualText(edit.state.tr, text));
  try {
    // Enter at the end of this heading only opens the DOM gap. The first
    // printable event is the one that calls insertParagraph and adopts bytes.
    assert.equal(edit.source, source);
    const inserted = step('paragraph.first', () => edit.insertParagraph(at, 'N'));
    assert.equal(inserted.paragraphStart, at);
    assert.equal(edit.source, source.slice(0, at) + 'N\n\n' + source.slice(at));
    const p = edit.renderedBlocks().find(block => block.from === at);
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, p.position + 2)));
    step('paragraph.next', () => submitText('e'));

    // The stress fixture's existing lists contain unsupported links/nesting.
    // Create a writable flat list through the same Visual command as the UI.
    assert.ok(commands.get('bullet')(edit.state, tr => assert.equal(edit.submit(tr).status, 'changed')));
    const beforeListEnter = edit.source;
    assert.equal(beforeListEnter, source.slice(0, at) + '- Ne\n\n' + source.slice(at));
    step('list.enter', () => {
      let result;
      assert.ok(commands.get('enter')(edit.state, tr => { result = edit.submit(tr); }));
      return result;
    });
    for (const [index, char] of [...'word'].entries()) {
      step(index ? `list.next.${index}` : 'list.first', () => submitText(char));
      assert.equal(edit.state.selection.$from.parent.textContent, 'word'.slice(0, index + 1));
    }
    const expected = source.slice(0, at) + '- Ne\n- word\n\n' + source.slice(at);
    assert.equal(edit.source, expected);
    assert.deepEqual(edit.save(), new TextEncoder().encode(expected));
    assert.equal(createSession(edit.source).renderedBlocks().find(block => block.from === at).node.childCount, 2);
    assert.equal(edit.submit(insertVisualText(edit.state.tr, 'x'), true).status, 'rejected');
    assert.equal(edit.source, expected);
  } finally {
    Lexer.lex = lex;
  }
  return work;
}

test('ordinary paragraph and list input keep exact source under local and whole validation', () => {
  const source = '# Markaloo Visual Stress Document\n\nStart with **formatted** prose.\n';
  const local = exercise(source), whole = exercise(source, true);
  for (const [name, sample] of Object.entries(local)) {
    assert.equal(sample.validation, 'local', name);
    assert.equal(whole[name].validation, 'whole', name);
  }
});

test('flat-list typing preserves CRLF, encoded spaces and exact history; adjacent lists use the whole proof', () => {
  const selectLast = edit => {
    const block = edit.renderedBlocks().find(block => block.type === 'list' && block.node);
    assert.ok(block, 'the fixture has a writable list');
    const item = block.node.firstChild.firstChild;
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, block.position + 3 + item.content.size)));
  };
  const before = '- One\r\n\r\nNext\r\n';
  const edit = createSession(before);
  selectLast(edit);
  for (const [char, exact] of [[' ', '- One&#32;'], ['t', '- One t']]) {
    assert.equal(edit.submit(insertVisualText(edit.state.tr, char)).status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, `${exact}\r\n\r\nNext\r\n`);
  }
  assert.ok(edit.history('undo'));
  assert.equal(edit.source, '- One&#32;\r\n\r\nNext\r\n');
  assert.ok(edit.history('undo'));
  assert.equal(edit.source, before);
  assert.ok(edit.history('redo'));
  assert.deepEqual(edit.save(), new TextEncoder().encode('- One&#32;\r\n\r\nNext\r\n'));

  const separate = createSession('- One\n\n+ Two');
  selectLast(separate);
  assert.equal(separate.submit(insertVisualText(separate.state.tr, 'x')).status, 'changed');
  assert.equal(separate.validation, 'whole');
  assert.equal(separate.source, '- Onex\n\n+ Two');
});

test('typing into an empty list item cannot absorb an indented sibling', () => {
  for (const [before, item] of [['- a\n-\n\n    code\n', 1], ['1.\n\n\tx', 0]]) {
    const edit = createSession(before);
    const [list, sibling] = edit.renderedBlocks();
    assert.ok(list.node && sibling, 'the original sibling is a separate rendered block');
    const offset = item ? list.node.firstChild.nodeSize : 0;
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, list.position + offset + 3)));
    assert.equal(edit.submit(insertVisualText(edit.state.tr, 'b')).status, 'rejected');
    assert.equal(edit.source, before);
  }
});

test('a digit at a new paragraph boundary and its next keystroke stay local', () => {
  const edit = createSession('# Heading\r\n\r\nFormatted **paragraph**\r\n');
  const at = edit.renderedBlocks()[1].from;
  assert.equal(edit.insertParagraph(at, '7').status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, '# Heading\r\n\r\n7\r\n\r\nFormatted **paragraph**\r\n');
  const paragraph = edit.renderedBlocks()[1];
  edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, paragraph.position + 2)));
  assert.equal(edit.submit(insertVisualText(edit.state.tr, '.')).status, 'changed');
  assert.equal(edit.validation, 'whole', 'an empty ordered-list marker must not pass as a plain paragraph');
  assert.equal(edit.renderedBlocks()[1].type, 'paragraph');
  edit.history('undo');
  assert.equal(edit.submit(insertVisualText(edit.state.tr, '2')).status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, '# Heading\r\n\r\n72\r\n\r\nFormatted **paragraph**\r\n');
});

test('the first literal in a gap stays local beside tables, lists and headings', () => {
  for (const [left, right] of [
    ['# Heading', '| A |\n| - |\n| B |'], ['| A |\n| - |\n| B |', '## Next'],
    ['- Before', '## Next'], ['# Heading', '- After'],
  ]) {
    const source = `${left}\n\n${right}`;
    const edit = createSession(source);
    const at = edit.renderedBlocks()[1].from;
    const result = edit.insertParagraph(at, 'Q');
    assert.equal(result.status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, `${left}\n\nQ\n\n${right}`);
  }
});

test('the first literal in a terminal gap adds an editable paragraph at EOF', () => {
  for (const ending of ['', '\n', '\n\n', '\r\n']) {
    const source = 'Existing paragraph.' + ending;
    const edit = createSession(source);
    const result = edit.insertParagraph(source.length, 'Q');
    assert.equal(result.status, 'changed');
    assert.equal(edit.validation, ending ? 'local' : 'whole');
    const paragraph = edit.renderedBlocks().find(block => block.from === result.paragraphStart);
    assert.equal(paragraph.node.textContent, 'Q');
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, paragraph.position + 2)));
    assert.equal(edit.submit(insertVisualText(edit.state.tr, 'R')).status, 'changed');
    assert.equal(edit.source, 'Existing paragraph.' + (ending === '\n' || ending === '\r\n' ? ending + ending :
      ending || '\n\n') + 'QR');
  }
});

test('a flat dash list with a link maps literal typing and Enter without a whole-source parse', () => {
  const source = '# Before\n\n- First\n- [link](https://example.test) Tail\n- Last\n\n## After';
  const edit = createSession(source);
  const list = edit.renderedBlocks()[1];
  assert.equal(list.kind, 'Unsupported list');
  const part = list.listText.items[2].parts[0];
  assert.equal(part.text, 'Last');
  const split = edit.splitListText(list.from, part.run, 2);
  assert.equal(split.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, source.replace('- Last', '- La\n- st'));
  const next = edit.renderedBlocks()[1].listText.items[3].parts[0];
  const typed = edit.replaceListText(list.from, next.run, 0, 0, 'Q');
  assert.equal(typed.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, source.replace('- Last', '- La\n- Qst'));
});

test('host history stages one admitted block without a new whole-source parse or history entry', () => {
  const tail = '\n\n<div>Keep raw HTML</div>\r\n\r\n' + 'Unchanged paragraph.\n\n'.repeat(250);
  for (const [raw, type, beforeText, afterText] of [
    ['Paragraph', 'paragraph', 'Paragraph', 'Parazgraph'],
    ['- List item\r\n- Sibling', 'list', 'List item', 'Listz item'],
    ['| A | B |\n| - | - |\n| Cell | Keep |', 'table', 'Cell', 'Cellz'],
  ]) {
    const source = '\uFEFF# Heading\r\n\r\n' + raw + tail;
    const candidate = source.replace(beforeText, afterText);
    const from = source.indexOf(beforeText) + 4;
    const insert = { from, to: from, insert: 'z' };
    const remove = { from, to: from + 1, insert: '' };
    let admissions = 0;
    const edit = createSession(source, { acceptChange: () => { admissions++; return true; } });
    const block = edit.renderedBlocks().find(block => block.type === type);
    const before = edit.historyBlock(insert);
    assert.ok(before);
    if (type === 'table') {
      assert.equal(edit.replaceContextualBlock({ ...block, localTableCell: true }, candidate).status, 'changed');
    } else {
      const position = block.position + (type === 'list' ? 3 : 1) + 4;
      assert.equal(edit.submitRange(position, position, (state, dispatch) =>
        dispatch(insertVisualText(state.tr, 'z'))).status, 'changed');
    }
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, candidate);
    const after = edit.historyBlock(remove);
    const lex = Lexer.lex;
    Lexer.lex = (text, ...args) => {
      assert.ok(text.length < 4096, 'history must not re-lex the document');
      return lex.call(Lexer, text, ...args);
    };
    try {
      assert.equal(edit.stageHistoryBlock(after, before, source.replace('Keep raw', 'Changed raw')), null);
      const undo = edit.stageHistoryBlock(after, before, source);
      assert.equal(edit.source, candidate, 'staging may not move the model before host adoption');
      assert.equal(undo(), true);
      assert.equal(undo(), false, 'a stale prepared traversal may not apply twice');
      assert.equal(edit.source, source);
      assert.equal(edit.renderedBlocks().find(block => block.type === type).to, block.to);
      assert.equal(edit.stageHistoryBlock(edit.historyBlock(insert), after, candidate)(), true);
      assert.equal(edit.source, candidate);
      assert.equal(edit.renderedBlocks().at(-1).to, candidate.trimEnd().length);
      assert.ok(edit.state.doc.child(after.index).eq(after.node), 'redo restores the admitted model');
      assert.equal(admissions, 1, 'host replay does not recursively commit a new edit');
      assert.equal(edit.canUndo || edit.canRedo, false, 'only the host owns history');
    } finally {
      Lexer.lex = lex;
    }
  }
});

test('Visual Enter and immediate paragraph/list typing avoid whole-document validation', { skip: !fixture }, t => {
  const bytes = readFileSync(fixture);
  assert.equal(bytes.length, 526366);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const source = decodeMarkdown(bytes);
  const small = source.slice(0, source.indexOf('## Contents'));
  const samples = Array.from({ length: 5 }, () => ({ control: exercise(small), large: exercise(source) }));
  const median = times => times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
  const results = {};
  for (const name of Object.keys(samples[0].large)) {
    const control = median(samples.map(sample => sample.control[name].ms));
    const large = median(samples.map(sample => sample.large[name].ms));
    results[name] = { control, large, wholeLexes: samples.map(sample => sample.large[name].wholeLexes) };
  }
  t.diagnostic(JSON.stringify(results));
  for (const [name, { control, large, wholeLexes }] of Object.entries(results)) {
    assert.ok(wholeLexes.every(count => count === 0), `${name} lexed the entire document`);
    assert.ok(samples.every(sample => sample.large[name].validation === 'local'), `${name} did not publish a local splice`);
    // The 8 ms floor leaves headroom for host jitter; the baseline spent
    // 19–57 ms before any DOM work. The ratio scales slower source-only runs.
    assert.ok(large <= Math.max(8, 4 * control), `${name}: ${large.toFixed(2)} ms vs ${control.toFixed(2)} ms control`);
  }
});

function exerciseListGap(source, at, left, marker, right, eol, fullValidation) {
  const raw = [left, marker, right].join(eol);
  assert.equal(source.slice(at, at + raw.length), raw);
  const edit = createSession(source, { fullValidation });
  const list = edit.renderedBlocks().find(record => record.from === at);
  assert.ok(list.node?.childCount === 3 && !list.node.child(1).textContent);
  edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc,
    list.position + 3 + list.node.firstChild.nodeSize)));
  const work = {};
  const lex = Lexer.lex;
  let whole = 0;
  Lexer.lex = function (text, ...args) {
    if (text.length > 4096) whole++;
    return lex.call(this, text, ...args);
  };
  const expected = text => source.slice(0, at) + [left, '', text, '', right].join(eol) + source.slice(at + raw.length);
  const step = (name, action, after) => {
    const start = performance.now(), previous = whole;
    const result = action();
    work[name] = { ms: performance.now() - start, wholeLexes: whole - previous, validation: edit.validation };
    assert.equal(result?.status, 'changed', result?.reason);
    assert.equal(edit.source, after);
    return result;
  };
  const submitText = text => edit.submit(insertVisualText(edit.state.tr, text));
  const del = (from, to) => edit.submit(edit.state.tr.delete(from, to));
  try {
    const inserted = step('first', () => edit.replaceEmptyListItem(at, 1, 'a'), expected('a'));
    const { paragraphStart } = inserted;
    assert.equal(paragraphStart, at + left.length + eol.length * 2);
    assert.equal(edit.state.selection.$from.parentOffset, 1);
    step('repeat', () => submitText('b'), expected('ab'));
    step('backspace', () => del(edit.state.selection.from - 1, edit.state.selection.from), expected('a'));
    step('repeat-again', () => submitText('c'), expected('ac'));
    const position = edit.renderedBlocks().find(record => record.from === paragraphStart).position + 1;
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, position)));
    step('delete', () => del(position, position + 1), expected('c'));
    if (fullValidation) {
      const start = performance.now(), previous = whole;
      assert.equal(edit.removeParagraphs(paragraphStart).status, 'rejected', 'whole proof refuses to merge the lists');
      work.empty = { ms: performance.now() - start, wholeLexes: whole - previous, refused: true };
      assert.equal(edit.source, expected('c'));
    } else {
      step('empty', () => edit.restoreEmptyListGap(inserted.listGap, paragraphStart), source);
      assert.equal(edit.state.selection.$from.parentOffset, 0);
      assert.equal(edit.state.selection.$from.index(2), 1);
      assert.ok(edit.history('undo'));
      assert.equal(edit.source, expected('c'));
      assert.ok(edit.history('redo'));
      assert.deepEqual(edit.save(), new TextEncoder().encode(source));
    }
  } finally {
    Lexer.lex = lex;
  }
  return work;
}

test('NO_BULLET text restores the exact intermediate numbered marker and protected CRLF neighbors', () => {
  const left = '7. Alpha', marker = '8.', right = '9. Beta', eol = '\r\n';
  const prefix = '\uFEFF# Title\r\n\r\n';
  const source = prefix + [left, marker, right].join(eol) +
    '\r\n\r\n- Protected parent\r\n  - Nested **opaque**\r\n';
  // An adjacent list is deliberately outside the bounded proof. A literal
  // heading gives the numbered run an independent seam.
  const bounded = source.replace('\r\n\r\n- Protected', '\r\n\r\n## Protected\r\n\r\n- Protected');
  const work = exerciseListGap(bounded, prefix.length, left, marker, right, eol, false);
  for (const [name, result] of Object.entries(work)) assert.equal(result.validation, 'local', name);
  const unsafe = createSession(source);
  const list = unsafe.renderedBlocks()[1];
  unsafe.submit(unsafe.state.tr.setSelection(TextSelection.create(unsafe.state.doc,
    list.position + 3 + list.node.firstChild.nodeSize)));
  assert.equal(unsafe.replaceEmptyListItem(prefix.length, 1, 'a').listGap, undefined);
  assert.equal(unsafe.validation, 'whole');
});

test('NO_BULLET restores its empty marker after erasing punctuation from the authored paragraph', () => {
  const source = '# Title\r\n\r\n- Left\r\n-\r\n- Right\r\n';
  const edit = createSession(source);
  const list = edit.renderedBlocks()[1];
  edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, list.position + 3 + list.node.firstChild.nodeSize)));
  const { paragraphStart, listGap } = edit.replaceEmptyListItem(list.from, 1, 'a');
  assert.ok(listGap);
  assert.equal(edit.submit(insertVisualText(edit.state.tr, '!')).status, 'changed');
  const paragraph = edit.renderedBlocks().find(record => record.from === paragraphStart);
  assert.equal(edit.submit(edit.state.tr.delete(paragraph.position + 1, paragraph.position + 2)).status, 'changed');
  assert.equal(edit.state.selection.$from.parent.textContent, '!');
  assert.equal(edit.restoreEmptyListGap(listGap, paragraphStart).status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, source);
});

for (const [text, line, validation] of [['?', '?', 'whole'], ['!', '!', 'local'], ['x', 'x', 'local'],
  ['#', '\\#', 'whole']]) {
  test(`NO_BULLET restores an exact draft started with ${text}`, () => {
    const at = '# Title\r\n\r\n'.length;
    const original = '7. Alpha\r\n8.\n9. Omega';
    const prefix = '7. Alpha\r\n\r\n', suffix = '\n\n9. Omega';
    const source = '# Title\r\n\r\n' + original + '\r\n\r\nAfter.\r\n';
    const edit = createSession(source);
    const list = edit.renderedBlocks().find(record => record.from === at);
    assert.equal(list.node.childCount, 3);
    assert.equal(list.node.child(1).textContent, '');
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, list.position + 3 + list.node.firstChild.nodeSize)));
    const result = edit.replaceEmptyListItem(at, 1, text);
    assert.equal(result.status, 'changed', result.reason);
    const expected = source.replace(original, prefix + line + suffix);
    assert.equal(edit.source, expected);
    assert.equal(edit.validation, validation);
    assert.equal(result.paragraphStart, at + prefix.length);
    assert.equal(edit.state.selection.$from.parent.textContent, text);
    assert.equal(edit.state.selection.$from.parentOffset, 1);
    assert.deepEqual(result.listGap, { at, index: 1, original, prefix, suffix });
    assert.equal(edit.restoreEmptyListGap(result.listGap, result.paragraphStart)?.status, 'changed');
    assert.deepEqual(edit.save(), new TextEncoder().encode(source));
    assert.equal(edit.state.selection.$from.index(2), 1);
    assert.equal(edit.state.selection.$from.parentOffset, 0);
    assert.equal(edit.history('undo'), true);
    assert.equal(edit.source, expected);
    assert.equal(edit.history('redo'), true);
    assert.equal(edit.source, source);
  });
}

test('NO_BULLET restores two general splits in the same list without reopening', () => {
  const leading = '# Title\n\n', trailing = '\n\nAfter.\n';
  const left = '- Alpha', middle = '- Bravo', right = '- Omega';
  const original = [left, '-', middle, '-', right].join('\n');
  const firstDraft = [left, '', '?', '', middle, '-', right].join('\n');
  const bothDrafts = [left, '', '?', '', middle, '', '?', '', right].join('\n');
  const edit = createSession(leading + original + trailing);
  const split = at => {
    const list = edit.renderedBlocks().find(record => record.from === at);
    assert.equal(list.node.child(1).textContent, '');
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, list.position + 3 + list.node.firstChild.nodeSize)));
    const result = edit.replaceEmptyListItem(at, 1, '?');
    assert.equal(result.status, 'changed', result.reason);
    assert.equal(edit.validation, 'whole');
    assert.ok(result.listGap);
    return result;
  };
  const first = split(leading.length);
  assert.equal(edit.source, leading + firstDraft + trailing);
  const second = split(leading.length + firstDraft.indexOf(middle));
  assert.equal(edit.source, leading + bothDrafts + trailing);
  assert.equal(edit.restoreEmptyListGap(first.listGap, first.paragraphStart), null, 'the first receipt cannot erase the second draft');
  assert.equal(edit.restoreEmptyListGap(second.listGap, second.paragraphStart)?.status, 'changed');
  assert.equal(edit.source, leading + firstDraft + trailing);
  assert.equal(edit.state.selection.$from.index(1), 2);
  assert.equal(edit.state.selection.$from.index(2), 1);
  assert.equal(edit.state.selection.$from.parentOffset, 0);
  assert.equal(edit.restoreEmptyListGap(first.listGap, first.paragraphStart)?.status, 'changed');
  assert.equal(edit.source, leading + original + trailing);
});

test('NO_BULLET hot edits on the pinned stress fixture do not lex the document', { skip: !fixture }, t => {
  const bytes = readFileSync(fixture);
  assert.equal(bytes.length, 526366);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const source = decodeMarkdown(bytes);
  const prose = 'Duplicate target: review this block without touching its identical neighbor.';
  const at = source.indexOf(prose);
  assert.ok(at > 0 && source.slice(at + prose.length).startsWith('\n\n'));
  const left = `- ${prose.slice(0, 13)}`, right = `- ${prose.slice(13)}`;
  const staged = source.slice(0, at) + [left, '-', right].join('\n') + source.slice(at + prose.length);
  const run = full => exerciseListGap(staged, at, left, '-', right, '\n', full);
  const samples = Array.from({ length: 7 }, (_, i) => {
    if (i % 2) {
      const local = run(false);
      return { local, control: run(true) };
    }
    return { control: run(true), local: run(false) };
  });
  const median = times => times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)];
  const medians = {};
  for (const name of Object.keys(samples[0].local)) {
    const local = median(samples.map(sample => sample.local[name].ms));
    const control = median(samples.map(sample => sample.control[name].ms));
    medians[name] = { local, control };
    assert.ok(samples.every(sample => sample.local[name].wholeLexes === 0 && sample.local[name].validation === 'local'), name);
    assert.ok(samples.every(sample => sample.control[name].wholeLexes > 0), `${name} control did not lex the document`);
    assert.ok(local <= 0.5 * control, `${name}: local ${local} ms vs whole ${control} ms`);
  }
  t.diagnostic(JSON.stringify(medians));
});

test('mapped existing list text lexes only its list and agrees with whole-source validation', () => {
  const source = '\ufeff# Before\r\n\r\n- Parent\n  - Same nested\r\n- Another\r\n  - Same nested\n\n' +
    '1. [x] Follow the [middle link][middle].\r\n2. [ ] Keep this checked state.\r\n\r\n' +
    '[middle]: #before "Title"\r\n\r\n' + 'Unrelated visible prose.\r\n\r\n'.repeat(3000);
  const local = createSession(source), whole = createSession(source, { fullValidation: true });
  const lexed = [];
  const original = Lexer.prototype.lex;
  Lexer.prototype.lex = function (text, ...args) {
    lexed.push(text.length);
    return original.call(this, text, ...args);
  };
  let draft = source;
  try {
    for (const [needle, run, start, end, insert] of [
      ['- Parent', 3, 4, 4, 'x'], ['- Parent', 3, 4, 5, ''],
      ['1. [x]', 0, 4, 4, 'xy'], ['1. [x]', 0, 5, 6, ''], ['1. [x]', 0, 4, 5, ''],
      ['1. [x]', 1, 0, 0, 'x'], ['1. [x]', 1, 0, 1, ''],
      ['- Parent', 3, 4, 4, '/'], ['- Parent', 3, 5, 5, 'x'],
      ['- Parent', 3, 5, 6, ''], ['- Parent', 3, 4, 5, ''],
      ['- Parent', 3, 4, 4, '%'], ['- Parent', 3, 4, 5, ''],
      ['- Parent', 3, 11, 11, ' '], ['- Parent', 3, 12, 12, 'x'],
      ['- Parent', 3, 12, 13, ''], ['- Parent', 3, 11, 12, ''],
    ]) {
      const at = draft.indexOf(needle);
      const block = local.renderedBlocks().find(block => block.from === at);
      const { part } = listTextLocation(block.listText, run);
      const from = at + part.from + start, to = at + part.from + end;
      draft = draft.slice(0, from) + insert + draft.slice(to);
      lexed.length = 0;
      assert.deepEqual(local.replaceListText(at, run, start, end, insert),
        { status: 'changed', splice: { from, to, insert } });
      assert.equal(local.validation, 'local', JSON.stringify({ needle, run, start, end, insert }));
      assert.ok(lexed.length > 0 && lexed.every(length => length <= block.to - at + insert.length + 3));
      lexed.length = 0;
      assert.equal(whole.replaceListText(at, run, start, end, insert).status, 'changed');
      assert.ok(lexed.some(length => length > 50000), 'control exercised the whole lexer');
      assert.equal(local.source, draft);
      assert.equal(whole.source, draft);
      assert.ok(local.state.doc.eq(whole.state.doc));
      const mapping = session => session.renderedBlocks().map(({ from, to, kind, listText }) => ({ from, to, kind, listText }));
      assert.deepEqual(mapping(local), mapping(whole));
    }
    assert.deepEqual(Buffer.from(local.save()), Buffer.from(source));
    assert.equal(local.history('undo'), true);
    assert.notEqual(local.source, source);
    assert.equal(local.history('redo'), true);
    assert.equal(local.source, source);
  } finally {
    Lexer.prototype.lex = original;
  }
});