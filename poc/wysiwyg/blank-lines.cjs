'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async function blankLines({ win, evidence, action, open, page, frame, wait, waitPage,
  assertExact, pointer, click, shortcut, exact, save, screenshot, fixture }) {
  const heading = 'Markaloo Visual Stress Document';
  const prose = 'Duplicate target: review this block without touching its identical neighbor.';
  const next = '## Lists and links';
  const list = '- Issue three tail';
  const middleList = '- Interior left\n-\n- Interior right';
  const bytes = fixture ? fs.readFileSync(fixture) :
    Buffer.from(`# ${heading}\n\n## Middle checkpoint\n\n${prose}\n\n${next}\n\n${prose}\n`);
  const source = bytes.toString('utf8');
  if (fixture) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
      fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset), fs.constants.COPYFILE_EXCL);
    }
  }
  const left = source.indexOf(prose, source.indexOf('\n## Middle checkpoint\n'));
  const at = source.indexOf(next, left + prose.length);
  assert.ok(left > 0 && at > left);
  assert.equal(source.slice(left + prose.length, at), '\n\n');
  const splice = (draft, offset, insert) => draft.slice(0, offset) + insert + draft.slice(offset);
  const ready = () => waitPage('the native Visual projection owns the exact draft',
    'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent() && !readingRenderCompletion');
  const history = () => page('[undoHistory.length, redoHistory.length]');
  const gap = `document.querySelector('#viewer p.wysiwyg-gap[contenteditable=true]')`;
  const block = offset => `visualRendered.blocks.find(block => block.from === ${offset})?.body`;
  const gapAt = (rows, stop) => waitPage(`Visual shows ${rows} blank stop(s), caret at stop ${stop}`, `(() => {
    const gap = ${gap}, selection = getSelection();
    return gap && document.activeElement === gap && !gap.textContent &&
      gap.childNodes.length === ${rows} && [...gap.childNodes].every(node => node.tagName === 'BR') &&
      selection.isCollapsed && selection.focusNode === gap && selection.focusOffset === ${stop};
  })()`, 3500);
  const focus = async (target, offset) => {
    await page(`(() => {
      const el = ${target};
      if (!el?.isContentEditable || ${offset} > (el.firstChild?.length ?? 0)) throw new Error('Unproved editable caret');
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.focus({ preventScroll: true });
      getSelection().collapse(${offset ? 'el.firstChild' : 'el'}, ${offset});
    })()`);
    await frame();
  };
  const pressExact = async (label, key, draft, ...modifiers) => {
    shortcut(key, ...modifiers);
    await wait(label, async () => await exact() === draft, 3800);
    await ready();
  };
  const retire = async file => {
    assert.equal(await page('currentFilePath'), file);
    if (await page('hasUnsavedChanges')) await save(await exact(), file);
    if (await page('isEditMode')) await click(action('done'));
    await waitPage('the owned tab can be closed', '!isEditMode && !hasUnsavedChanges && !pendingSaves.size');
    await pointer('.tab.active .tab-close');
    await waitPage('the owned tab really closed', `currentFilePath!==${q(file)} &&
      ![...document.querySelectorAll('.tab')].some(tab => tab.title === ${q(file)})`);
  };
  const results = [];
  const scenario = async (name, tag, input, task) => {
    const file = path.join(evidence, `blank-lines-${tag}.md`);
    fs.writeFileSync(file, input);
    await open(file, heading);
    await ready();
    assert.equal(await exact(), Buffer.isBuffer(input) ? input.toString('utf8') : input);
    try {
      await task(file);
      console.log(`PASS ${name}`);
      results.push(true);
    } catch (error) {
      console.log(`FAIL ${name}  -> ${error.stack}`);
      results.push(false);
    }
    await retire(file);
  };
  await scenario('first paragraph Enter opens a non-list gap without editing source or history', 'first', bytes, async () => {
    const before = await history();
    await focus(block(left), prose.length);
    shortcut('Enter');
    await gapAt(1, 0);
    assert.equal(await page(`${gap}.nextElementSibling === (${block(at)})`), true);
    assert.equal(await exact(), source);
    assert.deepEqual(await history(), before);
  });
  await scenario('repeated paragraph Enter authors exact blank lines and preserves history and Save', 'prose', bytes, async file => {
    const before = await history();
    await focus(block(left), prose.length);
    shortcut('Enter');
    await gapAt(1, 0);
    const twice = splice(source, at, '\n\n'), thrice = splice(source, at, '\n\n\n');
    await pressExact('two new source lines on the second Enter', 'Enter', twice);
    await gapAt(2, 1);
    assert.deepEqual(await history(), [before[0] + 1, 0]);
    shortcut('Up');
    await gapAt(2, 0);
    assert.equal(await exact(), twice);
    shortcut('Down');
    await gapAt(2, 1);
    await screenshot('blank-lines-two-stops.png');
    await pressExact('one more line on the third Enter', 'Enter', thrice);
    await gapAt(3, 2);
    await pressExact('Undo the third Enter', 'Z', twice, 'Control');
    await gapAt(2, 1);
    await pressExact('Undo the second Enter as one exact edit', 'Z', source, 'Control');
    await gapAt(1, 0);
    await pressExact('Redo both source lines together', 'Y', twice, 'Control');
    await gapAt(2, 1);
    assert.deepEqual(fs.readFileSync(file), bytes, 'editing is not Save');
    await save(twice, file);
    await retire(file);
    await open(file, heading);
    await ready();
    await assertExact('Save and reopen preserved both authored source lines', twice);
    await click(action('advanced'));
    await waitPage('the reopened source pane is visible', 'markdownEditor.getClientRects().length > 0');
    const advanced = twice.replace(/\r\n?/g, '\n');
    assert.equal(await page('markdownEditor.value'), advanced);
    const offset = advanced.indexOf(next, advanced.indexOf('\n## Middle checkpoint\n'));
    assert.ok(offset > 0);
    await page(`markdownEditor.focus(); markdownEditor.setSelectionRange(${offset}, ${offset});`);
    shortcut('Up');
    await frame();
    await page('markdownEditor.scrollTop += 96');
    await frame();
    await screenshot('blank-lines-advanced-reopened.png');
    await click('#exitEditBtn');
    await waitPage('Visual returns from Advanced', `!document.querySelector('#wysiwyg-surface').hidden`);
  });
  await scenario('both authored caret stops type at distinct exact source offsets', 'typing', bytes, async () => {
    const twice = splice(source, at, '\n\n');
    await focus(block(left), prose.length);
    shortcut('Enter');
    await gapAt(1, 0);
    await pressExact('materialize both caret stops', 'Enter', twice);
    await gapAt(2, 1);
    shortcut('Up');
    await gapAt(2, 0);
    await pointer(action('Image'), { scroll: false });
    await waitPage('Image owns the first authored stop',
      'document.querySelector(".wysiwyg-fields[open]")?.textContent.includes("Insert image")');
    shortcut('Escape');
    await gapAt(2, 0);
    assert.equal(await exact(), twice, 'Cancel preserves both blank lines and the selected stop');
    await win.webContents.insertText('First stop');
    await assertExact('the first caret writes before both inserted endings', splice(twice, at, 'First stop'));
    await ready();
    await pressExact('Undo restores both stops and the first caret', 'Z', twice, 'Control');
    await gapAt(2, 0);
    shortcut('Down');
    await gapAt(2, 1);
    await win.webContents.insertText('Second stop');
    await assertExact('the second caret writes between the inserted endings', splice(twice, at + 1, 'Second stop'));
  });
  const listSource = splice(source, at, `${list}\n\n`);
  const listGap = at + list.length + 2;
  await scenario('list Enter continues, exits and then authors a plain two-line gap', 'tail', listSource, async () => {
    await focus(`${block(at)}.firstElementChild`, list.length - 2);
    await pressExact('first list Enter continues the list', 'Enter', splice(listSource, at + list.length, '\n-'));
    assert.equal(await page(`(${block(at)}).children.length === 2 &&
      document.activeElement === (${block(at)}).lastElementChild && !document.activeElement.textContent.trim()`), true);
    await pressExact('second list Enter exits the empty marker', 'Enter', listSource);
    await gapAt(1, 0);
    assert.equal(await page(`!!((${block(at)}).compareDocumentPosition(${gap}) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      ${gap}.nextElementSibling === (${block(listGap)}) && !${gap}.closest('li,ul,ol')`), true,
    'the non-list writing gap is after the retained list and immediately before the heading');
    await pressExact('third list Enter writes two plain blank lines', 'Enter', splice(listSource, listGap, '\n\n'));
    await gapAt(2, 1);
    await screenshot('blank-lines-after-list.png');
  });
  const interior = splice(source, at, `${middleList}\n\n`);
  await scenario('Enter in a middle empty list item still protects both list halves', 'interior', interior, async () => {
    const before = await history();
    await focus(`${block(at)}.children[1]`, 0);
    shortcut('Enter');
    await gapAt(1, 0);
    shortcut('Enter');
    await frame();
    await gapAt(1, 0);
    assert.deepEqual(await history(), before);
    assert.equal(await exact(), interior);
    assert.equal(await page(`${gap}.previousElementSibling.tagName === 'LI' &&
      ${gap}.nextElementSibling.textContent === 'Interior right'`), true);
  });
  return results;
};
