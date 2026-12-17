'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const q = JSON.stringify;
const fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';
const baselineCommit = 'e9afaf0a7f092cc1ee4e1337678a0437705c508c';
const median = values => [...values].sort((a, b) => a - b)[values.length >> 1];
const sha256 = value => createHash('sha256').update(value).digest('hex');
const baselineSamples = rows => rows?.length === 5 && rows.every(row =>
  Number.isFinite(row.ms) && row.renders > 0 && row.source > 0 && row.preview > 0 && row.trusted);

function assertBaselineBlobs() {
  for (const [file, expected] of [
    ['source.mjs', '32afe3c38408206d76f7b9a5ea78da133097794e'],
    ['markaloo.mjs', 'b08197714da1e11d8d24a15bd9a7cdeea5995a71'],
    ['../../src/renderer.js', 'd5f93116e983dae960b1cfe70e99d05443fed231'],
  ]) {
    // Compare the Git blob bytes independently of Windows checkout EOLs.
    const text = fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n/g, '\n');
    const blob = createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');
    assert.equal(blob, expected, `${file} must come from baseline ${baselineCommit}`);
  }
}

module.exports = async ({ win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut, exact, save, screenshot,
  mode, fixture, baseline, output }) => {
  const ready = '!readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()';
  const body = at => `visualRendered?.blocks.find(block => block.from === ${at})?.body`;
  const input = (from, start, end) => page(`(() => {
    const root = ${body(from)}, sel = getSelection();
    if (!root?.isContentEditable) throw new Error('Missing owned editable block');
    root.scrollIntoView({ block: 'center', behavior: 'instant' });
    root.focus({ preventScroll: true });
    const point = offset => {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node; (node = walk.nextNode());) {
        if (offset <= node.length) return [node, offset];
        offset -= node.length;
      }
      throw new Error('Missing offset');
    };
    sel.setBaseAndExtent(...point(${start}), ...point(${end}));
  })()`);
  const selection = (at, tag, text, anchor, head, html) => `(() => {
    const root = ${body(at)}, sel = getSelection();
    const offset = (node, index) => {
      const range = document.createRange();
      range.selectNodeContents(root);
      range.setEnd(node, index);
      return range.toString().length;
    };
    return root?.tagName === ${q(tag)} && root.textContent === ${q(text)} &&
      root.innerHTML === ${q(html)} && root === document.activeElement && root.isContentEditable &&
      root.contains(sel.anchorNode) && root.contains(sel.focusNode) &&
      offset(sel.anchorNode, sel.anchorOffset) === ${anchor} &&
      offset(sel.focusNode, sel.focusOffset) === ${head};
  })()`;
  const openDraft = async (label, draft, heading) => {
    const file = path.join(evidence, `${label}.md`);
    fs.writeFileSync(file, draft);
    await open(file, heading);
    await waitPage(`settled ${label}`, ready, 24000);
    assert.equal(await exact(), draft);
    return file;
  };
  if (mode === '--heading-format') {
    const title = 'Heading inline controls';
    const draft = `\ufeff# ${title}\r\n\r\n#### *Use APIv2* and *outside*\r\n\r\n## Later heading text\r\n\r\n` +
      'Plain paragraph text.\r\n\r\n| Head |\r\n| --- |\r\n| Editable cell |\r\n';
    const file = await openDraft('nested', draft, title);
    const at = draft.indexOf('####'), plain = 'Use APIv2 and outside';
    const nested = draft.replace('*Use APIv2*', '_Use **API**v2_');
    const rendered = '<em>Use <strong>API</strong>v2</em> and <em>outside</em>';
    const original = '<em>Use APIv2</em> and <em>outside</em>';
    const after = selection(at, 'H4', plain, 7, 4, rendered);
    const before = selection(at, 'H4', plain, 7, 4, original);
    const settle = async (label, source, witness = 'true') => {
      await waitPage(label, `(${ready}) && (${witness})`, 24000);
      assert.equal(await exact(), source, label);
    };
    const check = (pass, label) => {
      console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
      return pass;
    };
    await input(at, 7, 4);
    await frame();
    assert.equal(await page(before), true, 'nested Bold precondition');
    await page(`window.headingBefore = ${body(at)};
      window.headingToc = tocEntries.find(row => row.header === headingBefore);
      window.followingHeadingBefore = ${body(draft.indexOf('## Later'))};
      window.headingGeneration = renderGeneration; void 0`);
    assert.equal(await page('!!headingToc && !!headingBefore.id && !!followingHeadingBefore'), true);
    await pointer(action('strong'), { scroll: false });
    await settle('nested Bold', nested, after);
    const local = check(await page('document.querySelector("#wysiwyg-surface [role=status]").dataset.validation') ===
      'local', 'nested heading marks use a local source proof');
    const retained = check(await page(`renderGeneration === headingGeneration && (${body(at)}) === headingBefore &&
      tocEntries.some(row => row === headingToc && row.header === headingBefore &&
        row.item.dataset.headerId === headingBefore.id && row.item.textContent === ${q(plain)})`),
    'nested heading marks retain the mounted heading and TOC target');
    assert.equal(fs.readFileSync(file, 'utf8'), draft);
    const shifted = nested.indexOf('## Later');
    assert.ok(shifted > draft.indexOf('## Later'));
    if (retained) assert.equal(await page(`(${body(shifted)}) === followingHeadingBefore`), true);
    await input(shifted, 6, 13);
    await frame();
    await pointer(action('em'), { scroll: false });
    const laterSelection = selection(shifted, 'H2', 'Later heading text', 6, 13, 'Later <em>heading</em> text');
    await settle('downstream mark uses the shifted binding before Undo', nested.replace('Later heading', 'Later *heading*'),
      laterSelection);
    if (retained) assert.equal(await page(`renderGeneration === headingGeneration &&
      (${body(shifted)}) === followingHeadingBefore`), true, 'the downstream mark uses the rebased binding without redraw');
    await click(action('undo'));
    await settle('downstream Undo retains nested marks and restores its own selection', nested,
      selection(shifted, 'H2', 'Later heading text', 6, 13, 'Later heading text'));
    await input(at, 7, 4);
    await frame();
    await click(action('undo'));
    await settle('nested heading Undo', draft, before);
    await click(action('redo'));
    await settle('nested heading Redo', nested, after);
    await input(at, 3, 1);
    await frame();
    const conflict = selection(at, 'H4', plain, 3, 1, rendered);
    assert.equal(await page(conflict), true, 'intraword Italic conflict precondition');
    const historyAfterRedo = await page('historySnapshot()');
    await pointer(action('em'), { scroll: false });
    await waitPage('intraword Italic conflict is refused',
      'document.querySelector("#wysiwyg-surface [role=status]").textContent.includes("represented safely")');
    await settle('conflict keeps both existing marks and the selection', nested, conflict);
    assert.deepEqual(await page('historySnapshot()'), historyAfterRedo);
    await input(at, 7, 4);
    await frame();
    await pointer(action('strong'), { scroll: false });
    await settle('remove just the inner Bold mark', draft, before);
    await input(at, plain.length, plain.indexOf('outside'));
    await frame();
    await pointer(action('em'), { scroll: false });
    const final = draft.replace('*outside*', 'outside');
    await settle('remove only the selected Italic run', final,
      selection(at, 'H4', plain, plain.length, plain.indexOf('outside'), '<em>Use APIv2</em> and outside'));
    await save(final, file);
    await click(action('done'));
    await waitPage('clean Reading tab', '!isEditMode && !hasUnsavedChanges');
    await click('.tab.active .tab-close');
    await waitPage('saved heading tab closed', `currentFilePath !== ${q(file)}`);
    await open(file, title);
    await settle('reopened heading retains exact source and emphasis', final,
      `(${body(at)})?.innerHTML === '<em>Use APIv2</em> and outside'`);
    check(true, 'nested heading marks preserve exact source, selection, Undo/Redo and Save/reopen');

    const later = final.indexOf('## Later');
    const paragraph = final.indexOf('Plain paragraph');
    await input(paragraph, 6, 15);
    await frame();
    await pointer(action('strong'), { scroll: false });
    const prose = final.replace('Plain paragraph', 'Plain **paragraph**');
    await settle('ordinary paragraph control', prose,
      selection(paragraph, 'P', 'Plain paragraph text.', 6, 15, 'Plain <strong>paragraph</strong> text.'));
    await input(later, 6, 13);
    await frame();
    await pointer(action('em'), { scroll: false });
    const edited = prose.replace('Later heading', 'Later *heading*');
    await settle('heading projection after another block edit', edited,
      selection(later, 'H2', 'Later heading text', 6, 13, 'Later <em>heading</em> text'));
    check(true, 'paragraph formatting and later heading ownership remain usable');

    await input(later, 0, 5);
    const history = await page('historySnapshot()');
    await page(`(() => {
      const heading = ${body(later)};
      window.headingPreedit = false;
      window.headingClicks = [];
      heading.addEventListener('input', event => {
        if (event.isTrusted && event.isComposing && event.inputType === 'insertCompositionText' &&
            event.data === 'Later') window.headingPreedit = true;
      }, { once: true });
      for (const mark of ['strong', 'em']) {
        document.querySelector('#wysiwyg-surface [data-action="' + mark + '"]')
          .addEventListener('click', () => headingClicks.push(mark), { capture: true, once: true });
      }
    })()`);
    const cdp = win.webContents.debugger;
    cdp.attach();
    try {
      await cdp.sendCommand('Input.imeSetComposition', { text: 'Later', selectionStart: 0, selectionEnd: 5 });
      await waitPage('trusted heading preedit is active', 'headingPreedit && visualSurface.composing');
      const usable = selection(later, 'H2', 'Later heading text', 0, 5, 'Later <em>heading</em> text');
      for (const [index, mark] of ['strong', 'em'].entries()) {
        assert.equal(await page(usable), true, `${mark} still has a usable partial selection during preedit`);
        await click(action(mark));
        assert.equal(await page(`visualSurface.composing && headingClicks[${index}] === ${q(mark)}`), true);
        assert.equal(await exact(), edited);
        assert.deepEqual(await page('historySnapshot()'), history);
      }
      await cdp.sendCommand('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
      await frame();
      if (await page('visualSurface.composing')) {
        // CDP can report the end as untrusted; settle through the normal editor blur.
        shortcut('Tab');
        await waitPage('native Tab leaves the composing heading', `document.activeElement !== (${body(later)})`);
      }
      await waitPage('heading composition is cancelled', `!visualSurface.composing && (${ready})`, 24000);
      assert.equal(await exact(), edited);
      assert.deepEqual(await page('historySnapshot()'), history);
      await input(later, 0, 5);
      await frame();
      await pointer(action('strong'), { scroll: false });
      await settle('Bold works on the same selection after composition', edited.replace('## Later', '## **Later**'),
        selection(later, 'H2', 'Later heading text', 0, 5, '<strong>Later</strong> <em>heading</em> text'));
    } finally {
      cdp.detach();
    }
    check(true, 'active heading composition blocks both marks without changing draft or history');
    return [local, retained, true, true, true];
  }
  assert.ok(fixture, 'Set MARKALOO_VISUAL_MANUAL_STRESS to the canonical fixture');
  const isBaseline = mode === '--heading-format-baseline';
  if (isBaseline) assertBaselineBlobs();
  else assert.ok(baseline, 'Set MARKALOO_HEADING_BASELINE to the pinned control report');
  const bytes = fs.readFileSync(fixture);
  assert.equal(bytes.length, 526366);
  assert.equal(sha256(bytes), fixtureHash);
  const stress = bytes.toString('utf8');
  const title = 'Markaloo Visual Stress Document';
  const seed = /^### Beginning notes 001: .+$/m.exec(stress)[0];
  const seedText = seed.slice(4);
  for (const [asset, name] of [['logo.png', 'markaloo-logo.png'], ['app-icon.png', 'markaloo-icon.png'],
    ['file-icon.png', 'markaloo-file.png']]) {
    fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
  }
  await page(`(async () => {
    const { Lexer } = await import('marked');
    for (const [key, proto] of [['source', Lexer.prototype], ['preview', marked.Lexer.prototype]]) {
      const lex = proto.lex;
      proto.lex = function (text, ...args) {
        const probe = window.headingFormatProbe;
        if (!probe || text.length < 500000) return lex.call(this, text, ...args);
        const start = performance.now();
        try { return lex.call(this, text, ...args); }
        finally { probe[key] = (probe[key] ?? 0) + performance.now() - start; }
      };
    }
  })()`);
  const prior = isBaseline ? null : JSON.parse(fs.readFileSync(baseline, 'utf8'));
  const runtime = { electron: process.versions.electron, chromium: process.versions.chrome, windows: os.release() };
  if (prior) {
    assert.equal(prior.mode, '--heading-format-baseline');
    assert.equal(prior.baselineCommit, baselineCommit);
    assert.equal(prior.fixtureHash, fixtureHash);
    assert.deepEqual(prior.runtime, runtime);
  }
  const inputs = {};
  const samples = {};
  const failures = [];
  for (let level = 1; level <= 6; level++) {
    const native = level === 1 ? `# ${title}` : level === 2 ? '## Beginning checkpoint' : seed;
    const line = level <= 3 ? native : `${'#'.repeat(level)} ${seedText.slice(level - 3)}`;
    // The pinned fixture only has H1-H3. Relabel a disposable H3 in place for
    // H4-H6, paying for the longer marker with the same number of ASCII bytes.
    const draft = level <= 3 ? stress : stress.replace(seed, line);
    assert.equal(Buffer.byteLength(draft), bytes.length);
    const at = draft.indexOf(line), tag = `H${level}`, text = line.slice(level + 1);
    inputs[tag] = sha256(draft);
    if (prior) assert.equal(inputs[tag], prior.inputs[tag]);
    const word = level === 1 ? 'Visual' : level === 2 ? 'checkpoint' : 'notes';
    const start = text.indexOf(word), end = start + word.length;
    assert.ok(at >= 0 && start > 0);
    const file = await openDraft(`heading-${level}`, draft, title);
    for (const mark of ['strong', 'em']) {
      const label = `${tag}-${mark}`, delimiter = mark === 'strong' ? '**' : '*';
      const expected = draft.slice(0, at + level + 1 + start) + delimiter + word + delimiter +
        draft.slice(at + level + 1 + end);
      const backwards = mark === 'em';
      const anchor = backwards ? end : start, head = backwards ? start : end;
      const plain = selection(at, tag, text, anchor, head, text);
      const formatted = selection(at, tag, text, anchor, head,
        `${text.slice(0, start)}<${mark}>${word}</${mark}>${text.slice(end)}`);
      const rows = samples[label] = [];
      for (let rep = 0; rep < 6; rep++) {
        await input(at, anchor, head);
        await frame();
        assert.equal(await page(plain), true, `${label} selection precondition`);
        await page(`(() => {
          const button = document.querySelector(${q(action(mark))});
          button.addEventListener('click', event => {
            const generation = renderGeneration, old = ${body(at)};
            const probe = window.headingFormatProbe = {};
            const start = performance.now();
            window.headingFormatResult = new Promise((resolve, reject) => {
              const inspect = () => {
                if ((${ready}) && (${formatted})) {
                  window.headingFormatProbe = null;
                  resolve({ ...probe, ms: performance.now() - start, renders: renderGeneration - generation,
                    retained: old === (${body(at)}), trusted: event.isTrusted });
                } else if (performance.now() - start > 10000) {
                  window.headingFormatProbe = null;
                  const live = ${body(at)}, sel = getSelection();
                  reject(new Error(${q(`${label} run ${rep + 1}`)} + ' not ready: ' + JSON.stringify({
                    ...probe, renders: renderGeneration - generation, settled: ${ready},
                    heading: live?.innerHTML.slice(0, 130), selected: sel.toString().slice(0, 100),
                    focused: document.hasFocus() && document.activeElement === live,
                  })));
                } else requestAnimationFrame(inspect);
              };
              queueMicrotask(inspect);
            });
          }, { capture: true, once: true });
        })()`);
        await pointer(action(mark), { scroll: false });
        const row = await page('headingFormatResult');
        assert.equal(row.trusted, true, 'a real Electron mouse click reached the toolbar');
        assert.equal(await exact(), expected);
        assert.equal(fs.readFileSync(file, 'utf8'), draft, 'format is not Save');
        if (rep) rows.push(row);
        if (prior && level === 6 && mark === 'em' && rep === 5) await screenshot('heading-format-h6-italic.png');
        await click(action('undo'));
        await waitPage(`${label} Undo ready`, `(${ready}) && (${plain})`, 24000);
        assert.equal(await exact(), draft);
        if (rep === 0 && prior) {
          await click(action('redo'));
          await waitPage(`${label} Redo ready`, `(${ready}) && (${formatted})`, 24000);
          assert.equal(await exact(), expected);
          await click(action('undo'));
          await waitPage(`${label} second Undo ready`, `(${ready}) && (${plain})`, 24000);
          assert.equal(await exact(), draft);
        }
      }
      const ms = median(rows.map(row => row.ms));
      console.log(`${label}: ${ms.toFixed(1)} ms [${rows.map(row => row.ms.toFixed(1)).join(', ')}]`);
      if (prior) {
        const control = prior.samples[label];
        assert.ok(baselineSamples(control), `${label}: missing native baseline with both whole lexers and redraw`);
        const limit = median(control.map(row => row.ms)) * 0.5;
        if (ms > limit || rows.some(row => row.renders || !row.retained ||
            row.source !== undefined || row.preview !== undefined)) {
          failures.push(`${label}: ${ms.toFixed(1)} ms (limit ${limit.toFixed(1)}), retained and no large parse required`);
        }
      } else if (!baselineSamples(rows)) {
        failures.push(`${label}: expected both whole-document lexers and a redraw on the baseline`);
      }
    }
  }
  assert.deepEqual(failures, [], 'every heading/mark must clear the structural and timing checks for its arm');
  const report = { mode, baselineCommit, fixtureHash, inputs, runtime, samples, medians: Object.fromEntries(Object.entries(samples)
    .map(([label, rows]) => [label, median(rows.map(row => row.ms))])) };
  fs.writeFileSync(output ?? path.join(evidence, 'heading-format.json'), JSON.stringify(report, null, 2));
  return null;
};
