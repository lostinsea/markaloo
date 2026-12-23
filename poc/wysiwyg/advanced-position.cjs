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
  const results = [];
  function report(name, passed = true) {
    results.push(passed);
    console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  }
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
  const rawTopLine = () => page(`(() => {
    const rect = markdownEditor.getBoundingClientRect(), style = getComputedStyle(markdownEditor);
    const x = rect.left + markdownEditor.clientLeft + parseFloat(style.paddingLeft) + 1;
    const y = rect.top + markdownEditor.clientTop + Math.max(parseFloat(style.paddingTop), 2) + 1;
    const line = editorScroll.sourceLineAt(x, y, { live: true });
    return line && { ...line, text: markdownEditor.value.slice(line.start, Math.min(line.end, line.start + 120)) };
  })()`);
  const isExact = () => page(`window.CustomTabs.snapshotExactEditorContent() === ${q(source)}`);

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

  async function roundTrip(label, kind, marker, { resize = false, select = true, capture = false,
    prefix = 0, leadingRow = false } = {}) {
    let before = await setup(kind, marker, select);
    if (!select) {
      if (leadingRow) {
        await page(`(() => {
          const target = viewer.querySelector('[data-advanced-probe]'), scroller = getViewerScroller();
          scroller.scrollTop += target.getBoundingClientRect().top - presentationViewportEdge(scroller).top + 3;
        })()`);
        await frame();
        const row = await page(`(() => {
          const target = viewer.querySelector('[data-advanced-probe]'), rect = target.getBoundingClientRect();
          const { top } = presentationViewportEdge(getViewerScroller());
          return { top, start: rect.top, end: rect.bottom, before: target.previousElementSibling.getBoundingClientRect().bottom };
        })()`);
        assert.ok(row.before <= row.top && row.start < row.top && row.end > row.top, `Leading list row: ${q(row)}`);
      } else {
        const { x, y } = await page(`(() => {
          const rect = getViewerScroller().getBoundingClientRect();
          return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + 300) };
        })()`);
        win.webContents.sendInputEvent({ type: 'mouseWheel', x, y, deltaY: -45, deltaX: 0, hasPreciseScrollingDeltas: true });
        await waitPage('native wheel moved the middle viewport', `getViewerScroller().scrollTop > ${before.top}`);
      }
      await frame();
      before = await measurements();
      assert.equal(await page('!document.activeElement.isContentEditable && getSelection().rangeCount === 0'), true);
    }
    await pointer(advancedButton, { scroll: false });
    await advanced();
    await waitPage('Advanced placement is settled', `!contentWrapper.hasAttribute('data-presentation-placement')`);
    const raw = await measurements();
    let rawLine, located = true;
    if (select) assert.deepEqual([raw.start, raw.end, raw.direction],
      [expected(marker), expected(marker, 8), 'backward'], `${label}: exact Advanced selection`);
    else {
      const offset = expected(marker, -prefix);
      rawLine = await rawTopLine();
      located = raw.start === offset && raw.end === offset && rawLine?.text.includes(marker) &&
        rawLine.start <= offset && rawLine.end > offset;
      if (leadingRow) {
        located = located && rawLine.start === expected(marker, -2) && rawLine.end === expected(marker, marker.length);
      }
    }
    assert.ok(raw.top > 1000 && raw.sourceTop > 1000 && raw.visible, `${label}: both Advanced panes are positioned: ${q(raw)}`);
    assert.ok(Math.abs(raw.usableInset - before.usableInset) <= 3,
      `${label}: Advanced Preview preserves the Visual inset: ${q({ before, raw })}`);
    assert.ok(await isExact(), `${label}: switching to Raw leaves the exact source intact`);
    if (capture) await screenshot(`advanced-position-${label}-raw.png`);
    if (resize) {
      const [width, height] = win.getSize();
      win.setSize(width - 150, height - 80);
      await frame();
    }
    await pointer('#exitEditBtn', { scroll: false });
    await visual();
    await waitPage('temporary scroll anchoring override is released', `!contentWrapper.hasAttribute('data-presentation-placement')`);
    const after = await measurements();
    assert.ok(after.top > 1000 && after.visible && Math.abs(after.inset - before.inset) <= (resize ? 45 : 3),
      `${label}: Visual anchor restored: ${q({ before, raw, after })}`);
    if (select) assert.deepEqual([after.a, after.b, after.focused], [8, 4, true], `${label}: Visual selection restored`);
    else assert.ok(await page('!document.activeElement.isContentEditable'), 'No caret is invented on return');
    await frame();
    const later = await measurements();
    assert.deepEqual([later.top, later.inset], [after.top, after.inset], `${label}: no follow-up scroll write: ${q(later)}`);
    assert.ok(await isExact(), `${label}: returning to Visual leaves the exact source intact`);
    if (capture) await screenshot(`advanced-position-${label}-visual.png`);
    console.log(`POSITION ${label} ${q({ before, raw, rawLine, after })}`);
    const name = `${label} restores exact source and Visual viewport`;
    if (!leadingRow) assert.ok(located, `${name}: wrong Raw line or offset`);
    report(name, !!located);
  }

  await open(file, 'Markaloo Visual Stress Document');
  const paragraph = 'Passage 021, checkpoint 01:';
  await roundTrip('paragraph', 'p', paragraph, { capture: true });
  await roundTrip('heading-resize', 'h3', 'Beginning notes 022:', { resize: true });
  await roundTrip('list', 'li[contenteditable],li [contenteditable]', 'Bullet 010:');
  await roundTrip('table', 'td', 'Review row 074, field 01,', { capture: true });
  await roundTrip('no-caret paragraph', 'p', paragraph, { select: false });
  await roundTrip('no-caret heading', 'h3', 'Beginning notes 022:', { select: false, prefix: 4 });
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
  assert.equal((await rawTopLine())?.start, rawRowStart, 'The same raw table row is actually in view');
  await pointer('#exitEditBtn', { scroll: false });
  await visual();
  assert.ok(await page('!document.activeElement.isContentEditable'), 'No caret is invented for the table');
  report('no-caret table row fallback');

  const bullet = 'Bullet 090: inspect this entry before moving to the next block.';
  assert.equal(expected(bullet, -2), 361956, 'Pinned Bullet 090 line start');
  assert.equal(expected(bullet, 0), 361958, 'Pinned Bullet 090 text start');
  assert.equal(expected(bullet, -2) + 2 + bullet.length, 362021, 'Pinned Bullet 090 line end');
  await roundTrip('no-caret Bullet 090', 'li', bullet, { select: false, leadingRow: true, capture: true });
  await page(`(() => {
    const target = [...viewer.querySelectorAll('li > [contenteditable=true]')].find(el => el.textContent === ${q(bullet)});
    target.setAttribute('data-advanced-probe', '');
  })()`);
  await pointer('li > [data-advanced-probe]', { scroll: false });
  const insertion = source.indexOf(bullet) + await page(`(() => {
    const target = viewer.querySelector('li > [data-advanced-probe]'), { focusNode, focusOffset } = getSelection();
    if (target !== document.activeElement || focusNode !== target.firstChild ||
        focusNode.data !== ${q(bullet)} || !getSelection().isCollapsed) throw new Error('Bullet 090 typing target not focused');
    return focusOffset;
  })()`);
  const typed = source.slice(0, insertion) + 'Z' + source.slice(insertion);
  await win.webContents.insertText('Z');
  await waitPage('Visual typing changes only the chosen list run',
    `window.CustomTabs.snapshotExactEditorContent() === ${q(typed)}`);
  await pointer('#wysiwyg-surface [data-action=undo]', { scroll: false });
  await waitPage('Visual Undo restored the exact source and projection',
    `window.CustomTabs.snapshotExactEditorContent() === ${q(source)} && visualRendered?.source === ${q(source)} && ${settled}`);
  assert.deepEqual(fs.readFileSync(file), bytes);
  report('Fast Visual list typing after return changes only the chosen source run');

  await setup('p', paragraph);
  await pointer(advancedButton, { scroll: false });
  await advanced();
  const exitPoint = await page(`(() => {
    const button = document.getElementById('exitEditBtn'), rect = button.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
    if (!button.contains(document.elementFromPoint(x, y))) throw new Error('Cannot reach the Visual button');
    window.immediateInput = null;
    document.addEventListener('beforeinput', event => {
      window.immediateInput = { visual: advancedSequence !== fileOpenSequence && viewer.contains(event.target) &&
        event.target.textContent.startsWith(${q(paragraph)}), trusted: event.isTrusted, data: event.data };
    }, { capture: true, once: true });
    return { x, y };
  })()`);
  for (const type of ['mouseDown', 'mouseUp']) {
    win.webContents.sendInputEvent({ ...exitPoint, type, button: 'left', clickCount: 1 });
  }
  await win.webContents.insertText('Z');
  const immediate = source.replace(paragraph, 'PassZ021, checkpoint 01:');
  await waitPage('immediate Visual input replaced the restored range',
    `advancedSequence !== fileOpenSequence && window.CustomTabs.snapshotExactEditorContent() === ${q(immediate)}`);
  assert.deepEqual(await page('window.immediateInput'), { visual: true, trusted: true, data: 'Z' });
  await pointer('#wysiwyg-surface [data-action=undo]', { scroll: false });
  await waitPage('exact projection after immediate input Undo',
    `window.CustomTabs.snapshotExactEditorContent() === ${q(source)} && visualRendered?.source === ${q(source)} && ${settled}`);
  report('Immediate Visual input after exit replaces the restored exact selection');

  await setup('p', paragraph);
  await pointer(advancedButton, { scroll: false });
  await advanced();
  await waitPage('Advanced entry placement released before typing',
    `!contentWrapper.hasAttribute('data-presentation-placement') && previewDebounceTimer === null`);
  const rawAt = source.indexOf(paragraph);
  const rawParagraph = /^[^\r\n]+/.exec(source.slice(rawAt))[0];
  const rawDraft = source.slice(0, rawAt) + 'Z' + source.slice(rawAt);
  const rawOffset = source.slice(0, rawAt).replace(/\r\n?/g, '\n').length;
  await page(`(async () => {
    const block = visualRendered.blocks.find(block => block.from === ${rawAt} && block.type === 'paragraph');
    const node = block?.body, text = node?.firstChild;
    const neighbor = visualRendered.blocks.find(candidate => candidate.from > ${rawAt})?.body;
    if (!node || node.childNodes.length !== 1 || text?.nodeType !== Node.TEXT_NODE ||
        text.data !== ${q(rawParagraph)} || !neighbor || !viewer.contains(neighbor)) {
      throw new Error('Advanced Raw needs an exact mounted paragraph and neighbor');
    }
    const evidence = window.rawTypingTrace = { stages: [], lex: [], whole: [] };
    const snapshot = window.rawTypingSnapshot = (phase, trusted) => {
      evidence.stages.push({ phase, trusted, at: performance.now(),
        exact: window.CustomTabs.snapshotExactEditorContent(), text: node.textContent,
        selection: [markdownEditor.selectionStart, markdownEditor.selectionEnd],
        nodes: [viewer.contains(node), node.firstChild === text, viewer.contains(neighbor)] });
    };
    const module = await import('marked');
    const restoreLex = [...new Set([marked.Lexer, module.Lexer])].map(Lexer => {
      const original = Lexer.prototype.lex;
      Lexer.prototype.lex = function (value, ...args) {
        evidence.lex.push(value.length);
        return original.call(this, value, ...args);
      };
      return () => { Lexer.prototype.lex = original; };
    });
    const timeout = window.setTimeout, light = renderLightFormat, full = renderMarkdownFull;
    window.setTimeout = (fn, delay, ...args) => {
      if (delay !== TIMING.previewDebounceDelay || typeof fn !== 'function') return timeout(fn, delay, ...args);
      const scheduled = performance.now();
      const id = timeout((...values) => {
        if (previewDebounceTimer === id) {
          evidence.scheduled = scheduled;
          snapshot('timer');
          requestAnimationFrame(() => snapshot('timer-frame'));
        }
        return fn(...values);
      }, delay, ...args);
      return id;
    };
    renderLightFormat = (...args) => { evidence.whole.push('light'); return light(...args); };
    renderMarkdownFull = (...args) => { evidence.whole.push('full'); return full(...args); };
    const input = event => snapshot('input', event.isTrusted);
    markdownEditor.addEventListener('input', input, { once: true });
    window.stopRawTypingTrace = () => {
      restoreLex.forEach(restore => restore());
      window.setTimeout = timeout;
      renderLightFormat = light;
      renderMarkdownFull = full;
      markdownEditor.removeEventListener('input', input);
      delete window.rawTypingTrace;
      delete window.rawTypingSnapshot;
      delete window.stopRawTypingTrace;
    };
    markdownEditor.setSelectionRange(${rawOffset}, ${rawOffset});
  })()`);
  try {
    await win.webContents.insertText('Z');
    await waitPage('first Raw character painted its exact draft',
      `previewDebounceTimer === null && !contentWrapper.hasAttribute('data-presentation-placement') &&
       ${settled} && visualRendered?.source === ${q(rawDraft)} &&
       visualRendered.blocks.find(block => block.from === ${rawAt})?.body.textContent === ${q('Z' + rawParagraph)}`);
    await page(`window.rawTypingSnapshot('settled'); void 0`);
    await frame();
    const trace = await page(`window.rawTypingSnapshot('frame'); window.rawTypingTrace`);
    fs.writeFileSync(path.join(evidence, 'advanced-raw-first-character.json'), JSON.stringify(trace));
    assert.deepEqual(trace.stages.map(stage => stage.phase), ['input', 'timer', 'timer-frame', 'settled', 'frame']);
    assert.equal(trace.stages[0].trusted, true);
    assert.ok(trace.stages[1].at - trace.scheduled >= 398, 'The preview did not bypass the 400 ms debounce');
    for (const stage of trace.stages) {
      assert.equal(stage.exact, rawDraft, stage.phase);
      assert.deepEqual(stage.selection, [rawOffset + 1, rawOffset + 1], stage.phase);
      assert.deepEqual(stage.nodes, [true, true, true], stage.phase);
      assert.equal(stage.text, (['input', 'timer'].includes(stage.phase) ? '' : 'Z') + rawParagraph, stage.phase);
    }
    assert.deepEqual(trace.whole, []);
    assert.ok(trace.lex.length > 0 && trace.lex.every(length => length === trace.stages[2].text.length));
  } finally {
    await page('window.stopRawTypingTrace()');
  }
  await page('historyUndo()');
  await waitPage('Raw Undo repainted the exact checkpoint',
    `window.CustomTabs.snapshotExactEditorContent() === ${q(source)} && visualRendered?.source === ${q(source)} && ${settled}`);
  assert.deepEqual(fs.readFileSync(file), bytes);
  await pointer('#exitEditBtn', { scroll: false });
  await visual();
  report('First Advanced Raw character paints locally, retains the caret and rounds through Undo');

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
  report('Advanced Save preserved the draft and deep Visual position');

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
  report('Cancel and Discard keep deep position and respect exact draft ownership');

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
  report('Use disk preserves the deep location and external file bytes');
  console.log(`Evidence: ${evidence}`);
  return results;
};

