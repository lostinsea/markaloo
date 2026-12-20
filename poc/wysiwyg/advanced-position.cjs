'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

module.exports = async ({ evidence, win, page, open, waitPage, screenshot, pointer, save, frame, q }) => {
  const fixture = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  assert.ok(fixture, 'The pinned Windows stress fixture is required');
  const bytes = fs.readFileSync(fixture);
  assert.equal(bytes.length, 526366);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const file = path.join(evidence, 'advanced-position.md');
  fs.writeFileSync(file, bytes);
  for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
    fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset));
  }
  let source = bytes.toString();
  const advancedButton = '#wysiwyg-surface [data-action=advanced]';
  const choice = key => `#appMessageButtons [data-dialog-choice="${key}"]`;
  const settled = `!readingRenderCompletion && !document.getElementById('loadingScreen').classList.contains('active')`;
  const advanced = () => waitPage('Advanced is painted', `advancedSequence === fileOpenSequence && ${settled}`, 30000);
  const visual = () => waitPage('Visual is painted', `advancedSequence !== fileOpenSequence &&
    visualSurface?.owner === fileOpenSequence && ${settled}`, 30000);
  const paragraphProbe = marker => page(`window.advancedProbe = { kind: 'p', marker: ${q(marker)} }`);
  const measurements = () => page(`(() => {
    const scroller = getViewerScroller(), port = scroller.getBoundingClientRect();
    const probe = window.advancedProbe;
    const node = probe && [...viewer.querySelectorAll(probe.kind)].find(el => el.textContent.startsWith(probe.marker));
    const rect = node?.getBoundingClientRect();
    const pick = getSelection();
    const edge = Math.max(port.top, document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom);
    return { top: scroller.scrollTop, sourceTop: markdownEditor.scrollTop,
      start: markdownEditor.selectionStart, end: markdownEditor.selectionEnd,
      direction: markdownEditor.selectionDirection, text: pick.toString(),
      a: pick.anchorOffset, b: pick.focusOffset, focused: node?.contains(pick.focusNode),
      inset: rect?.top - port.top, usableInset: rect?.top - edge,
      visible: !!rect && rect.bottom > port.top && rect.top < port.bottom };
  })()`);

  async function setup(kind, marker, select = true) {
    await page(`(() => {
      viewer.querySelector('[data-advanced-probe]')?.removeAttribute('data-advanced-probe');
      const text = ${q(marker)};
      const target = [...viewer.querySelectorAll(${q(kind)})].find(el => el.textContent.startsWith(text));
      if (!target) throw new Error('Missing fixture block: ' + text);
      target.setAttribute('data-advanced-probe', '');
      window.advancedProbe = { kind: ${q(kind.startsWith('li') ? 'li' : kind)}, marker: text };
      const node = document.createTreeWalker(target, NodeFilter.SHOW_TEXT).nextNode();
      if (!node || !node.data.startsWith(text)) throw new Error('Missing leading text witness: ' + text);
      const scroller = getViewerScroller(), port = scroller.getBoundingClientRect();
      if (${select}) {
        if (!target.matches('td,th')) {
          target.closest('[contenteditable=true]').focus({ preventScroll: true });
          getSelection().setBaseAndExtent(node, 8, node, 4);
        }
      } else {
        viewer.focus({ preventScroll: true });
        getSelection().removeAllRanges();
      }
      scroller.scrollTop += target.getBoundingClientRect().top - port.top - ${select ? 150 : 64};
    })()`);
    if (kind === 'td' && select) {
      await page(`(() => {
        const node = viewer.querySelector('[data-advanced-probe]'), scroller = getViewerScroller();
        scroller.scrollTop += node.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 150;
        node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      })()`);
      await pointer('[data-advanced-probe]', { scroll: false });
      await page(`(() => {
        const cell = viewer.querySelector('[data-advanced-probe]'), n = cell.firstChild;
        if (document.activeElement !== cell) throw new Error('Pointer did not focus editable table input');
        getSelection().setBaseAndExtent(n, 8, n, 4);
        const scroller = getViewerScroller();
        scroller.scrollTop += cell.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 150;
      })()`);
    }
    await frame();
    const before = await measurements();
    assert.ok(before.visible && before.top > 1000, `${marker}: started deep in the document: ${q(before)}`);
    if (select) assert.deepEqual([before.a, before.b, before.focused], [8, 4, true]);
    return before;
  }

  function expected(marker, local = 4) {
    const at = source.indexOf(marker);
    assert.ok(at > 100000 && at === source.lastIndexOf(marker), `Unique source witness: ${marker}`);
    return source.slice(0, at + local).replace(/\r\n?/g, '\n').length;
  }

  async function roundTrip(label, kind, marker, { resize = false, select = true, capture = false } = {}) {
    let before = await setup(kind, marker, select);
    if (!select) {
      const { x, y } = await page(`(() => {
        const rect = getViewerScroller().getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + 300) };
      })()`);
      win.webContents.sendInputEvent({ type: 'mouseWheel', x, y, deltaY: -45, deltaX: 0, hasPreciseScrollingDeltas: true });
      await waitPage('native wheel moved the middle viewport', `getViewerScroller().scrollTop > ${before.top}`);
      await frame();
      before = await measurements();
    }
    await pointer(advancedButton, { scroll: false });
    await advanced();
    const raw = await measurements();
    if (select) assert.deepEqual([raw.start, raw.end, raw.direction],
      [expected(marker), expected(marker, 8), 'backward'], `${label}: exact Advanced selection`);
    else assert.deepEqual([raw.start, raw.end], [expected(marker, 0), expected(marker, 0)], `${label}: raw fallback anchor`);
    assert.ok(raw.top > 1000 && raw.sourceTop > 1000 && raw.visible, `${label}: both Advanced panes are positioned: ${q(raw)}`);
    if (capture) await screenshot(`advanced-position-${label}-raw.png`);
    if (resize) {
      const [width, height] = win.getSize();
      win.setSize(width - 150, height - 80);
      await frame();
    }
    await pointer('#exitEditBtn', { scroll: false });
    await visual();
    const after = await measurements();
    assert.ok(after.top > 1000 && after.visible && Math.abs(after.inset - before.inset) <= (resize ? 45 : 3),
      `${label}: Visual anchor restored: ${q({ before, raw, after })}`);
    if (select) assert.deepEqual([after.a, after.b, after.focused], [8, 4, true], `${label}: Visual selection restored`);
    else assert.ok(await page('!document.activeElement.isContentEditable'), 'No caret is invented on return');
    await waitPage('temporary scroll anchoring override is released', `!contentWrapper.hasAttribute('data-presentation-placement')`);
    await frame();
    const later = await measurements();
    assert.deepEqual([later.top, later.inset], [after.top, after.inset], `${label}: no follow-up scroll write: ${q(later)}`);
    console.log(`PASS ${label} ${q({ before, raw, after })}`);
    if (capture) await screenshot(`advanced-position-${label}-visual.png`);
  }

  await open(file, 'Markaloo Visual Stress Document');
  const paragraph = 'Passage 021, checkpoint 01:';
  await roundTrip('paragraph', 'p', paragraph, { capture: true });
  await roundTrip('heading-resize', 'h3', 'Beginning notes 022:', { resize: true });
  await roundTrip('list', 'li[contenteditable],li [contenteditable]', 'Bullet 010:');
  await roundTrip('table', 'td', 'Review row 074, field 01,', { capture: true });
  await roundTrip('no-caret', 'p', paragraph, { select: false });

  await setup('td', 'Review row 074, field 01,', false);
  const leadingRow = await page(`(() => {
    const scroller = getViewerScroller();
    const edge = () => Math.max(scroller.getBoundingClientRect().top,
      document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom);
    const table = viewer.querySelector('[data-advanced-probe]').closest('table');
    const target = viewer.querySelector('[data-advanced-probe]').parentElement;
    scroller.scrollTop += target.getBoundingClientRect().top - edge() + 5;
    const { top, bottom } = target.getBoundingClientRect();
    return { firstCell: target.cells[0].textContent, top, bottom, edge: edge(),
      previous: table.rows[target.rowIndex - 1].getBoundingClientRect().bottom };
  })()`);
  assert.ok(leadingRow.previous <= leadingRow.edge && leadingRow.top <= leadingRow.edge &&
    leadingRow.bottom > leadingRow.edge && leadingRow.firstCell.startsWith('Review row 074, field 01,'),
  `A deep table row leads the empty selection viewport: ${q(leadingRow)}`);
  const rowStart = source.lastIndexOf('\n', source.indexOf('Review row 074, field 01,')) + 1;
  assert.ok(rowStart > 100000, 'Prove the row fallback differs from the table start');
  const rawRowStart = source.slice(0, rowStart).replace(/\r\n?/g, '\n').length;
  await pointer(advancedButton, { scroll: false });
  await advanced();
  const rawTable = await measurements();
  assert.deepEqual([rawTable.start, rawTable.end], [rawRowStart, rawRowStart], 'No caret: Advanced starts at the visible table row');
  await pointer('#exitEditBtn', { scroll: false });
  await visual();
  assert.ok(await page('!document.activeElement.isContentEditable'), 'No caret is invented for the table');
  console.log('PASS no-caret table row fallback');

  await setup('p', paragraph);
  await pointer(advancedButton, { scroll: false });
  await win.webContents.insertText('EDIT');
  await advanced();
  source = source.replace('Passage 021', 'PassEDIT021');
  await save(source, file, () => page(`(() => { saveButton.click(); return [...pendingSaves.keys()][0]; })()`));
  const changedParagraph = 'PassEDIT021, checkpoint 01:';
  await paragraphProbe(changedParagraph);
  await pointer('#exitEditBtn', { scroll: false });
  await visual();
  const saved = await measurements();
  assert.ok(saved.top > 1000 && saved.visible, `Saved paragraph stays in view: ${q(saved)}`);
  assert.deepEqual([saved.a, saved.b, saved.focused], [8, 8, true], 'Save returns to the edited caret');
  console.log('PASS Advanced Save preserved the draft and deep Visual position');

  await setup('p', changedParagraph);
  await pointer(advancedButton, { scroll: false });
  await advanced();
  await win.webContents.insertText('DROP');
  await pointer('#exitEditBtn', { scroll: false });
  await visual();
  await paragraphProbe('PassDROP021, checkpoint 01:');
  const dirty = await measurements();
  assert.ok(dirty.top > 1000 && dirty.visible, `Dirty return still shows the edited paragraph: ${q(dirty)}`);
  await pointer('#wysiwyg-surface [data-action=done]', { scroll: false });
  await waitPage('dirty discard dialog', `document.querySelector(${q(choice('proceed'))})?.textContent === 'Discard and leave edit mode'`);
  await pointer(choice('cancel'), { scroll: false });
  await visual();
  assert.equal((await measurements()).top, dirty.top, 'Cancel leaves the Visual scroll unchanged');
  assert.ok((await page('window.CustomTabs.snapshotExactEditorContent()')).includes('PassDROP021'));
  await pointer('#wysiwyg-surface [data-action=done]', { scroll: false });
  await waitPage('discard reopens', `document.querySelector(${q(choice('proceed'))})?.textContent === 'Discard and leave edit mode'`);
  await pointer(choice('proceed'), { scroll: false });
  await waitPage('discarded exact checkpoint is painted', `!isEditMode && ${settled} &&
    viewer.textContent.includes(${q(changedParagraph)})`, 30000);
  await paragraphProbe(changedParagraph);
  const discarded = await measurements();
  assert.ok(discarded.top > 1000 && discarded.visible && Math.abs(discarded.usableInset - dirty.usableInset) <= 3,
    `Discard retains the Reading position: ${q({ dirty, discarded })}`);
  assert.deepEqual(fs.readFileSync(file), Buffer.from(source), 'Discard leaves the saved bytes unchanged');
  console.log('PASS Cancel and Discard keep deep position and respect exact draft ownership');

  await pointer('#openEditorBtn', { scroll: false });
  await visual();
  await setup('p', changedParagraph);
  await pointer(advancedButton, { scroll: false });
  await advanced();
  const beforeEdit = await measurements();
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
  win.webContents.sendInputEvent({ type: 'char', keyCode: ' ' });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
  await waitPage('native Space replaces the source selection', `markdownEditor.value.includes('Pass 021, checkpoint 01:')`);
  await win.webContents.insertText('DROP');
  await waitPage('dirty preview repainted', `${settled} && viewer.textContent.includes('Pass DROP021, checkpoint 01:')`, 30000);
  await waitPage('the dirty preview anchor settled', `!contentWrapper.hasAttribute('data-presentation-placement')`);
  await frame();
  await paragraphProbe('Pass DROP021, checkpoint 01:');
  const beforeDisk = await measurements();
  assert.ok(beforeDisk.visible && Math.abs(beforeDisk.inset - beforeEdit.inset) <= 3,
    `The dirty preview retains the original inset after repaint: ${q({ beforeEdit, beforeDisk })}`);
  const disk = source.replace('Beginning notes 008:', 'Beginning notes 008 (external):');
  assert.notEqual(disk, source);
  fs.writeFileSync(file, disk);
  await pointer('#saveButton', { scroll: false });
  await waitPage('native disk conflict', `document.querySelector(${q(choice('use-disk'))})?.textContent === 'Use disk version'`);
  await pointer(choice('use-disk'), { scroll: false });
  await waitPage('disk snapshot is adopted', `!hasUnsavedChanges && ${settled} &&
    window.CustomTabs.snapshotExactEditorContent() === ${q(disk)}`, 30000);
  await paragraphProbe(changedParagraph);
  const rawDisk = await measurements();
  const diskCaret = disk.slice(0, disk.indexOf(changedParagraph) + 8).replace(/\r\n?/g, '\n').length;
  assert.deepEqual([rawDisk.start, rawDisk.end], [diskCaret, diskCaret], 'Use disk transfers the exact surviving caret');
  assert.ok(rawDisk.sourceTop > 1000 && rawDisk.visible && Math.abs(rawDisk.inset - beforeDisk.inset) <= 3,
    `Use disk retains the Advanced preview position: ${q({ beforeDisk, rawDisk })}`);
  await pointer('#exitEditBtn', { scroll: false });
  await visual();
  const visualDisk = await measurements();
  assert.ok(visualDisk.top > 1000 && visualDisk.visible, `Use disk returns to a nearby Visual position: ${q(visualDisk)}`);
  assert.deepEqual([visualDisk.a, visualDisk.b, visualDisk.focused], [8, 8, true], 'Use disk returns to the exact Visual caret');
  assert.deepEqual(fs.readFileSync(file), Buffer.from(disk), 'Use disk did not write the abandoned draft');
  console.log('PASS Use disk preserves the deep location and external file bytes');
  console.log(`Evidence: ${evidence}`);
};
