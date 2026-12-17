'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async ({ win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut,
  exact, save, screenshot, fixture }) => {
  const heading = 'Markaloo Visual Stress Document';
  const repeated = 'Duplicate target: review this block without touching its identical neighbor.';
  const small = `# ${heading}\n\n## Beginning checkpoint\n\n${repeated}\n\n${repeated}\n\n## Tables\n\n` +
    '| A | B |\n|---|---|\n| x | y |\n\n## Diagrams\n\n```mermaid\ngraph TD\nA --> B\n```\n\n### Beginning notes 001\n';
  const bytes = fixture ? fs.readFileSync(fixture) : Buffer.from(small);
  if (fixture) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
      fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset));
    }
  }
  const source = bytes.toString('utf8');
  const file = path.join(evidence, 'cross-block-arrows.md');
  fs.writeFileSync(file, bytes);
  const at = (offset, item = null, code = false) =>
    `window.arrowTest.host(${offset},${q(item)},${code})`;
  const first = source.indexOf(repeated, source.indexOf('## Beginning checkpoint'));
  const second = source.indexOf(repeated, first + repeated.length);
  const tables = source.indexOf('## Tables\n', second);
  const diagrams = source.indexOf('## Diagrams\n', tables);
  const notes = source.indexOf('### Beginning notes 001', diagrams);
  const checkpoint = source.indexOf('## Beginning checkpoint');
  assert.ok(checkpoint > 0 && first > checkpoint && second > first && tables > second && diagrams > tables && notes > diagrams);
  const ready = () => waitPage('the native Visual projection owns the exact draft',
    'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent() && !readingRenderCompletion');
  await open(file, heading);
  await ready();
  await page(`window.arrowTest = (${installArrowWitnesses.toString()})(); true`);
  const call = (name, args) => page(`window.arrowTest.${name}(${args})`);
  const focus = async (offset, head, { item = null, code = false, end = head } = {}) => {
    await call('focus', `${at(offset, item, code)},${head},${end}`);
    await frame();
  };
  const key = async (name, ...mods) => {
    shortcut(name, ...mods);
    await frame();
  };
  const observations = [];
  const caret = async (label, from, head, item = null, collapsed = true) => {
    const observed = await call('caret', '');
    observations.push({ label, ...observed });
    assert.ok(observed.focus && observed.owns && observed.collapsed === collapsed &&
      observed.map?.from === from && (observed.map.item ?? null) === item &&
      (head == null || observed.map.head === head), `${label}: ${q(observed)}`);
    return observed.map.head;
  };
  const results = [];
  const scenario = async (name, task) => {
    try {
      await task();
      console.log(`PASS ${name}`);
      results.push(true);
    } catch (error) {
      console.log(`FAIL ${name}  -> ${error.stack}`);
      results.push(false);
    }
  };
  const unchanged = async (draft = source) => {
    assert.equal(await exact(), draft);
    assert.equal(await page('hasUnsavedChanges'), false);
  };
  const focusFirst = head => focus(first, head);
  const length = repeated.length;

  await scenario('Visual arrows preserve intra-host motion, modifiers and selection', async () => {
    await focusFirst(1);
    await key('Right');
    await caret('native Right inside prose', first, 2);
    await key('Left');
    await caret('native Left inside prose', first, 1);
    await focusFirst(length);
    await key('Left', 'Control');
    assert.ok(await caret('modified Left stays in host', first) < length);
    await focusFirst(length);
    await key('Right', 'Shift');
    await caret('modified Right stays in host', first, length);
    await focus(first, length - 2, { end: length });
    await caret('selection setup', first, length, null, false);
    await key('Right');
    await caret('native collapse stays in host', first, length);
    await unchanged();
  });
  await scenario('Visual arrows cross paragraphs and headings in both directions', async () => {
    await focusFirst(length);
    await key('Right');
    await caret('identical next paragraph', second, 0);
    await key('Left');
    await caret('previous paragraph end', first, length);
    await key('Down');
    await caret('Down to second paragraph', second, length);
    await key('Down');
    await caret('Down to heading', tables, 'Tables'.length);
    await key('Up');
    await caret('Up from heading', second, length);
    await focusFirst(0);
    await key('Up');
    await caret('Up to preceding heading', checkpoint, 0);
  });
  await scenario('Visual arrows preserve the vertical column across writing hosts', async () => {
    await focusFirst(29);
    await key('Down');
    await caret('Down in matching paragraph', second, 29);
    await key('Up');
    await caret('Up in matching paragraph', first, 29);
  });
  await scenario('Visual arrows skip Table and Mermaid atoms without editing them', async () => {
    assert.deepEqual(await page(`['table','.mermaid-container'].map(selector =>
      [...viewer.querySelectorAll(selector)].some(element => element.checkVisibility()))`), [true, true]);
    await focus(tables, 0);
    await key('Down');
    await caret('Down over tables', diagrams, 0);
    await key('Down');
    await caret('Down over Mermaid', notes, 0);
    await key('Up');
    await caret('Up over Mermaid', diagrams, 0);
    await key('Up');
    await caret('Up over tables', tables, 0);
    await focus(tables, 'Tables'.length);
    await key('Right');
    await caret('Right over tables', diagrams, 0);
    await key('Left');
    await caret('Left over tables', tables, 'Tables'.length);
    await unchanged();
    await screenshot('arrows-past-atoms.png');
  });
  await scenario('Visual Down preserves the destination soft-wrap affinity', async () => {
    const origin = at(first), destination = at(second);
    await call('narrow', destination);
    try {
      const rows = await call('rows', destination);
      assert.ok(rows.length >= 3, q(rows));
      await focusFirst(65);
      const startX = await call('x', origin);
      assert.ok(startX > rows[0].right + 4, q({ startX, rows }));
      await key('Down');
      await caret('handoff reaches wrapped destination', second, rows[1].start);
      assert.equal(await call('lineStart', destination), 0, 'landing uses the first row end, not row two start');
      await focusFirst(65);
      await key('Down');
      await key('Down');
      await caret('next Down stays in destination', second);
      assert.equal(await call('lineStart', destination), rows[1].start, 'next Down reaches row two, not row three');
      await screenshot('arrows-wrapped-destination.png');
    } finally {
      await call('restore', destination);
    }
    await unchanged();
  });
  await scenario('Visual Up enters the final wrapped row before moving to its neighbor', async () => {
    const destination = at(first);
    await call('narrow', destination);
    await call('indent', destination);
    try {
      const rows = await call('rows', destination);
      assert.ok(rows.length >= 3, q(rows));
      await focus(second, 0);
      assert.ok(await call('x', at(second)) < rows.at(-1).left - 4, q(rows));
      await key('Up');
      await caret('handoff reaches final row start', first, rows.at(-1).start);
      assert.equal(await call('lineStart', destination), rows.at(-1).start);
      await focus(second, 0);
      await key('Up');
      await key('Up');
      await caret('next Up reaches the penultimate row start', first, rows.at(-2).start);
    } finally {
      await call('restore', destination);
    }
    await unchanged();
  });
  await scenario('Visual arrows keep the preferred column through a short block', async () => {
    await focusFirst(54);
    await key('Down');
    await caret('first full paragraph at preferred column', second, 54);
    await key('Down');
    await caret('heading clamps to end', tables, 'Tables'.length);
    await key('Up');
    await caret('Up recovers original column', second, 54);
    await key('Up');
    await caret('another Up holds the column', first, 54);
    await unchanged();
  });
  await scenario('Visual arrows use the RTL glyph edge at a soft-wrap handoff', async () => {
    const origin = at(second), destination = at(first);
    for (const rtl of [false, true]) {
      await call('narrow', `${origin},${rtl}`);
      await call('direction', `${destination},${rtl}`);
      try {
        const rows = await call('rows', origin);
        assert.ok(rows.length >= 3, q(rows));
        await focus(second, rows[1].start - 1);
        await key('End');
        await caret('first row end shares the wrap offset', second, rows[1].start);
        const hits = await call('edgeOffsets', `${destination},${q(rows[0])}`);
        assert.ok(hits.left != null && hits.right != null && Math.abs(hits.left - hits.right) > 5, q(hits));
        await key('Up');
        await caret(rtl ? 'RTL logical end uses the left glyph edge' : 'LTR logical end uses the right glyph edge',
          first, rtl ? hits.left : hits.right);
        if (rtl) await screenshot('arrows-rtl-handoff.png');
      } finally {
        await call('restore', origin);
        await call('restore', destination);
      }
    }
    await unchanged();
  });
  await scenario('Visual arrows keep exact insertion, Undo, Redo, Save and reopen authority', async () => {
    const insert = 'Arrow proof ';
    const edited = source.slice(0, second) + insert + source.slice(second);
    await focusFirst(length);
    await key('Right');
    await caret('writing target is the second source offset', second, 0);
    // Use the native beforeinput path rather than writing to the contenteditable DOM.
    await win.webContents.insertText(insert);
    await waitPage('insertion reaches exact source', `window.CustomTabs.snapshotExactEditorContent().slice(${second},${second + insert.length})===${q(insert)}`);
    assert.equal(await exact(), edited);
    assert.deepEqual(fs.readFileSync(file), bytes);
    await key('Z', 'Control');
    assert.equal(await exact(), source);
    await key('Y', 'Control');
    assert.equal(await exact(), edited);
    await save(edited, file);
    await close(file);
    await open(file, heading);
    await ready();
    await unchanged(edited);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(edited));
    await screenshot('arrows-saved-reopened.png');
  });

  async function close(owned) {
    assert.equal(await page('currentFilePath'), owned);
    if (await page('hasUnsavedChanges')) await save(await exact(), owned);
    if (await page('isEditMode')) await click(action('done'));
    await waitPage('owned tab can close', '!isEditMode && !hasUnsavedChanges && !pendingSaves.size');
    await pointer('.tab.active .tab-close');
    await waitPage('owned tab closed', `currentFilePath!==${q(owned)}`);
  }
  await close(file);
  const prose = 'wrap across ordinary lines '.repeat(60).trimEnd();
  const code = '\nconst first = 1;\n\nconst last = 2;\n\n';
  const codeEnd = code.length - 1; // The caret on the final painted blank row precedes its newline.
  const shortWrap = `${'a'.repeat(20)} q ${'b'.repeat(20)}`;
  const wideCode = `${'a'.repeat(400)}\nq\n${'b'.repeat(400)}`;
  const mixed = `${'M'.repeat(20)} **\u05d0** ABC`;
  const mixedNext = 'Following mixed-direction prose';
  const rtlStart = '\u05d0\u05d1\u05d2 ABC';
  const aboveScroll = 'Prose above a sideways scrolling fence has a wide enough column.';
  const scrollFence = `\`\`\`\nx\n${'y'.repeat(400)}\n\`\`\``;
  const nested = '- Outer **parent**\n  - Nested child\n    - Deeper child';
  const task = '- [ ] Follow the [middle link][middle] and follow this next section carefully.';
  const linkBefore = 'Before linked task', linkAfter = 'After linked task';
  const control = `# Arrow controls\n\n- First item\n-\n- Last item\n\nPlain after list\n\n${nested}\n\n` +
    `After nested\n\n${prose}\n\n\`\`\`js\n${code}\n\`\`\`\n\nAfter code\n\n${shortWrap}\n\n\`\`\`\n${wideCode}\n\`\`\`\n\n` +
    `${mixed}\n\n${mixedNext}\n\n${rtlStart}\n\n${aboveScroll}\n\n${scrollFence}\n\n` +
    `${linkBefore}\n\n${task}\n\n${linkAfter}\n\n[middle]: #arrow-controls\n`;
  const controls = path.join(evidence, 'cross-block-controls.md');
  fs.writeFileSync(controls, control);
  await open(controls, 'Arrow controls');
  await ready();
  const list = control.indexOf('- First'), plain = control.indexOf('Plain after list');
  const protectedList = control.indexOf(nested), afterNested = control.indexOf('After nested');
  const wrap = control.indexOf(prose), fenced = control.indexOf('```js'), afterCode = control.indexOf('After code');
  const short = control.indexOf(shortWrap);
  const wide = control.indexOf('```\n' + wideCode);
  const mixedFrom = control.indexOf(mixed), mixedNextFrom = control.indexOf(mixedNext);
  const rtlFrom = control.indexOf(rtlStart), aboveFrom = control.indexOf(aboveScroll), scrollFrom = control.indexOf(scrollFence);
  const wrapTarget = at(wrap);
  const wrapRows = () => call('rows', wrapTarget);
  const proveWrap = async () => {
    const rows = await wrapRows();
    assert.ok(rows.length > 2, q(rows));
    return rows;
  };
  await scenario('Visual arrows reach list items, empty items and temporary plain gaps', async () => {
    await focus(list, 10, { item: 0 });
    await key('Right');
    await caret('right reaches empty item', list, 0, 1);
    await key('Down');
    await caret('down leaves empty item', list, 0, 2);
    await key('Up');
    await caret('up returns to empty item', list, 0, 1);
    await key('Left');
    await caret('left reaches previous item end', list, 10, 0);
    for (const [name, from, item, head] of [['Up', list, 2, null], ['Down', plain, null, 0],
      ['Left', list, 2, 9], ['Right', plain, null, 0]]) {
      await focus(plain, 0);
      await key('Enter');
      await waitPage('an actual plain gap is focused', 'document.activeElement.matches("p.wysiwyg-gap[contenteditable=true]")');
      await key(name);
      await caret(`${name} leaves temporary gap`, from, head, item);
    }
    await unchanged(control);
  });
  await scenario('Visual arrows travel around a protected nested list in both directions', async () => {
    assert.equal(await page(`${at(protectedList)}.querySelectorAll('[contenteditable=true]').length`), 0);
    await focus(plain, 0);
    await key('Down');
    await caret('Down skips unmapped nested list', afterNested, 0);
    await key('Up');
    await caret('Up skips unmapped nested list', plain, 0);
    await unchanged(control);
  });
  await scenario('Visual arrows keep native wrapped prose and multiline code movement', async () => {
    const rows = await proveWrap();
    await focus(wrap, 4);
    await key('Down');
    const landed = await caret('Down stays in prose', wrap);
    assert.ok(landed > rows[1].start && landed < rows[2].start, q({ landed, rows }));
    await key('Up');
    await caret('Up returns to same column', wrap, 4);
    await key('End');
    await key('Down');
    const lineEnd = await caret('Down from a visual row end remains in prose', wrap);
    assert.ok(lineEnd > rows[1].start && lineEnd <= rows[2].start, q({ lineEnd, rows }));
    await focus(fenced, 4, { code: true });
    await key('Down');
    await caret('Down reaches blank code row', fenced, code.indexOf('\n\n') + 1);
    await key('Down');
    await caret('Down reaches code after blank row', fenced, code.indexOf('const last') + 3);
  });
  await scenario('Visual Down leaves the last wrapped row in one press', async () => {
    const rows = await proveWrap();
    await focus(wrap, rows.at(-1).start);
    await key('Down');
    await caret('one Down reaches leading blank code row', fenced, 0);
  });
  await scenario('Visual Down from the other side of a soft wrap stays native', async () => {
    const rows = await proveWrap();
    await focus(wrap, rows.at(-1).start - 1);
    await key('End');
    await caret('penultimate End at shared offset', wrap, rows.at(-1).start);
    const expected = await call('nativeMove', `${wrapTarget},'forward','line'`);
    await focus(wrap, rows.at(-1).start - 1);
    await key('End');
    await key('Down');
    await caret('Down from penultimate End matches native offset', wrap, expected);
  });
  await scenario('Visual Up respects both caret positions at the first soft wrap', async () => {
    const rows = await proveWrap();
    await focus(wrap, rows[1].start - 1);
    await key('End');
    await caret('End at first shared offset', wrap, rows[1].start);
    await key('Up');
    await caret('Up from first row end leaves prose', afterNested, 'After nested'.length);
    await focus(wrap, rows[1].start);
    await key('Up');
    await caret('Up from the next row start stays in prose', wrap, 0);
  });
  await scenario('Visual arrows leave blank code edge rows without losing the caret', async () => {
    await focus(fenced, 0, { code: true });
    await key('Up');
    await caret('Up from leading blank enters prose', wrap);
    await focus(fenced, code.lastIndexOf('const'), { code: true });
    await key('Down');
    await caret('Down visits the trailing authored blank', fenced, codeEnd);
    await key('Down');
    await caret('next Down leaves the trailing blank', afterCode);
    await focus(fenced, codeEnd, { code: true });
    await key('Down');
    await caret('Down from trailing authored blank enters paragraph', afterCode, 0);
    await key('Left');
    await caret('Left reaches last authored code endpoint', fenced, codeEnd);
    await key('Right');
    await caret('Right leaves code', afterCode, 0);
  });
  await scenario('Visual arrows keep the preferred column through a short wrap row', async () => {
    const target = at(short);
    await call('shortMiddle', target);
    try {
      const rows = await call('rows', target);
      assert.equal(rows.length, 3, q(rows));
      assert.ok(rows[1].right - rows[1].left < (rows[2].right - rows[2].left) / 4, q(rows));
      await focus(short, 14);
      await key('Down');
      await caret('Down clamps to short penultimate row', short, rows[2].start);
      await key('Down');
      await caret('next Down keeps the original column', short, rows[2].start + 14);
      await key('Up');
      await caret('Up returns to short row', short, rows[2].start);
      await key('Up');
      await caret('next Up keeps the original column', short, 14);
    } finally {
      await call('restore', target);
    }
    await unchanged(control);
  });
  await scenario('Visual arrows keep the code column when a short row scrolls', async () => {
    const target = at(wide, null, true);
    await focus(wide, 180, { code: true });
    const scroll = `${target}.closest('pre').scrollLeft`;
    await page(`${scroll} = 1000`);
    await frame();
    const before = await page(scroll);
    assert.ok(before > 500, 'code must actually be horizontally scrolled');
    await key('Down');
    await caret('scrolled code moves to the short row', wide, 402);
    assert.ok(await page(scroll) < before, 'short row must scroll left');
    await key('Down');
    await caret('next Down recovers content-relative column', wide, 403 + 180);
    await key('Up');
    await caret('Up returns to short row', wide, 402);
    await key('Up');
    await caret('next Up recovers content-relative column', wide, 180);
    await unchanged(control);
  });
  await scenario('Visual arrows leave an interior gap past the hidden list item', async () => {
    for (const name of ['Left', 'Up']) {
      await focus(list, 0, { item: 1 });
      await key('Enter');
      await waitPage('interior gap hides the previous empty list item',
        `document.activeElement.matches('.wysiwyg-gap') &&
        getComputedStyle(${at(list, 1)}).visibility==='hidden'`);
      await key(name);
      await caret(`${name} skips the hidden list item`, list, name === 'Left' ? 10 : null, 0);
    }
    await unchanged(control);
  });
  await scenario('Visual horizontal arrows traverse a multi-line gap before leaving', async () => {
    await focus(afterCode, 0);
    await key('Enter');
    await waitPage('first Enter opens a temporary gap', 'document.activeElement.matches(".wysiwyg-gap")');
    await key('Enter');
    await ready();
    const stop = offset => waitPage(`two-line gap caret at stop ${offset}`, `(() => {
      const gap = document.activeElement, selection = getSelection();
      return gap.matches('.wysiwyg-gap') && gap.childNodes.length === 2 &&
        selection.focusNode === gap && selection.focusOffset === ${offset};
    })()`, 3500);
    try {
      await stop(1);
      await key('Left');
      await stop(0);
      await key('Right');
      await stop(1);
      await key('Right');
      await caret('Right leaves only at the last gap stop', afterCode + 2, 0);
    } finally {
      await key('Z', 'Control');
      await ready();
      await unchanged(control);
    }
    await unchanged(control);
  });
  await scenario('Visual wrap navigation uses the Hebrew glyph edge in an LTR paragraph', async () => {
    const origin = at(mixedFrom), next = at(mixedNextFrom);
    await call('shortMiddle', origin);
    try {
      const rows = await call('rows', origin);
      assert.equal(rows.length, 2, q(rows));
      const [left, right] = await call('glyphEdges', `${origin},${rows[1].start}`);
      const hits = await call('edgeOffsets', `${next},${q({ left, right })}`);
      assert.ok(hits.left != null && hits.right != null && hits.left !== hits.right, q(hits));
      await focus(mixedFrom, rows[1].start);
      await caret('mixed run caret is at the Hebrew wrap start', mixedFrom, rows[1].start);
      await key('Down');
      await caret('Hebrew logical start uses the right edge', mixedNextFrom, hits.right);
    } finally {
      await call('restore', origin);
    }
    await unchanged(control);
  });
  await scenario('Visual horizontal arrows preserve native travel at a bidi endpoint', async () => {
    await focus(rtlFrom, 1);
    await page(`viewer.addEventListener('keydown', event => event.stopImmediatePropagation(), { capture: true, once: true }); true`);
    await key('Right');
    const expected = await caret('native Right stays inside the Hebrew run', rtlFrom);
    assert.ok(expected !== 1 && expected < 3, 'native Right genuinely moves within the run');
    await focus(rtlFrom, 1);
    await key('Right');
    await caret('one Right matches the native position in the bidi run', rtlFrom, expected);
    await focus(rtlFrom, 0);
    await page(`viewer.addEventListener('keydown', event => event.stopImmediatePropagation(), { capture: true, once: true }); true`);
    await key('Left');
    const native = await caret('native Left from offset zero', rtlFrom);
    await focus(rtlFrom, 0);
    await key('Left');
    if (native) await caret('Left preserves native travel from a logical endpoint', rtlFrom, native);
    else await caret('Left transfers only after native travel stops', mixedNextFrom, mixedNext.length);
    await unchanged(control);
  });
  await scenario('Visual arrow handoff back to prose keeps the original viewport column', async () => {
    await focus(aboveFrom, 43);
    const scroll = `${at(scrollFrom, null, true)}.closest('pre').scrollLeft`;
    await page(`${scroll} = 1000`);
    await frame();
    assert.ok(await page(scroll) > 500, 'code must actually be horizontally scrolled');
    await key('Down');
    await caret('Down enters the short first code row', scrollFrom, 1);
    assert.ok(await page(scroll) < 500, 'entering the short row must scroll left');
    await key('Up');
    await caret('Up returns to the original prose column', aboveFrom, 43);
    await unchanged(control);
  });
  await scenario('Visual two Downs recover the prose column on a previously scrolled code row', async () => {
    const target = at(scrollFrom, null, true);
    const scroll = `${target}.closest('pre').scrollLeft`;
    await focus(aboveFrom, 43);
    await caret('two-Down sequence starts at the prose source offset', aboveFrom, 43);
    const x = await call('x', at(aboveFrom));
    await page(`${scroll} = 1000`);
    await frame();
    const before = await page(scroll);
    assert.ok(before > 500, 'fence starts horizontally scrolled');

    await key('Down');
    await caret('first Down reaches the end of the short code row', scrollFrom, 1);
    const revealed = await page(scroll);
    assert.ok(before - revealed > 500, 'first Down reveals the short row');
    const start = 2; // The long row starts after "x\n" in the mapped code source.
    const geometry = await call('codeColumn', `${target},${start},${x}`);
    observations.push({ label: 'two-Down column oracle', x, before, revealed, ...geometry });
    assert.equal(geometry.text, 'x\nyyy');
    assert.ok(geometry.unwrapped && geometry.visible && geometry.offset > start + 5 &&
      geometry.distance < geometry.advance / 2 - 0.25, q(geometry));

    await key('Down');
    await caret('second Down reaches the original prose column in code source', scrollFrom, geometry.offset);
    assert.ok(Math.abs(await call('x', target) - x) <= geometry.advance / 2,
      'second Down paints the caret at the departing prose column');
    await unchanged(control);
    await screenshot('arrows-scrolled-code-column.png');
  });
  await scenario('Visual vertical arrows use different rows across writable runs beside a protected link', async () => {
    const taskFrom = control.indexOf(task), item = `${at(taskFrom)}.firstElementChild`;
    const spans = `window.arrowTest.listSpans(${at(taskFrom)})`;
    const leading = `${spans}[0]`, trailing = `${spans}[1]`;
    const taskRows = (span) => call('rows', span);
    const focusRun = async span => {
      await call('focus', `${span},3,3`);
      await frame();
    };
    const checkSharedRow = async () => {
      const structure = await page(`(() => {
        const link = ${item}.querySelector('a');
        return [link.textContent, link.isContentEditable, ${spans}.length];
      })()`);
      assert.deepEqual(structure, ['middle link', false, 2]);
      const left = await taskRows(leading), right = await taskRows(trailing);
      assert.equal(left[0].top, right[0].top, 'the protected link splits one painted row');
      return right;
    };
    assert.equal((await checkSharedRow()).length, 1, 'the trailing run ends on that same row');
    await focusRun(leading);
    await key('Down');
    await caret('Down does not move sideways through a link', control.indexOf(linkAfter));
    await focusRun(trailing);
    await key('Up');
    await caret('Up does not move sideways through a link', control.indexOf(linkBefore));

    await call('limitWidth', item);
    try {
      const rows = await checkSharedRow();
      assert.ok(rows.length > 1, 'the trailing run also paints a lower row');
      await focusRun(leading);
      await key('Down');
      const observed = await call('caret', '');
      observations.push({ label: 'Down enters the trailing run on its next row', ...observed });
      assert.ok(observed.focus && observed.owns && observed.collapsed && observed.map?.from === taskFrom &&
        observed.map.listTextRun === 1 && await call('lineStart', trailing) === rows[1].start, q(observed));
    } finally {
      await call('restore', item);
    }
    await unchanged(control);
  });
  assert.deepEqual(fs.readFileSync(controls), Buffer.from(control));

  await scenario('Visual End and Down reach exact nested list text runs and preserve Save authority', async () => {
    await close(controls);
    const before = 'Plain before', after = 'After nested';
    const names = ['Outer parent', 'Nested child', 'Deeper child'];
    const seed = `${before}\n\n- ${names[0]}\n  - ${names[1]}\n    - ${names[2]}\n\n${after}`;
    const seedAt = fixture ? source.indexOf(repeated, source.indexOf('## Middle checkpoint')) : source.length + 1;
    if (fixture) assert.equal(seedAt, 355456, 'P seed replaces the Middle checkpoint duplicate only');
    const seeded = fixture ? source.slice(0, seedAt) + seed + source.slice(seedAt + repeated.length) :
      `${source}\n${seed}\n`;
    const seededBytes = Buffer.from(seeded);
    if (fixture) assert.equal(createHash('sha256').update(seededBytes).digest('hex'),
      '2946589c5471c2eb7551b70f7aed999838c559428c8d54dcea1759af6170b14d');
    const seededFile = path.join(evidence, 'cross-block-list-spans.md');
    fs.writeFileSync(seededFile, seededBytes);
    await open(seededFile, heading);
    await ready();
    const listFrom = seedAt + before.length + 2;
    const afterFrom = seedAt + seed.lastIndexOf(after);
    const spans = `window.arrowTest.listSpans(${at(listFrom)})`;
    const texts = () => page(`${spans}.map(el => el.textContent)`);
    assert.deepEqual(await texts(), names, 'all three source-backed spans are mounted before key input');
    const runCaret = async (label, run, head, text = names[run]) => {
      const observed = await call('caret', '');
      observations.push({ label, ...observed });
      assert.deepEqual({ ...observed, map: observed.map && {
        from: observed.map.from, listTextRun: observed.map.listTextRun,
        anchor: observed.map.anchor, head: observed.map.head,
      } }, {
        active: text, focus: true, owns: true, collapsed: true,
        map: { from: listFrom, listTextRun: run, anchor: head, head },
      });
    };
    const start = async () => {
      await focus(seedAt, 3);
      await key('End');
      await caret('End stays at the end of Plain before', seedAt, before.length);
    };
    await start();
    const x = await call('x', at(seedAt));
    const positions = await call('nearestListOffsets', `${spans},${x}`);
    const [afterHead] = await call('nearestListOffsets', `[${at(afterFrom)}],${x}`);
    assert.ok(positions[0] > 0 && positions[0] < names[0].length, 'P starts within the first list row');
    for (const [run, head] of positions.entries()) {
      await key('Down');
      await runCaret(`Down ${run + 1} reaches ${names[run]}`, run, head);
    }
    await key('Down');
    await caret('Down after all three runs recovers the prose column', afterFrom, afterHead);
    for (const [run, head] of [...positions.entries()].reverse()) {
      await key('Up');
      await runCaret(`Up returns to ${names[run]}`, run, head);
    }
    await key('Up');
    await caret('Up returns to the original prose column', seedAt, before.length);
    await unchanged(seeded);

    await focus(seedAt, 0);
    for (const [run] of names.entries()) {
      await key('Down');
      await runCaret(`Far-left column clamps to run ${run} start`, run, 0);
    }
    const origin = at(seedAt);
    await call('indent', origin);
    try {
      await start();
      const right = await call('x', origin);
      assert.deepEqual(await call('nearestListOffsets', `${spans},${right}`), names.map(text => text.length));
      for (const [run, text] of names.entries()) {
        await key('Down');
        await runCaret(`Far-right column clamps to run ${run} end`, run, text.length);
      }
    } finally {
      await call('restore', origin);
    }
    await unchanged(seeded);

    await start();
    await key('Down');
    await runCaret('End/Down owns the insertion target', 0, positions[0]);
    const insertAt = listFrom + 2 + positions[0];
    const edited = seeded.slice(0, insertAt) + 'X' + seeded.slice(insertAt);
    const editedName = names[0].slice(0, positions[0]) + 'X' + names[0].slice(positions[0]);
    const started = Date.now();
    await win.webContents.insertText('X');
    await ready();
    assert.equal(await exact(), edited);
    await runCaret('X advances the mapped run offset', 0, positions[0] + 1, editedName);
    assert.deepEqual(fs.readFileSync(seededFile), seededBytes);
    await key('Z', 'Control');
    await ready();
    await unchanged(seeded);
    await runCaret('Undo restores the mapped run offset', 0, positions[0]);
    await key('Y', 'Control');
    await ready();
    assert.equal(await exact(), edited);
    await runCaret('Redo restores the edited run offset', 0, positions[0] + 1, editedName);
    const saveStarted = Date.now();
    await save(edited, seededFile);
    const saved = fs.readFileSync(seededFile);
    const saveMs = Date.now() - saveStarted;
    await close(seededFile);
    const reopenStarted = Date.now();
    await open(seededFile, heading);
    await ready();
    const reopenMs = Date.now() - reopenStarted;
    await unchanged(edited);
    assert.deepEqual(await texts(), [editedName, ...names.slice(1)]);
    await start();
    const reopenedX = await call('x', at(seedAt));
    const reopenedPositions = await call('nearestListOffsets', `${spans},${reopenedX}`);
    for (const [run, head] of reopenedPositions.entries()) {
      await key('Down');
      await runCaret(`Reopened source map reaches run ${run}`, run, head, run ? names[run] : editedName);
    }
    assert.deepEqual(fs.readFileSync(seededFile), saved);
    console.log(`C04 saved ${saved.length} bytes SHA256 ${createHash('sha256').update(saved).digest('hex')}; ` +
      `UTF-16 insertion ${insertAt}; edit/history/save/reopen ${Date.now() - started}ms, Save ${saveMs}ms, reopen ${reopenMs}ms`);
    await screenshot('arrows-nested-list-reopened.png');
  });
  fs.writeFileSync(path.join(evidence, 'cross-block-caret.json'), JSON.stringify(observations, null, 2));
  return results;
};

