'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const hash = text => createHash('sha256').update(text).digest('hex');
const q = JSON.stringify;

module.exports = async ({ evidence, rows, source, title, open, page, frame, exact, action, click, pointer, drag,
  save, screenshot, waitPage, ready, fixture }) => {
  const { createSession } = await import('./source.mjs');
  const report = { fixture: hash(source), matrix: [], native: [] };
  const file = path.join(evidence, 'list-toggle.md');
  const reportPath = path.join(evidence, 'list-toggle.json');
  const write = () => fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  const group = new Map(), parents = [];
  const eol = '\n';
  assert.ok(!source.includes('\r'), 'matrix expects the original LF fixture');
  for (const row of rows) {
    row.line = source.lastIndexOf(eol, row.from - 1) + 1;
    row.markerFrom = row.line + row.indent;
    row.ordered = /^\d/.test(row.marker);
    row.parent = parents[row.depth - 1];
    row.children = [];
    parents[row.depth] = row;
    const key = row.task != null ? 'task' : row.ordered ? 'numbers' : 'bullets';
    if (!group.has(key)) group.set(key, []);
    row.siblings = row.parent?.children ?? group.get(key);
    row.siblings.push(row);
  }
  const next = row => row.siblings[row.siblings.indexOf(row) + 1];
  const safe = (row, ordered) => !(row.children.length &&
    (ordered === row.ordered ? !row.parent : !row.ordered));
  const expected = (first, last, ordered) => {
    assert.equal(first.siblings, last.siblings);
    const siblings = first.siblings;
    const start = siblings.indexOf(first), end = siblings.indexOf(last);
    const removes = ordered === first.ordered;
    const selected = siblings.slice(start, end + 1);
    if (!selected.every(row => safe(row, ordered))) return null;
    const replacements = [];
    const blank = row => replacements.push([row.line, row.line, eol]);
    if (first.parent ? removes : start > 0) blank(first);
    const delimiter = ordered ? last === group.get('bullets').at(-1) || first === group.get('task')[0] ? ')' : '.' :
      first === group.get('numbers')[0] || last === group.get('numbers').at(-1) ? '+' : '-';
    for (const [index, row] of selected.entries()) {
      if (removes && index) blank(row);
      replacements.push([row.markerFrom, row.markerFrom + row.marker.length + Number(removes),
        removes ? '' : ordered ? `${index + 1}${delimiter}` : delimiter]);
      if (removes && row.children.length) blank(row.children[0]);
    }
    if (next(last) && (removes || !first.parent)) blank(next(last));
    let changed = source;
    for (let i = replacements.length - 1; i >= 0; i--) {
      const [from, to, insert] = replacements[i];
      changed = changed.slice(0, from) + insert + changed.slice(to);
    }
    return { changed, replacements };
  };
  const byteEdits = want => want?.replacements.map(([from, to, insert]) => [
    Buffer.byteLength(source.slice(0, from)), Buffer.byteLength(source.slice(0, to)), insert,
  ]) ?? [];
  const session = createSession(source);
  const points = new Map();
  for (const block of session.renderedBlocks()) {
    if (!block.listText) continue;
    const walk = plan => {
      for (const item of plan.items) {
        for (const part of item.parts) {
          if (part.run != null && part.text) points.set(block.from + part.from, { from: block.from, run: part.run });
        }
        if (item.nested) walk(item.nested);
      }
    };
    walk(block.listText);
  }
  for (const row of rows) {
    for (const ordered of [row.ordered, !row.ordered]) {
      const want = expected(row, row, ordered);
      const { from, run } = points.get(row.textFrom);
      const point = { run, offset: 3 };
      const record = { index: row.index, line: row.line, depth: row.depth, marker: row.marker,
        task: row.task ?? null, link: row.link, ordered, byteEdits: byteEdits(want) };
      report.matrix.push(record);
      assert.equal(session.source, source);
      const result = session.toggleMappedList(from, point, point, ordered);
      record.status = result.status;
      try {
        assert.equal(result.status, want ? 'changed' : 'rejected', `row ${row.index}, ordered=${ordered}`);
        if (!want) {
          assert.equal(session.source, source);
          assert.equal(session.canUndo, false);
        } else {
          assert.equal(session.source, want.changed, `exact draft at row ${row.index}`);
          const { from, to, insert } = result.splice;
          assert.equal(source.slice(0, from) + insert + source.slice(to), want.changed);
          const saved = session.save();
          assert.deepEqual(Buffer.from(saved), Buffer.from(want.changed));
          const reopened = createSession(Buffer.from(saved).toString('utf8'));
          assert.equal(reopened.source, want.changed);
          assert.ok(reopened.renderedBlocks().some(block => block.from === result.caret.listToggle[0].from));
          assert.deepEqual(result.caret.listToggle[0], result.caret.listToggle[1]);
          assert.ok(session.history('undo'));
          assert.equal(session.source, source);
          assert.ok(session.history('redo'));
          assert.equal(session.source, want.changed);
          assert.ok(session.history('undo'));
        }
      } catch (error) {
        record.error = error.stack;
        if (session.source !== source) session.history('undo');
        if (session.source !== source) {
          write();
          throw error;
        }
      }
    }
  }
  write();
  const errors = report.matrix.filter(entry => entry.error);
  console.log(`${errors.length ? 'FAIL' : 'PASS'} exact matrix: ${report.matrix.length} actions on ${rows.length} rows, ` +
    `${report.matrix.filter(entry => entry.status === 'changed').length} changed, ` +
    `${report.matrix.filter(entry => entry.status === 'rejected').length} refused, ${errors.length} mismatches`);

  const settled = () => waitPage('the exact list projection settled', ready, 24000);
  const openReady = async (target = fixture) => { await open(target, title); await settled(); };
  const endpoint = (row, offset) => `listToggleEndpoints(${row.index}, ${offset})`;
  await page(`window.listToggleEndpoints = (index, offset) => {
    const li = listProofItems()[index];
    const host = li.isContentEditable ? li : li.querySelector(':scope > span[contenteditable=true]');
    const node = host?.firstChild;
    if (node?.nodeType !== Node.TEXT_NODE || offset > node.length) throw Error('Unbound list endpoint ' + index);
    return [node, offset];
  };
  window.listToggleSelection = () => {
    const selection = getSelection();
    return [selection.anchorNode, selection.focusNode].map((node, i) => [
      node?.data?.trimStart().slice(0, 18), (i ? selection.focusOffset : selection.anchorOffset) -
        (node?.data?.length - node?.data?.trimStart().length),
      node?.parentElement?.closest('li')?.parentElement?.tagName ?? 'P',
      node?.parentElement?.closest('p,li')?.tagName,
    ]);
  }; void 0`);
  const select = async (a, b, offsets, nativeDrag) => {
    await page(`(() => {
      const a = ${endpoint(a, offsets[0])}, b = ${endpoint(b, offsets[1])};
      a[0].parentElement.scrollIntoView({block:'center',behavior:'instant'});
      a[0].parentElement.focus({preventScroll:true});
      if (!${nativeDrag}) getSelection().setBaseAndExtent(...a, ...b);
    })()`);
    await frame();
    if (!nativeDrag) return;
    const coords = await page(`[${endpoint(a, offsets[0])}, ${endpoint(b, offsets[1])}].map(([node, offset]) => {
      const range = new Range(); range.setStart(node, offset); range.setEnd(node, offset + 1);
      const glyph = range.getBoundingClientRect();
      if (!glyph.width || glyph.top < 0 || glyph.bottom > innerHeight) throw Error('Drag endpoint not visible');
      return { x: Math.round(glyph.left + glyph.width / 4), y: Math.round(glyph.top + glyph.height / 2) };
    })`);
    const [start, end] = coords;
    await drag(start, end);
  };
  const assertSource = async expected => {
    await waitPage('the expected native draft is published', `window.CustomTabs.snapshotExactEditorContent() === ${q(expected)}`, 8000);
    await settled();
    assert.equal(await exact(), expected);
  };
  const beforePoint = row => [row.text.trimStart().slice(0, 18), row.ordered ? 'OL' : 'UL'];
  const checks = (a, b, selection, ordered, offset, removes = false) => {
    for (const [index, row] of [a, b].entries()) {
      const [text, caret, tag, element] = selection[index];
      const [original, originalTag] = beforePoint(row);
      const literal = removes && row.task != null ? `[${row.task}] ` : '';
      assert.equal(text, (literal + original).slice(0, 18));
      assert.equal(caret, offset[index] + literal.length);
      if (removes) assert.equal(element, 'P');
      else assert.equal(tag, ordered == null ? originalTag : ordered ? 'OL' : 'UL');
    }
  };
  const run = async (label, a, b, ordered, { drag = false, keep = false, followup = false, snapHead = false } = {}) => {
    const [first, last] = a.index <= b.index ? [a, b] : [b, a];
    assert.ok(!snapHead || first === b && a !== b && a.siblings === b.siblings);
    const want = a.siblings === b.siblings ? expected(snapHead ? next(first) : first, last, ordered) : null;
    const toggle = action(ordered ? 'ordered' : 'bullet');
    const entry = { label, anchor: a.index, head: b.index, ordered, byteEdits: byteEdits(want) };
    report.native.push(entry);
    try {
      assert.equal(await exact(), source, 'native scenario starts at the pinned original');
      const warning = '#wysiwyg-surface [role=status]';
      if (await page(`document.querySelector(${q(warning)}).textContent !== ''`)) {
        await click('#wysiwyg-surface [aria-label="Dismiss Visual edit warning"]');
        assert.equal(await page(`document.querySelector(${q(warning)}).textContent`), '');
      }
      const offsets = [3, snapHead ? b.text.length : a === b ? 3 : 6];
      await select(a, b, offsets, drag);
      const selection = await page('listToggleSelection()');
      checks(a, b, selection, null, offsets);
      if (a.siblings === b.siblings) {
        await waitPage('list toolbar reflects the selected marker', `document.querySelector(${q(toggle)}).ariaPressed === ` +
          q(String(ordered === a.ordered)), 2000);
      }
      await pointer(toggle);
      if (want) {
        await assertSource(want.changed);
        const after = await page('listToggleSelection()');
        checks(a, snapHead ? next(b) : b, after, ordered, snapHead ? [offsets[0], 0] : offsets, ordered === a.ordered);
        await pointer(action('undo'));
        await assertSource(source);
        assert.deepEqual(await page('listToggleSelection()'), selection);
        await pointer(action('redo'));
        await assertSource(want.changed);
        assert.deepEqual(await page('listToggleSelection()'), after);
        if (keep) {
          assert.equal(await page(`(() => {
            const node = getSelection().focusNode;
            const paragraph = node?.parentElement?.closest('p');
            const link = paragraph?.querySelector('a[href="#middle-checkpoint"]');
            if (!link || link.textContent !== 'middle link') return false;
            paragraph.scrollIntoView({block:'center',behavior:'instant'});
            return true;
          })()`), true);
          await frame();
          await screenshot('mapped-list-toggle.png');
          await save(want.changed, file);
          assert.deepEqual(fs.readFileSync(file), Buffer.from(want.changed));
          await click(action('done'));
          await click('.tab.active .tab-close');
          await waitPage('saved test tab closed', `currentFilePath !== ${q(file)}`);
          await openReady(file);
          assert.equal(await exact(), want.changed);
          assert.equal(await page(`Array.from(viewer.querySelectorAll('p > a')).some(link =>
            link.textContent === 'middle link' && link.getAttribute('href') === '#middle-checkpoint' && !link.isContentEditable)`), true);
        } else {
          if (followup) {
            const surviving = next(a);
            const second = `(() => {
              const row = listProofItems().find(li => li.textContent.trim() === ${q(surviving.text)});
              const host = row?.querySelector(':scope > p > span[contenteditable=true], :scope > span[contenteditable=true]');
              const element = host ?? (row?.isContentEditable && row);
              if (!element) return false;
              element.focus({preventScroll:true});
              getSelection().collapse(element.firstChild, 3);
              return true;
            })()`;
            assert.equal(await page(second), true, 'the surviving right sibling still has a mapped host');
            await pointer(action('bullet'));
            await assertSource(want.changed.replace('2. ' + surviving.text, '- ' + surviving.text));
            await pointer(action('undo'));
            await assertSource(want.changed);
          }
          await pointer(action('undo'));
          await assertSource(source);
        }
      } else {
        await waitPage('the refused list action explains the protected change',
          `document.querySelector('#wysiwyg-surface [role=status]').textContent.includes('protected Markdown')`);
        assert.equal(await exact(), source);
        assert.deepEqual(await page('listToggleSelection()'), selection);
      }
      entry.pass = true;
    } catch (error) {
      entry.error = error.stack;
      if (await exact() !== source && !keep) {
        await pointer(action('undo'));
        await assertSource(source);
      }
    } finally {
      write();
      console.log(`${entry.pass ? 'PASS' : 'FAIL'} ${label}${entry.error ? ` -> ${entry.error}` : ''}`);
    }
  };
  fs.copyFileSync(fixture, file);
  await openReady(file);
  const bullets = group.get('bullets'), numbers = group.get('numbers'), tasks = group.get('task');
  await run('native first bullet unwrap', bullets[0], bullets[0], false);
  await run('native middle bullet forward drag and convert', bullets[3], bullets[4], true, { drag: true });
  await run('native ordered backward range with preserved suffix numbering', numbers[4], numbers[3], true);
  await run('native last numbered row converts without joining the task list', numbers.at(-1), numbers.at(-1), false);
  const nested = numbers.find(row => row.children.length).children;
  await run('native nested numbered top item unwrap and surviving sibling can still toggle',
    nested[0], nested[0], true, { followup: true });
  await run('native nested numbered range converts both siblings', nested[1], nested[0], false);
  const bulletParent = bullets.find(row => row.children.length);
  await run('native cannot widen a marker past its preserved child indentation', bulletParent, bulletParent, true);
  await run('native cannot toggle across different list parents', bulletParent, bulletParent.children[0], false);
  await run('native checked task converts without changing its checkbox', tasks[0], tasks[0], true);
  await run('native backward task range snaps the excluded head to the next editable run',
    tasks[2], tasks[0], true, { snapHead: true });
  const invalid = { label: 'native multiple table cells cannot authorize a list toggle' };
  report.native.push(invalid);
  try {
    const before = await exact();
    const proof = await page(`(() => {
      const [a,b] = viewer.querySelectorAll('table tbody tr:first-child td');
      viewer.focus({preventScroll:true});
      getSelection().setBaseAndExtent(a.firstChild, 1, b.firstChild, 2);
      return getSelection().anchorNode.parentElement.closest('td') !== getSelection().focusNode.parentElement.closest('td');
    })()`);
    assert.equal(proof, true);
    const toggle = action('bullet');
    await waitPage('bullet action is disabled across table cells', `document.querySelector(${q(toggle)}).disabled`);
    await pointer(toggle);
    assert.equal(await exact(), before);
    invalid.pass = true;
  } catch (error) {
    invalid.error = error.stack;
  }
  write();
  console.log(`${invalid.pass ? 'PASS' : 'FAIL'} ${invalid.label}${invalid.error ? ` -> ${invalid.error}` : ''}`);
  await run('native link-adjacent task unwrap, exact Save and reopen', tasks.at(-1), tasks.at(-1), false, { keep: true });
  return [!errors.length, ...report.native.map(entry => !!entry.pass)];
};
