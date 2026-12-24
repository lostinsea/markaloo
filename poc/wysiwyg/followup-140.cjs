'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const q = JSON.stringify;
module.exports = async ({ win, evidence, action, open, page, frame, waitPage, pointer, drag, click, shortcut, exact, screenshot, fixture }) => {
  assert.ok(fixture && path.isAbsolute(fixture));
  const hash = data => crypto.createHash('sha256').update(data).digest('hex');
  const original = fs.readFileSync(process.env.MARKALOO_VISUAL_MANUAL_STRESS || fixture);
  assert.equal(original.length, 526366);
  assert.equal(hash(original), 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const results = [], receipt = { cases: [], zoom: process.env.MARKALOO_FOLLOWUP_ZOOM || '140' };
  const names = ['N2 ordinary empty Bullet and ordered', 'N5 empty main and popup list', 'N2 mapped empty tail',
    'N3 mixed mapped selection', 'N1 Advanced list and N6 generic code history', 'N1 Advanced image and Mermaid locality',
    'N1 Advanced plain boundaries', 'H2 rapid generic history and keyboard', 'N4 post-selection global stall on user-modified state'];
  const selected = process.env.MARKALOO_FOLLOWUP_CASES?.split(',');
  if (process.env.MARKALOO_INSTALLED_FOLLOWUP) {
    assert.equal(selected?.length, 1, 'Installed cases require one fresh fixture and app session per invocation');
    assert.equal(names.filter(name => name.includes(selected[0])).length, 1, 'Installed case selector must identify exactly one fixture');
  }
  const save = () => fs.writeFileSync(path.join(evidence, 'followup-receipt.json'), JSON.stringify(receipt, null, 2));
  const ready = () => waitPage('settled', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion');
  const check = async (name, operation) => {
    if (selected && !selected.some(value => name.includes(value))) return;
    const row = { name, status: 'UNVERIFIED' }; receipt.cases.push(row);
    try { await operation(row); row.status = row.unverified ? 'UNVERIFIED' : 'PASS'; } catch (error) { row.status = 'FAIL'; row.error = error.stack; }
    row.screenshot = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    await screenshot(row.screenshot);
    results.push(row.status === 'PASS'); console.log(`${row.status} ${name}${row.error ? ' -> ' + row.error : ''}`); save();
  };
  const fresh = async (name, title = 'Markaloo Visual Stress Document', edit = value => value) => {
    if (process.env.MARKALOO_INSTALLED_FOLLOWUP) {
      await open(fixture, title);
      await page(`zoomLevel=${Number(receipt.zoom)};updateZoom()`);
      await ready();
      return fixture;
    }
    if (await page('typeof hasUnsavedChanges==="boolean"&&hasUnsavedChanges')) {
      await page('void changeCurrentDocumentEditor(false)');
      await waitPage('discard prior trial', `!!document.querySelector('[data-dialog-choice="proceed"]')`);
      await page(`document.querySelector('[data-dialog-choice="proceed"]').click()`);
      await waitPage('discard prior trial', '!isEditMode');
    }
    const directory = path.join(evidence, name);
    fs.mkdirSync(directory, { recursive: true });
    for (const file of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png']) {
      fs.copyFileSync(path.join(path.dirname(fixture), file), path.join(directory, file));
    }
    const file = path.join(directory, 'wysiwyg-stress.md');
    fs.writeFileSync(file, edit(original.toString('utf8')));
    await open(file, title);
    await page(`zoomLevel=${Number(receipt.zoom)};updateZoom()`);
    await ready();
    return file;
  };
  const select = async (expression, start, end = start) => {
    await page(`(()=>{const root=${expression};if(!root)throw new Error('missing selection');root.scrollIntoView({block:'center',behavior:'instant'});root.focus({preventScroll:true});const node=document.createTreeWalker(root,NodeFilter.SHOW_TEXT).nextNode();getSelection().setBaseAndExtent(node??root,${start},node??root,${end});})()`);
    await frame();
  };
  const find = text => `[...viewer.querySelectorAll('p[contenteditable=true],li[contenteditable=true],li span[contenteditable=true]')].find(n=>n.textContent===${q(text)})`;
  const status = () => page(`({text:document.querySelector('#wysiwyg-surface [role=status]')?.textContent??'',generation:renderGeneration})`);
  const measure = async operation => { const start = Date.now(); await operation(); return Date.now() - start; };
  await check('N2 ordinary empty Bullet and ordered', async row => {
    await fresh('n2', 'Markaloo Visual Stress Document', text => text + '\n\nQA ordinary paragraph.\n');
    const prose = 'QA ordinary paragraph.';
    await select(find(prose), 0);
    await pointer(action('bullet'), { scroll: false }); await ready();
    const host = await page(`document.activeElement?.textContent`);
    await select(find(host), host.length);
    await shortcut('Enter'); await ready();
    await pointer(action('bullet'), { scroll: false }); await ready();
    row.after = await status();
    assert.equal(row.after.text, '');
    await win.webContents.insertText('Q'); await ready();
    row.typed = await page(`({active:document.activeElement?.outerHTML?.slice(0,150),gap:!!document.querySelector('.wysiwyg-gap'),source:window.CustomTabs.snapshotExactEditorContent().includes('Q')})`);
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
    await click(action('undo')); await ready();
    await select(find(prose), 0);
    await pointer(action('ordered'), { scroll: false }); await ready();
    await select(find(prose), prose.length);
    await shortcut('Enter'); await ready();
    await pointer(action('ordered'), { scroll: false }); await ready();
    await win.webContents.insertText('R'); await ready();
    assert.equal(await page('document.activeElement?.textContent'), 'R');
  });
  await check('N5 empty main and popup list', async row => {
    await fresh('n5', 'Markaloo Visual Stress Document', text => {
      const at = text.lastIndexOf('Duplicate row 002, field 01, review state pending');
      return text.slice(0, at) + text.slice(at + 'Duplicate row 002, field 01, review state pending'.length);
    });
    const cell = `viewer.querySelectorAll('table')[1].rows[2].cells[0]`;
    await page(`(()=>{const c=${cell};c.scrollIntoView({block:'center',behavior:'instant'});})()`);
    const point = await page(`(()=>{const r=${cell}.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    win.webContents.sendInputEvent({ type: 'mouseDown', ...point, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseDown', ...point, button: 'left', clickCount: 2 });
    win.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: 2 });
    assert.equal(await page('tableCellDialog.open'), false);
    await page(`getSelection().collapse(${cell},0)`);
    row.before = await page(`({button:document.querySelector('#wysiwyg-surface [data-action=bullet]').outerHTML,selection:getSelection().rangeCount,anchor:getSelection().anchorNode?.nodeName})`);
    await pointer(action('bullet'), { scroll: false }); await ready();
    row.after = await status(); assert.equal(row.after.text, '');
    row.source = (await exact()).match(/\|[^\n]*<ul>[^\n]*/)?.[0] ?? (await exact()).split('\n').filter(line => line.includes('Duplicate row 002')).slice(0,2);
    row.cell = await page(`({html:${cell}.outerHTML,active:document.activeElement?.outerHTML?.slice(0,150)})`);
    assert.equal(await page(`${cell}.querySelector('ul li')!==null`), true);
    await page(`getSelection().collapse(${cell}.querySelector('li'),0)`);
    await win.webContents.insertText('Q'); await ready();
    assert.equal(await page(`${cell}.textContent`), 'Q');
    await click(action('undo')); await ready();
    const reset = await page(`(()=>{const r=${cell}.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    win.webContents.sendInputEvent({ type: 'mouseDown', ...reset, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseUp', ...reset, button: 'left', clickCount: 1 });
    await page(`getSelection().collapse(${cell},0)`);
    await pointer(action('Table'), { scroll: false });
    await waitPage('popup', 'tableCellDialog.open');
    const popup = `tableCellGrid.querySelectorAll('[data-table-cell]')[6]`;
    await page(`(()=>{const c=${popup};c.focus();getSelection().collapse(c,0);})()`);
    await page(`document.querySelector('[data-table-cell-format="bullet"]').click()`);
    row.popup = await page(`({html:${popup}.outerHTML,warning:tableCellError.textContent})`);
    assert.equal(await page(`${popup}.querySelector('ul li')!==null`), true);
    await page(`tableCellCancel.click()`);
  });
  await check('N2 mapped empty tail', async row => {
    await fresh('n2mapped', 'Markaloo Visual Stress Document');
    const nested = 'Nested observation';
    await select(find(nested), nested.length);
    await shortcut('Enter'); await ready();
    await pointer(action('bullet'), { scroll: false }); await ready();
    row.after = await status();
    assert.equal(row.after.text, '');
    await win.webContents.insertText('Q'); await ready();
    row.typed = await page(`({active:document.activeElement?.outerHTML?.slice(0,150),gap:!!document.querySelector('.wysiwyg-gap'),source:window.CustomTabs.snapshotExactEditorContent().includes('Q')})`);
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
  });
  await check('N3 mixed mapped selection', async row => {
    const bullet = 'Bullet 006: inspect this entry before moving to the next block.';
    const setup = value => value.replace(bullet, bullet + '\n\n1. Bindana\n2. rsDfsadf\n3. sdfsdf\n\n') +
      (process.env.MARKALOO_BASELINE_FAIL ? '\n\nQA stall paragraph.\n' : '');
    await fresh('n3', 'Markaloo Visual Stress Document', setup);
    const a = find(bullet), b = find('sdfsdf');
    await select(a, 0);
    await page(`(()=>{const a=${a},b=${b};a.scrollIntoView({block:'center',behavior:'instant'});})()`);
    const position = async (host, offset) => page(`(()=>{const root=${host};const n=document.createTreeWalker(root,NodeFilter.SHOW_TEXT).nextNode();const r=document.createRange();r.setStart(n,${offset});r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};})()`);
    const left = await position(a, 0), right = await position(b, 6);
    row.points = { left, right, a: await page(`(${a})?.outerHTML`), b: await page(`(${b})?.outerHTML`),
      hits: await page(`({a:document.elementFromPoint(${left.x},${left.y})?.outerHTML.slice(0,150),b:document.elementFromPoint(${right.x},${right.y})?.outerHTML.slice(0,150)})`) };
    if (process.env.MARKALOO_BASELINE_FAIL) {
      win.webContents.sendInputEvent({ ...left, type: 'mouseDown', button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ x: Math.round((left.x + right.x) / 2), y: Math.round((left.y + right.y) / 2),
        type: 'mouseMove', modifiers: ['leftButtonDown'] });
      await frame();
      win.webContents.sendInputEvent({ ...right, type: 'mouseMove', modifiers: ['leftButtonDown'] });
      await frame();
      row.selection = await page('getSelection().toString()');
      row.highlight = await page(`(()=>{const h=CSS.highlights.get('markaloo-visual-drag');return h?[...h].map(r=>r.toString()).join(''):'';})()`);
      assert.equal(row.highlight.includes('sdfsdf'), true);
      row.before = await exact();
      const start = Date.now(); await shortcut('Delete'); await frame(); row.elapsed = Date.now() - start;
      win.webContents.sendInputEvent({ ...right, type: 'mouseUp', button: 'left', clickCount: 1 });
      await frame();
    } else await drag(left, right);
    if (!process.env.MARKALOO_BASELINE_FAIL) {
      row.selection = await page('getSelection().toString()');
      row.highlight = await page(`(()=>{const h=CSS.highlights.get('markaloo-visual-drag');return h?[...h].map(r=>r.toString()).join(''):'';})()`);
      assert.equal((row.selection + row.highlight).includes('sdfsdf'), true);
      row.before = await exact();
    }
    row.indexes = await page(`({visual:visualRendered.source.indexOf('Bullet 006'),exact:window.CustomTabs.snapshotExactEditorContent().indexOf('Bullet 006'),lengths:[visualRendered.source.length,window.CustomTabs.snapshotExactEditorContent().length]})`);
    if (!process.env.MARKALOO_BASELINE_FAIL) {
      const start = Date.now(); await shortcut('Delete'); await frame(); row.elapsed = Date.now() - start;
    }
    row.after = await status();
    if (process.env.MARKALOO_BASELINE_FAIL) {
      assert.equal(row.after.text.includes('ambiguous'), true);
      assert.equal(await exact(), row.before);
      row.samples = [];
      const started = Date.now();
      for (const second of [1, 5, 10, 20]) {
        await new Promise(resolve => setTimeout(resolve, Math.max(0, second * 1000 - (Date.now() - started))));
        await select(find('QA stall paragraph.'), 0);
        const begin = Date.now(); await win.webContents.insertText('Q'); await ready();
        row.samples.push({ second, action: 'typing', ms: Date.now() - begin });
        await shortcut('Z', 'ctrl'); await ready();
      }
      return;
    }
    assert.equal(row.after.text, '');
    assert.equal((await exact()).includes('Bindana'), false);
    assert.equal((await exact()).includes(bullet), false);
    assert.equal((await exact()).includes('Bullet 007'), true);
  });
  await check('N1 Advanced list and N6 generic code history', async row => {
    await fresh('n1', 'Markaloo Visual Stress Document');
    const list = 'Bullet 006: inspect this entry before moving to the next block.';
    await select(find(list), 5);
    await pointer(action('advanced'), { scroll: false });
    await waitPage('Advanced', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
    const source = await exact(), at = source.indexOf(list) + 8;
    await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
    await page(`window.visualAdvancedLex=[]`);
    const generation = await page('renderGeneration');
    await win.webContents.insertText('Q'); await new Promise(resolve => setTimeout(resolve, 600));
    row.advanced = { generation: await page('renderGeneration'), before: generation, lex: await page('window.visualAdvancedLex'), source: await exact() };
    assert.equal(row.advanced.generation, generation + 1);
    assert.equal(row.advanced.lex.some(length => length > 100000), false);
    await page(`document.querySelector('#exitEditBtn').click()`); await ready();
    const prose = 'Passage 054, checkpoint 01';
    await select(`[...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.includes(${q(prose)}))`, 2);
    await pointer(action('code'), { scroll: false });
    row.code = await page(`({status:document.querySelector('#wysiwyg-surface [role=status]')?.textContent,title:document.querySelector('#wysiwyg-field-title')?.textContent,focus:document.activeElement?.outerHTML?.slice(0,150)})`);
    await waitPage('picker', `document.querySelector('#wysiwyg-field-title')?.textContent==='Create code block'`);
    const dialog = `document.querySelector('.wysiwyg-fields')`;
    await page(`(()=>{const d=${dialog};const s=d.querySelector('select');if(s)s.value='';d.querySelector('button[type=submit]').click()})()`);
    await ready();
    const before = await exact();
    row.history = await page(`({edge:visualHistoryEdges.has(undoHistory.at(-1)),entry:typeof undoHistory.at(-1),render:renderGeneration})`);
    row.undo = await measure(() => click(action('undo')));
    await ready();
    assert.notEqual(await exact(), before);
    row.redo = await measure(() => click(action('redo')));
    await ready();
    assert.equal(await exact(), before);
  });
  await check('N1 Advanced image and Mermaid locality', async row => {
    await fresh('n1media', 'Markaloo Visual Stress Document');
    await select(find('Bullet 006: inspect this entry before moving to the next block.'), 2);
    await pointer(action('advanced'), { scroll: false });
    await waitPage('Advanced', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
    const source = await exact(), at = source.lastIndexOf('![Markaloo logo](markaloo-logo.png "Local logo")');
    assert.notEqual(at, -1);
    const image = `viewer.querySelectorAll('img[alt="Markaloo logo"]')[1]`;
    await page(`window.qaImage=${image};window.qaOther=viewer.querySelectorAll('img')[0]`);
    row.setup = await page(`(()=>{const b=visualRendered.blocks.find(b=>b.body.contains(window.qaImage));return {raw:b?.body.outerHTML.slice(0,350),type:b?.type,from:b?.from,to:b?.to,source:window.CustomTabs.snapshotExactEditorContent().slice(b?.from,b?.to),children:b?.body.childNodes.length};})()`);
    await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at + 2},${at + 2})`);
    const generation = await page('renderGeneration');
    await win.webContents.insertText('Q'); await new Promise(resolve => setTimeout(resolve, 600));
    row.image = await page(`({generation:renderGeneration,same:viewer.contains(window.qaImage),other:viewer.querySelectorAll('img')[0]===window.qaOther,alt:window.qaImage.alt})`);
    assert.equal(row.image.generation, generation + 1);
    assert.equal(row.image.same, true);
    assert.equal(row.image.other, true);
    assert.equal(row.image.alt, 'QMarkaloo logo');
    const second = (await exact()).lastIndexOf('flowchart LR\n  A[Reading] --> B[Visual editing] --> C[Save]');
    assert.notEqual(second, -1);
    await page('window.visualAdvancedLex=[]');
    await page(`window.qaDiagram=viewer.querySelectorAll('.mermaid')[0];window.qaOtherDiagram=viewer.querySelectorAll('.mermaid')[1];window.qaDiagram.scrollIntoView({block:'center',behavior:'instant'})`);
    await waitPage('first diagram SVG', `!!window.qaDiagram.querySelector('svg')`);
    await waitPage('diagram settlement', `!mermaidSettleResolve&&!visibleMermaidRedraw&&mermaidSvgCache.has(window.qaDiagram.dataset.mermaidSrc)`);
    await frame();
    await page(`window.qaDiagramSvg=window.qaDiagram.querySelector('svg');window.qaDiagramMarkup=window.qaDiagramSvg.outerHTML;markdownEditor.focus();markdownEditor.setSelectionRange(${second + 'flowchart LR\n  A['.length},${second + 'flowchart LR\n  A['.length})`);
    await win.webContents.insertText('Q'); await new Promise(resolve => setTimeout(resolve, 1500));
    row.diagram = await page(`({other:viewer.querySelectorAll('.mermaid')[0]===window.qaDiagram,svg:window.qaDiagram.querySelector('svg')===window.qaDiagramSvg,markup:window.qaDiagram.querySelector('svg')?.outerHTML===window.qaDiagramMarkup,target:viewer.querySelectorAll('.mermaid')[1].dataset.mermaidSrc,lex:window.visualAdvancedLex})`);
    assert.equal(row.diagram.other, true);
    assert.equal(row.diagram.svg || row.diagram.markup, true);
    assert.equal(row.diagram.lex?.some(length => length > 100000) ?? false, false);
    assert.equal(row.diagram.target.includes('QReading'), true);
  });
  await check('N1 Advanced plain boundaries', async row => {
    const setup = text => text.replace('\n\n| Field 01 | Field 02 | Field 03 |\n| --- | --- | --- |\n| Duplicate row 001',
      '\n\nQA gap table.\n\n| Field 01 | Field 02 | Field 03 |\n| --- | --- | --- |\n| Duplicate row 001')
      .replace('```\n\n```mermaid\nflowchart LR\n  A[Reading]', '```\n\nQA gap diagram.\n\n```mermaid\nflowchart LR\n  A[Reading]')
      .replace('![Markaloo logo](markaloo-logo.png "Local logo")\n\n![Markaloo app icon]',
        '![Markaloo logo](markaloo-logo.png "Local logo")\n\nQA gap image.\n\n![Markaloo app icon]');
    await fresh('n1gaps', 'Markaloo Visual Stress Document', setup);
    await select(find('Bullet 006: inspect this entry before moving to the next block.'), 2);
    await pointer(action('advanced'), { scroll: false });
    await waitPage('Advanced', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
    row.gaps = [];
    for (const marker of ['QA gap table.', 'QA gap diagram.', 'QA gap image.']) {
      const source = await exact(), at = source.indexOf(marker) + 3;
      assert.notEqual(at, 2);
      await page(`markdownEditor.focus();markdownEditor.setSelectionRange(${at},${at})`);
      const generation = await page('renderGeneration');
      await win.webContents.insertText('Q'); await new Promise(resolve => setTimeout(resolve, 600));
      row.gaps.push({ marker, generation: await page('renderGeneration'), before: generation });
      assert.equal(row.gaps.at(-1).generation, generation + 1);
    }
  });
  await check('H2 rapid generic history and keyboard', async row => {
    await fresh('h2', 'Markaloo Visual Stress Document', text => text + '\n\nQA history paragraph.\n');
    const marker = 'QA history paragraph.';
    await select(find(marker), 0); await win.webContents.insertText('A'); await ready();
    await select(find('A' + marker), 1); await win.webContents.insertText('B'); await ready();
    await select(find('AB' + marker), 2); await win.webContents.insertText('C'); await ready();
    row.states = [];
    for (let i = 0; i < 3; i++) {
      await click(action('undo')); row.states.push(await exact());
    }
    for (let i = 0; i < 3; i++) {
      await shortcut('Y', 'ctrl'); row.states.push(await exact());
    }
    assert.equal(row.states[2].includes(marker), true);
    assert.equal(row.states[5].includes('ABC' + marker), true);
  });
  await check('N4 post-selection global stall on user-modified state', async row => {
    const user = process.env.MARKALOO_USER_MODIFIED;
    if (user) {
      const bytes = fs.readFileSync(user);
      assert.equal(bytes.length, 526386);
      assert.equal(hash(bytes), '94af357ab9fb0f5736fc4c52344160a48fe7cf7d8170a1cf864124f307d8164e');
      const directory = process.env.MARKALOO_INSTALLED_FOLLOWUP ? path.dirname(fixture) : path.join(evidence, 'n4-user');
      fs.mkdirSync(directory, { recursive: true });
      for (const file of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png'])
        if (!fs.existsSync(path.join(directory, file))) fs.copyFileSync(path.join(path.dirname(fixture), file), path.join(directory, file));
      const file = process.env.MARKALOO_INSTALLED_FOLLOWUP ? fixture : path.join(directory, 'wysiwyg-stress.md');
      const bullet = 'Bullet 006: inspect this entry before moving to the next block.';
      const source = bytes.toString('utf8').replace(bullet, bullet + '\n\n1. Bindana\n2. rsDfsadf\n3. sdfsdf\n\n') +
        '\n\nQA stall paragraph.\n';
      if (!process.env.MARKALOO_INSTALLED_FOLLOWUP) fs.writeFileSync(file, source);
      if (await page('hasUnsavedChanges')) {
        await page('void changeCurrentDocumentEditor(false)');
        await waitPage('discard prior trial', `!!document.querySelector('[data-dialog-choice="proceed"]')`);
        await page(`document.querySelector('[data-dialog-choice="proceed"]').click()`);
        await waitPage('discard prior trial', '!isEditMode');
      }
      await open(file, 'Markaloo Visual Stress Document');
      await page(`zoomLevel=${Number(receipt.zoom)};updateZoom()`);
      await ready();
      await select(find(bullet), 0);
      await frame();
      const started = Date.now();
      const dragStart = Date.now();
      const a = find(bullet), b = find('sdfsdf');
      const position = async (host, offset) => page(`(()=>{const root=${host};const n=document.createTreeWalker(root,NodeFilter.SHOW_TEXT).nextNode();const r=document.createRange();r.setStart(n,${offset});r.collapse(true);const b=r.getBoundingClientRect();return {x:Math.round(b.left),y:Math.round(b.top+b.height/2)};})()`);
      await drag(await position(a, 0), await position(b, 6));
      row.mixed = await page(`(()=>{const h=CSS.highlights.get('markaloo-visual-drag');return h?[...h].map(r=>r.toString()).join(''):getSelection().toString()})()`);
      assert.equal(row.mixed.includes('sdfsdf'), true);
      const deletion = Date.now(); await shortcut('Delete'); await ready(); row.deletionMs = Date.now() - deletion;
      assert.equal(row.deletionMs < 20000, true);
      row.dragThroughDeleteMs = Date.now() - dragStart;
      assert.equal(row.dragThroughDeleteMs < 20000, true);
      assert.equal((await exact()).includes('Bindana'), false);
      row.samples = [];
      for (const second of [1, 5, 10, 20]) {
        await new Promise(resolve => setTimeout(resolve, Math.max(0, second * 1000 - (Date.now() - started))));
        const begin = Date.now();
        const actualSecond = (begin - started) / 1000;
        await select(find('QA stall paragraph.'), 0);
        await win.webContents.insertText('Q');
        const dispatched = Date.now() - begin;
        const visible = await page(`document.activeElement?.textContent`);
        assert.equal(visible, 'QQA stall paragraph.');
        await ready();
        row.samples.push({ second, actualSecond, action: 'typing', ms: Date.now() - begin, dispatched, visible });
        assert.equal(actualSecond <= second + 5, true);
        await shortcut('Z', 'ctrl'); await ready();
        assert.equal((await exact()).includes('QQA stall paragraph.'), false);
      }
      assert.equal(row.samples.length, 4);
      assert.equal(row.samples.some(sample => sample.ms >= 20000), false);
    } else row.unverified = true;
  });
  return results;
};
