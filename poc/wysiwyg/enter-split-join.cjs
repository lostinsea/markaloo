'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async function enterSplitJoin({ win, evidence, action, open, page, frame, wait, waitPage,
  pointer, click, shortcut, exact, save, screenshot, fixture }) {
  const hash = data => createHash('sha256').update(data).digest('hex');
  const bytes = fs.readFileSync(fixture);
  assert.equal(bytes.length, 526366);
  assert.equal(hash(bytes), 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const original = bytes.toString('utf8');
  const heading = 'Markaloo Visual Stress Document';
  for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
    fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset), fs.constants.COPYFILE_EXCL);
  }
  const body = at => `visualRendered.blocks.find(block => block.from === ${at})?.body`;
  const host = (at, item) => item == null ? body(at) : `(${body(at)})?.children[${item}]`;
  const ready = file => waitPage('settled exact Visual owner', `currentFilePath === ${q(file)} &&
    visualSurface?.owner === fileOpenSequence && !readingRenderCompletion &&
    visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`, 24000);
  const settle = async (file, expected) => {
    await wait('exact Source after the action', async () => await exact() === expected, 5500);
    await ready(file);
  };
  const close = async file => {
    await waitPage('safe reset in the owned disposable document', `currentFilePath === ${q(file)} &&
      !pendingSaves.size && !tableCellDialog.open && !visualSurface?.composing`);
    if (await page('hasUnsavedChanges')) await save(await exact(), file);
    await click(action('done'));
    await waitPage('clean Reading mode', '!isEditMode && !hasUnsavedChanges');
    await click('.tab.active .tab-close');
    await waitPage('disposable tab closed', `currentFilePath !== ${q(file)} &&
      ![...document.querySelectorAll('.tab')].some(tab => tab.title === ${q(file)})`);
    await page('window.CustomTabs.settleSessionLayout()');
  };
  await page(`window.splitJoinEvents = [];
    for (const kind of ['keydown', 'beforeinput', 'compositionstart']) viewer.addEventListener(kind, event => {
      if (event.isTrusted && event.target === document.activeElement) {
        splitJoinEvents.push([kind, event.key ?? event.inputType ?? '', event.isComposing]);
      }
    }, true); void 0`);
  const focus = async (target, anchor = 0, head = anchor) => page(`(() => {
    const el = ${target}, text = el && document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
    if (!el?.isContentEditable || !text || text.length < Math.max(${anchor}, ${head})) {
      throw new Error('Unproved editable text point: ' + ${q(target)});
    }
    el.scrollIntoView({block:'center', behavior:'instant'});
    el.focus({preventScroll:true});
    const sel = getSelection();
    sel.setBaseAndExtent(text, ${anchor}, text, ${head});
    if (document.activeElement !== el || sel.anchorNode !== text || sel.focusNode !== text ||
        sel.anchorOffset !== ${anchor} || sel.focusOffset !== ${head}) throw new Error('Selection did not take');
    return el.textContent;
  })()`);
  const caret = (target, offset) => page(`(() => {
    const el = ${target}, sel = getSelection();
    return !!el && document.activeElement === el && sel.isCollapsed && el.contains(sel.focusNode) &&
      sel.focusOffset === ${offset};
  })()`);
  const press = async (key, inputType) => {
    await page('splitJoinEvents.length = 0');
    shortcut(key);
    await waitPage(`trusted ${key} delivered`, `splitJoinEvents.some(e => e[0] === 'keydown' && e[1] === ${q(key)})`, 3000);
    if (inputType) await waitPage(`trusted ${inputType} delivered`,
      `splitJoinEvents.some(e => e[0] === 'beforeinput' && e[1] === ${q(inputType)})`, 3000);
    await frame();
  };
  const results = [];
  const scenario = async (name, task) => {
    const file = path.join(evidence, `split-join-${results.length}.md`);
    fs.writeFileSync(file, bytes);
    await open(file, heading);
    await ready(file);
    assert.equal(await exact(), original);
    try {
      await task(file);
      console.log(`PASS ${name}`);
      results.push(true);
    } catch (error) {
      console.log(`FAIL ${name}  -> ${error.stack}`);
      results.push(false);
    }
    await close(file);
  };
  const seed = async (file, suffix) => {
    await click(action('advanced'));
    await waitPage('Advanced Source shown', 'markdownEditor.getClientRects().length');
    await page('markdownEditor.focus(); markdownEditor.setSelectionRange(markdownEditor.value.length, markdownEditor.value.length);');
    await win.webContents.insertText(suffix);
    const expected = original + suffix;
    await wait('the exact fixture only gained a test suffix', async () => await exact() === expected);
    await click('#exitEditBtn');
    await ready(file);
    return expected;
  };
  const prose = /^Passage 001, checkpoint 01: .+$/m.exec(original)[0];
  const at = original.indexOf(prose), offset = 9;
  const pasteBreak = (source, position, separator) => source.slice(0, position) + separator + source.slice(position);
  const paragraphSplit = pasteBreak(original, at + offset, '\n\n');

  for (const kind of ['bullet', 'paragraph', 'ordered continuation', 'ordered item start']) {
    await scenario(`trusted Backspace joins the Enter-created ${kind} split`, async file => {
      const bullet = kind === 'bullet', ordered = kind.startsWith('ordered'), atStart = kind === 'ordered item start';
      const starting = ordered ? await seed(file, '\n\n7. Above\n8. AlphaBeta\n9. Below\n') :
        bullet ? pasteBreak(original, at, '- ') : original;
      const start = ordered ? starting.lastIndexOf('7. Above') : at;
      const point = atStart ? 0 : ordered ? 5 : offset;
      const text = ordered ? 'AlphaBeta' : prose;
      const split = ordered ? starting.replace('8. AlphaBeta\n9. Below\n',
        atStart ? '8.\n9. AlphaBeta\n10. Below\n' : '8. Alpha\n9. Beta\n10. Below\n') :
        bullet ? pasteBreak(starting, at + 2 + offset, '\n- ') : paragraphSplit;
      const left = host(start, ordered ? 1 : bullet ? 0 : null);
      const right = ordered || bullet ? host(start, ordered ? 2 : 1) : body(at + offset + 2);
      if (bullet) {
        assert.equal(await focus(body(at), offset), prose);
        await pointer(action('bullet'), { scroll: false });
        await settle(file, starting);
      }
      assert.equal(await focus(left, point), text);
      await press('Enter');
      await settle(file, split);
      assert.equal(await caret(right, 0), true, 'Enter focused the actual second host at zero');
      if (atStart) assert.equal(await page(`(${left}).textContent`), '', 'the preceding item is the empty split half');
      if (!bullet && !ordered) {
        await save(split, file);
        assert.equal(await caret(right, 0), true, 'saving the split left its live caret intact');
      }
      await press('Backspace', 'deleteContentBackward');
      await settle(file, starting);
      assert.equal(await caret(left, point), true, 'the joined host owns the collapsed caret at the seam');
      assert.equal(await page(`(${left}).textContent`), text);
      if (!ordered) await screenshot(`${kind}-joined.png`);
      await click(action('undo'));
      await settle(file, split);
      assert.equal(await caret(right, 0), true, 'one Undo restores the split and its exact caret');
      await click(action('redo'));
      await settle(file, starting);
      assert.equal(await caret(left, point), true, 'one Redo recreates the exact joined caret');
      await save(starting, file);
      await close(file);
      await open(file, heading);
      await settle(file, starting);
      console.log(JSON.stringify({ kind, joinedBytes: fs.statSync(file).size, sha256: hash(fs.readFileSync(file)), caret: point,
        seam: text.slice(point - 5, point) + '|' + text.slice(point, point + 5), trusted: await page('splitJoinEvents') }));
    });
  }

  await scenario('a noncollapsed right-hand selection deletes text without joining', async file => {
    assert.equal(await focus(body(at), offset), prose);
    await press('Enter');
    await settle(file, paragraphSplit);
    const right = body(at + offset + 2);
    assert.equal(await focus(right, 2, 0), prose.slice(offset));
    await press('Backspace', 'deleteContentBackward');
    await settle(file, paragraphSplit.slice(0, at + offset + 2) + paragraphSplit.slice(at + offset + 4));
    assert.equal(await caret(right, 0), true);
    await click(action('undo'));
    await settle(file, paragraphSplit);
    assert.equal(await page(`document.activeElement === (${right}) && !getSelection().isCollapsed &&
      getSelection().anchorOffset === 2 && getSelection().focusOffset === 0`), true);
  });

  await scenario('trusted IME and reopening a saved split do not join it implicitly', async file => {
    assert.equal(await focus(body(at), offset), prose);
    await press('Enter');
    await settle(file, paragraphSplit);
    const right = body(at + offset + 2);
    assert.equal(await caret(right, 0), true);
    const cdp = win.webContents.debugger;
    cdp.attach();
    try {
      await page('splitJoinEvents.length = 0');
      await cdp.sendCommand('Input.imeSetComposition', { text: '\u304b', selectionStart: 1, selectionEnd: 1 });
      await waitPage('trusted composition owns the live split', `visualSurface.composing &&
        splitJoinEvents.some(e => e[0] === 'compositionstart')`);
      await press('Backspace');
      assert.equal(await exact(), paragraphSplit, 'Backspace during preedit cannot join source');
      if (await page('visualSurface.composing')) {
        await cdp.sendCommand('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
        await frame();
        if (await page('visualSurface.composing')) {
          // CDP cancellation may omit a trusted compositionend; the existing
          // guarded Tab handoff settles on the real editable host's blur.
          await press('Tab');
          assert.equal(await page('document.activeElement.dataset.action'), 'advanced');
        }
      }
      await waitPage('composition settled', '!visualSurface.composing');
      await settle(file, paragraphSplit);
    } finally { cdp.detach(); }
    await save(paragraphSplit, file);
    await close(file);
    await open(file, heading);
    await settle(file, paragraphSplit);
    assert.equal(await focus(right), prose.slice(offset));
    await press('Backspace', 'deleteContentBackward');
    await ready(file);
    assert.equal(await exact(), paragraphSplit, 'reopening restores Markdown bytes, not trusted provenance');
    assert.equal(await caret(right, 0), true);
  });

  await scenario('first line and unrelated heading, paragraph, Table, Mermaid and nested list boundaries stay intact', async file => {
    const suffix = '\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\nAfter table.\n\n' +
      '```mermaid\nflowchart LR\nA --> B\n```\n\nAfter Mermaid.\n';
    const expected = await seed(file, suffix);
    const nested = `[...viewer.querySelectorAll('li li > [contenteditable=true]')].find(el => el.textContent === 'Nested check')`;
    const duplicate = 'Duplicate target: review this block without touching its identical neighbor.';
    const checks = [
      [body(0), 'h1', heading],
      [body(original.indexOf(duplicate)), 'heading', duplicate],
      [body(original.indexOf(duplicate, original.indexOf(duplicate) + 1)), 'paragraph', duplicate],
      [body(expected.lastIndexOf('After table.')), 'table', 'After table.'],
      [body(expected.lastIndexOf('After Mermaid.')), 'mermaid', 'After Mermaid.'],
      [nested, 'nested', 'Nested check'],
    ];
    for (const [target, predecessor, text] of checks) {
      if (predecessor === 'nested') {
        assert.equal(await page(`!!(${target})?.closest('li li')`), true);
      } else if (predecessor === 'h1') {
        assert.equal(await page(`visualRendered.blocks[0].body === (${target}) && (${target}).tagName === 'H1'`), true);
      } else {
        assert.equal(await page(`visualRendered.blocks[visualRendered.blocks.findIndex(b => b.body === (${target})) - 1]?.type`),
          predecessor, `setup proved the ${predecessor} boundary`);
      }
      assert.equal(await focus(target), text);
      await press('Backspace', 'deleteContentBackward');
      await ready(file);
      assert.equal(await exact(), expected, predecessor);
      assert.equal(await caret(target, 0), true, predecessor);
    }
  });
  return results;
};
