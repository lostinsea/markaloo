'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;
const fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';

module.exports = async ({ win, evidence, action, open, page, frame, waitPage, pointerAt, pointer, drag, click, shortcut, exact, save,
  screenshot, stress, fixture, perf, final, toggle }) => {
  const title = stress ? 'Markaloo Visual Stress Document' : 'List text controls';
  const local = Buffer.from(`\ufeff# ${title}\r\n\r\n## Lists and links\r\n\r\n- Flat editable control.\r\n\r\n` +
    '1. First ordered parent.\r\n   - Nested editable child.\r\n     - Deeper editable child.\r\n' +
    '2. Middle ordered parent.\r\n3. Last ordered parent.\r\n\r\n' +
    '- [x] Checked editable task.\r\n- [ ] Follow the [middle link][middle].\r\n- [ ] [Start][local] with text.\r\n- [ ] ' +
    'A wrapped task keeps the same source offset as its displayed text. '.repeat(22).trimEnd() +
    '\r\n\r\n[middle]: #protected-control\r\n[local]: <My Notes.md>\r\n\r\n## Protected control\r\n\r\n' +
    '- Parent with a continuation\r\n  on a second physical line.\r\n  - Unsupported child.\r\n');
  const bytes = stress ? fs.readFileSync(fixture) : local;
  if (stress) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), fixtureHash);
  }
  const source = bytes.toString('utf8');
  const first = source.indexOf('## Lists and links');
  const next = source.indexOf('\n## ', first + 1);
  assert.ok(first > 0 && next > first);
  const rows = [...source.slice(first, next).matchAll(/^( *)([-+*]|\d+[.)]) (?:\[([ xX])\] )?([^\r\n]+)$/gm)]
    .map((match, index) => {
      const [line, indent, marker, task, raw] = match;
      return { index, indent: indent.length, marker, task, raw, from: first + match.index + line.length - raw.length };
    });
  const indents = [0];
  for (const row of rows) {
    while (indents.at(-1) > row.indent) indents.pop();
    if (indents.at(-1) < row.indent) indents.push(row.indent);
    row.depth = indents.length - 1;
    row.byteFrom = Buffer.byteLength(source.slice(0, row.from));
    const link = /\[([^\]]+)\]\[[^\]]+\]/.exec(row.raw);
    row.link = link ? link[0].endsWith('[local]') ? 'My%20Notes.md' : stress ? '#middle-checkpoint' : '#protected-control' : null;
    row.visible = row.raw.replace(/\[([^\]]+)\]\[[^\]]+\]/g, '$1');
    row.text = link ? link.index ? row.raw.slice(0, link.index) : row.raw.slice(link[0].length) : row.raw;
    row.textFrom = row.from + (link?.index === 0 ? link[0].length : 0);
    row.visibleOffset = link?.index === 0 ? link[1].length : 0;
  }
  assert.equal(rows.length, stress ? 251 : 10);
  if (stress) {
    for (const [asset, name] of [['logo.png', 'markaloo-logo.png'], ['app-icon.png', 'markaloo-icon.png'],
      ['file-icon.png', 'markaloo-file.png']]) {
      fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
    }
  }
  const file = path.join(evidence, 'list-text.md');
  fs.writeFileSync(file, bytes);
  const ready = '!readingRenderCompletion && visualSurface?.owner === fileOpenSequence && ' +
    'visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()';
  const openReady = async () => {
    await open(file, title);
    await waitPage('settled list projection', ready, 24000);
  };
  await openReady();
  assert.equal(await exact(), source);
  await page(`window.listProofExpected = window.CustomTabs.snapshotExactEditorContent();
    window.listProofItems = () => {
      const entries = visualRendered.blocks;
      const start = entries.findIndex(entry => entry.type === 'heading' && entry.body.textContent === 'Lists and links');
      if (start < 0) throw new Error('Missing Lists and links heading');
      const end = entries.findIndex((entry, index) => index > start && /^H[12]$/.test(entry.body.tagName));
      return entries.slice(start + 1, end).filter(entry => entry.type === 'list')
        .flatMap(entry => [...entry.body.querySelectorAll('li')]);
    };
    window.listProofRow = index => {
      const item = listProofItems()[index];
      const box = item.querySelector(':scope > input[type=checkbox]');
      const link = item.querySelector(':scope > a');
      const text = [...item.childNodes].filter(node => node.nodeType === Node.TEXT_NODE ||
        node.matches?.('span[contenteditable=true], a')).map(node => node.textContent).join('').trim();
      const host = item.isContentEditable ? item : item.querySelector(':scope > span[contenteditable=true]');
      const node = host?.firstChild, selection = getSelection();
      const range = node && document.createRange();
      if (range) range.selectNodeContents(node);
      let depth = 0;
      for (let parent = item.parentElement.closest('li'); parent; parent = parent.parentElement.closest('li')) depth++;
      return {text, tag: item.parentElement.tagName, depth,
        checked: box?.checked ?? null, disabled: box?.disabled ?? null, href: link?.getAttribute('href') ?? null,
        linkEditable: link?.isContentEditable ?? false, host: !!host, focused: !!host && host === document.activeElement,
        boxes: range?.getClientRects().length ?? 0,
        caret: node && selection.isCollapsed && selection.focusNode === node ? selection.focusOffset : null};
    };
    window.listProofInput = null;
    window.listProofKey = null;
    viewer.addEventListener('keydown', event => {
      if (event.isTrusted && event.target === document.activeElement) listProofKey = event.key;
    }, true);
    viewer.addEventListener('beforeinput', event => {
      if (event.isTrusted) listProofInput = { type: event.inputType, data: event.data, focused: event.target === document.activeElement };
    }, true); void 0`);
  assert.equal(await page('listProofItems().length'), rows.length);
  if (perf) return require('./list-text-perf.cjs')({ evidence, rows, source, page, win, shortcut, waitPage, exact, action, click, screenshot });
  if (final) return require('./list-text-final.cjs')({
    evidence, rows, source, title, open, page, win, shortcut, waitPage, frame, exact, action, click, save, screenshot, ready,
  });
  if (toggle) return require('./list-toggle.cjs')({
    evidence, rows, source, title, open, page, waitPage, frame, exact, action, click, pointer, drag, save, screenshot,
    ready, fixture,
  });
  const results = [];
  const check = (pass, label) => {
    results.push(pass);
    console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
  };
  let expected = source;
  let blocked = false;
  const fail = [];
  const stamp = () => fs.writeFileSync(path.join(evidence, 'list-text-matrix.json'),
    JSON.stringify({ fixture: stress && fixtureHash, rows, fail }, null, 2));
  stamp();
  const clickText = async (row, pos = row.text.length > 200 ? 120 : 4, side = 0.25, last = false) => {
    const coordinates = await page(`(() => {
      const row = listProofItems()[${row.index}];
      const host = row.isContentEditable ? row : [...row.querySelectorAll(':scope > span[contenteditable=true]')].at(${last ? -1 : 0});
      const text = host?.firstChild;
      if (text?.nodeType !== Node.TEXT_NODE) throw new Error('No editable text node');
      const range = document.createRange();
      range.setStart(text, ${pos}); range.setEnd(text, ${pos + 1});
      const rect = range.getBoundingClientRect();
      getViewerScroller().scrollTop += (rect.top - innerHeight / 2) / host.currentCSSZoom;
      const seen = range.getBoundingClientRect();
      const x = Math.round(seen.left + seen.width * ${side}), y = Math.round((seen.top + seen.bottom) / 2);
      if (!seen.width || document.elementFromPoint(x, y) !== host) throw new Error('Caret position not hit-testable');
      return { x, y };
    })()`);
    await pointerAt(coordinates.x, coordinates.y);
    return page(`listProofRow(${row.index})`);
  };
  const type = value => win.webContents.sendInputEvent({ type: 'char', keyCode: value });
  const verifyRow = (row, actual, text) => {
    assert.equal(actual.text, text, `rendered item ${row.index}`);
    assert.equal(actual.tag, /^\d/.test(row.marker) ? 'OL' : 'UL');
    assert.equal(actual.depth, row.depth);
    assert.equal(actual.checked, row.task == null ? null : row.task !== ' ');
    assert.equal(actual.disabled, row.task == null ? null : true);
    assert.equal(actual.linkEditable, false);
    assert.equal(actual.href, row.link);
  };
  for (const row of rows) {
    if (blocked) {
      row.status = 'BLOCKED';
      continue;
    }
    const { index, raw } = row;
    const state = `listProofRow(${index})`;
    const actual = await page(state);
    verifyRow(row, actual, row.visible);
    if (!actual.host) {
      row.status = 'FAIL (not editable)';
      continue;
    }
    try {
      const witness = await clickText(row);
      assert.ok(witness.focused && witness.caret > 0 && witness.caret < row.text.length, 'real click owns an interior caret');
      if (row.text.length > 200) assert.ok(witness.boxes > 1, 'long item really wraps');
      row.caret = witness.caret;
      if (stress && (/^Bullet 100:/.test(raw) || /^Step 006:/.test(raw) || actual.href)) {
        await screenshot(`list-caret-${index}.png`);
      }
      const at = row.textFrom + witness.caret - 1;
      assert.equal(expected[at], row.text[witness.caret - 1]);
      const replace = (text, remove, insert) => text.slice(0, at) + insert + text.slice(at + remove);
      const repaint = (text, caret) => `(${ready}) && window.CustomTabs.snapshotExactEditorContent() === ${text} &&
        (${state}).focused && (${state}).caret === ${caret}`;
      await page(`window.listProofDeleted = listProofExpected.slice(0, ${at}) + listProofExpected.slice(${at + 1});
        listProofInput = null; void 0`);
      if (!stress && index > 0) await page('window.listProofMount = [document.activeElement, renderGeneration]; void 0');
      const started = Date.now();
      shortcut('Backspace');
      await waitPage(`Backspace at item ${index}`, repaint('listProofDeleted', witness.caret - 1), 8000);
      assert.deepEqual(await page('listProofInput'), { type: 'deleteContentBackward', data: null, focused: true });
      row.backspace = true;
      if (!stress && index > 0) row.mounted = await page(`listProofMount[0] === document.activeElement &&
        listProofMount[1] === renderGeneration`);
      shortcut('Z', 'control');
      await waitPage(`Undo at item ${index}`, repaint('listProofExpected', witness.caret), 8000);
      row.undo = true;
      shortcut('Y', 'control');
      await waitPage(`Redo at item ${index}`, repaint('listProofDeleted', witness.caret - 1), 8000);
      row.redo = true;
      const replacement = expected[at] === 'x' ? 'v' : 'x';
      await page(`window.listProofTyped = listProofDeleted.slice(0, ${at}) + ${q(replacement)} + listProofDeleted.slice(${at});
        listProofInput = null; void 0`);
      type(replacement);
      await waitPage(`character at item ${index}`, repaint('listProofTyped', witness.caret), 8000);
      assert.deepEqual(await page('listProofInput'), { type: 'insertText', data: replacement, focused: true });
      row.type = true;
      row.status = 'PASS';
      row.ms = Date.now() - started;
      const visibleAt = row.visibleOffset + witness.caret - 1;
      row.finalVisible = row.visible.slice(0, visibleAt) + replacement + row.visible.slice(visibleAt + 1);
      expected = replace(expected, 1, replacement);
      await page('listProofExpected = listProofTyped; void 0');
    } catch (error) {
      fail.push(error.stack);
      row.status = 'FAIL';
      // Independent rows may continue only at a known clean checkpoint.
      blocked = !await page(`(${ready}) && window.CustomTabs.snapshotExactEditorContent() === listProofExpected`);
    }
    if (index % 10 === 0 || blocked) stamp();
  }
  stamp();
  for (const error of fail) console.error(error);
  const fallback = rows.filter(row => stress || row.index > 0);
  check(fallback.every(row => row.status === 'PASS'), 'nested and task list item text is caret editable with exact history');
  if (!stress) {
    check(rows[0].status === 'PASS', 'flat list text keeps its ordinary edit and history path');
    if (fallback.every(row => row.status === 'PASS')) {
      check(fallback.every(row => row.mounted), 'existing mapped list spelling input retains its mounted text host');
    }
    check(await page(`!listProofItems().some(item => item.querySelector('input:enabled, a[contenteditable]')) &&
      [...viewer.querySelectorAll('li')].some(item => item.textContent.includes('on a second physical line.') &&
        !item.isContentEditable && !item.querySelector('[contenteditable]'))`),
    'checkboxes, links and multiline item structure are not editable');
  }
  assert.deepEqual(fs.readFileSync(file), bytes, 'editing has not saved the draft');
  if (blocked) return results;
  assert.equal(await exact(), expected);
  await save(expected, file);
  await click(action('done'));
  await waitPage('clean Reading tab', '!isEditMode && !hasUnsavedChanges');
  await click('.tab.active .tab-close');
  await waitPage('list document is closed', `currentFilePath !== ${q(file)}`);
  await openReady();
  assert.equal(await exact(), expected);
  assert.deepEqual(fs.readFileSync(file), Buffer.from(expected));
  for (const row of rows) {
    const after = await page(`listProofRow(${row.index})`);
    verifyRow(row, after, row.finalVisible ?? row.visible);
    if (row.status === 'PASS') {
      assert.equal(after.host, true);
      row.reopened = true;
    }
  }
  const link = rows.find(row => row.link && !row.visibleOffset && row.status === 'PASS');
  if (link) {
    // At the authored text start, Backspace may not reach the checkbox or marker.
    const point = await clickText(link, 0, 0.2);
    assert.ok(point.focused && point.caret === 0, 'link task really has its start caret');
    await page('listProofKey = null; void 0');
    shortcut('Backspace');
    await waitPage('focused checkbox-adjacent run receives the boundary key', 'listProofKey === "Backspace"');
    await frame();
    assert.equal(await exact(), expected);
    verifyRow(link, await page(`listProofRow(${link.index})`), link.finalVisible);
    // The following punctuation is a different editable run, not part of the link.
    await clickText(link, 0, 0.2, true);
    assert.equal(await page(`document.activeElement?.textContent === '.' &&
      document.activeElement.previousElementSibling?.tagName === 'A' && getSelection().focusOffset === 0`), true);
    const at = link.from + link.raw.length - 1;
    await page(`window.listProofTemporary = listProofExpected.slice(0, ${at}) + 'q' + listProofExpected.slice(${at}); void 0`);
    type('q');
    await waitPage('post-link text still edits after reopening', `(${ready}) &&
      window.CustomTabs.snapshotExactEditorContent() === listProofTemporary && document.activeElement?.textContent === 'q.'`, 8000);
    shortcut('Backspace');
    await waitPage('Backspace restores the saved source beside the link', `(${ready}) &&
      window.CustomTabs.snapshotExactEditorContent() === listProofExpected && !hasUnsavedChanges`, 8000);
    link.reopenedLinkBoundary = true;
  }
  const last = rows.at(-1);
  if (last.status === 'PASS') {
    const length = last.link ? 1 : last.text.length;
    await clickText(last, length - 1, 0.8, true);
    // End closes the fractional-pixel gap between a hit inside the last glyph
    // and a caret immediately after it.
    shortcut('End');
    await waitPage('terminal item is ready to append', `document.activeElement?.textContent.length === ${length} &&
      getSelection().focusNode?.parentElement === document.activeElement && getSelection().focusOffset === ${length}`);
    const at = last.from + last.raw.length;
    const temporary = (value, offset) => `(${ready}) && window.CustomTabs.snapshotExactEditorContent() ===
      listProofExpected.slice(0, ${at}) + ${q(value)} + listProofExpected.slice(${at}) &&
      getSelection().focusOffset === ${offset}`;
    type(' ');
    await waitPage('terminal item keeps its trailing space and caret', temporary(' ', length + 1), 8000);
    type('q');
    await waitPage('terminal item can append a word after a space', temporary(' q', length + 2), 8000);
    shortcut('Backspace');
    await waitPage('terminal item Backspace clears the appended letter', temporary(' ', length + 1), 8000);
    shortcut('Backspace');
    await waitPage('terminal item Backspace restores the saved source', temporary('', length), 8000);
    last.reopenedAppend = true;
  }
  await click(action('done'));
  await waitPage('reopened list is clean before closing', '!isEditMode && !hasUnsavedChanges');
  await click('.tab.active .tab-close');
  await waitPage('the owned list file closes before the suite footer', `currentFilePath !== ${q(file)}`);
  await page('window.CustomTabs.settleSessionLayout()');
  stamp();
  check(true, 'the saved list document reopens byte for byte with the same item mapping');
  return results;
};
