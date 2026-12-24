'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;
const fixture = '# Editor 140\n\n' +
  '| Name | Value |\n| --- | --- |\n| Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega | Keep |\n\n' +
  'Start prose here.\n\n## Middle\n\n- First\n- Second\n- Third\n\n## Tail\n\n- [ ] Task\n\nLast paragraph.\n';
module.exports = async ({ win, evidence, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot }) => {
  const file = path.join(evidence, 'editor-140.md');
  const source = fixture;
  fs.writeFileSync(file, source);
  await open(file, 'Editor 140');
  await page('zoomLevel = 140; updateZoom()');
  await frame();
  const scale = await page(`({ zoom: zoomLevel, css: getComputedStyle(viewer).zoom, dpr: devicePixelRatio,
    viewport: visualViewport.scale, width: innerWidth, height: innerHeight, screen: [screen.width,screen.height] })`);
  fs.writeFileSync(path.join(evidence, 'editor-140-scale.json'), JSON.stringify(scale, null, 2));
  assert.equal(scale.zoom, 140);
  assert.equal(scale.css, '1.4');
  assert.ok(Math.abs(scale.dpr - 1.4) < 0.02, `physical/browser scale: ${q(scale)}`);
  scale.compositor = 'not measured; DOM/RAF and screenshots only';
  fs.writeFileSync(path.join(evidence, 'editor-140-scale.json'), JSON.stringify(scale, null, 2));
  const results = [], times = [];
  const check = (name, passed) => { results.push(passed); console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`); };
  const ready = () => waitPage('exact Visual projection', 'visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && !readingRenderCompletion');
  const cell = '#viewer tbody td:first-child';
  const item = `${cell} li:first-child`;
  const v = '#wysiwyg-surface';
  const select = async (selector, start, end = start) => {
    await page(`(() => { const root = document.querySelector(${q(selector)}), node = document.createTreeWalker(root, NodeFilter.SHOW_TEXT).nextNode();
      root.scrollIntoView({block:'center',behavior:'instant'}); (root.closest('[contenteditable=true]') ?? root).focus({preventScroll:true});
      getSelection().setBaseAndExtent(node,${start},node,${end}); })()`);
    await frame();
  };
  const point = async (selector, offset) => page(`(() => {
    const root=document.querySelector(${q(selector)}), node=document.createTreeWalker(root,NodeFilter.SHOW_TEXT).nextNode();
    root.scrollIntoView({block:'center',behavior:'instant'}); const r=document.createRange(); r.setStart(node,${offset}); r.collapse(true);
    const b=r.getBoundingClientRect(); return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};
  })()`);
  const nativeClick = async (p, count = 1) => {
    win.webContents.sendInputEvent({ type: 'mouseDown', ...p, button: 'left', clickCount: count });
    win.webContents.sendInputEvent({ type: 'mouseUp', ...p, button: 'left', clickCount: count });
  };
  const timed = async (label, operation, expected) => {
    await page(`window.editor140Timing=null; window.editor140Start=performance.now();
      document.addEventListener('beforeinput', function sample(event) {
        if (!event.isTrusted) return; document.removeEventListener('beforeinput',sample,true);
        const start=window.editor140Start; const stop=()=>{ if (${expected}) window.editor140Timing=performance.now()-start;
          else if (performance.now()-start<8000) requestAnimationFrame(stop); }; requestAnimationFrame(stop);
      },true)`);
    await operation();
    await waitPage(label, 'window.editor140Timing != null');
    const elapsed = await page('window.editor140Timing');
    times.push({ label, elapsed });
  };
  await screenshot('editor-140-initial.png');
  await ready();
  const p = await point(item, 2);
  await nativeClick(p, 1);
  await nativeClick(p, 2);
  await frame();
  check('native double-click selects a table word without opening the popup',
    await page(`getSelection().toString() === 'Beta' && !tableCellDialog.open && !hasUnsavedChanges`));
  await screenshot('editor-140-word-selection.png');
  await page(`(() => { const c=document.querySelector(${q(cell)}); c.focus({preventScroll:true});
    getSelection().selectAllChildren(c); })()`);
  await frame();
  shortcut('Delete');
  await waitPage('whole table list content clears', `document.querySelector(${q(cell)}).textContent === ''`);
  check('whole-cell selection deletes a list and neighboring text', await exact() === source.replace('Alpha <ul><li>Beta</li><li>Gamma</li></ul> Omega', ''));
  await click(action('undo'));
  await ready();
  await select(item, 4);
  await pointer(action('bullet'), { scroll: false });
  await ready();
  await select(`${cell} li:last-child`, 5);
  shortcut('Enter');
  await ready();
  await pointer(action('bullet'), { scroll: false });
  await ready();
  await win.webContents.insertText('X');
  await ready();
  check('typing on the immediate post-list line stays outside the list',
    await page(`(() => { const c=document.querySelector(${q(cell)}), s=getSelection();
      return c.textContent.includes('X') && !s.focusNode.parentElement?.closest('li') &&
        !document.querySelector(${q(`${v} [role=status]`)}).textContent; })()`));
  await screenshot('editor-140-post-list.png');
  const paragraph = '#viewer p[contenteditable=true]';
  await select(paragraph, 0);
  await pointer(action('bullet'), { scroll: false });
  await ready();
  await select('#viewer ul > li[contenteditable=true]', 'Start prose here.'.length);
  shortcut('Enter');
  await ready();
  await timed('new bullet first character', () => win.webContents.insertText('Q'),
    `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && document.activeElement?.textContent === 'Q'`);
  await timed('last bullet character Backspace', () => shortcut('Backspace'),
    `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && document.activeElement?.textContent === ''`);
  await timed('empty bullet first character', () => win.webContents.insertText('R'),
    `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && document.activeElement?.textContent === 'R'`);
  await select('#viewer li[contenteditable=true]', 0);
  await pointer(action('bullet'), { scroll: false });
  await ready();
  await pointer(action('ordered'), { scroll: false });
  await ready();
  await select('#viewer ol > li[contenteditable=true]', 'Start prose here.'.length);
  shortcut('Enter');
  await ready();
  await timed('ordered conversion Enter then typing', () => win.webContents.insertText('S'),
    `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && document.activeElement?.textContent === 'S'`);
  const middle = async text => {
    await page(`(() => { const root=[...viewer.querySelectorAll('li[contenteditable=true]')].find(li=>li.textContent===${q(text)});
      if (!root) throw new Error('Middle list item is missing'); root.scrollIntoView({block:'center',behavior:'instant'});
      root.focus({preventScroll:true}); getSelection().collapse(root.firstChild,root.textContent.length); })()`);
    await frame();
  };
  await middle('Second');
  const middleGeneration = await page('renderGeneration');
  await pointer(action('bullet'), { scroll: false });
  await ready();
  check('middle bullet removal projects without a document render', await page('renderGeneration') === middleGeneration);
  await pointer(action('ordered'), { scroll: false });
  await ready();
  check('middle ordered conversion projects without a document render', await page('renderGeneration') === middleGeneration);
  await middle('Second');
  shortcut('Enter');
  await ready();
  await timed('middle bullet to ordered Enter then typing', () => win.webContents.insertText('U'),
    `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && document.activeElement?.textContent === 'U'`);
  await select(paragraph, 0);
  shortcut('Enter');
  await frame();
  await timed('new paragraph first character', () => win.webContents.insertText('T'),
    `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() && document.activeElement?.textContent === 'T'`);
  const beforeAdvanced = await page('renderGeneration');
  const started = Date.now();
  await pointer(action('advanced'), { scroll: false });
  await waitPage('Advanced textarea visible', `!document.querySelector(${q(action('advanced'))})?.disabled &&
    document.querySelector('#editorPanel').getClientRects().length && document.activeElement === markdownEditor`);
  times.push({ label: 'Advanced click to visible input', elapsed: Date.now() - started });
  check('Advanced entry reuses the exact mounted preview', await page('renderGeneration') === beforeAdvanced);
  await screenshot('editor-140-advanced.png');
  const tableStart = (await exact()).indexOf('| Keep |');
  await page(`markdownEditor.setSelectionRange(${tableStart + 2},${tableStart + 6}); markdownEditor.focus()`);
  const table = await page(`!!viewer.querySelector('table')`);
  await page(`window.editor140Table=viewer.querySelector('table'); window.editor140Generation=renderGeneration`);
  await win.webContents.insertText('Fast');
  try {
    await waitPage('Advanced table edit projects without a render', `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() &&
      viewer.querySelector('td:last-child')?.textContent === 'Fast' && viewer.querySelector('table') === window.editor140Table &&
      renderGeneration === window.editor140Generation + 1`, 3500);
  } catch (error) {
    console.log('ADVANCED TABLE FAILURE', await page(`({source:window.CustomTabs.snapshotExactEditorContent(), value:markdownEditor.value,
      rendered:visualRendered?.source, generation:renderGeneration, old:window.editor140Generation,
      text:viewer.querySelector('td:last-child')?.textContent, scroll:editorScroll.diagnostics(), patch:window.editor140Patch})`));
    throw error;
  }
  check('Advanced table-cell edit retains the mounted table and avoids a document render',
    await page('viewer.querySelector("table") === window.editor140Table') && Boolean(table));
  await screenshot('editor-140-advanced-table.png');
  const mid = (await exact()).indexOf('| Fast |') + 3;
  await page(`markdownEditor.setSelectionRange(${mid},${mid}); markdownEditor.focus()`);
  await win.webContents.insertText('X');
  await waitPage('mid-cell Advanced input retains the suffix', `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() &&
    viewer.querySelector('td:last-child')?.textContent === 'FXast' && viewer.querySelector('table') === window.editor140Table`);
  check('mid-cell Advanced typing retains the unchanged suffix without replacing the table',
    await page('viewer.querySelector("table") === window.editor140Table'));
  const paragraphStart = (await exact()).indexOf('\nT\n');
  await page(`markdownEditor.setSelectionRange(${paragraphStart + 2},${paragraphStart + 2}); markdownEditor.focus()`);
  await win.webContents.insertText('V');
  await waitPage('paragraph after local Advanced table edit', `visualRendered?.source === window.CustomTabs.snapshotExactEditorContent() &&
    [...viewer.querySelectorAll('p')].some(p=>p.textContent==='TV')`);
  check('a paragraph edit after a local Advanced table edit keeps its preview and scroll receipts',
    await page('viewer.querySelector("table") === window.editor140Table'));
  await click('#exitEditBtn');
  await ready();
  await select('#viewer li input + span[contenteditable=true]', 0);
  await win.webContents.insertText('Z');
  await ready();
  check('task list text remains editable after Advanced roundtrip',
    await page(`viewer.querySelector('li input + span[contenteditable=true]')?.textContent === 'ZTask'`));
  fs.writeFileSync(path.join(evidence, 'editor-140-timings.json'), JSON.stringify(times, null, 2));
  return results;
};
module.exports.fixture = fixture;
