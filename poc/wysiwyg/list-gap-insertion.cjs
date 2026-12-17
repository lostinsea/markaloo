'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async ({ evidence, action, open, page, frame, wait, waitPage, pointer, click, shortcut,
  exact, save, screenshot, fixture }) => {
  const heading = 'Markaloo Visual Stress Document';
  const prose = 'Duplicate target: review this block without touching its identical neighbor.';
  const nested = '- Protected parent\n  - Protected nested item';
  const small = `# ${heading}\r\n\r\n${prose}\r\n\r\n## Protected neighbor\r\n\r\n${nested.replace('\n', '\r\n')}\r\n`;
  const bytes = fixture ? fs.readFileSync(fixture) : Buffer.from(small);
  if (fixture) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
      fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset), fs.constants.COPYFILE_EXCL);
    }
  }
  const source = bytes.toString('utf8');
  const eol = fixture ? '\n' : '\r\n';
  const at = source.indexOf(prose);
  assert.ok(at > 0 && source.slice(at + prose.length).startsWith(eol + eol));
  const splice = text => source.slice(0, at) + text + source.slice(at + prose.length);
  const body = offset => `visualRendered.blocks.find(block => block.from === ${offset})?.body`;
  const item = index => `(${body(at)}).querySelectorAll(':scope > li')[${index}]`;
  const gap = `viewer.querySelector('p.wysiwyg-gap')`;
  const status = `document.querySelector('#wysiwyg-surface [role="status"]').textContent`;
  const closed = "!tableCellDialog.open && !mermaidTemplateOverlay.classList.contains('visible')";
  const ready = () => waitPage('Visual owns the exact draft',
    'visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && !readingRenderCompletion');
  const assertSource = async (label, expected) => {
    await wait(label, async () => await exact() === expected, 5500);
    await ready();
  };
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
  const gapCaret = (index = null) => waitPage('collapsed caret in the exact NO_BULLET slot', `(() => {
    const gap = ${gap}, selection = getSelection();
    return gap?.isContentEditable && !gap.textContent && gap.childNodes.length === 1 &&
      document.activeElement === gap && selection.isCollapsed && selection.focusNode === gap &&
      selection.focusOffset === 0 && ${index == null ? `!gap.closest('ul,ol')` :
      `gap.previousElementSibling === (${item(index)}) && gap.nextElementSibling === (${item(index + 1)}) &&
      getComputedStyle(${item(index)}).visibility === 'hidden'`};
  })()`, 3800);
  const rightCaret = offset => waitPage('caret before the surviving next list item', `(() => {
    const item = (${body(offset)})?.firstElementChild, selection = getSelection();
    return item?.isContentEditable && document.activeElement === item && selection.isCollapsed &&
      item.contains(selection.focusNode) && selection.focusOffset === 0;
  })()`, 3800);
  const key = async (name, ...modifiers) => {
    shortcut(name, ...modifiers);
    await frame();
  };
  const closeFile = async file => {
    assert.equal(await page('currentFilePath'), file);
    assert.equal(await page(closed), true, 'the owned dialog has settled');
    if (await page('hasUnsavedChanges')) await save(await exact(), file);
    if (await page('isEditMode')) await click(action('done'));
    await waitPage('the owned tab is safe to close', '!isEditMode && !hasUnsavedChanges && !pendingSaves.size');
    await pointer('.tab.active .tab-close');
    await waitPage('the owned tab was closed', `currentFilePath !== ${q(file)} &&
      ![...document.querySelectorAll('.tab')].some(tab => tab.title === ${q(file)})`);
  };
  const results = [];
  const scenario = async (name, tag, input, task) => {
    const file = path.join(evidence, `list-gap-${tag}.md`);
    fs.writeFileSync(file, input);
    await open(file, heading);
    await assertSource('opened exact original', input);
    try {
      await task(file);
      console.log(`PASS ${name}`);
      results.push(true);
    } catch (error) {
      console.log(`FAIL ${name}  -> ${error.stack}`);
      results.push(false);
    }
    // Close only this test's working copy. A surprise open dialog blocks later scenarios.
    await closeFile(file);
  };
  const choose = async (kind, from, keyboard = false, interior = true) => {
    if (keyboard) {
      await page(`document.querySelector(${q(action(kind))}).focus({ preventScroll: true }); getSelection().removeAllRanges()`);
      assert.equal(await page(`document.activeElement === document.querySelector(${q(action(kind))})`), true);
      await key('Space');
    } else await pointer(action(kind), { scroll: false });
    const owns = kind === 'Table'
      ? `tableCellDialog.open && !tableCellSetup.hidden && tableCellSession?.mode === TableCellMode.INSERT &&
        tableCellSession.selection.isCurrent() && ${interior ?
        `tableCellSession.selection.insertionPoint ===
        MarkalooTableCells.normalise(window.CustomTabs.snapshotExactEditorContent().slice(0, ${from})).length &&
        !!tableCellSession.selection.listGap` :
        `!tableCellSession.selection.listGap`}`
      : `mermaidTemplateOverlay.classList.contains('visible') && mermaidDialogMode === 'insert' &&
        visualMermaidContext?.isCurrent() && ${interior ?
        `visualMermaidContext.range.at === ${from} && !!visualMermaidContext.range.listGap` :
        `!visualMermaidContext.range.listGap`}`;
    const observed = await page(`({
      owns: !!(${owns}), status: ${status}, table: tableCellDialog.open, mermaid: !(${closed}) && !tableCellDialog.open,
      tablePoint: tableCellSession?.selection.insertionPoint, mermaidPoint: visualMermaidContext?.range.at
    })`);
    assert.equal(observed.owns, true, `${kind} must open for the exact gap: ${q(observed)}`);
  };
  const cancel = async kind => {
    await click(kind === 'Table' ? '#tableCellCancel' : '#mermaidTemplateCancelBtn');
    await waitPage('cancel closed the owned dialog', closed);
  };
  const enter = async (start, beforeGap, index) => {
    await focus(item(0), start);
    await key('Enter');
    await assertSource('first Enter authors the exact empty list marker', beforeGap);
    assert.equal(await page(`document.activeElement === (${item(index)}) && !document.activeElement.textContent &&
      getSelection().isCollapsed && document.activeElement.contains(getSelection().focusNode)`), true);
    await key('Enter');
    await gapCaret(index);
    assert.equal(await exact(), beforeGap, 'second Enter is a virtual gap, not a source rewrite');
  };
  const table = ['| Header 1 |', '| --- |'].join(eol);
  const code = 'flowchart LR\n  Issue5Gap --> Inserted';
  const mermaid = ['```mermaid', ...code.split('\n'), '```'].join(eol);
  const insert = async kind => {
    if (kind === 'Table') {
      await page('tableCellColumns.value = "1"; tableCellDataRows.value = "0"');
      await click('#tableCellStart');
      await waitPage('one editable header in the real setup', 'tableCellGrid.querySelectorAll("[contenteditable=true]").length === 1');
      await click('#tableCellUpdate');
    } else {
      await page(`mermaidTemplateCode.value = ${q(code)}`);
      await click('#mermaidTemplateInsertBtn');
    }
  };
  for (const kind of ['Table', 'Mermaid']) {
    const ordered = kind === 'Mermaid', tag = kind.toLowerCase();
    const first = ordered ? (fixture ? 1 : 7) : null;
    const marker = i => ordered ? `${first + i}.` : '-';
    const split = 13, leftText = prose.slice(0, split), rightText = prose.slice(split);
    const left = `${marker(0)} ${leftText}`, right = `${marker(1)} ${rightText}`;
    const next = `${marker(2)} ${rightText}`;
    const beforeGap = splice([left, marker(1), next].join(eol));
    const atom = ordered ? mermaid : table;
    const replacement = [left, '', atom, '', next].join(eol);
    const expected = splice(replacement);
    const from = at + left.length + eol.length;
    const rightAt = at + replacement.lastIndexOf(next);
    const atomAt = from + eol.length;
    const input = fixture ? source : splice(left + eol + right);
    await scenario(`${kind} inserts at the exact ${ordered ? 'numbered' : 'bullet'} NO_BULLET gap`,
      tag, input, async file => {
        if (fixture) {
          await focus(body(at), 0);
          await pointer(action(ordered ? 'ordered' : 'bullet'), { scroll: false });
          await assertSource('toolbar authored the first list item from the canonical fixture', splice(`${marker(0)} ${prose}`));
          await focus(item(0), split);
          await key('Enter');
          await assertSource('native Enter split the first item into two', splice(left + eol + right));
        }
        await enter(leftText.length, beforeGap, 1);
        if (fixture) await screenshot(`issue5-${tag}-no-bullet.png`);
        await choose(kind, from);
        assert.equal(await exact(), beforeGap);
        if (fixture) {
          if (ordered) await page(`Promise.all(mermaidTemplateOverlay.getAnimations({ subtree: true })
            .filter(animation => animation.effect.getTiming().iterations !== Infinity)
            .map(animation => animation.finished)).then(() => true)`);
          await screenshot(`issue5-${tag}-dialog.png`);
        }
        await cancel(kind);
        await gapCaret(1);
        assert.equal(await exact(), beforeGap);
        assert.deepEqual(fs.readFileSync(file), Buffer.from(input), 'opening and cancelling does not Save');
        await choose(kind, from, true);
        await insert(kind);
        await assertSource(`${kind} replaced just the empty marker with the exact atom`, expected);
        await waitPage('atom installed and dialog closed', `(${closed}) && ${body(atomAt)}?.matches(${
          q(ordered ? 'pre.mermaid' : 'table')})`);
        await rightCaret(rightAt);
        assert.deepEqual(fs.readFileSync(file), Buffer.from(input), 'Insert is not Save');
        if (fixture) await screenshot(`issue5-${tag}-inserted.png`);
        await key('Z', 'Control');
        await assertSource('one Undo restored the exact marker', beforeGap);
        await gapCaret(1);
        await choose(kind, from);
        await cancel(kind);
        await gapCaret(1);
        await key('Y', 'Control');
        await assertSource('one Redo restored the exact atom', expected);
        await rightCaret(rightAt);
        await key('Z', 'Control');
        await assertSource('the reverse history entry still owns the exact marker', beforeGap);
        await gapCaret(1);
        await key('Y', 'Control');
        await assertSource('repeat Redo restored the exact atom', expected);
        await rightCaret(rightAt);
        await save(expected, file);
        await closeFile(file);
        await open(file, heading);
        await assertSource('reopen read the exact saved bytes', expected);
      });
  }
  if (!fixture) {
    const preceding = `1. Previous list${eol}`;
    const first = source.slice(0, at) + preceding + `-${eol}- First remains${eol}- Last remains` +
      source.slice(at + prose.length);
    await scenario('a first empty item inserts before the surviving list', 'first', first, async () => {
      const start = at + preceding.length;
      const firstItem = `(${body(start)}).firstElementChild`;
      await focus(firstItem, 0);
      await key('Enter');
      await waitPage('the first empty item is hidden behind the live Gap', `${gap} === document.activeElement &&
        ${gap}.previousElementSibling === (${firstItem}) &&
        getComputedStyle(${firstItem}).visibility === 'hidden' && getSelection().focusNode === ${gap}`);
      await choose('Table', start);
      await insert('Table');
      await assertSource('first marker replaced without an empty prefix list',
        splice(`${preceding}${eol}${table}${eol}${eol}- First remains${eol}- Last remains`));
    });
    const tail = splice('- Tail remains');
    await scenario('a last empty item still exits to the ordinary boundary', 'tail', tail, async () => {
      await focus(item(0), 'Tail remains'.length);
      await key('Enter');
      await assertSource('tail marker authored', splice(`- Tail remains${eol}-`));
      await key('Enter');
      await assertSource('tail marker removed', tail);
      await gapCaret();
      await choose('Mermaid', null, false, false);
      await cancel('Mermaid');
      await gapCaret();
      assert.equal(await exact(), tail);
    });
  }
  const protectedText = fixture ? 'Nested observation' : 'Protected nested item';
  await scenario('Table and Mermaid refuse static nested list positions and multi-item selections', 'refusals',
    splice(`- Alpha${eol}- Beta`), async () => {
      for (const kind of ['Table', 'Mermaid']) {
        await page(`(() => {
          const nested = [...viewer.querySelectorAll('li li')].find(li => li.textContent.includes(${q(protectedText)}));
          if (!nested || nested.isContentEditable || !nested.firstChild) throw new Error('Expected a protected nested item');
          viewer.focus({ preventScroll: true });
          getSelection().collapse(nested.firstChild, 0);
          if (!nested.contains(getSelection().focusNode)) throw new Error('Missing static caret witness');
        })()`);
        await pointer(action(kind), { scroll: false });
        assert.equal(await page(closed), true);
        assert.match(await page(status), /This block is not editable/);
        await focus(item(0), 0);
        assert.equal(await page(`(() => {
          const a = ${item(0)}, b = ${item(1)}, selection = getSelection();
          selection.setBaseAndExtent(a.firstChild, 1, b.firstChild, 2);
          return !selection.isCollapsed && a.contains(selection.anchorNode) && b.contains(selection.focusNode);
        })()`), true);
        await pointer(action(kind), { scroll: false });
        assert.equal(await page(closed), true);
        assert.match(await page(status), /Place the caret in an editable paragraph or a blank gap/);
        assert.equal(await exact(), splice(`- Alpha${eol}- Beta`));
      }
    });
  return results;
};
