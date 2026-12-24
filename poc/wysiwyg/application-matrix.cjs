'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const q = JSON.stringify;
const title = 'Markaloo Visual Stress Document';
const fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';
const assets = {
  'markaloo-file.png': [109363, '7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d'],
  'markaloo-icon.png': [238151, 'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989'],
  'markaloo-logo.png': [238151, 'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989'],
};
const digest = value => createHash('sha256').update(value).digest('hex');
const fileInfo = file => fs.existsSync(file) ? {
  path: file, bytes: fs.statSync(file).size, hash: digest(fs.readFileSync(file)),
} : { path: file, exists: false };
const sourceInfo = value => ({ bytes: Buffer.byteLength(value), hash: digest(value) });
const occurrence = (source, text) => {
  const at = source.indexOf(text);
  assert.notEqual(at, -1, `Missing ${text}`);
  assert.equal(source.indexOf(text, at + text.length), -1, `Ambiguous ${text}`);
  return at;
};
const replace = (source, oldText, newText) => {
  const at = occurrence(source, oldText);
  return source.slice(0, at) + newText + source.slice(at + oldText.length);
};
const sidecar = (name, count = 85) => `# ${name}\n\n` +
  Array.from({ length: count }, (_, index) => `## Section ${String(index + 1).padStart(3, '0')}\n\n` +
    `Paragraph ${String(index + 1).padStart(3, '0')} for ${name}. This disposable text is long enough to scroll and identify its tab.\n`).join('\n');

