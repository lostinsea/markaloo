'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, contentTracing, dialog, screen, shell } = require('electron');
const evidence = fs.mkdtempSync(path.join(os.tmpdir(), 'markaloo-wysiwyg-'));
app.setPath('userData', path.join(evidence, 'profile'));
const filename = path.join(evidence, 'visual.md');
const table = '| Name | Value |\r\n| --- | --- |\r\n| Same | 7 |';
const diagram = '```mermaid\r\nflowchart LR\r\n  A --> B\r\n```';
const original = `\uFEFF# Visual fixture\r\n\r\nSome words.\r\n\r\n${table}\r\n\r\n${table}\n\n` +
  `${diagram}\r\n\r\n${diagram}\r\n\r\n<div style="color: red">Opaque text</div>\n\n` +
  '@@@html\n\nProtected words.\n\n@@@\n\nKeep <u class="authored">this underline</u> unchanged.\r\n';
fs.writeFileSync(filename, original);
let chosen = filename;
const nativeImageOpen = process.argv.includes('--native-image-open');
const showNativeOpen = dialog.showOpenDialog.bind(dialog);
let chooseImage;
dialog.showOpenDialog = async (...args) => {
  if (args.at(-1)?.title === 'Select Image') {
    if (chooseImage) return chooseImage(...args);
    if (nativeImageOpen) return showNativeOpen(...args);
    throw new Error('Unplanned image picker in the harness');
  }
  return { canceled: false, filePaths: [chosen] };
};
shell.openExternal = async () => { throw new Error('The visual fixture must stay offline'); };
process.env.MARKALOO_WYSIWYG_POC = '1';
const seededInvocation = process.argv.some(arg => arg.startsWith('--seed'));
let seeded;
const historyStress = process.argv.find(arg => arg.startsWith('--history-stress='))?.slice('--history-stress='.length);
const listGapTiming = process.argv.find(arg => arg.startsWith('--list-gap-timing='));
const listGapExitTyping = process.argv.find(arg => arg.startsWith('--list-gap-exit-typing='));
const headingFormat = process.argv.find(arg => /^--heading-format(?:-baseline|-stress)?$/.test(arg));
const headingFoldsCheck = process.argv.find(arg => /^--heading-folds(?:-stress|-menu)?$/.test(arg));
const listText = process.argv.find(arg => /^--list-(?:text(?:-stress|-perf|-final)?|toggle)$/.test(arg));
const coldListText = process.argv.find(arg => /^--list-text-cold(?:=|$)/.test(arg));
const enterSplitJoin = process.argv.includes('--enter-split-join');
const advancedPositionCheck = process.argv.includes('--advanced-position');
const advancedGapCheck = process.argv.includes('--advanced-list-exit-gap');
const listEnter = process.argv.find(arg => /^--list-enter(?:-smoke)?$/.test(arg));
const watchdog = setTimeout(() => {
  try { seeded?.watchdog(); }
  finally { console.error('Visual POC watchdog expired'); app.exit(2); }
}, listText && listText !== '--list-text' || listEnter ? 1500000 :
  headingFoldsCheck === '--heading-folds-stress' ? 600000 :
  headingFoldsCheck || seededInvocation || historyStress || listGapTiming || headingFormat || enterSplitJoin ||
  advancedPositionCheck || advancedGapCheck ?
    270000 : process.argv.some(arg => arg.startsWith('--followup-')) ? 180000 : nativeImageOpen ? 130000 : 100000);
try {
  if (seededInvocation) {
    console.log(`Evidence: ${evidence}`);
    const flag = require('./seeded-deck.cjs').seededFlag(process.argv);
    seeded = require('./seeded-replay.cjs')(evidence, flag);
  }
  require('../../src/main.js');
} catch (error) {
  if (!seededInvocation) throw error;
  console.error(error);
  clearTimeout(watchdog);
  try { seeded?.recordFailure(error); }
  finally { app.exit(1); }
  return;
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let win;
async function page(code) {
  try { return await win.webContents.executeJavaScript(code, true); }
  catch (error) { throw new Error(`Guest renderer failed: ${code}`, { cause: error }); }
}
const q = JSON.stringify;
const v = '#wysiwyg-surface';
const input = '#viewer';
const visualOpen = `!!document.querySelector(${q(v)})?.getClientRects().length`;
const action = name => `${v} [data-action="${name}"]`;
const style = value => page(`(() => {
  const menu = document.querySelector(${q(`${v} select`)});
  menu.value = ${q(value)};
  if (!menu.value) throw new Error('Missing Visual style option');
  menu.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
const click = selector => page(`(() => {
  const el = document.querySelector(${q(selector)});
  if (!el?.getClientRects().length || el.disabled) throw new Error('Missing enabled control: ' + ${q(selector)});
  el.click();
})()`);
const exact = () => page('window.CustomTabs.snapshotExactEditorContent()');
const frame = () => page('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
async function wait(label, predicate, timeout = 12000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (await predicate()) return;
    await delay(35);
  }
  throw new Error(`Timed out: ${label}`);
}
async function waitPage(label, code, timeout) { await wait(label, () => page(code), timeout); }
async function assertExact(label, expected) {
  try { await wait(label, async () => await exact() === expected); }
  catch (error) {
    const source = await exact();
    const mismatch = Array.from({ length: Math.min(source.length, expected.length) },
      (_, index) => index).find(index => source[index] !== expected[index]) ?? Math.min(source.length, expected.length);
    const status = await page(`document.querySelector(${q(`${v} [role="status"]`)})?.textContent`);
    throw new Error(`${label}: ${status}; changed source near mismatch: ${q(source.slice(mismatch, mismatch + 80))}`, { cause: error });
  }
  console.log(`PASS ${label}`);
}
async function selectText(selector, start, end = start, { preventScroll = false, index = 0 } = {}) {
  await page(`(() => {
    const root = [...document.querySelectorAll(${q(selector)})].at(${index});
    const node = root && document.createTreeWalker(root, NodeFilter.SHOW_TEXT).nextNode();
    if (!node || node.nodeType !== Node.TEXT_NODE || node.length < ${end}) throw new Error('Invalid text anchor');
    node.parentElement.closest('[contenteditable="true"]').focus({ preventScroll: ${preventScroll} });
    getSelection().setBaseAndExtent(node, ${start}, node, ${end});
  })()`);
  await frame();
}
async function open(file, heading, { visual = true } = {}) {
  chosen = file;
  await page('document.getElementById("openFile").click()');
  await waitPage(`Reading has ${heading ?? path.basename(file)}`, `currentFilePath === ${q(file)} &&
    ${heading ? `document.querySelector(${q(`${input} h1`)})?.textContent === ${q(heading)} &&` : ''}
    !document.getElementById("loadingScreen")?.classList.contains("active")`, 24000);
  if (!visual) return;
  if (!await page(visualOpen)) await click('#openEditorBtn');
  await waitPage('the explicit Visual edit owner', `${visualOpen} && visualSurface?.owner === fileOpenSequence &&
    document.querySelector(${q(`${input} [contenteditable=true]`)})`);
}
async function save(expected, file = filename, trigger = () => page(`(() => {
  document.querySelector(${q(action('save'))}).click();
  return [...pendingSaves.keys()][0];
})()`), { newerDraft = false } = {}) {
  await page(`(() => {
    if (pendingSaves.size) throw new Error('Save already pending');
    window.visualSaveReceipts = [];
    window.stopVisualSaveProbe = window.markaloo.onSaveMarkdownResult(result => window.visualSaveReceipts.push(result));
  })()`);
  try {
    const requestId = await trigger();
    assert.ok(Number.isSafeInteger(requestId), 'the Save button dispatched a real request');
    await wait('real Save settlement', () => page(`!hasPendingSaveFor(currentFilePath) &&
      window.visualSaveReceipts.some(result => result.requestId === ${requestId})`));
    const result = await page(`window.visualSaveReceipts.find(result => result.requestId === ${requestId})`);
    assert.equal(result.success, true);
    assert.equal(result.savedContent, expected);
    assert.equal(await page('hasUnsavedChanges'), newerDraft);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(expected));
  } finally { await page('window.stopVisualSaveProbe()'); }
}
function shortcut(keyCode, ...modifiers) {
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
}
async function pointerAt(x, y) {
  win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
  await frame();
}
async function drag(start, end) {
  const move = p => win.webContents.sendInputEvent({ ...p, type: 'mouseMove', modifiers: ['leftButtonDown'] });
  win.webContents.sendInputEvent({ ...start, type: 'mouseDown', button: 'left', clickCount: 1 });
  move({ x: Math.round((start.x + end.x) / 2), y: Math.round((start.y + end.y) / 2) });
  await frame();
  move(end);
  await frame();
  win.webContents.sendInputEvent({ ...end, type: 'mouseUp', button: 'left', clickCount: 1 });
  await frame();
}
async function pointer(selector, { scroll = true } = {}) {
  const { x, y } = await page(`(() => {
    const el = document.querySelector(${q(selector)});
    if (${scroll}) el.scrollIntoView({ block: 'center' });
    const rect = el.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
    if (!el.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable pointer target: ' + ${q(selector)});
    return { x, y };
  })()`);
  await pointerAt(x, y);
}
async function openRenderedContext(kind, index = 2, toolbarAction = kind, keyboard = false) {
  const selector = kind === 'Table' ? `${input} table` : `${input} .mermaid-container`;
  const point = await page(`(() => {
    const node = document.querySelectorAll(${q(selector)})[${index - 1}];
    if (!node) throw new Error('Missing rendered contextual target');
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = node.getBoundingClientRect();
    const x = Math.round(rect.left + 12), y = Math.round(rect.top + rect.height / 2);
    if (!node.contains(document.elementFromPoint(x, y))) throw new Error('Context target is not reachable');
    return { x, y };
  })()`);
  await pointerAt(point.x, point.y);
  if (keyboard) {
    const button = q(action(toolbarAction));
    await page(`document.querySelector(${button}).focus({ preventScroll: true })`);
    assert.equal(await page(`document.activeElement === document.querySelector(${button})`), true,
      'the keyboard opener has focus before the native command');
  }
  await page(`window.renderedContextOpener = document.activeElement; void 0`);
  if (keyboard) shortcut('Space');
  else if (toolbarAction === 'Image') await pointer(action(toolbarAction));
  else await click(action(toolbarAction));
}
async function openOwnedDuplicate(kind, keyboard = false) {
  const owner = await page('window.CustomTabs.getActiveTab().id');
  await waitPage('the active tab has a live rendered Visual owner', `${visualOpen} &&
    visualSurface?.owner === fileOpenSequence && window.CustomTabs.getActiveTab().id === ${q(owner)}`);
  const block = kind === 'Table' ? table : diagram;
  const draft = await exact();
  const from = draft.lastIndexOf(block);
  assert.ok(from > draft.indexOf(block), `the live ${kind} draft has a second identical block`);
  await openRenderedContext(kind, 2, kind, keyboard);
  const target = kind === 'Table' ? `tableCellDialog.open && tableCellSession?.selection.visual &&
    tableCellSession.selection.isCurrent() && tableCellSession.selection.originalTableStart === ${from}` :
    `mermaidTemplateOverlay.classList.contains('visible') && visualMermaidContext?.isCurrent() &&
     visualMermaidContext.range.from === ${from} && document.activeElement === mermaidTemplateCode`;
  await waitPage(`second ${kind} duplicate is owned by the active tab`,
    `window.CustomTabs.getActiveTab().id === ${q(owner)} && visualSurface?.owner === fileOpenSequence && (${target})`);
}

async function assertRenderedContextFocus(kind) {
  try {
    await waitPage(`successful ${kind} update returns or preserves live focus`, `document.activeElement === viewer ||
      document.activeElement === window.renderedContextOpener && document.activeElement !== document.body &&
        document.activeElement.getClientRects().length > 0`);
  } catch (error) {
    console.error(await page(`({ active: document.activeElement?.outerHTML.slice(0, 180),
      opener: window.renderedContextOpener?.outerHTML.slice(0, 180), hasFocus: document.hasFocus(),
      view: viewer.tabIndex, current: visualSurface?.owner === fileOpenSequence })`));
    throw error;
  }
}
async function screenshot(name) {
  await frame();
  const image = await win.webContents.capturePage();
  assert.ok(!image.isEmpty(), 'Guest capture must contain pixels');
  fs.writeFileSync(path.join(evidence, name), image.toPNG());
  return image;
}

async function checkFirstPickerFrame(selector, mode, capture) {
  await page(`(() => {
    const select = document.querySelector(${q(selector)});
    if (!select || select.matches(':open')) throw new Error('Expected a closed select');
    window.visualFirstPickerFrame = null;
    const stop = performance.now() + 2000;
    function inspect(now) {
      if (!select.matches(':open')) {
        if (now < stop) requestAnimationFrame(inspect);
        return;
      }
      const option = select.options[1];
      const style = getComputedStyle(select, '::picker(select)');
      const background = getComputedStyle(option).backgroundColor;
      return window.visualFirstPickerFrame = {
        scheme: getComputedStyle(select).colorScheme, appearance: getComputedStyle(select).appearance,
        pickerBackground: style.backgroundColor, optionBackground: background,
        targetBackground: getComputedStyle(document.body).backgroundColor,
        paintedOptions: option.getBoundingClientRect().height > 0,
      };
    }
    requestAnimationFrame(inspect);
  })()`);
  await pointer(selector);
  await waitPage('the first open picker frame was observed', '!!window.visualFirstPickerFrame');
  const firstFrame = await page('window.visualFirstPickerFrame');
  assert.equal(firstFrame.scheme, mode, 'the picker inherits the current app theme');
  assert.equal(firstFrame.appearance, 'base-select', 'the picker is painted inside the app, not by the OS');
  assert.ok(firstFrame.paintedOptions && firstFrame.optionBackground === firstFrame.targetBackground &&
    firstFrame.pickerBackground === firstFrame.targetBackground, `the first picker frame has the app palette: ${q(firstFrame)}`);
  await screenshot(capture);
  await page(`(() => {
    const history = navigationHistory.slice(), index = navigationIndex, request = requestHistoryNavigation;
    navigationHistory.splice(0, navigationHistory.length, currentFilePath, currentFilePath, currentFilePath);
    navigationIndex = 1;
    window.visualPickerArrows = { delivered: [], navigation: [] };
    requestHistoryNavigation = target => { window.visualPickerArrows.navigation.push(target); return false; };
    const select = document.querySelector(${q(selector)});
    const observe = event => {
      if (event.isTrusted && select.contains(event.target) && select.matches(':open') &&
          ['ArrowLeft', 'ArrowRight'].includes(event.key)) window.visualPickerArrows.delivered.push(event.key);
    };
    window.addEventListener('keydown', observe, true);
    window.restoreVisualPickerArrows = () => {
      window.removeEventListener('keydown', observe, true);
      requestHistoryNavigation = request;
      navigationIndex = index;
      navigationHistory.splice(0, navigationHistory.length, ...history);
    };
  })()`);
  try {
    shortcut('Left');
    shortcut('Right');
    await waitPage('both trusted arrows reached the open picker', 'window.visualPickerArrows.delivered.length === 2');
    assert.deepEqual(await page('window.visualPickerArrows.navigation'), [],
      'arrows inside the open Visual picker do not request file-history navigation');
  } finally { await page('restoreVisualPickerArrows()'); }
  shortcut('Escape');
  await waitPage('Escape closes only the open picker', `!document.querySelector(${q(selector)})?.matches(':open')`);
}

async function withParkedMermaidValidation(body, whilePending, fail = false) {
  await page(`(() => {
    const render = mermaid.render;
    window.releaseVisualMermaidCheck = null;
    mermaid.render = async function(id, ...args) {
      if (id.startsWith('mermaid-validate-') && !window.releaseVisualMermaidCheck) {
        await new Promise((resolve, reject) => {
          window.releaseVisualMermaidCheck = () => ${fail}
            ? reject(new Error('Retired Visual submission')) : resolve();
        });
      }
      return render.call(this, id, ...args);
    };
    window.restoreVisualMermaidCheck = () => { mermaid.render = render; };
    mermaidTemplateCode.value = ${q(body)};
    window.visualParkedMermaid = insertMermaidFromDialog().then(
      () => ({ settled: true }), error => ({ settled: false, error: String(error) }));
  })()`);
  try {
    await waitPage('Mermaid commit parked in validation', 'typeof window.releaseVisualMermaidCheck === "function"');
    await whilePending();
  } finally {
    await page('window.releaseVisualMermaidCheck?.(); window.restoreVisualMermaidCheck()');
    assert.deepEqual(await page(`Promise.race([window.visualParkedMermaid,
      new Promise(resolve => setTimeout(() => resolve('timeout'), 5000))])`), { settled: true });
  }
}

async function run() {
  await open(filename, 'Visual fixture');
  const source = await page(`({
    sourceVisible: !!document.querySelector('#markdownEditor').getClientRects().length,
    tables: document.querySelectorAll('#viewer table').length,
    diagrams: document.querySelectorAll('#viewer .mermaid svg').length,
    protectedTextWritable: [...document.querySelectorAll('#viewer [contenteditable=true]')]
      .some(node => /Opaque text|Protected words|this underline/.test(node.textContent)),
    underlineShown: !!document.querySelector(${q(action('underline'))}),
  })`);
  assert.deepEqual(source, { sourceVisible: false, tables: 2, diagrams: 2,
    protectedTextWritable: false, underlineShown: false });
  await assertExact('projected mixed-EOL/BOM source is unchanged', original);
  await save(original);
  console.log('PASS no-op toolbar Save settled through native persistence with identical bytes');

  const paragraph = `${input} p`;
  await selectText(paragraph, 2);
  await win.webContents.insertText('z');
  let expected = original.replace('Some words.', 'Sozme words.');
  await assertExact('native insertion adopts the exact visual splice', expected);
  assert.equal(await page(`document.querySelector(${q(`${v} [role="status"]`)}).dataset.validation`), 'local');
  shortcut('Z', 'control');
  await assertExact('keyboard Undo restores the original exactly', original);
  shortcut('Z', 'control', 'shift');
  await assertExact('keyboard Redo still works in the focused visual editor', expected);
  assert.equal(await page(`document.activeElement === document.querySelector(${q(paragraph)})`), true);
  await win.webContents.insertText('q');
  await assertExact('typing after keyboard history stays in the same word', expected.replace('Sozme', 'Sozqme'));
  shortcut('Z', 'control');
  await assertExact('remove the keyboard-history witness without losing earlier edits', expected);

  await selectText(paragraph, 0, 5);
  const historyBeforeUnderline = await page('historySnapshot()');
  assert.ok(historyBeforeUnderline.undo.length && historyBeforeUnderline.redo.length,
    'both history directions must be populated before applying the unsupported shortcut');
  shortcut('U', 'control');
  await waitPage('underline shortcut explains the Advanced-only policy',
    `document.querySelector(${q(`${v} [role="status"]`)}).textContent === 'Underline: No standard Markdown syntax. Use Advanced.'`);
  assert.deepEqual(await page('historySnapshot()'), historyBeforeUnderline);
  await assertExact('underline shortcut emits nothing and leaves existing underline markup exact', expected);
  await screenshot('underline-policy.png');

  await selectText(paragraph, 0, 5);
  await click(action('strong'));
  expected = expected.replace('Sozme', '**Sozme**');
  await assertExact('Bold edits the selected span', expected);
  assert.equal(await page(`document.querySelector(${q(`${paragraph} strong`)}).textContent`), 'Sozme');
  await style('h2');
  expected = expected.replace('**Sozme** words.', '## **Sozme** words.');
  await assertExact('heading command preserves the document and its opaque neighbors', expected);
  await click(action('undo'));
  await assertExact('document undo restores the exact pre-heading source', expected.replace('## **Sozme**', '**Sozme**'));
  await click(action('redo'));
  await assertExact('document redo restores the exact heading', expected);

  await click(action('advanced'));
  await waitPage('existing source and preview panes', `document.querySelector('#markdownEditor').getClientRects().length &&
    document.querySelector('#viewer').getClientRects().length &&
    document.querySelector('#viewer h2')?.textContent === 'Sozme words.'`);
  await assertExact('Advanced gets the unsaved exact draft', expected);
  const offset = expected.replace(/\r\n/g, '\n').indexOf('Opaque text') + 'Opaque'.length;
  await page(`markdownEditor.focus(); markdownEditor.setSelectionRange(${offset}, ${offset});`);
  await win.webContents.insertText(' advanced');
  expected = expected.replace('Opaque text', 'Opaque advanced text');
  await assertExact('Advanced can edit opaque source', expected);
  await screenshot('advanced.png');
  await click('#exitEditBtn');
  await waitPage('Visual returns without discarding', `${visualOpen} && document.querySelector('#viewer h2[contenteditable=true]')`);
  await assertExact('Visual round-trip keeps the Advanced edit', expected);

  await openRenderedContext('Table');
  await waitPage('existing table grid', "tableCellDialog.open && tableCellGrid.querySelectorAll('[contenteditable=true]').length === 4");
  await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
  await win.webContents.insertText('Second');
  await click('#tableCellUpdate');
  const beforeTable = expected, tableOffset = expected.lastIndexOf(table);
  expected = expected.slice(0, tableOffset) + expected.slice(tableOffset).replace('| Same | 7 |', '| Second | 7 |');
  await assertExact('actual Table popup changed only the second identical table', expected);
  await waitPage('applied table dialog closes', '!tableCellDialog.open');
  await click(action('undo'));
  await assertExact('table update is one exact Undo step', beforeTable);
  await click(action('redo'));
  await assertExact('table redo restores the exact bytes', expected);

  await openRenderedContext('Mermaid');
  await waitPage('existing Mermaid dialog and exact second fence body',
    "mermaidTemplateOverlay.classList.contains('visible') && mermaidTemplateCode.value === 'flowchart LR\\n  A --> B'");
  await page("mermaidTemplateCode.value = 'flowchart LR\\n  A --> C'");
  await click('#mermaidTemplateInsertBtn');
  const beforeDiagram = expected, diagramOffset = expected.lastIndexOf(diagram);
  expected = expected.slice(0, diagramOffset) + expected.slice(diagramOffset).replace('A --> B', 'A --> C');
  await assertExact('actual Mermaid dialog edits the correct duplicate and keeps fence spelling', expected);
  await click(action('undo'));
  await assertExact('Mermaid update is one exact Undo step', beforeDiagram);
  await click(action('redo'));
  await assertExact('Mermaid redo restores the exact bytes', expected);

  await openRenderedContext('Mermaid');
  await withParkedMermaidValidation('flowchart LR\n  A --> Stale', () => click(action('advanced')));
  await click('#exitEditBtn');
  await assertExact('a pending Mermaid edit cannot adopt after switching modes', expected);

  const heading = `${input} h2 strong`;
  await selectText(heading, 2);
  await click(action('Table'));
  await waitPage('existing Table setup', 'tableCellDialog.open && !tableCellSetup.hidden');
  await page('tableCellColumns.value = "1"; tableCellDataRows.value = "0"');
  await click('#tableCellStart');
  await waitPage('existing insertion grid', "tableCellDialog.open && tableCellGrid.querySelectorAll('[contenteditable=true]').length === 1");
  await click('#tableCellUpdate');
  const beforeInsertions = expected, boundary = expected.indexOf(' words.') + ' words.'.length;
  const atBoundary = (text, inserted) => text.slice(0, boundary) + inserted + text.slice(boundary);
  expected = atBoundary(expected, '\r\n\r\n| Header 1 |\r\n| --- |');
  await assertExact('Table toolbar reuses the table insertion transaction at the selected section boundary', expected);
  await click(action('undo'));
  await assertExact('inserted table is one exact Undo step', beforeInsertions);

  await selectText(heading, 2);
  await click(action('Mermaid'));
  await waitPage('existing Mermaid insertion dialog', "mermaidTemplateOverlay.classList.contains('visible')");
  await page("mermaidTemplateCode.value = 'flowchart LR\\n  New --> Diagram'");
  await click('#mermaidTemplateInsertBtn');
  expected = atBoundary(beforeInsertions, '\r\n\r\n```mermaid\r\nflowchart LR\r\n  New --> Diagram\r\n```\r\n\r\n');
  await assertExact('Mermaid toolbar inserts an exact fenced block through the existing dialog', expected);
  await click(action('undo'));
  expected = beforeInsertions;
  await assertExact('inserted Mermaid is one exact Undo step', expected);

  await selectText(`${input} h2 strong`, 2);
  const debuggerApi = win.webContents.debugger;
  debuggerApi.attach();
  try {
    await debuggerApi.sendCommand('Input.imeSetComposition', { text: '\u4eee', selectionStart: 1, selectionEnd: 1 });
    await waitPage('IME reached the Visual guard', 'visualSurface.composing');
    const revision = await page('getPendingSaveStatus().revision');
    await click(action('save'));
    assert.equal(await page('getPendingSaveStatus().revision'), revision);
    await debuggerApi.sendCommand('Input.insertText', { text: '\u4eee' });
    await page('document.getElementById("menuBtn").focus()');
    await waitPage('IME transient view discarded', '!visualSurface.composing');
    await assertExact('IME cannot commit or Save', expected);
    assert.ok(!(await page(`document.querySelector(${q(input)}).textContent`)).includes('\u4eee'));
  } finally { debuggerApi.detach(); }
  await save(expected);
  await screenshot('visual.png');
  console.log('PASS visual and Advanced edits persisted by the same native Save');

  const markerFile = path.join(evidence, 'markers.md');
  const markerSource = '# Long numbers\n\n999999998. First number\n999999999. Next number\n';
  fs.writeFileSync(markerFile, markerSource);
  await open(markerFile, 'Long numbers');
  const measureMarker = () => page(`(() => {
    const root = document.querySelector(${q(input)});
    const list = root.querySelector('ol');
    const item = list?.lastElementChild;
    const text = item && document.createTreeWalker(item, NodeFilter.SHOW_TEXT).nextNode();
    if (list?.start !== 999999998 || text?.textContent !== 'Next number')
      throw new Error('Expected the supported long ordered marker in the shared viewer');
    const range = document.createRange();
    range.selectNodeContents(text);
    const before = range.getBoundingClientRect().left;
    item.style.listStylePosition = 'inside';
    try {
      return { space: before - root.getBoundingClientRect().left,
        marker: range.getBoundingClientRect().left - before };
    } finally {
      item.style.removeProperty('list-style-position');
    }
  })()`);
  const marker = await measureMarker();
  assert.ok(marker.marker > 0, 'switching the marker inside must move the text');
  await screenshot('markers.png');
  await click(action('done'));
  await waitPage('Reading after the long numbered list', '!isEditMode && !readingRenderCompletion');
  assert.deepEqual(await measureMarker(), marker);
  assert.deepEqual(fs.readFileSync(markerFile), Buffer.from(markerSource));
  console.log('PASS long ordered markers use the same numbering and geometry in Reading and Visual');
}

async function runErrorBanner() {
  const fixture = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  const file = fixture ? path.join(evidence, 'wysiwyg-stress.md') : filename;
  const source = fixture ? fs.readFileSync(fixture, 'utf8') : original;
  if (fixture) {
    assert.equal(createHash('sha256').update(source).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    fs.writeFileSync(file, source);
    for (const [asset, name] of [['logo.png', 'markaloo-logo.png'], ['app-icon.png', 'markaloo-icon.png'],
      ['file-icon.png', 'markaloo-file.png']]) {
      fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
    }
  }
  await open(file, fixture ? 'Markaloo Visual Stress Document' : 'Visual fixture');

  const banner = `${v} .wysiwyg-notice`;
  const message = 'Underline: No standard Markdown syntax. Use Advanced.';
  const announce = async () => {
    await selectText(`${input} p[contenteditable=true]`, 1);
    shortcut('U', 'control');
    await waitPage('the real Visual refusal names Underline and the next step',
      `document.querySelector(${q(`${banner} [role="status"]`)}).textContent === ${q(message)}`);
  };
  const measure = () => page(`(() => {
    const banner = document.querySelector(${q(banner)});
    const status = banner.querySelector('[role="status"]');
    const icon = banner.querySelector(':scope > svg');
    const dismiss = banner.querySelector('button');
    const style = getComputedStyle(banner), textStyle = getComputedStyle(status);
    const context = document.createElement('canvas').getContext('2d');
    const rgba = color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const luminance = ([r, g, b]) => [r, g, b].map(byte => byte / 255)
      .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
      .reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
    const contrast = (a, b) => {
      const x = luminance(a), y = luminance(b);
      return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
    };
    const fill = rgba(style.backgroundColor), border = rgba(style.borderTopColor);
    const header = rgba(getComputedStyle(banner.parentElement).backgroundColor);
    const box = banner.getBoundingClientRect(), textBox = status.getBoundingClientRect();
    const closeBox = dismiss.getBoundingClientRect(), iconBox = icon?.getBoundingClientRect();
    const words = document.createRange();
    words.selectNodeContents(status);
    return {
      fill, borderWidth: parseFloat(style.borderTopWidth),
      contrast: [contrast(rgba(textStyle.color), fill), contrast(border, fill), contrast(border, header)],
      icon: !!icon?.checkVisibility() && icon.getAttribute('aria-hidden') === 'true' &&
        !!icon.querySelector('path[d]') && getComputedStyle(icon).stroke === textStyle.color &&
        iconBox.width >= 16 && iconBox.right <= textBox.left + 1,
      oneLiveRegion: banner.querySelectorAll('[role="status"], [role="alert"], [aria-live]').length === 1,
      fits: dismiss.checkVisibility() && closeBox.width >= 28 && closeBox.height >= 28 &&
        textBox.right <= closeBox.left + 1 && closeBox.right <= box.right &&
        status.scrollWidth <= status.clientWidth && banner.scrollWidth <= banner.clientWidth &&
        box.left >= 0 && box.right <= innerWidth,
      lines: words.getClientRects().length,
      empty: !status.textContent && !icon?.checkVisibility() && !dismiss.checkVisibility() && box.height === 0,
    };
  })()`);
  const results = [];
  function check(label, passed, details = '') {
    results.push(passed);
    console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${!passed && details ? `  -> ${details}` : ''}`);
  }
  await waitPage('installed theme controls', "!!document.querySelector('.custom-scheme-option[data-scheme=abyss]')");
  for (const [mode, scheme] of [['light', ''], ['dark', ''], ['light', 'clarity'], ['light', 'parchment'],
    ['dark', 'abyss'], ['dark', 'ember']]) {
    const label = scheme || mode;
    const option = scheme ? `.custom-scheme-option[data-scheme=${scheme}]` : `.custom-theme-option[data-mode=${mode}]`;
    await page(`document.querySelector(${q(option)}).click()`);
    await waitPage(`body applies ${label}`,
      `document.body.classList.contains('dark-mode') === ${mode === 'dark'} &&
        (document.body.dataset.theme || '') === ${q(scheme)}`);
    const empty = await measure();
    await announce();
    const visible = await measure();
    const [r, g, b, alpha] = visible.fill;
    const [text, innerBorder, outerBorder] = visible.contrast;
    const palette = alpha === 255 && r - g >= 20 && r > b && text >= 4.5 && innerBorder >= 3 && outerBorder >= 3 &&
      visible.borderWidth >= 1;
    check(`Visual error palette in ${label}`, palette, JSON.stringify(visible));
    check(`Visual error icon in ${label}`, visible.icon && visible.oneLiveRegion, JSON.stringify(visible));
    check(`Visual error fits at regular width in ${label}`, visible.fits && visible.lines === 1);
    if (!scheme && palette && visible.icon) await screenshot(`visual-error-${mode}.png`);
    await click(`${banner} button[aria-label="Dismiss Visual edit warning"]`);
    const dismissed = await measure();
    check(`Visual empty notice stays unstyled in ${label}`, empty.empty && empty.fill[3] === 0 && empty.borderWidth === 0 &&
      dismissed.empty && dismissed.fill[3] === 0 && dismissed.borderWidth === 0);
  }

  win.setContentSize(360, 720);
  await waitPage('owned narrow viewport', 'innerWidth <= 360');
  await announce();
  const narrow = await measure();
  check('Visual error wraps without clipping the dismiss button at narrow width', narrow.fits && narrow.lines > 1,
    JSON.stringify(narrow));
  if (narrow.fits && narrow.lines > 1 && narrow.icon) await screenshot('visual-error-narrow-ember.png');
  await assertExact('Visual error styling and dismissal preserve the exact Markdown', source);
  return tableCheckResult(...results);
}

async function runWarningDismissal() {
  const file = path.join(evidence, 'warning.md');
  const other = path.join(evidence, 'other-warning-owner.md');
  const source = '# Warning fixture\n\nPlain editable words.\n\n| Header |\n| --- |\n| Body |\n';
  const alternate = '# Other warning owner\n\nAn untouched paragraph.\n';
  fs.writeFileSync(file, source);
  fs.writeFileSync(other, alternate);
  await open(file, 'Warning fixture');
  const prose = '#viewer p[contenteditable=true]';
  const status = `${v} [role="status"]`;
  const dismiss = `${v} button[aria-label="Dismiss Visual edit warning"]`;
  const message = 'Underline: No standard Markdown syntax. Use Advanced.';
  const warn = async () => {
    await selectText(prose, 1, 1, { preventScroll: true });
    shortcut('U', 'control');
    await waitPage('the real warning was announced', `document.querySelector(${q(status)}).textContent === ${q(message)}`);
  };
  await warn();
  await assertExact('a refused Visual edit leaves source unchanged', source);
  shortcut('Z', 'control');
  await frame();
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), message,
    'a no-op Undo does not dismiss the warning');
  console.log('PASS  a no-op Undo keeps the Visual warning');
  const visible = await page(`!!document.querySelector(${q(dismiss)})?.checkVisibility()`);
  let dismissed = false;
  if (visible) {
    await screenshot('visual-warning-dismiss-control.png');
    await pointer(dismiss);
    dismissed = await page(`!document.querySelector(${q(dismiss)}).checkVisibility() &&
      !document.querySelector(${q(status)}).textContent && document.activeElement.matches(${q(prose)}) &&
      getSelection().focusOffset === 1`);
    await warn();
    await page(`document.querySelector(${q(dismiss)}).focus()`);
    const keyboardSetup = await page(`({ active: document.activeElement.outerHTML.slice(0, 180),
      caret: getSelection().focusOffset, text: getSelection().focusNode?.textContent.slice(0, 70) })`);
    shortcut('Space');
    await frame();
    const keyboard = await page(`({ visible: document.querySelector(${q(dismiss)}).checkVisibility(),
      status: document.querySelector(${q(status)}).textContent, focused: document.activeElement.matches(${q(prose)}),
      active: document.activeElement.outerHTML.slice(0, 180), caret: getSelection().focusOffset })`);
    const dismissedByKey = !keyboard.visible && !keyboard.status && keyboard.focused && keyboard.caret === 1;
    if (!dismissedByKey) console.error('Keyboard warning dismissal:', keyboardSetup, keyboard);
    dismissed &&= dismissedByKey;
    await selectText(prose, 0);
    shortcut('Enter');
    await waitPage('Enter at the start of prose opens a real paragraph gap', 'document.activeElement.matches(".wysiwyg-gap")');
    shortcut('U', 'control');
    await waitPage('a refusal in the paragraph gap is announced', `document.querySelector(${q(status)}).textContent === ${q(message)}`);
    await page(`window.warningGap = document.activeElement; document.querySelector(${q(dismiss)}).focus()`);
    shortcut('Space');
    await waitPage('keyboard dismissal returns to the same mounted gap', `window.warningGap === document.activeElement &&
      getSelection().focusNode === window.warningGap && !document.querySelector(${q(status)}).textContent`);
    await win.webContents.insertText('New paragraph');
    await assertExact('typing after gap dismissal lands in the intended paragraph', source.replace('Plain', 'New paragraph\n\nPlain'));
    await click(action('undo'));
    await assertExact('Undo restores the warning fixture from the new paragraph', source);
  }
  const name = 'the Visual warning can be dismissed without moving the caret';
  console.log(dismissed ? `PASS  ${name}` : `FAIL  ${name}`);
  await warn();
  await win.webContents.insertText('X');
  await assertExact('a successful Visual edit clears the warning', source.replace('Plain', 'PXlain'));
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), '');
  await warn();
  shortcut('Z', 'control');
  await assertExact('a successful Undo clears the warning', source);
  await waitPage('Undo retired the warning from the old text', `document.querySelector(${q(status)}).textContent === ''`);
  await warn();
  await openRenderedContext('Table', 1);
  await waitPage('the existing table grid opens', "tableCellDialog.open && tableCellGrid.querySelectorAll('[contenteditable=true]').length === 2");
  await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
  await win.webContents.insertText('Changed');
  await click('#tableCellUpdate');
  await assertExact('a contextual Table update clears the warning', source.replace('| Body |', '| Changed |'));
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), '');
  await click(action('undo'));
  await assertExact('Undo restores the warning fixture before switching owners', source);
  await warn();
  await open(other, 'Other warning owner');
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), '');
  await assertExact('changing the owner retires the warning without editing either document', alternate);
  assert.deepEqual(fs.readFileSync(file), Buffer.from(source));
  assert.deepEqual(fs.readFileSync(other), Buffer.from(alternate));
  console.log(`=== ${dismissed ? '1 passed, 0 failed' : '0 passed, 1 failed'} ===`);
  return dismissed ? 0 : 1;
}

function tableCheckResult(...results) {
  const failed = results.filter(result => !result).length;
  console.log(`=== ${results.length - failed} passed, ${failed} failed ===`);
  return failed ? 1 : 0;
}

async function runTablePopupLayout() {
  const expected = ['tableCellInsertAbove', 'tableCellInsertBelow', 'tableCellRemoveAdded',
    'tableCellInsertLeft', 'tableCellInsertRight', 'tableCellDeleteColumn', 'tableCellNumberColumn',
    'tableCellMoveUp', 'tableCellMoveDown', 'tableCellMoveLeft', 'tableCellMoveRight',
    'bold', 'italic', 'code', 'bullet', 'number'];
  const rows = [];
  const display = screen.getDisplayMatching(win.getBounds());
  const narrowHeight = Math.min(800, display.workAreaSize.height - 64);
  assert.equal(win.webContents.getZoomFactor(), 1);
  const atSize = (width, height) => `innerWidth === ${width} && innerHeight === ${height} && devicePixelRatio === ${display.scaleFactor}`;
  win.setFullScreen(true);
  await waitPage('full desktop viewport', atSize(display.size.width, display.size.height));
  await open(filename, 'Visual fixture');
  await openRenderedContext('Table', 1);
  await waitPage('owned visual table grid', 'tableCellDialog.open && tableCellSession?.ready && tableCellSession.selection.visual');
  for (const [size, width, height] of [['desktop', display.size.width, display.size.height],
    ['minimum', 784, narrowHeight], ['overflow', 700, narrowHeight], ['overflow', 400, narrowHeight]]) {
    if (size === 'minimum') {
      win.setFullScreen(false);
      await wait('window exits fullscreen', () => !win.isFullScreen());
    }
    if (size !== 'desktop') win.setContentSize(width, height);
    await waitPage('exact viewport at 100%', atSize(width, height));
    const narrow = size === 'overflow';
    for (const theme of narrow ? ['dark'] : ['light', 'dark']) {
      await page(`(() => {
        document.body.removeAttribute('data-theme');
        document.body.classList.toggle('dark-mode', ${theme === 'dark'});
      })()`);
      await frame();
      await waitPage('table dialog theme transitions finish',
        `tableCellDialog.getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')`);
      const layout = await page(`(() => {
        const dialog = tableCellDialog, toolbar = dialog.querySelector('.table-cell-toolbar');
        const box = node => node.getBoundingClientRect().toJSON();
        const inside = (a, b) => a.width > 0 && a.height > 0 &&
          a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
        const hit = node => {
          const r = box(node);
          return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        };
        const buttons = [...dialog.querySelectorAll('#tableCellRowActions button, #tableCellMoveActions button, #tableCellFormatActions button')];
        toolbar.scrollLeft = 0;
        const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
        const surface = box(dialog), strip = box(toolbar);
        const boxes = buttons.map(box);
        const captions = ['tableCellMoveActions', 'tableCellFormatActions'].map(id =>
          document.getElementById(id).querySelector('span'));
        const firstHit = hit(buttons[0]);
        const allFit = [...buttons, ...captions].every(node => inside(box(node), strip) && hit(node));
        toolbar.scrollLeft = toolbar.scrollWidth;
        const lastHit = hit(buttons.at(-1)), scroll = toolbar.scrollLeft;
        toolbar.scrollLeft = 0;
        return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
          theme: document.body.classList.contains('dark-mode') ? 'dark' : 'light',
          ids: buttons.map(button => button.id || button.dataset.tableCellFormat),
          dialogWidth: surface.width, minWidth: getComputedStyle(dialog).minWidth,
          toolbarHeight: strip.height, controlRows: new Set(boxes.map(r => r.y)).size,
          captionAligned: captions.every(node => {
            const r = box(node);
            return Math.abs(r.y + r.height / 2 - (boxes[0].y + boxes[0].height / 2)) <= 1;
          }),
          ordered: boxes.every((r, i) => !i || r.left >= boxes[i - 1].right),
          allFit, firstHit, lastHit, scroll, overflow: toolbar.scrollWidth - toolbar.clientWidth,
          chromeFits: inside(surface, viewport) && dialog.scrollWidth === dialog.clientWidth &&
            [tableCellClose, tableCellGrid, tableCellScope, tableCellHelp, tableCellUpdate, tableCellCancel]
              .every(node => inside(box(node), surface)) &&
            [tableCellClose, tableCellUpdate, tableCellCancel].every(hit) };
      })()`);
      rows.push(layout);
      fs.writeFileSync(path.join(evidence, 'table-popup-layout.json'), JSON.stringify(rows, null, 2));
      assert.deepEqual(layout.ids, expected);
      assert.equal(layout.theme, theme);
      assert.equal(layout.controlRows, 1, JSON.stringify(layout));
      assert.ok(layout.captionAligned && layout.ordered && layout.chromeFits, JSON.stringify(layout));
      if (narrow) {
        assert.ok(layout.overflow > 0 && layout.scroll > 0 && layout.firstHit && layout.lastHit, JSON.stringify(layout));
      } else {
        assert.ok(layout.allFit && layout.overflow === 0, JSON.stringify(layout));
        if (size === 'minimum') assert.equal(layout.dialogWidth, 752, JSON.stringify(layout));
        await screenshot(`table-popup-${width}-${theme}.png`);
      }
    }
  }
  await click('#tableCellCancel');
  await assertExact('Cancel leaves the exact source unchanged after layout checks', original);
}

async function runTablePopupFormatting() {
  const file = path.join(evidence, 'table-popup-formatting.md');
  const source = '\uFEFF# Cell formatting\r\n\r\n| A | B | C |\r\n| --- | --- | --- |\r\n| Before selected after | Use code here | Keep<!-- retain --> \\| this |\r\n';
  const cell = '#tableCellGrid tbody [contenteditable=true]';
  const format = command => `[data-table-cell-format="${command}"]`;
  const openTable = async () => {
    await openRenderedContext('Table', 1);
    await waitPage('the owned Table draft is open', `tableCellDialog.open && tableCellSession?.selection.visual &&
      tableCellSession.selection.isCurrent() && tableCellSession.exact === window.CustomTabs.snapshotExactEditorContent()`);
  };
  fs.writeFileSync(file, source);
  await open(file, 'Cell formatting');
  await openTable();
  await assertExact('opening the owned Table draft does not change exact source', source);
  await selectText(cell, 7, 15);
  const controls = await page(`document.querySelector('#tableCellFormatActions').checkVisibility() &&
    document.querySelectorAll('#tableCellFormatActions [data-table-cell-format]:enabled').length === 5 &&
    document.querySelector('#tableCellRowActions').checkVisibility()`);
  const groups = 'Visual Table offers a separate cell formatting toolbar';
  console.log(controls ? `PASS  ${groups}` : `FAIL  ${groups}`);
  if (!controls) {
    console.log('NOT RUN  cell actions require the formatting toolbar');
    return [false];
  }
  await pointer(format('bold'));
  await waitPage('partial selection becomes bold without changing surrounding text', `document.querySelector(${q(cell)}).textContent ===
    'Before selected after' && document.querySelector(${q(`${cell} strong`)})?.textContent === 'selected' &&
    getSelection().toString() === 'selected' && document.activeElement.matches(${q(cell)})`);
  await page(`(() => {
    const root = document.querySelector(${q(cell)});
    const textAt = (element, offset) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node; (node = walker.nextNode()); offset -= node.length) {
        if (offset < node.length) return [node, offset];
      }
      throw new Error('Missing popup range endpoint');
    };
    getSelection().setBaseAndExtent(...textAt(root, 5), ...textAt(root.querySelector('strong'), 3));
  })()`);
  await frame();
  const popupBefore = await page(`tableCellInputs.get(document.querySelector(${q(cell)})).engine.readSource()`);
  assert.equal(popupBefore, 'Before **selected** after');
  assert.equal(await page(`getSelection().toString() === 'e sel' &&
    !document.querySelector(${q(format('code'))}).disabled`), true, 'Code receives a range crossing a Bold boundary');
  await pointer(format('code'));
  const wrapped = await page(`tableCellDialog.open &&
    tableCellInputs.get(document.querySelector(${q(cell)})).engine.readSource() === ${q(popupBefore)} &&
    tableCellError.textContent === 'Code: This selection uses incompatible formatting. Select plain text within one editable cell.'`);
  console.log(`${wrapped ? 'PASS' : 'FAIL'}  popup Code names an incompatible wrapping without editing the draft`);
  if (wrapped) await screenshot('visual-table-popup-wrapped-refusal.png');
  await selectText(cell, 4, 8, { index: 1 });
  await pointer(format('code'));
  const codeResult = await page(`({
    error: tableCellError.textContent,
    code: document.querySelector(${q(`${cell} code`)})?.textContent,
    selected: getSelection().toString()
  })`);
  assert.deepEqual(codeResult, { error: '', code: 'code', selected: 'code' }, 'the selected text becomes inline code');
  await selectText(cell, 6);
  shortcut('Enter', 'shift');
  await frame();
  const popupBreak = await page(`!!document.querySelector(${q(`${cell} br`)}) && document.activeElement.matches(${q(cell)})`);
  const breakName = 'Table draft Shift+Enter inserts a break inside the same cell';
  console.log(popupBreak ? `PASS  ${breakName}` : `FAIL  ${breakName}`);
  const boundaries = [];
  if (popupBreak) {
    await selectText(cell, 0, 6);
    await pointer(format('italic'));
    await waitPage('formatting still works before the break', `document.querySelector(${q(`${cell} em`)})?.textContent ===
      'Before' && !!document.querySelector(${q(`${cell} br`)})`);
    const selectionBounded = await page(`!getSelection().getRangeAt(0).cloneContents().querySelector('br')`);
    boundaries.push(selectionBounded);
    console.log(`${selectionBounded ? 'PASS' : 'FAIL'}  restored selection ends before the line break`);
    await page(`(() => {
      const root = document.querySelectorAll(${q(cell)})[2];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const start = walker.nextNode();
      let tail = start;
      for (let node; (node = walker.nextNode());) tail = node;
      if (start === tail || !root.querySelector('[data-markaloo-cell-part]:empty')) throw new Error('Unproved comment range');
      root.focus();
      getSelection().setBaseAndExtent(start, 1, tail, 1);
    })()`);
    await frame();
    shortcut('Enter', 'shift');
    await frame();
    const protectedComment = await page(`!!tableCellError.textContent &&
      document.querySelectorAll(${q(cell)})[2].textContent === 'Keep | this' &&
      !document.querySelectorAll(${q(cell)})[2].querySelector('br')`);
    boundaries.push(protectedComment);
    console.log(`${protectedComment ? 'PASS' : 'FAIL'}  Shift+Enter refuses a selection that crosses a hidden comment`);
    if (protectedComment) {
      await selectText(cell, 0, 0, { index: 2 });
      await win.webContents.insertText('New ');
      await page(`(() => {
        const root = document.querySelectorAll(${q(cell)})[2];
        const text = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let tail;
        for (let node; (node = text.nextNode());) if (node.data.includes('this')) tail = node;
        if (!tail) throw new Error('Unproved text after comment');
        const start = tail.data.indexOf('this');
        getSelection().setBaseAndExtent(tail, start, tail, start + 4);
      })()`);
      await frame();
      await pointer(format('bold'));
      await frame();
      const afterComment = await page(`document.querySelectorAll(${q(cell)})[2].querySelector('strong')?.textContent === 'this'`);
      boundaries.push(afterComment);
      console.log(`${afterComment ? 'PASS' : 'FAIL'}  typing before a comment keeps formatting after it available`);
    } else console.log('NOT RUN  formatting after a preserved comment requires the comment guard');
  } else console.log('NOT RUN  the hidden comment guard requires the popup Shift+Enter route');
  await assertExact('cell formatting and line breaks stay local to the Table draft', source);
  await screenshot('visual-table-popup-formatting.png');
  await pointer('#tableCellCancel');
  await waitPage('Cancel closes the Table draft', '!tableCellDialog.open');
  await assertExact('Cancel leaves the underlying exact source unchanged', source);

  await openTable();
  await selectText(cell, 7, 15);
  await pointer(format('italic'));
  await waitPage('the italic control formats only the selected cell text', `document.querySelector(${q(`${cell} em`)})?.textContent === 'selected'`);
  await selectText(cell, 0, 0, { index: 1 });
  for (const char of '*word* `code` ') await win.webContents.insertText(char);
  const literal = await page(`(() => {
    const input = document.querySelectorAll(${q(cell)})[1];
    return input.textContent === '*word* \`code\` Use code here' && !input.querySelector('code,em,strong');
  })()`);
  const literalName = 'Markdown delimiters typed in Visual Table stay literal';
  console.log(literal ? `PASS  ${literalName}` : `FAIL  ${literalName}`);
  await pointer('#tableCellCancel');
  await waitPage('the typed-literal control closes without applying changes', '!tableCellDialog.open');

  await openTable();
  await selectText(cell, 7, 15);
  await pointer(format('bullet'));
  await waitPage('partial selection becomes the first bulleted item', `document.querySelector(${q(`${cell} ul li`)})?.textContent === 'selected'`);
  await selectText(`${cell} li`, 8);
  shortcut('Enter');
  await waitPage('Enter creates an empty second list item', `document.querySelectorAll(${q(`${cell} ul li`)}).length === 2`);
  await win.webContents.insertText('another');
  await waitPage('typing remains inside the new list item', `document.querySelectorAll(${q(`${cell} ul li`)}).item(1)?.textContent === 'another'`);
  await selectText(`${cell} ul li:last-child`, 3);
  shortcut('Enter');
  await waitPage('Enter inside a plain item splits it and retains the tail', `JSON.stringify(
    [...document.querySelectorAll(${q(`${cell} ul li`)} )].map(li => li.textContent)) ===
    '["selected","ano","ther"]' && document.querySelector(${q(`${cell} ul li:last-child`)}).contains(getSelection().focusNode)`);
  await selectText(cell, 4, 8, { index: 1 });
  await pointer(format('number'));
  await waitPage('the numbered-list control creates an ordered list', `document.querySelector(${q(`${cell} ol li`)})?.textContent === 'code'`);
  await pointer('#tableCellUpdate');
  await waitPage('Update closes the Table draft', '!tableCellDialog.open');
  const expected = source.replace('Before selected after', 'Before <ul><li>selected</li><li>ano</li><li>ther</li></ul> after')
    .replace('Use code here', 'Use <ol><li>code</li></ol> here');
  await assertExact('Update changes only the chosen cell and retains BOM, CRLF and the escaped sibling', expected);
  await click(action('undo'));
  await assertExact('one document Undo reverses the Table draft', source);
  await click(action('redo'));
  await assertExact('document Redo restores the exact table bytes', expected);
  await save(expected, file);
  return [controls, popupBreak, literal, wrapped, ...boundaries];
}

async function runTablePopupCodeStyle() {
  const file = path.join(evidence, 'table-popup-code-style.md');
  const source = '# Inline code comparison\n\nMain view: check `status_ok` now.\n\n' +
    '| Selected cell | Unselected cell |\n| --- | --- |\n' +
    '| Check status_ok now | Check `status_ok` now <code class="language-js">42</code> |\n';
  const cell = '#tableCellGrid tbody [contenteditable="true"]';
  const snapshot = () => page(`(() => {
    const properties = ['display', 'fontFamily', 'fontSize', 'lineHeight', 'color', 'backgroundColor',
      'padding', 'borderRadius', 'borderWidth', 'borderStyle'];
    const read = node => {
      const style = getComputedStyle(node);
      return Object.fromEntries(properties.map(prop => [prop, style[prop]]));
    };
    const main = document.querySelector('#viewer p code');
    const grid = document.getElementById('tableCellGrid');
    const table = grid.querySelector('table');
    const palette = root => {
      const code = root.querySelector('code.language-js');
      if (code?.textContent !== '42') throw new Error('Unproved language-tagged code');
      const { color, backgroundColor } = getComputedStyle(code);
      return [color, backgroundColor];
    };
    const width = node => node.getBoundingClientRect().width;
    const height = node => node.getBoundingClientRect().height;
    return {
      main: read(main),
      syntax: [palette(document.getElementById('viewer')), palette(grid)],
      syntaxFont: getComputedStyle(grid.querySelector('code.language-js')).fontFamily,
      defaultCodeFont: getComputedStyle(document.querySelector('[data-table-cell-format="code"] code')).fontFamily,
      size: [width(table), height(table)],
      cells: [...grid.querySelectorAll(${q(cell)})].map(node => {
        const code = node.querySelector('code');
        const owner = node.closest('td');
        const style = getComputedStyle(owner);
        const box = node.getBoundingClientRect(), viewport = grid.getBoundingClientRect();
        return {
          text: code?.textContent ?? null, code: code ? read(code) : null,
          visible: code ? [...code.getClientRects()].some(rect => rect.width > 0) &&
            [...code.getClientRects()].every(rect =>
              rect.left >= Math.max(box.left, viewport.left) && rect.right <= Math.min(box.right, viewport.right) &&
              rect.top >= Math.max(box.top, viewport.top) && rect.bottom <= Math.min(box.bottom, viewport.bottom)) : false,
          width: width(owner), selected: owner.classList.contains('table-cell-selected'),
          focused: node === document.activeElement, outline: style.outline,
          editorOutline: getComputedStyle(node).outline, cellBg: style.backgroundColor,
          editorBg: getComputedStyle(node).backgroundColor,
        };
      }),
    };
  })()`);
  const contrast = (fg, bg) => {
    const luminance = color => {
      const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color)?.slice(1);
      return channels?.map(byte => Number(byte) / 255)
        .map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
        .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0) ?? NaN;
    };
    const [a, b] = [luminance(fg), luminance(bg)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  fs.writeFileSync(file, source);
  await open(file, 'Inline code comparison');
  const results = [];
  for (const mode of ['light', 'dark']) {
    await page(`document.querySelector('.custom-theme-option[data-mode=${mode}]').click()`);
    await waitPage(`${mode} default theme is active`, `!document.body.dataset.theme &&
      document.body.classList.contains('dark-mode') === ${mode === 'dark'}`);
    await waitPage('the main view renders the comparison code', `document.querySelector('#viewer p code')?.textContent === 'status_ok'`);
    await page('document.fonts.ready.then(() => true)');
    await screenshot(`inline-code-main-${mode}.png`);
    await openRenderedContext('Table', 1);
    await waitPage('the comparison has an owned table draft', `tableCellDialog.open &&
      tableCellSession?.selection.visual && tableCellSession.selection.isCurrent() &&
      document.querySelectorAll(${q(cell)}).length === 2`);
    await pointer(cell);
    await selectText(cell, 6, 15);
    const before = await snapshot();
    assert.deepEqual(before.cells.map(({ text, selected, focused }) => ({ text, selected, focused })), [
      { text: null, selected: true, focused: true }, { text: 'status_ok', selected: false, focused: false },
    ], 'the selection is in a plain editable cell next to an authored code span');
    assert.equal(before.cells[0].outline.includes('solid 2px'), true, 'the selected-cell outline is live');
    assert.equal(await page('getSelection().toString()'), 'status_ok');

    await pointer('[data-table-cell-format="code"]');
    await waitPage('Code formats just the chosen text', `document.querySelector(${q(`${cell} code`)})?.textContent ===
      'status_ok' && document.querySelector(${q(cell)}).textContent === 'Check status_ok now'`);
    await selectText(cell, 5); // Keep the cell selected, but show the pill without a text-selection overlay.
    const after = await snapshot();
    const ratio = contrast(after.main.color, after.main.backgroundColor);
    const matches = ratio >= 4.5 && after.cells.every(({ code }) => code &&
      Object.keys(after.main).every(prop => code[prop] === after.main[prop]));
    const syntax = after.syntax[0].every((value, i) => value === after.syntax[1][i]) &&
      (mode === 'dark' || after.syntax[0][0] !== after.main.color) &&
      after.syntaxFont === after.defaultCodeFont && after.syntaxFont !== after.main.fontFamily;
    const geometry = after.size.every((value, i) => Math.abs(value - before.size[i]) <= 1) &&
      after.cells.every(({ text, code, visible, width, ...state }, i) => {
        const { text: oldText, code: oldCode, visible: oldVisible, width: oldWidth, ...oldState } = before.cells[i];
        return text === 'status_ok' && visible && Math.abs(width - oldWidth) <= 12 &&
          Object.keys(state).every(prop => state[prop] === oldState[prop]);
      });
    console.log(`${matches ? 'PASS' : 'FAIL'}  ${mode} editable table inline code matches the main view`);
    console.log(`${geometry ? 'PASS' : 'FAIL'}  ${mode} inline code preserves table geometry and cell focus`);
    console.log(`${syntax ? 'PASS' : 'FAIL'}  ${mode} language-tagged table code keeps its syntax palette and font`);
    console.log(JSON.stringify({ mode, contrast: ratio, themeStyle: after.main,
      ...(matches && geometry && syntax ? {} : { before, after }) }));
    results.push(matches, geometry, syntax);
    await screenshot(`inline-code-popup-${mode}.png`);
    await pointer('#tableCellCancel');
    await waitPage('Cancel closes the inline-code comparison', '!tableCellDialog.open');
    await assertExact('Cancel leaves the inline-code style fixture unchanged', source);
  }
  return results;
}

async function runTablePopupFullCode(canonicalPath) {
  const file = path.join(evidence, 'popup-full-cell-code.md');
  const heading = canonicalPath ? 'Markaloo Visual Stress Document' : 'Popup full cell code';
  const value = canonicalPath ? 'Duplicate row 001, field 01, review state pending' : 'Use code here';
  const source = canonicalPath ? fs.readFileSync(canonicalPath, 'utf8') :
    `\uFEFF# ${heading}\r\n\r\n| A | B | C |\r\n| --- | --- | --- |\r\n` +
    `| ${value} | **Keep \\| this** | &#96;&#96;&#96;text<br>protected |\r\n`;
  if (canonicalPath) {
    assert.equal(createHash('sha256').update(source).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const asset of ['markaloo-logo.png', 'markaloo-icon.png', 'markaloo-file.png']) {
      fs.copyFileSync(path.join(path.dirname(canonicalPath), asset), path.join(evidence, asset));
    }
    win.setContentSize(1320, 780);
    await waitPage('desktop popup proof viewport', 'innerWidth === 1320 && innerHeight === 780');
  }
  fs.writeFileSync(file, source);
  const base = '#tableCellGrid tbody [data-table-cell]';
  const cell = `#tableCellGrid tbody tr:first-child td:first-of-type [data-table-cell]`;
  const first = `document.querySelector(${q(cell)})`;
  const code = '[data-table-cell-format="code"]';
  const button = `document.querySelector(${q(code)})`;
  const openTable = async () => {
    await openRenderedContext('Table', 1);
    await waitPage('editable Visual table draft is owned', `tableCellDialog.open && tableCellSession?.ready &&
      tableCellSession.selection.visual && tableCellSession.selection.isCurrent()`);
  };
  const state = () => page(`(() => {
    const root = ${first}, selection = getSelection(), range = selection.getRangeAt(0);
    return { selected: range.toString(), inCell: root.contains(range.commonAncestorContainer),
      backward: !range.collapsed && selection.anchorNode === range.endContainer &&
        selection.anchorOffset === range.endOffset,
      focused: document.activeElement === root, disabled: ${button}.disabled,
      code: root.querySelector('code')?.textContent ?? null, fenced: !!root.querySelector('pre'),
      source: tableCellInputs.get(root).engine.readSource(), error: tableCellError.textContent };
  })()`);
  const refuse = async (name, selection, text, message) => {
    await page(selection);
    await frame();
    assert.equal(await page('getSelection().getRangeAt(0).toString().trim()'), text, name);
    assert.equal(await page(`${button}.disabled`), true, name);
    assert.deepEqual(await page(`[${button}.title, ${button}.ariaDescription]`), [message, message], name);
    await pointer(code);
    assert.equal((await state()).source, value, name);
    console.log(`PASS ${name}`);
  };
  await open(file, heading);
  await openTable();
  const partial = canonicalPath ? 'review' : 'code';
  const mod = process.platform === 'darwin' ? 'meta' : 'ctrl';
  const results = [];
  await selectText(cell, value.indexOf(partial), value.indexOf(partial) + partial.length);
  assert.equal((await state()).selected, partial);
  await pointer(code);
  let observed = await state();
  assert.equal(observed.code, partial);
  assert.equal(observed.source, value.replace(partial, '`' + partial + '`'));
  assert.equal(observed.selected, partial);
  console.log('PASS popup Code applies to a partial cell selection');
  shortcut('Z', mod);
  await waitPage('native popup Undo restores plain text', `!${first}.querySelector('code')`);
  assert.equal((await state()).source, value);

  if (!canonicalPath) {
    await refuse('popup Code refuses an empty selection', `getSelection().collapse(${first}.firstChild, 0)`, '',
      'Code: Select text within the cell to apply formatting.');
    await refuse('popup Code refuses a cross-cell selection', `(() => {
      ${first}.blur();
      const row = ${first}.closest('tr');
      getSelection().setBaseAndExtent(row, 1, row, 3);
      const range = getSelection().getRangeAt(0);
      if (range.commonAncestorContainer !== row || range.startOffset !== 1 || range.endOffset !== 3) {
        throw new Error('Unproved cross-cell selection');
      }
    })()`, value + 'Keep | this', 'Code: The selection cannot cross cell boundaries. Select text within one editable cell.');
    await refuse('popup Code refuses a structural row label',
      `getSelection().selectAllChildren(${first}.closest('tr').firstElementChild)`, 'Row 1',
      'Code: This content is not editable here. Select text in an editable cell.');
    await page(`(() => {
      const root = document.querySelectorAll(${q(base)})[1];
      root.focus();
      getSelection().selectAllChildren(root);
    })()`);
    await frame();
    assert.equal(await page(`getSelection().toString() === 'Keep | this' && !${button}.disabled &&
      getSelection().getRangeAt(0).commonAncestorContainer === document.querySelectorAll(${q(base)})[1]`), true);
    await pointer(code);
    const richName = 'popup Code applies to the full text inside an inline mark';
    const rich = await page(`(() => {
      const root = document.querySelectorAll(${q(base)})[1];
      return { code: root.querySelector('strong code')?.textContent ?? null,
        source: tableCellInputs.get(root).engine.readSource(), selected: getSelection().toString() };
    })()`);
    const richPass = rich.code === 'Keep | this';
    assert.deepEqual(rich, { code: richPass ? 'Keep | this' : null,
      source: richPass ? '**`Keep \\| this`**' : '**Keep \\| this**', selected: 'Keep | this' });
    results.push(richPass);
    console.log(`${richPass ? 'PASS' : 'FAIL'} ${richName}`);
    await page(`(() => {
      const root = document.querySelectorAll(${q(base)})[2];
      root.focus();
      getSelection().selectAllChildren(root);
    })()`);
    await frame();
    const invalid = await page(`(() => {
      const root = document.querySelectorAll(${q(base)})[2];
      return { value: getSelection().toString(), br: !!root.querySelector('br'), disabled: ${button}.disabled,
        source: tableCellInputs.get(root).engine.readSource() };
    })()`);
    assert.deepEqual(invalid, { value: '```text\nprotected', br: true, disabled: false,
      source: '&#96;&#96;&#96;text<br>protected' });
    await pointer(code);
    assert.equal(await page(`(() => {
      const root = document.querySelectorAll(${q(base)})[2];
      return tableCellError.textContent === 'Code: This change cannot be represented safely here. Use Advanced to edit the Markdown.' &&
        !root.querySelector('code,pre') &&
        tableCellInputs.get(root).engine.readSource() === ${q(invalid.source)};
    })()`), true);
    console.log('PASS popup Code refuses a multiline triple-backtick projection');
    const fence = '```text\nprotected\n```';
    assert.equal(await page(`(() => {
      const root = document.querySelectorAll(${q(base)})[2];
      const transfer = new DataTransfer();
      transfer.setData('text/plain', ${q(fence)});
      root.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
      const literal = document.querySelector(${q(`${base}.table-cell-literal`)});
      literal.focus();
      literal.select();
      return literal.value === ${q(fence)} &&
        literal.selectionEnd - literal.selectionStart === literal.value.length;
    })()`), true);
    await frame();
    assert.equal(await page(`${button}.disabled`), true);
    const fencedMessage = 'Code: This is a fenced code cell. Edit the code directly in this cell.';
    assert.deepEqual(await page(`[${button}.title, ${button}.ariaDescription]`), [fencedMessage, fencedMessage]);
    await pointer(code);
    assert.equal(await page(`document.querySelector(${q(`${base}.table-cell-literal`)}).value`), fence);
    await assertExact('popup Code leaves the literal fenced cell unchanged', source);
    await pointer('#tableCellCancel');
    await openTable();
  }

  await pointer(cell);
  const [start, end] = await page(`(() => {
    const root = ${first}, text = document.createTreeWalker(root, NodeFilter.SHOW_TEXT).nextNode();
    if (text?.data !== ${q(value)} || root.textContent !== text.data) throw new Error('Unproved full-cell value');
    return [0, text.length].map(offset => {
      const caret = document.createRange();
      caret.setStart(text, offset);
      caret.collapse(true);
      const rect = caret.getBoundingClientRect();
      const point = { x: Math.round(rect.left), y: Math.round((rect.top + rect.bottom) / 2) };
      const hit = document.caretPositionFromPoint(point.x, point.y);
      if (hit?.offsetNode !== text || hit.offset !== offset) throw new Error('Unproved popup caret point');
      return point;
    });
  })()`);
  await drag(end, start);
  assert.deepEqual(await state(), { selected: value, inCell: true, backward: true, focused: true,
    disabled: false, code: null, fenced: false, source: value, error: '' });
  if (canonicalPath) await screenshot('popup-full-cell-selected.png');
  await pointer(code, { scroll: false });
  observed = await state();
  const wrapped = '`' + value + '`';
  const name = 'popup Code applies to the full editable cell selection';
  if (observed.source === value && observed.error) {
    assert.equal(observed.code, null);
    assert.equal(observed.selected, value);
    await assertExact('the refused popup action leaves the exact source untouched', source);
    console.log(`FAIL ${name}`);
    console.log(observed.error);
    console.log('NOT RUN  popup history and Update require successful full-cell Code');
    return [...results, false];
  }
  assert.deepEqual(observed, { selected: value, inCell: true, backward: true, focused: true,
    disabled: false, code: value, fenced: false, source: wrapped, error: '' });
  console.log(`PASS ${name}`);
  if (canonicalPath) await screenshot('popup-full-cell-inline-code.png');

  const checkHistory = async (key, modifiers, expectedCode, expectedSource) => {
    shortcut(key, ...modifiers);
    await waitPage(`native popup ${key} restores its snapshot`, `${expectedCode ? '' : '!'}${first}.querySelector('code')`);
    const { selected, inCell, focused, backward, source: actual } = await state();
    assert.deepEqual({ selected, inCell, focused, actual },
      { selected: value, inCell: true, focused: true, actual: expectedSource });
    return backward;
  };
  const undoDirection = await checkHistory('Z', [mod], false, value);
  const redoDirection = await checkHistory(process.platform === 'darwin' ? 'Z' : 'Y',
    process.platform === 'darwin' ? [mod, 'shift'] : [mod], true, wrapped);
  const retainsDirection = undoDirection && redoDirection;
  console.log(`${retainsDirection ? 'PASS' : 'FAIL'} popup native Undo and Redo retain the backward selection`);
  await assertExact('full-cell Code and native history stay local to the popup', source);
  const expected = source.replace(`| ${value} |`, `| ${wrapped} |`);
  assert.notEqual(expected, source);
  await pointer('#tableCellUpdate');
  await waitPage('Update closes the full-cell Code popup', '!tableCellDialog.open');
  await assertExact('Update changes only the proved cell bytes', expected);
  assert.deepEqual(fs.readFileSync(file), Buffer.from(source));
  await click(action('undo'));
  await assertExact('one document Undo reverses full-cell Code Update', source);
  await click(action('redo'));
  await assertExact('one document Redo restores full-cell Code Update', expected);
  await waitPage('the first table renders the exact inline Code value',
    `viewer.querySelector('table:first-of-type tbody td:first-child code')?.textContent === ${q(value)}`);
  await save(expected, file);
  return [...results, true, retainsDirection];
}

async function runFullCellCode(canonicalPath) {
  const file = path.join(evidence, 'full-cell-code.md');
  const heading = canonicalPath ? 'Markaloo Visual Stress Document' : 'Full cell code';
  const value = canonicalPath ? 'Duplicate row 001, field 01, review state pending' : 'Before selected after';
  const selected = canonicalPath ? 'review' : 'selected';
  if (canonicalPath) {
    const bytes = fs.readFileSync(canonicalPath);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    fs.writeFileSync(file, bytes);
    for (const asset of ['markaloo-logo.png', 'markaloo-icon.png', 'markaloo-file.png']) {
      fs.copyFileSync(path.join(path.dirname(canonicalPath), asset), path.join(evidence, asset));
    }
  } else {
    fs.writeFileSync(file, `\uFEFF# ${heading}\r\n\r\n| Name | Other |\r\n| --- | --- |\r\n| ${value} | Keep \\| this |\r\n` +
      '\r\n| Snippet |\r\n| --- |\r\n| ```text\r\nprotected\r\n``` |\r\n');
  }
  const source = fs.readFileSync(file, 'utf8');
  const replace = next => source.replace(`| ${value} |`, `| ${next} |`);
  await open(file, heading);
  const cell = '#viewer table:first-of-type tbody td:first-child';
  const code = action('code');
  const state = () => page(`(() => {
    const selection = getSelection(), range = selection.getRangeAt(0);
    const button = document.querySelector(${q(code)});
    return { selected: range.toString(), collapsed: range.collapsed, disabled: button.disabled,
      reason: button.title, inCell: document.querySelector(${q(cell)}).contains(range.commonAncestorContainer) };
  })()`);
  const ready = expected => waitPage('the exact draft owns the rendered fixture',
    `visualRendered?.source === ${q(expected)} && !readingRenderCompletion`);
  const checkFormat = async (label, selected, expected) => {
    await pointer(code, { scroll: false });
    if (await exact() !== expected) {
      const reason = await page(`document.querySelector(${q(`${v} [role="status"]`)}).textContent`);
      console.log(`FAIL ${label}${reason ? `  -> ${reason}` : ''}`);
      return false;
    }
    await ready(expected);
    const observed = await page(`({
      code: document.querySelector(${q(`${cell} code`)})?.textContent,
      selected: getSelection().toString(),
      inCell: getSelection().rangeCount > 0 &&
        document.querySelector(${q(cell)}).contains(getSelection().getRangeAt(0).commonAncestorContainer),
      fenced: !!document.querySelector(${q(cell)}).querySelector('pre')
    })`);
    assert.deepEqual(observed, { code: selected, selected, inCell: true, fenced: false },
      'the result is inline code with the selection retained in the cell');
    console.log(`PASS ${label}`);
    return true;
  };
  await ready(source);
  await pointer(cell);
  await selectText(cell, value.indexOf(selected), value.indexOf(selected) + selected.length);
  assert.deepEqual(await state(), { selected, collapsed: false, disabled: false,
    reason: 'Inline Code', inCell: true }, 'the partial range is inside the editable cell');
  if (!await checkFormat('partial cell selection remains inline Code', selected,
    replace(value.replace(selected, '`' + selected + '`')))) return tableCheckResult(false);
  await click(action('undo'));
  await ready(source);

  const refuse = async (label, selection, text, reason) => {
    await page(selection);
    await frame();
    const observed = await state();
    assert.equal(observed.selected.trim(), text, label);
    assert.ok(observed.disabled && observed.reason === reason, `${label}: ${q(observed)}`);
    await pointer(code, { scroll: false });
    assert.equal(await exact(), source, label);
    console.log(`PASS ${label}`);
  };
  if (!canonicalPath) {
    await refuse('Code refuses a collapsed cell selection', `getSelection().collapse(document.querySelector(${q(cell)}).firstChild, 0)`,
      '', 'Code: Select text within the cell to apply formatting.');
    await refuse('Code refuses a range crossing cells', `(() => {
      const cell = document.querySelector(${q(cell)});
      getSelection().setBaseAndExtent(cell.firstChild, cell.textContent.length, cell.nextElementSibling.firstChild, 4);
    })()`, 'Keep', 'Code: The selection cannot cross cell boundaries. Select text within one editable cell.');
    shortcut('B', 'control');
    await waitPage('the native Bold shortcut names the multi-cell refusal',
      `document.querySelector(${q(`${v} [role="status"]`)}).textContent ===
        'Bold: The selection cannot cross cell boundaries. Select text within one editable cell.'`);
    await assertExact('the multi-cell shortcut leaves Visual source unchanged', source);
    await screenshot('visual-bold-multi-cell.png');
    await refuse('Code refuses a range starting at the row boundary', `(() => {
      const cell = document.querySelector(${q(cell)});
      getSelection().setBaseAndExtent(cell.parentElement, 0, cell.firstChild, cell.textContent.length);
    })()`, value, 'Code: The selection cannot cross cell boundaries. Select text within one editable cell.');
    await refuse('Code refuses a non-editable fenced cell', `(() => {
      const text = viewer.querySelector('td pre code').firstChild;
      getSelection().setBaseAndExtent(text, 0, text, 'protected'.length);
    })()`, 'protected', 'Code: This is a fenced code cell. Use Edit Table to change it.');
  }

  await pointer(cell);
  const [start, end] = await page(`(() => {
    const cell = document.querySelector(${q(cell)}), text = cell.firstChild;
    cell.scrollIntoView({ block: 'center', behavior: 'instant' });
    return [0, text.length].map(offset => {
      const caret = document.createRange();
      caret.setStart(text, offset);
      caret.collapse(true);
      const rect = caret.getBoundingClientRect();
      const point = { x: Math.round(rect.left), y: Math.round((rect.top + rect.bottom) / 2) };
      const hit = document.caretPositionFromPoint(point.x, point.y);
      if (hit?.offsetNode !== text || hit.offset !== offset) throw new Error('Unproved full-cell caret point');
      return point;
    });
  })()`);
  await drag(end, start);
  const full = await state();
  assert.equal(full.selected, value, 'the native drag selected the complete text value');
  assert.ok(full.inCell && !full.collapsed, `the native range stays inside the cell: ${q(full)}`);
  const endpoints = await page(`(() => {
    const selection = getSelection(), range = selection.getRangeAt(0);
    return { start: [range.startContainer.nodeName, range.startOffset], end: [range.endContainer.nodeName, range.endOffset],
      backward: selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset };
  })()`);
  assert.equal(endpoints.backward, true, 'the native drag is backward');
  console.log(`Full-cell endpoints: ${q(endpoints)}`);
  await screenshot('full-cell-code-before.png');
  if (full.disabled) {
    console.log(`FAIL full cell selection becomes inline Code  -> ${full.reason}`);
    return tableCheckResult(false);
  }
  const expected = replace('`' + value + '`');
  if (!await checkFormat('full cell selection becomes inline Code', full.selected, expected)) return tableCheckResult(false);
  assert.equal(await page(`(() => {
    const selection = getSelection(), range = selection.getRangeAt(0);
    return selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
  })()`), true, 'Code keeps the backward selection');
  await screenshot('full-cell-code-after.png');
  assert.deepEqual(fs.readFileSync(file), Buffer.from(source), 'Code does not save to disk');
  await click(action('undo'));
  await assertExact('one Undo restores the original cell', source);
  await click(action('redo'));
  await assertExact('Redo restores the full-cell inline span', expected);
  await ready(expected);
  await pointer(cell);
  await page(`getSelection().selectAllChildren(document.querySelector(${q(cell)}))`);
  await frame();
  assert.equal((await state()).selected, full.selected, 'the cell-boundary selection covers the entire code span');
  await pointer(code, { scroll: false });
  await assertExact('Code toggles a whole-cell inline span back to text', source);
  await click(action('undo'));
  await assertExact('Undo restores the toggled whole-cell span', expected);
  await save(expected, file);
  return tableCheckResult(true);
}

async function runTableCellKeys() {
  const file = path.join(evidence, 'table-cell-keys.md');
  const source = '# Cell keys\r\n\r\n| A | B |\r\n| --- | --- |\r\n| Before selected after | Keep \\| this |\r\n| Z | **Bold** |\r\n';
  fs.writeFileSync(file, source);
  await open(file, 'Cell keys');
  const cell = '#viewer tbody td:first-child';
  const sibling = '#viewer tbody td:last-child';
  await pointer(cell);
  await page(`window.tableCellKeySibling = document.querySelector(${q(sibling)})`);
  await selectText(cell, 7, 15);
  await pointer(action('bullet'));
  const listed = source.replace('Before selected after', 'Before <ul><li>selected</li></ul> after');
  await assertExact('the main Visual toolbar formats part of one cell as a list', listed);
  await selectText(`${cell} li`, 8);
  shortcut('Enter');
  const empty = listed.replace('</li></ul>', '</li><li><br></li></ul>');
  await frame();
  if (await exact() !== empty) {
    console.log('FAIL  main Visual Enter continues the list inside the cell');
    console.log('NOT RUN  follow-up typing and breaks require the new item');
    return tableCheckResult(false);
  }
  await assertExact('main Visual Enter continues the list inside the cell', empty);
  assert.equal(await page(`document.querySelector(${q(`${cell} li:last-child`)}).contains(getSelection().focusNode)`),
    true, 'the new item owns the caret');
  await win.webContents.insertText('another');
  const typed = empty.replace('<li><br></li>', '<li>another</li>');
  await assertExact('typing replaces the new cell list item placeholder', typed);
  await selectText(`${cell} li:last-child`, 3);
  shortcut('Enter', 'shift');
  const broken = typed.replace('another', 'ano<br>ther');
  await frame();
  if (await exact() !== broken) {
    console.log('FAIL  main Visual Shift+Enter writes an exact cell line break');
    console.log('NOT RUN  line-break history requires the admitted break');
    return tableCheckResult(true, false);
  }
  await assertExact('main Visual Shift+Enter writes an exact cell line break', broken);
  assert.equal(await page(`document.activeElement.matches(${q(cell)}) &&
    document.querySelector(${q(sibling)}) === window.tableCellKeySibling`), true,
    'the edited cell retains focus and the neighboring cell keeps its identity');
  await screenshot('visual-table-cell-keys.png');
  await click(action('undo'));
  await assertExact('Undo restores the cell before Shift+Enter', typed);
  await click(action('redo'));
  await assertExact('Redo restores the cell with Shift+Enter', broken);
  await pointer(cell);
  // The text after the earlier break is a separate text node.
  await page(`(() => {
    const item = document.querySelector(${q(`${cell} li:last-child`)});
    const text = item.lastChild;
    if (text.nodeType !== Node.TEXT_NODE || text.data !== 'ther') throw new Error('Unproved trailing-break caret');
    getSelection().collapse(text, text.length);
  })()`);
  shortcut('Enter', 'shift');
  const trailing = broken.replace('ther</li>', 'ther<br></li>');
  await assertExact('Shift+Enter at the end of a cell item opens its next line', trailing);
  await win.webContents.insertText('last');
  const final = trailing.replace('ther<br></li>', 'ther<br>last</li>');
  await assertExact('typing after the trailing break stays in the same list item', final);
  const plain = '#viewer tbody tr:last-child td:first-child';
  await pointer(plain);
  await selectText(plain, 1);
  await win.webContents.insertText(' ');
  const padded = final.replace('| Z |', '| Z&#32; |');
  await assertExact('a typed trailing space becomes cell content, not table padding', padded);
  await win.webContents.insertText('word');
  const appended = padded.replace('Z&#32;', 'Z&#32;word');
  await assertExact('typing after that space appends a word', appended);
  await win.webContents.insertText('*');
  const escaped = appended.replace('word |', 'word&#42; |');
  await assertExact('typing a Markdown delimiter in the rendered cell inserts a literal', escaped);
  shortcut('Backspace');
  await assertExact('Backspace removes a single entity without losing other text', appended);
  await pointer('#viewer thead th:first-child');
  await selectText('#viewer thead th:first-child', 1);
  shortcut('Backspace');
  const cleared = appended.replace('| A | B |', '|  | B |');
  await assertExact('Backspace can empty a one-character cell', cleared);
  await win.webContents.insertText('A');
  const refilled = cleared.replace('|  | B |', '|  A| B |');
  await assertExact('typing fills the empty cell without discarding its padding bytes', refilled);
  const bold = '#viewer tbody tr:last-child td:last-child strong';
  await pointer(bold);
  await selectText(bold, 2);
  await win.webContents.insertText('x');
  const formatted = refilled.replace('**Bold**', '**Boxld**');
  await assertExact('typing within admitted bold text preserves exact delimiters', formatted);
  await selectText(bold, 2);
  await page(`window.cellCompositionInput = false;
    document.getElementById('viewer').addEventListener('input', event => {
      if (event.isTrusted && event.isComposing && event.target.matches(${q('#viewer tbody tr:last-child td:last-child')})) {
        window.cellCompositionInput = true;
      }
    });`);
  const cdp = win.webContents.debugger;
  cdp.attach();
  try {
    await cdp.sendCommand('Input.imeSetComposition', { text: '\u4eee', selectionStart: 1, selectionEnd: 1 });
    await waitPage('trusted native preedit reached the rendered cell', 'visualSurface.composing && window.cellCompositionInput');
    await cdp.sendCommand('Input.insertText', { text: '\u4eee' });
    await page('document.getElementById("menuBtn").focus()');
    await waitPage('cell composition recovery completes', '!visualSurface.composing && !readingRenderCompletion');
  } finally { cdp.detach(); }
  await assertExact('cell composition never becomes document source', formatted);
  const repaired = await page(`document.querySelector(${q('#viewer tbody tr:last-child td:last-child')})?.textContent === 'Boxld'`);
  console.log(`${repaired ? 'PASS' : 'FAIL'}  native cell composition cannot leave unsaved rendered text`);
  const header = '#viewer thead th:last-child';
  await pointer(header);
  await selectText(header, 1);
  for (const char of ' https://e www.example.com :smile:') await win.webContents.insertText(char);
  await frame();
  const literalSource = formatted.replace('A| B |', 'A| B&#32;https&#58;//e&#32;www&#46;example.com&#32;&#58;smile: |');
  const literalTyped = await exact() === literalSource && await page(`document.querySelector(${q(header)}).textContent ===
    'B https://e www.example.com :smile:' && !document.querySelector(${q(header)}).querySelector('a,img')`);
  console.log(`${literalTyped ? 'PASS' : 'FAIL'}  live Table types autolinks and emoji shortcodes literally`);
  if (literalTyped) await save(literalSource, file);
  else console.log('NOT RUN  exact disk Save requires admission of the literal text');
  return tableCheckResult(true, true, repaired, literalTyped, ...await runRenderedTableListExit());
}

async function runRenderedTableListExit() {
  const source = '# Table list exit\r\n\r\n| A | B |\r\n| --- | --- |\r\n' +
    '| Before <ul><li>selected</li><li><br></li></ul> after | Keep |';
  const cell = '#viewer tbody td:first-child', status = '#wysiwyg-surface [role=status]';
  const results = [];
  const check = (label, passed) => {
    results.push(passed);
    console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`);
  };
  const setup = async (name, input = source, offset = 0, text = false) => {
    const file = path.join(evidence, `table-list-exit-${name}.md`);
    fs.writeFileSync(file, input);
    await open(file, 'Table list exit');
    await waitPage('exact table list exit owner', `visualRendered?.source === ${q(input)} && !readingRenderCompletion`);
    await pointer(cell);
    await page(`(() => {
      const cell = document.querySelector(${q(cell)}), item = cell.querySelector('li:last-child');
      cell.scrollIntoView({block:'center',behavior:'instant'});
      cell.focus({preventScroll:true});
      getSelection().collapse(${text} ? item.firstChild : item, ${offset});
    })()`);
    await frame();
    return file;
  };
  const message = () => page(`document.querySelector(${q(status)}).textContent`);
  await setup('enter');
  shortcut('Enter');
  await frame();
  const continued = source.replace('</li><li><br></li></ul>', '</li><li><br></li><li><br></li></ul>');
  const enter = await exact() === continued && await message() === '' &&
      await page(`document.querySelectorAll(${q(`${cell} li`)}).length === 3 &&
        document.querySelector(${q(`${cell} li:last-child`)}).contains(getSelection().focusNode)`);
  check('native Enter in an empty rendered table item continues without a banner', enter);
  if (await exact() !== source) {
    await click(action('undo'));
    await frame();
    if (await exact() !== source) {
      await click(action('undo'));
      await frame();
    }
    if (await exact() !== source) {
      await click(action('undo'));
      await frame();
    }
    await assertExact('empty table item Enter Undo restores its independent setup', source);
  }
  const file = await setup('toggle');
  await pointer(action('bullet'), { scroll:false });
  await frame();
  const toggled = source.replace('<li><br></li></ul>', '</ul><br>');
  await win.webContents.insertText('outside');
  await frame();
  const typed = toggled.replace('<br> after', 'outside<br> after');
  const outside = await exact() === typed && await message() === '' && await page(`(() => {
    const selection = getSelection(), cell = document.querySelector(${q(cell)});
    return document.activeElement === cell && !selection.focusNode.parentElement?.closest('li') &&
      cell.textContent.includes('outside');
  })()`);
  check('main table Bullet off then typing stays outside the list without a banner', outside);
  if (outside) {
    await click(action('undo'));
    await frame();
    await assertExact('main table outside typing Undo restores the plain caret', toggled);
    await click(action('redo'));
    await frame();
    await assertExact('main table outside typing Redo restores exact source', typed);
    await save(typed, file);
  }
  if (outside) {
    for (const [name, suffix, offset, deletion] of [
      ['after-break', ' after', 1, true], ['end', '', 1, false], ['formatted', ' <strong>after</strong>', 0, false],
      ['trailing-break', '<br>', 0, false], ['markdown', '__after__', 0, false],
      ['spelled-break', '<strong>after</strong>', 0, false],
      ['markdown-combining', '**(after)**', 0, false], ['markdown-separate', '**(after)**', 0, false],
    ]) {
      const input = source.replace(' after', suffix);
      const breakText = name === 'spelled-break' ? '<br />' : '<br>';
      const authored = name === 'spelled-break' ? input.replace('<li><br></li>', '<li><br /></li>') : input;
      const seeded = deletion ? authored.replace('<li><br></li>', '<li>Q</li>') : authored;
      await setup(name, seeded, deletion ? 1 : offset, deletion);
      if (deletion) {
        shortcut('Backspace');
        await frame();
        await assertExact(`${name}: native Backspace leaves the empty placeholder`, authored);
      }
      await pointer(action('bullet'), { scroll:false });
      await frame();
      const plain = authored.replace('<li>' + breakText + '</li></ul>', '</ul>' + breakText);
      const spelling = name === 'markdown' ? 'outsid&#101;' :
        name === 'markdown-combining' ? 'क&#2367;' : name === 'markdown-separate' ? '&#2325;&#2367;' : 'outside';
      const after = name === 'after-break' || name === 'trailing-break' || name.startsWith('markdown');
      const want = plain.replace(breakText + suffix, after ? breakText + spelling + suffix : spelling + breakText + suffix);
      if (after) {
        await page(`(() => { const cell=document.querySelector(${q(cell)}), list=cell.querySelector('ul'), br=list?.nextSibling;
          if(br?.tagName!=='BR') throw Error('missing exact trailing BR');
          getSelection().collapse(cell,[...cell.childNodes].indexOf(br)+1);
        })()`);
        await frame();
      }
      if (name === 'markdown-separate') {
        await win.webContents.insertText('क');
        await frame();
        await win.webContents.insertText('ि');
      } else await win.webContents.insertText(name === 'markdown-combining' ? 'कि' : 'outside');
      await frame();
      const valid = await exact() === want && await message() === '' && await page(`(() => {
        const selection = getSelection(), cell = document.querySelector(${q(cell)});
        return document.activeElement === cell && !selection.focusNode.parentElement?.closest('li,strong');
      })()`);
      check(`main table Bullet off then typing retains the ${name} caret without a banner`, valid);
      if (valid) await save(want, path.join(evidence, `table-list-exit-${name}.md`));
      else if (await exact() !== authored) {
        await click(action('undo'));
        await frame();
        if (await exact() !== authored) {
          await click(action('undo'));
          await frame();
        }
        await assertExact(`${name}: independent setup reset after refusal`, authored);
      }
    }
    const nested = source.replace('<ul><li>selected</li><li><br></li></ul>',
      '<ul><li>before<strong><br></strong>after</li></ul>');
    await setup('nested', nested);
    await page(`(() => {
      const strong=document.querySelector(${q(`${cell} li strong`)});
      getSelection().collapse(strong, 0);
    })()`);
    shortcut('Enter');
    await frame();
    check('native Enter refuses an interior formatted break without appending a list item',
      await exact() === nested && await page(`document.querySelectorAll(${q(`${cell} li`)}).length === 1`));
    if (await exact() !== nested) {
      await click(action('undo'));
      await frame();
      await assertExact('interior formatted break reset after mutation', nested);
    }
    const chained = continued.replace('<li><br></li></ul>', '</ul><br>').replace('<br> after', 'outside<br> after');
    if (enter) {
      await setup('chained');
      shortcut('Enter');
      await frame();
      await pointer(action('bullet'), { scroll:false });
      await frame();
      await win.webContents.insertText('outside');
      await frame();
      check('native Enter then Bullet off types outside the created final item', await exact() === chained &&
        await message() === '' && await page(`!getSelection().focusNode.parentElement?.closest('li')`));
    } else console.log('NOT RUN  chained native Enter requires the empty-item Enter control');
  }
  return results;
}

async function runEmptyBlockActions() {
  const fixture = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  const prose = 'Duplicate target: review this block without touching its identical neighbor.';
  // The revert audit runs without the local stress artifact.
  const bytes = fixture ? fs.readFileSync(fixture) : Buffer.from(
    `# Markaloo Visual Stress Document\n\n## Middle checkpoint\n\n${prose}\n\n## Lists and links\n\n` +
    '<div style="border: 1px solid teal;">\nA raw block for exact-source preservation.\n</div>\n\n' +
    '<table><tr><td>Raw test table</td></tr></table>\n\n' +
    '| Heading |\n| --- |\n| Editable test cell |\n\n' +
    '> Protected quote text\n\n' +
    '<div class="mermaid">flowchart LR\n    RawA --> RawB</div>\n\n' +
    '<pre><code>raw HTML code</code></pre>\n\n' +
    '```mermaid\r\nflowchart LR\n    Start --> Middle\r\n    Middle --> Finish\n```\n\n    indented code\n');
  if (fixture) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const [asset, name] of [['logo.png', 'markaloo-logo.png'], ['app-icon.png', 'markaloo-icon.png'],
      ['file-icon.png', 'markaloo-file.png']]) {
      fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
    }
  }
  const source = bytes.toString('utf8');
  const paragraphAt = source.indexOf(prose, source.indexOf('\n## Middle checkpoint\n'));
  const paragraphEnd = paragraphAt + prose.length;
  const at = source.indexOf('## Lists and links\n', paragraphEnd);
  assert.ok(paragraphAt > 0 && at > paragraphEnd);
  assert.equal(source.slice(paragraphEnd, at), '\n\n');
  const body = `visualRendered?.blocks.find(block => block.from === ${paragraphAt})?.body`;
  const following = `visualRendered?.blocks.find(block => block.from === ${at})?.body`;
  const gap = `document.querySelector('#viewer .wysiwyg-gap')`;
  const gapCaret = `${gap} && document.activeElement === ${gap} && getSelection().isCollapsed &&
    ${gap}.contains(getSelection().focusNode)`;
  const closed = "!tableCellDialog.open && !mermaidTemplateOverlay.classList.contains('visible')";
  const status = `document.querySelector(${q(`${v} [role="status"]`)}).textContent`;
  const rows = [];
  const check = (label, passed, detail = '') => {
    rows.push(passed);
    console.log(`${passed ? 'PASS' : 'FAIL'} ${label}${!passed && detail ? `  -> ${detail}` : ''}`);
  };
  const file = path.join(evidence, 'empty-block-actions.md');
  fs.writeFileSync(file, bytes);
  await open(file, 'Markaloo Visual Stress Document');
  const ready = `!readingRenderCompletion && !mermaidSettleResolve &&
    visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`;
  const focusProse = async () => {
    await waitPage('canonical middle paragraph in the live projection', `${ready} && (${body})?.isContentEditable`);
    await page(`(() => {
      const host = ${body};
      if (host.textContent !== ${q(prose)}) throw new Error('Wrong canonical paragraph');
      host.scrollIntoView({ block: 'center', behavior: 'instant' });
      host.focus({ preventScroll: true });
      getSelection().collapse(host.firstChild, ${prose.length});
    })()`);
  };
  const enter = async () => {
    await focusProse();
    shortcut('Enter');
    await waitPage('trusted Enter created the exact empty editable slot', `(${gapCaret}) &&
      ${gap}.isContentEditable && ${gap}.textContent === '' && ${gap}.nextElementSibling === (${following})`);
    assert.equal(await exact(), source, 'Enter did not write dummy text');
  };
  const dialog = (kind, position) => kind === 'Table'
    ? `tableCellDialog.open && !tableCellSetup.hidden && tableCellSession?.mode === TableCellMode.INSERT &&
      tableCellSession.insertionOffset === ${position}`
    : `mermaidTemplateOverlay.classList.contains('visible') && mermaidDialogMode === 'insert' &&
      (visualMermaidContext?.range.at ?? visualMermaidContext?.range.to) === ${position}`;
  const cancel = async kind => {
    await click(kind === 'Table' ? '#tableCellCancel' : '#mermaidTemplateCancelBtn');
    await waitPage('contextual dialog closed', closed);
  };
  const noLocation = 'Click an editable paragraph first.';
  const insertTarget = 'Place the caret in an editable paragraph or a blank gap between blocks.';
  const requireRefusal = async (label, kind, reason) => {
    await pointer(action(kind), { scroll: false });
    const actual = await page(status);
    check(label, await page(closed) && actual === `${kind}: ${reason}` && await exact() === source, actual);
  };

  for (const kind of ['Table', 'Mermaid']) {
    await focusProse();
    assert.equal(await page(`(() => {
      const retired = (${body}).cloneNode();
      return !retired.isConnected && visualSurface.openContextual(${q(kind)}, retired);
    })()`), true, 'the current projection handled a detached target');
    check(`Edit ${kind} names a missing existing target`, await page(closed) && await page(status) ===
      `Edit ${kind}: The original target is no longer available. Reopen it from the current preview.` &&
      await exact() === source, await page(status));
  }
  if (!fixture) {
    const readOnlyBlock = 'This block cannot be edited directly. Use Advanced to edit the Markdown.';
    assert.equal(await page(`(() => {
      const raw = [...viewer.querySelectorAll('table')].find(el => el.textContent.trim() === 'Raw test table');
      return viewer.contains(raw) && visualSurface.openContextual('Table', raw);
    })()`), true, 'the current preview contains a rendered raw HTML table');
    check('Edit Table directs a live raw HTML table to Advanced',
      await page(closed) && await page(status) === `Edit Table: ${readOnlyBlock}` && await exact() === source,
      await page(status));

    for (const [command, label] of [['strong', 'Bold'], ['em', 'Italic'],
      ['bullet', 'Bulleted list'], ['ordered', 'Numbered list']]) {
      await page(`(() => {
        const quote = viewer.querySelector('blockquote p');
        viewer.focus({ preventScroll: true });
        const text = quote?.firstChild;
        if (quote?.isContentEditable || text?.textContent !== 'Protected quote text') throw new Error('Expected protected quote');
        getSelection().setBaseAndExtent(text, 0, text, 9);
        if (getSelection().toString() !== 'Protected') throw new Error('Expected a protected selection');
      })()`);
      await click(action(command));
      check(`${label} names protected prose`, await page(status) ===
        `${label}: This selection includes protected content. Select text in an editable paragraph.` &&
        await exact() === source, await page(status));
    }

    assert.equal(await page(`(() => {
      if (searchPanel.classList.contains('visible')) return false;
      toggleSearchPanel();
      const entry = visualRendered.blocks.find(block => block.type === 'table' &&
        block.body.querySelector('td')?.textContent === 'Editable test cell');
      if (!entry || !searchPanel.classList.contains('visible') ||
          !ownsVisualSource(fileOpenSequence, ${q(source)}) || readingRenderCompletion ||
          canPatchVisualProjection(fileOpenSequence, visualRendered, ${q(source)})) return false;
      viewer.focus({ preventScroll: true });
      const text = entry.body.querySelector('td').firstChild;
      getSelection().setBaseAndExtent(text, 0, text, 8);
      return getSelection().toString() === 'Editable';
    })()`), true, 'Search alone blocks the live editable table projection with text selected');
    await click(action('strong'));
    check('Bold tells the user to close Search before formatting a cell',
      await page(status) === 'Bold: Close Search or Notes before formatting this cell.' &&
      await exact() === source, await page(status));
    await page('toggleSearchPanel()');

    const from = source.indexOf('```mermaid'), to = source.indexOf('```\n', from + 3) + 3;
    assert.ok(from >= 0 && to > from && source.slice(from, to).includes('LR\n    Start --> Middle\r\n'));
    assert.equal(await page(`(() => {
      const block = visualRendered.blocks.find(entry => entry.type === 'mermaid');
      const range = { kind: 'Mermaid', from: ${from}, to: ${to} };
      if (!block?.body.isConnected || visualMermaid.mermaidTarget(${q(source)}, range)) return false;
      openVisualContextual('Mermaid', fileOpenSequence, ${q(source)}, range);
      return true;
    })()`), true, 'the mixed-ending Mermaid target exists in the current projection');
    check('Edit Mermaid directs unsupported existing fences to Advanced',
      await page(closed) && await page(status) === `Edit Mermaid: ${readOnlyBlock}` && await exact() === source,
      await page(status));
    assert.equal(await page(`(() => {
      const raw = viewer.querySelector('div.mermaid');
      visualSurface.notify('');
      return viewer.contains(raw) && visualSurface.openContextual('Mermaid', raw);
    })()`), true, 'the current preview has a live non-PRE Mermaid target');
    check('Edit Mermaid directs raw HTML diagrams to Advanced',
      await page(closed) && await page(status) === `Edit Mermaid: ${readOnlyBlock}` && await exact() === source,
      await page(status));
    await page(`(() => {
      const code = [...viewer.querySelectorAll('pre > code')].find(el => el.textContent === 'raw HTML code');
      if (!code || visualRendered.blocks.some(entry => entry.type === 'code' && entry.body === code.parentElement)) {
        throw new Error('Expected live raw code without a Markdown code mapping');
      }
      getSelection().selectAllChildren(code);
    })()`);
    await click(action('code'));
    check('Code language directs live raw HTML code to Advanced',
      await page(closed) && await page(status) === `Code block language: ${readOnlyBlock}` && await exact() === source,
      await page(status));
    await page(`(() => {
      const code = [...viewer.querySelectorAll('pre > code')].find(el => el.textContent.trim() === 'indented code');
      if (!code?.firstChild) throw new Error('Expected indented code in the live preview');
      visualSurface.notify('');
      getSelection().selectAllChildren(code);
    })()`);
    await click(action('code'));
    check('Code language directs indented blocks to Advanced',
      await page(closed) && await page(status) === `Code block language: ${readOnlyBlock}` && await exact() === source,
      await page(status));

    assert.equal(await page(`(() => {
      const diagram = viewer.querySelector('pre.mermaid[data-mermaid-src]');
      const key = diagram?.dataset.mermaidSrc, svg = mermaidSvgCache.get(key);
      const cell = [...viewer.querySelectorAll('td')].find(el => el.textContent === 'Editable test cell');
      if (!svg || !cell || mermaidSettleResolve || !canPatchVisualProjection(fileOpenSequence, visualRendered, ${q(source)})) {
        return false;
      }
      viewer.focus({ preventScroll: true });
      getSelection().setBaseAndExtent(cell.firstChild, 0, cell.firstChild, 8);
      const button = document.querySelector(${q(action('strong'))});
      if (button.disabled || getSelection().toString() !== 'Editable') return false;
      // Hold only the cache and pending signal during this synchronous action.
      markMermaidBusy();
      mermaidSvgCache.delete(key);
      try { button.click(); }
      finally { mermaidSvgCache.set(key, svg); markMermaidSettled(mermaidRunSeq); }
      return true;
    })()`), true, 'a known pending Mermaid refresh temporarily removes a live cache entry');
    check('Bold asks the user to wait during a pending Mermaid redraw', await page(status) ===
      'Bold: This editor is busy. Wait for the current action to finish.' &&
      await exact() === source, await page(status));
  }
  for (const kind of ['Table', 'Mermaid']) {
    await focusProse();
    await pointer(action(kind), { scroll: false });
    assert.equal(await page(dialog(kind, paragraphEnd)), true, `non-empty paragraph opens ${kind} after its text`);
    await cancel(kind);
    check(`${kind} still accepts a non-empty editable block`, await exact() === source);

    await enter();
    await page('getSelection().removeAllRanges()');
    assert.equal(await page(`document.activeElement === ${gap} && getSelection().rangeCount === 0`), true);
    await requireRefusal(`${kind} refuses an empty block without a caret`, kind, noLocation);
    await screenshot(`visual-${kind.toLowerCase()}-no-caret.png`);

    await focusProse();
    await page(`(() => {
      const block = [...viewer.querySelectorAll('div')].find(el => !el.isContentEditable &&
        el.textContent.trim() === 'A raw block for exact-source preservation.' && el.firstChild?.nodeType === 3);
      if (!block) throw new Error('Missing canonical static text');
      viewer.focus({ preventScroll: true });
      getSelection().collapse(block.firstChild, 2);
      if (getSelection().focusNode !== block.firstChild) throw new Error('Missing static caret witness');
    })()`);
    await requireRefusal(`${kind} refuses static non-editable content`, kind,
      'This block is not editable. Place the caret in an editable paragraph.');

    await enter();
    await page(`getSelection().setBaseAndExtent(${gap}, 0, (${following}).firstChild, 2)`);
    assert.equal(await page(`!getSelection().isCollapsed && getSelection().anchorNode === ${gap} &&
      (${following}).contains(getSelection().focusNode)`), true);
    await requireRefusal(`${kind} refuses a selection crossing the gap boundary`, kind, insertTarget);

    const button = `document.querySelector(${q(action(kind))})`;
    await enter();
    await page(`${button}.focus({ preventScroll: true }); document.getElementById('menuBtn').focus();
      getSelection().removeAllRanges()`);
    assert.equal(await page(`!${gap} && document.activeElement.id === 'menuBtn' && getSelection().rangeCount === 0`),
      true, 'Leaving the contextual button retires the handoff');
    await requireRefusal(`${kind} refuses a retired toolbar target`, kind, noLocation);

    await click(`${v} button[aria-label="Dismiss Visual edit warning"]`);
    await enter();
    await screenshot(`empty-${kind.toLowerCase()}-caret.png`);
    await pointer(action(kind), { scroll: false });
    const pointerOpened = await page(dialog(kind, at));
    check(`empty Enter block opens ${kind} at the caret`, pointerOpened, await page(status));
    if (pointerOpened) {
      if (kind === 'Mermaid') await page(`Promise.all(mermaidTemplateOverlay.getAnimations({ subtree: true })
        .filter(animation => animation.effect.getTiming().iterations !== Infinity)
        .map(animation => animation.finished)).then(() => true)`);
      await screenshot(`empty-${kind.toLowerCase()}-dialog.png`);
      const opener = await page(`({
        active: document.activeElement?.id,
        current: ${kind === 'Table' ? 'tableCellSession.selection' : 'visualMermaidContext'}.isCurrent()
      })`);
      await cancel(kind);
      assert.equal(await page(`!!(${gapCaret})`), true,
        `${kind} cancel restores the empty caret: ${q(opener)} -> ${q(await page(`({
          active: document.activeElement?.outerHTML.slice(0, 100), focus: document.hasFocus(),
          gap: !!${gap}, selection: getSelection().focusNode?.nodeName
        })`))}`);
    } else {
      assert.equal(await page(closed), true, 'An unexpected dialog is not a safe reset');
      await screenshot(`empty-${kind.toLowerCase()}-refused.png`);
    }

    await enter();
    await page(`${button}.focus({ preventScroll: true }); getSelection().removeAllRanges()`);
    assert.equal(await page(`document.activeElement === ${button} && getSelection().rangeCount === 0`), true);
    shortcut('Space');
    await frame();
    const keyboardOpened = await page(dialog(kind, at));
    check(`empty Enter block opens ${kind} after toolbar focus transfer`, keyboardOpened, await page(status));
    if (!keyboardOpened) {
      assert.equal(await page(closed), true, 'An unexpected dialog is not a safe reset');
      console.log(`NOT RUN ${kind} insertion, Undo, Redo and Save require the owned dialog`);
      continue;
    }

    let inserted;
    if (kind === 'Table') {
      await page('tableCellColumns.value = "1"; tableCellDataRows.value = "0"');
      await click('#tableCellStart');
      await waitPage('one editable header', 'tableCellGrid.querySelectorAll("[contenteditable=true]").length === 1');
      await click('#tableCellUpdate');
      inserted = '| Header 1 |\n| --- |\n\n';
    } else {
      const code = 'flowchart LR\n  EmptyGap --> Inserted';
      await page(`mermaidTemplateCode.value = ${q(code)}`);
      await click('#mermaidTemplateInsertBtn');
      inserted = `\n\n\`\`\`mermaid\n${code}\n\`\`\`\n\n`;
    }
    const expected = source.slice(0, at) + inserted + source.slice(at);
    await assertExact(`${kind} inserts at the empty block without replacing either neighbor`, expected);
    await waitPage('insert finished and rebound', `(${closed}) && (${ready})`);
    assert.deepEqual(fs.readFileSync(file), bytes, 'Insert is not Save');

    const start = at + (kind === 'Table' ? 0 : 2);
    const atom = `visualRendered.blocks.find(block => block.from === ${start})?.body`;
    const center = await page(`(() => {
      const body = ${atom};
      const target = body?.closest(${q(kind === 'Table' ? '.table-container' : '.mermaid-container')});
      if (!target) throw new Error('Missing projected inserted ${kind} atom');
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
      const { left, top, height } = target.getBoundingClientRect();
      const x = Math.round(left + 12), y = Math.round(top + height / 2);
      if (!target.contains(document.elementFromPoint(x, y))) throw new Error('Inserted atom is not reachable');
      return { x, y };
    })()`);
    await pointerAt(center.x, center.y);
    const otherKind = kind === 'Table' ? 'Mermaid' : 'Table';
    await pointer(action(otherKind), { scroll: false });
    check(`${otherKind} refuses insertion on a ${kind} atom`, await page(`(${closed}) &&
      (document.querySelector(${q(action(otherKind))}).disabled || ${status} === ${q(`${otherKind}: ${insertTarget}`)})`) &&
      await exact() === expected);
    await pointer(action(kind), { scroll: false });
    const updateTarget = kind === 'Table' ? `tableCellDialog.open && tableCellSession?.mode === TableCellMode.UPDATE_TABLE &&
      tableCellSession.selection.originalTableStart === ${start}` :
      `mermaidTemplateOverlay.classList.contains('visible') && mermaidDialogMode === 'edit' &&
      visualMermaidContext?.range.from === ${start}`;
    await waitPage(`${kind} atom still opens its exact existing editor`, updateTarget);
    let updated;
    if (kind === 'Table') {
      await selectText('#tableCellGrid [contenteditable=true]', 0, 'Header 1'.length);
      await win.webContents.insertText('New header');
      await click('#tableCellUpdate');
      updated = inserted.replace('Header 1', 'New header');
    } else {
      await page(`mermaidTemplateCode.value = mermaidTemplateCode.value.replace('Inserted', 'Updated')`);
      await click('#mermaidTemplateInsertBtn');
      updated = inserted.replace('Inserted', 'Updated');
    }
    await assertExact(`${kind} Update edits only the existing atom`, source.slice(0, at) + updated + source.slice(at));
    await waitPage('update finished and rebound', `(${closed}) && (${ready})`);
    await click(action('undo'));
    await assertExact(`${kind} Update is one exact Undo`, expected);
    await waitPage('update undo rebound', ready);

    await click(action('undo'));
    await assertExact(`${kind} insertion is one exact Undo`, source);
    await waitPage('undo rebound', ready);
    await click(action('redo'));
    await assertExact(`${kind} Redo restores the exact insertion`, expected);
    await waitPage('redo rebound', ready);
    await save(expected, file);
    await click(action('undo'));
    await assertExact(`${kind} can undo after Save`, source);
    await waitPage('saved undo rebound', ready);
    await save(source, file);
  }
  if (!fixture) await checkVisibleMermaidRedrawFeedback(check, status);
  return tableCheckResult(...rows);
}

async function checkVisibleMermaidRedrawFeedback(check, status) {
  const heading = 'Visual Mermaid redraw feedback';
  const tableSource = '| Heading |\n| --- |\n| Editable test cell |\n| ![Local fixture image](redraw-fixture.svg) |\n';
  const plain = `# ${heading}\n\n${tableSource}`;
  const source = `${plain}\n\`\`\`mermaid\nflowchart LR\n  Before --> After\n\`\`\`\n\n` +
    '```mermaid\nflowchart LR\n  Separate --> Diagram\n```\n\n' +
    '| Guard | Another heading |\n| --- | --- |\n| Keep @@@ literally | Editable unsafe cell |\n';
  const file = path.join(evidence, 'visible-redraw-feedback.md');
  const cell = '#viewer tbody td';
  const diagram = '#viewer pre.mermaid[data-mermaid-src]';
  const bold = action('strong');
  const code = action('code');
  const advanced = 'This change cannot be represented safely here. Use Advanced to edit the Markdown.';
  const select = async (button, target = cell) => {
    await pointer(target);
    await selectText(target, 0, 'Editable'.length, { preventScroll: true });
    assert.equal(await page(`getSelection().toString() === 'Editable' &&
      !document.querySelector(${q(button)}).disabled`), true, 'the selected table text admits the toolbar action');
  };
  const current = exactSource => `canPatchVisualProjection(fileOpenSequence, visualRendered, ${q(exactSource)})`;
  const drawn = `document.querySelector(${q(diagram)})`;
  const ready = `${current(source)} && !mermaidSettleResolve && !visibleMermaidRedraw && (() => {
    const diagrams = [...viewer.querySelectorAll(${q(diagram)})];
    return diagrams.length === 2 && diagrams.every(pre =>
      pre.querySelector('svg') && mermaidSvgCache.has(pre.dataset.mermaidSrc));
  })()`;
  fs.writeFileSync(path.join(evidence, 'redraw-fixture.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle cx="6" cy="6" r="5" fill="teal"/></svg>');
  fs.writeFileSync(file, source);
  await open(file, heading);
  await waitPage('the live table and both Mermaid diagrams have rendered', ready);
  await page('mermaidWorkQueue.then(() => true)');
  await select(bold);
  assert.equal(await page(`(() => {
    const key = ${drawn}.dataset.mermaidSrc, svg = mermaidSvgCache.get(key);
    if (!svg || mermaidSettleResolve) return false;
    mermaidSvgCache.delete(key);
    try { document.querySelector(${q(bold)}).click(); }
    finally { mermaidSvgCache.set(key, svg); }
    return true;
  })()`), true, 'the current projection has a cache miss without a pending redraw');
  check('Bold directs an idle Mermaid cache miss to Advanced',
    await page(status) === `Bold: ${advanced}` && await exact() === source, await page(status));

  const holdRedraw = (deferred = false) => page(`(() => {
    const [diagram, separate] = viewer.querySelectorAll(${q(diagram)});
    const separateKey = separate.dataset.mermaidSrc;
    const rect = diagram.getBoundingClientRect();
    if (!isMermaidNodeVisible(diagram) || rect.bottom <= 0 || rect.top >= innerHeight ||
        separateKey === diagram.dataset.mermaidSrc || !(${ready})) {
      throw new Error('Expected two distinct cached diagrams and a visible redraw target');
    }
    const run = mermaid.run;
    const separateSvg = mermaidSvgCache.get(separateKey);
    const probe = window.visualRedrawProbe = { diagram, svg: diagram.querySelector('svg'),
      separate, separateKey, separateSvg, sequence: mermaidRunSeq, projection: visualRendered,
      cell: document.querySelector(${q(cell)}) };
    const hold = new Promise(resolve => { probe.release = resolve; });
    probe.stop = () => {
      mermaid.run = run;
      probe.release();
    };
    mermaid.run = async function (...args) {
      const result = await run.apply(this, args);
      const nodes = args[0].nodes;
      if (nodes?.length !== 1 || !nodes[0].closest('.mermaid-measurement') ||
          nodes[0].dataset.mermaidSrc !== diagram.dataset.mermaidSrc || !nodes[0].querySelector('svg')) {
        throw new Error('Expected one freshly drawn Mermaid measurement clone');
      }
      probe.entered = true;
      await hold;
      return result;
    };
    if (${deferred}) {
      probe.originalTransform = separate.style.transform;
      separate.style.transform = 'translateY(400vh)';
    } else {
      // Keep the independent miss out of both batches.
      separate.classList.remove('mermaid');
    }
    darkModeToggle.click();
    probe.done = mermaidWorkQueue;
  })()`);
  const heldRedraw = `(() => {
    const probe = window.visualRedrawProbe;
    return probe.entered && mermaidRunSeq === probe.sequence + 1 &&
      visibleMermaidRedraw?.generation === renderGeneration &&
      visibleMermaidRedraw.nodes.length === 1 && visibleMermaidRedraw.nodes[0] === probe.diagram &&
      (${current(source)}) && visualRendered === probe.projection &&
      probe.cell === document.querySelector(${q(cell)}) &&
      probe.diagram.querySelector('svg') === probe.svg && !mermaidSvgCache.has(probe.diagram.dataset.mermaidSrc);
  })()`;
  const held = `(${heldRedraw}) && !mermaidSettleResolve`;
  await select(bold);
  await holdRedraw();
  try {
    await waitPage('the real redraw awaits adoption with no deferred work and the original table still current', held);
    await page(`(() => {
      const { separate, separateKey, separateSvg } = window.visualRedrawProbe;
      separate.classList.add('mermaid');
      mermaidSvgCache.set(separateKey, separateSvg);
    })()`);
    await select(code);
    assert.equal(await page(`(() => {
      const cell = document.querySelector(${q(cell)}), text = cell.firstChild;
      const original = text.data;
      try {
        text.appendData('!');
        if (getSelection().toString() !== 'Editable' || document.querySelector(${q(code)}).disabled ||
            cell.textContent === 'Editable test cell' || !(${held})) return false;
        document.querySelector(${q(code)}).click();
        return true;
      } finally { text.data = original; }
    })()`), true, 'Code is enabled but the live cell text no longer agrees with its source');
    check('Unsafe live Code projection still directs the user to Advanced while Mermaid is pending',
      await page(status) === `Code: ${advanced}` && await exact() === source, await page(status));

    const unsafeCell = '#viewer tbody td:nth-child(2)';
    await select(bold, unsafeCell);
    assert.equal(await page(`(${held}) && document.querySelector(${q(unsafeCell)})
      .previousElementSibling.textContent === 'Keep @@@ literally'`), true);
    await pointer(bold, { scroll: false });
    check('An unsafe table stage still directs the user to Advanced during a visible redraw',
      await page(status) === `Bold: ${advanced}` && await exact() === source, await page(status));

    await select(bold);
    check('A retired table owner still gets stale feedback while Mermaid is pending', await page(`(() => {
      const retired = formatVisualTableCell(fileOpenSequence - 1, ${q(source)},
        document.querySelector(${q(cell)}), getSelection().getRangeAt(0), 'bold');
      return (${held}) && retired.reason === 'Bold: The document changed before this edit could be applied. Select the text again.';
    })()`) && await exact() === source);
    await page(`(() => {
      const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      const observations = [];
      window.redrawMarkupProbe = { observations, restore() {
        Object.defineProperty(Element.prototype, 'innerHTML', descriptor);
        delete window.redrawMarkupProbe;
      } };
      Object.defineProperty(Element.prototype, 'innerHTML', { ...descriptor, set(value) {
        descriptor.set.call(this, value);
        if (this.firstElementChild?.matches('table') && this.querySelector('img[alt="Local fixture image"]')) {
          observations.push(this.ownerDocument.defaultView === null);
        }
      } });
    })()`);
    let markup;
    try {
      await pointer(bold, { scroll: false });
    } finally {
      markup = await page(`(() => {
        const probe = window.redrawMarkupProbe;
        probe.restore();
        return probe.observations;
      })()`);
    }
    assert.equal(await page(held), true, 'the redraw remains held after the toolbar click');
    check('Bold asks the user to wait during a visible-only Mermaid redraw',
      await page(status) === 'Bold: This editor is busy. Wait for the current action to finish.' &&
      await exact() === source, await page(status));
    check('Refused Bold checks table image markup without an active document',
      markup.length === 2 && markup.every(Boolean), q(markup));
    await screenshot('visual-mermaid-redraw-wait.png');

    await select(bold);
    assert.equal(await page(`(() => {
      const { separate, separateKey, separateSvg } = window.visualRedrawProbe;
      if (!(${held}) || !viewer.contains(separate) || !separate.classList.contains('mermaid') ||
          !separate.querySelector('svg') || mermaidSvgCache.get(separateKey) !== separateSvg) return false;
      return mermaidSvgCache.delete(separateKey);
    })()`), true, 'the second live diagram has a distinct missing key and is not in the held batch');
    await pointer(bold, { scroll: false });
    assert.equal(await page(`(${held}) && !mermaidSvgCache.has(window.visualRedrawProbe.separateKey)`), true,
      'both independent cache misses remain after the toolbar click');
    check('Bold directs mixed pending and nonpending Mermaid cache misses to Advanced',
      await page(status) === `Bold: ${advanced}` && await exact() === source, await page(status));
    await screenshot('visual-mermaid-redraw-mixed.png');
  } finally {
    await page(`(async () => {
      const probe = window.visualRedrawProbe;
      probe.separate.classList.add('mermaid');
      mermaidSvgCache.set(probe.separateKey, probe.separateSvg);
      probe.stop();
      await probe.done;
      delete window.visualRedrawProbe;
    })()`);
  }
  await waitPage('both Mermaid cache misses are resolved without a document render', ready);
  await select(bold);
  await pointer(bold, { scroll: false });
  const formatted = source.replace('Editable', '**Editable**');
  check('Bold succeeds without a banner after the visible redraw releases',
    await exact() === formatted &&
    await page(`document.querySelector(${q(`${cell} strong`)})?.textContent === 'Editable' && ${status} === ''`),
    await page(status));
  await screenshot('visual-mermaid-redraw-released.png');
  assert.deepEqual(fs.readFileSync(file), Buffer.from(source), 'formatting did not Save the fixture');
  if (await exact() === formatted) await click(action('undo'));
  await waitPage('the original fixture is clean before changing owners', `${current(source)} && !hasUnsavedChanges`);

  await select(bold);
  await holdRedraw(true);
  const queued = `(${heldRedraw}) && (() => {
    const { separate, separateKey } = window.visualRedrawProbe;
    return !!mermaidSettleResolve && !isMermaidNodeVisible(separate) && !mermaidSvgCache.has(separateKey);
  })()`;
  try {
    await waitPage('the visible redraw is held while a distinct offscreen key is queued', queued);
    await pointer(bold, { scroll: false });
    assert.equal(await page(queued), true, 'the two misses are still pending after the refusal');
    check('Bold still asks the user to wait for a visible batch with a genuinely queued offscreen miss',
      await page(status) === 'Bold: This editor is busy. Wait for the current action to finish.' &&
      await exact() === source, await page(status));
  } finally {
    await page(`(async () => {
      const probe = window.visualRedrawProbe;
      const settled = whenMermaidSettled();
      probe.stop();
      try { await probe.done; await settled; }
      finally {
        probe.separate.style.transform = probe.originalTransform;
        delete window.visualRedrawProbe;
      }
    })()`);
  }
  await waitPage('the real visible and offscreen work restores both keys', ready);

  const noDiagram = path.join(evidence, 'no-mermaid-feedback.md');
  fs.writeFileSync(noDiagram, plain);
  await open(noDiagram, heading);
  await waitPage('a current table projection with no Mermaid diagram', `${current(plain)} && !viewer.querySelector('.mermaid')`);
  await select(bold);
  assert.equal(await page(`(() => {
    if (mermaidSettleResolve || viewer.querySelector('.mermaid')) return false;
    markMermaidBusy();
    try { document.querySelector(${q(bold)}).click(); }
    finally { markMermaidSettled(mermaidRunSeq); }
    return true;
  })()`), true, 'a deferred flag alone is not a cache miss in this document');
  check('A deferred flag with no Mermaid diagram does not block Bold',
    await exact() === plain.replace('Editable', '**Editable**') && await page(status) === '', await page(status));
}

async function runListDelete() {
  const stress = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  assert.ok(stress, 'Set MARKALOO_VISUAL_MANUAL_STRESS to the canonical stress fixture');
  const bytes = fs.readFileSync(stress);
  assert.equal(bytes.length, 526366);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const source = bytes.toString('utf8'), file = path.join(evidence, 'list-delete.md');
  const prose = 'Duplicate target: review this block without touching its identical neighbor.';
  const middle = source.indexOf('\n## Middle checkpoint\n', source.indexOf('\n## Diagrams\n'));
  const at = source.indexOf(prose, middle);
  assert.ok(middle > 0 && at > middle && at < source.indexOf('\n## Lists and links\n', middle));
  const past = at + prose.length;
  assert.equal(source.slice(past, past + 2), '\n\n');
  const draft = text => source.slice(0, at) + text + source.slice(past);
  const first = `- ${prose}`, item = text => draft(`${first}\n-${text ? ` ${text}` : ''}`);
  for (const [asset, name] of [['logo.png', 'markaloo-logo.png'], ['app-icon.png', 'markaloo-icon.png'],
    ['file-icon.png', 'markaloo-file.png']]) {
    fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
  }
  fs.writeFileSync(file, bytes);
  const ready = `!readingRenderCompletion && !mermaidSettleResolve && visualRendered?.source ===
    window.CustomTabs.snapshotExactEditorContent()`;
  const body = `visualRendered?.blocks.find(block => block.from === ${at})?.body`;
  const second = `(${body})?.children[1]`;
  const caret = (text, offset) => `(() => {
    const host = ${second}, selection = getSelection();
    return host && document.activeElement === host && host.isContentEditable && host.textContent === ${q(text)} &&
      selection.isCollapsed && selection.focusNode === ${text ? 'host.firstChild' : 'host'} &&
      selection.focusOffset === ${offset};
  })()`;
  const awaitDraft = async (label, expected, witness = 'true') => {
    await waitPage(label, `(${ready}) && (${witness})`, 24000);
    assert.equal(await exact(), expected, label);
  };
  await open(file, 'Markaloo Visual Stress Document');
  await awaitDraft('canonical middle paragraph and mounted unrelated table', source,
    `(${body})?.tagName === 'P' && viewer.querySelector('table')?.isConnected`);
  await page(`(() => {
    const host = ${body};
    if (!host.isContentEditable || host.textContent !== ${q(prose)}) throw new Error('Wrong middle paragraph');
    host.scrollIntoView({ block: 'center', behavior: 'instant' });
    host.focus();
    getSelection().collapse(host.firstChild, host.textContent.length);
  })()`);
  await frame();
  await click(action('bullet'));
  await awaitDraft('toolbar creates the writable middle list', draft(first),
    `document.activeElement === (${body})?.firstElementChild`);
  shortcut('Enter');
  await awaitDraft('Enter opens the new empty list item', item(''), caret('', 0));

  const rows = [];
  async function erase(label, key, text, anchor, head, expected, offset) {
    await win.webContents.insertText(text);
    await awaitDraft(`${label}: neighboring input reaches the new item`, item(text), caret(text, text.length));
    const type = key === 'Backspace' ? 'deleteContentBackward' : 'deleteContentForward';
    await page(`(() => {
      const target = ${second}, selection = getSelection();
      selection.setBaseAndExtent(target.firstChild, ${anchor}, target.firstChild, ${head});
      if (selection.anchorOffset !== ${anchor} || selection.focusOffset !== ${head}) throw new Error('Wrong Delete range');
      const table = viewer.querySelector('table'), generation = renderGeneration;
      if (!table?.isConnected) throw new Error('Missing unrelated mounted table witness');
      window.listDeleteProbe = null;
      viewer.addEventListener('beforeinput', event => {
        if (!event.isTrusted || event.target !== target || event.inputType !== ${q(type)}) return;
        const start = performance.now();
        const deadline = start + 12000;
        const finish = () => {
          if ((${ready}) && (${caret(expected, offset)})) {
            window.listDeleteProbe = { ms: performance.now() - start, local: document.querySelector(
              ${q(`${v} [role="status"]`)}).dataset.validation === 'local', renders: renderGeneration - generation,
              retained: table.isConnected && viewer.querySelector('table') === table };
          } else if (performance.now() < deadline) requestAnimationFrame(finish);
        };
        requestAnimationFrame(finish);
      }, { capture: true, once: true });
    })()`);
    shortcut(key);
    await awaitDraft(`${label}: trusted ${key} settles with exact source and caret`, item(expected), 'window.listDeleteProbe');
    rows.push({ label, key, ...await page('window.listDeleteProbe') });
  }

  for (let i = 0; i < 5; i++) {
    for (const [key, offset] of [['Backspace', 3], ['Delete', 2]]) {
      await erase(`interior-${i + 1}`, key, 'abcde', offset, offset, 'abde', 2);
      // A reverse whole-item selection also exercises the empty marker.
      await page(`(() => {
        const host = ${second};
        getSelection().setBaseAndExtent(host.firstChild, 4, host.firstChild, 0);
      })()`);
      shortcut('Backspace');
      await awaitDraft(`${key}: reversed selection leaves the same empty item`, item(''), caret('', 0));
    }
  }
  console.log(`LIST_DELETE_TIMINGS ${q(rows)}`);
  await screenshot('visual-list-delete-empty.png');
  await click(action('undo'));
  await awaitDraft('Undo restores the selected text and reversed range', item('abde'),
    `document.activeElement === ${second} && getSelection().toString() === 'abde' &&
      getSelection().anchorOffset === 4 && getSelection().focusOffset === 0`);
  await click(action('redo'));
  await awaitDraft('Redo restores the empty list item and caret', item(''), caret('', 0));
  await save(item(''), file);
  assert.deepEqual(rows.filter(({ local, renders, retained }) => !local || renders !== 0 || !retained), [],
    'same-item Backspace and Delete use the mounted list projection without rendering unrelated content');
}

async function runMermaidDelete() {
  const stress = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  const file = path.join(evidence, 'gap-after-mermaid.md');
  const heading = stress ? 'Markaloo Visual Stress Document' : 'Mermaid Delete';
  const first = `# ${heading}\n\n${diagram.replace(/\r\n/g, '\n')}\n\n`;
  const bytes = stress ? fs.readFileSync(stress) : Buffer.from(first +
    '```mermaid\nflowchart LR\n  C --> D\n```\n\n![Unrelated](untouched.jpg)\n\nTail\n');
  if (stress) {
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  }
  const assets = stress ? [
    ['logo.png', 'markaloo-logo.png'],
    ['app-icon.png', 'markaloo-icon.png'],
    ['file-icon.png', 'markaloo-file.png'],
  ] : [['feather-source.jpg', 'untouched.jpg']];
  for (const [asset, name] of assets) {
    fs.copyFileSync(path.join(__dirname, '../../assets', asset), path.join(evidence, name));
  }
  const before = bytes.toString('utf8'), at = stress ? 195996 : first.length;
  const expected = text => before.slice(0, at) + text + '\n\n' + before.slice(at);
  assert.ok(before.slice(at).startsWith('```mermaid') && before.slice(0, at).endsWith('\n\n'));
  fs.writeFileSync(file, bytes);
  await open(file, heading);
  const settled = exact => `!readingRenderCompletion && !mermaidSettleResolve &&
    visualRendered?.source === ${q(exact)} && window.CustomTabs.snapshotExactEditorContent() === ${q(exact)}`;
  const imageNames = stress ?
    ['markaloo-logo.png', 'markaloo-icon.png', 'markaloo-file.png', 'markaloo-logo.png'] : ['untouched.jpg'];
  const loadedImages = `(() => {
    const images = [...viewer.querySelectorAll('img')], expected = ${q(imageNames)};
    return images.length === expected.length && images.every((image, i) =>
      image.complete && image.naturalWidth > 0 && new URL(image.currentSrc).pathname.endsWith('/' + expected[i]));
  })()`;
  await waitPage('the original Mermaid render and exact fixture images settle', `${settled(before)} && ${loadedImages}`);
  const point = await page(`(() => {
    const entries = visualRendered.blocks;
    const i = entries.findIndex(entry => entry.from === ${at});
    const holder = entries[i - 1]?.body.closest('.mermaid-container');
    if (!entries[i]?.body.matches('pre.mermaid') || !holder) throw new Error('Unproved Mermaid gap');
    holder.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = holder.getBoundingClientRect();
    const x = Math.round(box.left + 12), y = Math.round(box.top + box.height / 2);
    if (!holder.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable Mermaid whitespace');
    return { x, y };
  })()`);
  await pointerAt(point.x, point.y);
  shortcut('Enter');
  await waitPage('native Enter focuses the temporary gap', 'document.activeElement?.matches(".wysiwyg-gap")');
  assert.equal(await exact(), before);
  const rows = [];
  for (const key of ['Backspace', 'Delete']) {
    await win.webContents.insertText('x');
    await waitPage('the post-Insert view has settled before measuring Delete',
      `${settled(expected('x'))} && ${loadedImages} &&
      document.activeElement?.textContent === "x" && document.activeElement?.isContentEditable`);
    assert.equal(await exact(), expected('x'));
    await page(`(() => {
      const blocks = visualRendered.blocks;
      const target = blocks.findIndex(entry => entry.from === ${at});
      const paragraph = blocks[target]?.body;
      if (paragraph !== document.activeElement || paragraph.textContent !== 'x') throw new Error('Wrong Delete owner');
      const mermaidSvg = entry => entry?.body.querySelector('svg') ??
        [...(entry?.body.children ?? [])].map(node => node.shadowRoot?.querySelector('svg')).find(Boolean);
      const fenceNodes = entry => [entry?.body, entry?.body.closest('.mermaid-container'), mermaidSvg(entry)];
      const images = () => [...viewer.querySelectorAll('img')];
      const nodes = [...fenceNodes(blocks[target - 1]), ...fenceNodes(blocks[target + 1]), ...images()];
      if (nodes.length < 7 || nodes.some(node => !node?.isConnected) || new Set(nodes).size !== nodes.length) {
        throw new Error('Unproved media identity');
      }
      const selection = getSelection();
      if (!selection.isCollapsed || !paragraph.contains(selection.focusNode)) throw new Error('Missing inserted caret');
      if (${q(key)} === 'Delete') selection.collapse(paragraph.firstChild, 0);
      else if (selection.focusOffset !== 1) throw new Error('Backspace needs the end caret');
      const generation = renderGeneration;
      window.mermaidDelete = null;
      let start;
      const finish = () => {
        const gap = document.activeElement, selection = getSelection();
        if (start == null || !gap?.matches('.wysiwyg-gap') || !selection.isCollapsed ||
            selection.focusNode !== gap || selection.focusOffset !== 0) return;
        const domMs = performance.now() - start;
        const next = visualRendered.blocks;
        const after = [...fenceNodes(next[target - 1]), ...fenceNodes(next[target]), ...images()];
        window.mermaidDelete = { domMs, renders: renderGeneration - generation,
          retained: ${loadedImages} && nodes.length === after.length &&
            nodes.every((node, i) => node.isConnected && node === after[i]),
          inputType: startedType };
        observer.disconnect();
        document.removeEventListener('selectionchange', finish);
      };
      let startedType;
      viewer.addEventListener('beforeinput', event => {
        if (!event.isTrusted || event.target !== paragraph) return;
        startedType = event.inputType;
        start = performance.now();
        queueMicrotask(finish);
      }, { capture: true, once: true });
      const observer = new MutationObserver(finish);
      observer.observe(viewer, { subtree: true, childList: true });
    })()`);
    shortcut(key);
    await waitPage('trusted key removes the letter and restores the reusable caret', 'window.mermaidDelete');
    assert.equal(await exact(), expected(''));
    const row = await page('window.mermaidDelete');
    assert.equal(row.inputType, key === 'Delete' ? 'deleteContentForward' : 'deleteContentBackward');
    rows.push({ key, ...row });
  }
  fs.writeFileSync(path.join(evidence, 'mermaid-delete.json'), JSON.stringify(rows, null, 2));
  await screenshot('visual-mermaid-delete-gap.png');
  await click(action('undo'));
  await waitPage('Undo restores the paragraph', settled(expected('x')));
  assert.equal(await exact(), expected('x'));
  await click(action('redo'));
  await waitPage('Redo restores the erased source', settled(expected('')));
  assert.equal(await exact(), expected(''));
  await save(expected(''), file);
  const mounted = rows.every(row => row.renders === 0 && row.retained);
  console.log('PASS Mermaid Delete reopens the exact gap and Save preserves all other bytes');
  console.log(`${mounted ? 'PASS' : 'FAIL'} Mermaid Delete retains both diagrams and the image without redrawing`);
  console.log(`=== ${mounted ? '2 passed, 0 failed' : '1 passed, 1 failed'} ===`);
  return Number(!mounted);
}

async function runOwners() {
  const secondFile = path.join(evidence, 'second.md');
  const secondSource = original.replace('Visual fixture', 'Second fixture');
  fs.writeFileSync(secondFile, secondSource);
  const activeTab = () => page('window.CustomTabs.getActiveTab().id');
  const selectTab = id => click(`.tab[data-tab-id="${id}"]`);
  const visual = name => `document.querySelector(${q(`${input} h1`)})?.textContent === ${q(name)} &&
    document.querySelector(${q(input)}).getClientRects().length`;
  const paragraph = `${input} p`;
  const firstDraft = original.replace('Some words.', 'Sozme words.');
  const secondDraft = secondSource.replace('Opaque text', 'Opaque draft text');

  await open(filename, 'Visual fixture');
  const first = await activeTab();
  await open(secondFile, 'Second fixture');
  const second = await activeTab();
  assert.notEqual(first, second, 'the real file opens created distinct owners');
  await selectTab(first);
  await waitPage('first tab selected before editing', visual('Visual fixture'));
  await selectText(paragraph, 2);
  await win.webContents.insertText('z');
  await assertExact('first tab owns its unsaved Visual edit', firstDraft);
  await selectTab(second);
  await waitPage('second tab selected with an unsaved first-tab draft', visual('Second fixture'));
  await assertExact('second tab has independent source before editing', secondSource);

  await click(action('advanced'));
  await waitPage('second tab Advanced preview', `markdownEditor.getClientRects().length &&
    viewer.querySelector('h1')?.textContent === 'Second fixture'`);
  await page(`(() => {
    const offset = markdownEditor.value.indexOf('Opaque text');
    if (offset < 0) throw new Error('Second tab Advanced edit anchor missing');
    markdownEditor.focus();
    markdownEditor.setSelectionRange(offset + 6, offset + 6);
    markdownEditor.addEventListener('input', () => {
      window.previewAtVisualReturn = { pending: previewDebounceTimer !== null };
      document.getElementById('exitEditBtn').click();
      window.previewAtVisualReturn.cancelled = previewDebounceTimer === null;
    }, { once: true });
  })()`);
  await win.webContents.insertText(' draft');
  await waitPage('Visual returns while the Advanced preview was pending', visual('Second fixture'));
  assert.deepEqual(await page('window.previewAtVisualReturn'), { pending: true, cancelled: true });
  await assertExact('cancelled Advanced preview does not lose the exact mixed-EOL draft', secondDraft);

  await selectTab(first);
  await waitPage('first tab Visual ownership restored', visual('Visual fixture'));
  await assertExact('reselection does not adopt the second tab draft', firstDraft);
  await page(`(() => {
    const tracking = assertFileTrackingOwnership;
    window.visualRefusalCount = 0;
    assertFileTrackingOwnership = function (file, active, options) {
      if (file === ${q(secondFile)} && options?.ownerTabId === ${q(second)}) {
        window.visualRefusalCount++;
        return { accepted: false };
      }
      return tracking.apply(this, arguments);
    };
    window.restoreVisualTracking = () => { assertFileTrackingOwnership = tracking; };
  })()`);
  try {
    await openOwnedDuplicate('Mermaid');
    await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> Uncommitted'`);
    await page(`window.CustomTabs.switchToTab(${q(second)})`);
    await waitPage('the real tab switch received the injected tracking refusal',
      `window.visualRefusalCount === 1 && window.CustomTabs.getActiveTab().id === ${q(first)}`);
    await waitPage('refused selection restores the prior Visual owner', visual('Visual fixture'));
    await assertExact('refused selection leaves the prior exact draft intact', firstDraft);
    assert.equal(await page(`mermaidTemplateOverlay.classList.contains('visible')`), false,
      'a refused tracking switch must not leave an invalid dialog looking writable');
  } finally { await page('window.restoreVisualTracking()'); }

  await selectText(paragraph, 3);
  await win.webContents.insertText('q');
  await assertExact('the restored Visual owner still accepts native typing', firstDraft.replace('Sozme', 'Sozqme'));
  shortcut('Z', 'control');
  await assertExact('Undo after refusal stays in the first tab', firstDraft);
  await save(firstDraft);
  assert.deepEqual(fs.readFileSync(secondFile), Buffer.from(secondSource), 'first Save did not touch second disk path');

  await selectTab(second);
  await waitPage('second tab Visual ownership restored', visual('Second fixture'));
  await assertExact('second tab retains its unsaved Advanced draft', secondDraft);
  await click(action('undo'));
  await assertExact('second tab Undo sees only the Advanced edit', secondSource);
  await click(action('redo'));
  await assertExact('second tab Redo restores the exact Advanced draft', secondDraft);
  await save(secondDraft, secondFile);
  assert.deepEqual(fs.readFileSync(filename), Buffer.from(firstDraft), 'second Save did not touch first disk path');

  const staleDialogs = [];
  await openOwnedDuplicate('Table');
  await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
  await win.webContents.insertText('Must remain uncommitted');
  assert.equal(await page(`document.querySelector('#tableCellGrid tbody [contenteditable=true]').textContent`),
    'Must remain uncommitted');
  // Both overlays bar a pointer click on the tab strip. Drive the actual tab
  // selection entry point to exercise ownership without bypassing admission.
  await page(`window.CustomTabs.switchToTab(${q(first)})`);
  await waitPage('first tab selected while second tab Table was open', visual('Visual fixture'));
  if (await page('tableCellDialog.open')) {
    staleDialogs.push('Table');
    await click('#tableCellCancel');
  } else console.log('PASS accepted tab switch dismisses the contextual Table dialog');
  await assertExact('uncommitted second-tab Table text never reaches the first tab', firstDraft);

  await openOwnedDuplicate('Mermaid');
  await withParkedMermaidValidation('flowchart LR\n  A --> WrongOwner', async () => {
    await page(`window.CustomTabs.switchToTab(${q(second)})`);
    await waitPage('second tab selected during first-tab Mermaid validation', visual('Second fixture'));
    if (await page(`mermaidTemplateOverlay.classList.contains('visible')`)) {
      staleDialogs.push('Mermaid');
      await click('#mermaidTemplateCancelBtn');
    } else console.log('PASS accepted tab switch dismisses the contextual Mermaid dialog');
    await openOwnedDuplicate('Mermaid');
    await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> CurrentOwner'`);
    await click('#mermaidTemplateInsertBtn');
    const target = secondDraft.lastIndexOf(diagram);
    assert.ok(target > secondDraft.indexOf(diagram), 'the expected Mermaid edit targets the second duplicate');
    await assertExact('the current dialog can update while the old validation is pending',
      secondDraft.slice(0, target) + diagram.replace('A --> B', 'A --> CurrentOwner') +
        secondDraft.slice(target + diagram.length));
    await click(action('undo'));
    await assertExact('only the current dialog created an Undo step', secondDraft);
    await openOwnedDuplicate('Mermaid');
    await waitPage('later dialog has a valid preview before the stale failure',
      'visualMermaidContext?.isCurrent() && !!mermaidTemplatePreviewEl.firstElementChild?.shadowRoot?.querySelector("svg")');
  }, true);
  assert.equal(await page(`mermaidTemplatePreviewEl.firstElementChild?.shadowRoot?.querySelector('svg')?.textContent.includes('Retired Visual submission') ||
    !!mermaidTemplatePreviewEl.querySelector('.mermaid-preview-error')`), false);
  await click('#mermaidTemplateCancelBtn');
  await assertExact('a failed first-tab Mermaid validation cannot change the second tab', secondDraft);

  await openOwnedDuplicate('Mermaid');
  const laterDraft = 'flowchart LR\n  A --> LaterDraft';
  await withParkedMermaidValidation('flowchart LR\n  A --> EarlierDraft', async () => {
    await page(`mermaidTemplateCode.value = ${q(laterDraft)}`);
  });
  await assertExact('pending validation cannot apply superseded dialog text', secondDraft);
  assert.equal(await page('mermaidTemplateOverlay.classList.contains("visible") && mermaidTemplateCode.value'),
    laterDraft, 'the newer draft remains available for submission');
  await click('#mermaidTemplateCancelBtn');

  const reloadOwner = await page('window.CustomTabs.getActiveDocumentIdentity(currentFilePath, getReloadRequestSession())');
  const reloadBefore = await page('window.CustomTabs.__reloadState()');
  assert.ok(reloadOwner?.documentRef, 'the refused reload starts with a real document identity');
  await openOwnedDuplicate('Mermaid');
  const reload = await page(`(() => {
    const select = window.selectStagedFileReload;
    const before = window.getLatestReloadRequestSequence(currentFilePath);
    if (!visualMermaidContext?.isCurrent() || typeof select !== 'function')
      throw new Error('Expected a live Mermaid dialog and native reload admission');
    window.visualReloadRefusals = 0;
    window.selectStagedFileReload = () => { window.visualReloadRefusals++; return { accepted: false }; };
    window.restoreVisualReload = () => { window.selectStagedFileReload = select; };
    return { requested: window.requestCurrentFileReload(),
      advanced: window.getLatestReloadRequestSequence(currentFilePath) > before,
      visible: mermaidTemplateOverlay.classList.contains('visible') };
  })()`);
  try {
    assert.deepEqual(reload, { requested: true, advanced: true, visible: false });
    await waitPage('the native reload result actually reaches the injected refusal',
      `window.visualReloadRefusals === 1 && window.CustomTabs.__reloadState().rejectedCount === ${reloadBefore.rejectedCount + 1} &&
       window.CustomTabs.__reloadState().rejectedWhy === 'tracking-selection-refused'`);
    assert.equal(await page('window.CustomTabs.__reloadState().acceptedSequence'), reloadBefore.acceptedSequence);
    assert.deepEqual(await page('window.CustomTabs.getActiveDocumentIdentity(currentFilePath, getReloadRequestSession())'),
      reloadOwner, 'a tracking refusal does not install a new document lifetime');
    await assertExact('refused reload preserves the dialog owner and its exact draft', secondDraft);
  } finally { await page('window.restoreVisualReload()'); }
  assert.deepEqual(fs.readFileSync(filename), Buffer.from(firstDraft));
  assert.deepEqual(fs.readFileSync(secondFile), Buffer.from(secondDraft));
  assert.deepEqual(staleDialogs, [], 'accepted owner changes must dismiss outgoing Visual dialogs');
  await screenshot('owners.png');
  console.log('PASS two real tab owners retained isolated draft, history and Save receipts');
}

async function runAdvancedSave() {
  await open(filename, 'Visual fixture');
  await click(action('advanced'));
  await waitPage('Advanced before immediate Save', `markdownEditor.getClientRects().length &&
    saveButton.getClientRects().length && viewer.querySelector('h1')?.textContent === 'Visual fixture'`);
  const expected = original.replace('Visual fixture', 'Visual pending fixture');
  await save(expected, filename, async () => {
    await page(`(() => {
      const start = markdownEditor.value.indexOf('Visual fixture');
      if (start < 0 || previewDebounceTimer !== null) throw new Error('Expected the settled starting preview');
      markdownEditor.focus();
      const insert = start + 'Visual'.length;
      markdownEditor.setSelectionRange(insert, insert);
      markdownEditor.addEventListener('input', () => {
        window.advancedSaveBeforePreview = previewDebounceTimer !== null &&
          viewer.querySelector('h1')?.textContent === 'Visual fixture';
        saveButton.click();
        window.advancedSaveRequestId = [...pendingSaves.keys()][0];
      }, { once: true });
    })()`);
    await win.webContents.insertText(' pending');
    assert.equal(await page('window.advancedSaveBeforePreview'), true,
      'the real Advanced Save ran with a pending preview that still displayed the original heading');
    return page('window.advancedSaveRequestId');
  });
  await waitPage('saved Advanced draft reaches the preview', `viewer.querySelector('h1')?.textContent === 'Visual pending fixture'`);
  await screenshot('advanced-pending-save.png');
  await click('#exitEditBtn');
  await waitPage('saved source returns to Visual', `document.querySelector(${q(`${input} h1`)})?.textContent === 'Visual pending fixture'`);
  await assertExact('Save while Advanced preview was pending preserves the exact Visual draft', expected);
  await selectText(`${input} p`, 2);
  await win.webContents.insertText('z');
  await assertExact('the restored Visual surface admits a native edit against the saved exact draft',
    expected.replace('Some words.', 'Sozme words.'));
  await click(action('undo'));
  await assertExact('Visual Undo restores the exact Advanced Save checkpoint', expected);
  assert.deepEqual(fs.readFileSync(filename), Buffer.from(expected), 'Visual Undo does not rewrite the saved bytes');
  await screenshot('advanced-save-back-visual.png');
}

async function runComposition() {
  const paragraph = `${input} p`;
  const text = () => page(`document.querySelector(${q(paragraph)})?.textContent`);
  const snapshot = () => page(`({
    source: window.CustomTabs.snapshotExactEditorContent(), history: historySnapshot(),
    save: getPendingSaveStatus(), mode: editorModeRevision, owner: fileOpenSequence,
    visualOwner: visualSurface.owner,
    advanced: !!markdownEditor.getClientRects().length, dirty: hasUnsavedChanges
  })`);
  const draft = original.replace('Some words.', 'Sozme words.');

  await page(`(() => {
    window.visualCompositionEvents = [];
    window.visualCompositionErrors = [];
    window.addEventListener('error', event => {
      window.visualCompositionErrors.push(event.error?.message ?? event.message);
      if (event.error?.message === 'composition error sentinel') event.preventDefault();
    });
    setTimeout(() => { throw new Error('composition error sentinel'); }, 0);
    for (const type of ['compositionstart', 'compositionupdate', 'compositionend', 'beforeinput', 'input', 'blur', 'keydown']) {
      document.addEventListener(type, event => {
        if (event.target.closest(${q(input)})) {
          window.visualCompositionEvents.push({ type, data: event.data, trusted: event.isTrusted,
            inputType: event.inputType, composing: event.isComposing, key: event.key,
            ctrl: event.ctrlKey, shift: event.shiftKey,
            inView: !!event.data && event.target.textContent.includes(event.data) });
        }
      }, true);
    }
  })()`);
  await waitPage('the composition error sentinel observes an actual renderer exception',
    `window.visualCompositionErrors.length === 1 && window.visualCompositionErrors[0] === 'composition error sentinel'`);
  const events = () => page('window.visualCompositionEvents');
  const delivered = data => wait(`trusted Chromium preedit input ${q(data)}`, async () =>
    (await events()).some(event => event.type === 'input' && event.inputType === 'insertCompositionText' &&
      event.data === data && event.trusted && event.composing && event.inView));
  const cdp = win.webContents.debugger;
  const setComposition = text => cdp.sendCommand('Input.imeSetComposition', {
    text, selectionStart: text.length, selectionEnd: text.length,
  });
  cdp.attach();
  try {
    for (const { name, first, update, completion } of [
      { name: 'cancel', first: '\u304b', update: '\u304bA\u5b57', completion: '' },
      { name: 'complete', first: '\ud55c', update: '\ud55cZ\u5b57', completion: '\ud55cZ\u5b57' },
    ]) {
      const file = path.join(evidence, `composition-${name}.md`);
      fs.writeFileSync(file, original);
      await open(file, 'Visual fixture');
      await selectText(paragraph, 2);
      await win.webContents.insertText('z');
      await assertExact(`${name}: ordinary input creates an unsaved exact draft`, draft);
      await win.webContents.insertText('q');
      await assertExact(`${name}: second edit establishes a Redo branch`, draft.replace('Sozme', 'Sozqme'));
      shortcut('Z', 'control');
      await assertExact(`${name}: Undo restores the composition baseline`, draft);
      const baseline = await snapshot();
      assert.ok(baseline.history.undo.length && baseline.history.redo.length && baseline.dirty &&
        !baseline.advanced && !baseline.save.pending && baseline.visualOwner === baseline.owner);

      await selectText(paragraph, 3);
      await page('window.visualCompositionEvents.length = 0');
      await setComposition(first);
      await waitPage(`${name}: composition is guarded`, 'visualSurface.composing');
      await delivered(first);
      assert.deepEqual(await snapshot(), baseline, `${name}: composition start cannot adopt source`);

      await setComposition(update);
      await delivered(update);
      await click(action('save'));
      await click(action('advanced'));
      await page('changeCurrentDocumentEditor(true)');
      assert.equal(await page('saveMarkdownFile() === null'), true, 'the host Save entry point refused');
      assert.equal(await page('visualSurface.composing'), true);
      assert.deepEqual(await snapshot(), baseline, `${name}: active composition changed host state`);
      assert.deepEqual(fs.readFileSync(file), Buffer.from(original));
      if (completion) await screenshot('composition-guard.png');

      const settleFrom = (await events()).length;
      let blurFrom = null, syntheticEnd = null;
      if (completion) {
        await cdp.sendCommand('Input.insertText', { text: completion });
      } else {
        await setComposition('');
      }
      await frame();
      const settlement = (await events()).slice(settleFrom);
      const ends = settlement.filter(event => event.type === 'compositionend').map(event => event.data);
      const inserts = settlement.filter(event => event.type === 'beforeinput' &&
        event.inputType === 'insertText' && event.trusted && !event.composing).map(event => event.data);
      assert.ok(!settlement.some(event => event.type === 'input' &&
        event.inputType === 'insertText' && !event.composing), 'settlement cannot apply ordinary input to the guarded host');
      if (completion) assert.ok(ends.includes(completion) || inserts.includes(completion), JSON.stringify(settlement));
      else assert.deepEqual(inserts, [], 'cancellation cannot deliver ordinary insertText');

      if (!settlement.some(event => event.type === 'compositionend' && event.trusted)) {
        assert.equal(await page('visualSurface.composing'), true,
          `${name}: ordinary input cannot settle an IME episode without compositionend`);
        syntheticEnd = (await events()).length;
        await page(`document.querySelector(${q(input)}).dispatchEvent(new CompositionEvent('compositionend'))`);
        await frame();
        assert.equal(await page('visualSurface.composing'), true, 'an untrusted end cannot release the guard');
        const lateFrom = (await events()).length;
        await win.webContents.insertText('R');
        await wait(`${name}: delivered an ordinary insert during the latched IME episode`, async () =>
          (await events()).slice(lateFrom).some(event => event.type === 'beforeinput' && event.data === 'R' &&
            event.inputType === 'insertText' && event.trusted && !event.composing));
        assert.ok(!(await events()).slice(lateFrom).some(event => event.type === 'input' && event.data === 'R'),
          'guarded ordinary beforeinput must not mutate the rendered host');
        await frame();
        assert.equal(await page('visualSurface.composing'), true, 'a later ordinary insert cannot release the guard');
        assert.deepEqual(await snapshot(), baseline, `${name}: later ordinary input changed host state`);
        for (const [key, command] of [['z', 'Undo'], ['y', 'Redo']]) {
          const from = (await events()).length;
          shortcut(key.toUpperCase(), 'control');
          await wait(`${name}: delivered the ordinary ${command} shortcut to the guarded view`, async () =>
            (await events()).slice(from).some(event => event.type === 'keydown' && event.key === key &&
              event.ctrl && event.trusted && !event.composing));
          assert.deepEqual(await snapshot(), baseline, `${name}: ${command} shortcut changed guarded source or history`);
        }
        blurFrom = (await events()).length;
        shortcut('Tab', ...(name === 'complete' ? ['shift'] : []));
        await wait(`${name}: delivered an ordinary Tab to leave the guarded view`, async () =>
          (await events()).slice(blurFrom).some(event => event.type === 'keydown' && event.key === 'Tab' &&
            event.trusted && !event.composing && event.shift === (name === 'complete')));
        assert.equal(await page('document.activeElement.dataset.action'), 'advanced', 'Tab must reach a stable recovery control');
      }
      await waitPage(`${name}: editor settled`, '!visualSurface.composing');
      assert.deepEqual(await page('window.visualCompositionErrors.slice(1)'), [],
        `${name}: settling ordinary prose IME emits no renderer exception`);
      const observed = await events();
      // Some Chromium builds label CDP settlement untrusted. Only the exact
      // settlement payload and our separately injected empty end are allowed.
      assert.ok(observed.every((event, index) => event.trusted || event.type === 'compositionend' && (
        index >= settleFrom && index < settleFrom + settlement.length && event.data === completion ||
        index === syntheticEnd && event.data === '')), JSON.stringify(observed));
      const started = observed.findIndex(event => event.type === 'compositionstart');
      const initial = observed.findIndex(event => event.type === 'compositionupdate' && event.data === first);
      const updated = observed.findIndex(event => event.type === 'compositionupdate' && event.data === update);
      assert.ok(started >= 0 && started < initial && initial < updated, JSON.stringify(observed));
      const recoveredOnBlur = blurFrom !== null && observed.slice(blurFrom).some(event => event.type === 'blur');
      if (blurFrom !== null) {
        assert.ok(recoveredOnBlur, 'fallback must deliver a trusted blur to the Visual view');
        assert.equal(await page('document.activeElement.dataset.action'), 'advanced', 'recovery must not steal focus');
      }
      assert.deepEqual(await snapshot(), baseline, `${name}: settlement changed host state`);
      assert.equal(await text(), 'Sozme words.');
      assert.deepEqual(fs.readFileSync(file), Buffer.from(original));
      console.log(`PASS Chromium composition ${name}: source/history/Save/Advanced unchanged; ` +
        `compositionend=${q(ends)}, ordinaryInsert=${q(inserts)}, recoveredOnBlur=${recoveredOnBlur}`);

      if (recoveredOnBlur) await selectText(paragraph, 3);
      else assert.equal(await page(`document.activeElement === document.querySelector(${q(paragraph)}) &&
        document.activeElement.isContentEditable && visualSurface?.owner === fileOpenSequence`),
        true, `${name}: settlement must retain focus for the next native edit`);
      await win.webContents.insertText('\u5b57');
      await assertExact(`${name}: native input works before changing presentation`, draft.replace('Sozme', 'Soz\u5b57me'));
      shortcut('Z', 'control');
      await assertExact(`${name}: native Undo restores the exact pre-composition draft`, draft);
      await click(action('advanced'));
      await waitPage('Advanced opens after composition has settled', `markdownEditor.getClientRects().length &&
        viewer.querySelector('h1')?.textContent === 'Visual fixture'`);
      await assertExact('Advanced gets the exact pre-composition draft', draft);
      await click('#exitEditBtn');
      await waitPage('Visual returns after composition', `document.querySelector(${q(paragraph)})?.textContent === 'Sozme words.'`);
      await save(draft, file);
    }

    const first = path.join(evidence, 'composition-owner.md');
    const second = path.join(evidence, 'composition-other.md');
    const otherSource = original.replace('Visual fixture', 'Other fixture');
    fs.writeFileSync(first, original);
    fs.writeFileSync(second, otherSource);
    await open(first, 'Visual fixture');
    const firstTab = await page('CustomTabs.getActiveTab().id');
    await open(second, 'Other fixture');
    const secondTab = await page('CustomTabs.getActiveTab().id');
    assert.notEqual(firstTab, secondTab);
    await click(`.tab[data-tab-id="${firstTab}"]`);
    await waitPage('the first tab owns Visual before composing',
      `currentFilePath === ${q(first)} && visualSurface.owner === fileOpenSequence`);
    await selectText(paragraph, 2);
    await win.webContents.insertText('z');
    await assertExact('owner to be retired has an unsaved draft', draft);
    const retired = await snapshot();
    await page('visualCompositionEvents.length = 0');
    await setComposition('\ud558');
    await delivered('\ud558');
    assert.equal(await page('visualSurface.composing'), true);

    await page(`(() => {
      const editor = document.querySelector(${q(input)});
      document.getElementById('menuBtn').focus();
      editor.focus();
    })()`);
    await waitPage('blur recovery finishes after focus has already returned to Visual', '!visualSurface.composing');
    assert.equal(await page(`document.activeElement === document.querySelector(${q(input)})`),
      true, 'recovery must preserve focus already restored to Visual');
    assert.deepEqual(await snapshot(), retired);
    await selectText(paragraph, 3);
    await page('visualCompositionEvents.length = 0');
    await setComposition('\ud558');
    await delivered('\ud558');

    await page(`(() => {
      if (navigationHistory.length < 3) throw new Error('Need three real navigation entries');
      const index = navigationIndex;
      const request = requestHistoryNavigation;
      navigationIndex = 1;
      window.compositionNavigationRequests = [];
      requestHistoryNavigation = target => { compositionNavigationRequests.push(target); return false; };
      window.restoreCompositionNavigation = () => {
        requestHistoryNavigation = request;
        navigationIndex = index;
      };
    })()`);
    try {
      for (const [keyCode, key] of [['Left', 'ArrowLeft'], ['Right', 'ArrowRight']]) {
        shortcut(keyCode);
        await wait(`trusted ${key} reaches the composing editor`, async () =>
          (await events()).some(event => event.type === 'keydown' && event.key === key && event.trusted));
        assert.deepEqual(await page('compositionNavigationRequests'), [], `${key} must not request another document`);
        assert.deepEqual(await snapshot(), retired);
      }
    } finally { await page('restoreCompositionNavigation()'); }

    const restartedFrom = (await events()).length;
    const deferredFrames = await page(`(() => {
      const editor = document.querySelector(${q(paragraph)});
      const request = window.requestAnimationFrame;
      const deferred = [];
      window.requestAnimationFrame = callback => deferred.push(callback);
      try { document.getElementById('menuBtn').focus(); }
      finally { window.requestAnimationFrame = request; }
      editor.focus({ preventScroll: true });
      window.releaseVisualBlurFrame = () => {
        delete window.releaseVisualBlurFrame;
        deferred.forEach(callback => request.call(window, callback));
      };
      return deferred.length;
    })()`);
    try {
      assert.ok(deferredFrames > 0, 'blur schedules a callback captured by the frame hold');
      assert.ok((await events()).slice(restartedFrom).some(event => event.type === 'blur' && event.trusted),
        'the previous episode received a real blur before the next start');
      assert.equal(await page('visualSurface.composing'), true, 'the previous blur frame is still pending');
      await setComposition('\ud55c');
      await delivered('\ud55c');
      assert.ok((await events()).slice(restartedFrom).some(event => event.type === 'compositionstart' && event.trusted),
        'the second IME episode really starts before the delayed blur frame');
    } finally { await page('window.releaseVisualBlurFrame()'); }
    await frame();
    assert.equal(await page('visualSurface.composing'), true, 'the previous blur cannot release a newer IME episode');
    assert.deepEqual(await snapshot(), retired);

    const refused = await page(`CustomTabs.switchToTab(${q(secondTab)})`);
    const afterRefusal = await page(`({
      active: CustomTabs.getActiveTab().id,
      composing: visualSurface.composing,
    })`);
    assert.equal(refused, false, 'the programmatic switch must refuse active composition');
    assert.deepEqual(afterRefusal, { active: firstTab, composing: true });
    assert.deepEqual(await snapshot(), retired);
    console.log(`PASS composing switch refused: requested=${secondTab} active=${afterRefusal.active}`);

    await page(`document.getElementById('menuBtn').focus()`);
    await waitPage('the active owner settles composition before switching', '!visualSurface.composing');
    assert.deepEqual(await snapshot(), retired, 'composition settlement keeps the outgoing exact draft');
    await click(`.tab[data-tab-id="${secondTab}"]`);
    await waitPage('the second tab owns Visual after switching',
      `currentFilePath === ${q(second)} && visualSurface.owner === fileOpenSequence`);
    const next = await snapshot();
    assert.notEqual(next.visualOwner, retired.visualOwner);
    await assertExact('switching after composition does not leak preedit into the new owner', otherSource);
    assert.equal(await page('visualSurface.composing'), false);
    await selectText(paragraph, 2);
    await win.webContents.insertText('z');
    await assertExact('the new owner accepts ordinary edits', otherSource.replace('Some words.', 'Sozme words.'));
    await click(action('undo'));
    await assertExact('the new owner Undo stays in its own draft', otherSource);

    await click(`.tab[data-tab-id="${firstTab}"]`);
    await waitPage('the original composing owner is restored with a new view',
      `currentFilePath === ${q(first)} && visualSurface.owner === fileOpenSequence && !visualSurface.composing`);
    await assertExact('the retired IME episode did not change its original draft', draft);
    assert.deepEqual((await snapshot()).history, retired.history);
    assert.deepEqual(fs.readFileSync(first), Buffer.from(original));
    assert.deepEqual(fs.readFileSync(second), Buffer.from(otherSource));
  } finally { cdp.detach(); }
  await screenshot('composition-recovered.png');
}

async function runEmpty() {
  const paragraph = `${input} > section > p`;
  for (const [name, source] of [['empty', ''], ['bom-only', '\uFEFF']]) {
    const file = path.join(evidence, `${name}.md`);
    fs.writeFileSync(file, source);
    await open(file);
    await assertExact(`${name}: opening preserves the empty source`, source);
    for (const letter of ['x', 'y']) {
      await page(`document.querySelector(${q(action('advanced'))}).focus()`);
      assert.equal(await page(`document.activeElement === document.querySelector(${q(action('advanced'))})`), true,
        `${name}: mouse placement must start outside the editor`);
      const { x, y } = await page(`(() => {
        const paragraph = document.querySelector(${q(paragraph)});
        if (!paragraph || paragraph.textContent || !paragraph.getClientRects().length)
          throw new Error('Empty visual paragraph is not a visible input target');
        const rect = paragraph.getBoundingClientRect();
        return { x: Math.ceil(rect.left + 3), y: Math.round(rect.top + rect.height / 2) };
      })()`);
      win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      await waitPage(`${name}: mouse placed a caret in the empty paragraph`, `(() => {
        const caret = getSelection();
        return document.activeElement === document.querySelector(${q(input)}) &&
          caret.isCollapsed && document.querySelector(${q(paragraph)}).contains(caret.anchorNode);
      })()`);
      await win.webContents.insertText(letter);
      await assertExact(`${name}: first character is an exact insertion`, source + letter);
      assert.equal(await page(`document.querySelector(${q(paragraph)})?.textContent`), letter);
      await save(source + letter, file);
      if (letter === 'x') await screenshot(`${name}-first-input.png`);
      shortcut('Z', 'control');
      await assertExact(`${name}: Undo restores the exact empty source`, source);
      assert.equal(await page(`document.querySelector(${q(paragraph)})?.textContent`), '');
    }
    await save(source, file);
    await screenshot(`${name}.png`);
  }
  const file = path.join(evidence, 'opaque-only.md');
  const source = '<aside style="color: red">Only opaque</aside>\r\n';
  fs.writeFileSync(file, source);
  await open(file);
  assert.deepEqual(await page(`Array.from(document.querySelector(${q(input)}).children, node => node.tagName)`),
    ['ASIDE']);
  await assertExact('opaque-only file did not acquire an editable paragraph', source);
  await save(source, file);
}

async function runKeyboard() {
  await open(filename, 'Visual fixture');
  const paragraph = `${input} p`;
  const nativeActivate = async name => {
    await page(`document.querySelector(${q(action(name))}).focus()`);
    assert.equal(await page(`document.activeElement === document.querySelector(${q(action(name))})`), true);
    shortcut('Space');
  };
  await selectText(paragraph, 0, 4);
  await page(`document.querySelector(${q(action('strong'))}).focus()`);
  shortcut('Tab');
  await waitPage('Tab moves from Bold to Italic', `document.activeElement === document.querySelector(${q(action('em'))})`);
  shortcut('Space');
  await assertExact('keyboard Italic targets the selection made inside Visual', original.replace('Some words.', '*Some* words.'));
  await waitPage('keyboard Italic keeps the edited paragraph focused with its exact selection', `(() => {
    const host = document.querySelector(${q(`${paragraph}[contenteditable=true]`)});
    const mark = host?.querySelector('em');
    const selection = getSelection();
    return mark?.textContent === 'Some' && document.activeElement === host && mark.contains(selection.anchorNode) &&
      mark.contains(selection.focusNode) && selection.toString() === 'Some';
  })()`);
  await screenshot('keyboard-italic-focus.png');
  await win.webContents.insertText('New');
  await assertExact('the retained selection accepts the next typing input', original.replace('Some words.', '*New* words.'));
  shortcut('Z', 'control');
  await assertExact('keyboard Undo restores the selected italic text', original.replace('Some words.', '*Some* words.'));
  shortcut('Z', 'control');
  await assertExact('keyboard Undo restores the original formatting', original);

  const block = '```\r\nSome words.\r\n```';
  const draft = body => original.replace('Some words.', body);
  await selectText(paragraph, 4);
  await nativeActivate('code');
  await waitPage('keyboard Code opens the language chooser', `!!document.querySelector('.wysiwyg-fields[open] select')`);
  await page(`document.querySelector('.wysiwyg-fields[open] button[type="submit"]').focus()`);
  // Native dialog submission also needs the character event.
  for (const type of ['keyDown', 'char', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: 'Enter' });
  await assertExact('keyboard Code block converts only the active section', draft(block));
  const code = `${input} pre > code`;
  await waitPage('the rendered code host includes its display newline',
    `document.querySelector(${q(code)})?.textContent === ${q('Some words.\n')}`);
  await selectText(code, 4);
  shortcut('Enter');
  const multiline = draft(block.replace('Some words.', 'Some\r\n words.'));
  await assertExact('Enter in code adds a literal line break instead of splitting the block', multiline);
  await win.webContents.insertText('X');
  await assertExact('literal code input populated the history witness', multiline.replace('Some\r\n words.', 'Some\r\nX words.'));
  shortcut('Z', 'control');
  await assertExact('Undo restores multiline code and leaves Redo available', multiline);
  const beforeConversion = await page('historySnapshot()');
  assert.ok(beforeConversion.undo.length && beforeConversion.redo.length);
  const status = q(`${v} [role="status"]`);
  await selectText(code, 1);
  await style('h2');
  await waitPage('heading Style explains how to convert multiline code', `document.querySelector(${status})
    .textContent.includes('Use Advanced to convert multiline code')`);
  await assertExact('heading Style does not flatten code lines', multiline);
  assert.deepEqual(await page('historySnapshot()'), beforeConversion);
  assert.equal(await page(`document.querySelector(${q(code)})?.textContent`), 'Some\n words.\n');
  await screenshot('keyboard-code.png');
  await style('paragraph');
  await waitPage('Text opens a paragraph caret after code', `(() => {
    const pre = document.querySelector(${q(code)})?.parentElement;
    const root = readingGeneratedContainers.get(pre)?.wrapper ?? pre;
    const gap = document.activeElement, selection = getSelection();
    return gap.matches('.wysiwyg-gap') && root?.nextElementSibling === gap &&
      selection.isCollapsed && gap.contains(selection.anchorNode);
  })()`);
  await assertExact('Text keeps multiline code intact', multiline);
  assert.deepEqual(await page('historySnapshot()'), beforeConversion);
  await click(action('advanced'));
  await waitPage('Advanced shows the original fenced draft', `markdownEditor.getClientRects().length &&
    markdownEditor.value.includes(${q('```\nSome\n words.\n```')})`);
  await assertExact('Advanced gets the multiline code unchanged without an Undo', multiline);
  await click('#exitEditBtn');
  await waitPage('Visual returns with both literal code lines', `(() => {
    const block = document.querySelector(${q(code)});
    return block?.getClientRects().length && block.textContent === ${q('Some\n words.\n')};
  })()`);
  await assertExact('Visual round trip preserves the original exact multiline draft', multiline);
  assert.deepEqual(await page('historySnapshot()'), beforeConversion);
  await click(action('undo'));
  await assertExact('Undo restores the single-line code block', draft(block));
  await click(action('undo'));
  await assertExact('Undo restores the paragraph before conversion', original);

  for (const [command, tag, first, second] of [['bullet', 'ul', '-', '-'], ['ordered', 'ol', '1.', '2.']]) {
    const item = index => `${input} ${tag} > li:nth-child(${index})[contenteditable=true]`;
    await selectText(paragraph, 'Some words.'.length);
    await nativeActivate(command);
    await assertExact(`${command}: keyboard toolbar creates a flat list`, draft(`${first} Some words.`));
    await selectText(item(1), 'Some words.'.length);
    shortcut('Enter');
    await assertExact(`${command}: Enter appends an empty item`, draft(`${first} Some words.\r\n${second}`));
    assert.equal(await page(`document.querySelector(${q(item(2))})?.textContent`), '');
    await win.webContents.insertText('B');
    await assertExact(`${command}: caret accepts input in the new item`, draft(`${first} Some words.\r\n${second} B`));
    shortcut('Backspace');
    await assertExact(`${command}: Backspace deletes only the new item text`, draft(`${first} Some words.\r\n${second}`));
    shortcut('Z', 'control');
    await assertExact(`${command}: Undo restores the Backspace deletion`, draft(`${first} Some words.\r\n${second} B`));
    await screenshot(`keyboard-${command}.png`);
    shortcut('Z', 'control');
    await assertExact(`${command}: Undo removes item input`, draft(`${first} Some words.\r\n${second}`));
    shortcut('Z', 'control');
    await assertExact(`${command}: Undo removes the item`, draft(`${first} Some words.`));
    shortcut('Z', 'control');
    await assertExact(`${command}: Undo restores the original section`, original);

    await selectText(paragraph, 'Some words.'.length);
    await nativeActivate(command);
    await assertExact(`${command}: fresh flat list for boundary Backspace`, draft(`${first} Some words.`));
    await selectText(item(1), 'Some words.'.length);
    shortcut('Enter');
    await assertExact(`${command}: Enter appends the boundary item`, draft(`${first} Some words.\r\n${second}`));
    assert.equal(await page(`document.querySelector(${q(item(2))}).contains(getSelection().anchorNode) &&
      getSelection().isCollapsed`), true);
    shortcut('Backspace');
    await assertExact(`${command}: Backspace removes the empty trailing item`, draft(`${first} Some words.`));
    await waitPage(`${command}: Backspace exits to a caret just after the list`, `(() => {
      const gap = document.activeElement, list = document.querySelector(${q(item(1))})?.parentElement;
      const { anchorNode, isCollapsed } = getSelection();
      return gap.matches('.wysiwyg-gap') && list?.nextElementSibling === gap &&
        isCollapsed && gap.contains(anchorNode);
    })()`);
    await screenshot(`keyboard-${command}-tail-deleted.png`);
    shortcut('Z', 'control');
    await assertExact(`${command}: one Undo restores the empty trailing item`, draft(`${first} Some words.\r\n${second}`));
    await click(action('undo'));
    await assertExact(`${command}: undoing Enter removes the empty item`, draft(`${first} Some words.`));
    await click(action('undo'));
    await assertExact(`${command}: undoing list creation restores the original section`, original);
  }
  await save(original);

  const seam = path.join(evidence, 'list-seam.md');
  const seamSource = '\uFEFF# List seam\r\n\r\n- Alpha\r-\nNext paragraph.\r\n\r\nKeep <u>this</u> exact.\n';
  fs.writeFileSync(seam, seamSource);
  await open(seam, 'List seam');
  const emptyTail = `${input} ul > li:nth-child(2)[contenteditable=true]`;
  const point = await page(`(() => {
    const item = document.querySelector(${q(emptyTail)});
    if (!item || item.textContent) throw new Error('Missing empty list tail');
    const rect = item.getBoundingClientRect();
    return { x: Math.ceil(rect.left + 3), y: Math.round(rect.top + rect.height / 2) };
  })()`);
  win.webContents.sendInputEvent({ type: 'mouseDown', ...point, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: 1 });
  await waitPage('native caret in the empty item before a single newline', `document.querySelector(${q(emptyTail)})
    .contains(getSelection().anchorNode) && getSelection().isCollapsed`);
  await frame();
  shortcut('Backspace');
  await assertExact('Backspace keeps a blank separator without consuming the following LF',
    seamSource.replace('- Alpha\r-\n', '- Alpha\r\n\n'));
  await waitPage('the rendered list ends before the independent following paragraph', `(() => {
    const exact = window.CustomTabs.snapshotExactEditorContent();
    if (readingRenderCompletion || visualRendered?.source !== exact) return false;
    const list = viewer.querySelector('ul');
    let following = list?.nextElementSibling;
    if (following?.matches('.wysiwyg-gap')) following = following.nextElementSibling;
    return list?.children.length === 1 && list.firstElementChild.textContent === 'Alpha' &&
      following?.matches('p[contenteditable=true]') && following.textContent === 'Next paragraph.';
  })()`);
  await screenshot('keyboard-list-seam.png');
  shortcut('Z', 'control');
  await assertExact('one Undo restores the authored single-newline list seam', seamSource);
  await save(seamSource, seam);
}

async function runContextToolbar() {
  const source = original.slice(0, original.lastIndexOf(diagram) + diagram.length);
  fs.writeFileSync(filename, source);
  await open(filename, 'Visual fixture');
  const selected = index => `${input} aside:nth-of-type(${index}).ProseMirror-selectednode`;
  const status = `${v} [role="status"]`;
  const selectCard = async index => {
    await pointer(`${input} aside:nth-of-type(${index}) > strong`);
    await waitPage(`native click selected card ${index}`, `!!document.querySelector(${q(selected(index))})`);
  };

  await selectCard(2);
  await click(action('Mermaid'));
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), 'Select a Mermaid card or a writable section.');
  assert.equal(await page("mermaidTemplateOverlay.classList.contains('visible')"), false);
  console.log('PASS selected Table rejects the mismatched Mermaid command');
  await page(`document.querySelector(${q(action('code'))}).focus()`);
  shortcut('Tab');
  await waitPage('Tab focused Table while preserving the selected card', `document.activeElement ===
    document.querySelector(${q(action('Table'))}) && !!document.querySelector(${q(selected(2))})`);
  console.log('PASS native Tab preserves the selected second Table card');
  shortcut('Space');
  await waitPage('toolbar Table opens the selected second duplicate', `tableCellDialog.open &&
    tableCellSession?.mode === TableCellMode.UPDATE_TABLE &&
    tableCellSession.model.view.offsets[tableCellSession.target.table.start] === ${source.lastIndexOf(table)}`, 3000);
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), '',
    'successful contextual activation clears the previous refusal');
  await screenshot('context-toolbar-table.png');
  await click('#tableCellCancel');
  await assertExact('opening selected Table leaves exact source untouched', source);

  await selectCard(4);
  await pointer(action('Mermaid'));
  await waitPage('toolbar Mermaid opens the selected final duplicate', `mermaidTemplateOverlay.classList.contains('visible') &&
    mermaidDialogMode === 'edit' && visualMermaidContext?.range.from === ${source.lastIndexOf(diagram)} &&
    mermaidTemplateCode.value === 'flowchart LR\\n  A --> B'`, 3000);
  await waitPage('Mermaid preview and open transition settled', `mermaidTemplatePreviewEl.firstElementChild?.shadowRoot?.querySelector('svg') &&
    mermaidTemplateOverlay.getAnimations({ subtree: true }).every(animation => animation.playState === 'finished')`);
  await screenshot('context-toolbar-mermaid.png');
  await click('#mermaidTemplateCancelBtn');
  await assertExact('opening selected Mermaid leaves exact source untouched', source);

  await page(`(() => {
    const heading = document.querySelector(${q(`${input} h1`)}).firstChild;
    const prose = document.querySelector(${q(`${input} p`)}).firstChild;
    document.querySelector(${q(input)}).focus();
    getSelection().setBaseAndExtent(heading, 1, prose, 1);
  })()`);
  await frame();
  await click(action('Table'));
  assert.equal(await page(`document.querySelector(${q(status)}).textContent`), 'Select a Table card or a writable section.');
  assert.equal(await page('tableCellDialog.open'), false);
  await assertExact('cross-section selection cannot open a contextual editor', source);
}

async function runDialogFocus() {
  const failures = [];
  const tableCell = '#tableCellGrid tbody [contenteditable=true]';
  const assertFocus = async (kind, label, image, owner) => {
    await frame();
    try {
      assert.equal(await page(`viewer.isConnected && document.hasFocus() &&
        window.CustomTabs.getActiveTab().id === ${q(owner)} && visualSurface?.owner === fileOpenSequence`), true,
      `${label}: the live Visual editor must belong to the active focused tab`);
      await assertRenderedContextFocus(kind);
      console.log(`PASS ${label}`);
    } catch (error) {
      console.log(`FAIL ${label}`);
      failures.push(new Error(label, { cause: error }));
    }
    await screenshot(image);
  };
  const replaceLast = (source, block, replacement) => {
    const index = source.lastIndexOf(block);
    assert.ok(index > source.indexOf(block), 'fixture contains a second identical block');
    return source.slice(0, index) + replacement + source.slice(index + block.length);
  };
  const secondFile = path.join(evidence, 'focus-second.md');
  const secondSource = original.replace('Visual fixture', 'Focus second owner');
  fs.writeFileSync(secondFile, secondSource);
  const tabId = () => page('window.CustomTabs.getActiveTab().id');
  await open(filename, 'Visual fixture');
  const first = await tabId();
  await openOwnedDuplicate('Table');
  await selectText(tableCell, 0, 4);
  await win.webContents.insertText('Second');
  const tableDraft = replaceLast(original, table, table.replace('Same', 'Second'));
  await pointer('#tableCellUpdate');
  await waitPage('Table closes only after the actual update', '!tableCellDialog.open');
  await assertExact('pointer Table update changes only the second duplicate', tableDraft);
  await assertFocus('Table', 'pointer Table update returns focus to the first Visual owner', 'focus-table.png', first);
  await click(action('undo'));
  await assertExact('Table still creates one exact Undo step', original);

  const tableHistory = await page('historySnapshot()');
  await openOwnedDuplicate('Table');
  await selectText(tableCell, 0, 4);
  await win.webContents.insertText('Discard');
  assert.equal(await page(`document.querySelector(${q(tableCell)}).textContent`), 'Discard');
  assert.equal(await page(`(() => {
    const { left, top } = tableCellDialog.getBoundingClientRect();
    return left > 8 && top > 8 && document.elementFromPoint(8, 8) === tableCellDialog;
  })()`), true, 'the pointer targets the native Table backdrop, not a control');
  await pointerAt(8, 8);
  assert.equal(await page('tableCellDialog.open'), true, 'Table backdrop is not a dismissal');
  shortcut('Escape');
  await waitPage('native Escape cancels the Table dialog', '!tableCellDialog.open');
  assert.deepEqual(await page('historySnapshot()'), tableHistory);
  await assertExact('Table Escape leaves source and history unchanged', original);

  await open(secondFile, 'Focus second owner');
  const second = await tabId();
  assert.notEqual(first, second, 'two real files have separate owners');
  const mermaidHistory = await page('historySnapshot()');
  const mermaidGeneration = await page('renderGeneration');
  await openOwnedDuplicate('Mermaid');
  await page(`mermaidTemplateCode.value = 'invalid diagram'`);
  shortcut('Enter', 'control');
  await waitPage('Mermaid validation error remains in the same dialog', `visualMermaidContext?.isCurrent() &&
    !!mermaidTemplatePreviewEl.querySelector('.mermaid-preview-error') && document.activeElement === mermaidTemplateCode`);
  assert.deepEqual(await page('historySnapshot()'), mermaidHistory);
  await assertExact('rejected Mermaid validation leaves source and history unchanged', secondSource);
  await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> Discard'`);
  assert.equal(await page('document.elementFromPoint(8, 8) === mermaidTemplateOverlay'), true,
    'the pointer targets the Mermaid overlay outside its controls');
  await pointerAt(8, 8);
  await waitPage('Mermaid backdrop dismisses the dialog', '!visualMermaidContext');
  assert.deepEqual(await page('historySnapshot()'), mermaidHistory);
  await assertExact('Mermaid backdrop leaves source and history unchanged', secondSource);
  await assertFocus('Mermaid', 'Mermaid backdrop returns focus without changing the second owner',
    'focus-mermaid-backdrop.png', second);

  await openOwnedDuplicate('Mermaid');
  await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> Cancelled'`);
  await pointer('#mermaidTemplateCancelBtn');
  await waitPage('Mermaid Cancel dismisses the dialog', '!visualMermaidContext');
  assert.deepEqual(await page('historySnapshot()'), mermaidHistory);
  await assertExact('Mermaid Cancel leaves source and history unchanged', secondSource);
  await assertFocus('Mermaid', 'Mermaid Cancel returns focus without changing the second owner',
    'focus-mermaid-cancel.png', second);

  const checkDismissal = async (label, condition, image) => {
    await frame();
    if (await page(condition)) console.log(`PASS ${label}`);
    else {
      console.log(`FAIL ${label}`);
      failures.push(new Error(label));
    }
    await screenshot(image);
    assert.deepEqual(await page('historySnapshot()'), mermaidHistory);
    assert.equal(await page('renderGeneration'), mermaidGeneration, 'Mermaid dismissal does not rerender the document');
  };
  await openOwnedDuplicate('Mermaid', true);
  await pointer('#mermaidTemplateClose', { scroll: false });
  await waitPage('Mermaid close button dismisses the keyboard-opened dialog', '!visualMermaidContext');
  await checkDismissal('Mermaid close button returns focus to its keyboard opener',
    `document.hasFocus() && document.activeElement === document.querySelector(${q(action('Mermaid'))}) &&
    document.activeElement === window.renderedContextOpener`, 'focus-mermaid-keyboard-opener.png');
  await assertExact('Mermaid close button leaves source and history unchanged', secondSource);

  await openOwnedDuplicate('Mermaid', true);
  await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> MustNotPersist'`);
  assert.equal(await page(`visualMermaidContext?.isCurrent() && window.renderedContextOpener?.isConnected &&
    window.renderedContextOpener !== viewer && document.activeElement === mermaidTemplateCode`), true,
    'the live second-diagram transaction captured a distinct keyboard opener');
  // The overlay blocks the toolbar. Exercise the real independent Save route.
  await save(secondSource, secondFile, () => page('(() => { saveMarkdownFile(); return [...pendingSaves.keys()][0]; })()'));
  assert.equal(await page(`mermaidTemplateOverlay.classList.contains('visible') && visualMermaidContext &&
    !visualMermaidContext.isCurrent() && window.renderedContextOpener.isConnected &&
    window.renderedContextOpener.getClientRects().length > 0`), true,
    'Save retires the exact context while the modal and old opener still exist');
  await pointer('#mermaidTemplateCancelBtn', { scroll: false });
  await waitPage('the Save-retired Mermaid dialog is dismissed', '!visualMermaidContext');
  await checkDismissal('Mermaid Cancel after Save returns to the current editor, not the retired opener',
    `document.hasFocus() && document.activeElement === viewer &&
    document.activeElement !== window.renderedContextOpener && visualSurface.owner === fileOpenSequence`,
    'focus-mermaid-save-retired.png');
  assert.deepEqual(fs.readFileSync(secondFile), Buffer.from(secondSource));
  await assertExact('Save-retired Mermaid Cancel never adopts the draft', secondSource);

  await openOwnedDuplicate('Mermaid', true);
  await page(`window.originalContextDiagrams = [...viewer.querySelectorAll('.mermaid-container > .mermaid > svg')];
    window.originalContextGeneration = renderGeneration`);
  await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> Updated'`);
  shortcut('Enter', 'control');
  await waitPage('Mermaid closes after validation and real update', '!visualMermaidContext');
  await assertExact('keyboard Mermaid update changes only the second duplicate',
    replaceLast(secondSource, diagram, diagram.replace('A --> B', 'A --> Updated')));
  await assertFocus('Mermaid', 'keyboard Mermaid update returns focus to the second Visual owner', 'focus-mermaid.png', second);
  assert.equal(await page(`document.activeElement === viewer &&
    window.renderedContextOpener === document.querySelector(${q(action('Mermaid'))})`), true,
    'a successful Apply focuses the viewer rather than restoring the toolbar opener');
  assert.equal(await page(`(() => {
    const now = [...viewer.querySelectorAll('.mermaid-container > .mermaid > svg')];
    return renderGeneration === window.originalContextGeneration && now.length === 2 &&
      now[0] === window.originalContextDiagrams[0] && now[1] !== window.originalContextDiagrams[1];
  })()`), true, 'Mermaid Update paints only its owned diagram');
  await click(action('undo'));
  await assertExact('Mermaid still creates one exact Undo step', secondSource);

  await openOwnedDuplicate('Mermaid');
  await withParkedMermaidValidation('flowchart LR\n  A --> Stale', async () => {
    // The overlay covers the tab strip; exercise the real tab switch entry point.
    await page(`window.CustomTabs.switchToTab(${q(first)})`);
    await waitPage('first tab is live after it retires the second tab dialog',
      `window.CustomTabs.getActiveTab().id === ${q(first)} && !visualMermaidContext &&
      document.querySelector(${q(`${input} h1`)})?.textContent === 'Visual fixture'`);
    await openOwnedDuplicate('Mermaid');
  });
  assert.equal(await page('visualMermaidContext?.isCurrent() && document.activeElement === mermaidTemplateCode'), true,
    'stale validation must not close or steal focus from the live first-tab dialog');
  await pointer('#mermaidTemplateCancelBtn');
  await assertExact('retired second-tab submission cannot mutate the first tab', original);
  await page(`window.CustomTabs.switchToTab(${q(second)})`);
  await waitPage('second tab restored to verify retired draft did not adopt',
    `window.CustomTabs.getActiveTab().id === ${q(second)} && visualSurface.owner === fileOpenSequence &&
    document.querySelector(${q(`${input} h1`)})?.textContent === 'Focus second owner'`);
  await assertExact('retired submission cannot mutate its former owner either', secondSource);

  await openOwnedDuplicate('Mermaid');
  const foreground = new BrowserWindow({ show: false });
  try {
    await withParkedMermaidValidation('flowchart LR\n  A --> Background', async () => {
      foreground.show();
      foreground.focus();
      await wait('another native window took focus', async () => foreground.isFocused() &&
        await page('!document.hasFocus() && visualMermaidContext?.isCurrent()'));
    });
    await assertExact('window blur does not change successful Mermaid adoption',
      replaceLast(secondSource, diagram, diagram.replace('A --> B', 'A --> Background')));
    assert.ok(foreground.isFocused(), 'background submit must not take native window focus');
    assert.equal(await page(`!document.hasFocus() && !visualMermaidContext &&
      document.activeElement !== document.querySelector(${q(input)})`), true,
    'background submit must not focus the Visual editor in the blurred document');
    console.log('PASS successful background Mermaid update does not steal focus');
  } finally { foreground.destroy(); }

  if (failures.length) throw new AggregateError(failures, 'Successful contextual updates lost focus');
}

async function runToolbarTheme() {
  await open(filename, 'Visual fixture');
  await waitPage('installed theme controls', "!!document.querySelector('.custom-theme-option[data-mode=dark]')");
  const cardButton = `${input} .opaque button`;
  const contrast = selector => page(`(() => {
    const element = document.querySelector(${q(selector)});
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pixel = canvas.getContext('2d');
    const paint = color => { pixel.fillStyle = color; pixel.fillRect(0, 0, 1, 1); };
    const luminance = () => {
      const channels = [...pixel.getImageData(0, 0, 1, 1).data].slice(0, 3).map(byte => {
        const c = byte / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
      });
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    };
    const layers = [];
    for (let node = element; node; node = node.parentElement) {
      layers.push(getComputedStyle(node).backgroundColor);
    }
    // The hover tint is translucent, so measure it over the actual ancestors.
    paint('white');
    for (const layer of layers.reverse()) paint(layer);
    const background = luminance();
    paint(getComputedStyle(element).color);
    const label = luminance();
    return (Math.max(label, background) + .05) / (Math.min(label, background) + .05);
  })()`);
  const palettes = [];
  for (const mode of ['light', 'dark']) {
    await page(`document.querySelector(${q(`.custom-theme-option[data-mode=${mode}]`)}).click()`);
    await waitPage(`body applies ${mode} theme`, `document.body.classList.contains('dark-mode') === ${mode === 'dark'}`);
    await selectText(`${input} p`, 1);
    await page(`document.querySelector(${q(action('strong'))}).focus()`);
    shortcut('Tab');
    await waitPage('native Tab gives Italic keyboard focus', `document.activeElement === document.querySelector(${q(action('em'))})`);
    const palette = await page(`(() => {
      const active = getComputedStyle(document.activeElement);
      const card = getComputedStyle(document.querySelector(${q(cardButton)}));
      const toolbar = document.querySelector(${q(`${v} .wysiwyg-toolbar`)});
      return { button: active.backgroundColor, text: active.color,
        card: card.backgroundColor, editor: getComputedStyle(document.querySelector('.editor-header')).backgroundColor,
        keyboardFocus: document.activeElement.matches(':focus-visible') && active.outlineStyle === 'solid' &&
          parseFloat(active.outlineWidth) >= 2 && active.outlineColor === active.color,
        minimumHeight: parseFloat(active.minHeight),
        role: toolbar.getAttribute('role'), label: toolbar.getAttribute('aria-label') };
    })()`);
    assert.equal(palette.button, palette.editor);
    assert.equal(palette.card, palette.editor);
    assert.equal(palette.keyboardFocus, true);
    assert.ok(palette.minimumHeight >= 28);
    assert.equal(palette.role, 'group');
    assert.equal(palette.label, 'Visual Markdown');
    palettes.push(palette);
    await assertExact(`${mode} theme and keyboard focus do not modify Markdown`, original);
    await screenshot(`toolbar-${mode}.png`);

    await selectText(`${input} p`, 1);
    shortcut('Tab');
    await waitPage(`${mode} tab reaches the first card button`, `(() => {
      const element = document.querySelector(${q(cardButton)});
      const style = getComputedStyle(element);
      return document.activeElement === element && element.matches(':focus-visible') &&
        style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2 &&
        style.outlineColor === style.color;
    })()`);

    for (const selector of [action('em'), cardButton]) {
      assert.ok(await contrast(selector) >= 4.5, `${mode} ${selector} label has 4.5:1 resting contrast`);
      const point = await page(`(() => {
        const element = document.querySelector(${q(selector)});
        const rect = element.getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
      })()`);
      win.webContents.sendInputEvent({ type: 'mouseMove', ...point });
      await waitPage(`${mode} mouse reaches ${selector}`, `document.querySelector(${q(selector)}).matches(':hover')`);
      const hover = await page(`(() => {
        const style = getComputedStyle(document.querySelector(${q(selector)}));
        return { text: style.color, background: style.backgroundColor };
      })()`);
      assert.equal(hover.text, palette.text, `${mode} ${selector} retains its readable label on hover`);
      assert.notEqual(hover.background, palette.button);
      assert.ok(await contrast(selector) >= 4.5, `${mode} ${selector} label has 4.5:1 hover contrast`);
    }
    win.webContents.sendInputEvent({ type: 'mouseMove', x: 1, y: 1 });
  }
  assert.notEqual(palettes[0].button, palettes[1].button);
  assert.notEqual(palettes[0].text, palettes[1].text);
}

async function runHistoryStress() {
  const bytes = fs.readFileSync(historyStress);
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.equal(bytes.length, 526366);
  assert.equal(hash, 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const source = bytes.toString('utf8');
  const file = path.join(evidence, 'history-stress.md');
  fs.writeFileSync(file, bytes);
  await open(file, 'Markaloo Visual Stress Document');
  await waitPage('settled history stress projection', '!readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()');
  const baseline = process.argv.includes('--history-baseline');
  const samples = {};
  const median = values => {
    const ordered = [...values].sort((a, b) => a - b);
    return (ordered[(ordered.length - 1) >> 1] + ordered[ordered.length >> 1]) / 2;
  };
  await page(`(async () => {
    const { Lexer } = await import('marked');
    const timings = window.historyStressTimings = {};
    for (const [object, name, key] of [[marked.Lexer.prototype, 'lex', 'largeLex'],
      [Lexer.prototype, 'lex', 'sourceLex'],
      [CustomTabs, 'adoptExactEditorContent', 'adopt'], [Selection.prototype, 'setBaseAndExtent', 'selection']]) {
      const original = object[name];
      object[name] = function (...args) {
        if (!timings.active || ((key === 'largeLex' || key === 'sourceLex') && args[0].length < 100000))
          return original.apply(this, args);
        const start = performance.now();
        try { return original.apply(this, args); }
        finally { timings[key] = (timings[key] || 0) + performance.now() - start; }
      };
    }
    const entry = historyCurrentFor;
    historyCurrentFor = (...args) => {
      const start = performance.now();
      try { return entry(...args); }
      finally { if (timings.active) timings.historyEntry = performance.now() - start; }
    };
  })()`);
  for (const [kind, probe, prefix, count] of [
    ['paragraph', 'Duplicate target: review this block without touching its identical neighbor.', '', 3],
    ['list', 'Duplicate target: review this block without touching its identical neighbor.', '- ', 3],
    ['table', 'Duplicate row 001, field 01, review state pending', '', 3],
  ]) {
    let before = source;
    if (kind === 'list') {
      // The fixture's authored lists are nested. Create an editable flat list
      // through Visual, never by substituting different fixture bytes.
      const paragraph = `${input} p[contenteditable=true]`;
      const index = await page(`[...document.querySelectorAll(${q(paragraph)})]
        .findIndex(node => node.textContent === ${q(probe)})`);
      assert.ok(index >= 0);
      await selectText(paragraph, 2, 2, { index });
      await pointer(action('bullet'));
      before = source.replace(probe, '- ' + probe);
      await assertExact('the Visual toolbar creates one flat list in the pinned fixture', before);
      await waitPage('flat list is bound', `!readingRenderCompletion && visualRendered.source === ${q(before)}`);
    }
    const sourceAt = before.indexOf(prefix + probe) + prefix.length;
    assert.ok(sourceAt >= prefix.length && before.slice(sourceAt, sourceAt + probe.length) === probe);
    const tag = { paragraph: 'p', list: 'li', table: 'td' }[kind];
    const selector = `${input} ${tag}`;
    const at = 8;
    await page(`(() => {
      window.historyStressTarget = () => [...document.querySelectorAll(${q(selector)})]
        .find(node => node.textContent.startsWith(${q(probe.slice(0, at))}));
      const target = historyStressTarget();
      if (target?.textContent !== ${q(probe)}) throw new Error('Unproved Visual history target');
      target.scrollIntoView({ block: 'center' });
    })()`);
    await frame();
    async function activateCell() {
      const point = await page(`(() => {
        const cell = historyStressTarget();
        cell.scrollIntoView({ block: 'center' });
        const rect = cell.getBoundingClientRect();
        const x = Math.round(rect.left + 12), y = Math.round(rect.top + rect.height / 2);
        if (!cell.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable table cell');
        return { x, y };
      })()`);
      await pointerAt(point.x, point.y);
    }
    async function select(offset) {
      await page(`(() => {
        const target = historyStressTarget();
        if (!document.hasFocus() || !target.isContentEditable || target.firstChild.nodeType !== Node.TEXT_NODE)
          throw new Error('Missing focused text host');
        target.focus({ preventScroll: true });
        getSelection().collapse(target.firstChild, ${offset});
      })()`);
    }
    async function traverse(direction, i, offset, expectedSource) {
      const text = probe.slice(0, at) + 'z'.repeat(i) + probe.slice(at);
      const key = direction === 'undo' ? 'z' : 'y';
      await page(`(() => {
        const generation = renderGeneration;
        const timings = historyStressTimings;
        window.historyStressSample = new Promise((resolve, reject) => {
          let expired = false;
          const timer = setTimeout(() => {
            expired = true;
            timings.active = false;
            reject(new Error('Native history did not reach ready state'));
          }, 12000);
          document.addEventListener('keydown', event => {
            if (!event.isTrusted || !event.ctrlKey || event.key.toLowerCase() !== ${q(key)}) {
              clearTimeout(timer);
              reject(new Error('Expected native Ctrl+${key.toUpperCase()}'));
              return;
            }
            for (const name of ['largeLex', 'sourceLex', 'adopt', 'historyEntry', 'selection']) timings[name] = 0;
            timings.active = true;
            const start = performance.now();
            const ready = () => {
              if (expired) return;
              const target = historyStressTarget();
              const selection = getSelection();
              const caret = document.activeElement === target && selection.isCollapsed &&
                selection.anchorNode === target?.firstChild && selection.anchorOffset === ${offset};
              if (!readingRenderCompletion && visualRendered?.source?.length === ${expectedSource.length} &&
                  target?.textContent === ${q(text)} && (${baseline && kind === 'table'} || caret)) {
                clearTimeout(timer);
                timings.active = false;
                resolve({ ms: performance.now() - start, caret, renders: renderGeneration - generation,
                  largeLex: timings.largeLex, sourceLex: timings.sourceLex, adopt: timings.adopt, historyEntry: timings.historyEntry,
                  selection: timings.selection });
              } else requestAnimationFrame(ready);
            };
            queueMicrotask(ready);
          }, { capture: true, once: true });
        });
        return true;
      })()`);
      shortcut(key.toUpperCase(), 'control');
      const sample = await page('historyStressSample');
      assert.equal(await exact(), expectedSource);
      assert.equal(await page(`document.hasFocus() && visualRendered.source === window.CustomTabs.snapshotExactEditorContent()`), true);
      if (!baseline) {
        assert.equal(sample.renders, 0, 'local history must not enter the full renderer');
        assert.equal(sample.largeLex, 0, 'local history must not lex the full source');
        assert.equal(sample.sourceLex, 0, 'local history must not reopen the Visual source model');
      }
      return sample;
    }
    const state = i => before.slice(0, sourceAt + at) + 'z'.repeat(i) + before.slice(sourceAt + at);
    const group = {};
    console.log(`Measuring ${kind} history`);
    for (let trial = 0; trial < 7; trial++) {
      if (kind === 'table') await activateCell();
      for (let i = 0; i < count; i++) {
        await select(at + i);
        await win.webContents.insertText('z');
        await waitPage(`typed ${kind} ${i + 1}`, `!readingRenderCompletion && visualRendered?.source?.length === ${state(i + 1).length}`);
        assert.equal(await exact(), state(i + 1));
      }
      for (let i = count - 1; i >= 0; i--) {
        const label = i === count - 1 ? 'undo' : 'repeatedUndo';
        (group[label] ??= []).push(await traverse('undo', i, at + i, state(i)));
      }
      for (let i = 1; i <= count; i++) {
        const label = i === 1 ? 'redo' : 'repeatedRedo';
        (group[label] ??= []).push(await traverse('redo', i, at + i, state(i)));
      }
      for (let i = count - 1; i >= 0; i--) await traverse('undo', i, at + i, state(i));
      assert.equal(await page('undoHistory.length'), kind === 'list' ? 1 : 0, 'history must not add a stop');
      assert.ok(fs.readFileSync(file).equals(bytes), 'history cannot implicitly save');
    }
    for (const [label, values] of Object.entries(group)) {
      const kept = values.slice(label.startsWith('repeated') ? 2 : 1);
      samples[`${kind}.${label}`] = Object.fromEntries(
        ['ms', 'renders', 'largeLex', 'sourceLex', 'adopt', 'historyEntry', 'selection'].map(key =>
          [key, median(kept.map(sample => sample[key]))]));
      samples[`${kind}.${label}`].caret = kept.every(sample => sample.caret);
    }
    if (kind === 'list') {
      const generation = await page('renderGeneration');
      await click(action('undo'));
      await assertExact('one structural Undo removes the list without changing the duplicate neighbor', source);
      await waitPage('structural history fallback is bound', `!readingRenderCompletion && visualRendered.source === ${q(source)}`);
      assert.equal(await page('renderGeneration'), generation + 1, 'structural history must still use the full renderer');
    }
    if (kind === 'table' && !baseline) {
      const right = at + 4;
      await activateCell();
      await page(`(() => {
        const node = historyStressTarget().firstChild;
        getSelection().setBaseAndExtent(node, ${right}, node, ${at});
      })()`);
      await win.webContents.insertText('z');
      const draft = source.slice(0, sourceAt + at) + 'z' + source.slice(sourceAt + right);
      await assertExact('native replacement changes only the backward-selected cell text', draft);
      assert.equal(await page('hasUnsavedChanges'), true);
      await save(draft, file);
      await click(action('undo'));
      await assertExact('Undo after Save restores the original fixture bytes', source);
      await waitPage('Undo restores the backward selection and marks the saved tab dirty', `(() => {
        const node = historyStressTarget().firstChild, selection = getSelection();
        return hasUnsavedChanges && !readingRenderCompletion && selection.anchorNode === node &&
          selection.focusNode === node && selection.anchorOffset === ${right} && selection.focusOffset === ${at};
      })()`);
      await screenshot('history-table-undo-selection.png');
      await click(action('redo'));
      await assertExact('Redo at the saved stop restores the exact replacement', draft);
      await waitPage('Redo restores the cell caret and clears dirty against the saved bytes', `(() => {
        const node = historyStressTarget().firstChild, selection = getSelection();
        return !hasUnsavedChanges && !readingRenderCompletion && selection.isCollapsed &&
          selection.anchorNode === node && selection.anchorOffset === ${at + 1};
      })()`);
      assert.deepEqual(fs.readFileSync(file), Buffer.from(draft), 'traversal does not rewrite the saved bytes');
      await screenshot('history-table-redo-caret.png');
    }
  }
  console.log('HISTORY_STRESS ' + JSON.stringify(samples));
  const comparison = process.argv.find(arg => arg.startsWith('--history-compare='))?.slice('--history-compare='.length);
  if (comparison) {
    const prior = JSON.parse(fs.readFileSync(comparison, 'utf8'));
    for (const [label, sample] of Object.entries(samples)) {
      assert.ok(prior[label]?.renders > 0 && prior[label]?.largeLex > 0, `${label}: invalid whole-render control`);
      assert.ok(sample.ms < prior[label].ms * 0.5,
        `${label}: ${sample.ms} ms did not halve ${prior[label].ms} ms`);
    }
  }
}

async function profile(detailed = false, location = 'start') {
  const source = require('../../bench/corpus.js').generate('dense', 1024 * 1024);
  const corpus = path.join(evidence, 'dense.md');
  fs.writeFileSync(corpus, source);
  await open(corpus, source.slice(2, source.indexOf('\n')));
  const section = await page(`(() => {
    const root = document.querySelector(${q(input)});
    const sections = [...root.children];
    const candidates = [...root.querySelectorAll(':scope > section > p')]
      .filter(p => p.childNodes.length === 1 && p.firstChild.nodeType === Node.TEXT_NODE &&
        /^[A-Za-z]{4}/.test(p.textContent));
    if (candidates.length < 3) throw new Error('Expected distinct plain-text paragraphs');
    const index = { start: 0, middle: Math.floor(candidates.length / 2), end: candidates.length - 1 };
    return sections.indexOf(candidates[index[${q(location)}]].parentElement) + 1;
  })()`);
  const target = `${input} > section:nth-child(${section}) > p`;
  const samples = { idle: [], local: [], whole: [] };
  const delays = { local: [], whole: [] };
  const phases = { local: [], whole: [] };
  const paragraph = await page(`document.querySelector(${q(target)}).textContent`);
  const sourceOffset = source.indexOf(paragraph);
  assert.ok(sourceOffset >= 0 && sourceOffset === source.lastIndexOf(paragraph),
    'the chosen paragraph corresponds to one exact source slice');
  const fraction = sourceOffset / source.length;
  const [min, max] = { start: [0, .1], middle: [.4, .6], end: [.9, 1] }[location];
  assert.ok(fraction >= min && fraction < max, `${location}: source fraction ${fraction}`);
  let editedParagraph = paragraph;
  const cdp = win.webContents.debugger;
  const trace = detailed && process.argv.includes('--trace');
  const counters = ['LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration'];
  async function metrics() {
    const result = await cdp.sendCommand('Performance.getMetrics');
    return Object.fromEntries(result.metrics.filter(({ name }) => counters.includes(name))
      .map(({ name, value }) => [name, value]));
  }
  if (process.argv.includes('--geometry')) {
    const geometry = await page(`(() => {
      const shell = document.querySelector(${q(v)});
      const editor = document.querySelector(${q(input)});
      const blocks = Array.from(editor.children);
      if (blocks.length < 3 || getComputedStyle(editor).contain !== 'paint') {
        throw new Error('Expected the populated, paint-contained editor');
      }
      const anchors = [blocks[0], blocks[Math.floor(blocks.length / 2)], blocks.at(-1)];
      const measure = () => {
        const { top } = shell.getBoundingClientRect();
        return { height: shell.scrollHeight, width: shell.scrollWidth, viewport: shell.clientHeight,
          blocks: anchors.map(el => {
            const rect = el.getBoundingClientRect();
            return { top: rect.top - top + shell.scrollTop, width: rect.width, height: rect.height };
          }) };
      };
      const contained = measure();
      editor.style.contain = 'none';
      try { return { contained, ordinary: measure() }; }
      finally { editor.style.removeProperty('contain'); }
    })()`);
    console.log('GEOMETRY ' + JSON.stringify(geometry));
    assert.deepEqual(geometry.contained, geometry.ordinary, 'paint containment must not change scroll geometry');
    await frame();
  }
  await page(`document.querySelector(${q(target)}).scrollIntoView({ block: 'center', inline: 'nearest' })`);
  await frame();
  const readCaret = offset => page(`(() => {
    const p = document.querySelector(${q(target)});
    const shell = p.closest(${q(v)});
    const selection = getSelection();
    const hasCaret = selection.isCollapsed && selection.anchorNode === p.firstChild &&
      selection.anchorOffset === ${offset};
    const caret = hasCaret && selection.getRangeAt(0).getBoundingClientRect();
    const toolbar = shell.querySelector('.wysiwyg-toolbar').getBoundingClientRect();
    const top = shell.getBoundingClientRect().top;
    return { hasCaret, visible: !!caret && caret.height > 0 && caret.top >= toolbar.bottom &&
      caret.bottom <= top + shell.clientHeight, y: caret ? caret.top - top : null, scroll: shell.scrollTop };
  })()`);
  if (detailed) {
    cdp.attach();
    await cdp.sendCommand('Performance.enable', { timeDomain: 'timeTicks' });
    await page(`(async () => {
      const { EditorView } = await import('prosemirror-view');
      const track = (object, name, key) => {
        const method = object[name];
        object[name] = function (...args) {
          if (!window.visualProfilePhase) return method.apply(this, args);
          const start = performance.now();
          try { return method.apply(this, args); }
          finally { window.visualProfilePhase[key] += performance.now() - start; }
        };
      };
      track(window.CustomTabs, 'adoptExactEditorContent', 'adoption');
      track(EditorView.prototype, 'updateState', 'view');
    })()`);
  }
  const control = await page(`new Promise(resolve => {
    window.visualProfileFocusLost = !document.hasFocus() || document.visibilityState !== 'visible';
    window.addEventListener('blur', () => { window.visualProfileFocusLost = true; });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') window.visualProfileFocusLost = true;
    });
    const samples = [];
    function run() {
      requestAnimationFrame(() => {
        const start = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          samples.push(performance.now() - start);
          if (samples.length < 24) run();
          else resolve(samples);
        }));
      });
    } run();
  })`);
  samples.idle.push(...control.slice(3));
  for (const [kind, char] of [['local', 'z'], ['whole', '!']]) {
    for (let i = 0; i < 8; i++) {
      const tracing = trace && i === 0;
      const offset = 2 + i * Number(kind === 'local');
      await selectText(target, offset, offset, { preventScroll: true });
      const beforeCaret = await readCaret(offset);
      assert.ok(beforeCaret.hasCaret && beforeCaret.visible, JSON.stringify(beforeCaret));
      if (tracing) await contentTracing.startRecording({
        included_categories: ['devtools.timeline', 'blink', 'blink.user_timing', 'cc', 'toplevel', 'v8'],
        trace_options: 'record-until-full',
      });
      await page(`(() => {
        const status = document.querySelector(${q(`${v} [role="status"]`)});
        delete status.dataset.validation;
        window.visualTiming = null;
        const mark = phase => { if (${tracing}) performance.mark('visual-${kind}-' + phase); };
        document.querySelector(${q(input)}).addEventListener('beforeinput', () => {
          mark('input');
          const start = performance.now();
          if (${detailed}) window.visualProfilePhase = { adoption: 0, view: 0 };
          const observer = new MutationObserver(() => {
            if (!status.dataset.validation) return;
            observer.disconnect();
            const commit = performance.now() - start;
            mark('commit');
            requestAnimationFrame(() => {
              const first = performance.now() - start;
              mark('first-frame');
              requestAnimationFrame(() => {
                mark('second-frame');
                window.visualTiming = { commit, first, frames: performance.now() - start,
                  kind: status.dataset.validation, phase: window.visualProfilePhase };
                window.visualProfilePhase = null;
              });
            });
          });
          observer.observe(status, { attributes: true });
        }, { capture: true, once: true });
      })()`);
      const prior = detailed ? await metrics() : null;
      await win.webContents.insertText(char);
      await waitPage('profile edit and post-commit frames', '!!window.visualTiming');
      if (tracing) {
        const output = await contentTracing.stopRecording(path.join(evidence, `${kind}-trace.json`));
        const events = JSON.parse(fs.readFileSync(output, 'utf8')).traceEvents;
        const marks = ['input', 'commit', 'first-frame', 'second-frame'].map(phase => {
          const matches = events.filter(event => event.name === `visual-${kind}-${phase}`);
          assert.equal(matches.length, 1, `Expected one trace marker for ${kind} ${phase}`);
          return matches[0];
        });
        assert.ok(marks.every((mark, i) => !i || (mark.ts > marks[i - 1].ts &&
          mark.pid === marks[0].pid && mark.tid === marks[0].tid)), 'Trace markers must be ordered in one renderer thread');
      }
      const after = detailed ? await metrics() : null;
      const timing = await page('window.visualTiming');
      assert.equal(timing.kind, kind);
      editedParagraph = editedParagraph.slice(0, offset) + char + editedParagraph.slice(offset);
      assert.equal(await page(`document.querySelector(${q(target)}).textContent`), editedParagraph);
      assert.deepEqual(await readCaret(offset + 1), beforeCaret, 'typing must retain the visible caret and scroll position');
      if (i) {
        samples[kind].push(timing.frames);
        delays[kind].push(timing.commit);
        if (detailed) {
          assert.ok(timing.phase.adoption > 0 && timing.phase.view > 0, 'adoption and view probes observed real work');
          phases[kind].push({ ...timing.phase, commitToFirst: timing.first - timing.commit,
            firstToSecond: timing.frames - timing.first, ...Object.fromEntries(counters.map(name => {
              assert.ok(Number.isFinite(after[name]) && after[name] >= prior[name], `Invalid ${name} delta`);
              return [name, 1000 * (after[name] - prior[name])];
            })) });
        }
      }
    }
  }
  const summarize = entries => {
    const sorted = entries.slice().sort((a, b) => a - b);
    const at = p => sorted[Math.ceil(sorted.length * p) - 1];
    return { n: sorted.length, p50: at(0.5), p95: at(0.95) };
  };
  await assertExact('profile edits change only the selected paragraph',
    source.slice(0, sourceOffset) + editedParagraph + source.slice(sourceOffset + paragraph.length));
  assert.equal(await page(`window.visualProfileFocusLost || !document.hasFocus() ||
    document.visibilityState !== 'visible'`), false, 'focus and visibility must survive the measured batch');
  await screenshot(`profile-${location}.png`);
  console.log('PROFILE ' + JSON.stringify({ bytes: Buffer.byteLength(source), location, sourceOffset,
    foreground: true, idleTwoFrames: summarize(samples.idle),
    inputToSecondPostCommitFrame: { local: summarize(samples.local), whole: summarize(samples.whole) },
    inputToCommit: Object.fromEntries(Object.entries(delays).map(([key, values]) => [key, summarize(values)])) }));
  if (detailed) {
    console.log('PHASES ' + JSON.stringify(Object.fromEntries(Object.entries(phases).map(([kind, rows]) =>
      [kind, Object.fromEntries(Object.keys(rows[0]).map(key => [key, summarize(rows.map(row => row[key]))]))]))));
    cdp.detach();
  }
}

async function runRenderedAcceptance(contextual = false) {
  const file = path.join(evidence, 'rendered-acceptance.md');
  const note = '<span class="note-label" data-note-id="19" data-note-title="Original" data-note-content="" ' +
    'style="background-color:#ff6600;left:2px;top:3px">Original label</span>';
  fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
  const source = '\uFEFF# Rendered acceptance\r\n\r\nSome **bold** and *italic* words.\r\n\r\n' +
    `${table}\r\n\r\n${table}\n\n${diagram}${contextual ? '\r\n\r\n' + diagram : ''}\r\n\r\n![Local logo](logo.png)\n\n${table}\r\n\r\n` +
    '- First bullet\n- Second bullet\n\n3. Ordered start\r\n4. Ordered next\r\n\r\n' +
    '```js\r\nconst a = 1;\r\n```\r\n\r\n[Go to the end](#final-heading)\n\n' +
    '<div>Safe authored HTML</div>\r\n\r\n# Final heading\r\n\r\nThe last line.\r\n' +
    (contextual ? '\r\n' + 'Prose below the TOC target leaves room to align its heading.\r\n\r\n'.repeat(30) + note + '\r\n' : '');
  fs.writeFileSync(file, source);
  chosen = file;
  await page('document.getElementById("openFile").click()');
  await waitPage('Reading has the real renderer output', `currentFilePath === ${q(file)} &&
    document.querySelector('#viewer h1')?.textContent === 'Rendered acceptance' &&
    document.querySelector('#viewer .mermaid svg') &&
    document.querySelector('#viewer img[alt="Local logo"]')?.naturalWidth > 0 &&
    document.querySelectorAll('#viewer table').length === 3 &&
    !document.getElementById('loadingScreen')?.classList.contains('active')`);
  assert.equal(await page(`!!document.querySelector(${q(v)})?.getClientRects().length`), false,
    'opening a document starts in Reading, without a Visual toolbar');
  assert.equal(await page('isEditMode'), false);
  await waitPage('Reading TOC drawer has settled', `[...document.getAnimations()].every(animation =>
    animation.playState === 'finished' || animation.effect?.getTiming().iterations === Infinity)`);

  const targets = 'h1, h2, p, ul, ol, table, .mermaid svg, img[alt="Local logo"], a[href="#final-heading"], pre code';
  const snapshot = `(() => {
    const viewer = document.querySelector('#viewer'), root = viewer.getBoundingClientRect();
    return [...viewer.querySelectorAll(${q(targets)})].map(node => {
      const { x, y, width, height } = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return { tag: node.tagName, text: node.textContent, href: node.getAttribute('href'),
        xywh: [x - root.x, y - root.y, width, height].map(value => Math.round(value * 10) / 10),
        style: [style.fontFamily, style.color, style.backgroundColor, style.display] };
    });
  })()`;
  const reading = await page(snapshot);
  assert.ok(reading.length >= 13, 'the parity oracle covered the representative rendered blocks');
  const lower = () => page(`document.querySelector('#viewer pre code').scrollIntoView({ block: 'center', behavior: 'instant' }); void 0`);
  await page(`window.originalAcceptanceViewer = document.querySelector('#viewer');
    window.originalAcceptanceParagraph = document.querySelector('#viewer h1');`);
  await screenshot('reading-acceptance.png');
  if (contextual) {
    await lower();
    await screenshot('reading-code-and-lists.png');
    await page('contentWrapper.scrollTop = 0');
  }
  await click('#openEditorBtn');
  try {
    await waitPage('explicit edit opens Visual', `isEditMode &&
      !!document.querySelector(${q(action('advanced'))})?.getClientRects().length`);
  } catch (error) {
    console.error(await page(`({ isEditMode, visual: !!visualSurface, hasMap: !!visualRendered,
      loading: !!readingRenderCompletion, sequence: fileOpenSequence, advancedSequence,
      owner: !!currentDocumentActionOwner(), shell: document.getElementById('wysiwyg-surface')?.outerHTML })`));
    throw error;
  }
  await frame();
  assert.equal(await page(`window.originalAcceptanceViewer === document.querySelector('#viewer') &&
    window.originalAcceptanceParagraph === document.querySelector('#viewer h1')`), true,
    'Visual uses the same viewer and rendered heading, not a second projection');
  assert.deepEqual(await page(snapshot), reading, 'content layout and computed styling match Reading');
  assert.equal(await page(`document.querySelector(${q(action('strong'))})?.textContent`), 'B');
  assert.equal(await page(`document.querySelector(${q(action('em'))})?.textContent`), 'I');
  assert.equal(await page(`!!document.querySelector(${q(action('underline'))})`), false);
  assert.deepEqual(await page(`Array.from(document.querySelectorAll(${q(`${v} select option`)}),
    option => option.value).filter(value => /^h[1-6]$/.test(value))`), ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
  assert.equal(await page(`/unsupported paragraph|table - read only|mermaid - read only/i.test(
    document.querySelector('#viewer').textContent)`), false);
  await screenshot('visual-acceptance.png');
  if (contextual) {
    await lower();
    await screenshot('visual-code-and-lists.png');
    await page('contentWrapper.scrollTop = 0');
  }
  await assertExact('entry has not changed any source bytes', source);
  await save(source, file);
  console.log('PASS Reading default, same rendered DOM and geometry in Visual, compact toolbar, and exact no-op Save');

  const ready = () => waitPage('settled, writable Visual rendition', `${visualOpen} &&
    !readingRenderCompletion && document.querySelector('#viewer h1[contenteditable=true]')`);
  if (contextual) {
    await ready();
    const target = '#viewer #final-heading';
    await page(`(() => {
      const link = document.querySelector('#viewer a[href="#final-heading"]');
      link.focus();
      return new Promise(resolve => requestAnimationFrame(resolve));
    })()`);
    await waitPage('the native link is focused, with its destination off the current scroll target', `
      document.activeElement.matches('#viewer a[href="#final-heading"]') &&
      document.querySelector(${q(target)}).getBoundingClientRect().top -
        document.querySelector(${q(v)}).getBoundingClientRect().bottom > 40`);
    shortcut('Enter');
    await waitPage('Enter invokes the real in-document link below the sticky toolbar', `
      Math.abs(document.querySelector(${q(target)}).getBoundingClientRect().top -
        document.querySelector(${q(v)}).getBoundingClientRect().bottom - 20) <= 2`);
    await assertExact('in-document link does not edit the draft', source);
    await page('contentWrapper.scrollTop = 0');
    await pointer('.index-item[data-header-id="final-heading"]');
    await waitPage('TOC drives the actual visible heading, focus and selection', `(() => {
      const heading = document.querySelector(${q(target)});
      const frame = contentWrapper.getBoundingClientRect(), box = heading?.getBoundingClientRect();
      const toolbar = document.querySelector(${q(v)}).getBoundingClientRect();
      return heading === document.activeElement && heading.contains(getSelection().anchorNode) &&
        box.top >= toolbar.bottom && box.bottom <= frame.bottom &&
        document.querySelector('.index-item[data-header-id="final-heading"]').classList.contains('active');
    })()`);
    await win.webContents.insertText('New ');
    await assertExact('typing after TOC navigation edits the correct heading', source.replace('# Final heading', '# New Final heading'));
    await click(action('undo'));
    await assertExact('TOC heading Undo restores exact source', source);
    await ready();

    await selectText('#viewer p[contenteditable=true]', 2);
    const debuggerApi = win.webContents.debugger;
    debuggerApi.attach();
    try {
      await debuggerApi.sendCommand('Input.imeSetComposition', { text: '\u4eee', selectionStart: 1, selectionEnd: 1 });
      await waitPage('Chromium actually modified preedit DOM before changing focus', `visualSurface.composing &&
        document.querySelector('#viewer p[contenteditable=true]').textContent.includes(${q('\u4eee')})`);
      await page(`(() => {
        const from = document.activeElement, menu = document.getElementById('menuBtn');
        let boundary = false;
        from.addEventListener('focusout', event => {
          boundary = event.isTrusted && event.relatedTarget === menu;
        }, { once: true });
        menu.focus();
        if (!boundary || document.activeElement !== menu) throw new Error('No trusted blur boundary');
        const heading = document.querySelector(${q(target)});
        heading.focus();
        getSelection().collapse(heading.firstChild, 2);
      })()`);
      await waitPage('IME repair settles with the newly selected heading caret', `!visualSurface.composing &&
        !readingRenderCompletion && document.activeElement.matches(${q(target)})`);
      await win.webContents.insertText('X');
      await assertExact('an IME repair leaves newly selected writing in the other host',
        source.replace('# Final heading', '# FiXnal heading'));
      await click(action('undo'));
      await assertExact('Undo restores the exact source after the IME focus witness', source);
    } finally { debuggerApi.detach(); }
    await ready();

    await openRenderedContext('Table', 2);
    await waitPage('second duplicate uses the real Table editor', `tableCellDialog.open &&
      tableCellSession?.selection.originalTableStart === ${source.indexOf(table, source.indexOf(table) + 1)}`);
    await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
    await win.webContents.insertText('Second');
    await click('#tableCellUpdate');
    const secondTable = source.indexOf(table, source.indexOf(table) + 1);
    let expected = source.slice(0, secondTable) + source.slice(secondTable).replace('| Same | 7 |', '| Second | 7 |');
    await assertExact('Table dialog updates only the second of three identical rendered tables', expected);
    await waitPage('Table closes and repaints the selected cell', `!tableCellDialog.open &&
      document.querySelectorAll('#viewer table tbody td:first-child')[1]?.textContent === 'Second'`);
    await assertRenderedContextFocus('Table');
    await click(action('undo'));
    await assertExact('Table Undo restores the identical tables', source);
    await click(action('redo'));
    await assertExact('Table Redo restores exactly one update', expected);
    await ready();

    await openRenderedContext('Mermaid', 2);
    await waitPage('second duplicate uses the real Mermaid editor', `mermaidTemplateOverlay.classList.contains('visible') &&
      visualMermaidContext?.range.from === ${expected.lastIndexOf(diagram)}`);
    const diagramGeneration = await page('renderGeneration');
    await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A --> Updated'`);
    await click('#mermaidTemplateInsertBtn');
    const beforeDiagram = expected, secondDiagram = expected.lastIndexOf(diagram);
    expected = expected.slice(0, secondDiagram) + expected.slice(secondDiagram).replace('A --> B', 'A --> Updated');
    await assertExact('Mermaid dialog updates only the second duplicate fence', expected);
    await waitPage('second diagram is redrawn by the normal renderer', `!mermaidTemplateOverlay.classList.contains('visible') &&
      document.querySelectorAll('#viewer .mermaid svg')[1]?.textContent.includes('Updated')`);
    await assertRenderedContextFocus('Mermaid');
    assert.equal(await page('renderGeneration'), diagramGeneration, 'ordinary Mermaid edit was locally projected');
    assert.ok(expected.includes('flowchart LR\r\n  A --> Updated\r\n```'),
      'the edited fence really retains authored CRLF');
    assert.ok(await page(`(() => {
      const source = viewer.querySelectorAll('pre.mermaid')[1].dataset.mermaidSrc;
      return source === 'flowchart LR\\n  A --> Updated' && mermaidSvgCache.has(source);
    })()`), 'a CRLF Mermaid fence draws and caches with the full renderer LF source key');
    assert.ok(await page(`(() => {
      const pre = viewer.querySelectorAll('pre.mermaid')[1];
      const sample = document.createElement('div');
      sample.innerHTML = sanitizeHtml(mermaidPreMarkup(pre.dataset.mermaidSrc));
      const clean = sample.firstElementChild;
      if (clean.hasAttribute('data-mermaid-src') || !pre.dataset.mermaidSrc.includes('-->')) return false;
      clean.dataset.blockHash = _blockHash(clean.outerHTML);
      return visualCanonical.get(pre) === clean.outerHTML && pre.dataset.blockHash === clean.dataset.blockHash;
    })()`), 'the projected Mermaid fence keeps the sanitized canonical identity apart from live source metadata');
    await click(action('advanced'));
    await waitPage('Advanced renders the projected draft', `!(${visualOpen}) && !readingRenderCompletion`);
    await click('#exitEditBtn');
    await ready();
    assert.ok(await page(`(() => {
      const pre = viewer.querySelectorAll('pre.mermaid')[1];
      return renderGeneration > ${diagramGeneration} && visualRendered.blocks.some(block =>
        block.body === pre && block.from === ${secondDiagram} && block.type === 'mermaid');
    })()`), 'the projected Mermaid fence retains its exact binding through a normal render');
    await openRenderedContext('Mermaid', 2);
    await waitPage('the same fence reopens after Advanced', `visualMermaidContext?.range.from === ${secondDiagram} &&
      mermaidTemplateCode.value === 'flowchart LR\\n  A --> Updated'`);
    await click('#mermaidTemplateCancelBtn');
    await click(action('undo'));
    await assertExact('Mermaid Undo restores the identical fences', beforeDiagram);
    await click(action('redo'));
    await assertExact('Mermaid Redo restores exactly one update', expected);
    await ready();

    await openRenderedContext('Mermaid', 2);
    const emojiGeneration = await page('renderGeneration');
    await page(`mermaidTemplateCode.value = 'flowchart LR\\n  A[:rocket:] --> Updated'`);
    await click('#mermaidTemplateInsertBtn');
    const emojiSource = expected.slice(0, secondDiagram) +
      expected.slice(secondDiagram).replace('A --> Updated', 'A[:rocket:] --> Updated');
    await assertExact('Mermaid emoji expansion leaves the authored shortcode exact', emojiSource);
    await waitPage('the rendered diagram uses the expanded emoji', `!mermaidTemplateOverlay.classList.contains('visible') &&
      viewer.querySelectorAll('pre.mermaid > svg')[1]?.textContent.includes(${q('\u{1f680}')})`);
    assert.equal(await page('renderGeneration'), emojiGeneration,
      'Mermaid shortcode edit uses the prepared fence without a full render');
    await click(action('undo'));
    await assertExact('Mermaid shortcode Undo restores exactly the previous fence', expected);
    await ready();

    await click(action('advanced'));
    await waitPage('Advanced shows the existing source editor', `!(${visualOpen}) &&
      markdownEditor.getClientRects().length && contentWrapper.classList.contains('split-view')`);
    await assertExact('Advanced gets the exact Visual draft', expected);
    const offset = expected.replace(/\r\n/g, '\n').indexOf('Safe authored HTML') + 'Safe'.length;
    await page(`markdownEditor.focus(); markdownEditor.setSelectionRange(${offset}, ${offset});`);
    await win.webContents.insertText(' unchanged');
    expected = expected.replace('Safe authored HTML', 'Safe unchanged authored HTML');
    await assertExact('Advanced can edit otherwise uneditable HTML', expected);
    await click('#exitEditBtn');
    await ready();
    await assertExact('return from Advanced preserves mixed endings and exact changes', expected);
    await page(`openNoteDialogForEdit(document.querySelector('#viewer .note-label[data-note-id="19"]')); void 0`);
    await waitPage('the existing note dialog owns the authored note', `noteDialogOverlay.classList.contains('visible') &&
      noteLabelInput.value === 'Original label'`);
    await page(`noteLabelInput.value = 'Updated label'; void 0`);
    await click('#noteSaveBtn');
    await waitPage('the edited note and writable Visual paragraph share the exact mixed-EOL preview', `
      !readingRenderCompletion && document.querySelector('#viewer .note-label[data-note-id="19"]')?.textContent === 'Updated label' &&
      document.querySelector('#viewer h1[contenteditable=true]')`);
    expected = expected.replace('>Original label</span>', '>Updated label</span>');
    await assertExact('note edit leaves every surrounding byte intact', expected);
    await selectText('#viewer h1', 0);
    await win.webContents.insertText('Updated ');
    expected = expected.replace('# Rendered acceptance', '# Updated Rendered acceptance');
    await assertExact('native writing remains bound after the note re-render', expected);
    await save(expected, file);
    await click(action('done'));
    await waitPage('Exit Edit returns to normal Reading', `!isEditMode && !(${visualOpen}) &&
      !document.querySelector('#viewer [contenteditable=true]') && !readingRenderCompletion`);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(expected));
    await screenshot('reading-after-save.png');
    console.log('PASS saved updates survive Exit Edit and the normal renderer');
    await page(`document.querySelector('.custom-theme-option[data-mode=dark]').click()`);
    await waitPage('dark Reader and its diagrams are settled', `document.body.classList.contains('dark-mode') &&
      [...document.querySelectorAll('#viewer .mermaid svg')].length === 2`);
    await page(`whenMermaidSettled().then(() => { contentWrapper.scrollTop = 0; })`);
    await frame();
    const darkReading = await page(snapshot);
    await screenshot('reading-dark.png');
    await click('#openEditorBtn');
    await ready();
    assert.deepEqual(await page(snapshot), darkReading, 'dark Visual has the same rendered geometry and palette');
    await screenshot('visual-dark.png');
    await assertExact('opening Visual in dark mode does not change the document', expected);
    const first = await page('window.CustomTabs.getActiveTab().id');
    const otherFile = path.join(evidence, 'other-owner.md');
    const other = '\uFEFF# Other owner\r\n\r\n' + diagram + '\n\n' + table + '\r\n';
    fs.writeFileSync(otherFile, other);
    await open(otherFile, 'Other owner');
    const second = await page('window.CustomTabs.getActiveTab().id');
    assert.notEqual(first, second, 'the duplicate-block test has two real owners');
    await ready();
    await openRenderedContext('Mermaid', 1);
    await waitPage('the other owner has a live dialog', `visualMermaidContext?.isCurrent() &&
      mermaidTemplateOverlay.classList.contains('visible')`);
    const secondHistory = await page('historySnapshot()');
    const switchOwner = async (id, heading) => {
      await page(`window.CustomTabs.switchToTab(${q(id)}); void 0`);
      await waitPage(`Visual shows ${heading}`, `window.CustomTabs.getActiveTab().id === ${q(id)} &&
        visualSurface?.owner === fileOpenSequence && document.querySelector('#viewer h1')?.textContent === ${q(heading)}`);
      await ready();
    };
    await withParkedMermaidValidation('flowchart LR\n  A --> Retired', async () => {
      await switchOwner(first, 'Updated Rendered acceptance');
      await waitPage('switch retires the captured dialog', '!visualMermaidContext');
      await openRenderedContext('Mermaid', 1);
      await waitPage('replacement dialog belongs to the current file', 'visualMermaidContext?.isCurrent()');
    });
    await waitPage('retired reply did not close the replacement dialog', `visualMermaidContext?.isCurrent() &&
      document.activeElement === mermaidTemplateCode`);
    await click('#mermaidTemplateCancelBtn');
    await assertExact('stale dialog cannot change the active tab', expected);
    await switchOwner(second, 'Other owner');
    await assertExact('stale dialog cannot change its former tab', other);
    assert.deepEqual(await page('historySnapshot()'), secondHistory);
    assert.deepEqual(fs.readFileSync(otherFile), Buffer.from(other));
    assert.deepEqual(fs.readFileSync(file), Buffer.from(expected));

    const wideFile = path.join(evidence, 'mermaid-breakout-width.md');
    const sequence = 'sequenceDiagram\n' + Array.from({ length: 10 }, (_, i) =>
      `  participant P${i} as Wide Sequence Participant ${i}`).join('\n') + '\n  P0->>P9: Wide native diagram';
    const gantt = 'gantt\n  title Natural viewer width\n  dateFormat YYYY-MM-DD\n  section Plan\n  Work : 2026-01-01, 2d';
    const wideSource = `# Mermaid width\n\n\`\`\`mermaid\n${sequence}\n\`\`\`\n`;
    fs.writeFileSync(wideFile, wideSource);
    await page(`viewer.style.maxWidth = '460px'`);
    await open(wideFile, 'Mermaid width');
    await ready();
    await openRenderedContext('Mermaid', 1);
    const widened = await page(`(() => {
      const pre = viewer.querySelector('pre.mermaid');
      const wrapper = pre.parentElement;
      return wrapper.classList.contains('mermaid-breakout') &&
        pre.getBoundingClientRect().width > wrapper.parentElement.getBoundingClientRect().width + 20;
    })()`);
    assert.ok(widened, 'the previous Mermaid diagram really broke out of the normal column');
    const wideGeneration = await page('renderGeneration');
    await page(`mermaidTemplateCode.value = ${q(gantt)}`);
    await click('#mermaidTemplateInsertBtn');
    const ganttSource = wideSource.replace(sequence, gantt);
    await assertExact('updating the breakout diagram to Gantt preserves exact source', ganttSource);
    await ready();
    await waitPage('the Gantt chart is rendered', `viewer.querySelector('pre.mermaid > svg')?.textContent.includes('Natural viewer width')`);
    assert.equal(await page('renderGeneration'), wideGeneration, 'a previous breakout does not force a full redraw');
    await assertRenderedContextFocus('Mermaid');
    const chartWidth = await page(`viewer.querySelector('pre.mermaid > svg').viewBox.baseVal.width`);
    assert.ok(chartWidth > 0, 'the projected Gantt chart has a real native width');
    await page(`(() => {
      const pre = viewer.querySelector('pre.mermaid');
      window.projectedGantt = { pre, svg: pre.firstElementChild };
      mermaidSvgCache.delete(pre.dataset.mermaidSrc);
      pre.parentElement.remove();
      renderVisualSource(${q(ganttSource)}, true);
    })()`);
    await ready();
    await waitPage('the uncached full renderer redraws the same Gantt chart',
      `renderGeneration > ${wideGeneration} && viewer.querySelector('pre.mermaid > svg')?.textContent.includes('Natural viewer width')`);
    assert.ok(await page(`(() => {
      const pre = viewer.querySelector('pre.mermaid');
      return pre !== window.projectedGantt.pre && pre.firstElementChild !== window.projectedGantt.svg;
    })()`), 'the full-render comparison did not reuse the projected chart or its breakout wrapper');
    assert.equal(await page(`viewer.querySelector('pre.mermaid > svg').viewBox.baseVal.width`), chartWidth,
      'projected Gantt uses the same width as a fresh render instead of the previous breakout width');
    await click(action('undo'));
    await assertExact('Undo restores the original wide Mermaid diagram', wideSource);
    return;
  }
  const gap = '#viewer .wysiwyg-gap';
  const assertGap = async () => {
    await waitPage('visible, focused paragraph insertion caret', `document.activeElement?.matches(${q(gap)}) &&
      document.activeElement.getBoundingClientRect().height > 0 &&
      getSelection().isCollapsed && document.activeElement.contains(getSelection().anchorNode)`);
  };
  const undo = async (label, before = source) => {
    await click(action('undo'));
    await assertExact(label, before);
    await ready();
  };
  async function insertInGap(label, text, expected) {
    await assertGap();
    assert.equal(await exact(), source, 'moving the caret must not modify the source');
    await win.webContents.insertText(text);
    await assertExact(label, expected);
    await ready();
    assert.equal(await page(`[...document.querySelectorAll('#viewer p[contenteditable=true]')].some(p =>
      p.textContent === ${q(text)})`), true, 'the committed gap becomes ordinary rendered prose');
    await undo(`Undo ${label}`);
  }
  await ready();
  await selectText('#viewer h1', 0);
  shortcut('Enter');
  await insertInGap('insert before the first block without moving the BOM', 'Opening paragraph.',
    '\uFEFFOpening paragraph.\r\n\r\n' + source.slice(1));

  await page(`document.querySelector('#viewer h1').click()`);
  await waitPage('the heading actually hides its content before opening a gap',
    `document.querySelector('#viewer h1').classList.contains('collapsed') &&
     !document.querySelector('#viewer p').getClientRects().length`);
  await selectText('#viewer h1', 'Rendered acceptance'.length);
  shortcut('Enter');
  await insertInGap('Enter at a collapsed heading makes a visible gap', 'After heading.',
    source.replace('Some **bold**', 'After heading.\r\n\r\nSome **bold**'));

  const seams = [
    { pair: ['.table-container', 0, '.table-container', 1], text: 'Between identical tables.', at: source.indexOf(table, source.indexOf(table) + 1), eol: '\r\n' },
    { pair: ['.table-container', 1, '.mermaid-container', 0], text: 'Between table and diagram.', at: source.indexOf(diagram), eol: '\r\n' },
    { pair: ['p:has(img[alt="Local logo"])', 0, '.table-container', 2], text: 'Between image and table.', at: source.lastIndexOf(table), eol: '\r\n' },
  ];
  for (const { pair: [left, i, right, j], text, at, eol } of seams) {
    const point = await page(`(() => {
      const a = document.querySelectorAll(${q(`#viewer ${left}`)})[${i}];
      const b = document.querySelectorAll(${q(`#viewer ${right}`)})[${j}];
      if (!a || !b) throw new Error('The rendered seam lacks both original neighbors');
      b.scrollIntoView({ block: 'center', behavior: 'instant' });
      const first = a.getBoundingClientRect(), second = b.getBoundingClientRect();
      const x = Math.round(second.left + 24), y = Math.floor((first.bottom + second.top) / 2);
      if (!(first.bottom < y && y < second.top && document.elementFromPoint(x, y)?.closest('#viewer'))) {
        throw new Error('No reachable pointer gap: ' + JSON.stringify({ first: first.bottom, second: second.top, x, y,
          hit: document.elementFromPoint(x, y)?.className }));
      }
      return { x, y };
    })()`);
    await pointerAt(point.x, point.y);
    await insertInGap(text, text, source.slice(0, at) + text + eol.repeat(2) + source.slice(at));
  }

  await selectText('#viewer p[contenteditable=true]', 'The last line.'.length, undefined, { index: -1 });
  shortcut('Enter');
  await insertInGap('append after the final block', 'Closing paragraph.', source + '\r\nClosing paragraph.');

  await selectText('#viewer pre code .token.keyword', 2);
  await page(`window.realAcceptanceIdle = window.requestIdleCallback;
    window.heldAcceptanceIdle = [];
    window.requestIdleCallback = (callback, options) => window.heldAcceptanceIdle.push([callback, options]);
    void 0;`);
  try {
    await win.webContents.insertText('X');
    await win.webContents.insertText('Y');
    await assertExact('consecutive native code input survives a held idle queue', source.replace('const a', 'coXYnst a'));
  } finally {
    await page(`window.requestIdleCallback = window.realAcceptanceIdle;
      for (const [callback, options] of window.heldAcceptanceIdle) requestIdleCallback(callback, options);`);
  }
  await undo('code Undo restores the previous keystroke', source.replace('const a', 'coXnst a'));
  await undo('both code keystrokes have their own exact Undo');
  await selectText('#viewer pre code .token.keyword', 2);
  await win.webContents.insertText(':star:');
  await waitPage('a new expanding shortcode was rejected in code', `document.querySelector(${q(`${v} [role="status"]`)}).textContent.includes('shortcode')`);
  await assertExact('refusing the shortcode keeps the exact code draft', source);
  await win.webContents.insertText('X');
  await assertExact('the same code caret still accepts ordinary input', source.replace('const a', 'coXnst a'));
  await undo('Undo restores ordinary code input without adding a shortcode entry');
  await selectText('#viewer pre code .token.keyword', 2);
  await style('paragraph');
  const afterCode = source.indexOf('[Go to the end]');
  await insertInGap('Text opens a paragraph after code without flattening it', 'After code.',
    source.slice(0, afterCode) + 'After code.\n\n' + source.slice(afterCode));

  await selectText('#viewer ul li:first-child', 2);
  shortcut('Enter');
  await assertExact('Enter splits a word inside the first list item',
    source.replace('- First bullet', '- Fi\n- rst bullet'));
  await waitPage('split selection reached the newly created list item', `document.activeElement?.textContent === 'rst bullet'`);
  shortcut('Z', 'control');
  await assertExact('keyboard Undo restores the original first list item', source);
  shortcut('Y', 'control');
  await assertExact('keyboard Redo restores the word split', source.replace('- First bullet', '- Fi\n- rst bullet'));
  await waitPage('Redo restores the caret at the start of the right-hand item', `(() => {
    const selection = getSelection(), item = document.activeElement;
    return item?.textContent === 'rst bullet' && item.contains(selection.anchorNode) && selection.anchorOffset === 0;
  })()`);
  shortcut('Z', 'control');
  await assertExact('Undo restores source again after Redo', source);
  await win.webContents.insertText('X');
  await assertExact('typing after Undo rejoins the same item and caret, not its neighbor',
    source.replace('- First bullet', '- FiXrst bullet'));
  await undo('Undo restores the original after the caret witness');

  for (const [selector, item, marker, eol, key] of [
    ['#viewer ul li:last-child', '- Second bullet', '-', '\n', 'Enter'],
    ['#viewer ol li:last-child', '4. Ordered next', '5.', '\r\n', 'Backspace'],
  ]) {
    const offset = source.indexOf(item) + item.length;
    await selectText(selector, item.slice(item.indexOf(' ') + 1).length);
    shortcut('Enter');
    await assertExact(`Enter creates the next ${marker} list item`, source.slice(0, offset) + eol + marker + source.slice(offset));
    await ready();
    await waitPage('the empty new list item owns the caret', `document.activeElement?.matches(${q(selector)}) &&
      document.activeElement.textContent === ''`);
    shortcut(key);
    await assertExact(`${key} exits the empty ${marker} item`, source);
    const following = selector.includes(' ul ') ? source.indexOf('3. Ordered start') : source.indexOf('```js');
    await insertInGap(`typing after ${key} makes a paragraph outside the list`, 'Outside the list.',
      source.slice(0, following) + 'Outside the list.\r\n\r\n' + source.slice(following));
  }
  await selectText('#viewer ol li:first-child', 'Ordered start'.length);
  shortcut('Enter');
  const middle = source.replace('4. Ordered next', '4.\r\n5. Ordered next');
  await assertExact('Enter creates an empty item before the last item', middle);
  await ready();
  await waitPage('the interior empty item owns the caret', `document.activeElement?.matches('#viewer ol li:nth-child(2)') &&
    document.activeElement.textContent === ''`);
  shortcut('Enter');
  await assertGap();
  assert.equal(await page(`(() => {
    const item = document.querySelector('#viewer ol li.wysiwyg-list-gap-item');
    return !!item && getComputedStyle(item).display === 'list-item' &&
      getComputedStyle(item).visibility === 'hidden' && item.getBoundingClientRect().height === 0;
  })()`), true, 'the temporary paragraph does not remove a numbered item from the native counter');
  await assertExact('an empty interior caret does not rewrite the list', middle);
  await win.webContents.insertText('Outside the numbered list.');
  await assertExact('the paragraph splits the list and keeps the remaining number',
    source.replace('4. Ordered next', '\r\nOutside the numbered list.\r\n\r\n5. Ordered next'));
  await undo('Undo restores the middle empty item', middle);
  await waitPage('Undo restores the caret inside the source-backed empty item', `(() => {
    const item = document.querySelector('#viewer ol li:nth-child(2)');
    return document.activeElement === item && item.contains(getSelection().anchorNode) && item.textContent === '';
  })()`);
  await win.webContents.insertText('Resumed');
  await assertExact('typing after Undo reaches the same originally empty item', middle.replace('4.\r\n', '4. Resumed\r\n'));
  await undo('Undo reverts only the resumed typing', middle);
  await undo('Undo restores the original numbering');

  await click(action('done'));
  const shortcodeFile = path.join(evidence, 'list-shortcode.md');
  const shortcodeSource = '# Shortcodes\r\n\r\n- Todo\r\n- :star: Already done\r\n';
  fs.writeFileSync(shortcodeFile, shortcodeSource);
  await open(shortcodeFile, 'Shortcodes');
  assert.equal(await page(`document.querySelector('#viewer ul li:last-child').textContent`), '\u2b50 Already done');
  await selectText('#viewer ul li:first-child', 4);
  await win.webContents.insertText(' today');
  const editedShortcode = shortcodeSource.replace('Todo', 'Todo today');
  await assertExact('native writing preserves a neighboring authored shortcode', editedShortcode);
  await win.webContents.insertText(' :star:');
  await waitPage('a new expanding shortcode was rejected', `document.querySelector(${q(`${v} [role="status"]`)}).textContent.includes('shortcode')`);
  await assertExact('rejecting the shortcode leaves the exact draft intact', editedShortcode);
  await click(action('undo'));
  await assertExact('Undo reverts only the ordinary text beside a shortcode', shortcodeSource);

  for (const [name, empty] of [['zero-byte', ''], ['bom-only', '\uFEFF']]) {
    const emptyFile = path.join(evidence, `${name}.md`);
    fs.writeFileSync(emptyFile, empty);
    await click(action('done'));
    await waitPage('Reading after leaving previous owner', `!isEditMode && !(${visualOpen})`);
    await open(emptyFile);
    await assertGap();
    await win.webContents.insertText('First paragraph.');
    await assertExact(`${name} document accepts its first paragraph`, empty + 'First paragraph.');
    await waitPage('first paragraph is rendered and editable', `!readingRenderCompletion &&
      document.querySelector('#viewer p[contenteditable=true]')?.textContent === 'First paragraph.'`);
    await click(action('undo'));
    await assertExact(`Undo restores the ${name} source`, empty);
    await assertGap();
    await save(empty, emptyFile);
  }
}

async function runMermaidDraftId() {
  const file = path.join(evidence, 'mermaid-draft-id.md');
  const source = '\uFEFF# Mermaid draft ID fixture\r\n\r\n## actor0\n\nText under the parent.\n\n' +
    '### Nested witness\r\n\r\n' + 'Content below the destination.\n\n'.repeat(24);
  fs.writeFileSync(file, source);
  await open(file, 'Mermaid draft ID fixture');
  await page(`(async () => {
    setSidePanel('toc');
    await ensureMermaid();
    const code = 'sequenceDiagram\\n  DraftAnchor->>DraftPath: Drawn';
    const id = 'visual-draft-actor';
    const { renderer } = await mermaid.mermaidAPI.getDiagramFromText(code);
    const draw = renderer.draw;
    let release;
    const parked = new Promise(resolve => { release = resolve; });
    const probe = { release, parent: viewer.querySelector('h2#actor0'),
      row: indexList.querySelector('[data-header-id="actor0"]') };
    window.visualDraftIdProbe = probe;
    renderer.draw = async function(...args) {
      const result = await draw.apply(this, args);
      if (args[1].startsWith(id + '-')) {
        probe.actor = document.getElementById(args[1]).querySelector('line.actor-line#actor0');
        await parked;
      }
      return result;
    };
    probe.drawn = queueMermaidWork(() => renderMermaidDialogDraft(id, code))
      .finally(() => { renderer.draw = draw; });
  })()`);
  try {
    await waitPage('the native Mermaid lifeline masks the exact folded heading during its draw', `
      visualDraftIdProbe.actor?.isConnected && visualDraftIdProbe.parent?.isConnected &&
      visualDraftIdProbe.row?.isConnected && document.getElementById('actor0') === visualDraftIdProbe.actor &&
      document.querySelectorAll('#actor0').length === 2`);
    const history = await page('historySnapshot()');
    await page('setHeadersCollapsed([visualDraftIdProbe.parent], true)');
    assert.equal(await page(`!viewer.querySelector('#nested-witness').getClientRects().length`), true,
      'the nested heading starts in the collapsed actor0 section');
    const nestedRow = '.index-item[data-header-id="nested-witness"]';
    await waitPage('the nested TOC row is really reachable by pointer', `(() => {
      const row = indexList.querySelector(${q(nestedRow)});
      const box = row?.getBoundingClientRect();
      return box && row.contains(document.elementFromPoint(Math.round(box.x + box.width / 2),
        Math.round(box.y + box.height / 2)));
    })()`);
    await pointer(nestedRow, { scroll: false });
    await waitPage('the TOC expands the real parent and focuses its visible nested heading', `(() => {
      const nested = viewer.querySelector('#nested-witness');
      return !visualDraftIdProbe.parent.classList.contains('collapsed') &&
        nested.getClientRects().length && nested === document.activeElement &&
        nested.contains(getSelection().anchorNode) && visualDraftIdProbe.actor.isConnected;
    })()`);
    await assertExact('parked Mermaid ID does not redirect TOC navigation', source);
    assert.deepEqual(await page('historySnapshot()'), history);
    await screenshot('mermaid-draft-id-navigation.png');

    await selectText('#viewer h2#actor0', 2);
    await style('h3');
    await assertExact('Visual changes only the heading marker while the native draft remains parked',
      source.replace('## actor0', '### actor0'));
    await waitPage('the real heading tag replacement is painted', `!readingRenderCompletion &&
      [...viewer.querySelectorAll('h3')].some(heading => heading.textContent === 'actor0')`);
    assert.equal(await page(`(() => {
      const { actor, parent, row } = visualDraftIdProbe;
      const replacement = viewer.querySelector('h3#actor0');
      return actor.isConnected && !parent.isConnected && replacement?.isConnected &&
        indexList.querySelector('[data-header-id="actor0"]') === row && row.classList.contains('level-3');
    })()`), true, 'a masked heading ID preserves the exact replacement and mounted TOC row');
    console.log('PASS a masked heading ID preserves the exact replacement and mounted TOC row');
    await screenshot('mermaid-draft-id-transfer.png');
  } finally {
    const drawn = await page(`(async () => {
      visualDraftIdProbe.release();
      const { svg } = await visualDraftIdProbe.drawn;
      return svg.includes('Drawn') && !visualDraftIdProbe.actor?.isConnected;
    })()`);
    assert.equal(drawn, true, 'the native draft finished drawing and removed its parked lifeline');
  }
}

async function runManualFeedback(check) {
  const file = path.join(evidence, 'manual-feedback.md');
  const annotation = check === 'notes' ?
    '<span class="noted-text" data-note-id="19" data-note-type="text" ' +
      'style="background-color:#ff6600">Existing note</span>\r\n\r\n' : '';
  const draft = '\uFEFF# Outline\r\n\r\n' + annotation + 'Alpha\n\nBeta\r\n\r\n## Next\n\nLast 😀.\r\n\r\n' +
    '- One\r\n- Two\r\n\r\n```js\nA\u0301z\n```\r\n';
  fs.writeFileSync(file, draft);
  await open(file, 'Outline');
  const paragraphs = '#viewer p[contenteditable=true]';
  const ready = () => waitPage('the latest Visual draft is bound',
    `!readingRenderCompletion && !!document.querySelector(${q(paragraphs)})`);
  const point = (index, offset) => page(`(() => {
    const node = document.querySelectorAll(${q(paragraphs)})[${index}].firstChild;
    const range = document.createRange();
    range.setStart(node, ${offset});
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    return { x: Math.round(rect.left), y: Math.round(rect.top + rect.height / 2) };
  })()`);
  const selectParagraphEdges = (from, to) => page(`(() => {
    const [first, second] = document.querySelectorAll(${q(paragraphs)});
    first.focus();
    getSelection().setBaseAndExtent(first.firstChild, ${from}, second.firstChild, ${to});
  })()`);
  if (check === 'toolbar') {
    const grouping = () => page(`(() => {
      const toolbar = document.querySelector('#wysiwyg-surface .wysiwyg-toolbar');
      const groups = [...toolbar.children], bar = toolbar.getBoundingClientRect();
      const boxes = groups.map(group => group.getBoundingClientRect());
      return { names: groups.map(group => [...group.children].map(control => control.dataset.action)),
        separators: groups.map(group => getComputedStyle(group, '::before').borderInlineStartWidth),
        midpointOffset: (boxes[0].left + boxes.at(-1).right - bar.left - bar.right) / 2,
        rows: groups.map(group => group.offsetTop) };
    })()`);
    const wide = await grouping();
    assert.deepEqual(wide.names, [['strong', 'em'], ['style', 'bullet', 'ordered'],
      ['Table', 'code', 'Mermaid', 'Image'], ['advanced'], ['undo', 'redo'], ['save', 'done']]);
    assert.deepEqual(wide.separators, ['0px', '1px', '1px', '1px', '1px', '1px']);
    assert.ok(new Set(wide.rows).size === 1 && Math.abs(wide.midpointOffset) <= 1, 'toolbar groups center within the editor');
    const [width, height] = win.getSize();
    try {
      win.setSize(Math.min(width, 820), height);
      let narrow;
      await wait('the actual editor window has wrapped toolbar groups', async () =>
        new Set((narrow = await grouping()).rows).size > 1);
      await frame();
      narrow = await grouping();
      assert.deepEqual(narrow.separators, narrow.rows.map((row, i) => row === narrow.rows[i - 1] ? '1px' : '0px'),
        'a separator appears only between groups sharing the same row');
      await screenshot('manual-feedback-toolbar-wrapped.png');
    } finally { win.setSize(width, height); await frame(); }
    for (const [name, label] of [['save', 'Save'], ['advanced', 'Advanced'], ['done', 'Exit'],
      ['bullet', 'Bulleted'], ['ordered', 'Numbered']]) {
      assert.equal(await page(`(() => {
        const button = document.querySelector(${q(action(name))});
        const icon = button.querySelector('svg');
        return button.ariaLabel === button.title && button.title.startsWith(${q(label)}) &&
          icon?.getAttribute('aria-hidden') === 'true' && icon.getBoundingClientRect().width >= 24 &&
          button.getBoundingClientRect().height >= 32 && !button.textContent.trim();
      })()`), true, `${name} is a recognizable labelled icon at actual scale`);
    }
    for (const mode of ['light', 'dark']) {
      await page(`document.querySelector(${q(`.custom-theme-option[data-mode=${mode}]`)}).click()`);
      await waitPage(`${mode} theme applied`, `document.body.classList.contains('dark-mode') === ${mode === 'dark'}`);
      await frame();
      const ratios = await page(`(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const pixel = canvas.getContext('2d');
        function luminance(color) {
          pixel.fillStyle = color;
          pixel.fillRect(0, 0, 1, 1);
          const channels = [...pixel.getImageData(0, 0, 1, 1).data].slice(0, 3).map(byte => {
            const c = byte / 255;
            return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
          });
          return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
        }
        return [...document.querySelectorAll('#wysiwyg-surface button svg')].map(icon => {
          const style = getComputedStyle(icon.closest('button'));
          const a = luminance(style.color), b = luminance(style.backgroundColor);
          return (Math.max(a,b) + .05) / (Math.min(a,b) + .05);
        });
      })()`);
      assert.ok(ratios.length >= 5 && ratios.every(ratio => ratio >= 3), `${mode} toolbar icon contrast: ${ratios}`);
      await screenshot(`manual-feedback-toolbar-${mode}.png`);
      await checkFirstPickerFrame(action('style'), mode, `visual-style-picker-${mode}.png`);
      await assertExact('opening and closing Style does not modify Markdown', draft);
    }
    await selectText(paragraphs, 2);
    await pointer(action('style'));
    await waitPage('the native Style picker is open', `document.querySelector(${q(action('style'))}).matches(':open')`);
    await pointer(`${action('style')} option[value=h2]`);
    await assertExact('choosing H2 from the open Style picker applies to the selected paragraph',
      draft.replace('Alpha\n', '## Alpha\n'));
    await ready();
    await click(action('undo'));
    await assertExact('Undo restores the exact source after a Style picker action', draft);
  } else if (check === 'notes') {
    const notesShown = () => page(`['ctxAddNote','ctxFindNote'].map(id =>
      !!document.getElementById(id).getClientRects().length)`);
    const rightClick = async selector => {
      const location = `(() => {
        const element = document.querySelector(${q(selector)});
        element.scrollIntoView({ block: 'center' });
        const rect = element.getBoundingClientRect();
        const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
        return element.contains(document.elementFromPoint(x, y)) && { x, y };
      })()`;
      let coordinates;
      await wait(`the pointer reaches ${selector}`, async () => (coordinates = await page(location)));
      const { x, y } = coordinates;
      win.webContents.sendInputEvent({ x, y, type: 'mouseDown', button: 'right', clickCount: 1 });
      win.webContents.sendInputEvent({ x, y, type: 'mouseUp', button: 'right', clickCount: 1 });
    };
    const card = '#notesList .notes-item[data-note-id="19"]';
    const note = '#viewer .noted-text[data-note-id="19"]';
    const noteMenu = () => page(`(() => {
      const target = document.querySelector(${q(note)});
      if (!target?.getClientRects().length) throw new Error('Missing rendered annotation');
      const { left, top } = contentWrapper.getBoundingClientRect();
      target.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, button: 2, clientX: left + 40, clientY: top + 60,
      }));
    })()`);
    const editActions = `['ctxEditNote','ctxDeleteNote'].map(id => !!document.getElementById(id).getClientRects().length)`;
    await click(action('done'));
    await waitPage('Reading restored before opening note search', `!${visualOpen}`);
    await page(`setSidePanel('notes')`);
    await rightClick(card);
    await waitPage('Reading exposes the notes-panel menu', 'notesPanelContextMenu.getClientRects().length');
    await page('hideDocumentContextMenus()');
    await click('#notesSearchToggle');
    await waitPage('Reading note search is open', 'notesSearchBar.classList.contains("visible")');
    await page(`notesSearchInput.value = 'query'; notesSearchInput.dispatchEvent(new Event('input'))`);
    await click('#openEditorBtn');
    await ready();
    await noteMenu();
    await waitPage('the real viewer context menu opened', 'contextMenu.getClientRects().length');
    assert.deepEqual(await notesShown(), [false, false], 'Reading-only note actions are hidden in Visual');
    assert.deepEqual(await page(editActions), [false, false], 'existing-note Edit and Delete are hidden in Visual');
    assert.equal(await page(`!notesSearchBar.getClientRects().length && !notesSearchInput.value`), true,
      'an existing note search is closed and cleared on entry');
    await page('hideDocumentContextMenus()');
    await rightClick(card);
    await frame();
    assert.equal(await page('notesPanelContextMenu.getClientRects().length'), 0, 'note-card Edit and Delete are unavailable in Visual');
    await click(action('advanced'));
    await waitPage('Advanced is visible with note search hidden',
      'markdownEditor.getClientRects().length && !notesSearchBar.getClientRects().length');
    await click('#exitEditBtn');
    await ready();
    await click(action('done'));
    await waitPage('Reading is restored', `!${visualOpen}`);
    await noteMenu();
    await wait('Reading restores both note actions', async () => (await notesShown()).every(Boolean));
    assert.deepEqual(await page(editActions), [true, true], 'Reading restores existing-note actions');
  } else if (check === 'toc') {
    const duplicates = path.join(evidence, 'duplicate-headings.md');
    const source = '\uFEFF# Outline\r\n\r\nAlpha\n\n# Outline\r\n\r\nBeta\n';
    fs.writeFileSync(duplicates, source);
    await open(duplicates, 'Outline');
    await page(`window.manualToc = [...document.querySelectorAll('#indexList .index-item')];
      window.manualTocIds = [...document.querySelectorAll('#viewer h1')].map(heading => heading.id)`);
    assert.equal(await page('window.manualToc.length'), 2);
    await selectText(paragraphs, 2);
    await win.webContents.insertText('x');
    await assertExact('prose changed', source.replace('Alpha', 'Alxpha'));
    await ready();
    const sameRows = `window.manualToc.every((node, at) =>
      node === document.querySelectorAll('#indexList .index-item')[at])`;
    assert.equal(await page(sameRows), true, 'prose keystroke leaves both mounted TOC buttons alone');
    await selectText('#viewer h1', 7);
    await win.webContents.insertText('x');
    await assertExact('heading changed', source.replace('Alpha', 'Alxpha').replace('Outline', 'Outlinex'));
    await ready();
    assert.equal(await page(`(${sameRows}) && window.manualToc[0].textContent === 'Outlinex' &&
      [...document.querySelectorAll('#viewer h1')].every((heading, index) =>
        heading.id === window.manualTocIds[index] && heading.id === window.manualToc[index].dataset.headerId)`),
    true, 'the edited duplicate keeps its exact TOC row and target');
    const sameTargets = `(${sameRows}) && [...document.querySelectorAll('#viewer :is(h1,h2)')].every((heading, index) =>
      heading.id === window.manualTocIds[index] && heading.id === window.manualToc[index].dataset.headerId)`;
    await selectText('#viewer h1', 8);
    shortcut('Backspace');
    await assertExact('rename creates duplicate headings', source.replace('Alpha', 'Alxpha'));
    await ready();
    await click(action('undo'));
    await assertExact('Undo restores the distinct heading', source.replace('Alpha', 'Alxpha').replace('Outline', 'Outlinex'));
    await ready();
    assert.equal(await page(sameTargets), true, 'Undo preserves both heading rows and target identities');
    await click(action('redo'));
    await assertExact('Redo restores the duplicate headings', source.replace('Alpha', 'Alxpha'));
    await ready();
    assert.equal(await page(sameTargets), true, 'Redo preserves both heading rows and target identities');
    const duplicateDraft = source.replace('Alpha', 'Alxpha');
    const leveled = duplicateDraft.replace('# Outline', '## Outline');
    await selectText('#viewer h1', 3);
    await style('h2');
    await assertExact('changing a duplicate heading level changes only its marker', leveled);
    await ready();
    assert.equal(await page(`(${sameTargets}) && window.manualToc[0].classList.contains('level-2')`), true,
      'heading level changes update the mounted row without losing its target');
    await click(action('undo'));
    await assertExact('Undo restores the original heading level', duplicateDraft);
    await ready();
    assert.equal(await page(`(${sameTargets}) && window.manualToc[0].classList.contains('level-1')`), true);
    await click(action('redo'));
    await assertExact('Redo restores the changed heading level', leveled);
    await ready();
    assert.equal(await page(`(${sameTargets}) && window.manualToc[0].classList.contains('level-2')`), true);
  } else if (check === 'space') {
    await selectText(paragraphs, 5);
    const before = await point(0, 5);
    await win.webContents.insertText(' ');
    await assertExact('Space serializes exactly, without NBSP', draft.replace('Alpha', 'Alpha&#32;'));
    await ready();
    const after = await point(0, 6);
    assert.ok(after.x > before.x && after.y === before.y, 'trailing Space advances the displayed caret at once');
    assert.equal(await page('getSelection().focusOffset'), 6);
    await screenshot('manual-feedback-space.png');
  } else if (check === 'selection') {
    const first = await point(0, 0), second = await point(1, 4);
    await drag(first, second);
    assert.deepEqual(await page(`(() => {
      const {anchorNode, anchorOffset, focusNode, focusOffset} = getSelection();
      const point = (node, offset) => [node.nodeName, node.textContent, offset];
      return [point(anchorNode, anchorOffset), point(focusNode, focusOffset)];
    })()`), [['#text', 'Alpha', 0], ['#text', 'Beta', 4]],
      'real mouse drag crosses independent paragraph hosts');
    await click(action('bullet'));
    await assertExact('bullets wrap both selected paragraphs', draft.replace('Alpha\n\nBeta', '- Alpha\n- Beta'));
    await ready();
    await click(action('ordered'));
    await assertExact('retained selection converts both list items', draft.replace('Alpha\n\nBeta', '1. Alpha\n2. Beta'));
    await click(action('undo'));
    await assertExact('Undo restores bullet list', draft.replace('Alpha\n\nBeta', '- Alpha\n- Beta'));
    await click(action('undo'));
    await assertExact('Undo restores both exact paragraphs', draft);
    await ready();
    await drag(await point(1, 4), await point(0, 0));
    await click(action('strong'));
    await assertExact('backward drag marks both paragraphs', draft.replace('Alpha\n\nBeta', '**Alpha**\n\n**Beta**'));
    await click(action('undo'));
    await assertExact('Undo restores unformatted paragraphs', draft);
    await ready();
    await drag(await point(0, 0), await point(1, 4));
    shortcut('Backspace');
    await assertExact('one Backspace erases both fully selected paragraphs, not their outer separators',
      draft.replace('Alpha\n\nBeta', ''));
    await ready();
    await win.webContents.insertText('New');
    await assertExact('typing fills the same erased source interval', draft.replace('Alpha\n\nBeta', 'New'));
    await ready();
    await click(action('undo'));
    await assertExact('Undo removes only the newly typed text', draft.replace('Alpha\n\nBeta', ''));
    await ready();
    await click(action('undo'));
    await assertExact('Undo restores both selected paragraphs', draft);
    await ready();
    await selectParagraphEdges(5, 4);
    await frame();
    shortcut('Backspace');
    await assertExact('Backspace can select from the end of one paragraph through the next',
      draft.replace('Beta', ''));
    await click(action('undo'));
    await assertExact('Undo restores the original fixture before opening the duplicates', draft);
    await ready();
    await click(action('done'));
    await waitPage('Reading before opening the duplicate fixture', '!isEditMode && !readingRenderCompletion');
    const twins = path.join(evidence, 'duplicate-paragraphs.md');
    const twinDraft = '# Outline\n\nSame text\r\n\r\nSame text\n\nNext';
    fs.writeFileSync(twins, twinDraft);
    await open(twins, 'Outline');
    await selectParagraphEdges(4, 4);
    await frame();
    shortcut('Backspace');
    await assertExact('Backspace joins same-text paragraphs across the exact selected interval',
      '# Outline\n\nSame text\n\nNext');
    await ready();
    assert.equal(await page('getSelection().focusOffset'), 4);
    await click(action('undo'));
    await assertExact('Undo restores both duplicates and their original separators', twinDraft);
    await ready();
    await click(action('done'));
    await waitPage('Reading before opening the punctuation fixture', '!isEditMode && !readingRenderCompletion');
    const punctuation = path.join(evidence, 'punctuation-join.md');
    const prefixDraft = '\uFEFF# Outline\r\n\r\n#Alpha\r\n\r\n**Right&#32;**\n\n## Next\n';
    const joined = prefixDraft.replace('#Alpha\r\n\r\n', '#');
    fs.writeFileSync(punctuation, prefixDraft);
    await open(punctuation, 'Outline');
    const selected = await page(`(() => {
      const [first, second] = document.querySelectorAll(${q(paragraphs)});
      const left = first.firstChild, right = second.querySelector('strong').firstChild;
      first.focus();
      const selection = getSelection();
      selection.setBaseAndExtent(left, 1, right, 0);
      return [selection.anchorNode.textContent, selection.anchorOffset,
        selection.focusNode.textContent, selection.focusOffset];
    })()`);
    assert.deepEqual(selected, ['#Alpha', 1, 'Right ', 0], 'the range retains the hash and all the marked suffix');
    await frame();
    shortcut('Backspace');
    await assertExact('Backspace joins the literal hash and exact marked entity', joined);
    await ready();
    assert.deepEqual(await page(`(() => {
      const paragraph = document.querySelector(${q(paragraphs)});
      const selection = getSelection(), caret = document.createRange();
      caret.setStart(paragraph, 0);
      caret.setEnd(selection.focusNode, selection.focusOffset);
      return [selection.isCollapsed, caret.toString(), paragraph.querySelector('strong')?.textContent];
    })()`), [true, '#', 'Right '], 'caret stays at the join and the marked space survives the redraw');
    await screenshot('punctuation-join-after.png');
    await click(action('undo'));
    await assertExact('Undo restores the exact hash/entity paragraphs', prefixDraft);
    await ready();
    await click(action('redo'));
    await assertExact('Redo restores the exact hash/entity join', joined);
    await save(joined, punctuation);
  } else if (check === 'backspace') {
    await selectText(paragraphs, 5);
    for (const remaining of ['Alph', 'Alp', 'Al', 'A', '']) {
      shortcut('Backspace');
      await assertExact(`repeated Backspace leaves ${q(remaining)}`, draft.replace('Alpha', remaining));
      await ready();
    }
    assert.equal(await page('document.activeElement?.classList.contains("wysiwyg-gap")'), true,
      'deleting the first character leaves an editable paragraph gap');
    await win.webContents.insertText('Z');
    await assertExact('typing after erasure keeps the deleted paragraph source position', draft.replace('Alpha', 'Z'));
    await ready();
    shortcut('Z', 'control');
    await assertExact('Undo restores the untouched deletion boundary', draft.replace('Alpha', ''));
    await ready();
    shortcut('Z', 'control');
    await assertExact('Undo restores the final character, BOM and all EOLs', draft.replace('Alpha', 'A'));
    await ready();
    assert.equal(await page('getSelection().focusOffset'), 1);
    await selectText(paragraphs, 7, 7, { index: -1 });
    shortcut('Backspace');
    await assertExact('Backspace removes both surrogate code units in one edit',
      draft.replace('Alpha', 'A').replace('Last 😀.', 'Last .'));
    await ready();
    await selectText(paragraphs, 0, 4, { index: 1 });
    shortcut('Backspace');
    let remainingDraft = draft.replace('Alpha', 'A').replace('Last 😀.', 'Last .').replace('Beta', '');
    await assertExact('selected-range deletion removes the paragraph and keeps neighbors',
      remainingDraft);
    await ready();
    await selectText('#viewer li[contenteditable=true]', 3);
    let previous = '- One';
    for (const item of ['- On', '- O', '-']) {
      shortcut('Backspace');
      remainingDraft = remainingDraft.replace(previous, item);
      await assertExact(`list Backspace leaves ${q(item)}`, remainingDraft);
      await ready();
      previous = item;
    }
    await page(`(() => {
      const code = document.querySelector('#viewer code[contenteditable=true]');
      const last = document.createRange();
      last.selectNodeContents(code);
      code.focus();
      last.setEnd(code.lastChild, code.lastChild.length - 1);
      last.collapse(false);
      getSelection().removeAllRanges();
      getSelection().addRange(last);
    })()`);
    for (const body of ['A\u0301', '']) {
      shortcut('Backspace');
      remainingDraft = remainingDraft.replace(/(?<=```js\n)[^\n]*/, body);
      await assertExact(`fenced code Backspace leaves ${q(body)}`, remainingDraft);
      await ready();
    }
    await save(remainingDraft, file);
    await click(action('done'));
    await waitPage('Reading before opening the seam fixture', '!isEditMode && !readingRenderCompletion');
    const seam = path.join(evidence, 'erased-cr-lf-seam.md');
    const seamDraft = '\uFEFF# First\rX\n## Next';
    fs.writeFileSync(seam, seamDraft);
    await open(seam, 'First');
    await selectText(paragraphs, 1);
    shortcut('Backspace');
    await assertExact('erasure leaves the original CR and LF untouched', seamDraft.replace('X', ''));
    await waitPage('the erased seam has the editable caret',
      '!readingRenderCompletion && document.activeElement?.classList.contains("wysiwyg-gap")');
    await win.webContents.insertText('Y');
    await assertExact('retyping into the erased seam does not add separators', seamDraft.replace('X', 'Y'));
  } else {
    throw new Error(`Unknown manual feedback check: ${check}`);
  }
  console.log(`PASS manual feedback: ${check}`);
}

async function runSingleProseProjection(file) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.length, 526366);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const source = bytes.toString('utf8');
  const text = 'Duplicate target: review this block without touching its identical neighbor.';
  const from = source.lastIndexOf(text);
  assert.ok(from > source.indexOf(text) && source.lastIndexOf('## End checkpoint') < from);
  const body = `visualRendered?.blocks.find(block => block.from === ${from})?.body`;
  const ready = `!readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`;
  const word = 'touching';
  const start = text.indexOf(word), end = start + word.length;
  const inventory = '#viewer table,#viewer .mermaid svg,#viewer img,#indexList .index-item';
  const selection = `(() => {
    const block = ${body}, active = document.activeElement, s = getSelection();
    return { focused: block.contains(active) && active.matches('[contenteditable=true]'),
      inside: block.contains(s.anchorNode) && block.contains(s.focusNode),
      text: s.toString(),
      backward: s.anchorNode === s.getRangeAt(0).endContainer && s.anchorOffset === s.getRangeAt(0).endOffset };
  })()`;
  await open(file, 'Markaloo Visual Stress Document');
  for (const [actionName, replacement, tag] of [
    ['strong', text.replace(word, `**${word}**`), 'P'],
    ['em', text.replace(word, `*${word}*`), 'P'],
    ['bullet', `- ${text}`, 'UL'],
    ['ordered', `1. ${text}`, 'OL'],
  ]) {
    await waitPage('the original projection is ready', ready, 45000);
    const list = tag !== 'P', selected = list ? text : word;
    await page(`(() => {
      const block = ${body};
      if (block?.textContent !== ${q(text)} || block?.tagName !== 'P' ||
          block.firstChild?.nodeType !== Node.TEXT_NODE || !block.isContentEditable) throw new Error('Invalid prose target');
      block.scrollIntoView({ block: 'center', behavior: 'instant' });
      block.focus({ preventScroll: true });
      getSelection().setBaseAndExtent(block.firstChild, ${list ? text.length : end}, block.firstChild, ${list ? 0 : start});
      window.singleProseInventory = [...document.querySelectorAll(${q(inventory)})];
    })()`);
    await frame();
    const expectedSelection = { focused: true, inside: true, text: selected, backward: true };
    assert.deepEqual(await page(selection), expectedSelection);
    const before = await page(`({ generation: renderGeneration, scroll: contentWrapper.scrollTop,
      visible: (${body}).getBoundingClientRect().bottom < contentWrapper.getBoundingClientRect().bottom,
      hasMedia: window.singleProseInventory.some(node => node.matches('svg')) &&
        window.singleProseInventory.some(node => node.matches('img')) })`);
    assert.ok(before.visible && before.hasMedia, 'the exact end paragraph and unaffected media are mounted');
    const expected = source.slice(0, from) + replacement + source.slice(from + text.length);
    await pointer(action(actionName), { scroll: false });
    await assertExact(`${actionName} changes only the final duplicate paragraph`, expected);
    await waitPage(`${actionName} projection settled`, ready, 45000);
    await screenshot(`single-prose-${actionName}.png`);
    const after = await page(`(() => {
      const next = [...document.querySelectorAll(${q(inventory)})];
      const top = (${body}).getBoundingClientRect().top;
      return { tag: (${body}).tagName, generation: renderGeneration, scroll: contentWrapper.scrollTop,
        visible: top >= document.querySelector(${q(v)}).getBoundingClientRect().bottom &&
          top < contentWrapper.getBoundingClientRect().bottom,
        retained: next.length === window.singleProseInventory.length &&
          next.every((node, i) => node === window.singleProseInventory[i]) };
    })()`);
    assert.equal(after.generation, before.generation, `${actionName} does not render the entire document`);
    assert.equal(after.tag, tag);
    assert.ok(after.retained && after.visible && Math.abs(after.scroll - before.scroll) <= 2,
      `${actionName} retains viewport and unrelated DOM: ${q({ before, after })}`);
    assert.deepEqual(await page(selection), expectedSelection);
    shortcut('Z', 'control');
    await assertExact(`${actionName} has one exact keyboard Undo`, source);
  }
  assert.deepEqual(fs.readFileSync(file), bytes);
}

async function runPartialSelection(canonicalPath) {
  const first = canonicalPath ?
    'Duplicate target: review this block without touching its identical neighbor.' : 'Before selected first sentence.';
  const second = canonicalPath ? first : 'Selected second sentence after.';
  const firstAt = canonicalPath ? 'Duplicate target: '.length : 'Before '.length;
  const secondAt = canonicalPath ? 'Duplicate target: review this block'.length : 'Selected second sentence'.length;
  const heading = canonicalPath ? 'Markaloo Visual Stress Document' : 'Partial selection';
  const file = canonicalPath || path.join(evidence, 'partial-selection.md');
  const gap = canonicalPath ? '\n\n' : '\r\n\r\n';
  const pair = first + gap + second;
  const bytes = canonicalPath ? fs.readFileSync(file) :
    Buffer.from(`\uFEFF# ${heading}${gap}${pair}\n\n<div>Keep raw</div>\n`);
  if (canonicalPath) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  } else fs.writeFileSync(file, bytes);
  const source = bytes.toString('utf8');
  assert.equal(source.indexOf(pair), source.lastIndexOf(pair), 'the fixture has one exact paragraph pair');
  assert.ok(source.includes(pair));
  const selector = '#viewer p[contenteditable=true]';
  await open(file, heading);
  if (canonicalPath) await waitPage('untouched tables and rendered Mermaid SVGs are present',
    `document.querySelector('#viewer table') && document.querySelector('#viewer .mermaid svg')`, 45000);
  const endpoints = inlineCode => page(`(() => {
    const blocks = [...document.querySelectorAll(${q(selector)})];
    const index = blocks.findIndex((value, i) => value.textContent === ${q(first)} &&
      blocks[i + 1]?.textContent === ${q(second)} && value.nextElementSibling === blocks[i + 1]);
    if (index < 0) throw new Error('No adjacent writable paragraph pair');
    blocks[index].scrollIntoView({ block: 'center', behavior: 'instant' });
    const point = (block, offset) => {
      const node = block.firstChild, range = document.createRange();
      range.setStart(node, offset);
      range.collapse(true);
      const rect = range.getBoundingClientRect();
      const x = Math.round(rect.left), y = Math.round((rect.top + rect.bottom) / 2);
      if (!block.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable drag endpoint');
      if (document.caretPositionFromPoint(x, y)?.offset !== offset) throw new Error('Inexact drag endpoint');
      return { x, y, hostIndex: blocks.indexOf(block) };
    };
    const a = blocks[index].getBoundingClientRect(), b = blocks[index + 1].getBoundingClientRect();
    const margin = { x: Math.ceil(a.left + 20), y: Math.round((a.bottom + b.top) / 2) };
    const marginTarget = document.elementFromPoint(margin.x, margin.y);
    if (!viewer.contains(marginTarget) || marginTarget.closest('[contenteditable=true]')) {
      throw new Error('The release control must reach viewer whitespace between editable hosts');
    }
    return [point(blocks[index], ${firstAt}),
      point(blocks[index + ${inlineCode ? 0 : 1}], ${inlineCode ? firstAt + 8 : secondAt}),
      point(blocks[index], ${firstAt + 4}), point(blocks[index + 1], ${secondAt - 4}), margin];
  })()`);
  const selection = (held = false, identifyHosts = false) => page(`(() => {
    const selection = getSelection();
    const read = (node, offset) => {
      const host = (node.nodeType === Node.TEXT_NODE ? node.parentElement : node).closest('[contenteditable=true]');
      const range = document.createRange();
      range.selectNodeContents(host);
      range.setEnd(node, offset);
      return [host.textContent, range.toString().length${identifyHosts ?
        `, [...document.querySelectorAll(${q(selector)})].indexOf(host)` : ''}];
    };
    if (${held}) {
      const range = CSS.highlights.get('markaloo-visual-drag')?.values().next().value ??
        (selection.rangeCount ? selection.getRangeAt(0) : null);
      return range && [read(range.startContainer, range.startOffset), read(range.endContainer, range.endOffset)];
    }
    return [read(selection.anchorNode, selection.anchorOffset), read(selection.focusNode, selection.focusOffset)];
  })()`);
  const leading = first.slice(0, firstAt), trailing = second.slice(secondAt);
  const one = first.slice(firstAt), two = second.slice(0, secondAt);
  const replacePair = replacement => source.replace(pair, () => replacement);
  const metrics = [];
  const cases = [
    ['strong', true, replacePair(`${leading}**${one}**${gap}**${two}**${trailing}`), 'strong', one],
    ['bullet', false, replacePair(`${leading}${gap}- ${one}${gap[0] === '\r' ? '\r\n' : '\n'}- ${two}${gap}${trailing}`),
      'ul > li', one],
    ['ordered', true, replacePair(`${leading}${gap}1. ${one}${gap[0] === '\r' ? '\r\n' : '\n'}2. ${two}${gap}${trailing}`),
      'ol > li', one],
    ['code', true, replacePair(`${leading}\`${one.slice(0, 8)}\`${one.slice(8)}${gap}${second}`),
      'p > code', one.slice(0, 8)],
  ];
  if (process.argv.includes('--held-selection')) {
    const initialBounds = win.getBounds();
    win.setSize(Math.max(initialBounds.width, 1560), initialBounds.height);
    await frame();
    const { rgb, width } = await page(`(() => {
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
      ctx.fillStyle = getComputedStyle(viewer).getPropertyValue('--primary-color').trim();
      ctx.fillRect(0, 0, 1, 1);
      return { rgb: [...ctx.getImageData(0, 0, 1, 1).data], width: innerWidth };
    })()`);
    const accentPixels = (image, point) => {
      const pixelScale = image.getSize().width / width;
      const bounds = { x: Math.round((point.x - 3) * pixelScale),
        y: Math.round((point.y - 4) * pixelScale), width: Math.ceil(6 * pixelScale),
        height: Math.ceil(8 * pixelScale) };
      const bitmap = image.crop(bounds).toBitmap();
      let count = 0;
      for (let i = 0; i < bitmap.length; i += 4) {
        if (bitmap[i] === rgb[2] && bitmap[i + 1] === rgb[1] && bitmap[i + 2] === rgb[0]) count++;
      }
      return count;
    };
    const move = p => win.webContents.sendInputEvent({ ...p, type: 'mouseMove', modifiers: ['leftButtonDown'] });
    for (const backward of [false, true]) {
      const [a, b, nearerA, nearerB, margin] = await endpoints(false);
      const [start, across, back] = backward ? [b, a, nearerB] : [a, b, nearerA];
      const [origin, distant, returning] = backward
        ? [[second, secondAt, b.hostIndex], [first, firstAt, a.hostIndex], [second, secondAt - 4, b.hostIndex]]
        : [[first, firstAt, a.hostIndex], [second, secondAt, b.hostIndex], [first, firstAt + 4, a.hostIndex]];
      const ordered = (anchor, focus) => backward ? [focus, anchor] : [anchor, focus];
      await pointerAt(start.x, start.y);
      const name = `held-selection-${backward ? 'backward' : 'forward'}`;
      assert.deepEqual(await selection(false, true), [origin, origin], `${name}: trusted down starts at a collapsed caret`);
      const generation = await page('renderGeneration');
      const witness = backward ? nearerA : nearerB;
      const initialPixels = accentPixels(await screenshot(`${name}-before.png`), witness);
      const release = backward ? margin : await page(`(() => {
        const viewerRect = viewer.getBoundingClientRect(), port = contentWrapper.getBoundingClientRect();
        const x = Math.round((viewerRect.left + port.left) / 2), y = ${across.y};
        if (document.elementFromPoint(x, y) !== contentWrapper) throw new Error('Expected the real viewer gutter');
        return { x, y };
      })()`);
      win.webContents.sendInputEvent({ ...start, type: 'mouseDown', button: 'left', clickCount: 1 });
      try {
        move(across);
        await frame();
        assert.deepEqual(await selection(true, true), ordered(origin, distant), `${name}: highlighted range across hosts while held`);
        const selectedPixels = accentPixels(await screenshot(`${name}-across.png`), witness);
        assert.ok(selectedPixels >= initialPixels + 8, `${name}: the distant endpoint really has visible accent paint`);
        move(back);
        await frame();
        assert.deepEqual(await selection(true, true), ordered(origin, returning), `${name}: highlight follows pointer back while held`);
        assert.equal(accentPixels(await screenshot(`${name}-returned.png`), witness), initialPixels,
          `${name}: accent paint withdraws from distant text while still held`);
        move(across);
        await frame();
        assert.deepEqual(await selection(true, true), ordered(origin, distant), `${name}: highlight follows pointer across again while held`);
        move(release);
        await frame();
        assert.deepEqual(await selection(true, true), ordered(origin, distant),
          `${name}: whitespace keeps the last valid painted endpoint`);
        assert.equal(await exact(), source, 'drag does not adopt source');
        assert.equal(await page('renderGeneration'), generation, 'drag does not redraw the document');
      } finally {
        win.webContents.sendInputEvent({ ...release, type: 'mouseUp', button: 'left', clickCount: 1 });
        await frame();
      }
      assert.equal(await page('CSS.highlights.has("markaloo-visual-drag")'), false, `${name}: no highlight after release`);
      assert.deepEqual(await selection(false, true), [origin, distant], `${name}: exact directional range after release`);
      await screenshot(`${name}-after.png`);
      console.log(`PASS ${name}: live reversal, exact release, no source adoption or redraw`);
    }
    const [start, end] = await endpoints(false);
    await pointerAt(start.x, start.y);
    win.webContents.sendInputEvent({ ...start, type: 'mouseDown', button: 'left', clickCount: 1 });
    try {
      move(end);
      await frame();
      assert.equal(await page('CSS.highlights.has("markaloo-visual-drag")'), true);
      shortcut('Tab');
      await frame();
      assert.equal(await page('CSS.highlights.has("markaloo-visual-drag")'), false, 'Tab retires the old highlight');
      await page('window.heldFocus = document.activeElement; void 0');
    } finally {
      win.webContents.sendInputEvent({ ...end, type: 'mouseUp', button: 'left', clickCount: 1 });
      await frame();
    }
    const focus = await page(`({
      same: document.activeElement === window.heldFocus,
      afterTab: window.heldFocus?.outerHTML.slice(0, 160),
      afterRelease: document.activeElement.outerHTML.slice(0, 160)
    })`);
    assert.equal(focus.same, true, `release cannot steal newer focus: ${q(focus)}`);
    assert.equal(await exact(), source, 'a retired drag does not adopt source');
    for (const mode of canonicalPath ? ['crossed', 'within', 'pressed'] : []) {
      const [origin, distant, within] = await endpoints(false);
      const crossed = mode === 'crossed';
      const pointer = crossed ? distant : mode === 'within' ? within : origin;
      const nextHost = crossed ? origin : distant;
      await pointerAt(origin.x, origin.y);
      win.webContents.sendInputEvent({ ...origin, type: 'mouseDown', button: 'left', clickCount: 1 });
      let selected;
      try {
        if (mode !== 'pressed') move(pointer);
        await frame();
        assert.equal(await page('CSS.highlights.has("markaloo-visual-drag")'), crossed,
          'the scroll starts with the intended drag ownership');
        const next = await page(`(() => {
          contentWrapper.scrollBy({ top: (${nextHost.y} - ${pointer.y}) / contentWrapper.currentCSSZoom, behavior: 'instant' });
          const position = document.caretPositionFromPoint(${pointer.x}, ${pointer.y});
          const host = position?.offsetNode.parentElement;
          return [host?.textContent, position?.offset, [...document.querySelectorAll(${q(selector)})].indexOf(host)];
        })()`);
        assert.equal(next[2], nextHost.hostIndex, 'scroll moves a different paragraph under the stationary pointer');
        assert.ok(next[1] > firstAt || nextHost.hostIndex !== origin.hostIndex, 'the scrolled range is not collapsed');
        selected = [[first, firstAt, origin.hostIndex], next];
        await frame();
        assert.deepEqual(await selection(true, true), selected, 'a stationary pointer follows scroll while still held');
      } finally {
        win.webContents.sendInputEvent({ ...pointer, type: 'mouseUp', button: 'left', clickCount: 1 });
        await frame();
      }
      assert.deepEqual(await selection(false, true), selected, 'release keeps the last range painted after scroll');
      assert.equal(await exact(), source);
    }
    win.setBounds(initialBounds);
    await frame();
  }
  async function check([command, backward, expected, targetSelector, targetText], index) {
    const inlineCode = command === 'code';
    const before = [[first, firstAt], inlineCode ? [first, firstAt + 8] : [second, secondAt]];
    const points = (await endpoints(inlineCode)).slice(0, 2);
    const start = points[backward ? 1 : 0];
    await pointerAt(start.x, start.y);
    const dragStart = Date.now();
    await drag(...(backward ? points.toReversed() : points));
    const dragAndTwoFramesMs = Date.now() - dragStart;
    assert.deepEqual(await selection(), backward ? before.toReversed() : before,
      `${command} is armed with both exact interior endpoints from trusted mouse input`);
    await screenshot(`partial-selection-${command}-before.png`);
    const armProjection = (traceIndex, removing = false) => page(`(() => {
      const viewer = document.getElementById('viewer');
      const media = [...viewer.querySelectorAll('table,.mermaid svg')];
      const images = [...viewer.querySelectorAll('img,object')];
      const headings = [...viewer.querySelectorAll('h1,h2,h3,h4,h5,h6')];
      const toc = [...document.querySelectorAll('#indexList .index-item')];
      const generation = renderGeneration, startScroll = contentWrapper.scrollTop;
      const button = document.querySelector(${q(action(command))});
      window.partialSelectionResult = null;
      const matches = () => [...viewer.querySelectorAll(${q(targetSelector)})].filter(node =>
        node.textContent === ${q(targetText)}${inlineCode ? ` && node.parentElement.textContent === ${q(first)}` : ''});
      const previous = ${removing} ? matches()[0] : null;
      if (${removing} && !previous) throw new Error('No inline code to remove');
      const mark = name => performance.mark('stress-selection-' + ${traceIndex} + '-' + name);
      button.addEventListener('click', () => {
        const start = performance.now();
        mark('input');
        const observer = new MutationObserver(() => {
          if (${removing} ? previous.isConnected || matches().length : !matches().length) return;
          observer.disconnect();
          mark('dom');
          const domMs = performance.now() - start;
          requestAnimationFrame(() => {
            mark('first-frame');
            const firstRafMs = performance.now() - start;
            requestAnimationFrame(() => {
              mark('paint-bound');
              const nextMedia = [...viewer.querySelectorAll('table,.mermaid svg')];
              const nextImages = [...viewer.querySelectorAll('img,object')];
              const nextHeadings = [...viewer.querySelectorAll('h1,h2,h3,h4,h5,h6')];
              const nextToc = [...document.querySelectorAll('#indexList .index-item')];
              window.partialSelectionResult = { domMs, firstRafMs, secondRafMs: performance.now() - start,
                documentRenders: renderGeneration - generation, startScroll, endScroll: contentWrapper.scrollTop,
                mediaBefore: media.length, mediaAfter: nextMedia.length,
                retainedMedia: media.filter((node, at) => node === nextMedia[at]).length,
                imagesBefore: images.length, imagesAfter: nextImages.length,
                retainedImages: images.filter((node, at) => node === nextImages[at]).length,
                headingsBefore: headings.length, headingsAfter: nextHeadings.length,
                retainedHeadings: headings.filter((node, at) => node === nextHeadings[at]).length,
                tocBefore: toc.length, tocAfter: nextToc.length,
                retainedToc: toc.filter((node, at) => node === nextToc[at]).length };
            });
          });
        });
        observer.observe(viewer, { childList: true, subtree: true, characterData: true });
        setTimeout(() => observer.disconnect(), 15000);
      }, { capture: true, once: true });
    })()`);
    await armProjection(index);
    const buttonPoint = () => page(`(() => {
      const button = document.querySelector(${q(action(command))});
      const rect = button.getBoundingClientRect();
      const x = Math.round((rect.left + rect.right) / 2), y = Math.round((rect.top + rect.bottom) / 2);
      if (!button.contains(document.elementFromPoint(x, y))) throw new Error('Unreachable list or mark command');
      return { x, y };
    })()`);
    const press = async () => {
      const { x, y } = await buttonPoint();
      await pointerAt(x, y);
    };
    await press();
    await assertExact(`${command} formats only the selected paragraph slices`, expected);
    await waitPage(`${command} changed-DOM and frame witness`, 'window.partialSelectionResult && !readingRenderCompletion');
    const observed = await page('window.partialSelectionResult');
    metrics.push({ command, backward, dragAndTwoFramesMs, ...observed });
    fs.writeFileSync(path.join(evidence, 'partial-selection-metrics.json'), JSON.stringify(metrics, null, 2));
    const after = command === 'strong' || inlineCode ? before : [[one, 0], [two, two.length]];
    const directedAfter = backward ? after.toReversed() : after;
    assert.deepEqual(await selection(), directedAfter,
      `${command} restores both endpoints and their direction in the rendered draft`);
    function checkProjection(observed) {
      assert.equal(observed.documentRenders, 0, `${command} uses only the local paragraph/list projection`);
      if (canonicalPath) {
        assert.equal(observed.mediaBefore, 11, 'the canonical fixture has its tables and Mermaid SVGs');
        assert.ok(observed.imagesBefore > 0, 'the canonical fixture has images');
      }
      assert.ok(observed.tocBefore > 0, 'there are mounted TOC rows to retain');
      for (const [before, after, retained] of [['mediaBefore', 'mediaAfter', 'retainedMedia'],
        ['imagesBefore', 'imagesAfter', 'retainedImages'], ['headingsBefore', 'headingsAfter', 'retainedHeadings'],
        ['tocBefore', 'tocAfter', 'retainedToc']]) {
        assert.equal(observed[after], observed[before], `${command} keeps the entire ${before} inventory`);
        assert.equal(observed[retained], observed[before], `${command} retains each unrelated ${before} node`);
      }
      assert.ok(Math.abs(observed.endScroll - observed.startScroll) <= 1, `${command} retains the viewer viewport`);
    }
    checkProjection(observed);
    await screenshot(`partial-selection-${command}-after.png`);
    const ready = `!readingRenderCompletion && visualRendered?.source ===
      window.CustomTabs.snapshotExactEditorContent()`;
    const undo = async () => {
      await click(action('undo'));
      await assertExact(`${command} is one exact Undo`, source);
      await waitPage('Undo is bound to the restored source', ready);
      assert.deepEqual(await selection(), backward ? before.toReversed() : before,
        `${command} Undo restores both endpoints and their direction`);
    };
    await undo();
    await click(action('redo'));
    await assertExact(`${command} is one exact Redo`, expected);
    await waitPage('Redo is bound to the restored edit', ready);
    assert.deepEqual(await selection(), directedAfter, `${command} Redo restores the transformed selection`);
    if (inlineCode) {
      await armProjection(cases.length, true);
      await press();
      await assertExact('Code on the same selection unwraps the exact span', source);
      await waitPage('inline code removal changed-DOM and frame witness', 'window.partialSelectionResult && !readingRenderCompletion');
      const removed = await page('window.partialSelectionResult');
      metrics.push({ command: 'code-remove', backward, ...removed });
      fs.writeFileSync(path.join(evidence, 'partial-selection-metrics.json'), JSON.stringify(metrics, null, 2));
      checkProjection(removed);
      assert.deepEqual(await selection(), directedAfter, 'inline code removal keeps the reverse selection');
      await click(action('undo'));
      await assertExact('Undo restores the inline code span', expected);
      await waitPage('Undo restores inline code in the rendered draft', ready);
    }
    await undo();
  }
  if (canonicalPath) await contentTracing.startRecording({
    included_categories: ['devtools.timeline', 'blink.user_timing', 'cc', 'viz', 'benchmark'],
    trace_options: 'record-as-much-as-possible',
  });
  try {
    for (const [index, scenario] of cases.entries()) await check(scenario, index);
  } finally {
    if (canonicalPath) await contentTracing.stopRecording(path.join(evidence, 'partial-selection-trace.json'));
  }
  assert.deepEqual(fs.readFileSync(file), bytes, 'the fixture bytes on disk remain pristine');
}

async function runContextualMedia(kind) {
  const file = path.join(evidence, 'contextual-media.md');
  const heading = 'Contextual media';
  const fields = '.wysiwyg-fields[open]';
  const field = name => `${fields} [name="${name}"]`;
  const apply = `${fields} button[type="submit"]`;
  const ready = () => waitPage('Visual has the current rendered draft', `!readingRenderCompletion &&
    visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`);
  const fieldValue = (selector, value) => page(`(() => {
    const field = document.querySelector(${q(selector)});
    if (!field) throw new Error('Missing input: ' + ${q(selector)});
    field.value = ${q(value)};
  })()`);
  const setTheme = async mode => {
    await page(`document.querySelector(${q(`.custom-theme-option[data-mode=${mode}]`)}).click()`);
    await waitPage(`${mode} theme is active`, `document.body.classList.contains('dark-mode') === ${mode === 'dark'}`);
    await ready();
  };
  const remove = `${fields} .wysiwyg-field-buttons button:first-child`;
  const checkFieldDialog = async (mode, title) => {
    await waitPage(`${mode} ${title} dialog is centered and fully visible`, `(() => {
      const dialog = document.querySelector(${q(fields)});
      const rect = dialog.getBoundingClientRect();
      const heading = document.getElementById(dialog.getAttribute('aria-labelledby'));
      return dialog.matches(':modal') && dialog.contains(heading) && heading.textContent === ${q(title)} &&
        Math.abs(rect.left + rect.width / 2 - innerWidth / 2) <= 2 &&
        Math.abs(rect.top + rect.height / 2 - innerHeight / 2) <= 2 &&
        Math.min(rect.left, rect.top) > 10 &&
        !dialog.getAnimations().some(animation => animation.playState === 'running') &&
        getComputedStyle(dialog).colorScheme === ${q(mode)};
    })()`);
    const readContrast = () => page(`(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const pixel = canvas.getContext('2d');
      const luminance = color => {
        pixel.fillStyle = color;
        pixel.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(pixel.getImageData(0, 0, 1, 1).data).slice(0, 3).map(byte => {
          const c = byte / 255;
          return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
        });
        return r * .2126 + g * .7152 + b * .0722;
      };
      const dialog = document.querySelector(${q(fields)});
      return [...dialog.querySelectorAll('input, select, button:not([hidden]), .wysiwyg-field-description')]
        .map(control => {
          const { color, backgroundColor } = getComputedStyle(control);
          const a = luminance(color), b = luminance(control.matches('.wysiwyg-field-description')
            ? getComputedStyle(dialog).backgroundColor : backgroundColor);
          return { name: control.name || control.textContent, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
        });
    })()`);
    const checkContrast = (state, contrast) => assert.ok(contrast.length >= 2 && contrast.every(item => item.ratio >= 4.5),
      `${mode} ${title} ${state} field and button contrast: ${q(contrast)}`);
    checkContrast('resting', await readContrast());
    if (title === 'Edit image') {
      const point = await page(`(() => {
        const box = document.querySelector(${q(remove)}).getBoundingClientRect();
        return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) };
      })()`);
      win.webContents.sendInputEvent({ type: 'mouseMove', ...point });
      await waitPage('Remove is actually hovered', `document.querySelector(${q(remove)}).matches(':hover')`);
      await waitPage('Remove hover styling has settled',
        `!document.querySelector(${q(remove)}).getAnimations().some(animation => animation.playState === 'running')`);
      checkContrast('hovered Remove', await readContrast());
    }
  };
  const focusApply = async (first = 'language', intermediate = []) => {
    await waitPage(`${first} initially has focus`, `document.activeElement.matches(${q(field(first))})`);
    for (const selector of intermediate) {
      shortcut('Tab');
      await waitPage(`Tab reaches ${selector}`, `document.activeElement.matches(${q(selector)})`);
    }
    shortcut('Tab');
    await waitPage('Tab reaches Cancel', `document.activeElement.textContent === 'Cancel'`);
    shortcut('Tab');
    await waitPage('Tab reaches Apply with a visible keyboard focus ring', `document.activeElement.matches(${q(apply)}) &&
      document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle === 'solid'`);
  };
  const applyWithEnter = async (...focus) => {
    await focusApply(...focus);
    await page(`(() => {
      window.codeSubmitWasTrusted = false;
      document.querySelector(${q(`${fields} form`)}).addEventListener('submit', event => {
        window.codeSubmitWasTrusted = event.isTrusted && event.submitter?.matches(${q(apply)});
      }, { capture: true, once: true });
    })()`);
    // Electron keyDown/keyUp alone omit the character event that activates a submit button.
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
    win.webContents.sendInputEvent({ type: 'char', keyCode: 'Enter' });
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
    await waitPage('Enter natively submits the focused Apply action', `window.codeSubmitWasTrusted &&
      !document.querySelector(${q(fields)})`);
  };
  const pointerToCodeText = selector => page(`(() => {
    const node = document.querySelector(${q(selector)});
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT).nextNode();
    const glyph = document.createRange();
    glyph.setStart(text, 0);
    glyph.setEnd(text, 1);
    const box = glyph.getBoundingClientRect();
    return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) };
  })()`).then(({ x, y }) => pointerAt(x, y));
  const code = '#viewer pre > code';
  const prose = '#viewer p[contenteditable=true]';
  const logo = String.raw`![Logo](logo\(2026\).png (Original))`;
  const above = Array.from({ length: 60 }, (_, i) => `Paragraph before the table ${i + 1}.\r\n\r\n`).join('');
  const below = Array.from({ length: 25 }, (_, i) => `Paragraph after the table ${i + 1}.\n\n`).join('');
  const opaque = Array.from({ length: 85 }, (_, i) => `<div>Opaque viewport line ${i + 1}.</div>\n`).join('');
  const longCodeBody = 'x'.repeat(1800);
  const source = `\uFEFF# ${heading}\r\n\r\n` + (kind === 'table' ? `${table}\r\n\r\n${above}${table}\n\n${below}${opaque}\n${diagram}\n`
    : kind === 'code' ? 'Convert me.\r\n\r\n~~~js\r\nlet x = 1;\nlet y = 2;\r\n~~~\n\n```unrecognized-id\nkeep me\n```\n\n' + longCodeBody + '\n'
      : `Insert after this paragraph.\r\n\r\n${logo}\r\n\r\n${logo}\n\n[Jump to heading](#contextual-media)\n`);
  if (kind !== 'code-fence') {
    fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
    if (kind === 'image') fs.copyFileSync(path.join(evidence, 'logo.png'), path.join(evidence, 'logo(2026).png'));
    fs.writeFileSync(file, source);
    await open(file, heading);
    await ready();
  }
  if (kind === 'table') {
    const measure = (anchor = `viewer.querySelectorAll('table')[1]`) => page(`(() => {
      const scroller = getViewerScroller(), table = viewer.querySelectorAll('table')[1], block = ${anchor};
      const port = scroller.getBoundingClientRect();
      const toolbarBottom = document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom;
      const tableRect = table.getBoundingClientRect();
      return { top: scroller.scrollTop, offset: block.getBoundingClientRect().top - port.top,
        tableHeight: tableRect.height, tableAbove: tableRect.bottom < port.top,
        tableBehindToolbar: tableRect.bottom > port.top && tableRect.bottom < toolbarBottom };
    })()`);
    const second = source.lastIndexOf(table);
    await page(`viewer.querySelectorAll('table')[1].scrollIntoView({ block: 'center', behavior: 'instant' }); true`);
    await frame();
    const before = await measure();
    assert.ok(before.top > 1000 && before.offset > 0, `the duplicate really is far down and visible: ${q(before)}`);
    await openRenderedContext('Table', 2);
    await waitPage('the dialog owns the exact scrolled duplicate', `tableCellDialog.open &&
      tableCellSession?.selection.originalTableStart === ${second}`);
    await page(`window.originalContextTables = [...viewer.querySelectorAll('table')];
      window.originalContextDiagram = viewer.querySelector('.mermaid-container > .mermaid > svg');
      window.originalContextGeneration = renderGeneration`);
    assert.ok(await page('window.originalContextDiagram?.isConnected && window.originalContextTables.length === 2'),
      'the mounted neighbors are actual original objects');
    const openingBeforeEdit = await measure();
    assert.ok(openingBeforeEdit.top > 1000, 'the modal opens while the duplicate is still far down');
    await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
    await win.webContents.insertText('Updated second');
    await pointer('#tableCellUpdate');
    const expected = source.slice(0, second) + source.slice(second).replace('Same', 'Updated second');
    await assertExact('deep Table edit changes exactly the selected duplicate', expected);
    await ready();
    await assertRenderedContextFocus('Table');
    assert.equal(await page(`(() => {
      const tables = viewer.querySelectorAll('table');
      return renderGeneration === window.originalContextGeneration && tables.length === 2 &&
        tables[0] === window.originalContextTables[0] && tables[1] !== window.originalContextTables[1] &&
        viewer.querySelector('.mermaid-container > .mermaid > svg') === window.originalContextDiagram;
    })()`), true, 'Table Update projects one table without redrawing the viewer or adjacent diagram');
    await frame();
    const after = await measure();
    assert.ok(after.top > 1000 && Math.abs(after.offset - openingBeforeEdit.offset) <= 2,
      `Table update returns to the scrolled duplicate viewport: ${q({ openingBeforeEdit, after })}`);
    await screenshot('table-update-viewport.png');
    await click(action('undo'));
    await assertExact('Undo restores the deep duplicate table with exact mixed EOLs', source);
    await ready();
    await openRenderedContext('Table', 2);
    const opening = await measure();
    const admitted = await page(`(() => {
      const scroller = getViewerScroller();
      const admitted = readingViewport.beginChange(true);
      scroller.scrollTop += 176;
      return !!admitted && readingViewport.isPermitCurrent(admitted.permit);
    })()`);
    assert.ok(admitted, 'a newer viewport action obtained ownership while Table was open');
    await frame();
    const newer = await measure();
    assert.ok(Math.abs(newer.offset - opening.offset) > 100, 'the newer viewport moved away from the captured anchor');
    await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
    await win.webContents.insertText('Updated second');
    await pointer('#tableCellUpdate');
    await assertExact('the newer viewport does not prevent the exact Table update', expected);
    await ready();
    await frame();
    const settled = await measure();
    assert.ok(settled.top > 1000 && Math.abs(settled.offset - newer.offset) <= 2,
      `Table update respects the newer viewport: ${q({ opening, newer, settled })}`);
    await assertRenderedContextFocus('Table');
    await screenshot('table-update-newer-viewport.png');
    await click(action('undo'));
    await assertExact('Undo after the newer viewport restores the exact table', source);
    await ready();
    await openRenderedContext('Table', 2);
    const belowTable = `[...viewer.querySelectorAll('p')].find(block => block.textContent === 'Paragraph after the table 1.')`;
    await page(`(() => {
      const toolbarBottom = document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom;
      const tableBottom = viewer.querySelectorAll('table')[1].getBoundingClientRect().bottom;
      const scroller = getViewerScroller();
      scroller.style.overflowAnchor = 'none';
      scroller.scrollTop += (tableBottom - toolbarBottom + 8) / scrollerScale(scroller);
    })()`);
    await frame();
    const movedBelow = await measure(belowTable);
    assert.ok(movedBelow.tableBehindToolbar, 'the edited table overlaps the raw viewport but is hidden behind the toolbar');
    const longCell = 'expanded cell '.repeat(28).trim();
    const expansionGeneration = await page('renderGeneration');
    await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
    await win.webContents.insertText(longCell);
    await pointer('#tableCellUpdate');
    const expanded = source.slice(0, second) + source.slice(second).replace('Same', longCell);
    await assertExact('expanding the table changes only the selected cell', expanded);
    await ready();
    await frame();
    const afterExpansion = await measure(belowTable);
    assert.ok(afterExpansion.tableHeight > movedBelow.tableHeight + 10, 'the table actually changes height above the viewport');
    assert.equal(await page('renderGeneration'), expansionGeneration, 'the height-changing Table edit was locally projected');
    assert.ok(afterExpansion.top > movedBelow.top && Math.abs(afterExpansion.offset - movedBelow.offset) <= 2,
      `Table update preserves the visible paragraph when the table grows above it: ${q({ movedBelow, afterExpansion })}`);
    await screenshot('table-update-below-viewport.png');
    await click(action('undo'));
    await assertExact('Undo restores the unexpanded duplicate table', source);
    await ready();
    for (const fallback of [false, true]) {
      await openRenderedContext('Table', 2);
      await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
      await win.webContents.insertText(longCell);
      const generation = await page(`(() => {
        window.supersedingTableScroll = null;
        if (${fallback}) mermaidSvgCache.clear();
        let changes = 0;
        const succeed = () => {
          if (window.CustomTabs.snapshotExactEditorContent() !== ${q(expanded)} ||
              ++changes !== ${fallback ? 2 : 1}) return;
          window.removeEventListener('reading-viewport-invalidated', succeed);
          const scroller = getViewerScroller();
          const intent = readingViewport.beginChange(true);
          scroller.scrollTop += 176;
          window.supersedingTableScroll = {
            top: scroller.scrollTop,
            admitted: readingViewport.isPermitCurrent(intent?.permit),
          };
        };
        window.addEventListener('reading-viewport-invalidated', succeed);
        return renderGeneration;
      })()`);
      await pointer('#tableCellUpdate');
      await assertExact('a reentrant viewport action does not prevent exact Table adoption', expanded);
      await ready();
      assert.equal(await page('renderGeneration'), generation + Number(fallback),
        'the case drove the intended Table projection or fallback');
      const supersedingScroll = await page('window.supersedingTableScroll');
      assert.ok(supersedingScroll?.admitted, 'new viewport ownership was admitted during the expected invalidation');
      assert.ok(Math.abs((await measure()).top - supersedingScroll.top) <= 1,
        `Table must not restore a superseded viewport permit during ${fallback ? 'fallback render' : 'source adoption'}`);
      await click(action('undo'));
      await assertExact('Undo restores the exact table after reentrant viewport ownership', source);
      await ready();
    }
    await openRenderedContext('Table', 2);
    const opaqueLine = `[...viewer.querySelectorAll('div[data-block-hash]')].find(block => block.textContent === 'Opaque viewport line 40.')`;
    await page(`(() => {
      window.opaqueViewportLine = ${opaqueLine};
      window.opaqueViewportLine.scrollIntoView({ block: 'center', behavior: 'instant' });
    })()`);
    await frame();
    assert.ok(await page(`(() => {
      const scroller = getViewerScroller();
      const port = scroller.getBoundingClientRect();
      const rect = window.opaqueViewportLine.getBoundingClientRect();
      return rect.top > port.top && rect.bottom < port.bottom &&
        !visualRendered.blocks.some(({ body }) => {
          const box = body.getBoundingClientRect();
          return box.height > 0 && box.bottom > port.top && box.top < port.bottom;
        });
    })()`), 'only unmapped opaque DOM occupies the current viewport');
    const beforeOpaque = await measure('window.opaqueViewportLine');
    await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
    await win.webContents.insertText(longCell);
    await pointer('#tableCellUpdate');
    await assertExact('the table update leaves unmapped opaque content byte-identical', expanded);
    await ready();
    await frame();
    const afterOpaque = await measure(opaqueLine);
    assert.ok(afterOpaque.tableHeight > beforeOpaque.tableHeight + 10 && afterOpaque.top > beforeOpaque.top &&
      Math.abs(afterOpaque.offset - beforeOpaque.offset) <= 2 &&
      await page(`window.opaqueViewportLine === (${opaqueLine})`),
      `Table update preserves the retained visible opaque node: ${q({ beforeOpaque, afterOpaque })}`);
    await screenshot('table-update-opaque-viewport.png');
    await click(action('undo'));
    await assertExact('Undo after preserving the opaque viewport restores the exact table', source);
    await ready();
    for (const gesture of ['wheel', 'touchstart']) {
      await openRenderedContext('Table', 2);
      await page(`(() => {
        const run = mermaid.run;
        mermaidSvgCache.clear();
        window.resumeVisualTableRender = null;
        mermaid.run = async function (...args) {
          await new Promise(resolve => { window.resumeVisualTableRender = resolve; });
          return run.apply(this, args);
        };
        window.unparkVisualTableRender = () => {
          mermaid.run = run;
          window.resumeVisualTableRender?.();
        };
      })()`);
      let movedTop;
      try {
        await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4);
        await win.webContents.insertText('Updated second');
        await pointer('#tableCellUpdate');
        await waitPage('the Table dialog has closed while its renderer awaits Mermaid',
          `!tableCellDialog.open && !!readingRenderCompletion && typeof window.resumeVisualTableRender === 'function'`);
        const point = await page(`(() => {
          const button = document.querySelector(${q(action('code'))});
          const box = button.getBoundingClientRect();
          const x = Math.round(box.left + box.width / 2), y = Math.round(box.top + box.height / 2);
          if (!button.contains(document.elementFromPoint(x, y))) throw new Error('The sticky toolbar does not own the gesture target');
          window.tableGesture = null;
          window.addEventListener(${q(gesture)}, event => {
            window.tableGesture = { trusted: event.isTrusted, hit: button.contains(event.target),
              delta: event.deltaY, touches: event.touches?.length };
          }, { capture: true, once: true });
          return { x, y };
        })()`);
        if (gesture === 'touchstart') {
          await page('getViewerScroller().scrollTop = 850');
          await frame();
        }
        const { pendingTop, maxTop } = await page(`(() => {
          const scroller = getViewerScroller();
          return { pendingTop: scroller.scrollTop, maxTop: scroller.scrollHeight - scroller.clientHeight };
        })()`);
        assert.ok(maxTop > 800, 'the pending render has enough scroll travel to exercise newer input');
        win.focus();
        if (gesture === 'wheel') {
          win.webContents.sendInputEvent({ type: 'mouseWheel', ...point, deltaX: 0,
            deltaY: pendingTop < maxTop / 2 ? -400 : 400, canScroll: true });
        } else {
          const cdp = win.webContents.debugger;
          cdp.attach('1.3');
          try {
            await cdp.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true });
            const touch = (type, touchPoints) => cdp.sendCommand('Input.dispatchTouchEvent', { type, touchPoints });
            await touch('touchStart', [point]);
            for (let dy = 40; dy <= 280; dy += 40) {
              await touch('touchMove', [{ ...point, y: point.y + dy }]);
              await frame();
            }
            await touch('touchCancel', []);
          } finally {
            try { await cdp.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: false }); }
            finally { cdp.detach(); }
          }
        }
        await waitPage(`trusted ${gesture} over the toolbar reached Markaloo`, `window.tableGesture?.trusted &&
          window.tableGesture.hit && ${gesture === 'wheel' ? 'Math.abs(window.tableGesture.delta) > 0' : 'window.tableGesture.touches === 1'}`);
        try {
          await waitPage(`trusted ${gesture} over the toolbar moved the pending viewer`,
            `Math.abs(getViewerScroller().scrollTop - ${pendingTop}) > 100`);
        } catch (error) {
          throw new Error(`Pending viewport did not move: ${q({ pendingTop, maxTop, observed: await page(
            `({ ...window.tableGesture, top: getViewerScroller().scrollTop })`) })}`, { cause: error });
        }
        await frame();
        movedTop = await page('getViewerScroller().scrollTop');
      } finally { await page('window.unparkVisualTableRender()'); }
      await assertExact(`newer ${gesture} does not change the applied draft`, expected);
      await ready();
      await frame();
      const afterInput = await page('getViewerScroller().scrollTop');
      assert.ok(Math.abs(afterInput - movedTop) <= 2,
        `finishing a pending Table render never overwrites newer ${gesture} intent: ${q({ movedTop, afterInput })}`);
      if (gesture === 'wheel') {
        await click(action('undo'));
        await assertExact('Undo restores the original table before the touch check', source);
        await ready();
      }
    }
  } else if (kind === 'code' || kind === 'code-fence') {
    if (kind === 'code-fence') {
      return (await runMixedFenceRelabel()) ? 1 : 0;
    }
    await selectText(prose, 0, 7);
    await pointer(action('code'));
    const inlined = source.replace('Convert me.', '`Convert` me.');
    await assertExact('the Code icon wraps only the partial selection without opening a dialog', inlined);
    assert.equal(await page(`!document.querySelector(${q(fields)}) &&
      document.querySelector('#viewer p > code')?.textContent === 'Convert'`), true);
    await click(action('undo'));
    await assertExact('one Undo restores the inline code edit', source);
    await ready();
    for (const mode of ['light', 'dark']) {
      await setTheme(mode);
      await selectText(prose, 'Convert me.'.length, 0);
      await pointer(action('code'));
      await assertExact('opening Code language chooser does not change Markdown', source);
      await waitPage('language chooser has generic and real bundled syntax options', `(() => {
        const list = document.querySelector(${q(field('language'))});
        return list?.tagName === 'SELECT' && list.value === '' &&
          Array.from(list.options).some(option => option.value === 'javascript') &&
          Array.from(list.options).every(option => !option.value || !!Prism.languages[option.value]) &&
          list.options[0].textContent === 'Plain text / generic code';
      })()`);
      await checkFieldDialog(mode, 'Create code block');
      await checkFirstPickerFrame(field('language'), mode, `visual-language-picker-${mode}.png`);
      await focusApply();
      await screenshot(`code-language-chooser-${mode}.png`);
      shortcut('Escape');
      await waitPage('Escape cancels from focused Apply', `!document.querySelector(${q(fields)})`);
      await assertExact('Escape leaves the original selected paragraph exact', source);
    }
    await selectText(prose, 0, 'Convert me.'.length);
    await pointer(action('code'));
    await fieldValue(field('language'), 'python');
    await applyWithEnter();
    const converted = source.replace('Convert me.', '```python\r\nConvert me.\r\n```');
    await assertExact('language selection converts only the selected paragraph', converted);
    await ready();
    assert.equal(await page(`document.querySelector('#viewer pre > code.language-python')?.textContent.trim()`), 'Convert me.');
    assert.equal(await page(`document.querySelector(${q(`${code}.language-js`)})?.isContentEditable`), false);
    await pointerToCodeText(`${code}.language-js`);
    await pointer(action('code'));
    assert.equal(await page(`document.querySelector(${q(field('language'))}).value`), 'js');
    shortcut('Escape');
    await waitPage('the first fence dialog is closed', `!document.querySelector(${q(fields)})`);
    await pointerToCodeText(`${code}.language-js`);
    const range = await page(`(() => {
      const codeBlock = document.querySelector(${q(`${code}.language-python`)});
      codeBlock.scrollIntoView({ block: 'center', behavior: 'instant' });
      const text = document.createTreeWalker(codeBlock, NodeFilter.SHOW_TEXT).nextNode();
      const point = offset => {
        const caret = document.createRange();
        caret.setStart(text, offset);
        caret.collapse(true);
        const box = caret.getBoundingClientRect();
        return { x: Math.round(box.left), y: Math.round(box.top + box.height / 2) };
      };
      return { from: point(1), to: point(6) };
    })()`);
    await drag(range.from, range.to);
    await waitPage('a real drag selects text inside the writable Python fence', `(() => {
      const selected = document.getSelection();
      const codeBlock = document.querySelector(${q(`${code}.language-python`)});
      return !selected.isCollapsed && codeBlock.contains(selected.anchorNode) && codeBlock.contains(selected.focusNode);
    })()`);
    await pointer(action('code'));
    await waitPage('the language chooser follows the drag instead of the prior fence',
      `document.querySelector(${q(field('language'))})?.value === 'python'`);
    await fieldValue(field('language'), 'javascript');
    await pointer(apply);
    await assertExact('only the newly selected fence is relabeled', converted.replace('```python', '```javascript'));
    await ready();
    await click(action('undo'));
    await assertExact('Undo restores both exact fences', converted);
    await ready();
    await pointerToCodeText(`${code}.language-js`);
    await pointer(action('code'));
    assert.equal(await page(`document.querySelector(${q(field('language'))}).value`), 'js');
    await fieldValue(field('language'), '');
    await applyWithEnter();
    const generic = converted.replace('~~~js', '~~~');
    await assertExact('plain text removes only the existing fence label', generic);
    await ready();
    await selectText(`${code}.language-unrecognized-id`, 2);
    await pointer(action('code'));
    assert.equal(await page(`document.querySelector(${q(field('language'))})?.readOnly &&
      document.querySelector(${q(field('language'))}).value === 'unrecognized-id' &&
      document.querySelector(${q(apply)}).hidden`), true);
    shortcut('Escape');
    await assertExact('the unknown language fence remains byte-exact', generic);
    await click(action('undo'));
    await assertExact('Undo restores the original labeled multiline code', converted);
    await click(action('undo'));
    await assertExact('Undo restores the unconverted prose', source);
    await ready();
    await page(`(() => {
      document.getElementById('zoomReset').click();
      for (let i = 0; i < 5; i++) document.getElementById('zoomOut').click();
    })()`);
    await frame();
    await selectText(prose, 0, 0, { index: -1 });
    await click(action('code'));
    await applyWithEnter();
    const unlabeled = source.replace(longCodeBody, '```\n' + longCodeBody + '\n```');
    await assertExact('create the exact long plain fence at 50% zoom', unlabeled);
    await ready();
    const longCode = `${code}[contenteditable=true]`;
    const clipped = await page(`(() => {
      const codeBlock = [...document.querySelectorAll(${q(longCode)})].at(-1);
      const pre = codeBlock.parentElement, text = codeBlock.firstChild;
      pre.scrollLeft = 0;
      const box = pre.getBoundingClientRect();
      const range = document.createRange();
      const visibleRight = box.left + (pre.clientLeft + pre.clientWidth) / 2;
      const unscaledRight = box.left + pre.clientLeft + pre.clientWidth;
      for (let offset = 1; offset < text.length - 1; offset++) {
        range.setStart(text, offset);
        range.collapse(true);
        const x = range.getBoundingClientRect().right;
        if (x > visibleRight + 24 && x < unscaledRight - 24) {
          return { offset, x, visibleRight, unscaledRight, width: box.width, client: pre.clientWidth };
        }
      }
      return null;
    })()`);
    assert.ok(clipped && Math.abs(clipped.width / clipped.client - 0.5) < 0.02,
      'the zoomed PRE clips a caret that the unscaled width would admit');
    await selectText(longCode, clipped.offset, clipped.offset, { index: -1, preventScroll: true });
    assert.equal(await page(`document.querySelectorAll(${q(longCode)})[document.querySelectorAll(${q(longCode)}).length - 1]
      .parentElement.scrollLeft`), 0, 'selection setup leaves the clipped caret unrevealed');
    await click(action('code'));
    await fieldValue(field('language'), 'javascript');
    await applyWithEnter();
    await assertExact('relabel changes only the long fence language', unlabeled.replace('```\n' + longCodeBody, '```javascript\n' + longCodeBody));
    const revealed = await page(`(() => {
      const codeBlock = document.querySelector('#viewer code.language-javascript[contenteditable=true]');
      const pre = codeBlock.parentElement, selection = getSelection(), caret = selection.getRangeAt(0).cloneRange();
      const start = caret.cloneRange(), box = pre.getBoundingClientRect();
      start.setStart(codeBlock, 0);
      return { x: caret.getBoundingClientRect().right, left: box.left + pre.clientLeft / 2,
        right: box.left + (pre.clientLeft + pre.clientWidth) / 2, scroll: pre.scrollLeft,
        offset: start.toString().length };
    })()`);
    assert.equal(revealed.offset, clipped.offset, 'relabel preserves the exact caret offset');
    assert.ok(revealed.scroll > 0 && revealed.x >= revealed.left && revealed.x < revealed.right,
      `relabel reveals the caret inside the zoomed PRE: ${q(revealed)}`);
    await screenshot('code-language-relabel-zoom-50.png');
    await click(action('undo'));
    await assertExact('zoomed Undo restores the exact unlabeled fence', unlabeled);
    await click(action('undo'));
    await assertExact('zoomed Undo restores the original long paragraph', source);
    await save(source, file);
    assert.equal(await runMixedFenceRelabel(), 0, 'mixed fence relabel checks failed');
    async function runMixedFenceRelabel() {
      let passed = 0, failed = 0;
      const check = (ok, name, detail) => {
        if (ok) passed++;
        else failed++;
        console.log(ok ? `PASS  ${name}` : `FAIL  ${name}  -> ${q(detail)}`);
      };
      for (const zoom of [100, 50]) {
        const mixedFile = path.join(evidence, `mixed-fence-${zoom}.md`);
        const mixedFence = '```js\r\nconst value = "' + 'x'.repeat(1800) + '";\n```';
        const mixed = `\uFEFF# Mixed code\r\n\r\n${mixedFence}\n\n${'Before second fence.\r\n\r\n'.repeat(70)}` +
          `${mixedFence}\r\n\r\n${'After second fence.\n\n'.repeat(30)}`;
        const secondAt = mixed.lastIndexOf(mixedFence);
        const updated = mixed.slice(0, secondAt) + mixed.slice(secondAt).replace('```js', '```python');
        const mapped = `visualRendered?.blocks.find(entry => entry.from === ${secondAt})?.body`;
        fs.writeFileSync(mixedFile, mixed);
        await open(mixedFile, 'Mixed code');
        await ready();
        await page(`(() => {
          document.getElementById('zoomReset').click();
          for (let i = 0; i < ${(100 - zoom) / 10}; i++) document.getElementById('zoomOut').click();
          const pre = ${mapped};
          const first = viewer.querySelector('pre > code.language-js')?.parentElement;
          if (!pre || pre === first || !first || pre.querySelector('code')?.isContentEditable)
            throw new Error('Expected the second read-only mixed-EOL fence');
          pre.scrollIntoView({ block: 'center', behavior: 'instant' });
          pre.scrollLeft = 300;
          if (pre.scrollLeft < 298) throw new Error('The target fence does not actually overflow');
          window.mixedFenceBefore = { first, generation: renderGeneration,
            top: pre.getBoundingClientRect().top, left: pre.scrollLeft };
        })()`);
        await frame();
        const point = await page(`(() => {
          const pre = ${mapped};
          const rect = pre.firstElementChild.getBoundingClientRect(), port = pre.getBoundingClientRect();
          const x = Math.round(port.left + port.width / 2), y = Math.round(rect.top + rect.height / 2);
          if (!pre.firstElementChild.contains(document.elementFromPoint(x, y)) ||
              !pre.firstElementChild.contains(document.caretRangeFromPoint(x, y)?.startContainer))
            throw new Error('Second exact fence text is not reachable in its horizontal scrollport');
          return { x, y };
        })()`);
        await pointerAt(point.x, point.y);
        await drag({ x: point.x + 15, y: point.y }, { x: point.x - 15, y: point.y });
        const codeSelection = `(() => {
          const code = (${mapped})?.firstElementChild, selection = getSelection();
          const offset = (node, at) => {
            if (!code?.contains(node)) return null;
            const range = new Range();
            range.setStart(code, 0); range.setEnd(node, at);
            return range.toString().length;
          };
          return [offset(selection.anchorNode, selection.anchorOffset), offset(selection.focusNode, selection.focusOffset)];
        })()`;
        const selected = await page(codeSelection);
        assert.ok(selected[0] > selected[1] && selected[1] > 80, 'the trusted drag reached the clipped right-hand text');
        await pointer(action('code'), { scroll: false });
        await waitPage('the second mixed fence opened the Code language picker',
          `document.querySelector(${q(field('language'))})?.value === 'js'`);
        await fieldValue(field('language'), 'python');
        await pointer(apply, { scroll: false });
        await assertExact(`mixed fence at ${zoom}% changes only the second label`, updated);
        passed++;
        await ready();
        const after = await page(`(() => {
          const pre = ${mapped}, code = pre?.firstElementChild, before = window.mixedFenceBefore;
          const rect = pre?.getBoundingClientRect(), port = getViewerScroller().getBoundingClientRect();
          const top = Math.max(port.top, document.querySelector(${q(v)}).getBoundingClientRect().bottom);
          return { focus: document.activeElement === code, caret: !!code?.contains(getSelection().focusNode),
            visible: !!rect && rect.bottom > top && rect.top < port.bottom && Math.abs(rect.top - before.top) <= 2,
            horizontal: Math.abs(pre.scrollLeft - before.left) <= 2,
            selection: ${codeSelection},
            readOnly: code?.isContentEditable === false && code.matches('.language-python'),
            local: renderGeneration === before.generation,
            first: before.first === viewer.querySelector('pre > code.language-js')?.parentElement };
        })()`);
        await screenshot(`code-language-mixed-duplicate-${zoom}.png`);
        check(after.focus && after.caret && after.visible && after.horizontal && after.readOnly &&
          after.selection.every((offset, i) => offset === selected[i]),
          `mixed fence at ${zoom}% keeps the exact read-only target focused and situated`, after);
        check(after.local && after.first, `mixed fence at ${zoom}% relabels locally and retains the other duplicate`, after);
        if (after.focus && after.caret && after.readOnly) {
          await win.webContents.insertText('must not edit the code body');
          await assertExact(`typing after the mixed fence at ${zoom}% cannot change its body or neighboring prose`, updated);
          passed++;
          shortcut('Tab');
          await waitPage('the temporary Code focus binding is released after Tab', `(() => {
            const code = (${mapped})?.firstElementChild;
            return !!code && document.activeElement !== code && !code.hasAttribute('tabindex');
          })()`);
        } else console.log(`NOT RUN: mixed fence at ${zoom}% did not establish focused read-only typing`);
        await pointer(action('undo'), { scroll: false });
        await assertExact(`one Undo restores the mixed fence at ${zoom}%`, mixed);
        passed++;
        await ready();
      }
      const emojiFile = path.join(evidence, 'duplicate-fence-rendered-emoji.md');
      const emojiFence = '```js\nconst value = ":star: duplicate fence";\n```';
      const emojiSource = `# Rendered code text\n\n${emojiFence}\n\nBetween duplicates.\n\n${emojiFence}\n`;
      const firstAt = emojiSource.indexOf(emojiFence), lastAt = emojiSource.lastIndexOf(emojiFence);
      const emojiUpdated = emojiSource.slice(0, lastAt) + emojiSource.slice(lastAt).replace('```js', '```python');
      fs.writeFileSync(emojiFile, emojiSource);
      await open(emojiFile, 'Rendered code text');
      await ready();
      await page(`document.getElementById('zoomReset').click()`);
      const boundCode = at => `visualRendered?.blocks.find(entry => entry.from === ${at})?.body?.firstElementChild`;
      async function dragCode(at) {
        const code = boundCode(at);
        const point = await page(`(() => {
          const code = ${code};
          if (!code || code.isContentEditable || !code.textContent.includes('⭐'))
            throw new Error('Expected transformed read-only fence text');
          code.scrollIntoView({ block: 'center', behavior: 'instant' });
          const range = new Range();
          range.selectNodeContents(code);
          const rect = range.getClientRects()[0];
          const y = Math.round(rect.top + rect.height / 2);
          const from = { x: Math.round(rect.left + 32), y }, to = { x: Math.round(rect.left + 3), y };
          if (![from, to].every(point => code.contains(document.caretRangeFromPoint(point.x, point.y)?.startContainer)))
            throw new Error('The intended code text is not reachable');
          return { from, to };
        })()`);
        await drag(point.from, point.to);
      }
      function codeOffsets(at) {
        return page(`(() => {
          const code = ${boundCode(at)}, selection = getSelection();
          const offset = (node, at) => {
            if (!code?.contains(node)) return null;
            const range = new Range();
            range.setStart(code, 0); range.setEnd(node, at);
            return range.toString().length;
          };
          return [offset(selection.anchorNode, selection.anchorOffset), offset(selection.focusNode, selection.focusOffset)];
        })()`);
      }
      await dragCode(lastAt);
      const emojiSelection = await codeOffsets(lastAt);
      assert.ok(emojiSelection[0] > emojiSelection[1] && emojiSelection[1] !== null);
      const generation = await page('renderGeneration');
      await pointer(action('code'), { scroll: false });
      await waitPage('the rendered emoji fence opens the picker', `!!document.querySelector(${q(field('language'))})`);
      await fieldValue(field('language'), 'python');
      await pointer(apply, { scroll: false });
      await assertExact('emoji fence updates only the selected duplicate label', emojiUpdated);
      passed++;
      await ready();
      await waitPage('emoji fence fallback focuses the exact replacement',
        `renderGeneration > ${generation} && document.activeElement === (${boundCode(lastAt)})`);
      const emojiAfter = await codeOffsets(lastAt);
      check(emojiAfter.every((offset, i) => offset === emojiSelection[i]),
        'code redraw preserves direction against unchanged rendered emoji text', emojiAfter);
      await screenshot('code-language-emoji-fallback.png');
      for (const dismiss of ['Escape', 'unchanged Apply']) {
        assert.equal(await page(`document.activeElement === (${boundCode(lastAt)})`), true,
          `${dismiss} starts with the exact read-only code focused`);
        const beforeOffsets = await codeOffsets(lastAt);
        const beforeDismiss = await page('historySnapshot()');
        await pointer(action('code'), { scroll: false });
        const language = await page(`document.querySelector(${q(field('language'))})?.value ?? null`);
        assert.equal(language, 'python', 'the focused read-only code still opens its own language picker');
        if (dismiss === 'Escape') shortcut('Escape');
        else await pointer(apply, { scroll: false });
        await waitPage('the no-op Code picker closed', `!document.querySelector(${q(field('language'))})?.closest('dialog')?.open`);
        await frame();
        const focused = await page(`document.activeElement === (${boundCode(lastAt)})`);
        const offsets = await codeOffsets(lastAt);
        check(focused && offsets.every((offset, i) => offset === beforeOffsets[i]) && await exact() === emojiUpdated &&
          JSON.stringify(await page('historySnapshot()')) === JSON.stringify(beforeDismiss),
          `code picker ${dismiss} preserves the read-only focus without editing`, { focused, offsets });
        if (!focused && dismiss === 'Escape') {
          console.log('NOT RUN: unchanged Apply needs the focused code target');
          break;
        }
      }
      await dragCode(firstAt);
      const firstSelection = await codeOffsets(firstAt);
      assert.ok(firstSelection[0] > firstSelection[1] && firstSelection[1] !== null);
      await pointer(action('code'), { scroll: false });
      const dialogLanguage = await page(`document.querySelector(${q(field('language'))})?.value ?? null`);
      if (dialogLanguage !== null) {
        await fieldValue(field('language'), 'json');
        await pointer(apply, { scroll: false });
        await ready();
      }
      check(dialogLanguage === 'js' && await exact() === emojiUpdated.replace('```js', '```json'),
        'live duplicate code selection overrides the previously focused fence', dialogLanguage);
      if (dialogLanguage !== null) {
        await pointer(action('undo'), { scroll: false });
        await assertExact('Undo restores the prior relabel after switching duplicate fences', emojiUpdated);
        passed++;
        await ready();
      }
      await pointer(action('undo'), { scroll: false });
      await assertExact('Undo restores the exact duplicate emoji fence source', emojiSource);
      passed++;
      await ready();
      fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'relabel-logo.png'));
      for (const [label, eol, body] of [
        ['LF', '\n', 'const answer = 42;'],
        ['CRLF', '\r\n', 'const answer = 42;'],
        ['emoji', '\n', 'const answer = ":star:";'],
      ]) {
        const doc = path.join(evidence, `unlabeled-${label}.md`);
        const original = [
          '\uFEFF# Unlabeled fence', '', '```', body, '```', '',
          '![Retained image](relabel-logo.png)', '', '```mermaid', 'graph TD', 'A[Retained diagram] --> B', '```', '',
        ].join(eol);
        const updated = original.replace(`\`\`\`${eol}`, `\`\`\`javascript${eol}`);
        const imageAt = updated.indexOf('![Retained image]');
        fs.writeFileSync(doc, original);
        await open(doc, 'Unlabeled fence');
        await ready();
        await waitPage('the relabel siblings are rendered before touching Code',
          `viewer.querySelector('img')?.naturalWidth > 0 &&
            viewer.querySelector('.mermaid svg')?.textContent.includes('Retained diagram')`);
        await pointerToCodeText(code);
        await pointer(action('code'));
        await waitPage('the original fence opens with a blank language',
          `document.querySelector(${q(field('language'))})?.value === ''`);
        await page(`window.unlabeledBefore = { generation: renderGeneration, image: viewer.querySelector('img'),
          svg: viewer.querySelector('.mermaid svg'), pre: viewer.querySelector('pre > code').parentElement };`);
        await fieldValue(field('language'), 'javascript');
        await pointer(apply, { scroll: false });
        await assertExact(`${label} relabel inserts only the JavaScript label`, updated);
        passed++;
        await ready();
        const observed = await page(`(() => {
          const target = viewer.querySelector('pre > code.language-javascript'), before = window.unlabeledBefore;
          const image = viewer.querySelector('img'), svg = viewer.querySelector('.mermaid svg');
          return { generation: renderGeneration - before.generation, newPre: target?.parentElement !== before.pre,
            text: target?.textContent.trim(), highlighted: !!target?.querySelector('.token.keyword'),
            image: before.image === image, svg: before.svg === svg,
            rebased: visualRendered.blocks.some(entry => entry.from === ${imageAt} && entry.body.contains(image)),
            validation: document.querySelector(${q(`${v} [role="status"]`)}).dataset.validation };
        })()`);
        assert.equal(observed.validation, 'whole', 'projection must not bypass whole-source validation');
        assert.equal(observed.text, body.replace(':star:', '\u2b50'));
        assert.ok(observed.newPre && observed.highlighted, 'the replacement renders the selected JavaScript language');
        if (label === 'emoji') {
          check(observed.generation > 0,
            'unlabeled emoji fence uses the renderer prepass fallback', observed);
        } else {
          check(observed.generation === 0 && observed.image && observed.svg && observed.rebased,
            `unlabeled ${label} relabel replaces only the selected PRE and keeps media`, observed);
        }
        await screenshot(`unlabeled-relabel-${label}.png`);
        await pointer(action('undo'), { scroll: false });
        await assertExact(`${label} relabel Undo restores all original bytes`, original);
        passed++;
        await ready();
        assert.deepEqual(fs.readFileSync(doc), Buffer.from(original), 'the relabel and Undo must not save implicitly');
      }
      if (kind === 'code-fence') {
        console.log(`=== ${passed} passed, ${failed} failed ===`);
      }
      return failed;
    }
    const inlineFile = path.join(evidence, 'inline-code-neighbors.md');
    const url = 'https://www.example.com/a@b.com';
    const inlineSource = `# Inline neighbors\n\nLiteral \`\`\`mermaid\n\nUse \`\` \`tick\` \`\` here.\n\nPing @alice tomorrow.\n\n#tag for release.\n\nRead \`${url}\` now.`;
    fs.writeFileSync(inlineFile, inlineSource);
    await open(inlineFile, 'Inline neighbors');
    const inline = `${prose} > code`;
    await selectText(inline, 1);
    await win.webContents.insertText('`');
    await frame();
    await assertExact('the Mermaid prepass guard keeps both paragraphs exact on native typing', inlineSource);
    await waitPage('typing a fence-like run is visibly refused before adoption',
      `document.querySelector(${q(`${v} [role="status"]`)}).textContent.includes('reinterpret neighboring Markdown')`);
    await selectText(prose, 12, 20, { index: -3 });
    await click(action('code'));
    const mention = inlineSource.replace('tomorrow', '`tomorrow`');
    await assertExact('Code projects a partial selection beside an untouched mention', mention);
    await selectText(inline, 7, 8, { index: -2 });
    await win.webContents.insertText('!');
    await assertExact('native replacement through the right edge stays inside the code span',
      mention.replace('`tomorrow`', '`tomorro!`'));
    await click(action('undo'));
    await assertExact('Undo restores the exact code span after replacement', mention);
    await ready();
    await selectText(prose, 0, 1, { index: -2 });
    await click(action('code'));
    const punctuation = mention.replace('#tag', '`#`tag');
    await assertExact('Code wraps only the literal opening hash', punctuation);
    await ready();
    await selectText(inline, 0, 1, { index: -2 });
    await click(action('code'));
    await assertExact('toggling the opening hash restores its untouched suffix and exact source', mention);
    await ready();
    await selectText(inline, url.length, url.length, { index: -1 });
    await win.webContents.insertText(' later');
    await assertExact('native typing at the right edge stays outside the code span', mention.replace('` now.', '` later now.'));
    await click(action('undo'));
    await assertExact('Undo restores the code boundary before the URL is unwrapped', mention);
    await ready();
    await selectText(inline, 0, url.length, { index: -1 });
    await click(action('code'));
    await assertExact('unwrapping the URL keeps it as exact escaped prose',
      mention.replace(`\`${url}\``, 'https\\://www\\.example.com/a\\@b.com'));
    assert.equal(await page(`!document.querySelector(${q(`#viewer p > a[href="${url}"]`)})`), true,
      'unwrapping must not silently introduce a rendered link');
    await save(mention.replace(`\`${url}\``, 'https\\://www\\.example.com/a\\@b.com'), inlineFile);

    const seamsFile = path.join(evidence, 'inline-code-seams.md');
    const registry = 'https://registry.npmjs.org';
    const seams = '# Code seams\n\nRun `git` and `npm` now.\n\nRead https\\://example.com now.' +
      `\n\nUse \`${registry}\`/@scope/pkg for installation.`;
    fs.writeFileSync(seamsFile, seams);
    await open(seamsFile, 'Code seams');
    await page(`(() => {
      const [left, right] = document.querySelectorAll(${q(inline)});
      left.parentElement.focus();
      getSelection().setBaseAndExtent(left.firstChild, 1, right.firstChild, 2);
    })()`);
    assert.equal(await page('getSelection().toString()'), 'it and np',
      'the replacement crosses prose and two separate code spans');
    await win.webContents.insertText('X');
    await assertExact('replacing two partial code spans inserts prose and keeps the remaining spans',
      seams.replace('`git` and `npm`', '`g`X`m`'));
    await click(action('undo'));
    await assertExact('Undo restores both exact code spans and the intervening prose', seams);
    await ready();
    await selectText(prose, 5, 13, { index: -2 });
    await click(action('code'));
    await assertExact('Code only wraps the selected URL scheme', seams.replace('https\\://', '`https://`'));
    await ready();
    await selectText(inline, 0, 8, { index: -2 });
    await click(action('code'));
    await assertExact('unwrapping the URL scheme restores the exact prose across the seam', seams);
    await ready();
    await selectText(inline, 0, registry.length, { index: -1 });
    await click(action('code'));
    await assertExact('unwrapping a URL leaves the untouched literal scope spelling intact',
      seams.replace(`\`${registry}\``, 'https\\://registry.npmjs.org'));
  } else if (kind === 'image') {
    const img = '#viewer img[alt="Logo"]';
    const browse = `${fields} button[aria-label="Open image file"]`;
    const cancelImage = `${fields} .wysiwyg-field-buttons button:nth-child(2)`;
    const editTabOrder = [browse, field('alt'), field('title'), remove];
    const armImageProjection = selector => page(`(() => {
      const target = document.querySelectorAll(${q(img)})[1] || viewer.querySelector(${q(selector)});
      const zoom = readingGeneratedContainers.get(target);
      if (!target || !zoom || zoom.wrapper !== target.parentElement) throw new Error('Expected the mounted image and zoom');
      window.imageProjectionProbe = {
        generation: renderGeneration, target, sibling: viewer.querySelector(${q(img)}),
        retained: [...viewer.querySelectorAll('img,object')].filter(image => image !== target),
      };
    })()`);
    const assertImageProjection = async (label, selector = null) => {
      const witness = await page(`(() => {
        const probe = window.imageProjectionProbe, target = ${selector ? `viewer.querySelector(${q(selector)})` : 'null'};
        const images = [...viewer.querySelectorAll('img,object')];
        const zoom = target && readingGeneratedContainers.get(target);
        return {
          renders: renderGeneration - probe.generation,
          exact: !probe.target.isConnected && viewer.querySelector(${q(img)}) === probe.sibling &&
            images.length === probe.retained.length + Number(!!target) &&
            probe.retained.every(image => images.includes(image)),
          focus: target ? document.activeElement === target && zoom?.wrapper === target.parentElement &&
            zoom.control === target.nextElementSibling : document.activeElement?.classList.contains('wysiwyg-gap'),
        };
      })()`);
      assert.deepEqual(witness, { renders: 0, exact: true, focus: true }, label);
      console.log('PASS ' + label);
    };
    const openSecondImage = async () => {
      await page(`document.querySelectorAll(${q(img)})[1].focus()`);
      shortcut('Enter');
      await waitPage('the second duplicate image dialog has its exact path',
        `document.querySelector(${q(field('path'))})?.value === 'logo(2026).png'`);
    };
    await setTheme('light');
    await waitPage('two normal local images are loaded and keyboard reachable', `[...document.querySelectorAll(${q(img)})]
      .filter(image => image.naturalWidth > 0 && image.tabIndex === 0).length === 2`);
    const assertImageDescription = async () => {
      const text = await page(`(() => {
        const input = document.querySelector(${q(field('path'))});
        const helper = document.getElementById(input.getAttribute('aria-describedby'));
        const dialog = input.closest('dialog');
        return helper?.checkVisibility() && dialog.contains(helper) && !helper.closest('[role="alert"]')
          ? helper.textContent : null;
      })()`);
      assert.equal(typeof text, 'string', 'the image path has visible non-error helper text as its accessible description');
      assert.match(text, /The Markdown file only stores an image link\. If you move or share this file without the linked image \(at the same relative location\), the image may not display\./);
      assert.match(text, /An HTTPS image must remain available at its URL\./);
    };
    for (const mode of ['light', 'dark']) {
      if (mode === 'dark') await setTheme(mode);
      await selectText(prose, 2);
      await pointer(action('Image'));
      await checkFieldDialog(mode, 'Insert image');
      await assertImageDescription();
      await screenshot(`image-insert-dialog-${mode}.png`);
      shortcut('Escape');
      await waitPage('Escape cancels Insert image', `!document.querySelector(${q(fields)})`);
      await assertExact('closing Insert after reading the helper does not change source', source);
      await openSecondImage();
      await checkFieldDialog(mode, 'Edit image');
      await assertImageDescription();
      await screenshot(`image-edit-dialog-${mode}.png`);
      if (mode === 'light') {
        await fieldValue(field('alt'), 'Discarded alt text');
        await focusApply('path', editTabOrder);
        shortcut('Escape');
        await waitPage('Escape cancels the image dialog from Apply', `!document.querySelector(${q(fields)})`);
        await assertExact('Escape discards the edited image field without changing source', source);
      } else {
        await applyWithEnter('path', editTabOrder);
        await assertExact('unchanged image field Apply is byte-identical', source);
      }
    }
    await save(source, file);
    const pickedFile = path.join(evidence, 'logo picked (2026).png');
    const pickedPath = pickedFile.split(path.sep).join('/');
    fs.copyFileSync(path.join(evidence, 'logo.png'), pickedFile);
    await page(`window.imageBroadcasts = 0; void window.markaloo.onImageSelected(() => { window.imageBroadcasts++; })`);
    const imageDraftState = () => page(`({ history: historySnapshot(), dirty: hasUnsavedChanges,
      owner: fileOpenSequence })`);
    const beforePicking = await imageDraftState();
    const originalImageField = `document.querySelector(${q(field('path'))}).value === 'logo(2026).png'`;
    const openFile = async () => {
      await click(browse);
      await waitPage('the image picker has settled', `!document.querySelector(${q(browse)}).disabled`,
        nativeImageOpen ? 45000 : 12000);
    };
    await openSecondImage();
    if (!nativeImageOpen) chooseImage = () => ({ canceled: true, filePaths: [] });
    else console.log('NATIVE IMAGE OPEN: Escape from Select Image');
    await openFile();
    assert.ok(await page(originalImageField), 'native chooser cancellation keeps the original path');
    await assertExact('Cancel Open changes neither the original source nor its history', source);
    assert.deepEqual(await imageDraftState(), beforePicking);
    if (!nativeImageOpen) {
      let claims = 0, release;
      chooseImage = () => {
        claims++;
        return new Promise(resolve => { release = resolve; });
      };
      await page(`window.retiredImageBrowse = document.querySelector(${q(browse)})`);
      await click(browse);
      await wait('the first Open request holds the native picker', () => !!release);
      assert.equal(await page(`window.retiredImageBrowse.disabled`), true);
      await click(cancelImage);
      await openSecondImage();
      await openFile();
      assert.equal(claims, 1, 'another form cannot open a concurrent chooser');
      release({ canceled: false, filePaths: [pickedFile] });
      await waitPage('the retired chooser reply is processed', '!window.retiredImageBrowse.disabled');
      assert.ok(await page(originalImageField), 'a retired reply cannot fill a reopened form for the same image');
      const invalid = ['Logo%20Final.png', 'Logo\nFinal.png', 'Logo\rFinal.png', 'Logo&copy.png']
        .map(name => path.join(evidence, name));
      if (process.platform === 'win32') invalid.push('\\\\host\\share\\picture.png', '\\\\?\\C:\\picture.png', 'C:picture.png');
      for (const unsafe of invalid) {
        chooseImage = () => ({ canceled: false, filePaths: [unsafe] });
        await openFile();
        assert.equal(await page(`document.querySelector(${q(field('path'))}).value`), 'logo(2026).png',
          `refusing ${q(unsafe)} must leave the field unchanged`);
        assert.match(await page(`document.querySelector(${q(`${fields} [role="alert"]`)}).textContent`),
          /Could not open a local image file/);
      }
    }
    if (!nativeImageOpen) chooseImage = () => ({ canceled: false, filePaths: [pickedFile] });
    else console.log(`NATIVE IMAGE OPEN: Select ${pickedFile}`);
    await openFile();
    assert.equal(await page(`document.querySelector(${q(field('path'))}).value`), pickedPath);
    await assertExact('Open fills only the form and does not apply the image edit', source);
    assert.deepEqual(await imageDraftState(), beforePicking);
    assert.equal(fs.readFileSync(file, 'utf8'), source);
    await screenshot('image-open-selected-path.png');
    if (!nativeImageOpen) {
      await click(cancelImage);
      await assertExact('Cancel the form after choosing a file keeps the exact source', source);
      assert.deepEqual(await imageDraftState(), beforePicking);
      await openSecondImage();
      await openFile();
    }
    const at = source.lastIndexOf(logo);
    const chosenSource = source.slice(0, at) + logo.replace(String.raw`logo\(2026\).png`, `<${pickedPath}>`) +
      source.slice(at + logo.length);
    await armImageProjection(img);
    await pointer(apply);
    await assertExact('Apply changes only the second image path, preserving its title and neighbors', chosenSource);
    await ready();
    await waitPage('chosen local path actually renders as the second image', `(() => {
      const [first, second] = document.querySelectorAll(${q(img)});
      return first?.naturalWidth > 0 && second?.naturalWidth > 0 && document.activeElement === second &&
        first.src !== second.src && decodeURI(second.src).endsWith('/logo picked (2026).png');
    })()`);
    await assertImageProjection('Image Apply replaces only the selected host without rendering the document',
      `${img}:last-of-type[src*="picked"]`);
    await save(chosenSource, file);
    await click(action('undo'));
    await assertExact('One Undo restores the replaced path byte-for-byte', source);
    await ready();
    await save(source, file);
    assert.equal(await page('window.imageBroadcasts'), 0, 'the path picker never uses the legacy image broadcast');
    chooseImage = undefined;
    await page(`document.querySelectorAll(${q(img)})[1].focus()`);
    shortcut('Enter');
    await fieldValue(field('alt'), 'Second logo');
    await pointer(apply);
    const updated = source.slice(0, at) + logo.replace('Logo', 'Second logo') + source.slice(at + logo.length);
    await assertExact('editing the second image leaves duplicate and link bytes alone', updated);
    await ready();
    await waitPage('the updated image loads normally and regains focus', `document.activeElement?.alt === 'Second logo' &&
      document.activeElement.naturalWidth > 0 && viewer.querySelector(${q(img)})?.naturalWidth > 0`);
    shortcut('Enter');
    await waitPage('image dialog is ready for field-local Undo', `document.querySelector(${q(field('alt'))})?.value === 'Second logo'`);
    await page(`(() => { const input = document.querySelector(${q(field('alt'))}); input.focus(); input.select(); })()`);
    await win.webContents.insertText('Unsaved field');
    await waitPage('the image field received ordinary typing', `document.querySelector(${q(field('alt'))}).value === 'Unsaved field'`);
    shortcut('Z', 'control');
    await waitPage('Undo restores only the image field text', `document.querySelector(${q(field('alt'))}).value === 'Second logo'`);
    await assertExact('field Undo leaves document Undo and draft untouched', updated);
    await armImageProjection('img[alt="Second logo"]');
    await pointer(remove);
    const removed = source.slice(0, at) + source.slice(at + logo.length);
    await assertExact('Remove erases only the selected image syntax', removed);
    await ready();
    await assertImageProjection('Image Remove keeps unrelated hosts and focuses the exact gap without a redraw');
    await click(action('undo'));
    await assertExact('Undo restores the exact image and title', updated);
    await ready();
    await selectText(prose, 2);
    await pointer(action('Image'));
    await fieldValue(field('path'), '//host/share/file.png');
    await click(apply);
    assert.match(await page(`document.querySelector(${q(`${fields} [role="alert"]`)})?.textContent`), /HTTPS URL or local path/);
    await assertExact('an unsafe image destination changes no bytes', updated);
    chooseImage = () => ({ canceled: false, filePaths: [pickedFile] });
    await openFile();
    assert.equal(await page(`document.querySelector(${q(field('path'))}).value`), pickedPath);
    await assertExact('choosing a file in Insert image leaves the draft unchanged until Apply', updated);
    await fieldValue(field('alt'), 'Inserted image');
    await fieldValue(field('title'), 'Insertion title');
    await pointer(apply);
    const insertion = `![Inserted image](<${pickedPath}> "Insertion title")`;
    const inserted = updated.replace(logo, insertion + '\r\n\r\n' + logo);
    await assertExact('the toolbar inserts a standalone image at the following block boundary', inserted);
    await ready();
    await waitPage('inserted image uses the rendered local path and title', `viewer.querySelector(
      'img[alt="Inserted image"][title="Insertion title"]')?.naturalWidth > 0 &&
      viewer.querySelector('a[href="#contextual-media"]')?.textContent === 'Jump to heading'`);
    await screenshot('image-inline-render.png');
    await click(action('advanced'));
    await waitPage('Advanced received the exact image source', `contentWrapper.classList.contains('split-view') &&
      markdownEditor.value.includes(${q(insertion)})`);
    await assertExact('Advanced round-trip keeps the exact image draft', inserted);
    await click('#exitEditBtn');
    await ready();
    await save(inserted, file);
    await click(action('undo'));
    await assertExact('one Undo removes only the image inserted by the picker', updated);
  } else throw new Error(`Unknown contextual media check: ${kind}`);
  console.log(`PASS contextual media: ${kind}`);
}

async function runMountedParagraphInsertion() {
  const file = path.join(evidence, 'mounted-paragraph-insertion.md');
  const source = '\uFEFF# Mounted insertion\r\n\r\n## Objects\n\n' + table + '\r\n\r\n' +
    diagram + '\n\n![Local witness](logo.png)\r\n\r\n' +
    'Erase first.\n\nFirst boundary.\r\n\r\nErase second.\r\n\r\nSecond boundary.\n';
  fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
  fs.writeFileSync(file, source);
  const selector = '#viewer #objects + .collapsible-section > p[contenteditable=true]';
  const ready = () => waitPage('the exact mounted insertion draft is rendered',
    `${visualOpen} && !readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`);
  const projectionFailures = [];
  const projectionName = 'mounted paragraph insertion retains existing media without redraw';
  const reportProjectionDiagnostics = () => {
    if (projectionFailures.length) console.error(`Projection observations before abort: ${q(projectionFailures)}`);
  };
  let draft = source;

  await open(file, 'Mounted insertion');
  await ready();
  await page(`(() => {
    window.mountedInsertionEvents = [];
    viewer.addEventListener('beforeinput', event => {
      window.mountedInsertionEvents.push({ trusted: event.isTrusted, type: event.inputType, data: event.data,
        target: event.target.textContent, selection: getSelection().toString(),
        gap: event.target.classList.contains('wysiwyg-gap') });
    }, true);
  })()`);

  for (const [phase, removed, inserted, following] of [
    ['fresh', 'Erase first.', 'Inserted first.', 'First boundary.'],
    ['reopened', 'Erase second.', 'Inserted second.', 'Second boundary.'],
  ]) {
    const before = draft;
    const erased = before.replace(removed, '');
    const expected = before.replace(removed, inserted);
    try {
      assert.equal(before.indexOf(removed), before.lastIndexOf(removed), 'the sacrificial text is unique');
      assert.notEqual(erased, before, 'the sacrificial paragraph exists in the exact source');
      assert.equal(await exact(), before);
      assert.deepEqual(fs.readFileSync(file), Buffer.from(before));
      const index = await page(`(() => {
        const paragraphs = [...document.querySelectorAll(${q(selector)})];
        const matches = paragraphs.map((p, index) => p.textContent === ${q(removed)} ? index : -1)
          .filter(index => index >= 0);
        if (matches.length !== 1) throw new Error('Expected one writable sacrificial paragraph');
        return matches[0];
      })()`);
      await selectText(selector, 0, removed.length, { index });
      assert.equal(await page('getSelection().toString()'), removed, 'the entire sacrificial paragraph is selected');
      await page('window.mountedInsertionEvents.length = 0');
      shortcut('Backspace');
      await assertExact(`${phase} native deletion preserves its surrounding source`, erased);
      await ready();
      await waitPage(`${phase} deletion opens the focused reusable gap`, `(() => {
        const gap = document.activeElement, selection = getSelection();
        return gap?.matches('#viewer .wysiwyg-gap[contenteditable=true]') &&
          gap.getClientRects().length > 0 && selection.isCollapsed && gap.contains(selection.anchorNode) &&
          gap.parentElement === document.querySelector('#viewer #objects + .collapsible-section') &&
          gap.nextElementSibling?.textContent === ${q(following)};
      })()`);
      assert.equal(await page(`window.mountedInsertionEvents.some(event => event.trusted &&
        event.type === 'deleteContentBackward' && event.target === ${q(removed)} &&
        event.selection === ${q(removed)})`), true, 'native deletion reached the selected paragraph');
      await waitPage(`${phase} media and TOC have mounted`, `viewer.querySelectorAll('table').length === 1 &&
        viewer.querySelectorAll('.mermaid svg').length === 1 &&
        viewer.querySelector('img[alt="Local witness"]')?.naturalWidth > 0 &&
        indexList.querySelectorAll('.index-item').length >= 2`);
      await page(`(() => {
        const section = document.querySelector('#viewer #objects + .collapsible-section');
        const tables = [...viewer.querySelectorAll('table')], svgs = [...viewer.querySelectorAll('.mermaid svg')];
        const images = [...viewer.querySelectorAll('img[alt="Local witness"]')];
        const toc = [...indexList.querySelectorAll('.index-item')];
        const followingParagraph = document.activeElement?.nextElementSibling;
        if (!section || tables.length !== 1 || svgs.length !== 1 || images.length !== 1 ||
            followingParagraph?.tagName !== 'P' || followingParagraph.parentElement !== section ||
            followingParagraph.textContent !== ${q(following)} ||
            !images[0].naturalWidth || toc.length < 2 ||
            ![...tables, ...svgs, ...images].every(node => section.contains(node) && node.isConnected) ||
            !toc.every(node => node.isConnected)) throw new Error('Mounted media/TOC setup is incomplete');
        window.mountedInsertionProjection = { generation: renderGeneration, tables, svgs, images, toc, followingParagraph };
        window.mountedInsertionEvents.length = 0;
      })()`);
    } catch (error) {
      reportProjectionDiagnostics();
      throw new Error(`SETUP mounted paragraph insertion ${phase}`, { cause: error });
    }

    try {
      await win.webContents.insertText(inserted);
      await assertExact(`${phase} insertion is the exact standalone source splice`, expected);
      await ready();
      await frame();
      const witness = await page(`(() => {
        const before = window.mountedInsertionProjection;
        const same = (old, now) => old.length === now.length &&
          old.every((node, index) => node.isConnected && node === now[index]);
        return { generation: renderGeneration === before.generation,
          tables: same(before.tables, [...viewer.querySelectorAll('table')]),
          svgs: same(before.svgs, [...viewer.querySelectorAll('.mermaid svg')]),
          images: same(before.images, [...viewer.querySelectorAll('img[alt="Local witness"]')]),
          toc: same(before.toc, [...indexList.querySelectorAll('.index-item')]),
          followingParagraph: before.followingParagraph.isConnected &&
            document.activeElement?.nextElementSibling === before.followingParagraph };
      })()`);
      if (Object.values(witness).some(value => !value)) projectionFailures.push({ phase, witness });

      assert.equal(await page(`window.mountedInsertionEvents.some(event => event.trusted &&
        event.type === 'insertText' && event.data === ${q(inserted)} && event.gap)`), true,
      'ordinary trusted text input reached the actual gap');
      assert.equal(await page(`(() => {
        const section = document.querySelector('#viewer #objects + .collapsible-section');
        const matches = [...section.querySelectorAll('p[contenteditable=true]')]
          .filter(p => p.textContent === ${q(inserted)});
        const next = [...section.querySelectorAll('p[contenteditable=true]')]
          .filter(p => p.textContent === ${q(following)});
        const p = matches[0], selection = getSelection();
        const media = [viewer.querySelector('table'), viewer.querySelector('.mermaid svg'),
          viewer.querySelector('img[alt="Local witness"]')];
        if (matches.length !== 1 || next.length !== 1 || p.parentElement !== section ||
            p.nextElementSibling !== next[0] || viewer.querySelector('.wysiwyg-gap') ||
            !media.every(node => node && (node.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING)) ||
            visualRendered.blocks.find(block => block.from === ${before.indexOf(removed)})?.body !== p ||
            document.activeElement !== p || !selection.isCollapsed || !p.contains(selection.focusNode)) return false;
        const range = document.createRange();
        range.selectNodeContents(p);
        range.setEnd(selection.focusNode, selection.focusOffset);
        return range.toString() === ${q(inserted)};
      })()`), true, `${phase} has one editable paragraph in its exact slot and the caret at its end`);
      await save(expected, file);
      await click(action('undo'));
      await assertExact(`${phase} Undo removes only the insertion`, erased);
      await ready();
      assert.deepEqual(fs.readFileSync(file), Buffer.from(expected), 'Undo does not rewrite saved bytes');
      await click(action('redo'));
      await assertExact(`${phase} Redo restores only the insertion`, expected);
      await ready();
      await save(expected, file);
      draft = expected;
    } catch (error) {
      reportProjectionDiagnostics();
      throw new Error(`CONTROL mounted paragraph insertion ${phase}`, { cause: error });
    }

    if (phase === 'fresh') {
      try {
        const oldId = await page(`(() => {
          const tab = window.CustomTabs.getActiveTab();
          if (!tab || tab.filePath !== ${q(file)} || hasUnsavedChanges || pendingSaves.size ||
              hasPendingSaveFor(tab.filePath) || window.CustomTabs.__documentState(tab).dirty) {
            throw new Error('The saved insertion owner is not clean and settled');
          }
          return tab.id;
        })()`);
        assert.equal(await exact(), draft);
        assert.deepEqual(fs.readFileSync(file), Buffer.from(draft));
        const control = path.join(evidence, 'mounted-insertion-control.md');
        fs.writeFileSync(control, '# Insertion control\n\nControl.\n');
        await open(control, 'Insertion control');
        await ready();
        assert.notEqual(await page('window.CustomTabs.getActiveTab().id'), oldId);
        assert.equal(await page(`(async () => {
          const tab = window.CustomTabs.getTabs().find(item => item.id === ${q(oldId)});
          if (!tab || tab.filePath !== ${q(file)} || tab.hasUnsavedChanges || pendingSaves.size ||
              hasPendingSaveFor(tab.filePath) || window.CustomTabs.__documentState(tab).dirty ||
              window.CustomTabs.__documentState(tab).deletionTombstone) {
            throw new Error('The background insertion owner is not clean and settled');
          }
          await window.CustomTabs.closeTab(tab.id);
          return !window.CustomTabs.getTabs().some(item => item.id === ${q(oldId)});
        })()`), true, 'the saved tab really closed before reopening');
        assert.deepEqual(fs.readFileSync(file), Buffer.from(draft));
        await open(file, 'Mounted insertion');
        await ready();
        assert.notEqual(await page('window.CustomTabs.getActiveTab().id'), oldId,
          'reopening the saved file creates a new tab owner');
        assert.equal(await exact(), draft, 'the reopened editor reads the exact saved bytes');
        assert.deepEqual(fs.readFileSync(file), Buffer.from(draft));
      } catch (error) {
        reportProjectionDiagnostics();
        throw new Error('SETUP mounted paragraph insertion saved file reopen', { cause: error });
      }
    }
  }
  console.log('PASS mounted paragraph insertion preserves exact source, placement, caret, Undo/Redo and Save');
  if (projectionFailures.length) {
    console.log(`FAIL ${projectionName}  -> ${q(projectionFailures)}`);
    console.log('=== 9 passed, 1 failed ===');
    return 1;
  }
  console.log(`PASS ${projectionName}`);
  console.log('=== 10/10 passed ===');
  return 0;
}

async function runImageInsertBoundaries() {
  const file = path.join(evidence, 'image-insert-boundaries.md');
  const source = `\uFEFF# Image insertion seams\r\n\r\nLead\n\n<!-- Opaque marker -->\n\n## Objects\n\n${table}\n\n${diagram}\n\n## Closing\n\nTail\n`;
  fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
  fs.writeFileSync(file, source);
  const dialog = '.wysiwyg-fields[open]', image = 'img[alt="Boundary logo"]';
  const authored = '![Boundary logo](<logo.png>)';
  const ready = () => waitPage('the exact Visual presentation has settled',
    `!readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() &&
     viewer.querySelector('table') && viewer.querySelector('.mermaid svg')`);
  const openImage = async (selector, gap = false) => {
    await selectText(selector, gap ? 0 : 1);
    if (gap) {
      shortcut('Enter');
      await waitPage('the native Enter opened a live paragraph gap', 'document.activeElement?.matches(".wysiwyg-gap")');
    }
    await pointer(action('Image'));
  };
  await open(file, 'Image insertion seams');
  await ready();
  const lead = '#viewer p[contenteditable=true]';
  const cases = [
    { name: 'live paragraph gap', at: source.indexOf('Lead'), insert: authored + '\n\n',
      open: () => openImage(lead, true), placement: `paragraph.nextElementSibling?.textContent === 'Lead'` },
    { name: 'heading section', at: source.indexOf(table), insert: authored + '\r\n\r\n',
      open: () => openImage('#viewer h2#objects'),
      placement: `paragraph.parentElement?.previousElementSibling?.id === 'objects' &&
        paragraph.nextElementSibling?.matches('.table-container')` },
    { name: 'between Table and Mermaid', at: source.indexOf(diagram), insert: authored + '\r\n\r\n',
      open: () => openRenderedContext('Table', 1, 'Image'),
      placement: `paragraph.previousElementSibling?.matches('.table-container') &&
        paragraph.nextElementSibling?.matches('p:empty') &&
        paragraph.nextElementSibling.nextElementSibling?.matches('.mermaid-container')` },
    { name: 'Mermaid to next heading', at: source.indexOf('## Closing'), insert: authored + '\n\n',
      open: () => openRenderedContext('Mermaid', 1, 'Image'),
      placement: `paragraph.previousElementSibling?.matches('p:empty') &&
        paragraph.previousElementSibling.previousElementSibling?.matches('.mermaid-container') &&
        paragraph.parentElement?.nextElementSibling?.id === 'closing'` },
    { name: 'EOF', at: source.length, insert: '\n' + authored, open: () => openImage('#viewer h2#closing + div p'),
      placement: `paragraph.previousElementSibling?.textContent === 'Tail' &&
        !paragraph.nextElementSibling && paragraph.parentElement?.previousElementSibling?.id === 'closing'` },
    { name: 'unmapped opaque seam', at: source.indexOf('<!-- Opaque marker -->'), insert: authored + '\n\n',
      open: () => openImage(lead), placement: `paragraph.previousElementSibling?.textContent === 'Lead'`, fallback: true },
  ];
  const failures = [];
  for (const test of cases) {
    const expected = source.slice(0, test.at) + test.insert + source.slice(test.at);
    try {
      await test.open();
      await waitPage(`${test.name} owns Insert`, `document.querySelector(${q(dialog)})?.textContent.includes('Insert image')`);
      await page(`(() => {
        window.insertBoundary = { generation: renderGeneration, table: viewer.querySelector('table'),
          svg: viewer.querySelector('.mermaid svg'), toc: indexList.querySelector('.index-item') };
        document.querySelector(${q(dialog + ' [name=path]')}).value = 'logo.png';
        document.querySelector(${q(dialog + ' [name=alt]')}).value = 'Boundary logo';
      })()`);
      await pointer(`${dialog} button[type=submit]`);
      await assertExact(`Image Insert at ${test.name} admits exactly one splice`, expected);
      await ready();
      await waitPage(`${test.name} loaded the exact keyboard-reachable image`,
        `viewer.querySelector(${q(image)})?.naturalWidth > 0 && document.activeElement?.matches(${q(image)})`);
      const state = await page(`(() => {
        const paragraph = viewer.querySelector(${q(image)}).closest('p');
        const before = window.insertBoundary;
        return { placement: !!(${test.placement}), renders: renderGeneration - before.generation,
          retained: before.table === viewer.querySelector('table') && before.svg === viewer.querySelector('.mermaid svg') &&
            before.toc === indexList.querySelector('.index-item'), gaps: viewer.querySelectorAll('.wysiwyg-gap').length };
      })()`);
      assert.equal(state.renders, Number(!!test.fallback), `${test.name} uses only its admitted projection path`);
      assert.ok(state.placement && !state.gaps && (test.fallback || state.retained), `${test.name}: ${q(state)}`);
    } catch (error) {
      failures.push(new Error(test.name, { cause: error }));
    }
    try {
      if (await page(`!!document.querySelector(${q(dialog)})`)) {
        shortcut('Escape');
        await waitPage('reset closes the owned Image dialog', `!document.querySelector(${q(dialog)})`);
      }
      const draft = await exact();
      if (draft === expected) await click(action('undo'));
      else assert.equal(draft, source, 'stop rather than undo an unknown change');
      await assertExact(`reset after ${test.name} restores original bytes`, source);
      await ready();
      assert.deepEqual(fs.readFileSync(file), Buffer.from(source), `${test.name} did not write to disk`);
    } catch (error) {
      throw new AggregateError([...failures, error], 'Image Insert boundary reset failed; remaining cases not run');
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Image Insert boundary failures');
}

async function runImageInsertViewport(mode) {
  const keyboard = mode === 'keyboard', wheel = mode === 'wheel', opaque = mode === 'opaque';
  const retire = keyboard || wheel;
  const file = path.join(evidence, 'image-insert-viewport.md');
  const lead = retire || opaque ? 'A short insertion neighbor.' : 'A tall insertion neighbor. '.repeat(960).trimEnd();
  const tail = Array.from({ length: 60 }, (_, i) => `Retained paragraph ${i + 1}.`).join('\n\n');
  const marker = retire ? '<!-- Unmapped insertion seam -->\n\n' : '';
  const prefix = opaque ? `${Array.from({ length: 160 }, () => '<div>Unmapped viewport line.</div>').join('\n')}\n\n${lead}\n\n`
    : `# Insert viewport\n\n${lead}\n\n`;
  const source = `${prefix}${marker}${diagram}\n\n## Elsewhere\n\n${tail}\n`;
  const separator = retire ? '\n\n' : '\r\n\r\n';
  const at = opaque ? 0 : prefix.length;
  const expected = `${source.slice(0, at)}![Viewport logo](<logo.png>)${opaque ? '\n\n' : separator}${source.slice(at)}`;
  fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
  fs.writeFileSync(file, source);
  const dialog = '.wysiwyg-fields[open]', image = 'img[alt="Viewport logo"]';
  await open(file, opaque ? undefined : 'Insert viewport');
  await waitPage('the original diagram and editable neighbor are mounted',
    `!readingRenderCompletion && viewer.querySelector('.mermaid svg') && viewer.querySelector('p[contenteditable]')`);
  if (opaque) {
    await page(`(() => {
      const lead = viewer.querySelector('p[contenteditable=true]');
      lead.scrollIntoView({ block: 'center', behavior: 'instant' });
      viewer.focus({ preventScroll: true });
      getSelection().removeAllRanges();
    })()`);
  } else await selectText('#viewer p[contenteditable=true]', 1);
  if (keyboard) {
    await page(`document.querySelector(${q(action('Image'))}).focus({ preventScroll: true })`);
    await waitPage('Image is the dialog opener focus', `document.activeElement === document.querySelector(${q(action('Image'))})`);
  }
  await pointer(action('Image'));
  await waitPage('the dialog owns Insert', `document.querySelector(${q(dialog)})?.textContent.includes('Insert image')`);
  const before = await page(`(() => {
    const scroller = getViewerScroller();
    const port = scroller.getBoundingClientRect();
    const neighbor = viewer.querySelector('p[contenteditable=true]');
    if (${opaque}) scroller.scrollTop += neighbor.getBoundingClientRect().top - port.top - 250;
    const lead = neighbor.getBoundingClientRect();
    const toolbar = document.getElementById('wysiwyg-surface').getBoundingClientRect();
    const probe = window.insertViewport = { generation: renderGeneration };
    if (${retire}) {
      const original = ensureMermaid, key = viewer.querySelector('.mermaid').dataset.mermaidSrc;
      if (!mermaidSvgCache.has(key)) throw new Error('Expected the mounted Mermaid cache entry');
      probe.restore = () => { ensureMermaid = original; };
      ensureMermaid = () => new Promise(resolve => {
        probe.release = () => { probe.restore(); resolve(original()); };
      });
      mermaidSvgCache.delete(key);
    }
    document.querySelector(${q(dialog + ' [name=path]')}).value = 'logo.png';
    document.querySelector(${q(dialog + ' [name=alt]')}).value = 'Viewport logo';
    return { top: scroller.scrollTop, leadTop: lead.top, leadBottom: lead.bottom,
      visibleTop: Math.max(toolbar.bottom, port.top), portBottom: port.bottom };
  })()`);
  try {
    assert.ok(before.leadTop >= before.visibleTop && before.leadTop < before.portBottom &&
      (opaque ? before.top > 1000 : retire ? before.leadBottom <= before.portBottom :
        before.leadBottom > before.portBottom + 500),
      `the original neighbor begins in view and only the tall seam is far below: ${q(before)}`);
    await pointer(`${dialog} button[type=submit]`);
    await assertExact('Image Insert viewport adopts only the exact splice', expected);
    if (retire) {
      await waitPage('Insert fallback is holding the uncached diagram',
        'window.insertViewport.release && renderGeneration === window.insertViewport.generation + 1');
      const at = await page(`(() => {
        const scroller = getViewerScroller();
        const port = scroller.getBoundingClientRect();
        window.addEventListener(${q(keyboard ? 'keydown' : 'wheel')}, event => {
          window.insertViewport.trustedPan = event.isTrusted && (!${keyboard} || event.key === 'PageDown');
        }, { capture: true, once: true });
        if (${keyboard}) scroller.addEventListener('scrollend', () => { window.insertViewport.scrollEnd = true; }, { once: true });
        return { x: Math.round(port.left + port.width / 2), y: Math.round(port.top + port.height / 2),
          top: scroller.scrollTop, focus: document.activeElement?.dataset.action };
      })()`);
      if (keyboard) {
        assert.equal(at.focus, 'Image', 'native keyboard Apply returns focus to the Image toolbar button');
        shortcut('PageDown');
      } else {
        win.webContents.sendInputEvent({ type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY: -1060 });
      }
      await waitPage(`trusted ${mode} scrolls away during the pending redraw`,
        `window.insertViewport.trustedPan && getViewerScroller().scrollTop >= ${at.top + 300} &&
         (!${keyboard} || window.insertViewport.scrollEnd)`);
      await page(`window.insertViewport.panTop = getViewerScroller().scrollTop; window.insertViewport.release()`);
    }
    await waitPage('the exact image and final projection are ready',
      `!readingRenderCompletion && visualRendered?.source === ${q(expected)} &&
       viewer.querySelector(${q(image)})?.naturalWidth > 0 && viewer.querySelector('.mermaid svg')`);
    const after = await page(`(() => {
      const port = getViewerScroller();
      const image = viewer.querySelector(${q(image)});
      const lead = [...viewer.querySelectorAll('p[contenteditable=true]')].find(p => p.textContent === ${q(lead)});
      return { top: port.scrollTop, imageTop: image.getBoundingClientRect().top, bottom: port.getBoundingClientRect().bottom,
        focused: document.activeElement === image, renders: renderGeneration - window.insertViewport.generation,
        panTop: window.insertViewport.panTop, leadTop: lead?.getBoundingClientRect().top };
    })()`);
    assert.equal(after.renders, Number(retire || opaque), 'the viewport control exercised the intended render path');
    if (retire) {
      assert.equal(after.focused, false, `a retired Insert fallback never reclaims focus after trusted ${mode} scroll`);
      assert.ok(Math.abs(after.top - after.panTop) <= 2, `a retired Insert preserves newer ${mode} scroll: ${q(after)}`);
    } else if (opaque) {
      assert.ok(Math.abs(after.leadTop - before.leadTop) <= 2 && after.imageTop < -500,
        `a mapped edge across opaque source cannot authorize reveal: ${q(after)}`);
    } else {
      assert.ok(Math.abs(after.top - before.top) <= 2 && after.imageTop > after.bottom + 500,
        `only the seam-facing edge can authorize reveal: ${q(after)}`);
    }
    console.log(`PASS Image Insert ${mode} viewport`);
    await click(action('undo'));
    await assertExact('one Undo returns the original Image Insert viewport source', source);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(source), 'fixture was never written by the app');
  } finally {
    if (retire) await page('window.insertViewport.release ? window.insertViewport.release() : window.insertViewport.restore()');
  }
}

async function runImageFallbackFocus(gesture) {
  const file = path.join(evidence, 'image-fallback-focus.md');
  const fixed = gesture === 'collapsed-resize-fixed';
  const nested = gesture === 'collapsed-resize-nested';
  const viewportSized = gesture === 'collapsed-resize-viewport';
  const resized = gesture === 'collapsed-resize' || fixed || nested || viewportSized;
  const collapsed = gesture === 'collapsed-tab' || resized;
  const ganttBody = 'gantt\n  dateFormat YYYY-MM-DD\n  section Test\n  Hidden task :a, 2024-01-01, 2d';
  const gantt = nested ? `<div style="padding-inline: 80px">\n<pre class="mermaid" style="width: 100%">${ganttBody}</pre>\n</div>`
    : fixed || viewportSized ? `<pre class="mermaid" style="width: ${fixed ? '400px' : '50vw'}">${ganttBody}</pre>`
      : `\`\`\`mermaid\n${ganttBody}\n\`\`\``;
  const source = '# Image fallback\n\n' + '![Logo](logo.png)\n\n' +
    '[First](#image-fallback)\n\n' +
    (collapsed ? `## Collapsed\n\n[Hidden](#image-fallback)\n\n${gantt}\n\n## Visible\n\n` : '') +
    '[Next](#image-fallback)\n\n' + (collapsed ? '' : diagram + '\n');
  const updated = source.replace('![Logo]', '![Updated]');
  fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
  fs.writeFileSync(file, source);
  await open(file, 'Image fallback');
  await waitPage('the original diagram and image are mounted',
    `!readingRenderCompletion && viewer.querySelector('.mermaid svg') &&
    viewer.querySelector('img[alt=Logo]')?.tabIndex === 0`);
  if (collapsed) {
    await page(`(() => {
      const pre = viewer.querySelector('.mermaid');
      window.beforeGanttCalibration = pre.querySelector('svg');
      notesPanel.classList.add('visible');
      if (${viewportSized}) viewer.style.maxWidth = '400px';
      mermaidSvgCache.delete(pre.dataset.mermaidSrc);
      renderVisualSource(${q(source)}, true);
    })()`);
    await waitPage('the visible Gantt has rendered at the fallback layout width',
      `!readingRenderCompletion && viewer.querySelector('.mermaid svg') &&
        viewer.querySelector('.mermaid svg') !== window.beforeGanttCalibration`);
  }
  const originalSvg = collapsed && await page(`(() => {
    window.beforeImageFallbackSvg = viewer.querySelector('.mermaid svg');
    return window.beforeImageFallbackSvg.viewBox.baseVal.width;
  })()`);
  if (collapsed) {
    assert.ok(originalSvg > 0, 'the visible Gantt has an original viewBox');
    await page(`setHeadersCollapsed([viewer.querySelector('h2#collapsed')], true)`);
    await waitPage('the middle link is initially hidden by a collapsed section',
      `!viewer.querySelector('#collapsed + .collapsible-section a').checkVisibility()`);
  }
  await page(`(() => {
    const originalMermaid = ensureMermaid, originalRender = renderMarkdown;
    const diagramSource = viewer.querySelector('.mermaid').dataset.mermaidSrc;
    if (!mermaidSvgCache.has(diagramSource)) throw new Error('Expected the mounted diagram cache entry');
    const notesWereOpen = notesPanel.classList.contains('visible');
    const probe = window.imageFallbackTab = {
      generation: renderGeneration,
      restore() {
        notesPanel.classList.toggle('visible', notesWereOpen);
        ensureMermaid = originalMermaid;
        renderMarkdown = originalRender;
        probe.release?.();
      },
    };
    // Visible notes rule out local Image projection without replacing its callbacks.
    notesPanel.classList.add('visible');
    if (${fixed || nested || viewportSized}) renderMarkdown = (text, mode, options) =>
      originalRender(text, options?.visualImageFallback ? 'full' : mode, options);
    ensureMermaid = () => new Promise(resolve => {
      probe.release = () => { ensureMermaid = originalMermaid; resolve(originalMermaid()); };
    });
    mermaidSvgCache.delete(diagramSource);
    viewer.querySelector('img[alt=Logo]').focus();
  })()`);
  try {
    shortcut('Enter');
    await waitPage('the exact original image opens',
      'document.querySelector(".wysiwyg-fields[open] [name=alt]")?.value === "Logo"');
    await page('document.querySelector(".wysiwyg-fields[open] [name=alt]").value = "Updated"');
    await pointer('.wysiwyg-fields[open] button[type=submit]');
    await assertExact('the fallback admitted just the exact image edit', updated);
    await waitPage('the full redraw is paused on an uncached Mermaid diagram',
      `(() => {
        const probe = window.imageFallbackTab;
        const links = viewer.querySelectorAll('a[href="#image-fallback"]');
        return !!probe.release && renderGeneration === probe.generation + 1 &&
          links.length === ${collapsed ? 3 : 2};
      })()`);
    await page(`(() => {
      const links = [...viewer.querySelectorAll('a[href="#image-fallback"]')];
      const next = links.at(-1);
      window.imageFallbackTab.first = links[0];
      window.imageFallbackTab.next = next;
      if (${gesture === 'pointer'}) {
        next.scrollIntoView({ block: 'center', behavior: 'instant' });
        next.addEventListener('click', event => {
          window.imageFallbackTab.pointer = event.isTrusted;
          event.preventDefault();
          event.stopPropagation();
        }, { once: true });
      } else links[0].focus();
    })()`);
    if (gesture === 'pointer') {
      const { x, y } = await page(`(() => {
        const next = window.imageFallbackTab.next, rect = next.getBoundingClientRect();
        const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
        if (document.elementFromPoint(x, y) !== next) throw new Error('The next link is not pointer reachable');
        return { x, y };
      })()`);
      await pointerAt(x, y);
      assert.equal(await page('window.imageFallbackTab.pointer'), true, 'the pointer hit the live link');
    } else {
      shortcut('Tab');
      await waitPage('the trusted Tab moved focus', 'document.activeElement !== window.imageFallbackTab.first');
    }
    assert.equal(await page('document.activeElement === window.imageFallbackTab.next ? "Next" : document.activeElement.tagName === "A" ? document.activeElement.textContent : document.activeElement.tagName'), 'Next',
      `${gesture} reaches the next visible link while Mermaid is pending`);
    if (resized) {
      const before = await page('viewer.clientWidth');
      const [width, height] = win.getContentSize();
      win.setContentSize(width - 240, height);
      if (viewportSized) {
        await waitPage('the viewport narrowed while the document column remained capped',
          `window.innerWidth < ${width - 100} && viewer.clientWidth === ${before}`);
      } else {
        await waitPage('the document column narrowed before releasing Mermaid', `viewer.clientWidth < ${before - 100}`);
      }
    }
    await page('window.imageFallbackTab.release()');
    await waitPage('the same link has moved into a collapsible section and the exact Visual draft is bound',
      `!readingRenderCompletion && visualRendered?.source === ${q(updated)} &&
        window.imageFallbackTab.next.closest('.collapsible-section') &&
        viewer.querySelector('.mermaid svg')`);
    assert.equal(await page('document.activeElement === window.imageFallbackTab.next'), true,
      `Image fallback does not drop the link focused by ${gesture} during redraw`);
    if (collapsed) {
      const geometry = await page(`(() => {
        const svg = viewer.querySelector('.mermaid svg');
        return { fresh: svg !== window.beforeImageFallbackSvg, width: svg.viewBox.baseVal.width,
          hidden: !viewer.querySelector('#collapsed + .collapsible-section a').checkVisibility() };
      })()`);
      assert.equal(geometry.fresh && geometry.hidden, true);
      if (resized) {
        if (fixed) {
          assert.equal(geometry.width, originalSvg, 'the still-collapsed fixed-width Gantt keeps its authored width');
        } else {
          assert.ok(geometry.width > 0 && geometry.width < originalSvg - 100,
            'the still-collapsed Gantt must not reuse the wider pre-resize diagram geometry');
        }
        await page(`(() => {
          setHeadersCollapsed([viewer.querySelector('h2#collapsed')], false);
          const pre = viewer.querySelector('.mermaid');
          window.beforeImageFallbackSvg = pre.querySelector('svg');
          mermaidSvgCache.delete(pre.dataset.mermaidSrc);
          renderVisualSource(${q(updated)}, true);
        })()`);
        await waitPage('the expanded Gantt was rendered fresh at the new width',
          `!readingRenderCompletion && viewer.querySelector('.mermaid svg') &&
          viewer.querySelector('.mermaid svg') !== window.beforeImageFallbackSvg`);
        const freshWidth = await page(`viewer.querySelector('.mermaid svg').viewBox.baseVal.width`);
        assert.equal(freshWidth, geometry.width,
          'the hidden and fresh visible Gantt agree at the current width');
        console.log(`Gantt viewBox: ${originalSvg}px before resize, ${geometry.width}px collapsed, ${freshWidth}px fresh`);
      } else {
        assert.equal(geometry.width, originalSvg,
          'the still-collapsed section has a fresh Gantt at its visible document width');
      }
    }
    await assertExact('the fallback does not replay the image edit', updated);
    await click(action('undo'));
    await assertExact('one Undo restores the image source', source);
    console.log(`PASS Image fallback retains the live link focused by ${gesture}`);
  } finally {
    await page('window.imageFallbackTab.restore()');
  }
}

async function runHeadingTyping() {
  const prefix = '\uFEFF# Heading typing\r\n\r\n## End checkpoint\r\n\r\n' +
    Array.from({ length: 60 }, (_, i) => `Unchanged paragraph ${i}.\n\n`).join('');
  const selector = '#viewer h2';
  const tail = 'End checkpoint';
  for (const [zoom, ending] of [[100, '\n'], [50, '\r\n']]) {
    const file = path.join(evidence, `heading-typing-${zoom}.md`);
    const source = prefix + '## ' + tail + ending;
    const inserted = prefix + '## ' + tail + 'X' + ending;
    fs.writeFileSync(file, source);
    await open(file, 'Heading typing');
    await page(`zoomLevel = ${zoom}; updateZoom()`);
    await frame();
    assert.equal(await page('zoomLevel'), zoom);
    await page(`(() => {
      const scroller = getViewerScroller();
      const headings = [...viewer.querySelectorAll('h2')];
      scroller.scrollTop = scroller.scrollHeight;
      window.headingTyping = { scroller, headings, row: tocEntries.find(entry => entry.header === headings[1]).item,
        generation: renderGeneration };
    })()`);
    await selectText(selector, tail.length, tail.length, { index: 1, preventScroll: true });
    const state = () => page(`(() => {
      const { headings, row, scroller } = window.headingTyping;
      const heading = headings[1], selection = getSelection(), caret = selection.getRangeAt(0).getBoundingClientRect();
      const bounds = scroller.getBoundingClientRect();
      return { scroll: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight,
        renders: renderGeneration - window.headingTyping.generation,
        same: headings.every((node, at) => node === viewer.querySelectorAll('h2')[at]) &&
          row === tocEntries.find(entry => entry.header === heading)?.item,
        label: row.textContent, caretOffset: selection.focusOffset,
        visible: document.activeElement === heading && selection.isCollapsed && heading.contains(selection.focusNode) &&
          caret.height > 0 && caret.bottom <= bounds.bottom + 1 &&
          caret.top >= document.querySelector('#wysiwyg-surface').getBoundingClientRect().bottom };
    })()`);
    const before = await state();
    assert.ok(before.max > 0 && Math.abs(before.scroll - before.max) <= 1 && before.visible,
      'the focused duplicate at the scroll limit starts with a visible caret');
    await win.webContents.insertText('X');
    await assertExact('typing changes only the final duplicate heading', inserted);
    const typed = await state();
    assert.deepEqual(typed, { ...before, label: tail + 'X', caretOffset: tail.length + 1 },
      'typing keeps the same heading, row, viewport and visible caret without rendering');
    shortcut('Backspace');
    await assertExact('Backspace restores the exact duplicate heading', source);
    assert.deepEqual(await state(), before, 'Backspace retains the same heading, row, viewport and caret without rendering');
    await click(action('undo'));
    await assertExact('Undo restores the inserted letter', inserted);
    await waitPage('Undo projection settled', '!readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()');
    await click(action('redo'));
    await assertExact('Redo restores the Backspace result', source);
    await waitPage('Redo projection settled', '!readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()');
    await selectText(selector, tail.length, tail.length, { index: 1, preventScroll: true });
    const position = () => page(`(() => {
      const scroller = getViewerScroller();
      const heading = viewer.querySelectorAll('h2')[1];
      return { markup: heading.textContent, offset: heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
        generation: renderGeneration };
    })()`);
    const beforeIme = await position();
    const cdp = win.webContents.debugger;
    cdp.attach();
    try {
      const compose = text => cdp.sendCommand('Input.imeSetComposition', {
        text, selectionStart: text.length, selectionEnd: text.length,
      });
      await compose('\ud55c');
      await waitPage('native preedit reaches the EOF heading', `visualSurface.composing &&
        viewer.querySelectorAll('h2')[1].textContent === ${q(tail + '\ud55c')}`);
      assert.equal(await exact(), source, 'the real preedit must not be adopted');
      await compose('');
      await frame();
      if (await page('visualSurface.composing')) {
        shortcut('Tab');
        await waitPage('guarded Tab reaches Advanced', 'document.activeElement.dataset.action === "advanced"');
      }
      await waitPage('composition repair finished', '!visualSurface.composing && !readingRenderCompletion');
      await frame();
    } finally { cdp.detach(); }
    const afterIme = await position();
    assert.equal(afterIme.markup, tail, 'repair restores the exact rendered heading');
    assert.equal(afterIme.generation, beforeIme.generation + 1, 'the corrupted preedit really required a repair render');
    assert.ok(Math.abs(afterIme.offset - beforeIme.offset) <= 2, 'repair preserves the exact heading viewport');
    await assertExact('composition cancellation leaves the exact EOF source', source);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(source));
  }
}

async function runStyleAnchor(canonicalPath) {
  const text = canonicalPath ? 'Duplicate target: review this block without touching its identical neighbor.' :
    'Duplicate paragraph with editable text.';
  const heading = canonicalPath ? 'Markaloo Visual Stress Document' : 'Style anchor';
  const file = canonicalPath || path.join(evidence, 'style-anchor.md');
  if (!canonicalPath) {
    const filler = Array.from({ length: 70 }, (_, i) => `Paragraph ${i}: content before or after the target.`);
    fs.writeFileSync(file, `\uFEFF# ${heading}\r\n\r\n${text}\n\n${filler.slice(0, 40).join('\n\n')}\r\n\r\n` +
      `${text}\r\n\r\n${filler.slice(40).join('\n\n')}\r\n`);
  }
  const bytes = fs.readFileSync(file), source = bytes.toString('utf8');
  if (canonicalPath) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  }
  const at = canonicalPath ? source.lastIndexOf(text, source.lastIndexOf(text) - 1) : source.lastIndexOf(text);
  assert.ok(at > source.indexOf(text), 'the target has an earlier identical paragraph');
  const locate = `visualRendered?.blocks.find(block => block.from === ${at})?.body`;
  const ready = () => waitPage('the exact Style draft owns the rendered viewer',
    `${visualOpen} && !readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`);
  const situated = async selector => {
    const point = await page(`(() => {
      const node = document.querySelector(${q(selector)});
      const rect = node.getBoundingClientRect();
      const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
      if (!node.contains(document.elementFromPoint(x, y))) throw new Error('Style control is not visible');
      return { x, y };
    })()`);
    await pointerAt(point.x, point.y);
  };
  const state = () => page(`(() => {
    const node = ${locate}, selection = getSelection();
    const port = contentWrapper.getBoundingClientRect();
    const range = selection.rangeCount && selection.getRangeAt(0).cloneRange();
    range?.collapse(false);
    const caret = range?.getBoundingClientRect();
    return { tag: node.tagName, offset: node.getBoundingClientRect().top - port.top,
      scale: viewer.currentCSSZoom, generation: renderGeneration,
      focused: node.contains(selection.focusNode) && document.activeElement === node,
      visible: caret?.height > 0 && caret.top >= document.getElementById('wysiwyg-surface').getBoundingClientRect().bottom &&
        caret.bottom <= port.bottom };
  })()`);
  await open(file, heading);
  await ready();
  if (canonicalPath) await waitPage('the canonical six diagrams can detect collateral replacement',
    `viewer.querySelectorAll('.mermaid svg').length === 6`, 20000);
  for (const zoom of [100, 50]) {
    await page(`(() => {
      document.getElementById('zoomReset').click();
      for (let i = 0; i < ${(100 - zoom) / 10}; i++) document.getElementById('zoomOut').click();
      const node = ${locate};
      if (node?.tagName !== 'P' || node.textContent !== ${q(text)}) throw new Error('Incorrect source-bound Style target');
      node.scrollIntoView({ block: 'center', behavior: 'instant' });
    })()`);
    await frame();
    const point = await page(`(() => {
      const node = ${locate}, range = document.createRange();
      range.setStart(node.firstChild, 4);
      range.collapse(true);
      const rect = range.getBoundingClientRect();
      const x = Math.round(rect.left), y = Math.round((rect.top + rect.bottom) / 2);
      if (!node.contains(document.elementFromPoint(x, y))) throw new Error('Style caret target is not visible');
      return { x, y };
    })()`);
    await pointerAt(point.x, point.y);
    const centered = await state();
    assert.ok(centered.focused && centered.visible && Math.abs(centered.scale - zoom / 100) < 0.02);
    await page('contentWrapper.scrollBy({ top: 76 / contentWrapper.currentCSSZoom, behavior: "instant" }); void 0');
    await frame();
    const baseline = await state();
    assert.ok(Math.abs(baseline.offset - centered.offset) > 50 && baseline.focused && baseline.visible,
      'the latest viewport differs from the initial selection viewport');
    for (const [tag, prefix] of [['h3', '### '], ['h2', '## '], ['paragraph', '']]) {
      const label = `Style ${tag} at ${zoom}%`, menu = action('style');
      await page(`(() => {
        const node = ${locate};
        window.styleNodes = [...viewer.querySelectorAll('img,object,table,.mermaid svg,h1,h2,h3,h4,h5,h6')]
          .filter(item => item !== node);
        window.styleRows = tocEntries.filter(entry => entry.header !== node);
      })()`);
      await situated(menu);
      await waitPage('the in-app Style picker is open', `document.querySelector(${q(menu)}).matches(':open')`);
      const before = await state();
      await situated(`${menu} option[value=${tag}]`);
      await assertExact(`${label} changes only the exact duplicate block`, source.slice(0, at) + prefix + source.slice(at));
      await ready();
      await frame();
      const after = await state();
      await screenshot(`style-anchor-${zoom}-${tag}.png`);
      assert.equal(after.tag, tag === 'paragraph' ? 'P' : tag.toUpperCase());
      assert.equal(after.generation, before.generation, `${label} does not render the whole document`);
      assert.ok(after.focused && after.visible, `${label} retains a visible active caret`);
      assert.ok(Math.abs(after.offset - before.offset) <= 2, `${label} retains the latest block viewport offset`);
      assert.equal(await page(`(() => {
        const stack = [];
        for (const node of flatViewerChildren(viewer)) {
          const rank = /^H[1-6]$/.test(node.tagName) ? Number(node.tagName[1]) : 0;
          if (rank) while (stack.at(-1)?.rank >= rank) stack.pop();
          const heading = stack.at(-1)?.heading;
          const parent = heading ? readingCollapsibleSections.get(heading)?.section : viewer;
          if (node.parentElement !== parent) return false;
          if (rank) stack.push({ rank, heading: node });
        }
        return window.styleNodes.every(node => node.isConnected) &&
          window.styleRows.every(entry => tocEntries.includes(entry) && entry.item.isConnected);
      })()`), true, `${label} retains unrelated nodes and matches the heading hierarchy`);
    }
    shortcut('Z', 'control');
    await assertExact(`Undo of Text at ${zoom}% restores exact H2`, source.slice(0, at) + '## ' + source.slice(at));
    await ready();
    shortcut('Y', 'control');
    await assertExact(`Redo at ${zoom}% restores exact paragraph`, source);
    await ready();
  }
  assert.deepEqual(fs.readFileSync(file), bytes);
}

async function runStyleEdgeCases() {
  const file = path.join(evidence, 'style-edgecases.md');
  const source = '# Style edge cases\n\n## Closed section\n\nBefore.\n\n## Writable sibling\n\n' +
    'After.\n\n## Inline target\n\nA *formatted* paragraph.\n\n## Last section\n\nEnd.\n';
  fs.writeFileSync(file, source);
  await open(file, 'Style edge cases');
  const ready = () => waitPage('the exact Style draft owns the rendered viewer',
    `${visualOpen} && !readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`);
  await ready();
  await page(`setHeadersCollapsed([document.getElementById('closed-section')], true); void 0`);
  assert.equal(await page(`document.getElementById('closed-section').nextElementSibling.checkVisibility()`), false,
    'the destination ancestor really is folded');
  const offsetsOfSelection = from => page(`(() => {
    const host = visualRendered.blocks.find(block => block.from === ${from})?.body;
    const selection = getSelection();
    if (document.activeElement !== host || !host?.contains(selection.focusNode) ||
        !host.contains(selection.anchorNode)) return null;
    return [[selection.anchorNode, selection.anchorOffset], [selection.focusNode, selection.focusOffset]].map(([node, n]) => {
      const range = document.createRange();
      range.selectNodeContents(host);
      range.setEnd(node, n);
      return range.toString().length;
    });
  })()`);

  const foldFrom = source.indexOf('## Writable sibling');
  const before = await page('renderGeneration');
  await selectText('#writable-sibling', 9, 4);
  await style('h3');
  const nested = source.replace('## Writable sibling', '### Writable sibling');
  await assertExact('H3 changes the sibling under an already closed H2', nested);
  await ready();
  await frame();
  assert.deepEqual(await offsetsOfSelection(foldFrom), [9, 4], 'restyling retains the exact backward selection');
  assert.equal(await page('renderGeneration'), before);
  assert.equal(await page(`document.getElementById('writable-sibling').parentElement ===
    document.getElementById('closed-section').nextElementSibling &&
    document.getElementById('writable-sibling').checkVisibility()`), true,
  'only an ancestor needed to show the edited heading is expanded');

  const markedFrom = nested.indexOf('A *formatted* paragraph.');
  await selectText('#inline-target + .collapsible-section > p', 1);
  await style('h3');
  await assertExact('Style redraw preserves the inline emphasis bytes', nested.replace('A *formatted* paragraph.',
    '### A *formatted* paragraph.'));
  await ready();
  await frame();
  assert.ok(await page('renderGeneration') > before, 'inline formatting exercises the redraw fallback');
  assert.deepEqual(await offsetsOfSelection(markedFrom), [1, 1], 'the rebound heading retains the exact caret offset');
  assert.equal(fs.readFileSync(file, 'utf8'), source);
}

async function runTableMain(canonicalPath) {
  const heading = canonicalPath ? 'Markaloo Visual Stress Document' : 'Table selection';
  const row = canonicalPath ?
    '| Duplicate row 001, field 01, review state pending | Duplicate row 001, field 02, review state pending | Duplicate row 001, field 03, review state pending |' :
    '| one repeat repeat x\\|y | keep  |';
  const file = canonicalPath || path.join(evidence, 'table-selection.md');
  const fixtureTable = `| Name  | Other |\r\n| :--- | ---: |\n${row}`;
  if (!canonicalPath) fs.writeFileSync(file, `\uFEFF# ${heading}\r\n\r\n${fixtureTable}\r\n\r\nOther block.\n\n${fixtureTable}\n\n<div>Keep opaque</div>\r\n`);
  const bytes = fs.readFileSync(file);
  if (canonicalPath) {
    assert.equal(bytes.length, 526366);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),
      'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  }
  const source = bytes.toString('utf8'), at = source.lastIndexOf(row);
  assert.ok(at > source.indexOf(row));
  const word = canonicalPath ? 'review' : 'repeat';
  const rawIndex = canonicalPath ? row.indexOf(word) : row.lastIndexOf(word);
  const cellOffset = rawIndex - 2;
  const ready = () => waitPage('the exact Table draft owns the rendered viewer',
    `${visualOpen} && !readingRenderCompletion && visualRendered?.source === window.CustomTabs.snapshotExactEditorContent()`);
  await open(file, heading);
  await ready();
  if (canonicalPath) await waitPage('unrelated diagrams are mounted', `viewer.querySelectorAll('.mermaid svg').length === 6`, 20000);
  const cellPoints = async (cross = false) => {
    const points = await page(`(() => {
      const cells = viewer.querySelectorAll('table')[1].rows[1].cells;
      const first = cells[0], last = ${cross} ? cells[1] : first;
      first.scrollIntoView({ block: 'center', behavior: 'instant' });
      const coords = (cell, offset) => {
        const text = cell.firstChild, range = document.createRange();
        range.setStart(text, offset); range.collapse(true);
        const rect = range.getBoundingClientRect();
        const hit = { x: Math.round(rect.left), y: Math.round((rect.top + rect.bottom) / 2) };
        const position = document.caretPositionFromPoint(hit.x, hit.y);
        if (position?.offsetNode !== text || position.offset !== offset) throw new Error('Inexact owned cell point');
        return hit;
      };
      return [coords(first, ${cellOffset}), coords(last, ${cross ? 3 : cellOffset + word.length})];
    })()`);
    return points;
  };
  const select = async (backward, cross = false) => {
    const points = await cellPoints(cross);
    const [start, end] = backward ? points.toReversed() : points;
    await pointerAt(start.x, start.y);
    await drag(start, end);
    if (!cross) assert.equal(await page('getSelection().toString()'), word, 'trusted drag selected the exact cell word');
    else assert.ok(await page(`(() => {
      const { anchorNode, focusNode } = getSelection();
      return anchorNode.parentElement.closest('td') !== focusNode.parentElement.closest('td');
    })()`), 'trusted drag really crossed cell boundaries');
  };
  const inline = ['strong', 'em', 'code', 'bullet', 'ordered'];
  const block = ['Image', 'Mermaid', 'Table', 'style'];
  const toolbarState = () => page(`Object.fromEntries((${q([...inline, ...block])}).map(action => {
    const el = document.querySelector('#wysiwyg-surface [data-action="' + action + '"]');
    return [action, [el.disabled, el.title, el.ariaDescription]];
  }))`);
  await select(false, true);
  for (const [name, [disabled]] of Object.entries(await toolbarState())) {
    assert.equal(disabled, true, `cross-cell ${name} is unavailable`);
  }
  shortcut('B', 'control');
  await waitPage('keyboard formatting across cells explains the refusal',
    `document.querySelector('#wysiwyg-surface [role=status]').textContent ===
      'Bold: The selection cannot cross cell boundaries. Select text within one editable cell.'`);
  assert.equal(await exact(), source, 'a cross-cell range changes no source');
  const specs = [
    ['strong', '**', '**', 'strong'], ['em', '*', '*', 'em'], ['code', '`', '`', 'code'],
    ['bullet', '<ul><li>', '</li></ul>', 'ul > li'], ['ordered', '<ol><li>', '</li></ol>', 'ol > li'],
  ];
  for (const [i, [command, left, right, tag]] of specs.entries()) {
    const backward = i % 2 === 1;
    await select(backward);
    const state = await toolbarState();
    for (const name of block) {
      const [disabled, title, description] = state[name];
      const expected = name === 'Table' ? 'Table: Place the caret inside the cell of the table you want to edit.' :
        `${name === 'style' ? 'Paragraph style' : name}: This action is unavailable inside table cells. Click an editable paragraph outside the table.`;
      assert.ok(disabled && title === expected && description === title,
        `${name} is disabled with a visible and accessible reason`);
    }
    for (const name of inline) assert.equal(state[name][0], false, `${name} is available`);
    await page(`(() => {
      const cell = viewer.querySelectorAll('table')[1].rows[1].cells[0];
      window.tableReceipt = {
        cell, offset: cell.getBoundingClientRect().top - contentWrapper.getBoundingClientRect().top,
        assets: [...viewer.querySelectorAll('table,.mermaid svg,img,object,h1,h2,h3,h4,h5,h6'), ...tocEntries.map(row => row.item)],
        generation: renderGeneration, scroll: contentWrapper.scrollTop,
      };
    })()`);
    if (command === 'strong') await screenshot('table-selection-toolbar-before.png');
    if (!canonicalPath && command === 'em') shortcut('I', 'control');
    else await pointer(action(command), { scroll: false });
    const expected = source.slice(0, at + rawIndex) + left + word + right + source.slice(at + rawIndex + word.length);
    await assertExact(`main ${command} changes only the selected occurrence of the second table cell`, expected);
    await ready();
    await frame();
    const observed = await page(`(() => {
      const { cell, offset, assets, generation, scroll } = window.tableReceipt;
      const selection = getSelection(), range = selection.getRangeAt(0);
      return { tag: cell.querySelector(${q(tag)})?.textContent, replaced: renderGeneration !== generation,
        retained: assets.every(node => node?.isConnected), scroll: contentWrapper.scrollTop - scroll,
        drift: cell.getBoundingClientRect().top - contentWrapper.getBoundingClientRect().top - offset,
        backward: selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset };
    })()`);
    assert.equal(observed.tag, word, `main ${command} renders the expected semantic element`);
    assert.equal(observed.replaced, false, `main ${command} does not render the whole document`);
    assert.equal(observed.retained, true, `main ${command} retains media, headings and TOC rows`);
    assert.ok(Math.abs(observed.drift) <= 2, `main ${command} keeps the selected row in the viewport: ${q(observed)}`);
    assert.equal(observed.backward, backward, `main ${command} retains the selection direction`);
    assert.equal(await page('getSelection().toString()'), word, `main ${command} retains the exact selection`);
    await screenshot(`table-selection-${command}.png`);
    await click(action('undo'));
    await assertExact(`Undo of ${command} restores exact source`, source);
    await ready();
    await click(action('redo'));
    await assertExact(`Redo of ${command} restores exact source`, expected);
    await ready();
    await click(action('undo'));
    await assertExact(`reset ${command} for independent coverage`, source);
    await ready();
  }
  const selectContext = async () => {
    const [point] = await cellPoints();
    await pointerAt(point.x, point.y);
    await waitPage('the trusted click left a caret in the second duplicate', `getSelection().isCollapsed &&
      viewer.querySelectorAll('table')[1].rows[1].cells[0].contains(getSelection().focusNode)`);
  };
  await selectContext();
  await pointer(action('Image'), { scroll: false });
  const insert = '.wysiwyg-fields[open]';
  await waitPage('a collapsed table caret opens Insert Image, not a cell editor',
    `(() => {
      const dialog = document.querySelector(${q(insert)});
      return dialog?.textContent.includes('Insert image') && dialog.matches(':modal') &&
        document.activeElement?.matches(${q(`${insert} [name=path]`)}) &&
        !dialog.getAnimations().some(animation => animation.playState === 'running');
    })()`);
  await frame();
  await screenshot('table-selection-insert-image.png');
  await pointer(`${insert} .wysiwyg-field-buttons button:nth-child(2)`);
  await assertExact('cancel from the contextual Image picker changes no source', source);
  const style = action('style');
  for (const withoutCaret of canonicalPath ? [false] : [false, true]) {
    await selectContext();
    if (withoutCaret) await page(`getSelection().removeAllRanges()`);
    await pointer(style, { scroll: false });
    await waitPage('Text is available after the table in the expected caret state',
      `document.querySelector(${q(style)}).matches(':open') &&
        !document.querySelector(${q(`${style} option[value=paragraph]`)}).disabled &&
        [...document.querySelectorAll(${q(`${style} option[value^=h]`)})].every(option => option.disabled === ${!withoutCaret})`);
    await pointer(`${style} option[value=paragraph]`, { scroll: false });
    const gapState = `(() => {
      const gap = viewer.querySelector('.wysiwyg-gap');
      const tables = viewer.querySelectorAll('table');
      return { exists: !!gap, focused: document.activeElement === gap,
        afterDuplicate: !!gap?.previousElementSibling?.contains(tables[1]),
        afterFirst: !!gap?.previousElementSibling?.contains(tables[0]),
        selection: !!gap?.contains(getSelection().focusNode), active: document.activeElement?.tagName };
    })()`;
    await frame();
    await screenshot(withoutCaret ? 'table-selection-text-gap-no-cell-caret.png' : 'table-selection-text-gap.png');
    const state = await page(gapState);
    assert.ok(state.exists && state.focused && state.afterDuplicate && !state.afterFirst && state.selection,
      `Text opens a focused paragraph gap after the exact duplicate (without cell caret: ${withoutCaret}): ${q(state)}`);
    await assertExact('a contextual paragraph gap changes no source until typing', source);
  }
  if (!canonicalPath) {
    const tabbedBetweenTables = await page(`(() => {
      const tables = viewer.querySelectorAll('table');
      const first = tables[0].rows[1].cells[0];
      const box = first.getBoundingClientRect();
      return { x: Math.round(box.left + 12), y: Math.round(box.top + box.height / 2) };
    })()`);
    await pointerAt(tabbedBetweenTables.x, tabbedBetweenTables.y);
    assert.equal((await toolbarState()).Table[0], false, 'the clicked table exposes Edit Table');
    await page(`getSelection().collapse(viewer.querySelectorAll('table')[1].rows[1].cells[0].firstChild, 1)`);
    await frame();
    assert.equal((await toolbarState()).Table[0], true, 'stale Table context cannot target a different cell owner');
    assert.equal((await toolbarState()).Image[0], true, 'stale Table context cannot insert an image at another cell owner');
    assert.equal((await toolbarState()).style[0], true, 'stale Table context cannot insert text at another cell owner');
    const point = await page(`(() => {
      const text = viewer.querySelectorAll('table')[1].rows[1].cells[0].firstChild;
      const range = document.createRange();
      range.setStart(text, ${cellOffset + 1});
      range.collapse(true);
      const box = range.getBoundingClientRect();
      return { x: Math.round(box.left), y: Math.round(box.top + box.height / 2) };
    })()`);
    for (const clickCount of [1, 2]) {
      win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', ...point, clickCount });
      win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', ...point, clickCount });
    }
    const tableStart = source.lastIndexOf(fixtureTable);
    await waitPage('a native cell double-click opens the exact duplicate for structural editing', `tableCellDialog.open &&
      tableCellSession.mode === TableCellMode.UPDATE_TABLE &&
      tableCellSession.selection.originalTableStart === ${tableStart}`);
    await frame();
    await screenshot('table-selection-structural-editor.png');
    await click('#tableCellCancel');
    await assertExact('structural editor cancel leaves exact bytes', source);
    await openRenderedContext('Table', 2);
    await waitPage('structural editor reopened the same owned duplicate', `tableCellDialog.open &&
      tableCellSession.selection.originalTableStart === ${tableStart}`);
    await selectText('#tableCellGrid tbody [contenteditable=true]', 0, 4, { index: 1 });
    assert.equal(await page('getSelection().toString()'), 'keep', 'the structural grid selected the second data cell');
    await win.webContents.insertText('updated');
    await pointer('#tableCellUpdate');
    await assertExact('structural Update changes only the selected duplicate',
      source.slice(0, at) + source.slice(at).replace('| keep  |', '| updated  |'));
    await ready();
    await click(action('undo'));
    await assertExact('structural Undo restores the original', source);
  }
  assert.deepEqual(fs.readFileSync(file), bytes);
}

async function runTableCellEdges() {
  const file = path.join(evidence, 'table-cell-edges.md');
  const source = '# Table cell edges\n\nLead prose remains editable.\n\n| Name | Other |\n| --- | --- |\n' +
    '| [word] outside | :star: [saved] |\n| <strong>one<br></strong>two | keep |\n\nAfter table.\n\n' +
    '[**word**]: #target\n[saved]: #target\n\n## Target\n';
  fs.writeFileSync(file, source);
  fs.copyFileSync(path.join(__dirname, '../../assets/logo.png'), path.join(evidence, 'logo.png'));
  await open(file, 'Table cell edges');
  await waitPage('the rendered table has a literal bracket and a resolved reference beside emoji',
    `viewer.querySelector('td').textContent === '[word] outside' &&
      viewer.querySelector('td + td').textContent.includes('⭐') &&
      viewer.querySelector('td + td a').getAttribute('href') === '#target'`);
  await page(`window.referenceTable = viewer.querySelector('table'); void 0`);
  await selectText('#viewer p[contenteditable=true]', 4);
  await win.webContents.insertText('ing');
  const typed = source.replace('Lead prose', 'Leading prose');
  await assertExact('an unrelated prose edit uses the exact draft before table formatting', typed);
  const style = action('style');
  await pointer(style, { scroll: false });
  await waitPage('the Style picker is open', `document.querySelector(${q(style)}).matches(':open')`);
  await pointer(`${style} option[value=h3]`, { scroll: false });
  const styled = typed.replace('Leading prose', '### Leading prose');
  await assertExact('an unrelated local Style edit keeps the reference-bearing table mounted', styled);
  assert.equal(await page(`viewer.querySelector('table') === window.referenceTable`), true,
    'the prose and Style edits did not reparse the document to recover links');
  await selectText('#viewer p[contenteditable=true]', 0, 'After'.length);
  await pointer(action('strong'), { scroll: false });
  const marked = styled.replace('After table.', '**After** table.');
  await assertExact('an isolated prose mark changes only its selected text', marked);
  assert.equal(await page(`viewer.querySelector('table') === window.referenceTable`), true,
    'the prose mark retains the original table');
  await openRenderedContext('Table', 1, 'Image');
  const field = '.wysiwyg-fields[open]';
  await waitPage('the reference-bearing table opens an Image insertion', `document.querySelector(${q(field)})?.textContent.includes('Insert image')`);
  await page(`(() => {
    document.querySelector(${q(`${field} [name=path]`)}).value = 'logo.png';
    document.querySelector(${q(`${field} [name=alt]`)}).value = 'Reference neighbor';
  })()`);
  await pointer(`${field} button[type=submit]`);
  const inserted = marked.replace('**After** table.', '![Reference neighbor](<logo.png>)\n\n**After** table.');
  await assertExact('the contextual Image Apply inserts precisely after the reference-bearing table', inserted);
  await waitPage('the local image is focused without replacing the reference-bearing table',
    `document.activeElement?.matches('img[alt="Reference neighbor"]') && viewer.querySelector('table') === window.referenceTable`);
  await page(`(() => {
    const cell = viewer.querySelector('td');
    window.uneditedCell = cell.nextElementSibling;
    getSelection().setBaseAndExtent(cell.firstChild, 1, cell.firstChild, 5);
  })()`);
  await frame();
  await pointer(action('strong'), { scroll: false });
  const expected = inserted.replace('[word] outside', '[__word__] outside');
  await assertExact('Bold cannot turn a literal bracket selection into a resolved reference', expected);
  assert.ok(await page(`viewer.querySelector('td').innerHTML === '[<strong>word</strong>] outside' &&
    viewer.querySelector('td + td') === window.uneditedCell`), 'the target mark and the unrelated link/emoji both survive');
  await click(action('advanced'));
  assert.equal(await exact(), expected, 'Advanced uses exact source including definitions and shortcode');
  await click('#exitEditBtn');
  await waitPage('resumed Visual renders the same literal brackets and true adjacent link',
    `${visualOpen} && viewer.querySelector('td').innerHTML === '[<strong>word</strong>] outside' &&
      viewer.querySelector('td + td a').getAttribute('href') === '#target'`);
  await page(`(() => {
    const cell = viewer.querySelector('tr:nth-child(2) td');
    getSelection().setBaseAndExtent(cell.lastChild, 0, cell.querySelector('strong').firstChild, 0);
  })()`);
  await frame();
  await pointer(action('strong'), { scroll: false });
  await assertExact('unwrapping a marked line keeps its authored break', expected.replace('<strong>one<br></strong>', 'one<br>'));
  assert.ok(await page(`(() => {
    const selection = getSelection(), range = selection.getRangeAt(0);
    return range.toString() === 'one' && range.cloneContents().querySelectorAll('br').length === 1 &&
      selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
  })()`), 'the backward selection still includes exactly the authored break');
  assert.equal(fs.readFileSync(file, 'utf8'), source);
}

async function runProseReferenceSeams() {
  const competing = path.join(evidence, 'competing-definitions.md');
  const source = '[saved]: #changed "opening\n\n@@@html\n<b title="foo">X</b>\n@@@\n\n' +
    'After **"**\n\n[saved]: #original\n\n| Name | Other |\n| --- | --- |\n| [saved] | keep |\n';
  fs.writeFileSync(competing, source);
  await open(competing);
  const paragraph = '#viewer p[contenteditable=true]';
  const reference = `viewer.querySelector('td a')?.getAttribute('href')`;
  await waitPage('the original definition and marked paragraph are separately visible',
    `${reference} === '#original' && document.querySelector(${q(`${paragraph} strong`)})?.textContent === '"'`);
  await selectText(`${paragraph} strong`, 0, 1);
  await pointer(action('strong'), { scroll: false });
  const after = source.replace('After **"**', 'After "');
  await assertExact('unwrapping a quote changes only its authored marks', after);
  await waitPage('the full projection follows the competing multiline reference title', `${reference} === '#changed' &&
    visualRendered?.source === ${q(after)} && !readingRenderCompletion &&
    ![...viewer.querySelectorAll('p')].some(p => p.textContent === 'After "')`);
  await screenshot('prose-reference-title.png');
  await click(action('undo'));
  await assertExact('one Undo restores the authored quote marks and fence', source);
  await waitPage('Undo restores the original reference definition', `${reference} === '#original'`);

  const terminal = path.join(evidence, 'terminal-reference.md');
  const eof = '# Terminal reference\r\n\r\n[saved]: #target\r\n\r\n| Name | Other |\r\n| --- | --- |\r\n' +
    '| [saved] | keep |\r\n\r\nAfter table.\r\n';
  fs.writeFileSync(terminal, eof);
  await open(terminal, 'Terminal reference');
  await waitPage('the new document has its real table link and final paragraph', `${reference} === '#target' &&
    document.querySelector(${q(paragraph)})?.textContent === 'After table.'`);
  await selectText(paragraph, 0, 'After'.length);
  const generation = await page('renderGeneration');
  await pointer(action('em'), { scroll: false });
  const draft = eof.replace('After table.', '*After* table.');
  await assertExact('the terminal CRLF stays exact after marking prose', draft);
  assert.equal(await page('renderGeneration'), generation, 'a terminal CRLF keeps the isolated edit local');
  await page(`(() => {
    const cell = viewer.querySelector('td + td');
    getSelection().setBaseAndExtent(cell.firstChild, 0, cell.firstChild, cell.textContent.length);
  })()`);
  await frame();
  await pointer(action('strong'), { scroll: false });
  await assertExact('an unrelated table can still use the reference map', draft.replace('| keep |', '| **keep** |'));
  assert.equal(await page(reference), '#target');
  assert.equal(await page('renderGeneration'), generation);
  assert.equal(fs.readFileSync(competing, 'utf8'), source);
  assert.equal(fs.readFileSync(terminal, 'utf8'), eof);
}

app.whenReady().then(async () => {
  await wait('main window', () => (win = BrowserWindow.getAllWindows().find(w => !w.isDestroyed())));
  win.webContents.on('console-message', event => {
    if (event.level === 'error') console.error('Renderer:', event.message, event.sourceId, event.lineNumber);
  });
  await waitPage('renderer startup', '!!window.CustomTabs && !!document.querySelector("#openFile")');
  if (!seeded) console.log(`Evidence: ${evidence}`);
  console.log(`Runtime: Electron ${process.versions.electron}; Chromium ${process.versions.chrome}; ${os.release()}`);
  if (process.argv.some(arg => arg.startsWith('--followup-'))) {
    if (process.argv.includes('--followup-100')) process.env.MARKALOO_FOLLOWUP_ZOOM = '100';
    if (process.env.MARKALOO_ADVANCED_CASE) return tableCheckResult(...await require('./advanced-gaps.cjs').run({
      win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot,
      fixture: process.env.MARKALOO_VISUAL_MANUAL_STRESS,
    }));
    return tableCheckResult(...await require('./followup-140.cjs')({
    win, evidence, action, open, page, frame, waitPage, pointer, drag, click, shortcut, exact, screenshot,
    fixture: process.env.MARKALOO_VISUAL_MANUAL_STRESS,
    }));
  }
  if (process.argv.includes('--editor-140')) return tableCheckResult(...await require('./editor-140.cjs')({
    win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot,
  }));
  if (process.argv.includes('--perf-140')) return tableCheckResult(...await require('./perf-140.cjs')({
    win, evidence, fixture: process.env.MARKALOO_INSTALLED_140_FIXTURE, action, open, page, frame, waitPage,
    pointer, click, shortcut, exact, screenshot,
  }));
  if (enterSplitJoin) return tableCheckResult(...await require('./enter-split-join.cjs')({
    win, evidence, action, open, page, frame, wait, waitPage, pointer, click, shortcut, exact, save, screenshot,
    fixture: process.env.MARKALOO_VISUAL_MANUAL_STRESS,
  }));
  if (listEnter) return tableCheckResult(...await require('./list-enter.cjs')({
    evidence, action, open, page, frame, wait, waitPage, click, shortcut, exact, save, screenshot,
    smoke: listEnter === '--list-enter-smoke', fixture: process.env.MARKALOO_VISUAL_MANUAL_STRESS,
  }));
  if (headingFormat) {
    const results = await require('./heading-format.cjs')({
      win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut, exact, save, screenshot,
      mode: headingFormat,
      fixture: process.env.MARKALOO_VISUAL_MANUAL_STRESS,
      baseline: process.env.MARKALOO_HEADING_BASELINE,
      output: process.env.MARKALOO_HEADING_TIMINGS,
    });
    return results && tableCheckResult(...results);
  }
  if (headingFoldsCheck) return tableCheckResult(...await require('./heading-folds.cjs')({
    win, evidence, action, open, page, frame, wait, waitPage, pointer, click, shortcut, exact, save, screenshot,
    stress: headingFoldsCheck === '--heading-folds-stress', menu: headingFoldsCheck === '--heading-folds-menu',
  }));
  if (coldListText) return tableCheckResult(...await require('./list-text-cold.cjs')({
    target: coldListText.slice('--list-text-cold='.length), win, evidence, open, page, frame, waitPage, exact,
  }));
  if (listText) return tableCheckResult(...await require('./list-text.cjs')({
    win, evidence, action, open, page, frame, waitPage, pointerAt, pointer, drag, click, shortcut, exact, save, screenshot,
    stress: listText !== '--list-text', perf: listText === '--list-text-perf', final: listText === '--list-text-final',
    toggle: listText === '--list-toggle',
    fixture: process.env.MARKALOO_VISUAL_MANUAL_STRESS,
  }));
  const listControls = process.argv.find(arg => /^--list-controls(?:=|$)/.test(arg));
  if (listControls) return tableCheckResult(...await require('./list-controls.cjs')({
    win, evidence, action, open, page, frame, wait, waitPage, assertExact, pointer, click, shortcut, exact, save, screenshot,
    fixture: listControls === '--list-controls' ? null : listControls.slice('--list-controls='.length),
  }));
  const blankLines = process.argv.find(arg => /^--blank-lines(?:=|$)/.test(arg));
  if (blankLines) return tableCheckResult(...await require('./blank-lines.cjs')({
    win, evidence, action, open, page, frame, wait, waitPage, assertExact, pointer, click, shortcut, exact, save, screenshot,
    fixture: blankLines === '--blank-lines' ? null : blankLines.slice('--blank-lines='.length),
  }));
  const listGapInsertion = process.argv.find(arg => arg.startsWith('--list-gap-insertion='));
  if (listGapExitTyping || listGapTiming || listGapInsertion || process.argv.includes('--list-gap-insertion')) {
    return tableCheckResult(...await require('./list-gap-insertion.cjs')({
      win, evidence, action, open, page, frame, wait, waitPage, pointer, click, shortcut, exact, save, screenshot,
      timing: !!listGapTiming, exitTyping: !!listGapExitTyping,
      fixture: listGapExitTyping?.slice('--list-gap-exit-typing='.length) ||
        listGapTiming?.slice('--list-gap-timing='.length) ||
        listGapInsertion?.slice('--list-gap-insertion='.length) || process.env.MARKALOO_LIST_GAP_FIXTURE,
    }));
  }
  const crossBlockArrows = process.argv.find(arg => arg.startsWith('--cross-block-arrows='));
  if (crossBlockArrows || process.argv.includes('--cross-block-arrows')) {
    return tableCheckResult(...await require('./cross-block-arrows.cjs')({
      win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut, exact, save, screenshot,
      fixture: crossBlockArrows?.slice('--cross-block-arrows='.length) || process.env.MARKALOO_ARROW_FIXTURE,
    }));
  }
  const feedback = process.argv.find(arg => arg.startsWith('--manual-feedback='));
  const partialSelection = process.argv.find(arg => /^--partial-selection(?:=|$)/.test(arg));
  const singleProse = process.argv.find(arg => arg.startsWith('--single-prose='));
  const styleAnchor = process.argv.find(arg => /^--style-anchor(?:=|$)/.test(arg));
  const tableMain = process.argv.find(arg => /^--table-main(?:=|$)/.test(arg));
  const fullCellCode = process.argv.find(arg => /^--full-cell-code(?:=|$)/.test(arg));
  if (fullCellCode) return runFullCellCode(fullCellCode === '--full-cell-code' ? null :
    fullCellCode.slice('--full-cell-code='.length));
  if (tableMain) {
    await runTableMain(tableMain === '--table-main' ? null : tableMain.slice('--table-main='.length));
    return;
  }
  if (process.argv.includes('--table-cell-edges')) {
    await runTableCellEdges();
    return;
  }
  if (process.argv.includes('--prose-reference-seams')) {
    await runProseReferenceSeams();
    return;
  }
  if (process.argv.includes('--style-edgecases')) {
    await runStyleEdgeCases();
    return;
  }
  if (styleAnchor) {
    await runStyleAnchor(styleAnchor === '--style-anchor' ? null : styleAnchor.slice('--style-anchor='.length));
    return;
  }
  const media = process.argv.find(arg => arg.startsWith('--contextual-media='));
  if (seeded) {
    return seeded.run({
      win, page, waitPage, open, click, pointer, drag, shortcut, selectText,
      assertExact, action, style, exact, save, screenshot,
    });
  } else if (singleProse) {
    await runSingleProseProjection(singleProse.slice('--single-prose='.length));
  } else if (partialSelection) {
    await runPartialSelection(partialSelection === '--partial-selection' ? null :
      partialSelection.slice('--partial-selection='.length));
  } else if (feedback) await runManualFeedback(feedback.slice('--manual-feedback='.length));
  else if (media) return runContextualMedia(media.slice('--contextual-media='.length));
  else if (process.argv.includes('--image-fallback-tab')) await runImageFallbackFocus('tab');
  else if (process.argv.includes('--image-fallback-collapsed-tab')) await runImageFallbackFocus('collapsed-tab');
  else if (process.argv.includes('--image-fallback-collapsed-resize')) await runImageFallbackFocus('collapsed-resize');
  else if (process.argv.includes('--image-fallback-collapsed-resize-fixed')) await runImageFallbackFocus('collapsed-resize-fixed');
  else if (process.argv.includes('--image-fallback-collapsed-resize-nested')) await runImageFallbackFocus('collapsed-resize-nested');
  else if (process.argv.includes('--image-fallback-collapsed-resize-viewport')) await runImageFallbackFocus('collapsed-resize-viewport');
  else if (process.argv.includes('--mounted-paragraph-insertion')) return runMountedParagraphInsertion();
  else if (process.argv.includes('--image-insert-boundaries')) await runImageInsertBoundaries();
  else if (process.argv.includes('--image-insert-tall-seam')) await runImageInsertViewport('tall');
  else if (process.argv.includes('--image-insert-fallback-wheel')) await runImageInsertViewport('wheel');
  else if (process.argv.includes('--image-insert-fallback-keyboard')) await runImageInsertViewport('keyboard');
  else if (process.argv.includes('--image-insert-opaque-viewport')) await runImageInsertViewport('opaque');
  else if (process.argv.includes('--image-fallback-pointer')) await runImageFallbackFocus('pointer');
  else if (process.argv.includes('--heading-typing')) await runHeadingTyping();
  else if (historyStress) await runHistoryStress();
  else if (process.argv.includes('--profile') || process.argv.includes('--profile-detail')) {
    const location = process.argv.find(arg => arg.startsWith('--location='))?.slice('--location='.length) ?? 'start';
    assert.ok(['start', 'middle', 'end'].includes(location), `Unknown profile location: ${location}`);
    await profile(process.argv.includes('--profile-detail'), location);
  } else if (process.argv.includes('--rendered-acceptance') || process.argv.includes('--rendered-context')) {
    await runRenderedAcceptance(process.argv.includes('--rendered-context'));
  }
  else if (process.argv.includes('--warning-dismiss')) return runWarningDismissal();
  else if (process.argv.includes('--error-banner')) return runErrorBanner();
  else if (process.argv.includes('--table-popup-layout')) return runTablePopupLayout();
  else if (process.argv.includes('--table-popup-code-style')) return tableCheckResult(...await runTablePopupCodeStyle());
  else if (process.argv.includes('--table-popup-formatting')) {
    const formatting = await runTablePopupFormatting();
    if (!formatting.every(Boolean)) {
      console.log('NOT RUN  full-cell Code checks require the popup formatting suite to settle');
      return tableCheckResult(...formatting);
    }
    return tableCheckResult(...formatting, ...await runTablePopupFullCode(), ...await runTablePopupCodeStyle());
  }
  else if (process.argv.some(arg => arg === '--table-popup-full-code' || arg.startsWith('--table-popup-full-code='))) {
    const fixture = process.argv.find(arg => arg.startsWith('--table-popup-full-code='));
    return tableCheckResult(...await runTablePopupFullCode(fixture?.slice('--table-popup-full-code='.length)));
  }
  else if (process.argv.includes('--table-cell-keys')) return runTableCellKeys();
  else if (process.argv.includes('--empty-block-actions')) return runEmptyBlockActions();
  else if (process.argv.includes('--list-delete')) return runListDelete();
  else if (process.argv.includes('--mermaid-delete')) return runMermaidDelete();
  else if (process.argv.includes('--owners')) await runOwners();
  else if (advancedPositionCheck) return tableCheckResult(...await require('./advanced-position.cjs')({
    evidence, win, page, open, waitPage, screenshot, pointer, save, frame, q,
  }));
  else if (advancedGapCheck) return tableCheckResult(...await require('./advanced-position.cjs').listExitGap({
    evidence, win, page, open, waitPage, screenshot, pointer, pointerAt, shortcut, exact, save, q,
  }));
  else if (process.argv.includes('--advanced-save')) await runAdvancedSave();
  else if (process.argv.includes('--composition')) await runComposition();
  else if (process.argv.includes('--empty')) await runEmpty();
  else if (process.argv.includes('--keyboard')) await runKeyboard();
  else if (process.argv.includes('--mermaid-draft-id')) await runMermaidDraftId();
  else if (process.argv.includes('--context-toolbar')) await runContextToolbar();
  else if (process.argv.includes('--dialog-focus')) await runDialogFocus();
  else if (process.argv.includes('--toolbar-theme')) await runToolbarTheme();
  else await run();
}).then(code => app.exit(code ?? 0), error => {
  console.error(error);
  try { seeded?.recordFailure(error); }
  finally { app.exit(1); }
}).finally(() => clearTimeout(watchdog));
