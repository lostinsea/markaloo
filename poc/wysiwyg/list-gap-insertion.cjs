'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async ({ win, evidence, action, open, page, frame, wait, waitPage, pointer, click, shortcut,
  exact, save, screenshot, timing, fixture, exitTyping }) => {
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
  const item = (index, listAt = at) => `(${body(listAt)}).querySelectorAll(':scope > li')[${index}]`;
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
  const gapCaret = (index = null, listAt = at) => waitPage('collapsed caret in the exact NO_BULLET slot', `(() => {
    const gap = ${gap}, selection = getSelection();
    return gap?.isContentEditable && !gap.textContent && gap.childNodes.length === 1 &&
      document.activeElement === gap && selection.isCollapsed && selection.focusNode === gap &&
      selection.focusOffset === 0 && ${index == null ? `!gap.closest('ul,ol')` :
      `gap.previousElementSibling === (${item(index, listAt)}) &&
      gap.nextElementSibling === (${item(index + 1, listAt)}) &&
      getComputedStyle(${item(index, listAt)}).visibility === 'hidden'`};
  })()`, 3800).catch(async error => {
    const observed = await page(`(() => {
      const gap = ${gap}, selection = getSelection(), list = ${body(listAt)};
      return { gap: gap?.outerHTML, gapBefore: gap?.previousElementSibling?.outerHTML,
        focused: document.activeElement?.outerHTML.slice(0, 150), focusedWindow: document.hasFocus(),
        selected: selection.focusNode?.nodeName, offset: selection.focusOffset,
        list: list?.outerHTML.slice(0, 300) };
    })()`);
    throw new Error(`${error.message}: ${q(observed)}`, { cause: error });
  });
  const typedCaret = (paragraphAt, text) => waitPage('native insertion left the caret after the glyph', `(() => {
    const body = ${body(paragraphAt)}, selection = getSelection();
    return body?.textContent === ${q(text)} && document.activeElement === body &&
      selection.isCollapsed && selection.focusNode === body.firstChild && selection.focusOffset === 1;
  })()`);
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
    const close = '.tab.active .tab-close';
    await page(`document.querySelector(${q(close)}).scrollIntoView({ block: 'center', behavior: 'instant' })`);
    await waitPage('the owned tab close button is reachable', `(() => {
      if (currentFilePath !== ${q(file)}) return false;
      const el = document.querySelector(${q(close)});
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(Math.round(rect.left + rect.width / 2),
        Math.round(rect.top + rect.height / 2)));
    })()`);
    await pointer(close, { scroll: false });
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
  const runExitTyping = async () => {
    await scenario('Bullet after list exit keeps the exact writable Gap', 'tail-typing', source, async file => {
      const list = `- ${prose}`;
      await focus(body(at), prose.length);
      await pointer(action('bullet'), { scroll: false });
      await assertSource('Bullet authored the first item', splice(list));
      await focus(item(0), prose.length);
      await key('Enter');
      await assertSource('first Enter authored the exact tail marker', splice(`${list}${eol}-`));
      assert.equal(await page(`document.activeElement === (${item(1)}) && getSelection().isCollapsed`), true);
      await key('Enter');
      await assertSource('second Enter removed only the tail marker', splice(list));
      await gapCaret();
      const history = await page('[undoHistory.length, redoHistory.length]');
      await pointer(action('bullet'), { scroll: false });
      await gapCaret();
      assert.equal(await exact(), splice(list));
      assert.deepEqual(await page('[undoHistory.length, redoHistory.length]'), history);
      const toggleWarning = await page(status);
      const end = at + prose.length + 2 * eol.length;
      const typed = text => source.slice(0, at) + list + eol + eol + text + eol + eol + source.slice(end);
      const textAt = at + list.length + 2 * eol.length;
      const caret = (text, offset) => waitPage('focused exact typed paragraph and caret', `(() => {
        const p = ${body(textAt)}, selection = getSelection();
        return p === document.activeElement && p.textContent === ${q(text)} &&
          selection.isCollapsed && selection.focusNode === p.firstChild && selection.focusOffset === ${offset};
      })()`);
      for (const [char, text] of [['a', 'a'], ['b', 'ab']]) {
        await win.webContents.insertText(char);
        await assertSource('trusted typing writes only plain text at the list exit', typed(text));
        await caret(text, text.length);
        assert.equal(await page(status), '');
      }
      assert.equal(toggleWarning, '', 'the already-unmarked Gap must not be reported as protected');
      await key('Backspace');
      await assertSource('Backspace removes only the second character', typed('a'));
      await caret('a', 1);
      await key('Z', 'Control');
      await assertSource('Undo restores the second character', typed('ab'));
      await caret('ab', 2);
      await key('Y', 'Control');
      await assertSource('Redo restores the deletion', typed('a'));
      await caret('a', 1);
      for (const [label, expected] of [['deletion', typed('ab')], ['second character', typed('a')],
        ['first character', splice(list)]]) {
        await key('Z', 'Control');
        await assertSource(`Undo of ${label} restores exact source`, expected);
      }
      await key('Y', 'Control');
      await assertSource('Redo of first character restores exact source', typed('a'));
      await caret('a', 1);
      assert.equal(await page(status), '');
      assert.deepEqual(fs.readFileSync(file), bytes, 'typing and history do not Save');
      if (fixture) await screenshot('list-exit-plain-typing.png');
      await save(typed('a'), file);
      await closeFile(file);
      await open(file, heading);
      await assertSource('reopen read the exact saved source', typed('a'));
    });
    await scenario('Bullet in a plain Gap not owned by a list exit still refuses', 'plain-gap', source, async () => {
      await focus(body(at), prose.length);
      await key('Enter');
      await gapCaret();
      await assertSource('paragraph-end Enter did not create a list marker', source);
      await pointer(action('bullet'), { scroll: false });
      await gapCaret();
      assert.equal(await page(status),
        'Bulleted list: This selection includes protected content. Select text in an editable paragraph.');
      assert.equal(await exact(), source);
    });
    await scenario('Bullet with no caret in protected content still refuses', 'protected-no-caret', source, async file => {
      await page(`(() => {
        const nested = viewer.querySelector('li li');
        if (!nested?.firstChild || nested.isContentEditable) throw new Error('Missing protected list fixture');
        viewer.focus({ preventScroll: true });
        const selection = getSelection();
        selection.collapse(nested.firstChild, 0);
        if (!nested.contains(selection.focusNode)) throw new Error('Missing protected caret witness');
        viewer.focus({ preventScroll: true });
        selection.removeAllRanges();
      })()`);
      assert.equal(await page(`document.activeElement === viewer && getSelection().rangeCount === 0 && !(${gap})`), true);
      const history = await page('[undoHistory.length, redoHistory.length]');
      await pointer(action('bullet'), { scroll: false });
      assert.equal(await page(status), 'Bulleted list: Click an editable paragraph first.');
      assert.deepEqual(fs.readFileSync(file), bytes, 'a refusal does not write the file');
      assert.equal(await exact(), source);
      assert.deepEqual(await page('[undoHistory.length, redoHistory.length]'), history);
      assert.equal(await page(`!(${gap})`), true);
    });
  };
  if (exitTyping) {
    await runExitTyping();
    return results;
  }

  const runTyping = async () => {
    if (timing) assert.ok(fixture, 'timing requires the exact stress fixture');
    const control = process.env.MARKALOO_GAP_TIMING_CONTROL;
    const samples = {};
    const split = 13, left = `- ${prose.slice(0, split)}`, right = `- ${prose.slice(split)}`;
    const marker = splice([left, '-', right].join(eol));
    const textAt = at + left.length + 2 * eol.length;
    const textSource = text => splice([left, '', text, '', right].join(eol));
    const textCaret = (text, offset) => `(() => {
      const el = document.activeElement, caret = getSelection();
      return el === (${body(textAt)}) && el.matches('p[contenteditable=true]') &&
        el.textContent === ${q(text)} && caret.isCollapsed && caret.focusNode === el.firstChild &&
        caret.focusOffset === ${offset};
    })()`;
    const emptyCaret = `(() => {
      const el = document.activeElement, caret = getSelection();
      return el.matches('p.wysiwyg-gap[contenteditable=true]') && !el.textContent &&
        caret.isCollapsed && caret.focusNode === el && caret.focusOffset === 0;
    })()`;
    const measure = async (name, type, invoke, caret, expected) => {
      await page(`(() => {
        window.gapTiming = null;
        let observer;
        window.stopGapTiming = () => {
          window.removeEventListener('beforeinput', listen, true);
          observer?.disconnect();
        };
        const listen = event => {
          window.removeEventListener('beforeinput', listen, true);
          const start = performance.now(), generation = renderGeneration;
          if (!event.isTrusted || event.inputType !== ${q(type)}) {
            window.gapTiming = { error: event.inputType };
            return;
          }
          observer = new MutationObserver(check);
          function check() {
            if (!event.defaultPrevented || !(${caret})) return;
            observer.disconnect();
            const dom = performance.now() - start;
            requestAnimationFrame(() => {
              window.gapTiming = { dom, raf: performance.now() - start,
                renders: renderGeneration - generation,
                validation: document.querySelector('#wysiwyg-surface [role="status"]').dataset.validation };
            });
          }
          observer.observe(viewer, { subtree: true, childList: true, characterData: true, attributes: true });
          observer.observe(document.querySelector('#wysiwyg-surface [role="status"]'),
            { subtree: true, childList: true, characterData: true });
          queueMicrotask(check);
        };
        window.addEventListener('beforeinput', listen, true);
      })()`);
      try {
        await invoke();
        await waitPage(`${name} trusted event reached its DOM and caret`, 'window.gapTiming', 6000);
        const observation = await page('window.gapTiming');
        assert.equal(observation.error, undefined);
        assert.equal(await exact(), expected);
        (samples[name] ??= []).push(observation);
        if (!control) {
          assert.equal(observation.renders, 0, `${name} requested a whole-document render`);
          assert.equal(observation.validation, 'local', `${name} did not admit a local source change`);
        }
      } finally {
        await page('window.stopGapTiming()');
      }
    };
    const count = timing ? 7 : 1;
    for (let i = 0; i < count; i++) {
      await scenario(timing ? `NO_BULLET input sample ${i + 1}` : 'NO_BULLET typing patches and restores its marker',
        `typing-${i}`, source, async file => {
        await focus(body(at), 0);
        await pointer(action('bullet'), { scroll: false });
        await assertSource('staged a writable bullet', splice(`- ${prose}`));
        await focus(item(0), split);
        await key('Enter');
        await assertSource('staged both list neighbors', splice([left, right].join(eol)));
        await enter(prose.slice(0, split).length, marker, 1);
        if (timing && i === 0 && !control) {
          const cdp = win.webContents.debugger;
          cdp.attach('1.3');
          try {
            const history = await page('[undoHistory.length, redoHistory.length]');
            await cdp.sendCommand('Input.imeSetComposition', { text: '\u4eee', selectionStart: 1, selectionEnd: 1 });
            await waitPage('native composition armed at the list gap', 'visualSurface.composing');
            await win.webContents.insertText('R');
            assert.equal(await exact(), marker);
            assert.deepEqual(await page('[undoHistory.length, redoHistory.length]'), history);
            await cdp.sendCommand('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
            await frame();
            if (await page('visualSurface.composing')) await key('Tab');
            await waitPage('native composition canceled without adopting source', '!visualSurface.composing');
            if (!await page(emptyCaret)) {
              await focus(item(1), 0);
              await key('Enter');
            }
            await gapCaret(1);
            assert.equal(await exact(), marker);
            assert.deepEqual(await page('[undoHistory.length, redoHistory.length]'), history);
          } finally {
            cdp.detach();
          }
        }
        if (timing && !control) {
          assert.ok(await page(`(() => {
            const nested = [...viewer.querySelectorAll('li li')].find(li => li.textContent.includes('Nested observation'));
            const table = viewer.querySelector('table');
            window.gapTimingNeighbors = [nested, table];
            return !!nested && !nested.isContentEditable && !!table;
          })()`), 'the mounted opaque and Table controls must exist');
        }
        await measure('first', 'insertText', () => win.webContents.insertText('a'), textCaret('a', 1), textSource('a'));
        await measure('repeat', 'insertText', () => win.webContents.insertText('b'), textCaret('ab', 2), textSource('ab'));
        await measure('backspace', 'deleteContentBackward', () => shortcut('Backspace'), textCaret('a', 1), textSource('a'));
        await measure('repeat-again', 'insertText', () => win.webContents.insertText('c'), textCaret('ac', 2), textSource('ac'));
        await focus(body(textAt), 0);
        await measure('delete', 'deleteContentForward', () => shortcut('Delete'), textCaret('c', 0), textSource('c'));
        if (control) {
          await measure('empty-refused', 'deleteContentForward', () => shortcut('Delete'),
            `${status}.includes('Erasing this text would change neighboring Markdown')`, textSource('c'));
        } else {
          await measure('empty', 'deleteContentForward', () => shortcut('Delete'), emptyCaret, marker);
        }
        if (timing && !control) {
          assert.ok(await page('window.gapTimingNeighbors.every(node => viewer.contains(node))'),
            'the unrelated opaque and Table nodes must survive the edits');
        }
        if (!timing || i !== 0 || control) return;
        await gapCaret(1);
        for (const kind of ['Table', 'Mermaid']) {
          await choose(kind, at + left.length + eol.length);
          await cancel(kind);
          await gapCaret(1);
        }
        if (timing) await screenshot('issue6-returned-no-bullet.png');
        await key('Z', 'Control');
        await assertSource('Undo restored the text at the same seam', textSource('c'));
        assert.ok(await page(textCaret('c', 0)));
        await key('Y', 'Control');
        await assertSource('Redo restored the marker', marker);
        await gapCaret(1);
        await measure('type-again', 'insertText', () => win.webContents.insertText('d'), textCaret('d', 1), textSource('d'));
        await key('Z', 'Control');
        await assertSource('Undo the first character restores the virtual gap', marker);
        await gapCaret(1);
        await key('Y', 'Control');
        await assertSource('Redo the first character restores the draft', textSource('d'));
        assert.ok(await page(textCaret('d', 1)));
        await measure('empty-again', 'deleteContentBackward', () => shortcut('Backspace'), emptyCaret, marker);
        await gapCaret(1);
        await win.webContents.insertText('e');
        await assertSource('the restored gap still types at the same seam', textSource('e'));
        const headingAt = source.indexOf(`# ${heading}`), following = source.indexOf('Start in Reading.');
        assert.ok(following > headingAt && following < at);
        const earlier = `N${eol}${eol}`;
        const shift = text => text.slice(0, following) + earlier + text.slice(following);
        const typeEarlier = async () => {
          await focus(body(headingAt), heading.length);
          await key('Enter');
          await gapCaret();
          await win.webContents.insertText('N');
          await assertSource('an unrelated gap insertion rebases but does not discard the list draft', shift(textSource('e')));
        };
        await typeEarlier();
        await key('Z', 'Control');
        await assertSource('Undo removes only the unrelated insertion', textSource('e'));
        await focus(body(textAt), 0);
        await key('Delete');
        await assertSource('Undo preserved the original gap receipt', marker);
        await gapCaret(1);
        await key('Z', 'Control');
        await assertSource('Undo restores the unshifted list draft', textSource('e'));
        await typeEarlier();
        await focus(body(textAt + earlier.length), 0);
        await key('Delete');
        const saved = shift(marker);
        await assertSource('the shifted paragraph restores its own exact marker', saved);
        await gapCaret(1, at + earlier.length);
        await save(saved, file);
        await closeFile(file);
        await open(file, heading);
        await assertSource('reopen preserved the marker and all surrounding source', saved);
      });
    }
    if (timing && !control) {
      const marker = splice(`-${eol}- Right`);
      const draft = splice(`x${eol}${eol}- Right`);
      const preceding = `N${eol}${eol}`;
      const shift = exact => exact.slice(0, at) + preceding + exact.slice(at);
      await scenario('an insertion at the first-item draft offset moves its return marker', 'typing-first-item', marker, async () => {
        // Put a writable block immediately before the list at the fixture seam.
        const previousAt = await page(`visualRendered.blocks.findLast(block => block.to <= ${at})?.from`);
        const previous = await page(`(${body(previousAt)})?.textContent`);
        assert.ok(previous);
        await focus(item(0), 0);
        await key('Enter');
        await gapCaret(0);
        await win.webContents.insertText('x');
        await assertSource('the first item became an exact paragraph', draft);
        await focus(body(previousAt), previous.length);
        await key('Enter');
        await gapCaret();
        await win.webContents.insertText('N');
        await assertSource('the preceding paragraph occupies the old draft offset', shift(draft));
        await focus(body(at + preceding.length), 0);
        await key('Delete');
        await assertSource('the relocated first marker owns its original list', shift(marker));
        await gapCaret(0, at + preceding.length);
      });
      await runIndependentReceipts();
    }
    const median = values => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
    const medians = Object.fromEntries(Object.entries(samples).map(([name, values]) => [name,
      { dom: median(values.map(value => value.dom)), raf: median(values.map(value => value.raf)) }]));
    const summary = { samples, medians };
    fs.writeFileSync(path.join(evidence, 'gap-timing.json'), q(summary));
    console.log(`NO_BULLET timing: ${q(medians)}`);
    const baseline = process.env.MARKALOO_GAP_TIMING_BASELINE;
    if (timing && baseline && !control) {
      const before = JSON.parse(fs.readFileSync(baseline, 'utf8'));
      for (const [name, { dom, raf }] of Object.entries(medians)) {
        if (['empty', 'type-again', 'empty-again'].includes(name)) continue;
        assert.equal(samples[name].length, count);
        assert.ok(before.samples[name]?.length >= 5 && before.samples[name].every(value => value.renders > 0),
          `${name} needs an observed whole-render control`);
        assert.ok(dom <= 0.5 * before.medians[name].dom && raf <= 0.5 * before.medians[name].raf,
          `${name} must reach DOM/caret and the first frame in at most half the baseline time`);
      }
    }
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
  const enterAt = async listAt => {
    await focus(item(1, listAt), 0);
    await key('Enter');
    await gapCaret(1, listAt);
  };
  const eraseAt = async (paragraphAt, deletion = 'Delete', offset = 0) => {
    await focus(body(paragraphAt), offset);
    await page(`(() => {
      window.gapDeletion = null;
      const probe = new AbortController(), target = ${body(paragraphAt)};
      window.stopGapDeletion = () => probe.abort();
      viewer.addEventListener('beforeinput', event => {
        window.gapDeletion = [event.isTrusted, event.inputType, event.target === target];
      }, { once: true, capture: true, signal: probe.signal });
    })()`);
    try {
      await key(deletion);
      assert.deepEqual(await page('window.gapDeletion'),
        [true, deletion === 'Delete' ? 'deleteContentForward' : 'deleteContentBackward', true]);
    } finally { await page('window.stopGapDeletion()'); }
  };
  const runIndependentReceipts = async () => {
    const a = '- Left A', b = '- Left B';
    const rightA = '- Right A', rightB = '- Right B';
    const fence = `${eol}${eol}## Independent gap${eol}${eol}`;
    const originalA = [a, '-', rightA].join(eol), originalB = [b, '-', rightB].join(eol);
    const draftA = [a, '', 'x', '', rightA].join(eol), draftB = [b, '', '?', '', rightB].join(eol);
    const both = (first, second) => splice(first + fence + second);
    await scenario('independent drafts keep their receipts through exact Table and Mermaid history',
      'typing-independent', both(originalA, originalB), async () => {
        await enterAt(at);
        await win.webContents.insertText('x');
        await assertSource('first split came from its own marker', both(draftA, originalB));
        const draftBAt = at + draftA.length + fence.length;
        await enterAt(draftBAt);
        await win.webContents.insertText('?');
        await assertSource('both authored paragraphs are live', both(draftA, draftB));
        await typedCaret(draftBAt + b.length + 2 * eol.length, '?');
        await eraseAt(at + a.length + 2 * eol.length);
        await assertSource('the first of two live receipts restores its own marker', both(originalA, draftB));
        for (const [kind, atom] of [['Table', table], ['Mermaid', mermaid]]) {
          const insertedA = [a, '', atom, '', rightA].join(eol);
          await gapCaret(1);
          await choose(kind, at + a.length + eol.length, true);
          await insert(kind);
          await assertSource(`${kind} replaced just the first marker`, both(insertedA, draftB));
          const bAt = at + insertedA.length + fence.length;
          await eraseAt(bAt + b.length + 2 * eol.length);
          await assertSource(`${kind} kept the second receipt live after rendering`, both(insertedA, originalB));
          await key('Z', 'Control');
          await assertSource(`Undo restored the second draft beside ${kind}`, both(insertedA, draftB));
          await key('Z', 'Control');
          await assertSource(`Undo ${kind} restored the first marker and second receipt`, both(originalA, draftB));
          const restoredB = at + originalA.length + fence.length;
          await eraseAt(restoredB + b.length + 2 * eol.length);
          await assertSource(`the second marker still restores immediately after Undo ${kind}`, both(originalA, originalB));
          await gapCaret(1, restoredB);
          if (kind === 'Table') {
            await key('Z', 'Control');
            await assertSource('Undo the deletion reinstates the second draft for Mermaid', both(originalA, draftB));
            await enterAt(at);
          }
        }
      });
  };
  const runReceiptRestoration = async () => {
    const left = '- Alpha', right = '- Omega';
    const paragraphOffset = left.length + 2 * eol.length;
    const raw = text => [left, '', text, '', right].join(eol);
    const marker = [left, '-', right].join(eol);
    const typeDraft = async (text, expected, listAt = at) => {
      await enterAt(listAt);
      await win.webContents.insertText(text);
      await assertSource('native text created the exact paragraph', expected);
    };
    const assertRestored = async (expected, input, file, listAt = at) => {
      assert.equal(await exact(), expected, 'trusted deletion must restore the exact marker, not leave draft text');
      await ready();
      await gapCaret(1, listAt);
      assert.deepEqual(fs.readFileSync(file), Buffer.from(input), 'editing did not Save');
      await save(expected, file);
    };
    const middle = fixture ? source.indexOf(prose, source.indexOf('## Middle checkpoint')) : at;
    if (fixture) assert.equal(middle, 355456, 'the scoped middle P seed has not moved');
    const atMiddle = text => source.slice(0, middle) + text + source.slice(middle + prose.length);
    const initial = atMiddle(marker);
    if (fixture) assert.equal(createHash('sha256').update(initial).digest('hex'),
      'd97cb4e6c493714a62a7c5905bfb447b15e628e1bbb3a3e0f5aed285109dae40');
    for (const [label, text, validation] of [['question-mark', '?', 'whole'], ['exclamation-mark', '!', 'local'],
      ['letter', 'x', 'local']]) {
      await scenario(`${label} Backspace restores the exact NO_BULLET marker`, `receipt-${label}`,
        initial, async file => {
          await typeDraft(text, atMiddle(raw(text)), middle);
          await typedCaret(middle + paragraphOffset, text);
          const admitted = await page(`document.querySelector('#wysiwyg-surface [role="status"]').dataset.validation`);
          if (fixture && text === '?') await screenshot('c06-middle-question-draft.png');
          await eraseAt(middle + paragraphOffset, 'Backspace', 1);
          await assertRestored(initial, initial, file, middle);
          assert.equal(admitted, validation);
          if (fixture && text === '?') await screenshot('c06-middle-marker-restored.png');
        });
    }
    const ordinary = atMiddle(raw('x'));
    await scenario('ordinary prose between lists cannot restore an unauthored marker', 'receipt-ordinary-prose',
      ordinary, async file => {
        await eraseAt(middle + paragraphOffset, 'Backspace', 1);
        assert.equal(await exact(), ordinary);
        assert.equal(await page(status), 'Erasing this text would change neighboring Markdown. Use Advanced to remove it.');
        assert.equal(await page(`${gap} === null`), true);
        assert.deepEqual(fs.readFileSync(file), Buffer.from(ordinary));
      });
    const center = '- Bravo';
    const doubleMarker = atMiddle([left, '-', center, '-', right].join(eol));
    const firstDraft = atMiddle([left, '', '?', '', center, '-', right].join(eol));
    const bothDrafts = atMiddle([left, '', '?', '', center, '', '?', '', right].join(eol));
    const secondAt = middle + left.length + 1 + 4 * eol.length;
    await scenario('two fallback drafts in one list restore their exact markers', 'receipt-shared-list',
      doubleMarker, async file => {
        await typeDraft('?', firstDraft, middle);
        await typedCaret(middle + paragraphOffset, '?');
        await typeDraft('?', bothDrafts, secondAt);
        const secondParagraph = secondAt + center.length + 2 * eol.length;
        await typedCaret(secondParagraph, '?');
        await eraseAt(secondParagraph, 'Backspace', 1);
        await assertSource('the second Backspace restores only its own marker', firstDraft);
        await gapCaret(1, secondAt);
        await eraseAt(middle + paragraphOffset, 'Backspace', 1);
        await assertRestored(doubleMarker, doubleMarker, file, middle);
      });
    const anchor = 'Ordinary probe.';
    for (const [kind, atom] of [['Table', table], ['Mermaid', mermaid]]) {
      const afterAnchor = eol.repeat(kind === 'Table' ? 2 : 4) + atom;
      for (const before of [false, true]) {
        const withAnchor = (subject, suffix = '') => splice((before ?
          [anchor + suffix, '', subject] : [subject, '', anchor + suffix]).join(eol));
        const input = withAnchor(marker);
        const draft = withAnchor(raw('x'));
        const anchorAt = before ? at : at + raw('x').length + 2 * eol.length;
        const listAt = before ? at + anchor.length + 2 * eol.length : at;
        const relocated = listAt + (before ? afterAnchor.length : 0);
        const applied = withAnchor(raw('x'), afterAnchor);
        const name = before ? `ordinary ${kind} before the draft moves the exact NO_BULLET receipt through history` :
          `ordinary ${kind} Apply Undo Redo Delete restores the exact NO_BULLET marker`;
        await scenario(name, `receipt-ordinary-${kind.toLowerCase()}${before ? '-before' : ''}`, input, async file => {
          await typeDraft('x', draft, listAt);
          await focus(body(anchorAt), anchor.length);
          await key('Enter');
          await gapCaret();
          await choose(kind, null, true, false);
          await insert(kind);
          await assertSource('Apply inserted only the exact unrelated ordinary atom', applied);
          await waitPage('the ordinary atom is mounted and the dialog closed',
            `(${closed}) && ${body(anchorAt + anchor.length + afterAnchor.length - atom.length)}?.matches(${
              q(kind === 'Table' ? 'table' : 'pre.mermaid')})`);
          await key('Z', 'Control');
          await assertSource('Undo removes only the unrelated ordinary atom', draft);
          await key('Y', 'Control');
          await assertSource('Redo restores only the unrelated ordinary atom', applied);
          await eraseAt(relocated + paragraphOffset);
          await assertRestored(withAnchor(marker, afterAnchor), input, file, relocated);
        });
      }
    }
  };
  if (timing) {
    await runTyping();
    return results;
  }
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
        assert.equal(await page(status), 'Use Advanced to change the structure or formatting of this list.',
          `${kind} must direct nested-list changes to Advanced`);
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
  await runReceiptRestoration();
  await runIndependentReceipts();
  if (!fixture) {
    await runExitTyping();
    await runTyping();
  }
  return results;
};
