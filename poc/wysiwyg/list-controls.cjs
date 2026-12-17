'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async function listControls({ win, evidence, action, open, page, frame, wait, waitPage,
  assertExact, pointer, click, shortcut, exact, save, screenshot, fixture }) {
  const heading = fixture ? 'Markaloo Visual Stress Document' : 'List controls';
  const first = fixture ? 'Duplicate row 001, field 01, review state pending' : 'One';
  const rangeSource = '<ol start="7"><li>First</li><li>One<br>Two</li><li>Three</li><li>Fourth</li></ol>';
  const cellSource = fixture ? first : rangeSource;
  const leadingBullet = '<ul><li>Keep</li></ul><ol><li>One</li></ol>';
  let original = `\uFEFF# ${heading}\r\n\r\n| A | B |\r\n| --- | --- |\r\n| ${cellSource} | ${leadingBullet} |\r\n`;
  const hash = data => createHash('sha256').update(data).digest('hex');
  let fixtureHash;
  if (fixture) {
    const bytes = fs.readFileSync(fixture);
    fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';
    assert.equal(bytes.length, 526366);
    assert.equal(hash(bytes), fixtureHash);
    original = bytes.toString('utf8');
    for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
      fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset), fs.constants.COPYFILE_EXCL);
    }
    const pristine = path.join(evidence, 'list-controls-pristine.md');
    fs.copyFileSync(fixture, pristine, fs.constants.COPYFILE_EXCL);
    await open(pristine, heading);
    await assertExact('opened the byte-pinned 526366-byte input before staging flat body cases', original);
    await page(`(() => {
      const li = [...viewer.querySelectorAll('li li')].find(item => item.querySelector('li') &&
        item.firstChild?.textContent.trim() === 'Nested observation');
      if (!li || li.closest('[contenteditable=true]')) throw new Error('Unproved nested list structure');
      const child = li.firstChild;
      const text = child.nodeType === Node.TEXT_NODE ? child : child.firstChild;
      if (text?.nodeType !== Node.TEXT_NODE) throw new Error('Unproved nested list text');
      li.scrollIntoView({block:'center', behavior:'instant'});
      if (child.isContentEditable) child.focus({preventScroll:true});
      getSelection().collapse(text, 3);
    })()`);
    await frame();
    if (!await page(`document.querySelector(${q(action('ordered'))}).disabled`)) await pointer(action('ordered'));
    await assertExact('a nested child and its protected list structure remain byte-exact', original);
  }
  const eol = original.match(/\r?\n/)[0], gap = eol + eol;
  const ordered = ['7. Alpha', '8. Beta', '9. Gamma', '10. Omega'].join(eol);
  const bullet = ['- Cedar', '- Birch', '- Pine', '- Willow'].join(eol);
  const emptyList = ['- Empty left', '-', '- Empty right'].join(eol);
  const staged = [ordered, '# Break between list cases', bullet, '# Empty marker case', emptyList, '# After list controls'].join(gap);
  const seam = original.indexOf(gap) + gap.length;
  assert.ok(seam > gap.length && original.includes(`| ${cellSource} |`));
  const seeded = original.slice(0, seam) + staged + gap + original.slice(seam);
  const withCell = (source, value, before = cellSource) => {
    const slot = `| ${before} |`;
    // The pinned fixture repeats the row in a second table; only the first table is selected.
    assert.equal(source.split(slot).length - 1, fixture && before.startsWith('Duplicate row ') ? 2 : 1);
    return source.replace(slot, `| ${value} |`);
  };
  const mainCell = row => `#viewer table:first-of-type tbody tr:nth-child(${row}) td:first-child`;
  const popupCell = row => `#tableCellGrid tbody tr:nth-child(${row}) [contenteditable=true]`;
  const popup = name => `[data-table-cell-format="${name}"]`;
  const ready = () => waitPage('the native Visual projection owns the exact draft',
    'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent() && !readingRenderCompletion');
  const pressState = (selector, pressed) => waitPage(`enabled ${selector} has aria-pressed=${pressed}`,
    `(() => { const el = document.querySelector(${q(selector)}); return !el.disabled && el.ariaPressed === ${q(String(pressed))}; })()`, 3500);
  const setRange = async (a, offset, b = a, end = offset) => {
    await page(`(() => {
      const point = (query, offset) => {
        const root = document.querySelector(query);
        const node = document.createTreeWalker(root, NodeFilter.SHOW_TEXT).nextNode();
        if (!node || node.length < offset) throw new Error('Unproved list endpoint: ' + query);
        return [node, offset];
      };
      const start = point(${q(a)},${offset}), end = point(${q(b)},${end});
      const element = start[0].parentElement;
      element.scrollIntoView({block:'center', behavior:'instant'});
      (element.closest('[contenteditable=true]') ?? viewer).focus({preventScroll:true});
      getSelection().setBaseAndExtent(...start, ...end);
    })()`);
    await frame();
  };
  const cellImage = async (target, name) => {
    await ready();
    const visible = `(() => {
      const cell = document.querySelector(${q(target)});
      if (!cell) return false;
      const rect = cell.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && [rect.top + 6, rect.bottom - 6].every(y =>
        cell.contains(document.elementFromPoint(rect.left + 12, y)));
    })()`;
    await page(`document.querySelector(${q(target)}).scrollIntoView({block:'center', inline:'nearest', behavior:'instant'})`);
    await frame();
    await waitPage('the photographed target cell is visible', visible, 3500);
    await screenshot(name);
  };
  const results = [];
  const scenario = async (name, source, task) => {
    await waitPage('safe reset outside the prior popup', '!tableCellDialog.open && !pendingSaves.size');
    const file = path.join(evidence, `list-controls-${results.length}.md`);
    fs.writeFileSync(file, source);
    await open(file, heading);
    await ready();
    assert.equal(await exact(), source);
    try {
      await task(file);
      console.log(`PASS ${name}`);
      results.push(true);
    } catch (error) {
      console.log(`FAIL ${name}  -> ${error.stack}`);
      results.push(false);
      if (await page('tableCellDialog.open')) await pointer('#tableCellCancel');
    }
    if (await page('hasUnsavedChanges')) {
      assert.equal(await page('currentFilePath'), file);
      await save(await exact(), file);
    }
    if (await page('isEditMode')) await click(action('done'));
    await waitPage('the disposable scenario can be safely retired', '!isEditMode && !hasUnsavedChanges && !pendingSaves.size');
    await pointer('.tab.active .tab-close');
    await waitPage('the disposable scenario tab retired', `currentFilePath!==${q(file)}`);
  };
  const readExact = (label, source) => wait(label, async () => await exact() === source, 4500);
  const restore = async (before, after) => {
    await pointer(action('undo'));
    await readExact('document Undo', before);
    await ready();
    await pointer(action('redo'));
    await readExact('document Redo', after);
    await ready();
  };
  const finish = async (file, expected) => {
    await save(expected, file);
    await click(action('done'));
    await waitPage('Edit closes', '!isEditMode');
    await pointer('.tab.active .tab-close');
    await waitPage('saved tab actually closes', `currentFilePath!==${q(file)} &&
      ![...document.querySelectorAll('.tab')].some(tab=>tab.title===${q(file)})`);
    await open(file, heading);
    await ready();
    assert.equal(await exact(), expected);
  };
  const left = '- C02 left A\r\n- C02 left B';
  const right = '3. C02 right A\n4. C02 right B';
  const mixed = original.slice(0, seam) + left + '\r\n\n' + right + gap + original.slice(seam);
  await scenario('body list conversion preserves mixed line endings through Save and reopen', mixed, async file => {
    const before = fs.readFileSync(file);
    const start = Buffer.byteLength(original.slice(0, seam));
    const second = start + left.indexOf('- C02 left B');
    const end = start + left.length;
    const edits = [
      [start, start + 1, '1.'],
      [second, second + 1, '2.'],
      [end + 2, end + 3, ''],
    ];
    const preserved = [];
    let offset = 0, savedOffset = 0;
    const chunks = [];
    for (const [from, to, insert] of [...edits, [before.length, before.length, '']]) {
      const exact = before.subarray(offset, from);
      preserved.push({ before: [offset, from], saved: [savedOffset, savedOffset + exact.length] });
      chunks.push(exact, Buffer.from(insert));
      offset = to;
      savedOffset += exact.length + insert.length;
    }
    const expected = Buffer.concat(chunks).toString('utf8');
    const bulletA = '#viewer ul > li:nth-child(1)[contenteditable=true]';
    const bulletB = '#viewer ul > li:nth-child(2)[contenteditable=true]';
    const orderedA = '#viewer ol > li:nth-child(1)[contenteditable=true]';
    const orderedB = '#viewer ol > li:nth-child(2)[contenteditable=true]';
    const range = `getSelection().anchorNode?.textContent === 'C02 left B' &&
      getSelection().focusNode?.textContent === 'C02 left A'`;
    const orderedDOM = `(() => {
      const first = document.querySelector(${q(orderedA)});
      return first?.textContent === 'C02 left A' && first.parentElement.start === 1 &&
        JSON.stringify([...first.parentElement.children].map(li => [li.textContent, li.isContentEditable])) ===
        JSON.stringify([['C02 left A',true],['C02 left B',true],['C02 right A',true],['C02 right B',true]]);
    })()`;
    await setRange(bulletB, 3, bulletA, 2);
    await waitPage('the backward range covers only the mixed case left list', range);
    await pressState(action('bullet'), true);
    await pointer(action('ordered'));
    await readExact('mixed conversion preserves the right LF and every byte outside the marker/seam edits', expected);
    await ready();
    await waitPage('mixed conversion retains the target range and projected ordered siblings', `${range} && ${orderedDOM}`);
    if (fixture) await screenshot('c02-mixed-ordered.png');
    await restore(mixed, expected);
    await finish(file, expected);
    await waitPage('saved mixed list reopened as four writable ordered items', orderedDOM);
    const saved = fs.readFileSync(file);
    assert.deepEqual(saved, Buffer.concat(chunks));
    for (const entry of preserved) {
      assert.deepEqual(saved.subarray(...entry.saved), before.subarray(...entry.before));
    }
    if (fixture) {
      await setRange(orderedA, 2);
      await screenshot('c02-mixed-reopened.png');
      fs.writeFileSync(path.join(evidence, 'c02-mixed-byte-report.json'), JSON.stringify({
        fixture: { bytes: Buffer.byteLength(original), sha256: fixtureHash },
        before: { bytes: before.length, sha256: hash(before) },
        saved: { bytes: saved.length, sha256: hash(saved) },
        edits, preserved,
      }, null, 2));
    }
    await setRange(orderedA, 2);
    await pressState(action('ordered'), true);
    await pointer(action('ordered'));
    const plain = expected.replace('1. C02 left A\r\n', 'C02 left A\r\n\r\n');
    await readExact('remove the left marker without normalizing the remaining list', plain);
    await ready();
    await waitPage('the left item became a paragraph and the ordered remainder starts at two', `(() => {
      const p = getSelection().anchorNode?.parentElement;
      return p?.tagName === 'P' && p.textContent === 'C02 left A' &&
        p.nextElementSibling?.start === 2;
    })()`);
    if (fixture) await screenshot('c02-mixed-plain.png');
    await restore(expected, plain);
    await pointer(action('undo'));
    await readExact('return to the reopened numbered document', expected);
    await ready();
    await setRange(orderedA, 2, orderedB, 3);
    await pointer(action('bullet'));
    const bullets = original.slice(0, seam) + left + '\r\n\r\n' + right + gap + original.slice(seam);
    await readExact('switch the left range back to bullets and keep the right list exact', bullets);
    await ready();
    await waitPage('the left bulleted range is separate from the surviving ordered neighbors',
      `document.querySelector(${q(bulletA)})?.textContent === 'C02 left A' &&
       document.querySelector(${q(bulletB)})?.textContent === 'C02 left B' &&
       [...viewer.querySelectorAll('ol')].some(list => list.start === 3 && list.firstElementChild.textContent === 'C02 right A')`);
    if (fixture) await screenshot('c02-mixed-bullets.png');
    await restore(expected, bullets);
    await pointer(action('undo'));
    await readExact('leave the saved document clean', expected);
    await waitPage('the saved document has no pending change', '!hasUnsavedChanges && !pendingSaves.size');
  });

  await scenario('body list buttons isolate a run and keep surviving ordinals', seeded, async file => {
    await setRange('#viewer ol[start="7"] > li:nth-child(2)[contenteditable=true]', 2);
    await pressState(action('ordered'), true);
    await pointer(action('ordered'));
    const plain = seeded.replace(ordered, ['7. Alpha', 'Beta', '9. Gamma' + eol + '10. Omega'].join(gap));
    await readExact('ordered middle item is plain', plain);
    await ready();
    await waitPage('caret in plain Beta and surviving ordered list starts at 9', `getSelection().isCollapsed &&
      getSelection().anchorNode?.textContent === 'Beta' && getSelection().anchorOffset === 2 &&
      [...viewer.querySelectorAll('ol')].some(list => list.start === 9 && list.firstElementChild.textContent === 'Gamma')`);
    if (fixture) await screenshot('list-controls-main-body-plain.png');
    await restore(seeded, plain);
    const from = '#viewer ul:nth-of-type(1) > li:nth-child(2)[contenteditable=true]';
    const to = '#viewer ul:nth-of-type(1) > li:nth-child(3)[contenteditable=true]';
    await setRange(to, 3, from, 1);
    await waitPage('backward range covers the staged list', `getSelection().anchorNode?.textContent === 'Pine' &&
      getSelection().focusNode?.textContent === 'Birch'`);
    await pressState(action('bullet'), true);
    await pointer(action('ordered'));
    const converted = plain.replace(bullet, ['- Cedar', '1. Birch' + eol + '2. Pine', '- Willow'].join(gap));
    await readExact('adjacent backward selection converts only Birch and Pine', converted);
    await ready();
    await waitPage('body backward selection survives conversion', `getSelection().anchorNode?.textContent === 'Pine' &&
      getSelection().anchorOffset === 3 && getSelection().focusNode?.textContent === 'Birch' && getSelection().focusOffset === 1`);
    await pressState(action('ordered'), true);
    if (fixture) await screenshot('list-controls-main-body-converted.png');
    await pointer(action('bullet'));
    await readExact('switching back rejoins the original bullets without Undo', plain);
    await ready();
    await waitPage('body backward selection survives joining', `getSelection().anchorNode?.textContent === 'Pine' &&
      getSelection().anchorOffset === 3 && getSelection().focusNode?.textContent === 'Birch' && getSelection().focusOffset === 1`);
    await restore(converted, plain);
    await page(`(() => {
      const entry = [...viewer.querySelectorAll('li[contenteditable=true]')].find(li =>
        !li.textContent && li.previousElementSibling?.textContent === 'Empty left');
      if (!entry || entry.nextElementSibling?.textContent !== 'Empty right') throw new Error('Empty list setup failed');
      entry.scrollIntoView({block:'center', behavior:'instant'});
      entry.focus(); getSelection().collapse(entry, 0);
    })()`);
    await frame();
    const beforeGap = await page(`({
      dirty: hasUnsavedChanges, undo: document.querySelector(${q(action('undo'))}).disabled,
      redo: document.querySelector(${q(action('redo'))}).disabled
    })`);
    await pressState(action('bullet'), true);
    await pointer(action('bullet'));
    await waitPage('empty middle marker enters Gap', 'document.activeElement?.matches(".wysiwyg-gap")');
    assert.equal(await exact(), plain);
    assert.deepEqual(await page(`({
      dirty: hasUnsavedChanges, undo: document.querySelector(${q(action('undo'))}).disabled,
      redo: document.querySelector(${q(action('redo'))}).disabled
    })`), beforeGap);
    if (fixture) await finish(file, plain);
  });

  const context = async mainTarget => {
    const point = await page(`(() => {
      const cell = document.querySelector(${q(mainTarget)});
      cell.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});
      const rect = cell.getBoundingClientRect();
      const x = Math.round(rect.left + 12), y = Math.round(rect.top + 10);
      if (!cell.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable table cell');
      return {x, y};
    })()`);
    win.focus();
    win.webContents.sendInputEvent({ ...point, type:'mouseDown', button:'left', clickCount:1 });
    win.webContents.sendInputEvent({ ...point, type:'mouseUp', button:'left', clickCount:1 });
    await frame();
    await waitPage('Edit Table is enabled at the selected cell', `(() => {
      const button = document.querySelector(${q(action('Table'))});
      return !button.disabled && button.ariaLabel === 'Edit Table';
    })()`, 3500);
    await pointer(action('Table'), {scroll:false});
    try {
      await waitPage('real owned popup draft', 'tableCellDialog.matches(":modal") && tableCellSession?.selection.visual && tableCellSession.selection.isCurrent()', 3000);
    } catch (error) {
      throw new Error(await page(`JSON.stringify({error:tableCellError.textContent, open:tableCellDialog.open,
        selection:tableCellSession?.selection.visual, current:tableCellSession?.selection.isCurrent(), toast:notificationMessage.textContent,
        status:document.querySelector('#wysiwyg-surface [role="status"]')?.textContent})`), {cause:error});
    }
  };
  const rangeFixture = fixture ? withCell(original, rangeSource, first.replace('001', '002')) : original;
  for (const [inPopup, hasRange] of (fixture ? [[false, false], [true, false], [false, true], [true, true]] :
    [[false, true], [true, true]])) {
    const surface = inPopup ? 'popup' : 'main Visual cell';
    const row = fixture && hasRange ? 2 : 1;
    const mainTarget = mainCell(row);
    const initial = hasRange ? rangeFixture : original;
    const before = hasRange ? rangeSource : cellSource;
    const name = fixture && hasRange ? 'list buttons commit a backward range in the second row' :
      'list buttons switch and remove the selected item';
    await scenario(`${surface} ${name}`, initial, async file => {
      if (inPopup) await context(mainTarget);
      const target = inPopup ? popupCell(row) : mainTarget;
      const buttons = inPopup ? [popup('bullet'), popup('number')] : [action('bullet'), action('ordered')];
      const draft = () => inPopup ? page(`tableCellInputs.get(document.querySelector(${q(target)})).engine.readSource()`) : exact();
      const read = value => inPopup ? value : withCell(initial, value, before);
      const geometry = () => page(`Array.from(document.querySelector(${q(mainTarget)}).closest('table').rows,
        row => row.cells.length)`);
      const mainGeometry = await geometry();
      const expect = async (label, value) => {
        try { await wait(label, async () => await draft() === read(value), 4500); }
        catch (error) {
          const detail = await page(`JSON.stringify({error:tableCellError.textContent, toast:notificationMessage.textContent,
            html:document.querySelector(${q(target)})?.innerHTML, focused:document.activeElement?.outerHTML.slice(0,200),
            selection:[getSelection().anchorNode?.textContent,getSelection().anchorOffset,getSelection().focusOffset]})`);
          throw new Error(label + ': ' + detail, { cause: error });
        }
      };
      const commit = async (value, undoValue = before) => {
        const expected = withCell(initial, value, before);
        if (inPopup) {
          assert.equal(await exact(), initial, 'popup transforms are draft-only before Update');
          assert.deepEqual(fs.readFileSync(file), Buffer.from(initial));
          await pointer('#tableCellUpdate');
          await readExact('Update settles the exact cell edit', expected);
          await ready();
          assert.deepEqual(await geometry(), mainGeometry);
          assert.deepEqual(fs.readFileSync(file), Buffer.from(initial), 'Update does not Save');
        }
        await restore(withCell(initial, undoValue, before), expected);
        await finish(file, expected);
        assert.deepEqual(await geometry(), mainGeometry);
      };
      if (hasRange) {
        await setRange(`${target} li:nth-child(3)`, 3, `${target} li:nth-child(2)`, 1);
        await pressState(buttons[1], true);
        await pointer(buttons[0]);
        const converted = '<ol start="7"><li>First</li></ol><ul><li>One<br>Two</li><li>Three</li></ul><ol start="10"><li>Fourth</li></ol>';
        await expect('backward middle range converts without restarting its suffix', converted);
        await waitPage('backward cell selection is preserved across BR', `getSelection().anchorNode?.textContent === 'Three' &&
          getSelection().anchorOffset === 3 && getSelection().focusNode?.textContent === 'One' && getSelection().focusOffset === 1`);
        await pressState(buttons[0], true);
        if (fixture) await cellImage(target, `list-controls-${inPopup ? 'popup' : 'main-cell'}-range.png`);
        await pointer(buttons[1]);
        const numberedAgain = '<ol start="7"><li>First</li></ol><ol start="8"><li>One<br>Two</li><li>Three</li></ol><ol start="10"><li>Fourth</li></ol>';
        await expect('direct switch back restores the original numbers 8 and 9', numberedAgain);
        await waitPage('backward range survives switching back', `getSelection().anchorNode?.textContent === 'Three' &&
          getSelection().anchorOffset === 3 && getSelection().focusNode?.textContent === 'One' && getSelection().focusOffset === 1`);
        await pointer(buttons[0]);
        await expect('direct switch to bullets again', converted);
        await pointer(buttons[0]);
        const plain = '<ol start="7"><li>First</li></ol>One<br>Two<br>Three<ol start="10"><li>Fourth</li></ol>';
        await expect('same-type middle range unwraps with line breaks', plain);
        await setRange(`${target} ol:first-of-type li`, 2, `${target} ol:last-of-type li`, 2);
        await pointer(buttons[0]);
        await waitPage('cross-list refusal is visible', inPopup ? '!!tableCellError.textContent' :
          `!!document.querySelector('#wysiwyg-surface [role="status"]').textContent`);
        assert.equal(await draft(), read(plain));
        if (inPopup) {
          await shortcut('Z', 'ctrl');
          await expect('native Undo restores the converted range', converted);
          await shortcut('Y', 'ctrl');
          await expect('native Redo restores the unwrapped range', plain);
        } else {
          await restore(withCell(initial, converted, before), withCell(initial, plain, before));
          await pointer(action('undo'));
          await readExact('undo range unwrap before committing', withCell(initial, converted, before));
          await ready();
        }
        if (inPopup) await commit(plain);
        else await commit(converted, numberedAgain);
        await waitPage('the reopened target retains the suffix ordinal',
          `document.querySelector(${q(`${mainTarget} ol[start="10"] > li`)})?.textContent === 'Fourth'`);
        if (!fixture && !inPopup) {
          const beforeBoundary = await exact();
          await setRange('#viewer table:first-of-type tbody tr:first-child td:nth-child(2) ul > li', 2);
          await pressState(buttons[0], true);
          await pointer(buttons[1]);
          const positive = '<ol><li>Keep</li></ol><ol><li>One</li></ol>';
          await readExact('conversion before an independent list starting at one still succeeds',
            withCell(beforeBoundary, positive, leadingBullet));
          await pointer(action('undo'));
          await readExact('Undo restores the untouched neighboring cell', beforeBoundary);
        }
        return;
      }
      await setRange(target, 0, target, first.length);
      await pointer(buttons[0]);
      const bulleted = `<ul><li>${first}</li></ul>`, numbered = `<ol><li>${first}</li></ol>`;
      await expect('plain cell becomes bullet', bulleted);
      await setRange(`${target} ul > li`, 3);
      await pressState(buttons[0], true);
      await pointer(buttons[1]);
      await expect('bullet becomes numbered', numbered);
      await pressState(buttons[1], true);
      assert.equal(await page('getSelection().anchorOffset'), 3);
      await cellImage(target, `list-controls-${inPopup ? 'popup' : 'main-cell'}-ordered.png`);
      await pointer(buttons[0]);
      await expect('numbered becomes bullet', bulleted);
      await pressState(buttons[0], true);
      await pointer(buttons[0]);
      await expect('active bullet removes its marker', first);
      assert.equal(await page('getSelection().anchorOffset'), 3);
      const undo = inPopup ? () => shortcut('Z', 'ctrl') : () => pointer(action('undo'));
      const redo = inPopup ? () => shortcut('Y', 'ctrl') : () => pointer(action('redo'));
      await undo();
      await expect('Undo restores bullet', bulleted);
      await redo();
      await expect('Redo restores plain text', first);
      await setRange(target, 0, target, first.length);
      await pointer(buttons[1]);
      await expect('plain cell becomes numbered', numbered);
      await pointer(buttons[1]);
      await expect('active numbered removes its marker', first);
      await cellImage(target, `list-controls-${inPopup ? 'popup' : 'main-cell'}-plain.png`);
      await setRange(target, 0, target, first.length);
      await pointer(buttons[0]);
      await expect('re-apply a list for Save/reopen', bulleted);
      await pointer(buttons[0]);
      await expect('restore the cell before the partial-range journey', first);
      const word = 'review state';
      const start = first.indexOf(word);
      assert.ok(start > 0);
      await setRange(target, start + word.length, target, start);
      await pointer(buttons[0]);
      const partial = first.replace(word, `<ul><li>${word}</li></ul>`);
      await expect('wrap only the backward selection in the first duplicate table', partial);
      await waitPage('the new list owns the entire backward range', `getSelection().toString() === ${q(word)} &&
        getSelection().anchorNode?.parentElement.closest('li')?.textContent === ${q(word)} &&
        getSelection().anchorOffset === ${word.length} && getSelection().focusOffset === 0`);
      const markerInside = cell => page(`(() => {
        const root = document.querySelector(${q(cell)});
        const item = root.querySelector('ul > li'), list = item.parentElement;
        const border = root.closest('td').getBoundingClientRect();
        const left = list.getBoundingClientRect().left;
        const text = item.getBoundingClientRect();
        return border.left <= left && left < text.left && text.right <= border.right + 1 &&
          getComputedStyle(item).listStyleType === 'disc' && getComputedStyle(item).listStylePosition === 'outside';
      })()`);
      assert.equal(await markerInside(target), true, 'the bullet has a gutter within the target cell border');
      await cellImage(target, `list-controls-${inPopup ? 'popup' : 'main-cell'}-partial.png`);
      await commit(partial);
      assert.equal(await page(`document.querySelector(${q(`${mainTarget} ul > li`)})?.textContent`), word);
      assert.equal(await markerInside(mainTarget), true);
      const saved = fs.readFileSync(file);
      const at = Buffer.byteLength(initial.slice(0, initial.indexOf(`| ${first} |`) + 2 + start));
      const insert = Buffer.from(`<ul><li>${word}</li></ul>`);
      const prior = Buffer.from(initial);
      assert.deepEqual(saved, Buffer.concat([prior.subarray(0, at), insert, prior.subarray(at + word.length)]));
      fs.writeFileSync(path.join(evidence, `cell-list-${inPopup ? 'popup' : 'main'}-bytes.json`), JSON.stringify({
        offset: at, removed: word, inserted: insert.toString(),
        before: { bytes: prior.length, sha256: hash(prior) },
        after: { bytes: saved.length, sha256: hash(saved) },
      }, null, 2));
      if (inPopup) {
        await cellImage(mainTarget, 'list-controls-main-after-popup-save.png');
        await context(mainTarget);
        assert.equal(await draft(), partial);
        await cellImage(target, 'list-controls-popup-reopened.png');
        await pointer('#tableCellCancel');
      }
    });
  }
  if (!fixture) for (const inPopup of [false, true]) {
    const surface = inPopup ? 'popup' : 'main Visual cell';
    const bulletButton = inPopup ? popup('bullet') : action('bullet');
    const numberButton = inPopup ? popup('number') : action('ordered');
    const plain = 'Lead `code` Head first<br>second Tail [link](#list-controls)';
    const bulleted = plain.replace('first<br>second', '<ul><li>first</li><li>second</li></ul>');
    const numbered = bulleted.replace('<ul>', '<ol>').replace('</ul>', '</ol>');
    const source = `# ${heading}\r\n\r\n| A | B | C |\r\n| --- | --- | --- |\r\n| ${plain} | Keep \\| cell | |\r\n` +
      '\r\n- Outer\r\n  - Nested\r\n';
    const inside = (cell, selector) => inPopup ? `#tableCellGrid tbody tr:first-child td:nth-of-type(${cell}) [data-table-cell]${selector}` :
      `#viewer table tbody tr:first-child td:nth-child(${cell})${selector}`;
    const firstCell = inside(1, '');
    const sourceWith = value => source.replace(plain, value);
    const draft = () => inPopup ? page(`tableCellInputs.get(document.querySelector(${q(firstCell)})).engine.readSource()`) : exact();
    const expect = (label, value) => wait(label, async () => await draft() === (inPopup ? value : sourceWith(value)), 3500);
    const mount = async () => {
      if (inPopup) await context(mainCell(1));
      await page(`document.querySelector(${q(firstCell)}).scrollIntoView({block:'center', behavior:'instant'})`);
    };
    const selectLines = async () => {
      await page(`(() => {
        const cell = document.querySelector(${q(firstCell)});
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        let first, second;
        for (let node; (node = walker.nextNode());) {
          if (node.data.includes('first')) first = node;
          if (node.data.includes('second')) second = node;
        }
        if (!first || !second || first === second || cell.querySelectorAll('br').length !== 1 ||
            cell.querySelector('code')?.textContent !== 'code' || cell.querySelector('a')?.textContent !== 'link') {
          throw new Error('Unproved rich multi-line cell');
        }
        if (${inPopup}) cell.focus({preventScroll:true});
        getSelection().setBaseAndExtent(second, second.data.indexOf('second') + 6,
          first, first.data.indexOf('first'));
      })()`);
      await frame();
      assert.equal(await page('getSelection().toString()'), 'first\nsecond');
    };
    await scenario(`${surface} list markers leave adjacent inline text and authored breaks exact`, source, async file => {
      await mount();
      await selectLines();
      await pressState(bulletButton, false);
      await pointer(bulletButton);
      await expect('the middle two lines become list items without changing the code or link', bulleted);
      await waitPage('the backward selection is bounded by the new list items', `(() => {
        const {anchorNode, anchorOffset, focusNode, focusOffset} = getSelection();
        return anchorNode?.parentElement.closest('li')?.textContent === 'second' && anchorOffset === 6 &&
          focusNode?.parentElement.closest('li')?.textContent === 'first' && focusOffset === 0;
      })()`);
      await pointer(numberButton);
      await expect('only the middle items become numbered', numbered);
      await pointer(numberButton);
      await expect('unwrapping adds no line breaks at the ends of the selection', plain);
      assert.equal(await page('getSelection().toString()'), 'first\nsecond');
      if (inPopup) {
        await shortcut('Z', 'ctrl');
        await expect('native Undo restores numbered items', numbered);
        await shortcut('Y', 'ctrl');
        await expect('native Redo restores plain lines', plain);
        await shortcut('Z', 'ctrl');
        await expect('Cancel has a changed draft to discard', numbered);
        await pointer('#tableCellCancel');
        await waitPage('Cancel retires the popup', '!tableCellDialog.open');
        assert.equal(await exact(), source);
        assert.deepEqual(fs.readFileSync(file), Buffer.from(source));
        await mount();
        await selectLines();
        await pointer(numberButton);
        await expect('reopened popup holds the new numbered draft', numbered);
        assert.equal(await exact(), source);
        await pointer('#tableCellUpdate');
        await readExact('Update publishes only the selected list to the main source', sourceWith(numbered));
        await ready();
        assert.deepEqual(fs.readFileSync(file), Buffer.from(source));
        await restore(source, sourceWith(numbered));
      } else {
        await restore(sourceWith(numbered), source);
        await pointer(action('undo'));
        await readExact('Undo returns to the numbered version for Save', sourceWith(numbered));
        await ready();
      }
      await finish(file, sourceWith(numbered));
      await waitPage('saved rich cell restores code, link and both numbered items', `(() => {
        const cell = document.querySelector(${q(mainCell(1))});
        const nodes = [...cell.querySelectorAll('code,ol > li,a')];
        return JSON.stringify(nodes.map(node => node.textContent)) === '["code","first","second","link"]' &&
          nodes.at(-1).getAttribute('href') === '#list-controls';
      })()`);
    });
    for (const [kind, joined, spelling, visible] of [
      ['autolink', 'www.<ul><li>example</li></ul>.com', 'www.&#101;xample.com', 'www.example.com'],
      ['link', 'See [word](<ul><li>#url)</li></ul>', 'See [word](#url&#41;', 'See [word](#url)'],
    ]) {
      await scenario(`${surface} list removal keeps authored ${kind} text plain`, sourceWith(joined), async () => {
        await mount();
        await setRange(`${firstCell} ul > li`, 3);
        await pressState(bulletButton, true);
        await pointer(bulletButton);
        await expect('the authored plain fragments join without a link or extra breaks', spelling);
        assert.equal(await page(`(() => {
          const cell = document.querySelector(${q(firstCell)});
          return cell.textContent === ${q(visible)} && !cell.querySelector('ul,a,br') &&
            getSelection().isCollapsed && cell.contains(getSelection().anchorNode);
        })()`), true);
        if (inPopup) {
          await pointer('#tableCellCancel');
          await waitPage('Cancel retires the edited seam draft', '!tableCellDialog.open');
          assert.equal(await exact(), sourceWith(joined));
        }
      });
    }
    for (const [kind, prefix, body, suffix, literal, links, naiveLinks] of [
      ['interior parenthesis', 'See [word](', '#url) later', '', '#url&#41; later', [], ['#url']],
      ['brackets in the would-be destination', 'See [word](', '#url[where]) later', '',
        '#url[where]&#41; later', [], ['#url%5Bwhere%5D']],
      ['balanced inner parentheses', 'See [word](', '#url(nested)) later (note)', '',
        '#url(nested&#41;&#41; later (note)', [], ['#url(nested)']],
      ['consecutive link closers', 'See [word](', '#url)) later', '',
        '#url&#41;&#41; later', [], ['#url']],
      ['link title followed by plain punctuation', 'See [word](', '#url "title")) later', '',
        '#url "title"&#41;) later', [], ['#url']],
      ['link closer inside a span', 'See [word](', '#url<span>inside) later</span>', '',
        '#url<span>inside&#41; later</span>', [], ['#url%3Cspan%3Einside']],
      ['link closer inside subscript', 'See [word](', '#url<sub>inside) later</sub>', '',
        '#url<sub>inside&#41; later</sub>', [], ['#url%3Csub%3Einside']],
      ['link and autolink at opposite seams', 'See [word](', '#url) later www', '.example.com',
        '#url&#41; later ww&#119;', [], ['#url', 'http://www.example.com']],
      ['interior parenthesis with authored link', 'See [word](', '#url) later [real](/keep)', '',
        '#url&#41; later [real](/keep)', ['/keep'], ['#url', '/keep']],
      ['authored link followed by list', 'See [real](/keep) ', 'plain (note) [text]', '',
        'plain (note) [text]', ['/keep'], ['/keep']],
      ['plain list', '', 'plain (note) [text]', '', 'plain (note) [text]', [], []],
    ]) {
      const authored = `${prefix}<ul><li>${body}</li></ul>${suffix}`;
      const converted = `${prefix}<ol><li>${body}</li></ol>${suffix}`;
      const unwrapped = prefix + literal + suffix;
      const parse = markdown => page(`(() => {
        const template = document.createElement('template');
        template.innerHTML = marked.parseInline(${q(markdown)});
        const root = template.content;
        return {text: root.textContent, items: root.querySelectorAll('li').length,
          links: [...root.querySelectorAll('a')].map(a => a.getAttribute('href'))};
      })()`);
      const format = async (button, from, to) => {
        const status = () => page(inPopup ? 'tableCellError.textContent' :
          `document.querySelector('#wysiwyg-surface [role="status"]').textContent`);
        const before = inPopup ? from : sourceWith(from);
        const expected = inPopup ? to : sourceWith(to);
        assert.equal(await draft(), before);
        const previousStatus = await status();
        await pointer(button);
        await wait('the cell transaction publishes its exact result', async () => {
          const current = await draft();
          if (current !== before) {
            assert.equal(current, expected);
            return true;
          }
          const message = await status();
          assert.ok(!message || message === previousStatus, `The cell transaction was refused: ${message}`);
          return false;
        }, 3500);
      };
      await scenario(`${surface} unwraps ${kind} without changing authored inline content`, sourceWith(authored), async file => {
        const before = await parse(authored);
        assert.equal(before.items, 1, 'Marked must expose the authored list before formatting');
        assert.deepEqual(before.links, links);
        assert.deepEqual((await parse(prefix + body + suffix)).links, naiveLinks);
        assert.deepEqual(await parse(unwrapped), { text: before.text, items: 0, links });
        await mount();
        await setRange(`${firstCell} ul > li`, 2);
        await pressState(bulletButton, true);
        await format(numberButton, authored, converted);
        await pressState(numberButton, true);
        await format(numberButton, converted, unwrapped);
        assert.deepEqual(await page(`(() => {
          const cell = document.querySelector(${q(firstCell)});
          return {text: cell.textContent, items: cell.querySelectorAll('li,br').length,
            links: [...cell.querySelectorAll('a')].map(a => a.getAttribute('href'))};
        })()`), { text: before.text, items: 0, links });
        if (inPopup) {
          if (kind === 'interior parenthesis') {
            await cellImage(firstCell, 'list-controls-popup-draft-escaped-seam.png');
          }
          await shortcut('Z', 'ctrl');
          await expect('popup Undo restores the converted item', converted);
          await shortcut('Y', 'ctrl');
          await expect('popup Redo restores the exact unwrapped spelling', unwrapped);
          assert.equal(await exact(), sourceWith(authored));
          await pointer('#tableCellUpdate');
          await readExact('Update settles only the exact cell edit', sourceWith(unwrapped));
          await ready();
          assert.deepEqual(fs.readFileSync(file), Buffer.from(sourceWith(authored)), 'Update does not Save');
        }
        await restore(sourceWith(inPopup ? authored : converted), sourceWith(unwrapped));
        if (kind === 'interior parenthesis') {
          await cellImage(mainCell(1), `list-controls-${inPopup ? 'popup' : 'main'}-escaped-seam.png`);
          await finish(file, sourceWith(unwrapped));
          assert.deepEqual(fs.readFileSync(file), Buffer.from(sourceWith(unwrapped)));
        }
      });
    }
    await scenario(`${surface} list buttons refuse empty, cross-cell and structural selections`, source, async () => {
      await mount();
      const disabled = () => page(`document.querySelector(${q(bulletButton)}).disabled &&
        document.querySelector(${q(numberButton)}).disabled`);
      await page(`(() => {
        const cell = document.querySelector(${q(inside(3, ''))});
        if (cell.textContent) throw new Error('Unproved empty cell');
        if (${inPopup}) cell.focus();
        getSelection().collapse(cell, 0);
      })()`);
      await frame();
      assert.equal(await disabled(), true);
      await page(`(() => {
        const cell = document.querySelector(${q(firstCell)});
        const next = document.querySelector(${q(inside(2, ''))});
        getSelection().setBaseAndExtent(cell, 0, next, next.childNodes.length);
      })()`);
      await frame();
      assert.equal(await disabled(), true);
      await page(`(() => {
        const row = document.querySelector(${q(firstCell)}).closest('tr');
        getSelection().setBaseAndExtent(row, ${inPopup ? 1 : 0}, row, row.cells.length);
      })()`);
      await frame();
      assert.equal(await disabled(), true);
      if (inPopup) {
        assert.equal(await draft(), plain);
        await pointer('#tableCellCancel');
      } else {
        await selectLines();
        await waitPage('Heading stays unavailable in the selected cell', `document.querySelector(${q(action('style'))}).disabled`);
      }
      assert.equal(await exact(), source);
      assert.equal(await page('hasUnsavedChanges'), false);
    });
  }
  if (fixture) assert.equal(hash(fs.readFileSync(fixture)), fixtureHash);
  return results;
};
