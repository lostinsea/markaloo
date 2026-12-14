import assert from 'node:assert/strict';
import test from 'node:test';
import { TextSelection } from 'prosemirror-state';
import { commands, removeEmptyListTail } from './commands.mjs';
import { fidelity, neighbors } from './fixtures.mjs';
import { createSession, decodeMarkdown } from './source.mjs';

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

test('flat list type conversion only replaces the active list markers', () => {
  const session = createSession('- Alpha\r\n- beta\r\n\r\n# Untouched');
  select(session, 5);
  assert.equal(command(session, 'ordered').status, 'changed');
  assert.equal(session.source, '1. Alpha\r\n2. beta\r\n\r\n# Untouched');
  assert.equal(command(session, 'bullet').status, 'changed');
  assert.equal(session.source, '- Alpha\r\n- beta\r\n\r\n# Untouched');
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

test('uncertified text and single line-ending seams still take the full validator', () => {
  const cases = [
    ['Alpha beta\n# Next', 0, 1, 'z'],
    ['Alpha beta\r\n# Next', 0, 1, 'z'],
    ['# Prior\nAlpha beta', 1, 1, 'z'],
    ['# Prior\r\nAlpha beta', 1, 1, 'z'],
    ['Alpha beta 😀\r\n\r\n# Next', 0, 1, 'z'],
    ['Alpha *beta*\n\n# Next', 0, 1, 'z'],
    ['Alpha beta\n\n# Next', 0, 1, 'é'],
    ['Alpha beta\n\n# Next', 0, 1, '!'],
    ['## End checkpoint\nNext paragraph', 0, 3, 'X'],
    ['## End *checkpoint*\n\nNext paragraph', 0, 3, 'X'],
  ];
  for (const [source, section, offset, insert] of cases) {
    compareSessions(source).edit(section, offset, offset, insert, 'whole');
  }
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