module.exports.listExitGap = async ({
  evidence, win, page, open, waitPage, screenshot, pointer, pointerAt, shortcut, exact, save, q,
}) => {
  const fixture = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  const title = fixture ? 'Markaloo Visual Stress Document' : 'Virtual list exit';
  const paragraph = 'Duplicate target: review this block without touching its identical neighbor.';
  const bytes = fixture ? fs.readFileSync(fixture) :
    Buffer.from(`# ${title}\r\n\r\n${paragraph}\r\n\r\n${paragraph}\r\n`);
  if (fixture) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
      fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset));
    }
  }
  const source = bytes.toString();
  const start = source.indexOf(paragraph), end = start + paragraph.length;
  const eol = source.slice(end, end + 2).startsWith('\r\n') ? '\r\n' : '\n';
  assert.ok(start >= 0 && source.slice(end).startsWith(eol + eol + paragraph),
    'Fixture has adjacent identical paragraphs');
  const list = source.slice(0, start) + '- ' + source.slice(start);
  const gap = end + 2 + 2 * eol.length;
  if (fixture) assert.equal(gap, 628, 'Pinned installed-failure seam');
  const rawGap = list.slice(0, gap).replace(/\r\n?/g, '\n').length;
  const insertAtGap = list.slice(0, gap) + 'Z' + eol + eol + list.slice(gap);
  const insertInText = list.slice(0, gap) + 'Z' + list.slice(gap);
  const button = name => `#wysiwyg-surface [data-action="${name}"]`;
  const bodyAt = at => `visualRendered.blocks.find(b => b.from === ${at})?.body`;
  const settled = `!readingRenderCompletion && !document.getElementById('loadingScreen').classList.contains('active')`;
  const visible = `advancedSequence !== fileOpenSequence && visualSurface?.owner === fileOpenSequence && ${settled}`;
  const ready = str => waitPage('settled Visual with exact draft',
    `${visible} && window.CustomTabs.snapshotExactEditorContent() === ${q(str)}`, 30000);
  const inGap = `document.activeElement?.matches('p.wysiwyg-gap') &&
    getSelection().isCollapsed && getSelection().focusNode === document.activeElement`;
  const inNeighbor = `document.activeElement === ${bodyAt(gap)} && getSelection().isCollapsed &&
    getSelection().focusNode === document.activeElement.firstChild && getSelection().focusOffset === 0`;
  const focus = (target, offset) => page(`(() => {
    const el = ${target};
    el.scrollIntoView({block:'center'});
    el.focus({preventScroll:true});
    getSelection().collapse(el.firstChild, ${offset});
    return el === document.activeElement;
  })()`);

  async function setup(name) {
    const file = path.join(evidence, `${name}.md`);
    fs.writeFileSync(file, bytes);
    await open(file, title);
    assert.equal(await exact() === source, true);
    assert.equal(await focus(bodyAt(start), paragraph.length), true);
    await pointer(button('bullet'), { scroll: false });
    await ready(list);
    assert.equal(await focus(`(${bodyAt(start)}).firstElementChild`, paragraph.length), true);
    shortcut('Enter');
    await ready(list.slice(0, end + 2) + eol + '-' + list.slice(end + 2));
    shortcut('Enter');
    await ready(list);
    assert.equal(await page(inGap), true, 'Native Enter reached a focused virtual Gap without source bytes');
    assert.equal(await page(`${bodyAt(gap)}?.textContent`), paragraph, 'The same offset starts the untouched neighbor');
    return file;
  }

  async function enterAdvanced() {
    await pointer(button('advanced'), { scroll: false });
    await waitPage('Advanced paint', `advancedSequence === fileOpenSequence && ${settled}`, 30000);
    assert.deepEqual(await page('[markdownEditor.selectionStart, markdownEditor.selectionEnd]'), [rawGap, rawGap]);
    assert.equal(await exact() === list, true, 'Advanced did not write the virtual Gap');
  }

  async function returnToVisual() {
    await pointer('#exitEditBtn', { scroll: false });
    await ready(list);
    await waitPage('Visual position restored', `!contentWrapper.hasAttribute('data-presentation-placement')`);
  }

  async function close(file, saved) {
    assert.equal(await page(`currentFilePath === ${q(file)} && ${visible} && !pendingSaves.size`), true);
    const dirty = await page('hasUnsavedChanges');
    await pointer(button('done'), { scroll: false });
    if (dirty) {
      const discard = '#appMessageButtons [data-dialog-choice="proceed"]';
      await waitPage('disposable discard choice',
        `document.querySelector(${q(discard)})?.textContent === 'Discard and leave edit mode'`);
      await pointer(discard, { scroll: false });
    }
    await waitPage('disposable file returned to Reading', `!isEditMode && !hasUnsavedChanges && ${settled}`);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(saved));
    await pointer('.tab.active .tab-close', { scroll: false });
    await waitPage('disposable tab closed', `currentFilePath !== ${q(file)}`);
  }

  async function typeZ(expected) {
    await win.webContents.insertText('Z');
    await waitPage('native typing changes the draft', `${visible} &&
      window.CustomTabs.snapshotExactEditorContent() !== ${q(list)}`, 30000);
    assert.equal(await exact() === expected, true, 'Typing must change only the expected source span');
  }

  const results = [];
  async function check(name, run) {
    try {
      await run();
      console.log(`PASS ${name}`);
      results.push(true);
    } catch (error) {
      console.log(`FAIL ${name}\n${error.stack}`);
      results.push(false);
    }
  }

  const file = await setup('virtual-list-exit-roundtrip');
  await enterAdvanced();
  await returnToVisual();
  await check('Advanced restores the virtual list-exit Gap and typing inserts a separate paragraph', async () => {
    const restored = await page(`({ gap: !!(${inGap}), neighbor: !!(${inNeighbor}) })`);
    try {
      if (restored.gap) {
        await pointer(button('Image'), { scroll: false });
        await waitPage('Insert image opened from the Gap', `!!document.querySelector('.wysiwyg-fields[open]')`);
        shortcut('Escape');
        await waitPage('Image cancellation leaves the Gap focused',
          `!document.querySelector('.wysiwyg-fields[open]') && (${inGap})`);
        await enterAdvanced();
        await returnToVisual();
        assert.equal(await page(inGap), true, 'Immaterial dialog cancellation keeps list-exit identity');
      }
      await typeZ(insertAtGap);
      assert.deepEqual(restored, { gap: true, neighbor: false });
    } finally { await screenshot('advanced-gap-after-typing.png'); }
  });
  if (results.at(-1)) {
    await pointer(button('undo'), { scroll: false });
    await ready(list);
    await pointer(button('redo'), { scroll: false });
    await ready(insertAtGap);
    assert.deepEqual(fs.readFileSync(file), bytes, 'Round trip, typing and history never write the file');
    await save(insertAtGap, file);
  }
  await close(file, results.at(-1) ? insertAtGap : source);

  const neighborFile = await setup('neighboring-text-roundtrip');
  assert.equal(await focus(bodyAt(gap), 0), true);
  await enterAdvanced();
  await returnToVisual();
  await check('A literal text caret at the same offset remains in the neighboring paragraph', async () => {
    assert.equal(await page(inNeighbor), true);
    await typeZ(insertInText);
  });
  await close(neighborFile, source);

  const rawFile = await setup('raw-caret-revokes-gap');
  await enterAdvanced();
  shortcut('Right');
  await waitPage('raw caret moved into text', `markdownEditor.selectionStart === ${rawGap + 1} &&
    markdownEditor.selectionEnd === ${rawGap + 1}`);
  shortcut('Left');
  await waitPage('raw caret moved back to the original offset', `markdownEditor.selectionStart === ${rawGap} &&
    markdownEditor.selectionEnd === ${rawGap}`);
  await returnToVisual();
  await check('Raw caret movement revokes the Gap even when it returns to the same offset', async () => {
    assert.equal(await page(inNeighbor), true);
    await typeZ(insertInText);
  });
  await close(rawFile, source);

  const clickFile = await setup('raw-click-revokes-gap');
  await enterAdvanced();
  // Disable wrapping only while picking the start of the already selected Raw line.
  const rawLine = list.slice(0, gap).split(/\r\n?|\n/).length - 1;
  const { x, y } = await page(`(() => {
    const style = getComputedStyle(markdownEditor);
    markdownEditor.style.whiteSpace = 'pre';
    const line = ${rawLine} * parseFloat(style.lineHeight) + parseFloat(style.paddingTop);
    markdownEditor.scrollTop = line;
    const rect = markdownEditor.getBoundingClientRect();
    return { x: Math.ceil(rect.left + markdownEditor.clientLeft + parseFloat(style.paddingLeft)),
      y: Math.round(rect.top + markdownEditor.clientTop + line - markdownEditor.scrollTop + parseFloat(style.lineHeight) / 2) };
  })()`);
  await pointerAt(x, y);
  assert.deepEqual(await page(`(() => {
    markdownEditor.style.removeProperty('white-space');
    return [document.activeElement === markdownEditor, markdownEditor.selectionStart, markdownEditor.selectionEnd];
  })()`), [true, rawGap, rawGap], 'Native Raw click chose the literal caret without moving its offset');
  await returnToVisual();
  await check('A native Raw click at the unchanged offset chooses text instead of the Gap', async () => {
    assert.equal(await page(inNeighbor), true);
    await typeZ(insertInText);
  });
  await close(clickFile, source);
  if (fixture) assert.deepEqual(fs.readFileSync(fixture), bytes);
  console.log(`Evidence: ${evidence}`);
  return results;
};
