'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { deck, difference, diagrams, hash } = require('./seeded-deck.cjs');

const projected = new Set(['type', 'image', 'mermaid']);

function prepareSeeded(evidence, flag, argv = process.argv) {
  const seed = Number(flag.slice('--seeded-large='.length));
  const small = argv.includes('--seeded-small');
  const arg = name => argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
  const prefixArg = arg('seeded-prefix');
  const only = arg('seeded-only')?.split(',');
  const frozen = arg('seeded-receipt');
  const expectedFailure = arg('seeded-reproduce');
  const model = deck(seed, small);
  const prefix = prefixArg === undefined ? model.operations.length : Number(prefixArg);
  assert.ok(Number.isInteger(prefix) && prefix >= 1 && prefix <= model.operations.length);
  const runner = hash(Buffer.concat([fs.readFileSync(__filename), fs.readFileSync(require.resolve('./seeded-deck.cjs')),
    fs.readFileSync(path.join(__dirname, 'markaloo-check.cjs'))]));
  const saved = frozen === undefined ? undefined : JSON.parse(fs.readFileSync(frozen, 'utf8'));
  if (frozen !== undefined) {
    assert.ok(saved && typeof saved === 'object' && !Array.isArray(saved), 'frozen input requires a receipt object');
    assert.equal(model.version, saved.version);
    assert.equal(model.sha256, saved.sha256);
    assert.deepEqual(model.operations, saved.operations);
    assert.ok(fs.readFileSync(path.join(path.dirname(frozen), 'seed-original.md')).equals(Buffer.from(model.source)),
      'frozen input bytes match the deterministic replay');
  }
  assert.ok(expectedFailure === undefined || saved?.failure?.signature === expectedFailure,
    'failure reproduction requires the original receipt and exact recorded signature');
  assert.ok(expectedFailure === undefined || saved.runner === runner,
    'failure reproduction requires the same runner bytes');
  const plan = model.operations.slice(0, prefix).filter(op => !only || only.includes(op.id));
  assert.ok(plan.length && (!only || plan.length === only.length), 'all requested retained operations must resolve exactly once');
  const file = path.join(evidence, 'seed-working.md');
  const asset = path.resolve(__dirname, '..', '..', 'assets', 'logo.png');
  const assets = { 'seed-logo.png': hash(fs.readFileSync(asset)) };
  if (saved) assert.deepEqual(assets, saved.assets);
  fs.copyFileSync(asset, path.join(evidence, 'seed-logo.png'));
  const { source, ...manifest } = model;
  fs.writeFileSync(file, source);
  fs.writeFileSync(path.join(evidence, 'seed-original.md'), source);
  const receipt = { ...manifest, assets, prefix, retained: plan.map(op => op.id), runner, runtime: process.versions, started: [] };
  const write = () => fs.writeFileSync(path.join(evidence, 'seed-replay.json'), JSON.stringify(receipt, null, 2));
  let checkpoint = 'startup';
  const recordFailure = error => {
    if (receipt.failure) return;
    const row = receipt.started.at(-1);
    const actionId = row?.status === 'started' ? row.id : checkpoint;
    // Include caller coordinates so two checks in the same helper remain distinguishable.
    const sites = error.stack?.split('\n').filter(line => /^\s+at /.test(line))
      .flatMap(line => [...line.matchAll(/(?:seeded-replay|markaloo-check)\.cjs:\d+:\d+/g)].map(match => match[0]));
    const signature = hash(JSON.stringify([actionId, checkpoint, error.name, error.code, sites])).slice(0, 16);
    receipt.failure = { message: error.message, stack: error.stack, action: actionId, checkpoint, signature,
      sameFailure: expectedFailure ? signature === expectedFailure : undefined };
    write();
  };
  const watchdog = () => {
    if (receipt.failure) {
      receipt.failure.captureTimedOut = true;
      write();
      return;
    }
    const error = new Error('Seeded Visual watchdog expired');
    error.name = 'WatchdogTimeout';
    recordFailure(error);
  };
  write();
  return { watchdog, recordFailure, run: controls => runSeeded(controls, {
    evidence, plan, model, source, file, receipt, write, recordFailure, expectedFailure,
    setCheckpoint: value => { checkpoint = value; },
  }) };
}

