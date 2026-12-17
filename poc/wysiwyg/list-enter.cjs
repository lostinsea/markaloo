'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;
const fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';
const hash = data => createHash('sha256').update(data).digest('hex');
const title = 'Markaloo Visual Stress Document';
const section = 'Lists and links';
const matchLine = /^( *)([-+*]|\d+[.)]) (?:\[([ xX])\] )?([^\r\n]+)(\r\n?|\n|$)/gm;

module.exports = async function listEnter({ evidence, action, open, page, frame, wait, waitPage, click,
  shortcut, exact, save, screenshot, fixture, smoke }) {
  const ready = file => `currentFilePath === ${q(file)} && visualSurface?.owner === fileOpenSequence &&
    !readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`;
  const welcome = async (file, heading) => {
    await open(file, heading);
    await waitPage('settled list owner', ready(file), 24000);
  };
  const reopen = async (file, heading) => {
    await click(action('done'));
    await waitPage('saved Reading owner', `currentFilePath === ${q(file)} && !isEditMode && !hasUnsavedChanges`);
    await click('.tab.active .tab-close');
    await waitPage('disposable tab closed', `currentFilePath !== ${q(file)} &&
      ![...document.querySelectorAll('.tab')].some(tab => tab.title === ${q(file)})`);
    await welcome(file, heading);
  };
  const settle = async (file, source) => {
    try { await wait('exact source after the action', async () => await exact() === source, 5000); }
    catch (error) {
      const observed = await exact();
      let at = 0;
      while (at < source.length && at < observed.length && source[at] === observed[at]) at++;
      throw new Error(`Source differs at ${at}: expected ${q(source.slice(at, at + 50))},
        observed ${q(observed.slice(at, at + 50))}`, { cause: error });
    }
    await waitPage('matching Visual projection', ready(file), 18000);
  };
  await page(`window.listEnterRows = () => {
    const blocks = visualRendered.blocks;
    const start = blocks.findIndex(b => b.type === 'heading' && b.body.textContent === ${q(section)});
    if (start < 0) throw new Error('Missing lists section');
    const end = blocks.findIndex((b, i) => i > start && /^H[12]$/.test(b.body.tagName));
    return blocks.slice(start + 1, end < 0 ? undefined : end)
      .filter(b => b.type === 'list').flatMap(b => [...b.body.querySelectorAll('li')]);
  };
  window.listEnterHosts = row => row.isContentEditable ? [row] :
    [...row.querySelectorAll(':scope > span[contenteditable=true]')];
  window.listEnterState = index => {
    const row = listEnterRows()[index], hosts = listEnterHosts(row);
    const box = row.querySelector(':scope > input'), link = row.querySelector(':scope > a');
    let depth = 0;
    for (let parent = row.parentElement.closest('li'); parent; parent = parent.parentElement.closest('li')) depth++;
    const host = hosts.find(el => el === document.activeElement), sel = getSelection();
    return {
      text: [...row.childNodes].filter(n => n.nodeType === Node.TEXT_NODE || n.matches?.('span, a'))
        .map(n => n.textContent).join('').trim(),
      depth, tag: row.parentElement.tagName, ordinal: row.parentElement.tagName === 'OL'
        ? row.parentElement.start + [...row.parentElement.children].indexOf(row) : null,
      checked: box?.checked ?? null, disabled: box?.disabled ?? null, link: link?.getAttribute('href') ?? null,
      linkEditable: !!link?.isContentEditable, hosts: hosts.map(el => el.textContent),
      caret: host && sel.isCollapsed && (sel.focusNode === host || sel.focusNode === host.firstChild)
        ? { run: hosts.indexOf(host), offset: sel.focusOffset } : null,
    };
  };
  window.listEnterKey = null;
  viewer.addEventListener('keydown', event => {
    if (event.isTrusted && event.target === document.activeElement) listEnterKey = event.key;
  }, true); void 0`);
  const status = () => page(`document.querySelector(${q('#wysiwyg-surface [role="status"]')}).textContent`);
  const state = index => page(`listEnterState(${index})`);
  const focus = (index, run, offset) => page(`(() => {
    const row = listEnterRows()[${index}], host = listEnterHosts(row)[${run}], node = host?.firstChild;
    if (node?.nodeType !== Node.TEXT_NODE || node.length < ${offset}) throw new Error('Missing source-mapped text point');
    host.scrollIntoView({block:'center', behavior:'instant'});
    host.focus({preventScroll:true});
    getSelection().setBaseAndExtent(node, ${offset}, node, ${offset});
    return listEnterState(${index});
  })()`);
  const enter = async () => {
    await page('listEnterKey = null; void 0');
    shortcut('Enter');
    await waitPage('trusted Enter at the focused host', 'listEnterKey === "Enter"', 3000);
  };
  const caret = async (index, run, offset) => assert.deepEqual((await state(index)).caret, { run, offset });
  const results = [];
  const verdict = (name, error) => {
    results.push(!error);
    console.log(error ? `FAIL ${name}  -> ${error.stack}` : `PASS ${name}`);
  };
  async function split(file, before, after, left, right, offset, check, run = 0) {
    assert.deepEqual((await focus(left, run, offset)).caret, { run, offset });
    await enter();
    if (await status() && await exact() === before) throw new Error(await status());
    await settle(file, after);
    await caret(right, 0, 0);
    assert.doesNotMatch(await status(), /Advanced/);
    await check?.();
    shortcut('Z', 'control');
    await settle(file, before);
    await caret(left, run, offset);
    shortcut('Y', 'control');
    await settle(file, after);
    await caret(right, 0, 0);
  }

  const header = '# List Enter controls\r\n\r\n## Lists and links\r\n\r\n';
  const controls = [
    { name: 'bullet at start with descendants and mixed endings', before: '- Parent\r\n  - Child\n- Neighbor\r',
      after: '- \r\n  - Child\n- Parent\n- Neighbor\r', left: 0, right: 2, offset: 0 },
    { name: 'bullet at end with an empty continuation', before: '* Parent\r\n  * Child\n* Neighbor',
      after: '* Parent\r\n  * Child\n*\n* Neighbor', left: 0, right: 2, offset: 6 },
    { name: 'numbered conflicting marker and nested mixed endings', before: '7) Parent\r\n   - Child\n40) AlphaBeta\r8) Neighbor',
      after: '7) Parent\r\n   - Child\n40) Alpha\r9) Beta\r8) Neighbor', left: 2, right: 3, offset: 5 },
    { name: 'checked task with a protected reference link', before: '- [X] Send it [there][link].\r\n- [ ] Next\n\n[link]: #target\n',
      after: '- [X] Send\r\n- [ ] &#32;it [there][link].\r\n- [ ] Next\n\n[link]: #target\n', left: 0, right: 1, offset: 4,
      check: async () => {
        assert.equal((await state(0)).checked, true);
        const { checked, disabled, link, linkEditable } = await state(1);
        assert.deepEqual({ checked, disabled, link, linkEditable },
          { checked: false, disabled: true, link: '#target', linkEditable: false });
      } },
    { name: 'task at end with an empty unchecked continuation', before: '- [x] Alpha\n- [ ] Other',
      after: '- [x] Alpha\n- [ ] &#x20;\n- [ ] Other', left: 0, right: 1, offset: 5 },
    { name: 'nested ordered item without final newline', before: '- Parent\r\n  7. Alpha\r\n  8. Middle',
      after: '- Parent\r\n  7. Alpha\r\n  8. Mid\r\n  9. dle', left: 2, right: 3, offset: 3 },
    { name: 'right-hand caret immediately before a leading reference link',
      before: '- [x] Send [there][link].\n- [ ] Next\n\n[link]: #target\n',
      after: '- [x] Send \n- [ ] [there][link].\n- [ ] Next\n\n[link]: #target\n', left: 0, right: 1, offset: 5,
      check: async () => {
        assert.deepEqual((await state(1)).hosts, ['', '.']);
        assert.equal((await state(1)).link, '#target');
        assert.equal((await state(1)).linkEditable, false);
      } },
    { name: 'an ordered rollover retains the existing child indentation',
      before: '8. AlphaBeta\r\n9. Parent\n   - Child',
      after: '8. Alpha\r\n9. Beta\r\n9. Parent\n   - Child', left: 0, right: 1, offset: 5,
      check: async () => {
        assert.equal((await state(2)).ordinal, 10);
        assert.equal((await state(3)).depth, 1);
      } },
    { name: 'an empty nested dash does not turn its parent into a heading',
      before: '- Parent\n  - Middle\r\n     1. Child\n- Neighbor',
      after: '- Parent\n  - &#x20;\r\n     1. Child\n  - Middle\n- Neighbor', left: 1, right: 3, offset: 0 },
    { name: 'one moved task space is not the empty task placeholder',
      before: '- [x] Alpha\n- [ ] Next \n- [ ] Other', after: '- [x] Alpha\n- [ ] Next\n- [ ] &#32;\n- [ ] Other',
      left: 1, right: 2, offset: 4, check: async () => assert.deepEqual((await state(2)).hosts, [' ']) },
  ];
  for (const [i, control] of controls.entries()) {
    const file = path.join(evidence, `list-enter-control-${i}.md`);
    const before = header + control.before, after = header + control.after;
    fs.writeFileSync(file, before);
    await welcome(file, 'List Enter controls');
    try {
      await split(file, before, after, control.left, control.right, control.offset, control.check);
      if (i === 3 && !smoke) await screenshot('mapped-task-enter.png');
      assert.deepEqual(fs.readFileSync(file), Buffer.from(before));
      await save(after, file);
      await reopen(file, 'List Enter controls');
      await settle(file, after);
      assert.ok((await state(control.right)).hosts.length, 'the continuation still maps after reopen');
      verdict(control.name);
    } catch (error) {
      verdict(control.name, error);
      // Independent fixtures may proceed only with a known clean tab.
      assert.equal(await exact(), before);
      assert.equal(await page('!hasUnsavedChanges && !pendingSaves.size'), true);
    }
  }

  for (const [name, list] of [
    ['multiline parent', '- Parent with a continuation\r\n  on a second physical line.\r\n  - Unsupported child.\r\n'],
    ['unmapped marker spacing', '-  Parent\r\n   - Unsupported child.\r\n'],
  ]) {
    const protectedSource = header + list;
    const protectedFile = path.join(evidence, `list-enter-protected-${name}.md`);
    fs.writeFileSync(protectedFile, protectedSource);
    const protectedRow = `listEnterRows()[1]`;
    await welcome(protectedFile, 'List Enter controls');
    assert.equal(await page(`(() => {
      const row = ${protectedRow}, node = row.firstChild;
      if (row.isContentEditable || row.querySelector('[contenteditable]') || node.data !== 'Unsupported child.') return false;
      viewer.focus();
      getSelection().collapse(node, 4);
      return document.activeElement === viewer && getSelection().focusNode === node;
    })()`), true);
    await enter();
    await frame();
    assert.equal(await exact(), protectedSource);
    assert.equal(await page(`document.activeElement === viewer && getSelection().focusNode?.parentElement ===
      ${protectedRow} && getSelection().focusOffset === 4 && !${protectedRow}.querySelector('[contenteditable]')`), true);
    assert.deepEqual(fs.readFileSync(protectedFile), Buffer.from(protectedSource));
    verdict(`the preexisting ${name} list still refuses Enter`);
  }
  if (smoke) return results;

  const original = fs.readFileSync(fixture);
  assert.equal(original.length, 526366);
  assert.equal(hash(original), fixtureHash);
  const source = original.toString('utf8');
  const start = source.indexOf(`## ${section}`);
  const end = source.indexOf('\n## ', start + 1);
  assert.ok(start > 0 && end > start);
  const matches = [...source.slice(start, end).matchAll(matchLine)];
  const rows = matches.map(([, indent, marker, task, text, ending], index) => {
    const from = start + matches[index].index;
    return { index, from, byteFrom: Buffer.byteLength(source.slice(0, from)), indent, marker, task, text, ending };
  });
  const cohort = row => row.indent ? 'nested' : row.task != null ? 'tasks' : /^\d/.test(row.marker) ? 'numbered' : 'bullets';
  const inventory = Object.groupBy(rows, cohort);
  assert.deepEqual(Object.fromEntries(Object.entries(inventory).map(([key, group]) => [key, group.length])),
    { bullets: 100, numbered: 100, nested: 48, tasks: 3 });
  const project = [...rows];
  let depth = [''];
  for (const row of rows) {
    while (depth.at(-1).length > row.indent.length) depth.pop();
    if (depth.at(-1) !== row.indent) depth.push(row.indent);
    row.depth = depth.length - 1;
    row.status = 'NOT RUN';
  }
  for (const asset of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
    fs.copyFileSync(path.join(path.dirname(fixture), asset), path.join(evidence, asset), fs.constants.COPYFILE_EXCL);
  }
  const matrix = path.join(evidence, 'list-enter-matrix.json');
  const stamp = () => fs.writeFileSync(matrix, JSON.stringify({ fixture: fixtureHash, rows }, null, 2));
  const file = path.join(evidence, 'mapped-list-enter.md');
  fs.writeFileSync(file, original);
  await welcome(file, title);
  assert.equal(await exact(), source);
  assert.equal(await page('listEnterRows().length'), rows.length);
  const verify = (row, actual) => {
    assert.equal(actual.depth, row.depth);
    assert.equal(actual.tag, /^\d/.test(row.marker) ? 'OL' : 'UL');
    assert.equal(actual.ordinal, /^\d/.test(row.marker) ? Number(row.marker.slice(0, -1)) : null);
    assert.equal(actual.checked, row.task == null ? null : row.task !== ' ');
    assert.equal(actual.disabled, row.task == null ? null : true);
    assert.equal(actual.link, /\[middle\]$/.test(row.text.replace(/\.$/, '')) ? '#middle-checkpoint' : null);
    assert.equal(actual.linkEditable, false);
    assert.equal(actual.text, row.text.replace(/\[([^\]]+)\]\[middle\]/g, '$1').trim());
    assert.ok(actual.hosts.length, 'the row has a writable host');
  };
  let expected = source, blocked = false;
  // Work backwards: every unprocessed row keeps its original source offset
  // and DOM index. Each edit stays in the cumulative saved document.
  for (const row of rows.toReversed()) {
    if (blocked) {
      row.status = 'BLOCKED';
      continue;
    }
    const { index, from, indent, task, text, marker } = row;
    try {
      const current = project[index];
      assert.equal(current, row);
      const actual = await state(index);
      verify(row, actual);
      const offset = 4;
      assert.ok(actual.hosts[0].length > offset && text.startsWith(actual.hosts[0]));
      row.caret = offset;
      row.sourceOffset = from + indent.length + marker.length + 1 + (task == null ? 0 : 4) + offset;
      row.splitByte = row.byteFrom + Buffer.byteLength(source.slice(from, row.sourceOffset));
      const parsed = [...expected.slice(start, expected.indexOf('\n## ', start + 1)).matchAll(matchLine)];
      assert.equal(parsed.length, project.length);
      const lines = parsed.map(match => match[0]);
      assert.equal(start + parsed[index].index, from);
      let endIndex = index + 1;
      while (project[endIndex]?.depth > row.depth) endIndex++;
      const ordered = /^\d/.test(marker);
      const nextMarker = ordered ? `${Number(marker.slice(0, -1)) + 1}${marker.at(-1)}` : marker;
      for (let i = endIndex; ordered && i < project.length; i++) {
        if (project[i].depth < row.depth || project[i].depth === row.depth &&
            (!/^\d/.test(project[i].marker) || project[i].task != null)) break;
        if (project[i].depth === row.depth) {
          // In this fixture all ordinals in each ordered run are canonical.
          const previous = project[i].marker, next = `${Number(previous.slice(0, -1)) + 1}${previous.at(-1)}`;
          lines[i] = lines[i].replace(previous + ' ', next + ' ');
        }
      }
      const cursor = row.sourceOffset - from;
      const last = parsed[endIndex - 1];
      assert.ok(last[5]);
      const left = { ...row, text: text.slice(0, offset) };
      const right = { ...row, marker: nextMarker, task: task == null ? null : ' ', text: text.slice(offset) };
      const authoredRight = right.text.replace(/^ +/, spaces => '&#32;'.repeat(spaces.length));
      lines[index] = lines[index].slice(0, cursor) + row.ending;
      lines.splice(endIndex, 0, indent + nextMarker + ' ' + (task == null ? '' : '[ ] ') + authoredRight + last[5]);
      // Reassemble from exact physical lines while retaining any gaps and all
      // bytes after the last row, including the reference definitions.
      let after = expected.slice(0, start + parsed[0].index);
      for (let i = 0; i < parsed.length; i++) {
        after += lines[i + Number(i >= endIndex)];
        const to = start + parsed[i].index + parsed[i][0].length;
        if (i + 1 === endIndex) after += lines[endIndex];
        after += expected.slice(to, i + 1 < parsed.length ? start + parsed[i + 1].index : undefined);
      }
      await split(file, expected, after, index, endIndex, offset);
      for (let i = endIndex; ordered && i < project.length; i++) {
        const changed = /^( *)(\d+[.)]) /.exec(lines[i + 1])?.[2];
        if (changed && changed !== project[i].marker) project[i] = { ...project[i], marker: changed };
      }
      project[index] = left;
      project.splice(endIndex, 0, right);
      expected = after;
      row.status = 'PASS';
      row.enter = row.undo = row.redo = true;
      console.log(`PASS row ${index} ${cohort(row)} ${marker} at ${row.sourceOffset}`);
    } catch (error) {
      row.status = 'FAIL';
      row.error = error.stack;
      console.error(`FAIL row ${index}: ${error.stack}`);
      blocked = await exact() !== expected || !await page(ready(file));
    }
    if (blocked || index % 10 === 0) stamp();
  }
  stamp();
  assert.deepEqual(fs.readFileSync(file), original);
  if (!blocked && expected !== source) {
    await save(expected, file);
    await reopen(file, title);
    await settle(file, expected);
    const reopened = await page(`listEnterRows().map((_, i) => listEnterState(i))`);
    assert.equal(reopened.length, project.length);
    for (const [i, item] of project.entries()) {
      verify(item, reopened[i]);
      if (rows[item.index].status === 'PASS') {
        const row = rows[item.index];
        row.reopened = (row.reopened ?? 0) + 1;
      }
    }
    stamp();
    console.log(`Saved and reopened SHA256 ${hash(fs.readFileSync(file))}`);
  }
  verdict('all 251 actual list rows split with exact source, caret, history and Save/reopen',
    rows.every(row => row.status === 'PASS' && row.reopened === 2) ? null : new Error('See list-enter-matrix.json'));
  return results;
};