module.exports = async ({ win, evidence, fixture, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot }) => {
  assert.ok(typeof evidence === 'string' && path.isAbsolute(evidence), 'application evidence must be an absolute path');
  const checkout = path.resolve(__dirname, '../..'), relative = path.relative(checkout, path.resolve(evidence));
  assert.ok(relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative),
    'application evidence must be outside the checkout');
  assert.ok(typeof fixture === 'string' && path.isAbsolute(fixture), 'canonical fixture must be an absolute path');
  fs.mkdirSync(evidence, { recursive: true });
  const root = path.join(evidence, 'application-sidecars');
  fs.mkdirSync(root, { recursive: true });
  const zoom = process.env.MARKALOO_INSTALLED_140_CONTROL === '100' ? 100 : 140;
  const receipt = {
    zoom, fixture, fixtureHash, evidence, sidecars: root, status: 'UNVERIFIED',
    compositor: 'UNVERIFIED: screenshots are captured, not viewed by this driver',
    nativeInput: 'supplied Electron/CDP page and trusted pointer; OS dialogs, process launch and other targets are not supplied',
    cases: [], cleanup: [], notes: [],
  };
  let currentCase = null;
  const stamp = () => {
    fs.writeFileSync(path.join(evidence, 'application-receipt.json'), JSON.stringify(receipt, null, 2));
    if (currentCase) fs.writeFileSync(path.join(evidence, `application-${currentCase.id}-${zoom}.json`),
      JSON.stringify({ zoom, fixture, evidence, compositor: receipt.compositor, case: currentCase }, null, 2));
  };
  const capture = async (row, phase = 'final') => {
    const name = `application-${row.id}-${zoom}-${phase}.png`;
    try {
      await screenshot(name);
      const bytes = fs.statSync(path.join(evidence, name)).size;
      assert.ok(bytes > 0, `empty screenshot: ${name}`);
      (row.screenshots ||= []).push({ name, bytes, phase });
    } catch (error) {
      (row.screenshotErrors ||= []).push(error.stack);
      if (row.status === 'PASS') {
        row.status = 'UNVERIFIED';
        row.reason = `Screenshot evidence unavailable: ${error.message}`;
      }
    } finally { stamp(); }
  };
  const state = () => page(`({
    owner:window.CustomTabs?.getActiveTab()?.filePath??null,
    tabId:window.CustomTabs?.getActiveTabId()??null,
    tabs:window.CustomTabs?.getTabs().map(t=>({id:t.id,path:t.filePath,dirty:t.hasUnsavedChanges,
      scroll:t.scrollPosition,selection:t.selection??null}))??[],
    mode:typeof isEditMode==='boolean'?isEditMode:null,
    visual:!!document.querySelector('#wysiwyg-surface')?.getClientRects().length,
    advanced:!!document.querySelector('#editorPanel')?.getClientRects().length,
    heading:document.querySelector('#viewer h1')?.textContent??null,
    dirty:typeof hasUnsavedChanges==='boolean'?hasUnsavedChanges:null,
    render:typeof readingRenderCompletion==='boolean'?readingRenderCompletion:null,
    loading:!!document.querySelector('#loadingScreen.active'),
    refreshDisabled:document.querySelector('#refreshBtn')?.disabled??null,
    scroll:typeof getViewerScroller==='function'?getViewerScroller().scrollTop:null,
    zoom:typeof zoomLevel==='number'?zoomLevel:null,
    dark:document.body.classList.contains('dark-mode'),
    notification:document.querySelector('#notificationMessage')?.textContent??null,
    toast:!!document.querySelector('#fileUpdateToast.show'),
    dialog:document.querySelector('dialog[open]')?.textContent?.trim().slice(0,350)??null
  })`);
  const wait = (label, expression, timeout = 12000) => waitPage(`application ${label}`, expression, timeout);
  const reading = `!isEditMode && !readingRenderCompletion && !loadingScreen.classList.contains('active')`;
  const visual = `isEditMode && !!document.querySelector('#wysiwyg-surface')?.getClientRects().length &&
    !readingRenderCompletion && visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()`;
  const fileName = value => value.split(/[\\/]/).pop();
  const tabSelector = file => `[data-tab-id="${file}"]`;
  const tabId = async file => page(`window.CustomTabs.getTabs().find(t=>t.filePath===${q(file)} ||
    (${q(process.platform)}==='win32' && t.filePath.toLowerCase()===${q(file.toLowerCase())}))?.id??null`);
  const waitOwner = (file, heading) => wait(`owner ${fileName(file)}`, `(()=>{const t=window.CustomTabs?.getActiveTab();
    return t && (t.filePath===${q(file)} || (${q(process.platform)}==='win32' &&
      t.filePath.toLowerCase()===${q(file.toLowerCase())})) && (${heading ? `document.querySelector('#viewer h1')?.textContent===${q(heading)}` : 'true'}) &&
      !readingRenderCompletion && !loadingScreen.classList.contains('active');})()`, 24000);
  const nativeOpen = async file => {
    const id = await tabId(file);
    if (id !== null) {
      const current = await page('window.CustomTabs.getActiveTabId()');
      if (current !== id) await pointer(tabSelector(id), { scroll: false });
      await waitOwner(file);
      return;
    }
    const result = await page(`(()=>{const owner=window.CustomTabs?.getActiveTab();
      if(!owner || !currentFilePath || isEditMode) throw new Error('Native link needs an active Reading document');
      document.getElementById('application-native-open')?.remove();
      const a=document.createElement('a');a.id='application-native-open';a.textContent='QA native open';
      a.href=${q(pathToFileURL(file).href)};a.style.cssText='position:fixed;left:90px;top:75px;z-index:9999;background:white;color:black;padding:8px';
      viewer.append(a);return {href:a.getAttribute('href'),owner:owner.filePath};})()`);
    assert.equal(result.href, pathToFileURL(file).href);
    await pointer('#application-native-open', { scroll: false });
    await waitOwner(file);
    await page(`document.getElementById('application-native-open')?.remove()`);
  };
  const exit = async () => {
    for (let i = 0; i < 3; i++) {
      if (!await page('isEditMode')) return;
      const wasVisual = await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length');
      if (wasVisual) {
        if (!await page('!!document.querySelector("#wysiwyg-surface [data-action=done]")')) throw new Error('Visual Done unavailable');
        await pointer(action('done'), { scroll: false });
      } else await pointer('#exitEditBtn', { scroll: false });
      await wait('editor exit transition', `!isEditMode || !!document.querySelector('#appMessageDialog[open]') ||
        (${!wasVisual} && !!document.querySelector('#wysiwyg-surface')?.getClientRects().length)`);
      if (await page('!!document.querySelector("#appMessageDialog[open]")')) {
        await frame();
        await pointer('#appMessageDialog [data-dialog-choice=proceed]', { scroll: false });
        await frame();
        await wait('editor discard', '!isEditMode');
      }
    }
    if (await page('isEditMode')) throw new Error('Editor did not exit');
    await wait('Reading exit', reading);
  };
  const close = async file => {
    const id = await tabId(file);
    if (id === null) return;
    if (await page(`window.CustomTabs.getActiveTabId()===${id} && isEditMode`)) await exit();
    await pointer(`${tabSelector(id)} .tab-close`, { scroll: false });
    if (await page('!!document.querySelector("#appMessageDialog[open]")')) {
      await pointer('#appMessageDialog [data-dialog-choice=proceed]', { scroll: false });
    }
    await wait(`close ${fileName(file)}`, `!window.CustomTabs.getTabs().some(t=>t.id===${id})`);
  };
  const selectTab = async file => {
    const id = await tabId(file);
    assert.notEqual(id, null, `Missing tab ${file}`);
    if (await page('window.CustomTabs.getActiveTabId()') !== id) await pointer(tabSelector(id), { scroll: false });
    await waitOwner(file);
  };
  const copyFixture = name => {
    const dir = path.join(root, name);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, path.basename(fixture));
    for (const name of [path.basename(fixture), ...Object.keys(assets)]) {
      const source = path.join(path.dirname(fixture), name);
      fs.copyFileSync(source, path.join(dir, name));
      const copied = fileInfo(path.join(dir, name)), original = fileInfo(source);
      assert.equal(copied.bytes, original.bytes, `bad copy bytes ${name}`);
      assert.equal(copied.hash, original.hash, `bad copy hash ${name}`);
    }
    assert.equal(fs.statSync(file).size, 526366);
    assert.equal(digest(fs.readFileSync(file)), fixtureHash);
    return file;
  };
  const createSidecar = (name, content) => {
    const file = path.join(root, name);
    fs.writeFileSync(file, content);
    assert.deepEqual(fs.readFileSync(file), Buffer.from(content));
    return file;
  };
  const setAdvanced = async () => {
    if (!await page('isEditMode')) await pointer('#openEditorBtn', { scroll: false });
    if (await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length')) {
      await pointer(action('advanced'), { scroll: false });
    }
    else if (await page('!!window.markaloo?.wysiwygPocEnabled && !!visualSurface')) {
      await wait('Visual before Advanced', 'isEditMode && (!!editorPanel.getClientRects().length || !!document.querySelector("#wysiwyg-surface")?.getClientRects().length)');
      if (await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length')) await pointer(action('advanced'), { scroll: false });
    }
    await wait('Advanced textarea', 'isEditMode && !!editorPanel.getClientRects().length && document.activeElement===markdownEditor');
  };
  const rawEdit = async (oldText, newText) => {
    await setAdvanced();
    const source = await exact();
    const at = occurrence(source, oldText);
    await page(`markdownEditor.setSelectionRange(${at},${at + oldText.length});markdownEditor.focus()`);
    await win.webContents.insertText(newText);
    await wait('Advanced exact edit', `window.CustomTabs.snapshotExactEditorContent()===${q(replace(source, oldText, newText))}`);
    assert.equal(await exact(), replace(source, oldText, newText));
  };
  const visualEdit = async (oldText, newText) => {
    if (!await page('isEditMode')) await pointer('#openEditorBtn', { scroll: false });
    if (!await page('!!document.querySelector("#wysiwyg-surface")?.getClientRects().length')) {
      if (await page('!!editorPanel.getClientRects().length')) await pointer('#exitEditBtn', { scroll: false });
      await wait('Visual edit owner', visual);
    }
    await wait('Visual ready', visual);
    const source = await exact(), at = occurrence(source, oldText);
    assert.ok(at >= 0);
    const line = source.slice(source.lastIndexOf('\n', at - 1) + 1, source.indexOf('\n', at));
    const offset = at - (source.lastIndexOf('\n', at - 1) + 1);
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith(${q(line.slice(0, 32))})))`;
    await page(`(()=>{const h=${host};if(!h)throw new Error('Missing Visual paragraph');
      h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      const t=document.createTreeWalker(h,NodeFilter.SHOW_TEXT).nextNode();
      if(!t || t.data.slice(${offset},${offset + oldText.length})!==${q(oldText)})throw new Error('Visual occurrence mismatch');
      getSelection().setBaseAndExtent(t,${offset},t,${offset + oldText.length});
      if(getSelection().toString()!==${q(oldText)})throw new Error('Visual target not selected');})()`);
    await frame();
    await win.webContents.insertText(newText);
    const expected = replace(source, oldText, newText);
    await wait('Visual exact edit', `window.CustomTabs.snapshotExactEditorContent()===${q(expected)} && (${visual})`, 24000);
    assert.equal(await exact(), expected);
    return expected;
  };
  const choose = async label => {
    await wait(`dialog ${label}`, `(()=>{const d=document.querySelector('#appMessageDialog[open]');
      return d && [...d.querySelectorAll('button')].some(b=>b.textContent.trim()===${q(label)});})()`);
    await page(`(()=>{const d=document.querySelector('#appMessageDialog[open]'), b=[...d.querySelectorAll('button')]
      .find(b=>b.textContent.trim()===${q(label)});b.id='application-dialog-choice';})()`);
    await pointer('#application-dialog-choice', { scroll: false });
  };
  const noticeBefore = () => page(`window.applicationNoticeBefore=document.querySelector('#notificationMessage')?.textContent??''`);
  const notify = async (text) => wait(`notification ${text}`, `document.querySelector('#notificationMessage')?.textContent.includes(${q(text)}) &&
    document.querySelector('#notificationMessage')?.textContent!==window.applicationNoticeBefore`);
  const refresh = async () => {
    const before = await page('getLatestReloadRequestSequence(currentFilePath)');
    // The installed CDP shim's key table omits R; lowercase preserves e.key for the product shortcut.
    await shortcut('r', ['ctrl']);
    await wait('refresh dispatch', `getLatestReloadRequestSequence(currentFilePath)>${before}`);
    await wait('refresh settled', '!!document.querySelector("#reloadDocumentDialog[open]") || !readingRenderCompletion');
  };
  const check = async (id, operation, expected) => {
    const row = { id, zoom, expected, status: 'UNVERIFIED', action: expected, occurrence: null };
    receipt.cases.push(row);
    currentCase = row;
    stamp();
    try {
      row.before = await state();
      const value = await operation(row);
      if (value?.status === 'UNVERIFIED') {
        row.status = 'UNVERIFIED'; row.reason = value.reason;
      } else if (value?.status === 'BLOCKED') {
        row.status = 'BLOCKED / UNVERIFIED'; row.reason = value.reason;
      } else {
        row.status = 'PASS';
      }
    } catch (error) {
      row.status = 'FAIL'; row.error = error.stack; row.reason = error.message;
      console.log(`APPLICATION FAIL ${id}: ${error.message}`);
    } finally {
      try { row.after = await state(); } catch (error) { row.stateError = error.stack; }
      await capture(row, row.status === 'FAIL' ? 'failure' : 'final');
      stamp();
    }
    return row;
  };
  const unverified = reason => ({ status: 'UNVERIFIED', reason });
  const blocked = reason => ({ status: 'BLOCKED', reason });
  const captureBeforeAfter = async (row, file, draft) => {
    row.disk = fileInfo(file);
    if (draft !== undefined) row.draft = sourceInfo(draft);
  };
  const assertFixture = () => {
    const actual = fileInfo(fixture);
    assert.equal(actual.bytes, 526366); assert.equal(actual.hash, fixtureHash);
    for (const [name, [bytes, hash]] of Object.entries(assets)) {
      const target = path.join(path.dirname(fixture), name), info = fileInfo(target);
      assert.equal(info.bytes, bytes, name); assert.equal(info.hash, hash, name);
    }
  };
  const closeDisposable = async file => {
    try {
      if (await tabId(file) !== null) {
        if (await page('!!document.querySelector("#appMessageDialog[open]")')) {
          await page(`document.querySelector('#appMessageDialog [data-dialog-choice=cancel],#appMessageDialog [data-dialog-choice=close]')?.click()`);
        }
        await close(file);
      }
    } catch (error) {
      receipt.cleanup.push({ file, error: error.stack });
    }
  };

  await check('S1-current', async row => {
    assertFixture();
    await open(fixture, title);
    if (await page('isEditMode')) await exit();
    await waitOwner(fixture, title);
    await wait('canonical Reading', reading);
    assert.equal(await page('window.CustomTabs.getTabs().filter(t=>t.filePath===currentFilePath).length'), 1);
    assert.equal(await page('document.querySelector("#tabs .tab.active .tab-title")?.textContent'), fileName(fixture));
    assert.equal(await page('!document.querySelector("#viewer .welcome")'), true);
    await page(`zoomLevel=${zoom};updateZoom()`);
    await frame();
    const scale = await page(`({zoom:zoomLevel,css:getComputedStyle(viewer).zoom,dpr:devicePixelRatio,
      width:innerWidth,height:innerHeight,screen:[screen.width,screen.height]})`);
    assert.equal(scale.zoom, zoom); assert.equal(scale.css, String(zoom / 100));
    row.scale = scale; row.disk = fileInfo(fixture);
  }, 'exact canonical fixture and single labeled Reading tab at the selected application zoom');

  const a = createSidecar('application-a.md', sidecar('Application A'));
  const b = createSidecar('application-b.md', sidecar('Application B'));
  await check('S2-tabs-scroll', async row => {
    await nativeOpen(a); await waitOwner(a, 'Application A');
    await nativeOpen(b); await waitOwner(b, 'Application B');
    await nativeOpen(fixture); await waitOwner(fixture, title);
    for (const [file, heading] of [[a, 'Application A'], [b, 'Application B']]) {
      await selectTab(file); await waitOwner(file, heading);
      await page(`getViewerScroller().scrollTop=650`);
      await frame();
      const position = await page('getViewerScroller().scrollTop');
      assert.ok(position > 100, `sidecar must overflow: ${file}`);
      await selectTab(fixture); await waitOwner(fixture, title);
      await selectTab(file); await waitOwner(file, heading);
      await wait('restored sidecar scroll', 'getViewerScroller().scrollTop>100');
      const restored = await page('getViewerScroller().scrollTop');
      assert.ok(Math.abs(restored - position) <= 3, `${position} vs ${restored}`);
      (row.positions ||= []).push({ file, position, restored });
    }
    await close(b);
    await nativeOpen(b); await waitOwner(b, 'Application B');
    assert.equal(await tabId(a) !== null, true);
    assert.equal(await tabId(fixture) !== null, true);
    row.action = 'native trusted link, tab click, close and reopen';
  }, 'separate sidecars switch independently, retain scroll and reopen without losing the canonical tab');

  await check('S2-background-dirty-refresh', async row => {
    await selectTab(a); await waitOwner(a, 'Application A');
    await exit();
    await rawEdit('Paragraph 001 for Application A.', 'Paragraph 001 for Application A QA-S2.');
    const draft = await exact();
    assert.equal(await page('hasUnsavedChanges'), true);
    await selectTab(b); await waitOwner(b, 'Application B');
    await exit();
    assert.equal(await page('hasUnsavedChanges'), false);
    await refresh();
    await wait('active clean refresh', `(${reading}) && currentFilePath===${q(b)}`);
    await selectTab(a); await waitOwner(a, 'Application A');
    await wait('draft tab restored', 'isEditMode && hasUnsavedChanges');
    assert.equal(await exact(), draft);
    assert.equal(fs.readFileSync(a, 'utf8'), sidecar('Application A'));
    const beforeReload = await page('getLatestReloadRequestSequence(currentFilePath)');
    await shortcut('r', ['ctrl']);
    await frame();
    assert.equal(await page('isEditMode'), true);
    assert.equal(await exact(), draft);
    assert.equal(await page('refreshBtn.disabled'), true);
    assert.equal(await page('getLatestReloadRequestSequence(currentFilePath)'), beforeReload);
    row.draft = sourceInfo(draft); row.disk = fileInfo(a);
    await exit();
    assert.equal(await page('window.CustomTabs.getActiveTab().content'), sidecar('Application A'));
  }, 'refreshing the active clean Reader never reverts a dirty background tab; dirty editor reload is disabled');

  await check('S2-external-inactive', async row => {
    await selectTab(b); await exit();
    const disk = fs.readFileSync(b, 'utf8');
    fs.writeFileSync(a, replace(sidecar('Application A'), 'Paragraph 001 for Application A.', 'Paragraph 001 for Application A external QA.'));
    await selectTab(fixture); await waitOwner(fixture, title); await exit();
    await selectTab(a); await waitOwner(a, 'Application A');
    await wait('inactive tab adopted disk', `viewer.textContent.includes('Application A external QA')`);
    assert.equal(await page('!!document.querySelector("#fileUpdateToast.show")'), false);
    assert.equal(await page('window.CustomTabs.getActiveTab().content'), fs.readFileSync(a, 'utf8'));
    assert.equal(fs.readFileSync(b, 'utf8'), disk);
    row.disk = fileInfo(a);
  }, 'a clean inactive tab silently adopts external disk on activation without affecting another tab');

  await check('S2-external-active-dismiss-reload', async row => {
    await selectTab(b); await exit();
    const base = fs.readFileSync(b, 'utf8');
    const changed = replace(base, 'Paragraph 002 for Application B.', 'Paragraph 002 for Application B external QA.');
    fs.writeFileSync(b, changed);
    await wait('active external toast', '!!document.querySelector("#fileUpdateToast.show")');
    await capture(row, 'dismiss-before');
    await pointer('#dismissFileUpdateBtn', { scroll: false });
    await wait('external Dismiss', '!document.querySelector("#fileUpdateToast.show")');
    assert.equal(await page('viewer.textContent.includes("Paragraph 002 for Application B external QA.")'), false);
    assert.equal(await page('window.CustomTabs.getActiveTab().content'), base);
    await new Promise(resolve => setTimeout(resolve, 650));
    fs.writeFileSync(b, replace(changed, 'Paragraph 003 for Application B.', 'Paragraph 003 for Application B external QA.'));
    await wait('second active external toast', '!!document.querySelector("#fileUpdateToast.show")');
    await capture(row, 'reload-before');
    await pointer('#reloadFileBtn', { scroll: false });
    await wait('external Reload', `viewer.textContent.includes('Paragraph 003 for Application B external QA.') &&
      !document.querySelector('#fileUpdateToast.show')`);
    assert.equal(await page('window.CustomTabs.getActiveTab().content'), fs.readFileSync(b, 'utf8'));
    row.disk = fileInfo(b);
  }, 'active clean external edits prompt separately; Dismiss preserves the old copy and Reload adopts exact disk');

  await check('S2-restart', async () => unverified('A real close/relaunch and restored tab/session verification need an external process owner; the supplied interface only controls the current page.'),
    'close/relaunch restores open tabs and their active owner');

  const conflict = async (name, external, actionName, changedAgain = false) => {
    const file = copyFixture(name);
    const base = fs.readFileSync(file, 'utf8');
    const draftText = `QA${name.replace(/[^a-z]/gi, '').toUpperCase()}`;
    const edit = 'Passage 054, checkpoint 01';
    let row;
    const caseResult = await check(name, async item => {
      row = item;
      await nativeOpen(file); await waitOwner(file, title); await exit();
      const draft = await visualEdit(edit, draftText);
      assert.equal(digest(fs.readFileSync(file)), fixtureHash);
      row.action = 'Visual native text replacement; external disk write; native Ctrl+S';
      row.occurrence = edit; row.original = fileInfo(file); row.draft = sourceInfo(draft);
      fs.writeFileSync(file, external(base));
      row.external = fileInfo(file);
      await shortcut('S', ['ctrl']);
      await wait('Save conflict', `(()=>{const d=document.querySelector('#appMessageDialog[open]');
        return d && d.querySelector('#appMessageTitle')?.textContent==='Review file conflict';})()`);
      await capture(row, 'conflict');
      if (changedAgain) {
        fs.writeFileSync(file, replace(fs.readFileSync(file, 'utf8'), 'Passage 054 external disk replacement with different length',
          'Passage 054 changed again during review'));
        row.changedAgain = fileInfo(file);
        await capture(row, 'changed-again');
      }
      if (actionName === 'merge') {
        await choose('Copy or merge');
        await wait('merge choice', `(()=>{const d=document.querySelector('#appMessageDialog[open]');
          return d && [...d.querySelectorAll('button')].some(b=>b.textContent.trim()==='Merge into editor');})()`);
        await choose('Merge into editor');
        await wait('merged exact draft', `window.CustomTabs.snapshotExactEditorContent()===${q(replace(external(base), edit, draftText))}`);
        assert.equal(await exact(), replace(external(base), edit, draftText));
        assert.equal(fs.readFileSync(file, 'utf8'), external(base));
        assert.equal(await page('hasUnsavedChanges'), true);
      } else if (actionName === 'cancel') {
        await choose('Cancel');
        await wait('Cancel kept exact draft', `window.CustomTabs.snapshotExactEditorContent()===${q(draft)} && !document.querySelector('#appMessageDialog[open]')`);
        assert.equal(await exact(), draft);
        assert.equal(fs.readFileSync(file, 'utf8'), external(base));
      } else if (actionName === 'disk') {
        await choose('Use disk version');
        await wait('Use disk exact', `window.CustomTabs.snapshotExactEditorContent()===${q(external(base))} && !document.querySelector('#appMessageDialog[open]')`);
        assert.equal(await exact(), external(base));
        assert.equal(fs.readFileSync(file, 'utf8'), external(base));
        assert.equal(await page('hasUnsavedChanges'), false);
      } else if (actionName === 'overwrite') {
        await choose('Overwrite disk with editor version');
        if (changedAgain) {
          await wait('changed-again refused', `(()=>{const d=document.querySelector('#appMessageDialog[open]');
            return d && /changed again|conflict/i.test(d.textContent);})()`);
          assert.equal(await exact(), draft);
          assert.equal(fs.readFileSync(file, 'utf8').includes('changed again during review'), true);
          assert.equal(fs.readFileSync(file, 'utf8').includes(draftText), false);
          row.refusal = await page(`document.querySelector('#appMessageDialog[open]')?.textContent`);
          await page(`document.querySelector('#appMessageDialog [data-dialog-choice=close]')?.click()`);
        } else {
          await wait('Overwrite exact disk', `!document.querySelector('#appMessageDialog[open]') && !hasUnsavedChanges`);
          assert.equal(fs.readFileSync(file, 'utf8'), draft);
          assert.equal(await exact(), draft);
        }
      }
      await captureBeforeAfter(row, file, await exact());
    }, 'conflict handling must preserve exact draft/disk, refuse a changed-again overwrite, and never mutate the canonical original');
    if (caseResult.status === 'FAIL') {
      await page(`if(document.querySelector('#appMessageDialog[open]')) document.querySelector('#appMessageDialog [data-dialog-choice=cancel]')?.click()`).catch(() => {});
    }
    await closeDisposable(file);
    assertFixture();
  };
  const overlap = base => replace(base, 'Passage 054, checkpoint 01', 'Passage 054 external disk replacement with different length');
  const separate = base => replace(base, 'Passage 055, checkpoint 01', 'Passage 055 external disk replacement at separate line');
  await conflict('S3-cancel', overlap, 'cancel');
  await conflict('S3-disk', overlap, 'disk');
  await conflict('S3-overwrite', overlap, 'overwrite');
  await conflict('S3-merge', separate, 'merge');
  await conflict('S3-changed-again', overlap, 'overwrite', true);

  await check('S3-deletion', async row => {
    const file = copyFixture('S3-deletion');
    await nativeOpen(file); await waitOwner(file, title); await exit();
    const draft = await visualEdit('Passage 054, checkpoint 01', 'QADELETION');
    fs.unlinkSync(file);
    row.deleted = fileInfo(file);
    await shortcut('S', ['ctrl']);
    await wait('deletion Save refusal', `(()=>{const d=document.querySelector('#appMessageDialog[open]');
      return (d && /file|delet|missing|save/i.test(d.textContent)) ||
        (document.querySelector('#notificationToast.show') && /delet|missing|save|file/i.test(document.querySelector('#notificationMessage').textContent));})()`);
    assert.equal(fs.existsSync(file), false);
    assert.equal(await exact(), draft);
    const dialog = await page(`document.querySelector('#appMessageDialog[open]')?.textContent??null`);
    row.refusal = dialog || await page(`document.querySelector('#notificationMessage')?.textContent`);
    if (dialog) await page(`document.querySelector('#appMessageDialog [data-dialog-choice=close],#appMessageDialog [data-dialog-choice=cancel]')?.click()`);
    fs.copyFileSync(fixture, file);
    assert.equal(digest(fs.readFileSync(file)), fixtureHash);
    assert.equal(await exact(), draft);
    row.restored = fileInfo(file);
    await closeDisposable(file);
  }, 'missing disk is not recreated by Save; the exact draft survives and restoring access is explicit');

  await check('S3-missing-path', async row => {
    await selectTab(fixture); await exit();
    const missing = path.join(root, 'application-missing.md');
    assert.equal(fs.existsSync(missing), false);
    await page(`(()=>{document.getElementById('application-missing-link')?.remove();const a=document.createElement('a');
      a.id='application-missing-link';a.href=${q(pathToFileURL(missing).href)};a.textContent='QA missing file';
      a.style.cssText='position:fixed;left:90px;top:75px;z-index:9999;background:white;color:black;padding:8px';viewer.append(a);})()`);
    await pointer('#application-missing-link', { scroll: false });
    await wait('missing path notification', `document.querySelector('#notificationMessage')?.textContent.includes('application-missing.md')`);
    assert.equal(await page('currentFilePath'), fixture);
    assert.equal(fs.existsSync(missing), false);
    row.missing = missing; row.message = await page(`document.querySelector('#notificationMessage')?.textContent`);
    await page(`document.getElementById('application-missing-link')?.remove()`);
  }, 'invalid/missing native path explicitly refuses without replacing the current document');

  const mermaid = createSidecar('application-broken-mermaid.md', '# QA Mermaid\n\n```mermaid\nflowchart TD\n A -->\n```\n\n## Later\n\n```mermaid\nflowchart LR\n  QA --> Valid\n```\n');
  await check('S3-broken-mermaid', async row => {
    await nativeOpen(mermaid); await waitOwner(mermaid, 'QA Mermaid'); await exit();
    await wait('later valid Mermaid', `(()=>{const later=[...viewer.querySelectorAll('.mermaid')].find(n=>
      n.dataset.mermaidSrc?.includes('QA --> Valid'));return !!later?.querySelector('svg') &&
      later.querySelector('svg')?.getAttribute('aria-roledescription')!=='error' &&
      !![...viewer.querySelectorAll('h2')].find(h=>h.textContent==='Later');})()`, 24000);
    assert.equal(await page(`(()=>{const bad=[...viewer.querySelectorAll('.mermaid')].find(n=>n.dataset.mermaidSrc?.includes('A -->'));
      return !!bad && (!bad.querySelector('svg') || bad.querySelector('svg')?.getAttribute('aria-roledescription')==='error');})()`), true);
    assert.equal(fs.readFileSync(mermaid, 'utf8').includes('A -->'), true);
    row.disk = fileInfo(mermaid);
    await closeDisposable(mermaid);
  }, 'broken Mermaid must not prevent the later valid diagram or neighboring Markdown');

  const rawValid = createSidecar('application-raw-valid.md', '# QA Raw\n\nBefore raw.\n\n@@@html \n<div>QA raw frame</div>\n@@@\n\nAfter raw.\n');
  await check('S3-raw-valid', async row => {
    await nativeOpen(rawValid); await waitOwner(rawValid, 'QA Raw'); await exit();
    await wait('raw frame', `(()=>{const f=viewer.querySelector('iframe.raw-html-block');return f &&
      f.getAttribute('sandbox')==='allow-scripts' && f.srcdoc?.includes('QA raw frame');})()`);
    assert.equal(await page(`viewer.querySelector('iframe.raw-html-block').srcdoc.includes('<div>QA raw frame</div>')`), true);
    assert.equal(await page(`viewer.textContent.includes('After raw.')`), true);
    row.disk = fileInfo(rawValid);
    await closeDisposable(rawValid);
  }, 'trailing-space raw HTML fence renders in its sandboxed frame without mangling neighboring prose');

  const rawBroken = createSidecar('application-raw-broken.md', '# QA Repair\n\nBefore raw.\n\n@@@html \n<div>QA raw frame</div>\n\nAfter raw.\n');
  await check('S3-raw-repair', async row => {
    await nativeOpen(rawBroken); await waitOwner(rawBroken, 'QA Repair'); await exit();
    assert.equal(await page(`viewer.textContent.includes('Before raw.') && viewer.textContent.includes('After raw.')`), true);
    assert.equal(fs.readFileSync(rawBroken, 'utf8').includes('@@@html '), true);
    await setAdvanced();
    const source = await exact(), needle = '<div>QA raw frame</div>';
    const at = occurrence(source, needle) + needle.length;
    await page(`markdownEditor.setSelectionRange(${at},${at});markdownEditor.focus()`);
    await win.webContents.insertText('\n@@@');
    await wait('raw repaired exact', `window.CustomTabs.snapshotExactEditorContent().includes('<div>QA raw frame</div>\\n@@@')`);
    await wait('raw repaired preview', `!!viewer.querySelector('iframe.raw-html-block') && viewer.querySelector('iframe.raw-html-block').srcdoc?.includes('QA raw frame')`);
    assert.equal(await page(`viewer.textContent.includes('After raw.')`), true);
    row.draft = sourceInfo(await exact()); row.disk = fileInfo(rawBroken);
    await shortcut('Z', ['ctrl']);
    await wait('raw repair Undo', `window.CustomTabs.snapshotExactEditorContent()===${q(source)}`);
    await exit(); await closeDisposable(rawBroken);
  }, 'unclosed raw HTML retains source and neighboring Markdown; Advanced repair recovers the sandboxed frame');

  const links = createSidecar('application-links.md', '# QA Links\n\n' +
    '[QA executable](application-safe.exe)\n\n<a href="\\\\127.0.0.1\\markaloo-qa-no-share\\blocked.md">QA UNC</a>\n\n' +
    '[QA file host](file://127.0.0.1/markaloo-qa-no-share/blocked.md)\n\n' +
    '[QA unsafe](javascript:alert%281%29)\n\n[QA safe external](https://example.invalid/qa)\n\n' +
    '[QA local permitted](application-safe.txt)\n');
  const executable = createSidecar('application-safe.exe', 'QA inert fixture; not a valid executable.\n');
  const permitted = createSidecar('application-safe.txt', 'QA permitted local text fixture.\n');
  await check('S14-link-policy', async row => {
    await nativeOpen(links); await waitOwner(links, 'QA Links'); await exit();
    row.links = await page(`[...viewer.querySelectorAll('a')].map(a=>({text:a.textContent,href:a.getAttribute('href')}))`);
    assert.equal(await page(`(()=>{const a=[...viewer.querySelectorAll('a')].find(a=>a.textContent==='QA executable');
      return a?.getAttribute('href')==='application-safe.exe';})()`), true);
    await noticeBefore();
    await pointer('#viewer a[href="application-safe.exe"]', { scroll: true });
    await notify('Executable links are blocked');
    assert.equal(await page('currentFilePath'), links);
    assert.equal(fs.readFileSync(executable, 'utf8'), 'QA inert fixture; not a valid executable.\n');
    await page(`(()=>{const a=[...viewer.querySelectorAll('a')].find(a=>a.textContent==='QA UNC');
      if(!a?.getAttribute('href')?.startsWith(String.fromCharCode(92,92)))throw new Error('Sanitized UNC fixture missing');
      a.id='application-unc';})()`);
    await noticeBefore();
    await pointer('#application-unc', { scroll: true });
    await notify('Network');
    assert.equal(await page('currentFilePath'), links);
    const fileHost = await page(`(()=>{const a=[...viewer.querySelectorAll('a')].find(a=>a.textContent==='QA file host');
      if(a?.getAttribute('href'))a.id='application-file-host';return !!a?.getAttribute('href');})()`);
    if (fileHost) {
      await noticeBefore();
      await pointer('#application-file-host', { scroll: true });
      await notify('blocked');
      assert.equal(await page('currentFilePath'), links);
    }
    assert.equal(await page(`(()=>{const a=[...viewer.querySelectorAll('a')].find(a=>a.textContent==='QA unsafe');
      return !!a && !a.getAttribute('href');})()`), true);
    await page(`(()=>{const a=[...viewer.querySelectorAll('a')].find(a=>a.textContent==='QA unsafe');
      a.setAttribute('href','javascript:void(0)');a.id='application-unsafe-test';})()`);
    await noticeBefore();
    await pointer('#application-unsafe-test', { scroll: true });
    await notify('blocked');
    assert.equal(await page('currentFilePath'), links);
    assert.equal(await page(`(()=>{const a=[...viewer.querySelectorAll('a')].find(a=>a.textContent==='QA safe external');
      return a?.getAttribute('href')==='https://example.invalid/qa';})()`), true);
    assert.equal(fs.existsSync(permitted), true);
    row.action = 'trusted native pointer to inert executable, loopback UNC and synthetic unsafe-protocol control; no safe OS launch';
    row.disk = fileInfo(links);
  }, 'executable/UNC/unsafe protocols never launch or navigate; safe external and permitted OS opening remain separately unverified');

  await check('S14-safe-external', async () => unverified('A safe external link would launch the OS browser; the supplied interface cannot own/close it. No real network/unsafe page was opened.'),
    'safe external link policy and actual OS handoff');
  await check('S14-permitted-local', async () => unverified('A permitted local non-executable file opens through shell.openPath; the supplied interface cannot observe or dismiss the external OS application. The harmless .txt sidecar was not opened.'),
    'permitted local file follows approval and opens only its exact target');

  await check('S14-table-popup', async row => {
    await selectTab(fixture); await exit(); await waitOwner(fixture, title);
    const table = await page(`(()=>{const t=viewer.querySelectorAll('table')[1], b=t.closest('.table-container')?.querySelector('.table-maximize-btn');
      return {columns:t.querySelectorAll('th').length,rows:t.querySelectorAll('tbody tr').length,
        button:!!b,disabled:b?.disabled??null,label:b?.title??null,data:extractTableData(t)};})()`);
    assert.equal(table.button, true); assert.equal(table.disabled, false);
    assert.equal(table.columns, 3); assert.equal(table.rows, 3);
    assert.equal(table.data.data[0].col0, 'Duplicate row 001, field 01, review state pending');
    row.table = table;
    return unverified('The native table popup is a separate Main-owned BrowserWindow. The supplied page targets only the main page; sort/filter/pagination and CSV/JSON cannot be observed or exercised without a popup target.');
  }, 'interactive table sort/filter/page and CSV/JSON preserve values');

  await check('S14-pdf', async row => {
    await selectTab(fixture); await exit();
    const source = fileInfo(fixture);
    for (const mode of ['dark', 'light']) {
      if (!await page('mainMenu.classList.contains("visible")')) await pointer('#menuBtn', { scroll: false });
      if (!await page('viewMenu.classList.contains("visible")')) await pointer('#viewBtn', { scroll: false });
      const point = await page(`(()=>{const r=document.querySelector('#customThemeMenuItem').getBoundingClientRect();
        return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
      await win.webContents.sendInputEvent({ type: 'mouseMoved', ...point });
      await wait('PDF theme menu', 'customThemeMenuItem.classList.contains("theme-open")');
      await pointer(`#customThemeSubmenu [data-mode="${mode}"]`, { scroll: false });
      await wait(`PDF ${mode} theme`, `document.body.classList.contains('dark-mode')===${mode === 'dark'}`);
      if (!await page('mainMenu.classList.contains("visible")')) await pointer('#menuBtn', { scroll: false });
      if (!await page('fileMenu.classList.contains("visible")')) await pointer('#fileBtn', { scroll: false });
      assert.equal(await page(`!!document.querySelector('#exportPdf') && !document.querySelector('#exportPdf').hidden`), true);
      (row.themes ||= []).push({ mode, state: await state() });
      await capture(row, mode);
      await pointer('#menuBtn', { scroll: false });
    }
    assert.deepEqual(fileInfo(fixture), source);
    row.disk = source;
    return unverified('Export as PDF and Cancel require a Main-owned save picker; the supplied interface cannot choose/cancel it. No picker was opened, no PDF was claimed, and forced-light output was not observed.');
  }, 'dark and light PDF export force light output and leave Markdown unchanged; canceled picker writes nothing');

  const diagramFile = createSidecar('application-native.mmd', 'flowchart LR\n  QA --> Native\n');
  await check('S1-native-mermaid', async row => {
    await nativeOpen(diagramFile);
    await waitOwner(diagramFile);
    await wait('native Mermaid tab', `!!viewer.querySelector('.mermaid svg') && !isEditMode`);
    const id = await tabId(diagramFile);
    assert.notEqual(id, null);
    await selectTab(fixture); await exit();
    await nativeOpen(diagramFile);
    await waitOwner(diagramFile);
    assert.equal(await tabId(diagramFile), id);
    assert.equal(await page(`window.CustomTabs.getTabs().filter(t=>t.filePath===${q(diagramFile)}).length`), 1);
    row.disk = fileInfo(diagramFile);
    await closeDisposable(diagramFile);
  }, 'native .mmd admission in this process and reselecting the same path preserves one tab; distinct from a second process');

  await check('S1-welcome-guide', async row => {
    await selectTab(fixture); await exit();
    const extra = await page(`window.CustomTabs.getTabs().filter(t=>t.filePath!==${q(fixture)}).map(t=>t.filePath)`);
    for (const file of extra) await closeDisposable(file);
    const count = await page('window.CustomTabs.getTabs().length');
    if (count !== 1) return blocked('Other tabs were not safely closed; Welcome requires a single clean tab.');
    await close(fixture);
    await wait('Welcome after final close', `!currentFilePath && !!viewer.querySelector('.welcome') &&
      viewer.querySelector('#welcomeHelpBtn')?.textContent.includes('User Guide')`);
    assert.equal(await page(`!!viewer.querySelector('#welcomeVersion')?.textContent.match(/^v\\d/ )`), true);
    assert.equal(await page('window.CustomTabs.getTabs().length'), 0);
    await capture(row, 'welcome');
    await pointer('#welcomeHelpBtn');
    await wait('offline bundled guide', `currentFilePath?.endsWith('USER-GUIDE.md') && (${reading}) &&
      document.querySelector('#viewer h1')?.textContent==='Markaloo User Guide'`);
    assert.equal(await page('window.CustomTabs.getTabs().length'), 1);
    assert.equal(await page(`viewer.textContent.includes('without an internet connection')`), true);
    row.guide = await page('currentFilePath');
    await capture(row, 'guide');
    await nativeOpen(fixture); await waitOwner(fixture, title); await exit();
    const guide = row.guide;
    await close(guide);
    await selectTab(fixture); await waitOwner(fixture, title);
  }, 'closing the final tab shows Welcome/version; bundled User Guide opens offline and the canonical tab is restored');

  await check('S1-chooser-drag', async () => unverified('Ctrl+O Cancel needs a Main file chooser and native drag/drop needs an external file gesture; neither is supplied by the bounded page interface. No chooser or drag was faked.'),
    'Ctrl+O cancel changes nothing; native drag/drop admits an exact path');
  await check('S1-second-instance', async () => unverified('Launching a second installed process and observing handoff/window count requires an external process owner; the supplied interface controls only this process. No second instance or process restart was faked.'),
    'second instance hands a new and then existing .md/.mmd path to the same window without duplicate tabs');

  await closeDisposable(a);
  await closeDisposable(b);
  assertFixture();
  receipt.status = receipt.cases.some(row => row.status === 'FAIL') ? 'FAIL' :
    receipt.cases.some(row => row.status.includes('UNVERIFIED')) ? 'UNVERIFIED' : 'PASS';
  receipt.fixtureAfter = fileInfo(fixture);
  receipt.verifiedCases = receipt.cases.filter(row => row.status === 'PASS').length;
  receipt.unverifiedCases = receipt.cases.filter(row => row.status.includes('UNVERIFIED')).length;
  receipt.failedCases = receipt.cases.filter(row => row.status === 'FAIL').length;
  receipt.cleanupErrors = receipt.cleanup.length;
  stamp();
  return receipt.cases.filter(row => !row.status.includes('UNVERIFIED')).map(row => row.status === 'PASS');
};
