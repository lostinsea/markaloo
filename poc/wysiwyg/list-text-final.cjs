'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async ({ evidence, rows, source, title, open, page, win, shortcut, waitPage, frame,
  exact, action, click, save, screenshot, ready }) => {
  const cases = [
    ['first bullet', 'Bullet 001:', ''],
    ['middle bullet', 'Bullet 050:', ''],
    ['last bullet', 'Bullet 100:', ''],
    ['first numbered', 'Step 001:', ''],
    ['middle numbered', 'Step 050:', ''],
    ['last numbered', 'Step 100:', ''],
    ['bullet with children', 'Bullet 008:', ''],
    ['nested dash with child', 'Nested observation', '&#x20;'],
    ['deep nested dash', 'Deeper observation', '&#x20;'],
    ['nested numbered', 'Nested check', ''],
    ['checked task', 'Confirm the document', '&#x20;'],
    ['unchecked task', 'Edit a nested list item', '&#x20;'],
    ['protected link', 'Follow the ', null],
  ];
  const results = [];
  const report = [];
  const closeCase = async file => {
    await click(action('done'));
    await waitPage('saved Reading tab', '!isEditMode && !hasUnsavedChanges');
    await click('.tab.active .tab-close');
    await waitPage('disposable list tab closed', `currentFilePath !== ${q(file)}`);
  };
  for (const [name, prefix, empty] of cases) {
    const row = rows.find(row => row.text.startsWith(prefix));
    assert.ok(row, name);
    const file = path.join(evidence, `final-${name.replaceAll(' ', '-')}.md`);
    const spelling = text => source.slice(0, row.textFrom) + text + source.slice(row.textFrom + row.text.length);
    const protectedRow = empty === null;
    const seed = spelling('Qx');
    const one = spelling('Q');
    const target = `listProofItems()[${row.index}]`;
    const host = `(${target}.isContentEditable ? ${target} : ${target}.querySelector(':scope > span[contenteditable=true]'))`;
    const focus = async offset => {
      assert.equal(await page(`(() => {
        const host = ${host};
        host.scrollIntoView({block:'center', behavior:'instant'});
        host.focus({preventScroll:true});
        getSelection().collapse(host.firstChild, ${offset});
        return document.activeElement === host && getSelection().focusNode === host.firstChild &&
          getSelection().focusOffset === ${offset};
      })()`), true);
    };
    const state = () => page(`(() => {
      const item = ${target}, host = ${host}, selection = getSelection();
      const {tag, depth, checked, disabled, href, linkEditable} = listProofRow(${row.index});
      return {tag, depth, checked, disabled, href, linkEditable, text:host?.textContent, caret:
        host && document.activeElement === host && selection.isCollapsed &&
        [host, host.firstChild].includes(selection.focusNode) ? selection.focusOffset : null,
        ordinal: tag === 'OL' ? item.parentElement.start + [...item.parentElement.children].indexOf(item) : null};
    })()`);
    const neighbors = () => page(`([${row.index - 1}, ${row.index + 1}]
      .filter(index => index >= 0 && index < ${rows.length}).map(index => {
        const { text, tag, depth, checked, disabled, href, linkEditable } = listProofRow(index);
        return { text, tag, depth, checked, disabled, href, linkEditable };
      }))`);
    const bytes = async expected => {
      const actual = Buffer.from(await exact()), wanted = Buffer.from(expected);
      if (actual.equals(wanted)) return;
      throw new Error(`${name}: exact source differs near row ${row.index}: ` +
        `${q(actual.subarray(row.byteFrom, row.byteFrom + 30).toString())} instead of ` +
        q(wanted.subarray(row.byteFrom, row.byteFrom + 30).toString()));
    };
    const at = (text, caret) => waitPage(`${name}: exact owned caret`, `(${ready}) &&
      ${host}?.textContent === ${q(text)} && document.activeElement === ${host} &&
      getSelection().isCollapsed && [${host}, ${host}?.firstChild].includes(getSelection().focusNode) &&
      getSelection().focusOffset === ${caret}`, 5000);
    const deletion = async (key, type) => {
      await page('listProofKey = listProofInput = null; void 0');
      shortcut(key);
      await waitPage(`${name}: trusted ${key} reached the focused host`, `listProofKey === ${q(key)}`);
      await frame();
      if (type) assert.deepEqual(await page('listProofInput'), { type, data: null, focused: true });
    };
    const backspace = (input = true) => deletion('Backspace', input ? 'deleteContentBackward' : null);
    const openCase = async () => {
      await open(file, title);
      await waitPage(`${name}: settled fixture`, `currentFilePath === ${q(file)} && ${ready}`, 24000);
      assert.equal(await page('listProofItems().length'), rows.length);
    };
    let start;
    let knownDraft = seed;
    try {
      fs.writeFileSync(file, seed);
      await openCase();
      await bytes(seed);
      start = await state();
      const beforeNeighbors = await neighbors();
      assert.equal(start.text, 'Qx');
      if (protectedRow) assert.ok(start.href && !start.linkEditable);
      await focus(2);
      await backspace();
      await bytes(one);
      knownDraft = one;
      await at('Q', 1);
      if (protectedRow) {
        await backspace();
        await bytes(one);
        assert.deepEqual(await state(), { ...start, text: 'Q', caret: 1 });
        // At the start of nonempty text, Backspace must not touch a marker.
        await focus(0);
        await backspace(false);
        await bytes(one);
        await at('Q', 0);
      } else {
        if (name === 'first bullet') {
          await focus(0);
          await deletion('Delete', 'deleteContentForward');
          await bytes(one);
          await at('Q', 0);
          await focus(1);
        }
        await backspace();
        await bytes(spelling(empty));
        knownDraft = spelling(empty);
        await at('', 0);
        assert.deepEqual(await state(), { ...start, text: '', caret: 0 });
        await backspace(false);
        await bytes(spelling(empty));
        await at('', 0);
        assert.deepEqual(await state(), { ...start, text: '', caret: 0 });
        assert.deepEqual(await neighbors(), beforeNeighbors);
        shortcut('Z', 'control');
        await at('Q', 1);
        await bytes(one);
        knownDraft = one;
        shortcut('Y', 'control');
        await at('', 0);
        await bytes(spelling(empty));
        knownDraft = spelling(empty);
        if (name === 'checked task') await screenshot('list-final-empty-task.png');
        assert.deepEqual(fs.readFileSync(file), Buffer.from(seed), 'only Save may write');
        await save(spelling(empty), file);
        await closeCase(file);
        await openCase();
        await bytes(spelling(empty));
        assert.deepEqual(await state(), { ...start, text: '', caret: null });
        await focus(0);
        if (name === 'checked task') {
          const cdp = win.webContents.debugger;
          const setComposition = text => cdp.sendCommand('Input.imeSetComposition', {
            text, selectionStart: text.length, selectionEnd: text.length,
          });
          const history = await page('historySnapshot()');
          cdp.attach();
          try {
            await setComposition('\u304b');
            await waitPage('native IME preedit starts in the empty item', 'visualSurface.composing');
            await backspace(false);
            await bytes(spelling(empty));
            assert.deepEqual(await page('historySnapshot()'), history);
            await setComposition('');
          } finally {
            cdp.detach();
          }
          await frame();
          if (await page('visualSurface.composing')) {
            console.log('IME site requires blur to settle on this Chromium build');
            await page(`document.querySelector(${q(action('done'))}).focus(); void 0`);
          } else {
            await at('', 0);
          }
          await waitPage('empty item repainted after IME cancellation', `!visualSurface.composing && ${ready}`);
          await bytes(spelling(empty));
          assert.deepEqual(await page('historySnapshot()'), history);
          await focus(0);
        }
        win.webContents.sendInputEvent({ type: 'char', keyCode: 'R' });
        await at('R', 1);
        await bytes(spelling('R'));
        knownDraft = spelling('R');
        if (name === 'last bullet') {
          const ending = /^(?:\r\n|\r|\n)/.exec(source.slice(row.textFrom + row.text.length))?.[0];
          assert.ok(ending, 'the last bullet has a physical line ending');
          await page('listProofKey = null; void 0');
          shortcut('Enter');
          await waitPage('trusted Enter continues the refilled list', 'listProofKey === "Enter"');
          await waitPage('the continuation is the new empty bullet at caret zero', `(${ready}) &&
            listProofItems().length === ${rows.length + 1} &&
            listProofItems()[${row.index + 1}].contains(document.activeElement) &&
            document.activeElement.textContent === '' && getSelection().isCollapsed && getSelection().focusOffset === 0`);
          await bytes(spelling(`R${ending}-`));
          knownDraft = spelling(`R${ending}-`);
        }
      }
      report.push({ name, row: row.index, result: 'PASS' });
    } catch (error) {
      report.push({ name, row: row.index, result: 'FAIL', error: error.stack });
    }
    try {
      assert.ok(await page(`currentFilePath === ${q(file)} && ${ready}`), 'disposable draft still owns the editor');
      await bytes(knownDraft);
      const saved = fs.readFileSync(file, 'utf8');
      for (let i = 0; await exact() !== saved && i < 2; i++) {
        shortcut('Z', 'control');
        await frame();
      }
      await bytes(saved);
      await waitPage(`${name}: settled saved draft`, `(${ready}) && !hasUnsavedChanges`);
      await closeCase(file);
    } catch (error) {
      console.error(`Cleanup failed after ${name}: ${error.stack}`);
      results.push(false);
      break;
    }
  }
  for (const { name, result, error } of report) {
    results.push(result === 'PASS');
    console.log(`${result} final list character: ${name}`);
    if (error) console.error(error);
  }
  for (const [name] of cases.slice(report.length)) console.error(`BLOCKED final list character: ${name}`);
  fs.writeFileSync(path.join(evidence, 'list-text-final.json'), JSON.stringify(report, null, 2));
  return [...results, report.length === cases.length];
};
