'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const q = JSON.stringify;

module.exports = async ({ win, evidence, fixture, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot }) => {
  const zoom = process.env.MARKALOO_INSTALLED_140_CONTROL === '100' ? 100 : 140;
  const receipt = { zoom, fixture, cases: [], compositor: 'UNVERIFIED: screenshot/DOM observations only' };
  const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const save = () => fs.writeFileSync(path.join(evidence, 'manual-receipt.json'), JSON.stringify(receipt, null, 2));
  const check = async (id, operation) => {
    const row = { id, zoom, status: 'UNVERIFIED' };
    receipt.cases.push(row);
    try {
      await operation();
      row.status = 'PASS';
      await screenshot(`manual-${id}-${zoom}.png`);
      row.screenshot = `manual-${id}-${zoom}.png`;
    } catch (error) {
      row.status = 'FAIL'; row.error = error.stack; console.log(`FAIL ${id}: ${error.message}`);
      await screenshot(`manual-${id}-failure-${zoom}.png`);
      row.screenshot = `manual-${id}-failure-${zoom}.png`;
      await page(`if(tableCellDialog.open)tableCellCancel.click();if(mermaidTemplateOverlay.classList.contains('visible'))mermaidTemplateCancelBtn.click();`);
    }
    save();
  };
  const ready = () => waitPage('exact Visual', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion');
  const find = (selector, text) => `([...viewer.querySelectorAll(${q(selector)})].find(n=>n.textContent===${q(text)}))`;
  const select = async (selector, text, offset = 0, end = offset) => {
    await page(`(() => { const host=${find(selector, text)}; if(!host) throw new Error('Missing '+${q(text)});
      host.scrollIntoView({block:'center',behavior:'instant'}); host.focus({preventScroll:true});
      const text=document.createTreeWalker(host,NodeFilter.SHOW_TEXT).nextNode();
      getSelection().setBaseAndExtent(text??host,${offset},text??host,${end}); })()`);
    await frame();
  };
  const at = async (selector, text, offset = 0) => page(`(() => {
    const host=${find(selector, text)}; if(!host) throw new Error('Missing '+${q(text)});
    host.scrollIntoView({block:'center',behavior:'instant'}); const r=document.createRange();
    const text=document.createTreeWalker(host,NodeFilter.SHOW_TEXT).nextNode(); r.setStart(text??host,${offset}); r.collapse(true);
    const box=r.getBoundingClientRect(); return {x:box.left,y:box.top+box.height/2}; })()`);
  const mouse = async (point, count = 1) => {
    await win.webContents.sendInputEvent({ type: 'mouseMoved', ...point });
    await win.webContents.sendInputEvent({ type: 'mouseDown', ...point, button: 'left', clickCount: count });
    await win.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: count });
  };
  const drag = async (start, end) => {
    await win.webContents.sendInputEvent({ type: 'mouseMoved', ...start });
    await win.webContents.sendInputEvent({ type: 'mouseDown', ...start, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      await win.webContents.sendInputEvent({ type: 'mouseMoved',
        x: start.x + (end.x - start.x) * i / 8, y: start.y + (end.y - start.y) * i / 8, buttons: 1 });
    }
    await win.webContents.sendInputEvent({ type: 'mouseUp', ...end, button: 'left', clickCount: 1 });
  };
  const textAt = async (selector, text) => page(`(${find(selector, text)})?.textContent`);
  const heading = async text => {
    await page(`(() => { const h=[...viewer.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(n=>n.textContent===${q(text)});
      if(!h) throw new Error('Missing heading '+${q(text)}); h.scrollIntoView({block:'start',behavior:'instant'}); })()`);
    await frame();
  };
  await check('P0', async () => {
    const file = fs.readFileSync(fixture);
    assert.equal(file.length, 526366);
    assert.equal(sha(fixture), 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
    for (const [name, size, digest] of [
      ['markaloo-file.png', 109363, '7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d'],
      ['markaloo-icon.png', 238151, 'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989'],
      ['markaloo-logo.png', 238151, 'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989'],
    ]) {
      const target = path.join(path.dirname(fixture), name);
      assert.equal(fs.statSync(target).size, size); assert.equal(sha(target), digest);
    }
    await open(fixture, 'Markaloo Visual Stress Document');
    await page(`zoomLevel=${zoom};updateZoom()`);
    await frame();
    const scale = await page(`({zoom:zoomLevel,css:getComputedStyle(viewer).zoom,dpr:devicePixelRatio,viewport:visualViewport.scale,
      width:innerWidth,height:innerHeight,screen:[screen.width,screen.height]})`);
    assert.equal(scale.zoom, zoom); assert.equal(scale.css, String(zoom / 100));
    assert.ok(Math.abs(scale.dpr - zoom / 100) < 0.02); receipt.scale = scale;
    assert.equal(await page('!!viewer.querySelector("h1")&&!!document.querySelector("#wysiwyg-surface")'), true);
  });
  await check('P1', async () => {
    assert.equal(await page('window.CustomTabs.getActiveTab()?.filePath'), fixture);
    assert.equal(await page('window.CustomTabs.snapshotExactEditorContent()'), fs.readFileSync(fixture, 'utf8'));
    assert.equal(await page('hasUnsavedChanges'), false);
  });
  await check('R1', async () => {
    await ready();
    const word = 'Duplicate row 001, field 01, review state pending';
    const target = await page(`(() => { const t=viewer.querySelectorAll('table')[1], c=t.querySelector('td');
      c.scrollIntoView({block:'center',behavior:'instant'}); const text=c.firstChild; const r=document.createRange();
      r.setStart(text,2);r.collapse(true); const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2}; })()`);
    await mouse(target); await mouse(target, 2); await frame();
    assert.equal(await page('getSelection().toString()'), 'Duplicate');
    assert.equal(await page('tableCellDialog.open'), false);
    assert.equal(await textAt('td', word), word);
  });
  await check('R2', async () => {
    await ready();
    const cell = 'viewer.querySelectorAll("table")[1].querySelector("td")';
    await page(`(() => { const c=${cell}; c.scrollIntoView({block:'center',behavior:'instant'}); c.focus({preventScroll:true});
      getSelection().selectAllChildren(c); })()`);
    await frame();
    assert.equal(await page(`getSelection().toString()`), 'Duplicate row 001, field 01, review state pending');
    await shortcut('Delete');
    await waitPage('R2 whole cell', `(${cell}).textContent===''`);
    assert.equal(await page(`(${cell}).textContent`), '');
    await click(action('undo')); await ready();
    assert.equal(await page(`(${cell}).textContent`), 'Duplicate row 001, field 01, review state pending');
  });
  await check('R3', async () => {
    await ready();
    const text = 'Duplicate row 002, field 01, review state pending';
    const target = await page(`(() => { const c=viewer.querySelectorAll('table')[1].querySelectorAll('td')[3]; c.scrollIntoView({block:'center',behavior:'instant'});
      const r=document.createRange();r.setStart(c.firstChild,2);r.collapse(true);const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2}; })()`);
    await mouse(target);
    await waitPage('R3 cell owner', `viewer.querySelectorAll('table')[1].querySelectorAll('td')[3].isContentEditable`);
    await page(`(() => { const c=viewer.querySelectorAll('table')[1].querySelectorAll('td')[3];
      c.focus({preventScroll:true}); const n=c.firstChild; getSelection().setBaseAndExtent(n,0,n,${text.length}); })()`);
    await frame();
    await pointer(action('bullet'), { scroll: false });
    await ready();
    await page(`(() => { const c=viewer.querySelectorAll('table')[1].querySelectorAll('td')[3], n=c.querySelector('li');
      (n.closest('[contenteditable=true]')??n).focus({preventScroll:true}); const t=n.firstChild; getSelection().collapse(t,t.length); })()`);
    await shortcut('Enter'); await ready();
    await pointer(action('bullet'), { scroll: false }); await ready();
    await win.webContents.insertText('Q');
    await waitPage('R3 immediate line', `viewer.querySelectorAll('table')[1].querySelectorAll('td')[3].textContent.includes('Q')`);
    assert.equal(await page(`(()=>{const c=viewer.querySelectorAll('table')[1].querySelectorAll('td')[3]; return c.textContent.includes('Q') &&
      !getSelection().focusNode.parentElement?.closest('li');})()`), true);
    await page(`viewer.querySelectorAll('table')[1].querySelectorAll('td')[3].scrollIntoView({block:'center',behavior:'instant'})`);
    await screenshot(`manual-R3-immediate-${zoom}.png`);
    await click(action('undo')); await ready();
  });
  await check('R4', async () => {
    await ready(); await heading('Tables');
    const generation = await page('renderGeneration');
    await pointer(action('advanced'), { scroll: false });
    await waitPage('R4 usable Raw', 'document.activeElement===markdownEditor');
    assert.equal(await page('renderGeneration'), generation);
    const source = await exact(), first = source.indexOf('Duplicate row 001, field 01, review state pending');
    const at = source.indexOf('Duplicate row 001, field 01, review state pending', first + 1);
    await page(`markdownEditor.setSelectionRange(${at},${at+'Duplicate'.length});markdownEditor.focus()`);
    await win.webContents.insertText('Changed');
    await waitPage('R4 exact cell', 'viewer.querySelectorAll("table")[1].querySelector("td")?.textContent.startsWith("Changed")');
    assert.equal(await page('viewer.querySelectorAll("table")[1].querySelector("td")?.textContent'), 'Changed row 001, field 01, review state pending');
    await page(`(()=>{markdownEditor.blur();markdownEditor.focus(); const style=getComputedStyle(markdownEditor);
      const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');ctx.font=style.font;
      const width=markdownEditor.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-16;
      const cols=Math.max(1,Math.floor(width/ctx.measureText('M').width)), lines=markdownEditor.value.slice(0,${at}).split('\\n');
      const wrapped=lines.reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/cols)),0);
      markdownEditor.scrollTop=Math.max(0,wrapped-3)*parseFloat(style.lineHeight);markdownEditor.scrollLeft=0;})()`);
    await frame();
    await screenshot(`manual-R4-raw-${zoom}.png`);
    await click('#exitEditBtn'); await ready();
  });
  await check('R5', async () => {
    await ready(); await heading('Lists and links');
    const bullet = 'Bullet 050: inspect this entry before moving to the next block.';
    await select('li[contenteditable=true],li>span[contenteditable=true]', bullet, bullet.length);
    await shortcut('Enter');
    await waitPage('R5 Enter', 'document.activeElement?.closest("li")&&document.activeElement.textContent===""');
    await win.webContents.insertText('Q');
    await waitPage('R5 key', 'document.activeElement?.textContent==="Q"');
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
  });
  await check('R7', async () => {
    await ready(); await heading('Code and prose');
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 054, checkpoint 01')))`;
    await page(`(() => { const h=${host}; h.scrollIntoView({block:'center',behavior:'instant'}); h.focus({preventScroll:true});
      const t=h.firstChild; getSelection().collapse(t,t.length); })()`);
    await shortcut('Enter'); await ready();
    await win.webContents.insertText('QA140 left'); await ready();
    await pointer(action('bullet'), { scroll: false }); await ready();
    await shortcut('Enter'); await ready(); await win.webContents.insertText('QA140 middle'); await ready();
    await shortcut('Enter'); await ready(); await win.webContents.insertText('QA140 right'); await ready();
    await select('li[contenteditable=true],li>span[contenteditable=true]', 'QA140 middle', 5);
    await pointer(action('bullet'), { scroll: false }); await ready();
    assert.equal(await page(`!![...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent==='QA140 middle')`), true);
    await pointer(action('ordered'), { scroll: false }); await ready();
    assert.equal(await page(`(()=>{const n=[...viewer.querySelectorAll('li')].find(n=>n.textContent==='QA140 middle');
      return n?.parentElement.tagName==='OL';})()`), true);
    await select('li[contenteditable=true],li>span[contenteditable=true]', 'QA140 middle', 12);
    await shortcut('Enter'); await ready(); await win.webContents.insertText('Q');
    await waitPage('R7 ordered key', 'document.activeElement?.textContent==="Q"');
    assert.equal(await page('document.activeElement?.textContent'), 'Q');
    await page(`document.activeElement.scrollIntoView({block:'center',behavior:'instant'})`);
  });
  await check('R6', async () => {
    await ready(); await heading('Code and prose');
    const paragraph = 'Passage 054, checkpoint 01';
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith(${q(paragraph)})))`;
    await page(`(() => { const h=${host};if(!h)throw new Error('No passage');h.scrollIntoView({block:'center',behavior:'instant'});
      h.focus({preventScroll:true});const t=h.firstChild;getSelection().collapse(t,t.length); })()`);
    await shortcut('Enter');
    await waitPage('R6 Enter', 'document.activeElement?.classList.contains("wysiwyg-gap")');
    await win.webContents.insertText('T');
    await waitPage('R6 key', 'document.activeElement?.textContent==="T"');
    assert.equal(await page('document.activeElement?.textContent'), 'T');
  });
  await check('S5', async () => {
    await ready(); await heading('Middle checkpoint');
    const before = await exact();
    await pointer(action('advanced'), { scroll: false });
    await waitPage('S5 Advanced', 'document.activeElement===markdownEditor');
    assert.equal(await exact(), before);
    await click('#exitEditBtn'); await ready();
    assert.equal(await exact(), before);
  });
  await check('S6', async () => {
    await ready();
    if (!await page('indexPanel.classList.contains("visible")')) await pointer('#toggleTocBtn');
    await page(`(() => { const target=[...document.querySelectorAll('#indexList a,.index-item')].find(n=>n.textContent==='End checkpoint');
      if(!target)throw new Error('No TOC target'); target.id='manual-toc-target'; target.scrollIntoView({block:'center',behavior:'instant'}); })()`);
    assert.equal(await page(`(() => { const h=[...viewer.querySelectorAll('h1,h2,h3')].find(n=>n.textContent==='End checkpoint');
      const box=getViewerScroller().getBoundingClientRect(), r=h.getBoundingClientRect();
      const t=document.getElementById('manual-toc-target').getBoundingClientRect(), p=indexPanel.getBoundingClientRect();
      return (r.top>box.bottom||r.bottom<box.top)&&t.width>0&&t.height>0&&t.top>=p.top&&t.bottom<=p.bottom; })()`), true);
    await pointer('#manual-toc-target', { scroll: false });
    await waitPage('S6 TOC target visible', `(() => { const h=[...viewer.querySelectorAll('h1,h2,h3')].find(n=>n.textContent==='End checkpoint');
      const box=getViewerScroller().getBoundingClientRect(), r=h?.getBoundingClientRect(); return !!r&&r.top>=box.top&&r.top<box.bottom; })()`);
    assert.equal(await page(`(() => { const h=[...viewer.querySelectorAll('h1,h2,h3')].find(n=>n.textContent==='End checkpoint');
      const box=getViewerScroller().getBoundingClientRect(), r=h.getBoundingClientRect(); return r.top>=box.top&&r.top<box.bottom; })()`), true);
  });
  await check('S9', async () => {
    await ready(); await heading('Source-only and sanitized markup');
    assert.equal(await page(`!!viewer.querySelector('details')&&!!viewer.querySelector('u')&&!!viewer.querySelector('pre code')`), true);
    assert.equal(await page(`!!viewer.querySelector('pre code.language-javascript')`), true);
  });
  await check('S10', async () => {
    await ready(); await heading('Images');
    await page(`for(const image of viewer.querySelectorAll('img')) { image.scrollIntoView({block:'center',behavior:'instant'}); }`);
    await frame();
    const images = await page(`([...viewer.querySelectorAll('img')].map(i=>({alt:i.alt,complete:i.complete,width:i.naturalWidth})))`);
    assert.equal(images.length >= 4, true);
    assert.equal(images.every(image => image.complete && image.width > 0), true);
  });
  await check('S11', async () => {
    await ready(); await heading('Diagrams');
    const diagrams = await page(`viewer.querySelectorAll('.mermaid svg').length`);
    assert.ok(diagrams >= 2);
  });
  await check('E1', async () => {
    await ready(); await heading('Code and prose');
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 058, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().collapse(h.firstChild,h.firstChild.length);})()`);
    await shortcut('Enter'); await ready();
    await win.webContents.insertText('QA E1'); await ready();
    await pointer(action('bullet'), { scroll: false }); await ready();
    await shortcut('Enter'); await ready();
    await pointer(action('bullet'), { scroll: false }); await ready();
    await win.webContents.insertText('Q');
    await waitPage('E1 immediate body gap', 'document.activeElement?.textContent==="Q"');
    assert.equal(await page('!!document.activeElement?.closest("li")'), false);
    await click(action('undo')); await ready();
  });
  await check('E3', async () => {
    await ready(); await heading('Tables');
    const before = await exact();
    await page(`(()=>{const t=viewer.querySelectorAll('table')[1], a=t.querySelectorAll('td')[0], b=t.querySelectorAll('td')[1];
      a.scrollIntoView({block:'center',behavior:'instant'});getSelection().setBaseAndExtent(a.firstChild,0,b.firstChild,4);})()`);
    await frame();
    assert.equal(await page(`document.querySelector('#wysiwyg-surface [data-action=strong]').disabled`), true);
    assert.equal(await exact(), before);
  });
  await check('E6', async () => {
    await ready(); await heading('Lists and links');
    const item = await page(`(()=>{const li=[...viewer.querySelectorAll('li')].find(n=>n.textContent.includes('Edit a nested list item and undo the change.'));
      const box=li?.querySelector('input[type=checkbox]'), host=li?.querySelector('span[contenteditable=true]');
      return {checkbox:!!box,disabled:box?.disabled,editable:!!host,link:!!viewer.querySelector('#viewer a')};})()`);
    assert.equal(item.checkbox, true); assert.equal(item.disabled, true); assert.equal(item.editable, true);
    await page(`(()=>{const li=[...viewer.querySelectorAll('li')].find(n=>n.textContent.includes('Edit a nested list item and undo the change.'));
      const host=li.querySelector('span[contenteditable=true]');host.scrollIntoView({block:'center',behavior:'instant'});host.focus({preventScroll:true});
      getSelection().collapse(host.firstChild,0);})()`);
    await win.webContents.insertText('X');
    await waitPage('E6 task text', `!![...viewer.querySelectorAll('li')].find(n=>n.textContent.includes('XEdit a nested list item'))`);
    assert.equal(await page(`!![...viewer.querySelectorAll('li')].find(n=>n.textContent.includes('XEdit a nested list item'))?.querySelector('input:disabled')`), true);
    await click(action('undo')); await ready();
  });
  await check('E7', async () => {
    await ready(); await heading('Code and prose');
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 055, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().setBaseAndExtent(h.firstChild,0,h.firstChild,7);})()`);
    await frame(); await pointer(action('strong'), { scroll: false }); await ready();
    assert.equal((await exact()).includes('**Passage** 055, checkpoint 01'), true);
    await click(action('undo')); await ready();
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().setBaseAndExtent(h.firstChild,0,h.firstChild,7);})()`);
    await frame(); await pointer(action('em'), { scroll: false }); await ready();
    assert.equal((await exact()).includes('*Passage* 055, checkpoint 01'), true);
    await click(action('undo')); await ready();
  });
  await check('E9', async () => {
    await ready(); await heading('Code and prose');
    const before = await exact();
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 056, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().collapse(h.firstChild,8);})()`);
    await shortcut('Enter'); await ready();
    assert.notEqual(await exact(), before);
    await shortcut('Backspace'); await ready();
    assert.equal(await exact(), before);
  });
  await check('S7', async () => {
    await ready(); await shortcut('F', ['ctrl']);
    await waitPage('S7 Search', 'searchPanel.classList.contains("visible")');
    await page('searchInput.focus();searchInput.value=""');
    await win.webContents.insertText('Bullet 100');
    await waitPage('S7 exact counter', 'searchCounter.textContent!=="0 of 0"');
    assert.equal(await page('searchCounter.textContent'), '1 of 1');
    await shortcut('Escape');
    await waitPage('S7 Search closes', '!searchPanel.classList.contains("visible")');
  });
  await check('S13', async () => {
    await ready();
    const initial = await page('document.body.classList.contains("dark-mode")');
    if (!await page('mainMenu.classList.contains("visible")')) await pointer('#menuBtn', { scroll: false });
    await waitPage('S13 menu', 'mainMenu.classList.contains("visible")');
    await pointer('#viewBtn', { scroll: false }); await waitPage('S13 View', 'viewMenu.classList.contains("visible")');
    const themePoint = await page(`(()=>{const r=document.querySelector('#customThemeMenuItem').getBoundingClientRect();
      return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()`);
    await win.webContents.sendInputEvent({ type: 'mouseMoved', ...themePoint });
    await waitPage('S13 Theme', 'customThemeMenuItem.classList.contains("theme-open")');
    await pointer(`#customThemeSubmenu [data-mode="${initial ? 'light' : 'dark'}"]`, { scroll: false });
    await waitPage('S13 theme change', `document.body.classList.contains("dark-mode")!==${initial}`);
    assert.notEqual(await page('document.body.classList.contains("dark-mode")'), initial);
    if (!await page('mainMenu.classList.contains("visible")')) await pointer('#menuBtn', { scroll: false });
    if (!await page('viewMenu.classList.contains("visible")')) await pointer('#viewBtn', { scroll: false });
    await win.webContents.sendInputEvent({ type: 'mouseMoved', ...themePoint });
    await waitPage('S13 restore Theme', 'customThemeMenuItem.classList.contains("theme-open")');
    await pointer(`#customThemeSubmenu [data-mode="${initial ? 'dark' : 'light'}"]`, { scroll: false });
    assert.equal(await page('document.body.classList.contains("dark-mode")'), initial);
  });
  await check('S16', async () => {
    await ready();
    if (!await page('mainMenu.classList.contains("visible")')) await pointer('#menuBtn', { scroll: false });
    await waitPage('S16 menu', 'mainMenu.classList.contains("visible")');
    await pointer('#fileBtn', { scroll: false }); await waitPage('S16 File', 'fileMenu.classList.contains("visible")');
    await pointer('#aboutMenuItem', { scroll: false });
    await waitPage('S16 About', 'document.querySelector("#aboutDialog")?.open');
    assert.equal(await page('document.querySelector("#aboutDialog")?.textContent.includes("Markaloo")'), true);
    await page(`document.querySelector('#aboutDialog .reload-document-close')?.click()`);
  });
  await check('E5', async () => {
    await ready(); await heading('Tables');
    const before = await exact();
    const point = await page(`(()=>{const c=viewer.querySelectorAll('table')[1].querySelector('td');
      c.scrollIntoView({block:'center',behavior:'instant'});const b=c.getBoundingClientRect();
      return {x:b.right-5,y:b.bottom-5};})()`);
    await mouse(point); await mouse(point, 2); await frame();
    await waitPage('E5 exact Table', 'tableCellDialog.open');
    const rows = await page('tableCellGrid.querySelectorAll("tr").length');
    assert.equal(await page('tableCellInsertAbove.disabled'), false);
    await pointer('#tableCellGrid tbody [contenteditable=true]', { scroll: false });
    await pointer('#tableCellInsertAbove', { scroll: false });
    await waitPage('E5 row inserted', `tableCellGrid.querySelectorAll('tr').length>${rows}`);
    await pointer('#tableCellCancel', { scroll: false });
    await waitPage('E5 cancel', '!tableCellDialog.open');
    assert.equal(await exact(), before);
  });
  await check('E4', async () => {
    await ready(); await heading('Tables');
    const before = await exact();
    const point = await page(`(()=>{const c=viewer.querySelectorAll('table')[1].querySelector('td');
      c.scrollIntoView({block:'center',behavior:'instant'});const r=document.createRange();r.setStart(c.firstChild,2);r.collapse(true);
      const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2};})()`);
    await mouse(point); await frame(); await pointer(action('Table'), { scroll: false });
    await waitPage('E4 Table popup', 'tableCellDialog.open');
    await page(`(()=>{const c=document.querySelector('#tableCellGrid tbody [contenteditable=true]');
      c.focus({preventScroll:true});const t=document.createTreeWalker(c,NodeFilter.SHOW_TEXT).nextNode();
      getSelection().setBaseAndExtent(t,0,t,t.data.indexOf(' '));})()`);
    await frame(); await pointer('[data-table-cell-format=bold]', { scroll: false });
    await waitPage('E4 popup bold', 'document.querySelector("#tableCellGrid tbody [contenteditable=true] strong")?.textContent==="Changed"');
    assert.equal(await page('document.querySelector("#tableCellGrid tbody [contenteditable=true] strong")?.textContent'), 'Changed');
    await pointer('#tableCellCancel', { scroll: false });
    await waitPage('E4 cancel', '!tableCellDialog.open');
    assert.equal(await exact(), before);
  });
  await check('E8', async () => {
    await ready(); await heading('Code and prose');
    const before = await exact();
    const codePoint = await page(`(()=>{const c=viewer.querySelector('pre > code.language-javascript');
      c.scrollIntoView({block:'center',behavior:'instant'});const t=document.createTreeWalker(c,NodeFilter.SHOW_TEXT).nextNode();
      const r=document.createRange();r.setStart(t,2);r.collapse(true);const b=r.getBoundingClientRect();
      return {x:b.left,y:b.top+b.height/2};})()`);
    await mouse(codePoint);
    await frame(); await pointer(action('code'), { scroll: false });
    await waitPage('E8 code chooser', 'document.querySelector(".wysiwyg-fields[open] select[name=language]")');
    await page(`(()=>{const s=document.querySelector('.wysiwyg-fields[open] select[name=language]');
      s.value='python';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await pointer('.wysiwyg-fields[open] button[type=submit]', { scroll: false });
    await waitPage('E8 code relabel', 'document.querySelector("#viewer pre > code.language-python")');
    assert.notEqual(await exact(), before);
    await click(action('undo')); await ready();
    assert.equal(await exact(), before);
  });
  await check('E10', async () => {
    await ready(); await heading('Code and prose');
    const before = await exact();
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 059, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().collapse(h.firstChild,h.firstChild.length);})()`);
    await shortcut('Enter'); await ready();
    await pointer(action('Mermaid'), { scroll: false });
    await waitPage('E10 Mermaid dialog', 'mermaidTemplateOverlay.classList.contains("visible")');
    await pointer('[data-tpl=flowchart]', { scroll: false });
    await page(`mermaidTemplateCode.value='flowchart LR\\n  QA --> Native'`);
    await pointer('#mermaidTemplateInsertBtn', { scroll: false });
    await waitPage('E10 Mermaid inserted', `window.CustomTabs.snapshotExactEditorContent()!==${q(before)}`);
    assert.equal((await exact()).includes('QA --> Native'), true);
    await click(action('undo')); await ready();
    assert.equal(await exact(), before);
  });
  await check('S8', async () => {
    await ready(); await heading('Code and prose');
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 060, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().setBaseAndExtent(h.firstChild,0,h.firstChild,7);})()`);
    await frame(); await shortcut('B', ['ctrl']); await ready();
    assert.equal((await exact()).includes('**Passage** 060, checkpoint 01'), true);
    await shortcut('Z', ['ctrl']); await ready();
    assert.equal((await exact()).includes('**Passage** 060, checkpoint 01'), false);
  });
  await check('E11', async () => {
    await ready(); await heading('Code and prose');
    const before = await exact();
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 062, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().collapse(h.firstChild,h.firstChild.length);})()`);
    await win.webContents.imeSetComposition('仮');
    await waitPage('E11 IME guard', 'visualSurface.composing');
    assert.equal(await exact(), before);
    await win.webContents.insertText('仮');
    await page(`document.getElementById('menuBtn').focus()`);
    await waitPage('E11 IME release', '!visualSurface.composing');
    assert.equal(await exact(), before);
    receipt.inputMethod = 'CDP Electron-delivered IME composition; physical OS layout not exercised';
  });
  await check('S4', async () => {
    await ready();
    const before = await exact();
    await shortcut('S', ['ctrl']);
    await waitPage('S4 Save settled', '!hasUnsavedChanges');
    assert.equal(fs.readFileSync(fixture, 'utf8'), before);
    assert.equal(await exact(), before);
  });
  await check('S15', async () => {
    await ready(); await heading('Code and prose');
    const host = `([...viewer.querySelectorAll('p[contenteditable=true]')].find(n=>n.textContent.startsWith('Passage 061, checkpoint 01')))`;
    await page(`(()=>{const h=${host};h.scrollIntoView({block:'center',behavior:'instant'});h.focus({preventScroll:true});
      getSelection().collapse(h.firstChild,h.firstChild.length);})()`);
    await win.webContents.insertText('Q'); await ready();
    const dirty = await exact();
    await pointer(action('done'), { scroll: false });
    await waitPage('S15 dirty confirmation', 'document.querySelector("#appMessageDialog")?.open');
    await pointer('#appMessageDialog [data-dialog-choice=cancel]', { scroll: false });
    await waitPage('S15 Cancel', '!document.querySelector("#appMessageDialog")?.open');
    assert.equal(await exact(), dirty);
    await pointer(action('done'), { scroll: false });
    await waitPage('S15 discard confirmation', 'document.querySelector("#appMessageDialog")?.open');
    await pointer('#appMessageDialog [data-dialog-choice=proceed]', { scroll: false });
    await waitPage('S15 Reading', '!isEditMode');
    assert.equal(await page('hasUnsavedChanges'), false);
  });
  await check('S12', async () => {
    assert.equal(await page('isEditMode'), false);
    if (!await page('mainMenu.classList.contains("visible")')) await pointer('#menuBtn', { scroll: false });
    if (!await page('fileMenu.classList.contains("visible")')) await pointer('#fileBtn', { scroll: false });
    await pointer('#toggleNotes', { scroll: false });
    await waitPage('S12 Reading Notes', 'notesPanel.classList.contains("visible")');
    assert.equal(await page('notesPanel.classList.contains("visible")'), true);
    await page('closeNotes.focus()');
    await shortcut('Escape');
    await waitPage('S12 Notes close', '!notesPanel.classList.contains("visible")');
  });
  await check('S17', async () => {
    if (!await page('isEditMode')) await pointer('#openEditorBtn');
    await ready(); await heading('Tables');
    const before = await exact();
    const point = await page(`(()=>{const t=viewer.querySelectorAll('table')[2], c=t.querySelector('th');
      c.scrollIntoView({block:'center',inline:'start',behavior:'instant'});const r=c.getBoundingClientRect();
      return {x:r.left+10,y:r.top+r.height/2};})()`);
    await win.webContents.sendInputEvent({ type: 'mouseMoved', ...point });
    await waitPage('S17 column handle', '!!document.querySelector(".table-column-handle")');
    const handle = await page(`(()=>{const h=document.querySelector('.table-column-handle'),r=h.getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    await drag(handle, { x: handle.x + 30, y: handle.y });
    await frame();
    assert.equal(await exact(), before);
    assert.equal(await page('!!document.querySelector(".table-column-handle")'), true);
  });
  await check('E2', async () => {
    await ready(); await heading('Lists and links');
    const first = 'Bullet 008: inspect this entry before moving to the next block.';
    const last = 'Bullet 009: inspect this entry before moving to the next block.';
    const points = await page(`(()=>{const rows=[...viewer.querySelectorAll('li>span[contenteditable=true],li[contenteditable=true]')],
      a=rows.find(n=>n.textContent===${q(first)}),b=rows.find(n=>n.textContent===${q(last)});if(!a||!b)throw new Error('Missing E2 rows');
      const point=(n,offset)=>{const t=document.createTreeWalker(n,NodeFilter.SHOW_TEXT).nextNode(),r=document.createRange();
        r.setStart(t,offset);r.collapse(true);const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2};};
      a.scrollIntoView({block:'center',behavior:'instant'});const start=point(b,${last.length}),end=point(a,0);
      return {start:{x:start.x-0.5,y:start.y},end:{x:end.x+0.5,y:end.y}};})()`);
    await page(`window.manualDrag=[];for(const type of ['mousedown','mousemove','mouseup','selectionchange','focusin'])document.addEventListener(type,e=>{const s=getSelection();window.manualDrag.push({type:e.type,trusted:e.isTrusted,target:e.target?.outerHTML?.slice(0,110),active:document.activeElement?.outerHTML?.slice(0,110),anchor:s.anchorNode?.parentElement?.outerHTML?.slice(0,110),focus:s.focusNode?.parentElement?.outerHTML?.slice(0,110),offsets:[s.anchorOffset,s.focusOffset],text:s.toString().slice(0,180),highlights:CSS.highlights.size});},true);`);
    await drag(points.start, points.end); await frame();
    const state = await page(`(()=>{const s=getSelection(),r=s.getRangeAt(0);return {text:s.toString(),
      anchor:s.anchorNode?.parentElement?.textContent,focus:s.focusNode?.parentElement?.textContent,
      offsets:[s.anchorOffset,s.focusOffset],range:r.toString(),rects:r.getClientRects().length,
      events:window.manualDrag,active:document.activeElement?.outerHTML?.slice(0,140)};})()`);
    receipt.e2 = state;
    assert.equal(state.anchor, last); assert.equal(state.focus, first);
    assert.deepEqual(state.offsets, [last.length, 0]); assert.ok(state.rects >= 2);
    await screenshot(`manual-E2-selection-${zoom}.png`);
    await pointer(action('ordered'), { scroll: false }); await ready();
    const source = await exact();
    receipt.e2.source = source.slice(source.indexOf('Bullet 006'), source.indexOf('Bullet 012'));
    receipt.e2.after = await page(`(()=>{const s=getSelection();return {anchor:s.anchorNode?.parentElement?.textContent,focus:s.focusNode?.parentElement?.textContent,
      offsets:[s.anchorOffset,s.focusOffset],status:document.querySelector('#wysiwyg-surface [role=status]')?.textContent,
      events:window.manualDrag.slice(-14),blocks:visualRendered.blocks.filter(b=>b.type==='list').map(b=>({from:b.from,to:b.to,kind:b.kind,body:b.body?.textContent?.slice(0,110)}))};})()`);
    assert.equal(receipt.e2.after.anchor, last); assert.equal(receipt.e2.after.focus, first);
    assert.deepEqual(receipt.e2.after.offsets, [last.length, 0]);
    assert.ok(source.includes(`1. ${first}`) && source.includes(`2. ${last}`), receipt.e2.source);
    assert.ok(source.includes('Nested observation') && source.includes('Deeper observation'), receipt.e2.source);
    await screenshot(`manual-E2-converted-${zoom}.png`);
    await pointer(action('advanced'), { scroll: false });
    await waitPage('E2 Advanced roundtrip', 'document.activeElement===markdownEditor');
    await click('#exitEditBtn'); await ready();
    const roundtrip = await page(`(()=>{const s=getSelection();return {anchor:s.anchorNode?.parentElement?.textContent,
      focus:s.focusNode?.parentElement?.textContent,offsets:[s.anchorOffset,s.focusOffset]};})()`);
    receipt.e2.roundtrip = roundtrip;
    assert.equal(roundtrip.anchor, last); assert.equal(roundtrip.focus, first);
    assert.deepEqual(roundtrip.offsets, [last.length, 0]);
    await click(action('undo')); await ready();
  });
  const remaining = ['S1', 'S2', 'S3', 'S14'];
  for (const id of remaining) receipt.cases.push({ id, zoom, status: 'UNVERIFIED', reason: 'Not executed by this bounded native route' });
  save();
  return receipt.cases.filter(row => row.status !== 'UNVERIFIED').map(row => row.status === 'PASS');
};
