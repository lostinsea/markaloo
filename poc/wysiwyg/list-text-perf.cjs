'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;

module.exports = async ({ evidence, rows, source, page, win, shortcut, waitPage, exact, action, click, screenshot }) => {
  const reportOnly = process.env.MARKALOO_LIST_PERF_REPORT === '1';
  const representative = process.env.MARKALOO_LIST_PERF_REPRESENTATIVE === '1';
  const category = row => row.task != null ? 'task' : row.indent ? 'nested' : /^\d/.test(row.marker) ? 'numbered' : 'bullet';
  const counts = { bullet: 100, numbered: 100, nested: 48, task: 3 };
  for (const [name, count] of Object.entries(counts)) {
    assert.equal(rows.filter(row => category(row) === name).length, count, name);
  }
  const sample = [];
  const failures = [];
  const report = path.join(evidence, 'list-text-perf.json');
  const stamp = () => fs.writeFileSync(report, JSON.stringify({ rows, samples: sample, failures }, null, 2));
  await page(`(async () => {
    const module = await import('marked');
    for (const Lexer of new Set([marked.Lexer, module.Lexer])) {
      const lex = Lexer.prototype.lex;
      Lexer.prototype.lex = function (text, ...rest) {
        window.listPerfLex?.push(text.length);
        return lex.call(this, text, ...rest);
      };
    }
    window.listPerfHost = index => {
      const row = listProofItems()[index];
      return row.isContentEditable ? row : row.querySelector(':scope > span[contenteditable=true]');
    };
    window.listPerfFocus = (locate, offset, text, scroll) => {
      const host = locate();
      if (!host?.isContentEditable || host.firstChild?.data !== text) throw new Error('Mapped text is not editable');
      if (scroll) host.scrollIntoView({ block: 'center', behavior: 'instant' });
      host.focus({ preventScroll: true });
      getSelection().collapse(host.firstChild, offset);
      if (document.activeElement !== host || getSelection().focusNode !== host.firstChild) throw new Error('Unowned caret');
    };
    window.listPerfArm = (locate, type, text, offset) => {
      window.listPerfResult = null;
      const origin = locate();
      const list = origin.closest('ul,ol');
      const root = list?.closest('#viewer > ul,#viewer > ol') ?? list;
      const anchor = list?.querySelector('a,input,li ul,li ol');
      const listen = event => {
        const started = performance.now(), generation = renderGeneration;
        const lexed = window.listPerfLex = [];
        if (!event.isTrusted || event.inputType !== type || event.target !== origin) {
          window.listPerfResult = { error: event.inputType }; return;
        }
        const check = () => {
          const host = locate(), selection = getSelection();
          if (!event.defaultPrevented || host?.firstChild?.data !== text || host !== document.activeElement ||
              !selection.isCollapsed || selection.focusNode !== host.firstChild || selection.focusOffset !== offset ||
              visualRendered?.source !== window.CustomTabs.snapshotExactEditorContent()) return;
          observer.disconnect();
          const dom = performance.now() - started;
          requestAnimationFrame(() => {
            window.listPerfLex = null;
            window.listPerfResult = { dom, raf: performance.now() - started, renders: renderGeneration - generation,
              // Full-document render/protection lexers may strip fences or normalize
              // the source before lexing. Fixture list slices are far below this cutoff.
              whole: lexed.filter(length => length >= listProofExpected.length * 0.95).length, lexed,
              mounted: host === origin && (!anchor || root.contains(anchor)),
              validation: document.querySelector('#wysiwyg-surface [role="status"]').dataset.validation };
          });
        };
        observer = new MutationObserver(check);
        observer.observe(viewer, { subtree: true, characterData: true, childList: true });
        queueMicrotask(check);
      };
      let observer;
      window.addEventListener('beforeinput', listen, { capture: true, once: true });
      window.stopListPerf = () => {
        window.listPerfLex = null;
        observer?.disconnect();
        window.removeEventListener('beforeinput', listen, true);
      };
    };
  })()`);
  const edit = async (label, row, locate, operation, text, offset, draft, character) => {
    await page(`listPerfArm(${locate}, ${q(operation)}, ${q(text)}, ${offset}); void 0`);
    try {
      if (operation === 'insertText') win.webContents.sendInputEvent({ type: 'char', keyCode: character });
      else shortcut(operation === 'deleteContentBackward' ? 'Backspace' : 'Delete');
      await waitPage(`${label}: ${operation} reached exact DOM/caret`, 'window.listPerfResult', 8000);
      const seen = await page('window.listPerfResult');
      assert.equal(seen.error, undefined, label);
      assert.equal(await exact(), draft, label);
      sample.push({ label, row, operation, ...seen });
    } finally {
      await page('window.stopListPerf()');
    }
  };
  const cycle = async (label, row, locate, text, from, basis = source) => {
    const pos = Math.min(4, text.length - 1);
    assert.ok(pos > 0 && basis.slice(from, from + text.length) === text, label);
    const inserted = text.slice(0, pos) + 'x' + text.slice(pos);
    const draft = basis.slice(0, from + pos) + 'x' + basis.slice(from + pos);
    await page(`listPerfFocus(${locate}, ${pos}, ${q(text)}, true); void 0`);
    await edit(label, row, locate, 'insertText', inserted, pos + 1, draft, 'x');
    await edit(label, row, locate, 'deleteContentBackward', text, pos, basis);
    const shortened = text.slice(0, pos) + text.slice(pos + 1);
    const erased = basis.slice(0, from + pos) + basis.slice(from + pos + 1);
    await edit(label, row, locate, 'deleteContentForward', shortened, pos, erased);
    await edit(label, row, locate, 'insertText', text, pos + 1, basis, text[pos]);
  };
  stamp();
  let intact = true;
  const seenCategory = new Set();
  for (const row of rows) {
    const label = category(row);
    const first = !seenCategory.has(label);
    if (!intact || representative && !first) continue;
    seenCategory.add(label);
    try {
      const shape = () => page(`(() => {
        const { text, tag, depth, checked, disabled, href, linkEditable, host } = listProofRow(${row.index});
        return { text, tag, depth, checked, disabled, href, linkEditable, host };
      })()`);
      const before = await shape();
      assert.deepEqual(before, { text: row.visible, tag: /^\d/.test(row.marker) ? 'OL' : 'UL', depth: row.depth,
        checked: row.task == null ? null : row.task !== ' ', disabled: row.task == null ? null : true,
        href: row.link, linkEditable: false, host: true });
      for (let i = 0; i < (first ? 3 : 1); i++) {
        await cycle(label, row.index, `() => listPerfHost(${row.index})`, row.text, row.textFrom);
      }
      assert.deepEqual(await shape(), before);
    } catch (error) {
      failures.push(error.stack);
      // Only continue independent rows if the exact original state is restored.
      intact = await exact() === source && await page('visualRendered?.source === listProofExpected && !readingRenderCompletion');
    }
    if (row.index % 10 === 0 || !intact) stamp();
  }
  if (intact) {
    try {
      const last = rows.find(row => row.text.startsWith('Bullet 100:'));
      assert.ok(last && category(last) === 'bullet');
      const locate = `() => listPerfHost(${last.index})`;
      const { text, textFrom } = last;
      const base = (value) => source.slice(0, textFrom) + value + source.slice(textFrom + text.length);
      const end = text.length;
      const send = (label, op, value, caret, character) => edit(label, null, locate, op, value, caret, base(value), character);
      await page(`listPerfFocus(${locate}, ${end}, ${q(text)}, true); void 0`);
      await send('terminal', 'insertText', text + ' ', end + 1, ' ');
      await send('terminal', 'insertText', text + ' x', end + 2, 'x');
      await send('terminal', 'deleteContentBackward', text + ' ', end + 1);
      await send('terminal', 'deleteContentBackward', text, end);
      await send('terminal', 'insertText', text + ' ', end + 1, ' ');
      await page(`listPerfFocus(${locate}, ${end}, ${q(text + ' ')}, false); void 0`);
      await send('terminal', 'deleteContentForward', text, end);
      const slash = text.indexOf('inspect') + 'inspect'.length;
      assert.equal(text[slash], ' ');
      const slashed = text.slice(0, slash) + '/' + text.slice(slash);
      const extended = slashed.slice(0, slash + 1) + 'x' + slashed.slice(slash + 1);
      await page(`listPerfFocus(${locate}, ${slash}, ${q(text)}, false); void 0`);
      await send('slash', 'insertText', slashed, slash + 1, '/');
      await send('slash', 'insertText', extended, slash + 2, 'x');
      await send('slash', 'deleteContentBackward', slashed, slash + 1);
      await send('slash', 'deleteContentBackward', text, slash);
      const percent = text.slice(0, slash) + '%' + text.slice(slash);
      await send('percent', 'insertText', percent, slash + 1, '%');
      await send('percent', 'deleteContentBackward', text, slash);
      await send('percent', 'insertText', percent, slash + 1, '%');
      await page(`listPerfFocus(${locate}, ${slash}, ${q(percent)}, false); void 0`);
      await send('percent', 'deleteContentForward', text, slash);
    } catch (error) {
      failures.push(error.stack);
      intact = await exact() === source && await page('visualRendered?.source === listProofExpected && !readingRenderCompletion');
    }
  }
  const ordinary = 'Duplicate target: review this block without touching its identical neighbor.';
  const at = source.indexOf(ordinary);
  const list = `visualRendered.blocks.find(block => block.from === ${at})?.body`;
  const locate = `() => ${list}`;
  const replace = text => source.slice(0, at) + text + source.slice(at + ordinary.length);
  let controlSource = source;
  if (intact) {
    try {
      if (!representative) await screenshot('existing-list-task-caret.png');
      for (let i = 0; i < 3; i++) await cycle('ordinary', null, locate, ordinary, at);
      const left = ordinary.slice(0, 13), right = ordinary.slice(13);
      await page(`listPerfFocus(${locate}, ${left.length}, ${q(ordinary)}, true); void 0`);
      await click(action('bullet'));
      await waitPage('new list owns the former ordinary text', `(${list})?.firstElementChild?.textContent === ${q(ordinary)}`);
      assert.equal(await exact(), replace(`- ${ordinary}`));
      await page(`listPerfFocus(() => (${list})?.firstElementChild, ${left.length}, ${q(ordinary)}, true); void 0`);
      shortcut('Enter');
      await waitPage('Enter created an editable second item', `(${list})?.children.length === 2 &&
        (${list}).lastElementChild.textContent === ${q(right)}`);
      controlSource = replace(`- ${left}\n- ${right}`);
      assert.equal(await exact(), controlSource);
      for (let i = 0; i < 3; i++) {
        await cycle('created', null, `() => (${list})?.lastElementChild`, right, at + left.length + 5, controlSource);
      }
    } catch (error) { failures.push(error.stack); }
  }
  stamp();
  const results = [];
  const check = (pass, label) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`); };
  const median = values => {
    const sorted = values.toSorted((a, b) => a - b), middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const operations = ['insertText', 'deleteContentBackward', 'deleteContentForward'];
  for (const label of [...Object.keys(counts), 'terminal', 'slash', 'percent', 'ordinary', 'created']) {
    for (const operation of operations) {
      const group = sample.filter(row => row.label === label && row.operation === operation);
      if (group.length) console.log(`LIST TIMING ${label} ${operation} n=${group.length} dom=${median(group.map(row => row.dom)).toFixed(1)}ms ` +
        `raf=${median(group.map(row => row.raf)).toFixed(1)}ms whole=${median(group.map(row => row.whole))} renders=${median(group.map(row => row.renders))}`);
    }
  }
  for (const error of failures) console.error(error);
  const requiredRows = representative ? Object.keys(counts).length : rows.length;
  check(!failures.length && new Set(sample.filter(row => row.row !== null).map(row => row.row)).size === requiredRows &&
    sample.length === (requiredRows + 8 + 6) * 4 + 14 && await exact() === controlSource,
  'existing list matrix has trusted typing, Backspace and Delete with exact source and caret');
  if (!reportOnly) {
    const existing = sample.filter(row => row.row !== null || ['terminal', 'slash', 'percent'].includes(row.label));
    const ordinary = sample.filter(row => row.label === 'ordinary');
    check(existing.length > 0 && ordinary.length === 12 && existing.every(row =>
      row.mounted && row.renders === 0 && row.whole === 0 && row.validation === 'local') &&
      Object.keys(counts).every(label => operations.every(operation => {
        const group = existing.filter(row => row.label === label && row.operation === operation);
        const control = ordinary.filter(row => row.operation === operation);
        return ['dom', 'raf'].every(key => median(group.map(row => row[key])) <=
          Math.max(100, 4 * median(control.map(row => row[key]))));
      })),
    'existing list edits settle in their mounted row without full render or whole lex');
  }
  return results;
};