async function runSeeded({
  win, page, waitPage, open, click, pointer, drag, shortcut, selectText,
  assertExact, action, style, exact, save, screenshot,
}, { evidence, plan, model, source, file, receipt, write, recordFailure, expectedFailure, setCheckpoint }) {
  const q = JSON.stringify;
  setCheckpoint('setup');
  const ready = () => waitPage('settled exact Visual owner', `visualSurface?.owner === fileOpenSequence &&
    !readingRenderCompletion && !undoRedoRendering && !document.getElementById('loadingScreen').classList.contains('active') &&
    document.getElementById('wysiwyg-surface').getClientRects().length`, 30000);
  let expected = source, durable = source;
  const selector = '#viewer p[contenteditable=true]';
  const probe = op => `Probe ${op.id}: alpha beta omega.`;
  const overlay = 'mermaidTemplateOverlay.classList.contains("visible")';
  const position = (needle, occurrence = 1) => {
    let at = -1;
    for (let i = 0; i < occurrence; i++) {
      at = expected.indexOf(needle, at + 1);
      assert.ok(at >= 0, `Missing exact source occurrence ${occurrence}: ${needle}`);
    }
    return at;
  };
  const select = async (label, start, end = start) => {
    const index = await page(`(() => {
      const nodes = [...document.querySelectorAll(${q(selector)})];
      const matches = nodes.filter(node => node.textContent === ${q(label)});
      if (matches.length !== 1) throw Error('Expected one exact editable probe: ' + ${q(label)});
      // The scripted scroll is a new intent, not part of an older tab restore.
      if (!readingViewport.beginChange(true)) throw Error('Cannot admit new probe viewport');
      matches[0].scrollIntoView({ block: 'center', behavior: 'instant' });
      return nodes.indexOf(matches[0]);
    })()`);
    await selectText(selector, start, end, { index, preventScroll: true });
    const selection = await page(`(() => {
      const s = getSelection();
      return [s.anchorNode?.textContent, s.anchorOffset, s.focusNode?.textContent, s.focusOffset];
    })()`);
    assert.deepEqual(selection, [label, start, label, end], 'both selection endpoints belong to the visible probe');
  };
  const point = (label, index) => page(`(() => {
    const node = [...document.querySelectorAll(${q(selector)})].find(p => p.textContent === ${q(label)});
    const range = new Range();
    range.setStart(node.firstChild, ${index});
    range.collapse(true);
    const r = range.getBoundingClientRect(), x = Math.round(r.x), y = Math.round(r.y + r.height / 2);
    if (!node.contains(document.elementFromPoint(x, y))) throw Error('Offscreen drag endpoint');
    return { x, y };
  })()`);
  const identity = `(() => {
    const nodes = [...viewer.querySelectorAll('table, img, .mermaid svg')].filter(n => n.isConnected);
    window.seedIdentities ??= new WeakMap();
    window.seedIdentityNext ??= 0;
    return nodes.map(n => {
      if (!seedIdentities.has(n)) seedIdentities.set(n, ++seedIdentityNext);
      const svg = n.localName === 'svg' ? n.cloneNode(true) : null;
      // Mermaid scopes generated CSS by temporary render IDs; those are not diagram content.
      svg?.querySelectorAll('style').forEach(style => style.remove());
      // The fixture authors "First" but leaves a second GitGraph commit ID to Mermaid.
      svg?.querySelectorAll('.commit-label').forEach(label => {
        label.textContent = label.textContent.replace(/^([0-9]+)-[0-9a-f]{7}$/, '$1-generated');
      });
      return {id: seedIdentities.get(n), kind: n.tagName,
        text: n.tagName === 'IMG' ? JSON.stringify([n.getAttribute('src'), n.alt, n.title]) :
          svg ? svg.textContent : n.textContent,
        loaded: n.tagName === 'IMG' ? n.complete && n.naturalWidth > 0 : undefined,
        diagramOK: svg ? !n.closest('.mermaid-container')?.querySelector('.mermaid-error, svg[aria-roledescription="error"]') :
          undefined,
        tableMarkup: n.tagName === 'TABLE' ? {
          refs: [...n.querySelectorAll('td a')].map(a => a.getAttribute('href')),
          breaks: n.querySelectorAll('td br').length,
        } : undefined};
    });
  })()`;
  const snapshot = () => page(`(() => {
    const scroller = getViewerScroller(), s = getSelection(), port = scroller.getBoundingClientRect();
    const box = s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null;
    return { tab: CustomTabs.getActiveTab()?.id, path: currentFilePath, owner: fileOpenSequence,
      visualOwner: visualSurface?.owner, generation: renderGeneration, dirty: hasUnsavedChanges,
      undo: undoHistory.length, redo: redoHistory.length, zoom: zoomLevel,
      caret: { anchor: s.anchorOffset, focus: s.focusOffset, active: document.activeElement?.tagName,
        text: s.focusNode?.textContent?.slice(0, 100),
        top: box?.top, bottom: box?.bottom, portBottom: port.bottom,
        portTop: Math.max(port.top, document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom),
        scrollTop: scroller.scrollTop },
      media: ${identity}
    };
  })()`);
  const state = () => page('JSON.stringify({ history:historySnapshot(), dirty:hasUnsavedChanges, owner:fileOpenSequence, pending:pendingSaves.size })');
  const rendered = (kind, label, occurrence) => {
    const nodes = kind === 'table' ? '#viewer table' : '#viewer .mermaid-container';
    const test = kind === 'table' ? 'n.querySelector("th")?.textContent.trim()' :
      '[...n.querySelectorAll("svg span, svg text")].find(el => el.textContent.trim() === ' + q(label) + ')?.textContent.trim()';
    return `(() => {
      const list = [...document.querySelectorAll(${q(nodes)})];
      const matching = list.filter(n => (${test}) === ${q(label)});
      if (matching.length !== 2) throw Error('Expected two identical rendered ${kind} occurrences: ' + matching.length);
      const index = list.indexOf(matching[${occurrence - 1}]);
      matching[${occurrence - 1}].dataset.seedTarget = 'active';
      return index;
    })()`;
  };
  const targetContext = async (kind, op) => {
    const index = await page(rendered(kind, `Matrix ${op.band}`, op.occurrence));
    const target = kind === 'table' ? 'table[data-seed-target=active] tbody tr:first-child td' :
      '.mermaid-container[data-seed-target=active]';
    try { await pointer(target); }
    finally { await page(`document.querySelector('[data-seed-target=active]')?.removeAttribute('data-seed-target')`); }
    assert.ok(index >= 0);
    await click(action(kind === 'table' ? 'Table' : 'Mermaid'));
    return index;
  };
  const mediaId = (scope, index = 0, child) => page(`(() => {
    const node = viewer.querySelectorAll(${q(scope)})[${index}];
    return seedIdentities.get(${child ? `node.querySelector(${q(child)})` : 'node'});
  })()`);
  const mediaViewport = (scope, index = 0) => page(`(() => {
    const node = viewer.querySelectorAll(${q(scope)})[${index}];
    const scroller = getViewerScroller();
    const port = scroller.getBoundingClientRect();
    const top = Math.max(port.top, document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom);
    const box = node?.getBoundingClientRect();
    return { top: box?.top, scrollTop: scroller.scrollTop, visible: box?.bottom > top && box?.top < port.bottom };
  })()`);
  const keepMediaInView = async (row, scope, index = 0, afterScope = scope) => {
    row.viewportBefore = await mediaViewport(scope, index);
    assert.ok(row.viewportBefore.visible, 'contextual target is visible before Apply');
    return async () => {
      row.viewportAfter = await mediaViewport(afterScope, index);
      assert.ok(row.viewportAfter.visible, 'the same contextual target remains in the viewport after Apply');
    };
  };
  const locateTable = op => position(`| Matrix ${op.band} | Value |`, op.occurrence);
  const openTable = async op => {
    const from = locateTable(op);
    const index = await targetContext('table', op);
    await waitPage('the exact duplicate owns the Table editor',
      `tableCellDialog.open && tableCellSession?.selection.originalTableStart === ${from}`);
    return { from, index };
  };
  const owned = value => ({ tab: value.tab, path: value.path, owner: value.owner, visualOwner: value.visualOwner });
  const caretVisible = caret => caret.bottom > caret.top && caret.bottom > caret.portTop && caret.top < caret.portBottom;
  const semanticMedia = values => values.map(({ id, ...media }) => media);
  const settleSource = async (label, value) => {
    await assertExact(label, value);
    await ready();
  };
  const settleMedia = async () => {
    await page('mermaidWorkQueue.then(() => whenMermaidSettled())');
    await waitPage('all original image slots are loaded', `(() => {
      const images = [...viewer.querySelectorAll('img')];
      return images.length === 3 && images.every(n => n.complete && n.naturalWidth > 0);
    })()`);
  };
  const companion = path.join(evidence, 'seed-owner.md');
  const companionSource = '# Seed companion\n\nNo writes belong here.\n';
  let companionTab;
  const errors = [];
  win.webContents.on('console-message', message => {
    if (message.level === 'error') errors.push(message.message);
  });
  receipt.rendererErrors = errors;

  async function operate(op, row) {
    const label = probe(op), alpha = label.indexOf('alpha');
    const at = position(label), segment = expected.slice(at, at + label.length);
    const splice = (from, to, insert) => expected.slice(0, from) + insert + expected.slice(to);
    const span = (from, to, insert) => splice(at + from, at + to, insert);
    const update = async (changed, act) => {
      assert.notEqual(changed, expected, 'a planned edit must change exact source');
      row.expectedSplice = difference(expected, changed);
      const started = performance.now();
      await act();
      await settleSource(op.id, changed);
      row.settledMs = performance.now() - started;
      return changed;
    };
    if (['bold', 'italic', 'inline-code'].includes(op.kind)) {
      const [button, wrap] = { bold: ['strong', '**'], italic: ['em', '*'], 'inline-code': ['code', '`'] }[op.kind];
      await select(label, alpha, alpha + 5);
      return update(span(alpha, alpha + 5, `${wrap}alpha${wrap}`), () => click(action(button)));
    }
    if (['heading', 'bullet', 'ordered'].includes(op.kind)) {
      await select(label, alpha + 2);
      const lead = { heading: '### ', bullet: '- ', ordered: '1. ' }[op.kind];
      return update(splice(at, at, lead), () => op.kind === 'heading' ? style('h3') : click(action(op.kind)));
    }
    if (op.kind === 'type') {
      await select(label, alpha + 2);
      row.caretBeforeInput = (await snapshot()).caret;
      assert.ok(caretVisible(row.caretBeforeInput), 'the caret is visible before the typing stimulus');
      return update(span(alpha + 2, alpha + 2, 'Z'), () => win.webContents.insertText('Z'));
    }
    if (op.kind === 'code-block') {
      await select(label, alpha + 2);
      await click(action('code'));
      const field = '.wysiwyg-fields[open] [name=language]';
      await waitPage('Code block has a new empty language chooser',
        `document.querySelector(${q(field)})?.value === ''`);
      await page(`(() => {
        const el = document.querySelector(${q(field)});
        el.value = 'javascript';
        if (el.value !== 'javascript') throw Error('Missing JavaScript Code option');
      })()`);
      const eol = expected.slice(at + label.length).startsWith('\r\n') ? '\r\n' : '\n';
      return update(span(0, label.length, ['```javascript', label, '```'].join(eol)), async () => {
        await click('.wysiwyg-fields[open] button[type=submit]');
        await waitPage('Code block contains the exact visible text',
          `[...viewer.querySelectorAll('pre > code.language-javascript')]
            .some(code => code.textContent === ${q(label + '\n')})`);
      });
    }
    if (['enter', 'backspace', 'delete'].includes(op.kind)) {
      const from = alpha + (op.kind === 'backspace' ? 1 : 2);
      await select(label, alpha + 2);
      const eol = expected.slice(at + segment.length).startsWith('\r\n') ? '\r\n' : '\n';
      const insert = op.kind === 'enter' ? eol + eol : '';
      return update(span(from, from + (op.kind === 'enter' ? 0 : 1), insert),
        () => shortcut({ enter: 'Enter', backspace: 'Backspace', delete: 'Delete' }[op.kind]));
    }
    if (op.kind === 'boundary-drag') {
      await select(label, alpha);
      const next = `Probe ${op.id} adjacent: alpha beta omega.`;
      const from = await point(label, alpha), to = await point(next, next.indexOf('omega') + 5);
      await drag(...(op.occurrence === 1 ? [from, to] : [to, from]));
      assert.equal(await page(`getSelection().anchorNode !== getSelection().focusNode &&
        getSelection().toString().includes('omega')`), true, 'trusted drag spans the adjacent editable records');
      const tail = next.indexOf('omega') + 5;
      const end = position(next) + tail;
      const separator = expected.slice(at + label.length, position(next));
      return update(splice(at + alpha, end, `**${label.slice(alpha)}**${separator}**${next.slice(0, tail)}**`),
        () => click(action('strong')));
    }
    if (op.kind === 'table') {
      const { from } = await openTable(op);
      await click('#tableCellCancel');
      await waitPage('Table Cancel closes only its dialog', '!tableCellDialog.open');
      await assertExact('Table Cancel changes no source', expected);
      const { index } = await openTable(op);
      row.targetIdentity = await mediaId('table', index);
      const visible = await keepMediaInView(row, 'table', index);
      assert.match(expected.slice(from, expected.indexOf('original', from) + 160), /\[anchor\]\[seed-ref\].*<br>/s,
        'the dialog targets a reference/HTML table requiring the structural fallback');
      const cell = '#tableCellGrid tbody [contenteditable=true]';
      assert.equal(await page(`document.querySelectorAll(${q(cell)})[1]?.textContent`), 'original');
      await selectText(cell, 0, 'original'.length, { index: 1 });
      await win.webContents.insertText('updated');
      const field = expected.indexOf('original', from);
      return update(splice(field, field + 'original'.length, 'updated'), async () => {
        await click('#tableCellUpdate');
        await waitPage('Table Update closes and renders the selected cell',
          `!tableCellDialog.open && [...viewer.querySelectorAll('table tbody td')].some(td => td.textContent === 'updated')`);
        await visible();
      });
    }
    if (op.kind === 'mermaid') {
      const text = `S[Matrix ${op.band}] --> T[Original ${op.band}]`;
      const item = position(text, op.occurrence);
      const from = expected.lastIndexOf('```mermaid', item);
      const content = `flowchart LR\n ${text}`;
      await targetContext('mermaid', op);
      await waitPage('the exact duplicate owns the Mermaid editor',
        `${overlay} && visualMermaidContext?.range.from === ${from} && mermaidTemplateCode.value === ${q(content)}`);
      await click('#mermaidTemplateCancelBtn');
      await waitPage('Mermaid Cancel closes the dialog', `!${overlay}`);
      await assertExact('Mermaid Cancel changes no source', expected);
      const index = await targetContext('mermaid', op);
      await waitPage('same Mermaid source range after reopen', `${overlay} && visualMermaidContext?.range.from === ${from}`);
      row.targetIdentity = await mediaId('.mermaid-container', index, 'svg');
      const visible = await keepMediaInView(row, '.mermaid-container', index);
      const changed = text.replace('Original', 'Changed');
      await page(`mermaidTemplateCode.value = ${q(`flowchart LR\n ${changed}`)}`);
      return update(splice(item, item + text.length, changed), async () => {
        await click('#mermaidTemplateInsertBtn');
        await waitPage('Mermaid Update closes and paints the changed node',
          `!${overlay} && [...viewer.querySelectorAll('.mermaid svg')].some(svg => svg.textContent.includes(${q(`Changed ${op.band}`)}))`);
        await visible();
      });
    }
    if (op.kind === 'image') {
      const originalAlt = `Matrix image ${op.band}`;
      const changedAlt = `Updated image ${op.band}`;
      const image = `img[alt=${q(originalAlt)}]`;
      const input = '.wysiwyg-fields[open] [name=alt]';
      const openImage = async () => {
        await pointer(image);
        await click(action('Image'));
        await waitPage('Image editor has the expected original alternate text',
          `document.querySelector(${q(input)})?.value === ${q(originalAlt)}`);
      };
      await openImage();
      shortcut('Escape');
      await waitPage('Image Escape closes the dialog', '!document.querySelector(".wysiwyg-fields[open]")');
      await assertExact('Image Cancel changes no source', expected);
      await openImage();
      row.targetIdentity = await mediaId(image);
      const updatedImage = `img[alt=${q(changedAlt)}]`;
      const visible = await keepMediaInView(row, image, 0, updatedImage);
      await page(`(() => { const input = document.querySelector(${q(input)}); input.focus(); input.select(); })()`);
      await win.webContents.insertText(changedAlt);
      assert.equal(await page(`document.querySelector(${q(input)}).value`), changedAlt);
      const from = position(`![${originalAlt}](seed-logo.png`) + 2;
      return update(splice(from, from + originalAlt.length, changedAlt), async () => {
        await click('.wysiwyg-fields[open] button[type=submit]');
        await waitPage('Image Apply replaces only the selected loaded image',
          `!document.querySelector('.wysiwyg-fields[open]') && viewer.querySelector(${q(updatedImage)})?.naturalWidth > 0`);
        await visible();
      });
    }
    if (op.kind === 'composition') {
      await select(label, alpha);
      const before = await state();
      await page(`window.seedComposition = [];
        viewer.addEventListener('input', e => {
          if (e.isTrusted && e.inputType === 'insertCompositionText') seedComposition.push(e.data);
        }); void 0`);
      const cdp = win.webContents.debugger;
      cdp.attach();
      try {
        await cdp.sendCommand('Input.imeSetComposition', { text: '\ud55c', selectionStart: 1, selectionEnd: 1 });
        await waitPage('trusted Chromium preedit enters the guarded host', `visualSurface.composing && seedComposition.includes('\\ud55c')`);
        assert.equal(await state(), before);
        await cdp.sendCommand('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
        await page('menuBtn.focus()');
        await waitPage('cancel or blur settles the composition guard', '!visualSurface.composing');
        assert.equal(await state(), before, 'IME cancellation retains both history branches, owner and dirty state');
      } finally { cdp.detach(); }
      return expected;
    }
    if (op.kind === 'owner') {
      const baselineTab = await page('CustomTabs.getActiveTab().id');
      assert.notEqual(companionTab, baselineTab);
      const { from } = await openTable(op);
      const cell = '#tableCellGrid tbody [contenteditable=true]';
      const current = /^\| Target [^|]+ \| (original|updated) \|$/m.exec(expected.slice(from, from + 150))?.[1];
      assert.ok(current, 'stale-owner target has its original or previously updated cell');
      assert.equal(await page(`document.querySelectorAll(${q(cell)})[1]?.textContent`), current);
      await selectText(cell, 0, current.length, { index: 1 });
      await win.webContents.insertText('Retired');
      assert.equal(await page(`document.querySelectorAll(${q(cell)})[1]?.textContent`), 'Retired');
      await page(`CustomTabs.switchToTab(${q(companionTab)}); void 0`);
      await waitPage('companion owns Visual and old Table is dismissed', `currentFilePath === ${q(companion)} && !tableCellDialog.open`);
      await settleSource('companion does not receive retired Table cells', companionSource);
      await page(`CustomTabs.switchToTab(${q(baselineTab)}); void 0`);
      await waitPage('primary owner restored without a stale dialog', `currentFilePath === ${q(file)} && !tableCellDialog.open`);
      await settleSource('primary owner did not adopt the abandoned grid', expected);
      assert.equal(fs.readFileSync(companion, 'utf8'), companionSource);
      return expected;
    }
    if (op.kind === 'appearance') {
      const other = ['beginning', 'middle', 'end'].filter(band => band !== op.band)[op.occurrence - 1];
      const outline = await page(`(() => {
        const items = [...indexList.querySelectorAll('button.index-item')];
        const match = items.filter(item => item.textContent === ${q(other)});
        if (match.length !== 1) throw Error('Expected one TOC target ${other}');
        return { index: items.indexOf(match[0]) + 1, id: match[0].dataset.headerId };
      })()`);
      const outlineButton = `#indexList > button:nth-child(${outline.index})`;
      const outlinePosition = `(() => {
          const heading = document.getElementById(${q(outline.id)});
          const box = heading.getBoundingClientRect(), port = contentWrapper.getBoundingClientRect();
          const top = Math.max(port.top, document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom);
          return { visible: box.bottom > top && box.top < port.bottom,
            focused: document.activeElement === heading,
            active: indexList.querySelector('button.active')?.dataset.headerId,
            top: box.top, portTop: top, portBottom: port.bottom, scrollTop: contentWrapper.scrollTop };
        })()`;
      const navigate = async witness => {
        await page(`document.querySelector(${q(outlineButton)}).focus({ preventScroll: true })`);
        assert.equal((await page(outlinePosition)).focused, false, 'the TOC click must move focus to the heading');
        await pointer(outlineButton, { scroll: false });
        await waitPage(witness, `(() => { const position = ${outlinePosition};
          return position.visible && position.focused && position.active === ${q(outline.id)};
        })()`);
        return page(outlinePosition);
      };
      row.outline = { ...outline, before: await navigate('TOC selected and focused the exact heading before appearance changes') };
      const dark = await page("document.body.classList.contains('dark-mode')");
      const zoom = await page('zoomLevel');
      await page(`document.querySelector('.custom-theme-option[data-mode=${dark ? 'light' : 'dark'}]').click();
        document.getElementById(${q(op.occurrence === 1 ? 'zoomOut' : 'zoomIn')}).click(); void 0`);
      await waitPage('theme and zoom actually changed', `document.body.classList.contains('dark-mode') === ${!dark} && zoomLevel !== ${zoom}`);
      await page('mermaidWorkQueue.then(() => whenMermaidSettled())');
      await ready();
      await waitPage('zoom viewport correction has settled', '!pendingZoomAnchor && !zoomAnchorFrame');
      row.outline.afterZoom = await page(outlinePosition);
      // Zoom anchors the viewport center, not the previously selected TOC heading.
      row.outline.afterNavigation = await navigate('TOC still selects the exact visible heading after theme and zoom');
      await screenshot('seed-outline.png');
      return expected;
    }
    assert.equal(op.kind, 'advanced-save');
    await click(action('advanced'));
    await waitPage('Advanced owns the existing source editor', `markdownEditor.getClientRects().length &&
      !document.getElementById('wysiwyg-surface').getClientRects().length`);
    await assertExact('Advanced sees the accumulated exact draft', expected);
    const changed = span(alpha + 2, alpha + 2, 'Z');
    row.expectedSplice = difference(expected, changed);
    await page(`(() => {
      markdownEditor.focus();
      const at = markdownEditor.value.indexOf(${q(label)});
      if (at < 0) throw Error('Missing Advanced source probe');
      const offset = at + ${alpha + 2};
      markdownEditor.setSelectionRange(offset, offset);
    })()`);
    await win.webContents.insertText('Z');
    await assertExact('Advanced edits the exact probe in its source editor', changed);
    await save(changed, file, () => page(`(() => { saveButton.click(); return [...pendingSaves.keys()][0]; })()`));
    durable = changed;
    await click('#exitEditBtn');
    await ready();
    assert.ok(await page(`[...viewer.querySelectorAll('p')].some(p => p.textContent === ${q(label.replace('alpha', 'alZpha'))})`),
      'the saved Advanced edit is visible on the restored Visual surface');
    return changed;
  }

  write();
  try {
    // Keep reduction trials on the same initial tab/owner topology.
    fs.writeFileSync(companion, companionSource);
    await open(companion, 'Seed companion');
    await assertExact('clean companion opens before the randomized draft can become dirty', companionSource);
    companionTab = await page('CustomTabs.getActiveTab().id');
    await open(file, model.heading);
    await settleSource('initial fixture opens without byte changes', source);
    const inventory = await page(`({ tables: viewer.querySelectorAll('table').length,
      diagrams: viewer.querySelectorAll('.mermaid-container').length,
      diagramSvgs: [...viewer.querySelectorAll('.mermaid-container')].filter(n =>
        n.querySelector('svg:not([aria-roledescription="error"])') &&
        !n.querySelector('.mermaid-error, svg[aria-roledescription="error"]')).length,
      legacyStateLiteral: [...viewer.querySelectorAll('pre code.language-text')].some(code =>
        code.textContent.trimEnd() === ${q(diagrams.state)}),
      images: [...viewer.querySelectorAll('img')].filter(n => n.naturalWidth > 0).length })`);
    const diagramCount = model.blocks.filter(b => b.kind.startsWith('mermaid:')).length + 6;
    assert.deepEqual(inventory, { tables: 6, diagrams: diagramCount, diagramSvgs: diagramCount,
      legacyStateLiteral: true, images: 3 });
    receipt.inventory = inventory;
    await save(source, file);
    assert.deepEqual(errors, [], 'initial rendering emitted unexpected errors');
    for (const op of plan) {
      const row = { ...op, status: 'started', sourceBefore: hash(expected), diskBefore: hash(durable) };
      receipt.started.push(row);
      write();
      setCheckpoint('before');
      const before = await snapshot();
      row.before = before;
      setCheckpoint('apply');
      const after = await operate(op, row);
      setCheckpoint('postcondition');
      await settleSource(`${op.id}: postcondition`, after);
      await settleMedia();
      const observed = await snapshot();
      assert.equal(observed.media.length, before.media.length, 'the media inventory stays complete');
      assert.ok(observed.media.every(value => value.diagramOK !== false), 'no Mermaid error placeholders after an action');
      if (!row.targetIdentity) assert.deepEqual(semanticMedia(observed.media), semanticMedia(before.media),
        'non-media actions preserve rendered media content and order');
      row.after = observed;
      row.sourceAfter = hash(after);
      row.splice = difference(expected, after);
      row.diskAfter = hash(fs.readFileSync(file));
      assert.equal(row.diskAfter, hash(durable), 'disk changes only through acknowledged Save');
      assert.equal(observed.dirty, after !== durable, 'dirty state matches the exact last saved bytes');
      assert.equal(observed.path, file);
      assert.equal(observed.owner, observed.visualOwner);
      if (op.kind !== 'owner') assert.deepEqual(owned(observed), owned(before));
      if (projected.has(op.kind)) {
        assert.equal(observed.generation, before.generation, 'a certified local edit must not redraw the document');
        const untouched = before.media.filter(node => node.id !== row.targetIdentity).map(node => node.id);
        if (op.kind !== 'type') assert.equal(untouched.length, before.media.length - 1, 'target media identity is known');
        assert.deepEqual(observed.media.filter(node => untouched.includes(node.id)).map(node => node.id), untouched,
          'unrelated media remain mounted in order');
        assert.equal(observed.media.length, before.media.length);
        if (op.kind === 'type') {
          assert.equal(observed.caret.text, probe(op).replace('alpha', 'alZpha'));
          assert.equal(observed.caret.anchor, observed.caret.focus);
          assert.ok(caretVisible(observed.caret), 'typed caret remains in the viewport');
          assert.ok(Math.abs(observed.caret.scrollTop - row.caretBeforeInput.scrollTop) <= 2,
            'typing in the visible probe does not move the viewport');
        }
      }
      if (op.kind === 'table') {
        assert.equal(observed.generation, before.generation + 1,
          'the structural dialog must fall back once for reference/HTML cells');
        const index = before.media.findIndex(node => node.id === row.targetIdentity);
        assert.notEqual(index, -1, 'the edited table was in the pre-edit media inventory');
        assert.deepEqual(before.media[index].tableMarkup, { refs: ['#middle'], breaks: 1 },
          'the selected complex table starts with a live reference and HTML line break');
        assert.deepEqual(semanticMedia(observed.media),
          semanticMedia(before.media).map((media, i) => i === index ?
            { ...media, text: media.text.replace('original', 'updated') } : media),
          'the full fallback must restore all surrounding rendered media content and order');
      }
      if (after !== expected) {
        assert.ok(observed.undo > 0, 'edit records an Undo stop');
        setCheckpoint('undo');
        await click(action('undo'));
        await settleSource(`${op.id}: exact Undo`, expected);
        assert.equal(await page('hasUnsavedChanges'), expected !== durable, 'Undo restores exact dirty state');
        assert.equal(hash(fs.readFileSync(file)), row.diskAfter, 'Undo must not write disk');
        await settleMedia();
        assert.deepEqual(semanticMedia((await snapshot()).media), semanticMedia(before.media),
          'Undo restores rendered media, including both duplicates');
        setCheckpoint('redo');
        await click(action('redo'));
        await settleSource(`${op.id}: exact Redo`, after);
        assert.equal(await page('hasUnsavedChanges'), after !== durable, 'Redo restores exact dirty state');
        await settleMedia();
        assert.deepEqual(semanticMedia((await snapshot()).media), semanticMedia(observed.media),
          'Redo restores rendered media, including both duplicates');
        assert.equal(hash(fs.readFileSync(file)), row.diskAfter, 'Redo must not write disk');
      } else {
        assert.equal(observed.undo, before.undo, 'no-op records no Undo stop');
        assert.equal(observed.redo, before.redo, 'no-op preserves Redo');
      }
      assert.deepEqual(errors, [], 'an action emitted unexpected renderer errors');
      expected = after;
      row.status = 'passed';
      write();
    }
    setCheckpoint('final-save');
    await save(expected, file);
    setCheckpoint('final-capture');
    await screenshot('seed-final.png');
    receipt.final = { sha256: hash(expected), disk: hash(fs.readFileSync(file)), status: 'passed' };
    write();
    if (expectedFailure) console.log('Original failure did not reproduce on the retained action sequence');
  } catch (error) {
    recordFailure(error);
    try {
      const actual = await exact();
      if (typeof actual === 'string') {
        fs.writeFileSync(path.join(evidence, 'seed-actual.md'), actual);
        receipt.failure.observedSplice = difference(expected, actual);
      }
    } catch (sourceError) { receipt.failure.sourceError = sourceError.stack; }
    try { await screenshot('seed-failure.png'); }
    catch (captureError) { receipt.failure.captureError = captureError.stack; }
    write();
    throw error;
  }
}

module.exports = prepareSeeded;