function installArrowWitnesses() {
  const at = (element, offset) => {
    if (offset > element.textContent.length) throw new Error('Invalid text offset: ' + offset);
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let point = [element, 0];
    for (let node; (node = walker.nextNode());) {
      if (offset < node.length) return [node, offset];
      point = [node, node.length];
      offset -= node.length;
    }
    return point;
  };
  const offsetOf = (el, node, offset) => {
    const prefix = document.createRange();
    prefix.setStart(el, 0);
    prefix.setEnd(node, offset);
    return prefix.toString().length;
  };
  const rect = (el, start, end = start) => {
    const range = document.createRange();
    range.setStart(...at(el, start));
    range.setEnd(...at(el, end));
    return range.getBoundingClientRect();
  };
  const style = new WeakMap();
  const customize = (el, properties) => {
    if (!style.has(el)) style.set(el, el.getAttribute('style'));
    Object.assign(el.style, properties);
  };
  return {
    host(from, item, code) {
      const root = visualRendered.blocks.find(block => block.from === from)?.body;
      if (!root) throw new Error('Missing rendered source block ' + from);
      return code ? root.querySelector('code') : item === null ? root : root.children[item];
    },
    listSpans(root) {
      return [...root.querySelectorAll('li > span[contenteditable=true]')];
    },
    nearestListOffsets(spans, x) {
      return spans.map(el => {
        const bounds = rect(el, 0, el.textContent.length);
        const offsets = Array.from({ length: el.textContent.length + 1 }, (_, i) => rect(el, i));
        if (offsets.some(point => !point.height || point.top !== bounds.top)) throw new Error('Expected one painted list row');
        return offsets.reduce((a, b, i) => Math.abs(b.left - x) < Math.abs(offsets[a].left - x) ? i : a, 0);
      });
    },
    focus(el, offset, end) {
      if (!el.isContentEditable) throw new Error('Unbound writing host: ' + el.textContent.slice(0, 30));
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.focus({ preventScroll: true });
      getSelection().setBaseAndExtent(...at(el, offset), ...at(el, end));
    },
    caret() {
      const selection = getSelection(), el = document.activeElement;
      return { focus: el.isContentEditable, owns: el.contains(selection.focusNode),
        collapsed: selection.isCollapsed, active: el.textContent.slice(0, 80),
        map: visualSurface.captureHistoryCaret() };
    },
    narrow(el, rtl = false) {
      customize(el, { font: '16px/24px monospace', width: '17ch', overflowWrap: 'anywhere',
        wordBreak: 'break-all', direction: rtl ? 'rtl' : 'ltr', unicodeBidi: 'bidi-override',
        marginLeft: rtl ? 'auto' : '0' });
    },
    direction(el, rtl) {
      customize(el, { font: '16px/24px monospace', direction: rtl ? 'rtl' : 'ltr',
        unicodeBidi: 'bidi-override' });
    },
    shortMiddle(el) {
      customize(el, { font: '16px/24px monospace', width: '20ch', overflowWrap: 'normal', wordBreak: 'normal' });
    },
    indent(el) {
      customize(el, { marginLeft: '120px' });
    },
    limitWidth(el) {
      customize(el, { maxWidth: '38ch' });
    },
    restore(el) {
      const original = style.get(el);
      if (original === null) el.removeAttribute('style');
      else el.setAttribute('style', original);
      style.delete(el);
    },
    rows(el) {
      const rows = [];
      for (let i = 0; i < el.textContent.length; i++) {
        const { left, right, top } = rect(el, i, i + 1);
        const prev = rows.at(-1);
        if (prev?.top === top) {
          prev.left = Math.min(prev.left, left);
          prev.right = Math.max(prev.right, right);
        } else rows.push({ top, start: i, left, right });
      }
      return rows;
    },
    x(el) {
      const { focusNode, focusOffset } = getSelection();
      return rect(el, offsetOf(el, focusNode, focusOffset)).left;
    },
    codeColumn(el, start, x) {
      const first = rect(el, start, start + 1);
      const last = rect(el, start + 399, start + 400);
      const advance = first.width;
      const offset = start + Math.round((x - first.left) / advance);
      const pre = el.closest('pre');
      const left = pre.getBoundingClientRect().left + pre.clientLeft * pre.currentCSSZoom;
      return { text: el.textContent.slice(0, 5), advance, offset,
        distance: Math.abs(rect(el, offset).left - x),
        unwrapped: first.top === last.top && x > first.right && x < last.left,
        visible: x > left + 1 && x < left + pre.clientWidth * pre.currentCSSZoom - 1 };
    },
    glyphEdges(el, start) {
      const { left, right } = rect(el, start, start + 1);
      return [left, right];
    },
    lineStart(el) {
      const selection = getSelection();
      selection.modify('move', 'backward', 'lineboundary');
      return document.activeElement === el ? offsetOf(el, selection.focusNode, selection.focusOffset) : null;
    },
    nativeMove(el, direction, granularity) {
      const selection = getSelection();
      selection.modify('move', direction, granularity);
      return document.activeElement === el ? offsetOf(el, selection.focusNode, selection.focusOffset) : null;
    },
    edgeOffsets(el, { left, right }) {
      const bounds = rect(el, 0, 1);
      const hit = x => {
        const found = document.caretRangeFromPoint(x, (bounds.top + bounds.bottom) / 2);
        return el.contains(found?.startContainer) ? found.startOffset : null;
      };
      return { left: hit(left + 0.25), right: hit(right - 0.25) };
    },
  };
}
