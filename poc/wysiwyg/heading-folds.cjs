'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const q = JSON.stringify;

module.exports = async ({ win, evidence, action, open, page, frame, wait, waitPage, pointer, click, shortcut,
  exact, save, screenshot, stress, menu }) => {
  const results = [];
  const check = (condition, name, detail) => {
    console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${condition ? '' : '  -> ' + q(detail)}`);
    results.push(condition);
  };
  const body = at => `visualRendered?.blocks.find(block => block.from === ${at})?.body`;
  const openSource = async (label, text, visual = true) => {
    const file = path.join(evidence, `${label}.md`);
    fs.writeFileSync(file, text);
    await open(file, /^# (.+)/u.exec(text)[1], { visual });
    await settle(text, visual);
    return file;
  };
  const settle = (text, visual = false) => wait('settled exact source and presentation', () =>
    page(`!readingRenderCompletion && previewDebounceTimer === null &&
      (isEditMode ? CustomTabs.snapshotExactEditorContent() : CustomTabs.getActiveTab()?.content) === ${q(text)} &&
      ${visual ? `visualRendered?.source === ${q(text)}` :
        `mountedHeadingFolds?.snapshot.source === ${q(text.replace(/\r\n/g, '\n'))}`}`), 24000);
  const locate = (value, start = 0) => {
    const at = value.text.indexOf(value.find, start);
    assert.ok(at >= 0);
    return at;
  };
  const focus = (at, start, end = start) => page(`(() => {
    const node = ${body(at)}, text = node?.firstChild;
    if (!node?.isContentEditable || text?.nodeType !== Node.TEXT_NODE ||
        text.length < Math.max(${start}, ${end})) throw new Error('Unproved Visual text anchor');
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    node.focus({ preventScroll: true });
    getSelection().setBaseAndExtent(text, ${start}, text, ${end});
  })()`);
  const style = async kind => {
    const menu = action('style');
    await frame();
    await pointer(menu, { scroll: false });
    await waitPage('native Style picker is open', `document.querySelector(${q(menu)}).matches(':open')`);
    await pointer(`${menu} option[value=${kind}]`, { scroll: false });
  };
  const by = (text, ordinal = 0) =>
    `[...viewer.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(h => h.textContent === ${q(text)})[${ordinal}]`;
  const inspect = expr => page(`(() => {
    const h = ${expr};
    const wrapper = h && readingCollapsibleSections.get(h)?.section;
    if (!wrapper || h.nextElementSibling !== wrapper) throw new Error('Missing owned heading section');
    return { id: h.id, tag: h.tagName, folded: h.classList.contains('collapsed'),
      wrapper: wrapper.classList.contains('collapsed'), body: wrapper.firstElementChild?.textContent,
      quote: !!h.closest('blockquote'), toc: tocEntries.some(row => row.header === h &&
        row.item.dataset.headerId === h.id), visible: wrapper.getBoundingClientRect().height > 0 };
  })()`);
  const toggle = async (expr, folded) => {
    const before = await inspect(expr);
    assert.equal(before.folded, !folded, 'fold toggle must start in the opposite state');
    await page(`(${expr}).click()`);
    const after = await inspect(expr);
    assert.equal(after.folded, folded);
    assert.equal(after.wrapper, folded);
    return after;
  };
  const advanced = async () => {
    await click(action('advanced'));
    await waitPage('Advanced source active', `markdownEditor.getClientRects().length && !readingRenderCompletion`);
  };
  const replaceSource = async (from, to, insert) => {
    await page(`markdownEditor.focus(); markdownEditor.setSelectionRange(${from}, ${to});`);
    if (insert) await win.webContents.insertText(insert);
    else shortcut('Backspace');
    await frame();
  };
  const activeTab = () => page('CustomTabs.getActiveTab().id');
  const closeBackground = async (file, id) => {
    assert.notEqual(await activeTab(), id, 'close target is a real background tab');
    await page(`(() => {
      const tab = [...document.querySelectorAll('.tab')].find(item => item.title === ${q(file)});
      if (!tab || tab.classList.contains('active')) throw new Error('Wrong close owner');
      tab.querySelector('.tab-close').click();
    })()`);
    await waitPage('background tab retired', `!CustomTabs.getTabs().some(t => t.id === ${q(id)})`);
  };

  if (menu) {
    const source = '# Menu fixture\n\n## Alpha\n\nAlpha body.\n\n## Beta\n\nBeta body.\n';
    await openSource('collapse-menu', source);
    const sides = [by('Alpha'), by('Beta')];
    const foldState = () => Promise.all(sides.map(inspect));
    const redraw = async changed => {
      await page(`renderMarkdown(${q(changed)}, 'full'); void 0`);
      await waitPage('the changed menu fixture is painted', `!readingRenderCompletion &&
        mountedHeadingFolds?.snapshot.source === ${q(changed)}`);
    };
    const initial = await foldState();
    assert.ok(initial.every(row => !row.folded && row.visible && row.toc));
    await page(`document.getElementById('collapseAllBtn').click()`);
    assert.ok((await foldState()).every(row => row.folded && row.wrapper && !row.visible));
    check(await page(`[${sides.join(',')}].every(isHeadingCollapsed)`),
      'Collapse All records state under the same key the renderer reads');
    await redraw(source.replace('Beta body.', 'Updated body.'));
    check((await foldState()).every((row, i) => row.id === initial[i].id && row.toc && row.folded &&
      row.wrapper && !row.visible), 'Collapse All survives a re-render instead of silently unwinding');

    await openSource('expand-menu', source);
    await page(`document.getElementById('collapseAllBtn').click();
      [${sides.join(',')}].forEach(heading => { headingFoldIdentity(heading).collapsed = true; });`);
    // Seed identities independently so the Collapse mutant cannot mask a broken Expand action.
    assert.ok((await foldState()).every(row => row.folded && row.wrapper && !row.visible));
    assert.equal(await page(`[${sides.join(',')}].every(isHeadingCollapsed)`), true);
    await page(`document.getElementById('expandAllBtn').click()`);
    assert.ok((await foldState()).every(row => !row.folded && !row.wrapper && row.visible));
    await redraw(source.replace('Alpha body.', 'Updated body.'));
    check((await foldState()).every((row, i) => row.id === initial[i].id && row.toc &&
      !row.folded && !row.wrapper && row.visible), 'Expand All likewise survives a re-render');
    return results;
  }

  if (!stress) {
    const title = '# Identity fixture\r\n\r\n';
    const first = '## Same\r\n\r\nFirst body.\r\n\r\n';
    const second = '## Same\r\n\r\nSecond body.\r\n\r\n';
    const tail = '## Untouched\r\n\r\nStable body.\r\n\r\n> ## Same\r\n>\r\n> Quoted body.\r\n>\r\n> Quoted context.\r\n';
    const start = title + first + second + tail;
    const file = await openSource('duplicates', start);
    const owner = await activeTab();
    const one = await inspect(by('Same'));
    const two = await toggle(by('Same', 1), true);
    const quoted = await toggle(by('Same', 2), true);
    const untouched = await toggle(by('Untouched'), true);
    assert.deepEqual([one.body, two.body, quoted.body, quoted.quote],
      ['First body.', 'Second body.', 'Quoted body.', true]);
    assert.equal(new Set([one.id, two.id, quoted.id]).size, 3);

    const ranked = start.replace('## Same', '### Same');
    const rankedAgain = start.replace('## Same', '#### Same');
    await toggle(by('Same'), true);
    await toggle(by('Same', 1), false);
    const duplicatesInOrder = async tag => {
      const live = [await inspect(by('Same')), await inspect(by('Same', 1))];
      return live[0].id === one.id && live[0].tag === tag && live[0].toc &&
        live[0].folded && live[0].wrapper && live[1].id === two.id && live[1].tag === 'H2' &&
        live[1].toc && !live[1].folded && !live[1].wrapper;
    };
    await focus(title.length, 4, 1);
    await style('h3');
    await settle(ranked, true);
    check(await duplicatesInOrder('H3'), 'Visual rank preserves the correct duplicate and TOC target');
    // Both history stops must be drafts; the saved baseline would mask a missing Undo checkpoint.
    await focus(title.length, 4, 1);
    await style('h4');
    await settle(rankedAgain, true);
    assert.equal(await duplicatesInOrder('H4'), true, 'the second local rank carries the original duplicate fold');
    await advanced();
    await click('#undoButton');
    await settle(ranked);
    check(await duplicatesInOrder('H3'), 'Advanced Undo preserves separate duplicate folds after a Visual rank edit');
    await click('#redoButton');
    await settle(rankedAgain);
    check(await duplicatesInOrder('H4'), 'Advanced Redo preserves both duplicate folds, wrappers and TOC targets');
    await click('#undoButton');
    await settle(ranked);
    await click('#undoButton');
    await settle(start);
    if ((await inspect(by('Same'))).folded) await toggle(by('Same'), false);
    if (!(await inspect(by('Same', 1))).folded) await toggle(by('Same', 1), true);

    const deleted = title + second + tail, lfTitle = title.replace(/\r\n/g, '\n');
    const formatted = deleted.replace('## Same', '## **Same**');
    const newerDraft = title + '## Draft replacement\r\n\r\nDraft-only body.\r\n\r\n' + tail;
    await save(formatted, file, async () => {
      await page(`markdownEditor.addEventListener('input', () => {
        window.foldSaveBeforePreview = previewDebounceTimer !== null && (${by('Same')}).nextElementSibling
          ?.firstElementChild?.textContent === 'First body.';
        markdownEditor.setSelectionRange(${lfTitle.length + 3}, ${lfTitle.length + 7});
        savedSelection = 'Same';
        applyMarkdownFormat('**');
        saveButton.click();
        window.foldSaveRequest = [...pendingSaves.keys()][0];
        replaceEditorSourceRange(${lfTitle.length}, ${formatted.replace(/\r\n/g, '\n').indexOf('## Untouched')},
          '## Draft replacement\\n\\nDraft-only body.\\n\\n');
        markdownEditor.dispatchEvent(new Event('input'));
        window.foldDraftState = {pending:pendingSaves.has(foldSaveRequest),snapshot:mountedHeadingFolds.snapshot.source,
          expected:${q(start.replace(/\r\n/g, '\n'))},prior:${q(rankedAgain.replace(/\r\n/g, '\n'))},
          saved:${q(formatted.replace(/\r\n/g, '\n'))},raw:markdownEditor.value,exact:CustomTabs.snapshotExactEditorContent(),
          generation:renderGeneration};
        window.foldDraftBeforeSavedPreview = foldDraftState.pending &&
          (foldDraftState.snapshot===foldDraftState.expected || foldDraftState.snapshot===foldDraftState.prior) &&
          foldDraftState.snapshot!==foldDraftState.saved;
      }, { once: true });`);
      await replaceSource(lfTitle.length, lfTitle.length + first.replace(/\r\n/g, '\n').length, '');
      assert.equal(await page('foldSaveBeforePreview'), true, 'CRLF Save was sent before the deleted-heading preview');
      assert.equal(await page('foldDraftBeforeSavedPreview'), true, 'the newer draft preceded Save settlement and paint: ' +
        JSON.stringify(await page('foldDraftState')));
      return page('foldSaveRequest');
    }, { newerDraft: true });
    await settle(newerDraft);
    await page('void changeCurrentDocumentEditor(false)');
    const confirm = '[data-dialog-choice="proceed"]';
    await waitPage('discard newer draft after the exact Save', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(formatted);
    const survivor = await inspect(by('Same'));
    check(survivor.id === two.id && survivor.folded && survivor.body === 'Second body.' &&
      (await inspect(by('Same', 1))).folded, 'Advanced delete-first preserves the surviving duplicate and quote', survivor);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(formatted));
    const savedHeading = await page(`window.preCloseFoldHeading = ${by('Same')}; !!preCloseFoldHeading`);
    assert.equal(savedHeading, true);
    const other = await openSource('other-owner', '# Other owner\n\n### Same\n\nSeparate body.\n');
    const otherId = await activeTab();
    assert.equal((await inspect(by('Same'))).folded, false);
    await closeBackground(file, owner);
    assert.equal(await activeTab(), otherId);
    assert.equal(await page('!preCloseFoldHeading.isConnected'), true);
    await open(file, 'Identity fixture');
    await settle(formatted, true);
    const reopened = [await inspect(by('Same')), await inspect(by('Same', 1)), await inspect(by('Untouched'))];
    check(reopened.every(row => row.folded && row.toc) &&
      reopened.map(row => row.id).join() === [two.id, quoted.id, untouched.id].join() &&
      await page(`${by('Same')} !== preCloseFoldHeading`),
    'background close and real reopen restore the saved duplicate, nested quote and untouched anchors', reopened);
    assert.equal(fs.readFileSync(other, 'utf8'), '# Other owner\n\n### Same\n\nSeparate body.\n');

    const discardFile = await openSource('discard', start);
    await toggle(by('Same', 1), true);
    await toggle(by('Untouched'), true);
    const quoteBeforeRedraw = await toggle(by('Same', 2), true);
    await advanced();
    await replaceSource(lfTitle.length, lfTitle.length + first.replace(/\r\n/g, '\n').length, '');
    await settle(deleted);
    const inserted = '## Same\n\nFirst body.\n\nDraft addition.\n\n';
    await replaceSource(lfTitle.length, lfTitle.length, inserted);
    const draft = title + inserted.replace(/\n/g, '\r\n') + second + tail;
    await settle(draft);
    assert.equal((await inspect(by('Same'))).body, 'First body.');
    assert.equal(await page(`viewer.textContent.includes('Draft addition.')`), true);
    const newDuplicate = await inspect(by('Same'));
    const retainedDuplicate = await inspect(by('Same', 1));
    check(!newDuplicate.folded && newDuplicate.visible && retainedDuplicate.folded && retainedDuplicate.toc,
      'prepending a duplicate leaves it expanded and keeps the original survivor folded',
    { newDuplicate, retainedDuplicate });
    if (!newDuplicate.folded) await toggle(by('Same'), true);
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('document-owned discard confirmation', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(start);
    const discarded = [await inspect(by('Same')), await inspect(by('Same', 1)), await inspect(by('Untouched'))];
    check(discarded[0].body === 'First body.' && !discarded[0].folded && discarded.slice(1).every(row => row.folded),
      'Discard restores the originally expanded duplicate without losing untouched folds', discarded);
    assert.deepEqual(fs.readFileSync(discardFile), Buffer.from(start));
    await page(`window.originalQuotedHeading = ${by('Same', 2)};`);
    const disjoint = start.replace('First body.', 'Preface changed.').replace('Quoted body.', 'Quote changed.');
    await page(`renderMarkdown(${q(disjoint)}, 'full'); void 0`);
    await waitPage('disjoint render is admitted', `!readingRenderCompletion &&
      viewer.textContent.includes('Preface changed.') && viewer.textContent.includes('Quote changed.')`);
    const quoteAfterRedraw = await inspect(by('Same', 2));
    check((await inspect(by('Same', 1))).folded && (await inspect(by('Untouched'))).folded &&
      await page('!originalQuotedHeading.isConnected') && quoteAfterRedraw.id === quoteBeforeRedraw.id &&
      quoteAfterRedraw.toc && quoteAfterRedraw.folded,
    'disjoint full redraw keeps untouched folds and remounts the quoted heading with the same fold and anchor');

    const contextA = '## Same\n\nA opener.\n\nA one.\n\nA two.\n\n';
    const contextB = '## Same\n\nB opener.\n\nB one.\n\nB two.\n';
    const contextSource = '# Context fixture\n\n' + contextA + contextB;
    await openSource('duplicate-context', contextSource);
    const contextFirst = await inspect(by('Same'));
    const contextSecond = await toggle(by('Same', 1), true);
    const rearranged = 'Introduced prose.\n\n# Context fixture\n\n' +
      contextA.replace('A opener.', 'B opener.') + contextB.replace('B opener.', 'A opener.');
    await page(`renderMarkdown(${q(rearranged)}, 'full'); void 0`);
    await waitPage('the relocated duplicate context is painted',
      `!readingRenderCompletion && mountedHeadingFolds?.snapshot.source === ${q(rearranged)}`);
    const contextRows = await Promise.all([inspect(by('Same')), inspect(by('Same', 1))]);
    check(contextRows[0].body === 'B opener.' && !contextRows[0].folded && contextRows[0].id === contextFirst.id &&
      contextRows[1].body === 'A opener.' && contextRows[1].folded && contextRows[1].wrapper &&
      !contextRows[1].visible && contextRows[1].toc && contextRows[1].id === contextSecond.id,
    'disjoint redraw keeps duplicate ownership with the strongest unchanged section context', contextRows);

    const appendText = ' expanded title';
    const appendStart = '# Append fixture\r\n\r\n## Folded\r\n\r\nFolded body.\r\n';
    const appendFile = await openSource('append', appendStart);
    const appendBefore = await toggle(by('Folded'), true);
    await advanced();
    const appendAt = appendStart.replace(/\r\n/g, '\n').indexOf('## Folded') + '## Folded'.length;
    await replaceSource(appendAt, appendAt, ' ');
    await settle(appendStart.replace('## Folded', '## Folded '));
    const spaced = await inspect(by('Folded'));
    assert.equal(await page(`mountedHeadingFolds.mapped.find(row => row.header === ${by('Folded')}).end`), appendAt);
    await replaceSource(appendAt, appendAt + 1, '');
    await settle(appendStart);
    await replaceSource(appendAt, appendAt, appendText);
    const appended = appendStart.replace('## Folded', '## Folded' + appendText);
    await settle(appended);
    const appendAfter = await inspect(by('Folded' + appendText));
    const caret = await page(`document.activeElement === markdownEditor &&
      [markdownEditor.selectionStart, markdownEditor.selectionEnd]`);
    check(spaced.id === appendBefore.id && spaced.folded && spaced.toc &&
      appendAfter.id === appendBefore.id && appendAfter.toc && appendAfter.folded &&
      appendAfter.wrapper && !appendAfter.visible && appendAfter.body === 'Folded body.' &&
      q(caret) === q([appendAt + appendText.length, appendAt + appendText.length]) &&
      fs.readFileSync(appendFile, 'utf8') === appendStart,
    'Advanced inline append retains the fold, anchor and exact caret', { spaced, appendAfter, caret });
    if (!appendAfter.folded) await toggle(by('Folded' + appendText), true);
    const extra = '\n\nAdded paragraph.\n\n## New section\n\nNew body.';
    const nextAt = appendAt + appendText.length;
    await replaceSource(nextAt, nextAt, extra);
    await settle(appended.replace('## Folded' + appendText, '## Folded' + appendText + extra.replace(/\n/g, '\r\n')));
    const retained = await inspect(by('Folded' + appendText));
    const newSection = await inspect(by('New section'));
    check(retained.id === appendAfter.id && retained.folded && newSection.toc &&
      !newSection.folded && newSection.visible && newSection.body === 'New body.',
    'Advanced newline append does not transfer the existing fold to the new heading', { retained, newSection });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard append draft', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(appendStart);

    const html = "# Authored fixture\n\n<h2 id='owned-root'>Authored</h2>\n\nRoot body.\n\n" +
      "<div><h2 id='owned'>Nested\nAuthored</h2><p>Old body.</p></div>\n";
    await openSource('authored', html);
    await toggle(by('Authored'), true);
    await toggle(by('Nested\nAuthored'), true);
    const changedHTML = html.replace('<div><h2', '<div><h2>Other</h2><p>Sibling.</p><h2')
      .replace('Old body.', 'New body.').replace('Root body.', 'Changed root body.');
    await page(`renderMarkdown(${q(changedHTML)}, 'full'); void 0`);
    await waitPage('authored sibling edits are painted', `!readingRenderCompletion && viewer.textContent.includes('New body.')`);
    const rootHeading = await inspect(by('Authored'));
    const nestedHeading = await inspect(by('Nested\nAuthored'));
    assert.equal(await page(`!!(${by('Authored')}).dataset.blockHash`), true, 'the authored root was stamped');
    check(nestedHeading.folded && nestedHeading.id === 'owned' && !(await inspect(by('Other'))).folded,
      'nested authored heading keeps its fold through sibling edits', nestedHeading);
    check(rootHeading.folded && rootHeading.id === 'owned-root' && rootHeading.toc && !rootHeading.visible,
      'verified authored root retains its fold despite normalized quotes and generated hash', rootHeading);

    fs.copyFileSync(path.join(__dirname, '..', '..', 'assets', 'logo.png'), path.join(evidence, 'fold-logo.png'));
    const imageStart = '# Visual image fixture\n\n## Keep folded\n\nHidden body.\n\n## Tail\n\nLast paragraph.';
    const imageFile = await openSource('image-fold', imageStart);
    const imageFold = await toggle(by('Keep folded'), true);
    const oldRender = await page('renderGeneration');
    await focus(imageStart.indexOf('Last paragraph.'), 2);
    await pointer(action('Image'));
    const imageDialog = '.wysiwyg-fields[open]';
    await waitPage('the local insertion owns the native Image dialog',
      `document.querySelector(${q(imageDialog)})?.textContent.includes('Insert image')`);
    await page(`document.querySelector(${q(imageDialog + ' [name=path]')}).value = 'fold-logo.png';
      document.querySelector(${q(imageDialog + ' [name=alt]')}).value = 'EOF fold probe';`);
    await pointer(`${imageDialog} button[type=submit]`);
    const withImage = imageStart + '\n\n![EOF fold probe](<fold-logo.png>)';
    await settle(withImage, true);
    await waitPage('the locally inserted image is ready', `viewer.querySelector('img[alt="EOF fold probe"]')?.naturalWidth > 0`);
    assert.equal(await page('renderGeneration'), oldRender, 'the image insertion must not redraw the document');
    const foldOffset = imageStart.indexOf('## Keep folded');
    await focus(foldOffset, 8, 2);
    await style('h3');
    await settle(withImage.replace('## Keep folded', '### Keep folded'), true);
    const afterImage = await inspect(by('Keep folded'));
    const imageCaret = await page(`(() => {
      const heading = ${by('Keep folded')}, s = getSelection();
      return heading === document.activeElement && heading.contains(s.anchorNode) && heading.contains(s.focusNode)
        ? [s.anchorOffset, s.focusOffset, s.toString()] : null;
    })()`);
    check(afterImage.id === imageFold.id && afterImage.tag === 'H3' && afterImage.toc && afterImage.folded &&
      afterImage.wrapper && !afterImage.visible && afterImage.body === 'Hidden body.' &&
      q(imageCaret) === q([8, 2, 'Keep folded'.slice(2, 8)]) && fs.readFileSync(imageFile, 'utf8') === imageStart,
    'local EOF image insertion retains fold ownership for the next Visual rank change', { afterImage, imageCaret });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard image and rank draft', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(imageStart);

    const reference = '# Start\n\n[guide]: /one\n[guide]: /two "title\n<p>Origin</p>\n\n# Middle\n\n' +
      '```\nx\n```\nend title!"\n<p>Origin</p>\n\n# Middle\n\n```\nx\n```\n\n# Dest\n';
    const hiddenAt = reference.indexOf('# Middle'), headingAt = reference.lastIndexOf('# Middle');
    assert.deepEqual([hiddenAt, headingAt], [59, 106]);
    const referenceFile = await openSource('reference-title', reference);
    const middle = by('Middle');
    assert.equal(await page(`!${by('Middle', 1)}`), true);
    const visibleMiddle = await toggle(middle, true);
    assert.ok(visibleMiddle.toc && visibleMiddle.body.trim() === 'x');
    const middleOffsets = () => page(`(() => {
      const heading = ${middle};
      const fold = mountedHeadingFolds.mapped.find(row => row.header === heading);
      const visual = visualRendered?.blocks.find(block => block.body === heading);
      return [fold?.start, visual?.from, visual?.to];
    })()`);
    const initialOffsets = await middleOffsets();
    await advanced();
    const hiddenEnd = hiddenAt + '# Middle\n'.length;
    const referenceEdit = reference.slice(0, hiddenAt) + reference.slice(hiddenEnd);
    await replaceSource(hiddenAt, hiddenEnd, '');
    await settle(referenceEdit);
    const afterHiddenDelete = await inspect(middle);
    const editedOffsets = await middleOffsets();
    check(q(initialOffsets) === q([106, 106, 114]) && editedOffsets[0] === 97 &&
      afterHiddenDelete.id === visibleMiddle.id && afterHiddenDelete.folded && afterHiddenDelete.wrapper &&
      !afterHiddenDelete.visible && afterHiddenDelete.toc && afterHiddenDelete.body.trim() === 'x' &&
      fs.readFileSync(referenceFile, 'utf8') === reference,
    'reference-title twin does not own the visible heading fold or Visual block', {
      initialOffsets, editedOffsets, afterHiddenDelete,
    });
    await save(referenceEdit, referenceFile, () => page(`(() => {
      saveButton.click();
      return [...pendingSaves.keys()][0];
    })()`));
    const quotedReference = '# Quoted reference fixture\n\n' + reference.split('\n').map(line => '> ' + line).join('\n');
    const quotedHidden = quotedReference.indexOf('# Middle');
    const quotedVisible = quotedReference.lastIndexOf('# Middle');
    await openSource('quoted-reference-title', quotedReference);
    assert.equal(await page(`viewer.querySelectorAll('blockquote h1').length`), 3);
    assert.equal(await page(`!${by('Middle', 1)}`), true);
    const quotedMiddle = await toggle(middle, true);
    assert.ok(quotedMiddle.quote && quotedMiddle.toc && quotedMiddle.body.trim() === 'x');
    const [quotedBefore] = await middleOffsets();
    await advanced();
    await replaceSource(quotedHidden - 2, quotedHidden + '# Middle\n'.length, '');
    const quotedDraft = quotedReference.slice(0, quotedHidden - 2) +
      quotedReference.slice(quotedHidden + '# Middle\n'.length);
    await settle(quotedDraft);
    const [quotedAfter] = await middleOffsets();
    const editedQuote = await inspect(middle);
    check(quotedBefore === quotedVisible && quotedAfter === quotedVisible - '> # Middle\n'.length &&
      editedQuote.folded && editedQuote.id === quotedMiddle.id && editedQuote.body.trim() === 'x',
    'quoted reference-title twin cannot claim the visible heading fold', { quotedBefore, quotedAfter, editedQuote });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard quoted reference draft', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(quotedReference);

    const repeatedQuote = '> ## Same\n>\n> Body.\n\n';
    const outsideReference = '# Outside reference\n\n[ref]: /first\n[ref]: /path "Start\n' + repeatedQuote + 'End"\n' +
      repeatedQuote + '## Last\n\nTail.\n';
    const hiddenQuoteAt = outsideReference.indexOf(repeatedQuote), visibleQuoteAt = outsideReference.lastIndexOf(repeatedQuote);
    assert.deepEqual([hiddenQuoteAt, visibleQuoteAt], [55, 81]);
    await openSource('reference-containing-quote', outsideReference);
    assert.equal(await page(`viewer.querySelectorAll('blockquote h2').length`), 1);
    const outerQuote = await toggle(by('Same'), true);
    const quoteOffset = () => page(`mountedHeadingFolds.mapped.find(row => row.scope === '/BLOCKQUOTE')?.start ?? null`);
    const outerOffset = await quoteOffset();
    await advanced();
    const hiddenLineEnd = hiddenQuoteAt + '> ## Same\n'.length;
    const outsideDraft = outsideReference.slice(0, hiddenQuoteAt) + outsideReference.slice(hiddenLineEnd);
    await replaceSource(hiddenQuoteAt, hiddenLineEnd, '');
    await settle(outsideDraft);
    const outerAfter = await inspect(by('Same'));
    check(outerOffset === 83 && await quoteOffset() === 73 && outerAfter.body === 'Body.' && outerAfter.toc &&
      outerAfter.folded && outerAfter.wrapper && !outerAfter.visible && outerAfter.id === outerQuote.id,
    'a reference containing a whole quote cannot claim the visible quote fold', { outerOffset, outerAfter });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard hidden quote edit', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(outsideReference);

    const listText = '- Item\n\n  > ## Folded\n  >\n  > [ref]: /path\n  >\n  > Body.\n\n';
    const listPrefix = '# Nested list quote\n\n[twins]: /x\n[twins]: /path "Start\n';
    const listQuoteSource = listPrefix + listText + 'End"\n' + listText + 'End.\n';
    assert.deepEqual([listQuoteSource.indexOf('## Folded'), listQuoteSource.lastIndexOf('## Folded')], [67, 130]);
    const listFile = await openSource('list-quote-reference', listQuoteSource);
    const listHeading = by('Folded');
    assert.equal(await page(`(${listHeading}).closest('blockquote')?.closest('li')?.tagName`), 'LI');
    assert.equal(await page(`viewer.querySelectorAll('li blockquote h2').length`), 1);
    const listBefore = await toggle(listHeading, true);
    assert.ok(listBefore.quote && listBefore.toc && listBefore.body === 'Body.');
    const listOffset = () => page(`mountedHeadingFolds.mapped.find(row => row.header === ${listHeading})?.start ?? null`);
    const listBeforeAt = await listOffset();
    await page(`window.oldListQuoteHeading = ${listHeading}`);
    const listRedraw = listPrefix + listText + 'End"\n' + listText.replace('Body.', 'Changed body.') + 'Changed end.\n';
    await page(`void renderMarkdown(${q(listRedraw)}, 'full')`);
    await waitPage('list-nested quote was remounted after exact redraw', `!readingRenderCompletion &&
      !oldListQuoteHeading.isConnected && mountedHeadingFolds?.snapshot.source === ${q(listRedraw)}`);
    const listAfter = await inspect(listHeading), listAfterAt = await listOffset();
    check(listBeforeAt === 130 && listAfterAt === 130 && fs.readFileSync(listFile, 'utf8') === listQuoteSource &&
      listAfter.id === listBefore.id && listAfter.quote &&
      listAfter.toc && listAfter.folded && listAfter.wrapper && !listAfter.visible && listAfter.body === 'Changed body.',
    'a list-nested quote with a link definition keeps its source fold after repaint',
    { listBeforeAt, listAfterAt, listAfter });

    const skippedDefinition = '# Dropped definition\n\n[ref]: /chosen\n\n' +
      '- Item\n\n  [ref]: /omitted\n\n  > ## Same\n  >\n  > Earlier body.\n  >\n' +
      '  > [ref]: /ignored\n  >\n  > ## Same\n  > Target body.\n';
    const duplicateDefinitionFile = await openSource('list-quote-duplicate-definition', skippedDefinition);
    const definitionSetup = await page(`(() => {
      const source = ${q(skippedDefinition)};
      const list = marked.lexer(source).find(token => token.type === 'list');
      const item = list.items[0], quote = item.tokens.find(token => token.type === 'blockquote');
      return item.text.includes('[ref]: /omitted') && quote.text.includes('[ref]: /ignored') &&
        quote.tokens.filter(token => token.type === 'heading').at(-1).raw === ${q('## Same\n')} &&
        ![...item.tokens, ...quote.tokens].some(token => token.raw.includes('[ref]:') &&
          token.type !== 'blockquote') && viewer.querySelectorAll('li blockquote h2').length === 2;
    })()`);
    assert.equal(definitionSetup, true, 'both duplicate definitions are absent from the returned block tokens');
    const referenceBefore = [await inspect(by('Same')), await toggle(by('Same', 1), true)];
    assert.deepEqual(referenceBefore.map(row => row.body), ['Earlier body.', 'Target body.']);
    await page(`window.originalDefinitionHeading = ${by('Same', 1)};
      window.originalDefinitionIdentity = headingFoldIdentity(originalDefinitionHeading);`);
    const definitionRedraw = skippedDefinition.replace('Target body.', 'Target body changed.');
    await page(`void renderMarkdown(${q(definitionRedraw)}, 'full')`);
    await waitPage('both same-name quoted headings remount', `!readingRenderCompletion &&
      !originalDefinitionHeading.isConnected && mountedHeadingFolds?.snapshot.source === ${q(definitionRedraw)}`);
    const referenceAfter = [await inspect(by('Same')), await inspect(by('Same', 1))];
    const definitionOffsets = await page(`mountedHeadingFolds.mapped.filter(row => row.scope.includes('/BLOCKQUOTE'))
      .map(row => row.start)`);
    const sameDefinitionIdentity = await page(`headingFoldIdentity(${by('Same', 1)}) === originalDefinitionIdentity`);
    check(q(definitionOffsets) === q([skippedDefinition.indexOf('## Same'), skippedDefinition.lastIndexOf('## Same')]) &&
      sameDefinitionIdentity && referenceAfter.every((row, i) => row.id === referenceBefore[i].id && row.quote && row.toc) &&
      !referenceAfter[0].folded && referenceAfter[0].visible && referenceAfter[0].body === 'Earlier body.' &&
      referenceAfter[1].folded && referenceAfter[1].wrapper && !referenceAfter[1].visible &&
      referenceAfter[1].body === 'Target body changed.' && fs.readFileSync(duplicateDefinitionFile, 'utf8') === skippedDefinition,
    'skipped duplicate definitions preserve the exact list-nested quote fold without swapping duplicates',
    { definitionOffsets, sameDefinitionIdentity, referenceBefore, referenceAfter });

    for (const [indent, spaces, inside] of [[' ', '', false], [' ', ' ', false], [' ', '  ', false],
      ['  ', '  ', false], ['   ', ' ', true]]) {
      const quoteStart = `# Quote fixture\n\n>${indent}## Same\n>\n> Old body.\n\n## Tail\n\nStable.\n`;
      const quoteFile = await openSource(`quote-prepend-${indent.length}-${spaces.length}`, quoteStart);
      const oldQuote = await toggle(by('Same'), true);
      const marker = quoteStart.indexOf('## Same');
      assert.equal(marker, 18 + indent.length);
      const quoteAt = inside ? marker - 1 : marker;
      const originalOffset = await page(`mountedHeadingFolds.mapped.find(row => row.header === ${by('Same')}).start`);
      assert.equal(originalOffset, 19);
      assert.equal(inside, originalOffset < quoteAt && quoteAt < marker);
      assert.ok(oldQuote.quote && oldQuote.toc && oldQuote.body === 'Old body.');
      await advanced();
      const quoteInsert = '## Same\n>\n> New body.\n>\n>' + spaces;
      const quoteDraft = quoteStart.slice(0, quoteAt) + quoteInsert + quoteStart.slice(quoteAt);
      await replaceSource(quoteAt, quoteAt, quoteInsert);
      await settle(quoteDraft);
      assert.equal(await page(`viewer.querySelectorAll('blockquote h2').length`), 2);
      const [newQuote, shiftedQuote] = await Promise.all([inspect(by('Same')), inspect(by('Same', 1))]);
      const quoteOffsets = await page(`mountedHeadingFolds.mapped.filter(row => row.scope === '/BLOCKQUOTE')
        .map(row => row.start)`);
      check(q(quoteOffsets) === q([19, quoteAt + 25 + Math.min(spaces.length, 1)]) &&
        newQuote.quote && newQuote.toc && !newQuote.folded &&
        newQuote.visible && newQuote.body === 'New body.' && newQuote.id !== shiftedQuote.id &&
        shiftedQuote.quote && shiftedQuote.toc && shiftedQuote.folded && shiftedQuote.wrapper &&
        !shiftedQuote.visible && shiftedQuote.body === 'Old body.' && shiftedQuote.id === oldQuote.id &&
        fs.readFileSync(quoteFile, 'utf8') === quoteStart,
      inside ? 'prepending inside quote indentation keeps the fold and anchor on the old body' :
        indent.length === 2 ? 'prepending at an already indented quote marker keeps the original fold and anchor' :
        spaces.length === 0 ? 'quoted duplicate with a tight prefix retains the fold and anchor on the old body' :
        spaces.length === 2 ? 'quoted duplicate with an indented marker keeps the old fold and anchor' :
          'quoted duplicate prepended after the prefix leaves the old fold and anchor on the old body',
      { quoteOffsets, newQuote, shiftedQuote });
      await page('void changeCurrentDocumentEditor(false)');
      await waitPage('discard quote draft before cache churn', `document.querySelector(${q(confirm)})?.textContent ===
        'Discard and leave edit mode'`);
      await click(confirm);
      await settle(quoteStart);
    }

    const indentSource = '>   ## Same\n>\n> Old body.\n\n# Indent fixture\n\nStable.\n';
    const indentFile = path.join(evidence, 'quote-indent-replacement.md');
    fs.writeFileSync(indentFile, indentSource);
    await open(indentFile, 'Indent fixture');
    await settle(indentSource, true);
    const indentBefore = await toggle(by('Same'), true);
    assert.equal(indentSource.indexOf('##'), 4);
    assert.equal(await page(`mountedHeadingFolds.mapped.find(row => row.header === ${by('Same')}).start`), 2);
    const indentInsert = '## Same\n>\n> New body.\n>\n> ';
    const indentDraft = indentSource.slice(0, 3) + indentInsert + indentSource.slice(4);
    await advanced();
    await replaceSource(3, 4, indentInsert);
    await settle(indentDraft);
    const indentAfter = [await inspect(by('Same')), await inspect(by('Same', 1))];
    check(indentAfter[0].quote && indentAfter[0].toc && !indentAfter[0].folded && indentAfter[0].visible &&
      indentAfter[0].id !== indentBefore.id && indentAfter[0].body === 'New body.' &&
      indentAfter[1].quote && indentAfter[1].toc && indentAfter[1].id === indentBefore.id &&
      indentAfter[1].folded && indentAfter[1].wrapper && !indentAfter[1].visible &&
      indentAfter[1].body === 'Old body.' && fs.readFileSync(indentFile, 'utf8') === indentSource,
    'replacing quote indent [3,4) leaves the new heading expanded and retains the old fold and anchor', indentAfter);
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard quote indent replacement', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(indentSource);

    const rootIndentSource = '\n   ## Same\n\nOld body.\n\n# Indent fixture\n\nStable.\n';
    const rootIndentFile = path.join(evidence, 'root-indent-replacement.md');
    fs.writeFileSync(rootIndentFile, rootIndentSource);
    await open(rootIndentFile, 'Indent fixture');
    await settle(rootIndentSource, true);
    const rootIndentBefore = await toggle(by('Same'), true);
    assert.equal(rootIndentSource.indexOf('## Same'), 4);
    assert.equal(rootIndentSource.slice(3, 4), ' ');
    assert.equal(rootIndentBefore.body, 'Old body.');
    const rootIndentPaste = '## Same\n\nNew body.\n\n  ';
    const rootIndentDraft = rootIndentSource.slice(0, 3) + rootIndentPaste + rootIndentSource.slice(4);
    await advanced();
    await replaceSource(3, 4, rootIndentPaste);
    await settle(rootIndentDraft);
    const [freshRoot, retainedRoot] = await Promise.all([inspect(by('Same')), inspect(by('Same', 1))]);
    check(!freshRoot.quote && freshRoot.toc && !freshRoot.folded && !freshRoot.wrapper && freshRoot.visible &&
      freshRoot.id !== rootIndentBefore.id && freshRoot.body === 'New body.' &&
      !retainedRoot.quote && retainedRoot.toc && retainedRoot.id === rootIndentBefore.id &&
      retainedRoot.folded && retainedRoot.wrapper && !retainedRoot.visible && retainedRoot.body === 'Old body.' &&
      fs.readFileSync(rootIndentFile, 'utf8') === rootIndentSource,
    'replacing root ATX indent [3,4) keeps the fold and anchor on the original heading', { freshRoot, retainedRoot });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard root indent replacement', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(rootIndentSource);

    const bomSource = '\uFEFF   ## Same\n\nOriginal BOM body.\n\n## Same\n\nOther BOM body.\n\n# BOM fixture\n';
    const bomFile = path.join(evidence, 'bom-indent-rank.md');
    fs.writeFileSync(bomFile, bomSource);
    await open(bomFile, 'BOM fixture');
    await settle(bomSource, true);
    const bomBefore = await toggle(by('Same'), true), bomSibling = await inspect(by('Same', 1));
    assert.ok(bomBefore.tag === 'H2' && bomBefore.body === 'Original BOM body.' && !bomSibling.folded);
    assert.equal(bomSource.charCodeAt(0), 0xfeff);
    assert.equal(bomSource.slice(3, 6), ' ##');
    await advanced();
    const bomDraft = '\uFEFF  ###' + bomSource.slice(6);
    await replaceSource(3, 4, '#');
    await settle(bomDraft);
    const bomAfter = await inspect(by('Same')), siblingAfter = await inspect(by('Same', 1));
    check(bomAfter.tag === 'H3' && bomAfter.id === bomBefore.id && bomAfter.body === bomBefore.body &&
      bomAfter.folded && bomAfter.wrapper && bomAfter.toc && !bomAfter.visible &&
      JSON.stringify(siblingAfter) === JSON.stringify(bomSibling) && fs.readFileSync(bomFile, 'utf8') === bomSource,
    'replacing BOM-prefixed ATX indent with a hash keeps the surviving H3 fold and anchor', { bomAfter, siblingAfter });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard BOM indent replacement', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(bomSource);

    const bomAppendFile = path.join(evidence, 'bom-indent-rank-append.md');
    fs.writeFileSync(bomAppendFile, bomSource);
    await open(bomAppendFile, 'BOM fixture');
    await settle(bomSource, true);
    const bomAppendBefore = await toggle(by('Same'), true), bomAppendSibling = await inspect(by('Same', 1));
    await advanced();
    const bomTitleEnd = bomDraft.indexOf('\n');
    const bomAppended = bomDraft.slice(0, bomTitleEnd) + 'x' + bomDraft.slice(bomTitleEnd);
    assert.equal(await page(`(() => {
      const owner = CustomTabs.getActiveTab(), generation = renderGeneration;
      replaceEditorSourceRange(3, 4, '#');
      const intermediate = headingFolds.snapshot(owner, ${q(bomDraft)});
      replaceEditorSourceRange(${bomTitleEnd}, ${bomTitleEnd}, 'x');
      markdownEditor.dispatchEvent(new Event('input'));
      return intermediate?.partial && renderGeneration === generation &&
        CustomTabs.snapshotExactEditorContent() === ${q(bomAppended)};
    })()`), true, 'both exact edits precede the next paint');
    await settle(bomAppended);
    const bomAppendAfter = await inspect(by('Samex')), otherSame = await inspect(by('Same'));
    check(bomAppendAfter.tag === 'H3' && bomAppendAfter.id === bomAppendBefore.id &&
      bomAppendAfter.body === bomAppendBefore.body && bomAppendAfter.folded && bomAppendAfter.wrapper &&
      bomAppendAfter.toc && !bomAppendAfter.visible && JSON.stringify(otherSame) === JSON.stringify(bomAppendSibling) &&
      fs.readFileSync(bomAppendFile, 'utf8') === bomSource,
    'BOM indentation replacement and immediate title append preserve the surviving H3', { bomAppendAfter, otherSame });
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard both BOM edits', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(bomSource);

    const clippedFile = path.join(evidence, 'quote-marker-clipping.md');
    fs.writeFileSync(clippedFile, indentSource);
    await open(clippedFile, 'Indent fixture');
    await settle(indentSource, true);
    const clippedBefore = await toggle(by('Same'), true);
    await page(`window.clippedQuoteIdentity = headingFoldIdentity(${by('Same')});`);
    const clippedInsert = indentInsert.replace('## Same', '## Other') + '#';
    const clippedDraft = indentSource.slice(0, 3) + clippedInsert + indentSource.slice(5);
    await advanced();
    await replaceSource(3, 5, clippedInsert);
    await settle(clippedDraft);
    const clippedAfter = [await inspect(by('Other')), await inspect(by('Same'))];
    check(await page(`[${by('Other')}, ${by('Same')}].every(h => headingFoldIdentity(h) !== clippedQuoteIdentity)`) &&
      clippedAfter[0].id !== clippedBefore.id && clippedAfter.every(row => row.quote && row.toc && !row.folded && row.visible) &&
      clippedAfter[0].body === 'New body.' && clippedAfter[1].body === 'Old body.' &&
      fs.readFileSync(clippedFile, 'utf8') === indentSource,
    'a multiline replacement clipping a quote marker cannot carry the old fold', clippedAfter);
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard clipped quote marker', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(indentSource);

    for (const prefix of ['', 'First line\n']) {
      const setextSource = `# Setext fixture\n\n${prefix}Original\n--------\n\nBody.\n`;
      const setextFile = await openSource(prefix ? 'setext-later-line' : 'setext-rename', setextSource);
      const newTitle = prefix ? 'Renamed title\nSubtitle' : 'Renamed title';
      // Marked renders soft breaks as <br>; textContent omits those separators.
      const beforeHeading = by((prefix + 'Original').replaceAll('\n', ''));
      const renamedHeading = by((prefix + newTitle).replaceAll('\n', ''));
      assert.equal(await page(`(${beforeHeading})?.querySelectorAll('br').length`), prefix ? 1 : 0);
      const setextBefore = await toggle(beforeHeading, true);
      assert.equal(setextBefore.tag, 'H2');
      const titleAt = setextSource.indexOf('Original');
      const setextDraft = setextSource.replace('Original', newTitle);
      await page(`window.originalSetextIdentity = headingFoldIdentity(${beforeHeading});`);
      await advanced();
      await replaceSource(titleAt, titleAt + 'Original'.length, newTitle);
      await settle(setextDraft);
      const setextAfter = await inspect(renamedHeading);
      const sameSetextIdentity = await page(`headingFoldIdentity(${renamedHeading}) === originalSetextIdentity`);
      const breaks = await page(`(${renamedHeading}).querySelectorAll('br').length`);
      check(sameSetextIdentity && breaks === (prefix ? 2 : 0) && setextAfter.tag === 'H2' && setextAfter.id === setextBefore.id &&
        setextAfter.toc && setextAfter.folded && setextAfter.wrapper && !setextAfter.visible &&
        setextAfter.body === 'Body.' && fs.readFileSync(setextFile, 'utf8') === setextSource,
      prefix ? 'renaming a later Setext title line preserves the exact fold and anchor' :
        'renaming a Setext title in place preserves the exact fold and anchor', { sameSetextIdentity, setextAfter });
      await page('void changeCurrentDocumentEditor(false)');
      await waitPage('discard Setext title replacement', `document.querySelector(${q(confirm)})?.textContent ===
        'Discard and leave edit mode'`);
      await click(confirm);
      await settle(setextSource);
    }

    const checkpointStart = '# Save checkpoint fixture\n\n## Existing\n\nExisting body.\n';
    const checkpointFile = await openSource('save-new-fold', checkpointStart);
    await advanced();
    const newHeading = '\n## Saved later\n\nNew saved body.\n';
    const checkpointSource = checkpointStart + newHeading;
    await save(checkpointSource, checkpointFile, async () => {
      await page(`markdownEditor.addEventListener('input', () => {
        window.beforeNewHeadingPaint = previewDebounceTimer !== null && !${by('Saved later')};
        saveButton.click();
        window.newHeadingSaveRequest = [...pendingSaves.keys()][0];
      }, { once: true });`);
      await replaceSource(checkpointStart.length, checkpointStart.length, newHeading);
      assert.equal(await page('beforeNewHeadingPaint'), true);
      return page('newHeadingSaveRequest');
    });
    await settle(checkpointSource);
    const savedLater = await toggle(by('Saved later'), true);
    const bodyAt = checkpointSource.indexOf('Existing body.');
    await replaceSource(bodyAt, bodyAt + 'Existing'.length, 'Changed');
    await settle(checkpointSource.replace('Existing body.', 'Changed body.'));
    await page('void changeCurrentDocumentEditor(false)');
    await waitPage('discard after saving an unpainted heading', `document.querySelector(${q(confirm)})?.textContent ===
      'Discard and leave edit mode'`);
    await click(confirm);
    await settle(checkpointSource);
    const savedFold = await inspect(by('Saved later'));
    check(savedFold.id === savedLater.id && savedFold.folded && savedFold.wrapper &&
      !savedFold.visible && savedFold.toc && savedFold.body === 'New saved body.',
    'Discard keeps the fold of a heading saved before its first preview', savedFold);

    for (const demoted of [false, true]) {
      const base = '# Delayed Save fixture\n\n## Existing\n\nExisting body.\n\n' +
        (demoted ? '## To code\n\nFormer section.\n' : '');
      const file = await openSource(demoted ? 'save-demoted-fold' : 'save-delayed-fold', base);
      if (demoted) await toggle(by('To code'), true);
      await advanced();
      const startFence = '```\n', added = '\n## First painted\n\nSaved body.\n';
      const at = demoted ? base.indexOf('## To code') : base.length;
      const afterInput = demoted ? base.slice(0, at) + startFence + base.slice(at) : base + added;
      const saved = demoted ? afterInput + '```\n' + added : afterInput;
      const draft = saved.replace('## First painted', '## Newer draft');
      const draftAt = saved.indexOf('## First painted');
      const originalSend = win.webContents.send;
      let held = null;
      if (demoted) win.webContents.send = function(channel, result, ...args) {
        if (channel === 'save-markdown-result' && result?.path === file) {
          held = result;
          return;
        }
        return originalSend.call(this, channel, result, ...args);
      };
      try { await save(saved, file, async () => {
        await page(`markdownEditor.addEventListener('input', () => {
          ${demoted ? `replaceEditorSourceRange(${afterInput.length}, ${afterInput.length}, ${q('```\n' + added)});
            markdownEditor.dispatchEvent(new Event('input'));` : ''}
          saveButton.click();
          const entry = [...pendingSaves.values()][0], owner = CustomTabs.getActiveTab();
          window.delayedFoldRequest = entry.requestId;
          window.delayedFoldCheckpoint = entry.foldCheckpoint;
          const provisional = entry.foldCheckpoint;
          if (!provisional?.partial || provisional.source !== ${q(saved)} || ${by('First painted')} ||
              provisional.rows.some(row => row.start === ${draftAt}) ||
              ${demoted ? `!provisional.rows.some(row => row.start === ${at + startFence.length} &&
                row.identity.collapsed)` : 'false'}) throw new Error('Unproved Save-fold setup');
          replaceEditorSourceRange(${draftAt}, ${draftAt + '## First painted'.length}, '## Newer draft');
          markdownEditor.dispatchEvent(new Event('input'));
          window.newerFoldSnapshot = headingFolds.snapshot(owner, ${q(draft)});
          if (!newerFoldSnapshot?.partial || mountedHeadingFolds.snapshot.source !== ${q(base)} ||
              CustomTabs.snapshotExactEditorContent() !== ${q(draft)}) throw new Error('Unproved newer draft');
          clearTimeout(previewDebounceTimer);
          previewDebounceTimer = null;
          void renderMarkdown(${q(saved)}, ${q(demoted ? 'full' : 'light-format')});
          window.savePaintWasPending = pendingSaves.has(entry.requestId) &&
            mountedHeadingFolds.snapshot.source === ${q(saved)};
        }, { once: true });`);
        await replaceSource(at, at, demoted ? startFence : added);
        if (demoted) {
          await waitPage('demoted A paints while Save is held', `pendingSaves.has(delayedFoldRequest) &&
            mountedHeadingFolds.snapshot.source === ${q(saved)} && CustomTabs.snapshotExactEditorContent() === ${q(draft)}`);
          await wait('held demoted Save result', () => !!held);
          await page(`window.savePaintWasPending=pendingSaves.has(delayedFoldRequest) &&
            mountedHeadingFolds.snapshot.source===${q(saved)}`);
          originalSend.call(win.webContents, 'save-markdown-result', held);
          win.webContents.send = originalSend;
        }
        return page('delayedFoldRequest');
      }, { newerDraft: true }); }
      finally { win.webContents.send = originalSend; }
      assert.equal(await page('savePaintWasPending'), true, 'A must first paint while the exact request is pending');
      if (demoted) await page(`(()=>{clearTimeout(previewDebounceTimer);previewDebounceTimer=null;
        return renderMarkdown(${q(saved)}, 'full');})()`);
      try {
        await waitPage('A has painted while B owns the editor', `!readingRenderCompletion &&
          mountedHeadingFolds.snapshot.source === ${q(saved)} && CustomTabs.snapshotExactEditorContent() === ${q(draft)}`);
      } catch (error) {
        throw new Error(error.message + ' ' + JSON.stringify(await page(`({mounted:mountedHeadingFolds.snapshot.source,
          exact:CustomTabs.snapshotExactEditorContent(),generation:renderGeneration,reading:readingRenderCompletion,
          saved:${q(saved)},draft:${q(draft)}})`)));
      }
      const codeWasDemoted = !demoted || await page(`!${by('To code')} &&
        [...viewer.querySelectorAll('pre code')].some(code => code.textContent.includes('## To code'))`);
      assert.equal(codeWasDemoted, true, 'a retired heading is rendered only as code');
      const completed = await page(`!delayedFoldCheckpoint.partial &&
        delayedFoldCheckpoint.rows.some(row => row.identity === headingFoldIdentity(${by('First painted')})) &&
        (headingFolds.snapshot(CustomTabs.getActiveTab(), ${q(draft)}) === newerFoldSnapshot ||
          (headingFolds.snapshot(CustomTabs.getActiveTab(), ${q(draft)})?.source===newerFoldSnapshot.source &&
           JSON.stringify(headingFolds.snapshot(CustomTabs.getActiveTab(), ${q(draft)})?.rows)===JSON.stringify(newerFoldSnapshot.rows)))`);
      const checkpoint = await page(`({partial:delayedFoldCheckpoint.partial,rows:delayedFoldCheckpoint.rows.map(row=>row.identity),
        current:headingFoldIdentity(${by('First painted')}),same:headingFolds.snapshot(CustomTabs.getActiveTab(),${q(draft)})===newerFoldSnapshot,
        newer:newerFoldSnapshot,live:headingFolds.snapshot(CustomTabs.getActiveTab(),${q(draft)})})`);
      const painted = await toggle(by('First painted'), true);
      await page(`void renderMarkdown(${q(draft)}, 'full')`);
      await settle(draft);
      assert.equal((await inspect(by('Newer draft'))).folded, false);
      await page('void changeCurrentDocumentEditor(false)');
      await waitPage('discard B after A has painted', `document.querySelector(${q(confirm)})?.textContent ===
        'Discard and leave edit mode'`);
      await click(confirm);
      await settle(saved);
      const restored = await inspect(by('First painted'));
      check(completed && restored.id === painted.id && restored.folded && restored.wrapper && restored.toc &&
        !restored.visible && restored.body === 'Saved body.' && fs.readFileSync(file, 'utf8') === saved,
      demoted ? 'A demoted code row does not block completion of the saved fold checkpoint' :
        'A late first paint completes its pending Save checkpoint without replacing the newer draft',
      { completed, checkpoint, painted, restored });
    }

    const recreatedTitle = '# Recreated heading fixture\n\n', recreatedHeading = '## Recreated\n\nOriginal body.\n\n';
    const recreatedStart = recreatedTitle + recreatedHeading;
    const recreatedSaved = recreatedStart + '## After save\n\nNew body.\n';
    for (const variant of ['immediate', 'repaint', 'intermediate', 'stale-save', 'direct-discard', 'direct-close',
      'draft-alias-collision']) {
      const repaint = variant === 'repaint', staleSave = variant === 'stale-save';
      const collision = variant === 'draft-alias-collision', directClose = variant === 'direct-close';
      const directExit = variant === 'direct-discard' || directClose || collision;
      const intermediate = staleSave || directExit || variant === 'intermediate';
      const temporary = '\nA temporary draft.\n';
      const previousName = 'Previous name';
      const originalSource = recreatedStart.replace('## Recreated', '## ' + previousName);
      const recreatedFile = await openSource(`save-recreated-heading-${variant}`, originalSource);
      const recreatedOwner = await activeTab();
      const originalFold = await toggle(by(previousName), true);
      await advanced();
      const titleAt = recreatedTitle.length + '## '.length;
      await replaceSource(titleAt, titleAt + previousName.length, 'Recreated');
      await settle(recreatedStart);
      const renamed = await inspect(by('Recreated'));
      assert.equal(renamed.id, originalFold.id, 'the saved anchor must differ from the new heading slug');
      assert.ok(renamed.folded && renamed.wrapper);
      await save(recreatedSaved, recreatedFile, async () => {
          await page(`markdownEditor.addEventListener('input', () => {
            saveButton.click();
            const entry = [...pendingSaves.values()][0], owner = CustomTabs.getActiveTab();
            window.recreatedSaveRequest = entry.requestId;
            window.recreatedCheckpoint = entry.foldCheckpoint;
            if (!recreatedCheckpoint.partial || recreatedCheckpoint.source !== ${q(recreatedSaved)} ||
                !recreatedCheckpoint.rows.find(row => row.start === ${recreatedTitle.length})?.identity.collapsed) {
              throw new Error('Unproved Save revision before recreation');
            }
            replaceEditorSourceRange(${recreatedTitle.length}, ${recreatedStart.length}, '');
            markdownEditor.dispatchEvent(new Event('input'));
            replaceEditorSourceRange(${recreatedTitle.length}, ${recreatedTitle.length}, ${q(recreatedHeading)});
            markdownEditor.dispatchEvent(new Event('input'));
            const live = headingFolds.snapshot(owner, ${q(recreatedSaved)});
            if (!live?.partial || live === recreatedCheckpoint || live.rows.some(row => row.start === ${recreatedTitle.length})) {
              throw new Error('Unproved manual recreation with identical bytes');
            }
            if (${intermediate}) {
              replaceEditorSourceRange(${recreatedSaved.length}, ${recreatedSaved.length}, ${q(temporary)});
              markdownEditor.dispatchEvent(new Event('input'));
            }
            clearTimeout(previewDebounceTimer);
            previewDebounceTimer = null;
            if (${staleSave}) {
              void renderMarkdown(${q(recreatedSaved)}, 'light-format');
              if (recreatedCheckpoint.partial || markdownEditor.value !== ${q(recreatedSaved + temporary)}) {
                throw new Error('Unproved older Save paint while a newer draft owns the editor');
              }
            }
            void renderMarkdown(${q(intermediate ? recreatedSaved + temporary : recreatedSaved)}, 'light-format');
            window.recreatedPaintWasPending = pendingSaves.has(entry.requestId) &&
              mountedHeadingFolds.snapshot.source === ${q(intermediate ? recreatedSaved + temporary : recreatedSaved)};
          }, { once: true });`);
          await replaceSource(recreatedStart.length, recreatedStart.length, recreatedSaved.slice(recreatedStart.length));
          return page('recreatedSaveRequest');
        }, { newerDraft: intermediate });
        assert.equal(await page('recreatedPaintWasPending'), true);
        let untouched;
        if (intermediate) {
          await settle(recreatedSaved + temporary);
          assert.equal(await page('recreatedCheckpoint.partial'), !staleSave, 'the Save checkpoint painted only on the stale route');
          untouched = await toggle(by('After save'), true);
          if (directExit) {
            if (collision) {
              const start = recreatedSaved + temporary;
              const authored = `\n<h2 id="${untouched.id}">Draft alias claimant</h2>\n\nDraft claimant body.\n`;
              await replaceSource(start.length, start.length, authored);
              await settle(start + authored);
              const claimant = await inspect(by('Draft alias claimant')), renamed = await inspect(by('After save'));
              assert.equal(claimant.id, untouched.id);
              assert.notEqual(renamed.id, untouched.id, 'the draft genuinely mounted a conflicting authored ID');
              assert.ok(renamed.folded && renamed.wrapper && renamed.toc);
            }
            const draftDuplicate = await inspect(by('Recreated'));
            assert.ok(draftDuplicate.visible && !draftDuplicate.folded);
            assert.equal(await page('hasUnsavedChanges && recreatedCheckpoint.partial'), true,
              'the newer draft is still painted and the captured Save never painted');
            if (!directClose) {
              await page('void changeCurrentDocumentEditor(false)');
              await waitPage('discard the painted draft', `document.querySelector(${q(confirm)})?.textContent ===
                'Discard and leave edit mode'`);
              await click(confirm);
            } else {
              await page(`window.recreatedClose = CustomTabs.closeTab(${q(recreatedOwner)}); void 0`);
              await waitPage('close the painted draft', `document.querySelector(${q(confirm)})?.textContent ===
                'Discard and close'`);
              await click(confirm);
              await page('recreatedClose');
              await waitPage('the original Save owner retired',
                `!CustomTabs.getTabs().some(t => t.id === ${q(recreatedOwner)})`);
              await open(recreatedFile, 'Recreated heading fixture', { visual: false });
            }
            await settle(recreatedSaved);
            const restored = await inspect(by('After save')), restoredDuplicate = await inspect(by('Recreated'));
            check(restored.id === untouched.id && restored.folded && restored.wrapper && restored.toc &&
              !restored.visible && restored.body === 'New body.' && restoredDuplicate.id === originalFold.id &&
              restoredDuplicate.folded && fs.readFileSync(recreatedFile, 'utf8') === recreatedSaved,
            collision ? 'Discard releases a draft-only ID collision without renaming the first-painted saved anchor' :
              `${variant} retains the first-painted saved fold without painting the saved source first`,
            { untouched, restored, restoredDuplicate });
            if (await page('isEditMode')) {
              await page('void changeCurrentDocumentEditor(false)');
              await waitPage('the reopened document left its clean editor', '!isEditMode && !readingRenderCompletion');
            }
            continue;
          }
          await replaceSource(recreatedSaved.length, recreatedSaved.length + temporary.length, '');
        }
        await settle(recreatedSaved);
        const recreatedPaint = await inspect(by('Recreated'));
        const distinctSave = await page(`!recreatedCheckpoint.partial &&
          recreatedCheckpoint.rows.find(row => row.start === ${recreatedTitle.length})?.identity.collapsed &&
          recreatedCheckpoint.rows.find(row => row.start === ${recreatedTitle.length})?.identity !==
          headingFoldIdentity(${by('Recreated')})`);
        if (variant === 'immediate') check(distinctSave && !recreatedPaint.folded && recreatedPaint.visible && recreatedPaint.toc &&
          recreatedPaint.id !== originalFold.id,
        'an equal-byte Save paint keeps a manually recreated heading expanded', { distinctSave, recreatedPaint });
        if (variant === 'immediate') untouched = await toggle(by('After save'), true);
        const sharedUntouched = !repaint && await page(`recreatedCheckpoint.rows.find(row =>
          row.start === ${recreatedStart.length})?.identity === headingFoldIdentity(${by('After save')})`);
        if (repaint) {
          await page(`renderMarkdown(${q(recreatedSaved)}, 'full').then(() => {})`);
          await settle(recreatedSaved);
          assert.deepEqual(await inspect(by('Recreated')), recreatedPaint, 'the equal-byte repaint keeps the live fold');
          const draftAddition = '\nLater unsaved text.\n';
          await replaceSource(recreatedSaved.length, recreatedSaved.length, draftAddition);
          await settle(recreatedSaved + draftAddition);
        }
        assert.equal(fs.readFileSync(recreatedFile, 'utf8'), recreatedSaved);
        const dirtyClose = await page('hasUnsavedChanges');
        if (repaint) assert.equal(dirtyClose, true);
        await page(`window.recreatedClose = CustomTabs.closeTab(${q(recreatedOwner)}); void 0`);
        if (dirtyClose) {
          await waitPage('retiring the newer draft requires discarding it',
            `document.querySelector(${q(confirm)})?.textContent === 'Discard and close'`);
          await click(confirm);
        }
        await page('recreatedClose');
        await waitPage('the original Save owner retired', `!CustomTabs.getTabs().some(t => t.id === ${q(recreatedOwner)})`);
        await open(recreatedFile, 'Recreated heading fixture', { visual: false });
        await settle(recreatedSaved);
        await waitPage('the reopened tab owns the painted fold checkpoint',
          'mountedHeadingFolds?.owner === CustomTabs.getActiveTab()');
        assert.notEqual(await activeTab(), recreatedOwner);
        const reopened = await inspect(by('Recreated'));
        if (untouched) {
          const reopenedUntouched = await inspect(by('After save'));
          check(sharedUntouched && reopenedUntouched.id === untouched.id && reopenedUntouched.body === 'New body.' &&
            reopenedUntouched.folded && reopenedUntouched.wrapper && !reopenedUntouched.visible && reopenedUntouched.toc,
          staleSave ? 'a stale Save paint and the newer draft share the untouched saved heading fold and anchor' :
            intermediate ? 'equal-byte first paint retains an untouched live fold made during an intermediate draft' :
              'equal-byte first paint retains the untouched saved heading fold and anchor on reopen',
          { sharedUntouched, untouched, reopenedUntouched });
        }
        if (!intermediate) check(reopened.id === originalFold.id && reopened.body === 'Original body.' &&
          reopened.folded && reopened.wrapper && !reopened.visible && reopened.toc &&
          fs.readFileSync(recreatedFile, 'utf8') === recreatedSaved,
        repaint ? 'equal-byte repaint and a later discarded draft preserve the saved fold on reopen' :
          'closing an equal-byte live revision reopens the exact saved fold and anchor', { originalFold, reopened });
        if (await page('isEditMode')) {
          await page('void changeCurrentDocumentEditor(false)');
          await waitPage('the reopened document left its clean editor', '!isEditMode && !readingRenderCompletion');
        }
    }

    const staleSource = '# Stale preview fixture\n\n' + recreatedHeading;
    await openSource('recreated-after-stale-preview', staleSource);
    const staleBefore = await toggle(by('Recreated'), true);
    await advanced();
    const staleStart = staleSource.indexOf(recreatedHeading);
    const staleDraft = staleSource.slice(0, staleStart);
    await page(`replaceEditorSourceRange(${staleStart}, ${staleSource.length}, '');
      markdownEditor.dispatchEvent(new Event('input'));
      clearTimeout(previewDebounceTimer);
      previewDebounceTimer = null;
      void renderMarkdown(${q(staleSource)}, 'light-format');`);
    assert.equal(await page(`CustomTabs.snapshotExactEditorContent() === ${q(staleDraft)} &&
      mountedHeadingFolds.snapshot.source === ${q(staleSource)}`), true, 'the stale paint landed on an exact newer draft');
    await replaceSource(staleStart, staleStart, recreatedHeading);
    await settle(staleSource);
    const staleAfter = await inspect(by('Recreated'));
    check(staleAfter.body === staleBefore.body && !staleAfter.folded && !staleAfter.wrapper &&
      staleAfter.visible && staleAfter.toc,
    'a stale preview cannot resurrect the fold of a manually recreated heading', { staleBefore, staleAfter });

    const closed = [];
    for (let i = 0; i < 13; i++) {
      const source = `# Churn ${i}\n\n## Cached\n\nBody ${i}.\n`;
      const file = await openSource(`churn-${i}`, source);
      closed.push({ file, source, owner: await activeTab(), folded: await toggle(by('Cached'), true) });
    }
    await openSource('cache-control', '# Cache control\n\n## Cached\n\nUnrelated body.\n');
    const mounted = await activeTab(), generation = await page('renderGeneration');
    for (const entry of closed) await closeBackground(entry.file, entry.owner);
    assert.equal(await activeTab(), mounted);
    assert.equal(await page('renderGeneration'), generation, 'background churn did not repaint the control');
    assert.equal((await inspect(by('Cached'))).folded, false);
    const reopenCached = async index => {
      const { file, source } = closed[index];
      await open(file, `Churn ${index}`);
      await settle(source, true);
      return inspect(by('Cached'));
    };
    const oldest = await reopenCached(0), newest = await reopenCached(closed.length - 1);
    check(!oldest.folded && oldest.visible && oldest.toc && newest.folded && newest.toc &&
      newest.id === closed.at(-1).folded.id, 'background close churn evicts the oldest fold and retains the most recent',
    { oldest, newest });

    const htmlTwin = '<div><h2 id="nested-reference">Nested reference</h2><p>Body.</p></div>';
    const authoredReference = `# Authored reference\n\n[authored]: /first\n` +
      `[authored]: /example 'title\n${htmlTwin}\nend'\n${htmlTwin}\n`;
    await openSource('authored-reference-title', authoredReference);
    const nestedReference = by('Nested reference');
    const nestedAt = () => page(`mountedHeadingFolds.mapped.find(row => row.header === ${nestedReference})?.start`);
    const renderedCount = await page(`viewer.querySelectorAll('h2[id^="nested-reference"]').length`);
    const nestedOffset = await nestedAt();
    const expectedOffset = authoredReference.lastIndexOf('<h2 id="nested-reference">');
    const hiddenOffset = authoredReference.indexOf('<h2 id="nested-reference">');
    check(renderedCount === 1 && hiddenOffset < expectedOffset && nestedOffset === expectedOffset,
      'nested authored heading does not bind to a hidden reference title',
      { renderedCount, hiddenOffset, nestedOffset, expectedOffset });

    const authoredQuote = '# Authored quote fixture\n\n## Authored quote\n\nOutside body.\n\n' +
      "> <div>\n> <!-- <h2 id='quote-owned'>Authored quote</h2> -->\n" +
      "> <h2 id='quote-owned'>Authored quote</h2>\n> <p>Original quoted body.</p>\n> </div>\n";
    await openSource('authored-quote', authoredQuote);
    const outside = by('Authored quote'), inside = by('Authored quote', 1);
    const before = await toggle(inside, true);
    assert.ok(before.quote && before.toc && before.id === 'quote-owned' && before.body === 'Original quoted body.');
    await page(`window.originalAuthoredQuote = ${inside}`);
    const changedQuote = authoredQuote.replace('Outside body.', 'Changed outside.').replace(
      'Original quoted body.', 'Changed quoted body.');
    await page(`void renderMarkdown(${q(changedQuote)}, 'full')`);
    await waitPage('the quoted HTML and outside block were both redrawn', `!readingRenderCompletion &&
      viewer.textContent.includes('Changed quoted body.') && !originalAuthoredQuote.isConnected`);
    const after = await inspect(inside);
    const mappedAt = await page(`mountedHeadingFolds.mapped.find(row => row.header === ${inside})?.start`);
    check(mappedAt === changedQuote.lastIndexOf("<h2 id='quote-owned'>") && after.id === before.id &&
      after.quote && after.folded && after.wrapper && after.toc && !after.visible &&
      after.body === 'Changed quoted body.' && !(await inspect(outside)).folded,
    'Quoted authored HTML retains its own fold and anchor on a disjoint redraw', { after, mappedAt });

    const authoredSame = '<h2 id="adjacent-owned">Same title</h2>';
    const authoredFirst = authoredSame + '\n<p>Adjacent body.</p>';
    const adjacentSource = '# Adjacent HTML roots\n\n## Same title\n\nMarkdown body.\n\n' +
      authoredFirst + '\n' + authoredSame + '\n<p>Distinct sibling body.</p>\n' +
      '<textarea>' + authoredSame + '</textarea>\n';
    await openSource('adjacent-authored-roots', adjacentSource, false);
    const plain = by('Same title'), adjacent = by('Same title', 1), sibling = by('Same title', 2);
    const folded = await toggle(adjacent, true);
    const siblingBefore = await inspect(sibling);
    assert.ok(folded.id === 'adjacent-owned' && folded.body === 'Adjacent body.' && !(await inspect(plain)).folded &&
      !siblingBefore.folded && siblingBefore.id !== folded.id && siblingBefore.body === 'Distinct sibling body.');
    await page(`window.adjacentFoldIdentities = [${adjacent}, ${sibling}].map(headingFoldIdentity);`);
    for (const changed of [false, true]) {
      const source = changed ? adjacentSource.replace('Markdown body.', 'An unrelated new body.')
        .replace(authoredFirst, authoredFirst.replace('\n', ' ')) : adjacentSource;
      const firstStart = source.indexOf(authoredSame);
      const secondStart = source.indexOf(authoredSame, firstStart + authoredSame.length);
      const generation = await page('renderGeneration');
      await page(`void renderMarkdown(${q(source)}, 'full')`);
      await waitPage('the adjacent-root fixture repainted', `renderGeneration > ${generation} && !readingRenderCompletion &&
        mountedHeadingFolds.snapshot.source === ${q(source)}`);
      const state = await inspect(adjacent);
      const owned = await page(`(() => {
        const starts = [${firstStart}, ${secondStart}];
        return [${adjacent}, ${sibling}].every((header, i) => {
          const row = mountedHeadingFolds.mapped.find(row => row.header === header);
          return row?.start === starts[i] && row.end === starts[i] + ${authoredSame.length} && row.scope === '/html:id' &&
            headingFoldIdentity(header) === adjacentFoldIdentities[i];
        });
      })()`);
      const twin = await inspect(sibling);
      check(owned && state.id === folded.id && state.folded && state.wrapper && !state.visible && state.toc &&
        state.body === 'Adjacent body.' && !(await inspect(plain)).folded &&
        twin.id === siblingBefore.id && !twin.folded && twin.visible && twin.toc && twin.body === siblingBefore.body,
      changed ? 'Adjacent authored heading retains its own fold after an unrelated source edit' :
        'Adjacent authored heading keeps its source-bound fold on unchanged repaint', { state, owned });
    }

    const star = '\u2b50', rocket = '\u{1f680}';
    const htmlHeading = '<h2>Release notes</h2>';
    const htmlSection = status => '# HTML status\r\n\r\n' + htmlHeading + '\r\n' +
      `<p>Status: ${status}</p>\r\n` + htmlHeading + '\r\n<p>Other release notes.</p>\r\n' +
      `<textarea>${htmlHeading}</textarea>\r\n`;
    await openSource('transformed-adjacent-html', htmlSection(star), false);
    const release = by('Release notes'), otherRelease = by('Release notes', 1);
    const releaseBefore = await toggle(release, true);
    const otherBefore = await inspect(otherRelease);
    assert.ok(releaseBefore.folded && releaseBefore.body === `Status: ${star}` &&
      otherBefore.id !== releaseBefore.id && otherBefore.visible && !otherBefore.folded,
    'two distinct authored headings and a rendered status must be present before repaint');
    await page(`window.statusFoldIdentities = [${release}, ${otherRelease}].map(headingFoldIdentity)`);
    const statuses = [];
    for (const [status, glyph] of [[':star:', star], [':rocket:', rocket], [':rocket:', rocket]]) {
      const source = htmlSection(status), normalized = source.replace(/\r\n/g, '\n');
      const starts = [normalized.indexOf(htmlHeading), normalized.indexOf(htmlHeading, normalized.indexOf(htmlHeading) + 1)];
      const generation = await page('renderGeneration');
      await page(`void renderMarkdown(${q(source)}, 'full')`);
      await waitPage('the transformed HTML repainted', `renderGeneration > ${generation} && !readingRenderCompletion &&
        mountedHeadingFolds.snapshot.source === ${q(normalized)}`);
      const state = await inspect(release), other = await inspect(otherRelease);
      assert.equal(state.body, `Status: ${glyph}`, 'the real renderer must expand the adjacent shortcode');
      const owned = await page(`(() => [${release}, ${otherRelease}].every((header, i) => {
        const row = mountedHeadingFolds.mapped.find(row => row.header === header);
        const start = ${q(starts)}[i];
        return row?.start === start && row.end === start + ${htmlHeading.length} && row.scope === '/html' &&
          headingFoldIdentity(header) === statusFoldIdentities[i];
      }))()`);
      statuses.push({ owned, state, other });
    }
    check(statuses.every(({ owned, state, other }) => owned && state.id === releaseBefore.id &&
      state.folded && state.wrapper && !state.visible && state.toc && other.id === otherBefore.id &&
      !other.folded && other.visible && other.toc && other.body === otherBefore.body),
    'Adjacent HTML emoji expansion preserves both exact heading identities and their folds', statuses);

    const renderFoldSource = async source => {
      const generation = await page('renderGeneration');
      await page(`void renderMarkdown(${q(source)}, 'full')`);
      await waitPage('new fold source repainted', `renderGeneration > ${generation} && !readingRenderCompletion &&
        mountedHeadingFolds?.snapshot.source === ${q(source)}`);
    };
    const twinHeading = '<h2>Visible release</h2>';
    const twinBlock = status => `${twinHeading}\n<p>Status: ${status}</p>\n`;
    const twinPrefix = `# Rendered HTML twin\n\n[ref]: /first\n[ref]: /second 'title\n${twinBlock(star)}end'\n`;
    const twinStart = twinPrefix + twinBlock(rocket);
    const twinDraft = twinPrefix + twinBlock(':star:');
    const twinHiddenAt = twinDraft.indexOf(twinHeading), twinVisibleAt = twinDraft.lastIndexOf(twinHeading);
    assert.ok(twinHiddenAt < twinVisibleAt && twinDraft.replace(':star:', star).split(twinBlock(star)).length === 3);
    await openSource('rendered-hidden-html-twin', twinStart, false);
    const visibleRelease = by('Visible release');
    const visibleFold = await toggle(visibleRelease, true);
    const htmlReceipt = (expr, start, end) => `(() => {
      const row = mountedHeadingFolds.mapped.find(row => row.header === ${expr});
      return row?.start === ${start} && row.end === ${end} && row.scope === '/html';
    })()`;
    assert.equal(visibleFold.body, `Status: ${rocket}`);
    const ownedBefore = await page(htmlReceipt(visibleRelease, twinVisibleAt, twinVisibleAt + twinHeading.length));
    await page(`window.visibleReleaseIdentity = headingFoldIdentity(${visibleRelease})`);
    await renderFoldSource(twinDraft);
    assert.equal(await page(`viewer.querySelectorAll('h2').length`), 1, 'the reference-title twin is not rendered');
    const twinAfter = await inspect(visibleRelease);
    assert.equal(twinAfter.body, `Status: ${star}`, 'production emoji expansion makes the rendered HTML a twin');
    const visibleReceipt = await page(htmlReceipt(visibleRelease, twinVisibleAt, twinVisibleAt + twinHeading.length));
    const retainedTwinIdentity = await page(`headingFoldIdentity(${visibleRelease}) === visibleReleaseIdentity`);
    check(ownedBefore && visibleReceipt && retainedTwinIdentity && twinAfter.id === visibleFold.id && twinAfter.folded &&
      twinAfter.wrapper && twinAfter.toc && !twinAfter.visible,
    'A rendered HTML twin in a hidden reference title cannot suppress the visible fold',
    { ownedBefore, visibleReceipt, retainedTwinIdentity, twinAfter });

    const eofTag = '<h2>Same at EOF</h2>';
    const eofStart = `# EOF HTML fixture\n\n${eofTag}\n\n<p>First body.</p>\n\n${eofTag}`;
    const eofAt = [eofStart.indexOf(eofTag), eofStart.lastIndexOf(eofTag)];
    const eofHeaders = [by('Same at EOF'), by('Same at EOF', 1)];
    await openSource('duplicate-authored-eof', eofStart, false);
    assert.equal(eofAt[1] + eofTag.length, eofStart.length);
    assert.equal(await page(`viewer.querySelectorAll('h2').length`), 2);
    for (const [i, header] of eofHeaders.entries()) {
      assert.equal(await page(htmlReceipt(header, eofAt[i], eofAt[i] + eofTag.length)), true);
    }
    // Collapse All records a fold even when the last heading has no body yet.
    await page(`document.getElementById('collapseAllBtn').click();
      window.eofFoldIdentities = [${eofHeaders}].map(headingFoldIdentity);
      window.eofFoldAnchors = [${eofHeaders}].map(header => header.id);`);
    assert.equal(await page(`eofFoldIdentities.every(identity => identity.collapsed) &&
      new Set(eofFoldAnchors).size === 2 && !readingCollapsibleSections.get(${eofHeaders[1]})`), true);
    const firstEof = await toggle(eofHeaders[0], false);
    await renderFoldSource(eofStart + '\n\n<p>Appended body.</p>');
    const eofStates = await Promise.all(eofHeaders.map(inspect));
    assert.deepEqual(eofStates.map(row => row.body), ['First body.', 'Appended body.']);
    const eofOwned = await Promise.all(eofHeaders.map((header, i) =>
      page(htmlReceipt(header, eofAt[i], eofAt[i] + eofTag.length))));
    const eofIdentities = await page(`[${eofHeaders}].every((header, i) =>
      headingFoldIdentity(header) === eofFoldIdentities[i] && header.id === eofFoldAnchors[i])`);
    check(eofOwned.every(Boolean) && eofIdentities && eofStates.every(row => row.toc) &&
      q(eofStates[0]) === q(firstEof) && eofStates[1].folded && eofStates[1].wrapper && !eofStates[1].visible,
    'Appending an HTML sibling at EOF retains every repeated authored fold and anchor',
    { eofOwned, eofIdentities, eofStates });

    const malformed = '# Browser heading boundary\n\n<h2 id="ignored-close">Release<table></h2></table> notes</h2>' +
      '<p>Status: :star:</p>\n';
    await openSource('ignored-authored-close', malformed, false);
    const ignored = 'viewer.querySelector("#ignored-close")';
    assert.equal(await page(`${ignored}?.textContent.replace(/\\s+/g, ' ').trim()`), 'Release notes',
      'the browser must ignore the first authored heading close while the table is open');
    const ignoredRange = await page(`(() => {
      const row = mountedHeadingFolds.mapped.find(row => row.header === ${ignored});
      return row ? [row.start, row.end] : null;
    })()`);
    check(ignoredRange === null, 'An ignored HTML closing tag cannot certify a shortened fold interval', ignoredRange);

    // Exercise the real metadata parser with opaque transforms production emoji expansion never performs.
    const refused = await page(`(() => {
      const assess = (raw, replace, replacement, expectedBody) => {
        const source = editorScroll.source(raw);
        source.replace(replace, replacement);
        const root = document.createElement('div');
        root.innerHTML = sanitizeHtml(source.parse(marked));
        const bindings = source.detach(root, sanitizeHtml);
        const heading = root.firstElementChild, body = heading?.nextElementSibling;
        return { setup: heading?.tagName === 'H2' && heading.textContent === 'Same' &&
          body?.tagName === 'P' && body.textContent === expectedBody &&
          source.warnings.has('opaque multi-root HTML block'),
          fold: source.foldHtmlSpans.get(heading) ?? null, mapped: bindings.has(heading) };
      };
      return [
        assess('<h2>Same</h2><p>one</p>', /<h2>Same<\\/h2><p>one/, raw => raw.replace('one', 'two'), 'two'),
        assess(':open:Same:close:<p>Body</p>', /:open:|:close:/g, tag => tag === ':open:' ? '<h2>' : '</h2>', 'Body'),
      ];
    })()`);
    assert.ok(refused.every(result => result.setup), 'both opaque transforms must produce the expected multi-root DOM');
    check(refused[0].fold === null && !refused[0].mapped,
      'Opaque HTML heading edges cannot claim a fold from interpolated offsets', refused[0]);
    check(refused[1].fold === null && !refused[1].mapped,
      'Generated HTML tags cannot claim a fold at exact but unauthored edges', refused[1]);

    const indentedTag = '<h2>Indented release</h2>';
    const standalone = '# Indented HTML root\n\n  ' + indentedTag + '\n\n<p>Status: :star:</p>\n';
    const joined = standalone.replace('</h2>\n\n<p>', '</h2>\n<p>');
    await openSource('indented-html-root', standalone, false);
    const indented = by('Indented release');
    const indentedFold = await toggle(indented, true);
    await page(`window.indentedFoldIdentity = headingFoldIdentity(${indented})`);
    const tagStart = standalone.indexOf(indentedTag);
    const atTag = `(() => {
      const header = ${indented}, row = mountedHeadingFolds.mapped.find(row => row.header === header);
      return row?.start === ${tagStart} && row.end === ${tagStart + indentedTag.length} &&
        headingFoldIdentity(header) === indentedFoldIdentity;
    })()`;
    const transitions = [await page(atTag)];
    for (const source of [joined, standalone]) {
      const generation = await page('renderGeneration');
      await page(`void renderMarkdown(${q(source)}, 'full')`);
      await waitPage('indented HTML repainted', `renderGeneration > ${generation} && !readingRenderCompletion &&
        mountedHeadingFolds.snapshot.source === ${q(source)}`);
      const state = await inspect(indented);
      assert.equal(state.body, `Status: ${star}`);
      transitions.push(await page(atTag) && state.folded && state.wrapper && !state.visible && state.toc &&
        state.id === indentedFold.id);
    }
    check(transitions.every(Boolean),
      'An indented authored heading keeps its exact fold span when HTML roots join and split', transitions);

    const pendingBase = '# Two Save requests\n\nOriginal body.\n';
    const pendingFile = await openSource('two-pending-saves', pendingBase);
    await advanced();
    const aText = '\n## First painted in B\n\nBody saved by A.\n';
    const bText = '\n## Draft only B\n\nBody rejected with B.\n';
    const sourceA = pendingBase + aText, sourceB = sourceA + bText;
    let releaseA, opened = 0;
    const holdA = new Promise(resolve => { releaseA = resolve; });
    const originalOpen = fs.promises.open;
    fs.promises.open = async function (file, flags, ...args) {
      if (flags === 'r+' && file === pendingFile) {
        if (++opened === 1) await holdA;
        else if (opened === 2) throw Object.assign(new Error('Owned second Save rejected before write'), { code: 'EIO' });
      }
      return originalOpen.call(this, file, flags, ...args);
    };
    try {
      await page(`
        window.twoFoldReceipts = [];
        window.stopTwoFoldReceipts = markaloo.onSaveMarkdownResult(result => twoFoldReceipts.push(result));
        markdownEditor.addEventListener('input', () => {
          saveButton.click();
          replaceEditorSourceRange(${sourceA.length}, ${sourceA.length}, ${q(bText)});
          markdownEditor.dispatchEvent(new Event('input'));
          saveButton.click();
          window.twoFoldRequests = [...pendingSaves.values()];
          if (twoFoldRequests.length !== 2 || twoFoldRequests.some((entry, i) =>
            !entry.foldCheckpoint?.partial || entry.foldCheckpoint.source !== [${q(sourceA)}, ${q(sourceB)}][i]) ||
            mountedHeadingFolds.snapshot.source !== ${q(pendingBase)}) throw new Error('Unproved two-Save setup');
        }, { once: true });
      `);
      await replaceSource(pendingBase.length, pendingBase.length, aText);
      await settle(sourceB);
      assert.equal(await page(`twoFoldRequests.every(entry => pendingSaves.get(entry.requestId) === entry) &&
        twoFoldReceipts.length === 0`), true);
      assert.deepEqual(fs.readFileSync(pendingFile), Buffer.from(pendingBase));
      const aFold = await toggle(by('First painted in B'), true);
      const bFold = await toggle(by('Draft only B'), true);
      assert.notEqual(aFold.id, bFold.id);
      releaseA();
      await waitPage('the two real Save requests settled', `!hasPendingSaveFor(currentFilePath) &&
        twoFoldRequests.every(entry => twoFoldReceipts.some(result => result.requestId === entry.requestId))`);
      assert.equal(opened, 2);
      const outcomes = await page(`twoFoldRequests.map(entry =>
        twoFoldReceipts.find(result => result.requestId === entry.requestId)).map(result =>
          [result.success, result.savedContent === ${q(sourceA)}, result.failurePhase])`);
      assert.deepEqual(outcomes, [[true, true, undefined], [false, false, 'pre-write']]);
      assert.deepEqual(fs.readFileSync(pendingFile), Buffer.from(sourceA));
      assert.equal(await page(`editSessionBaseline.exactDocument === ${q(sourceA)} &&
        editBaselineFolds.get(editSessionBaseline) === twoFoldRequests[0].foldCheckpoint &&
        CustomTabs.snapshotExactEditorContent() === ${q(sourceB)}`), true);
      await click('[data-dialog-choice="close"]');
      const liveWithoutA = pendingBase + bText;
      await replaceSource(pendingBase.length, sourceA.length, '');
      await settle(liveWithoutA);
      assert.equal(await page(`!${by('First painted in B')}`), true, "the live preview can no longer supply A's identity");
      await page('void changeCurrentDocumentEditor(false)');
      await waitPage('discard B after A succeeded', `document.querySelector(${q(confirm)})?.textContent ===
        'Discard and leave edit mode'`);
      await click(confirm);
      await settle(sourceA);
      const restored = await inspect(by('First painted in B'));
      check(restored.id === aFold.id && restored.folded && restored.wrapper && !restored.visible && restored.toc &&
        restored.body === 'Body saved by A.' && await page(`!${by('Draft only B')}`),
      'Save A keeps the first-painted fold and alias when later Save B fails', restored);
    } finally {
      releaseA();
      fs.promises.open = originalOpen;
      await page('window.stopTwoFoldReceipts?.()');
    }
    // Clear the injected failure through a real Save before opening another fixture.
    await save(sourceA, pendingFile, () => page('saveMarkdownFile(); [...pendingSaves.keys()][0]'));

    // Both history stops are drafts, so a saved copy cannot supply the deleted marker's successor.
    const markerSeed = '# Marker deletion seed\n\nSeed body.\n';
    const markerSource = '> ## Same\n>\n> First body.\n>\n> ## Same\n>\n> Second body.\n';
    const markerResult = '> ## Same\n>\n> Second body.\n';
    assert.deepEqual([markerSource.indexOf('## Same'), markerSource.lastIndexOf('## Same')], [2, 30]);
    assert.equal(markerSource.slice(0, 2) + markerSource.slice(30), markerResult);
    const markerFile = await openSource('quoted-marker-deletion', markerSeed);
    const markerOwner = await activeTab();
    await advanced();
    await replaceSource(0, markerSeed.length, markerSource);
    await settle(markerSource);
    await waitPage('the draft setup typing group is closed before the deletion', 'historyDebounceTimer === null');
    const firstMarker = by('Same'), secondMarker = by('Same', 1);
    const removed = await inspect(firstMarker);
    const surviving = await toggle(secondMarker, true);
    assert.deepEqual([removed.body, surviving.body], ['First body.', 'Second body.']);
    assert.ok(removed.visible && surviving.wrapper && !surviving.visible && removed.toc && surviving.toc);
    assert.notEqual(removed.id, surviving.id);
    await page(`window.markerHeadings = [${firstMarker}, ${secondMarker}].map(headingFoldIdentity);
      markdownEditor.addEventListener('beforeinput', event => {
        window.markerDeleteInput = [event.isTrusted, event.inputType, markdownEditor.selectionStart,
          markdownEditor.selectionEnd, markdownEditor.value];
      }, { once: true });`);
    await replaceSource(2, 30, '');
    await settle(markerResult);
    assert.deepEqual(await page('markerDeleteInput'), [true, 'deleteContentBackward', 2, 30, markerSource]);
    assert.deepEqual(await page(`[markdownEditor.selectionStart, markdownEditor.selectionEnd,
      document.activeElement === markdownEditor]`), [2, 2, true]);
    assert.deepEqual(fs.readFileSync(markerFile), Buffer.from(markerSeed));
    const survivorWitness = async () => {
      const observed = await inspect(firstMarker);
      assert.equal(observed.body, 'Second body.');
      assert.equal(await page(`!${secondMarker} && mountedHeadingFolds.mapped.filter(row =>
        row.header === ${firstMarker} && row.start === 2 && row.end === 9 && row.scope === '/BLOCKQUOTE').length === 1`), true);
      return { ...observed, original: await page(`headingFoldIdentity(${firstMarker}) === markerHeadings[1] &&
        document.getElementById(${q(surviving.id)}) === ${firstMarker}`) };
    };
    const deletedMarker = await survivorWitness();
    await click('#undoButton');
    await settle(markerSource);
    const undone = await Promise.all([inspect(firstMarker), inspect(secondMarker)]);
    const restoredMarkers = await page(`[${firstMarker}, ${secondMarker}].every((header, i) =>
      headingFoldIdentity(header) === markerHeadings[i])`);
    await click('#redoButton');
    await settle(markerResult);
    const redoneMarker = await survivorWitness();
    assert.deepEqual(fs.readFileSync(markerFile), Buffer.from(markerSeed));
    await save(markerResult, markerFile, () => page('saveButton.click(); [...pendingSaves.keys()][0]'));
    const closedMarker = await page(`window.closedMarker = ${firstMarker}; !!closedMarker`);
    assert.equal(closedMarker, true);
    await page('void changeCurrentDocumentEditor(false)');
    await settle(markerResult);
    await openSource('marker-deletion-other-owner', '# Marker deletion other owner\n\nOther body.\n', false);
    await closeBackground(markerFile, markerOwner);
    assert.equal(await page('!closedMarker.isConnected'), true);
    await open(markerFile, null, { visual: false });
    await settle(markerResult);
    const reopenedMarker = await survivorWitness();
    assert.notEqual(await activeTab(), markerOwner);
    assert.deepEqual(fs.readFileSync(markerFile), Buffer.from(markerResult));
    await screenshot('quoted-marker-reopened.png');
    check([deletedMarker, redoneMarker, reopenedMarker].every(row => row.original && row.id === surviving.id &&
      row.folded && row.wrapper && !row.visible && row.quote && row.toc) && restoredMarkers &&
      undone[0].id === removed.id && undone[0].body === 'First body.' && !undone[0].folded && undone[0].visible &&
      undone[1].id === surviving.id && undone[1].body === 'Second body.' && undone[1].folded && !undone[1].visible,
    'Advanced quoted marker deletion keeps the surviving fold and alias through Undo Redo and Save reopen',
    { deletedMarker, undone, redoneMarker, reopenedMarker, restoredMarkers });
  }

  const targetText = 'Case five heading';
  const prose = stress ? 'Duplicate target: review this block without touching its identical neighbor.' : 'Before insertion.';
  const compact = `# Stale alias fixture\n\n### ${targetText}\n\nRetired body.\n\n## Live\n\n${prose}\n\n` +
    'Body stays visible.\n\n- Unchanged item\n\n### Following\n\nFollowing body.\n';
  const bytes = stress ? gunzipSync(fs.readFileSync(path.join(__dirname, '..', '..', 'bench', 'c07', 'fixture.md.gz'))) :
    Buffer.from(compact);
  if (stress) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const [source, dest] of [['file-icon.png', 'markaloo-file.png'], ['app-icon.png', 'markaloo-icon.png'],
      ['logo.png', 'markaloo-logo.png']]) {
      fs.copyFileSync(path.join(__dirname, '..', '..', 'assets', source), path.join(evidence, dest));
    }
  }
  let starting = bytes.toString('utf8');
  const trial = await openSource(stress ? 'exact-fixture' : 'stale-alias', starting);
  if (stress) {
    assert.deepEqual(fs.readFileSync(trial), bytes);
    fs.copyFileSync(trial, path.join(evidence, 'exact-fixture-input.md'));
    await advanced();
    const seed = `### ${targetText}\n\nRetired body.\n\n`;
    const at = starting.indexOf('## Contents');
    assert.ok(at >= 0);
    const seeded = starting.slice(0, at) + seed + starting.slice(at);
    await replaceSource(at, at, seed);
    await settle(seeded);
    const retired = await toggle(by(targetText), true);
    assert.equal(retired.id, 'case-five-heading');
    await replaceSource(at, at + seed.length, '');
    await settle(starting);
    assert.equal(await page(`!document.getElementById(${q(retired.id)})`), true);
    await click('#exitEditBtn');
    await settle(starting, true);
    assert.deepEqual(fs.readFileSync(trial), bytes);
  } else {
    const retired = await toggle(by(targetText), true);
    assert.equal(retired.id, 'case-five-heading');
    await advanced();
    const removal = `### ${targetText}\n\nRetired body.\n\n`;
    const offset = starting.indexOf(removal);
    await replaceSource(offset, offset + removal.length, '');
    starting = starting.replace(removal, '');
    await settle(starting);
    assert.equal(await page(`!document.getElementById(${q(retired.id)})`), true);
    await click('#exitEditBtn');
    await settle(starting, true);
  }
  const acquirePickerWindow = async () => {
    if (!win.isFocused()) win.focus();
    await wait('the owned window can restore the native picker caret',
      async () => win.isFocused() && await page('document.hasFocus()'));
  };
  const locations = stress ? [
    { at: locate({ text: starting, find: prose }), text: prose, next: prose },
    { at: locate({ text: starting, find: 'Passage 039, checkpoint 01:' }),
      text: /^Passage 039, checkpoint 01:.+$/m.exec(starting)[0], next: 'Passage 040, checkpoint 01:' },
    { at: starting.lastIndexOf(prose), text: prose, next: 'Return to contents' },
  ] : [{ at: locate({ text: starting, find: prose }), text: prose, next: 'Body stays visible.' }];
  const reps = 50;
  const failures = [];
  const receipts = [];
  const headingSelection = at => `(() => {
    const heading = ${body(at)}, s = getSelection();
    return heading === document.activeElement && heading.contains(s.anchorNode) && heading.contains(s.focusNode)
      ? [s.anchorOffset, s.focusOffset, s.toString()] : null;
  })()`;
  const showHeading = async (name, upperThird = false) => {
    const target = by(targetText);
    await page(`(() => {
      const heading = ${target};
      heading.scrollIntoView({ block: 'center', behavior: 'instant' });
      if (${upperThird}) {
        const scroller = getViewerScroller(), view = scroller.getBoundingClientRect();
        const top = heading.getBoundingClientRect().top - view.top - view.height / 3;
        scroller.scrollBy({ top: top / scrollerScale(scroller), behavior: 'instant' });
      }
    })()`);
    await waitPage('the owned heading is in the captured viewport', `(() => {
      const h = ${target}, box = h.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight && box.height > 0 &&
        h.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    })()`);
    win.webContents.invalidate();
    await screenshot(name);
  };
  for (let n = 0; n < reps; n++) {
    await acquirePickerWindow();
    const { at, text, next } = locations[n % locations.length], end = at + text.length;
    assert.equal(starting.slice(end, end + 2), '\n\n');
    const typed = starting.slice(0, end) + `\n\n${targetText}` + starting.slice(end);
    const expected = starting.slice(0, end) + `\n\n### ${targetText}` + starting.slice(end);
    await focus(at, text.length);
    await frame();
    shortcut('Enter');
    await waitPage('Enter leaves the caret on the new editable line', `(() => {
      const el = document.activeElement, sel = getSelection();
      return el?.isContentEditable && el.tagName === 'P' && !el.textContent &&
        sel.isCollapsed && el.contains(sel.focusNode);
    })()`);
    await win.webContents.insertText(targetText);
    await settle(typed, true);
    await focus(end + 2, 11, 5);
    const expectedCaret = [11, 5, targetText.slice(5, 11)];
    assert.deepEqual(await page(headingSelection(end + 2)), expectedCaret, 'the picker starts with a reversed range');
    await style('h3');
    await settle(expected, true);
    const actual = await inspect(by(targetText));
    let selection;
    const caretDeadline = Date.now() + 2000;
    do {
      selection = await page(headingSelection(end + 2));
      if (q(selection) === q(expectedCaret)) break;
      await frame();
    } while (Date.now() < caretDeadline);
    if (stress) receipts.push({ trial: n + 1, sourceOffset: at, expectedSha256: createHash('sha256')
      .update(expected).digest('hex'), heading: actual, selection });
    if (actual.tag !== 'H3' || actual.folded || actual.wrapper || !actual.visible || !actual.toc ||
        !actual.body.startsWith(next) || actual.id !== 'case-five-heading' ||
        q(selection) !== q(expectedCaret)) {
      const focus = await page(`({ window: document.hasFocus(), active: document.activeElement?.outerHTML.slice(0, 120) })`);
      failures.push({ n, actual, selection, focus });
    }
    if (stress) {
      fs.writeFileSync(path.join(evidence, 'case5-h3-observations.json'), JSON.stringify(receipts, null, 2));
      if (n < locations.length) {
        await showHeading(`case5-h3-${n + 1}.png`, n === 1);
      }
    }
    if (stress && (n + 1) % 10 === 0) console.log(`H3 conversions observed: ${n + 1}/${reps}`);
    if (stress && n === reps - 1) {
      await save(expected, trial);
      const id = await activeTab();
      await openSource('stress-control', '# Different owner\n\nControl text.\n');
      await closeBackground(trial, id);
      await open(trial, 'Markaloo Visual Stress Document');
      await settle(expected, true);
      assert.deepEqual(fs.readFileSync(trial), Buffer.from(expected));
      const restored = await inspect(by(targetText));
      assert.equal(restored.folded, false);
      assert.equal(restored.id, 'case-five-heading');
      assert.equal(restored.toc, true);
      await showHeading('case5-reopened.png');
      break;
    }
    for (const expectedSource of [typed, starting]) {
      await click(action('undo'));
      await settle(expectedSource, true);
    }
  }
  if (stress) assert.equal(receipts.length, reps);
  check(failures.length === 0, `${reps} new H3 conversions never inherit a retired fold and preserve source, TOC and caret`,
    failures.slice(0, 3));
  if (!stress) assert.deepEqual(fs.readFileSync(trial), bytes);
  return results;
};
