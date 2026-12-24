'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const q = JSON.stringify;
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

module.exports = async ({ win, evidence, fixture, action, open, page, frame, waitPage, pointer, shortcut, exact, screenshot }) => {
  const bytes = fs.readFileSync(fixture), source = bytes.toString('utf8');
  assert.equal(bytes.length, 526366);
  assert.equal(hash(fixture), 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300');
  const assets = {};
  for (const [name, size, digest] of [
    ['markaloo-file.png', 109363, '7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d'],
    ['markaloo-icon.png', 238151, 'dc9000006510aa46fd5dddeB6eed1cf1103a6c188db780131493e0c76823f989'.toLowerCase()],
    ['markaloo-logo.png', 238151, 'dc9000006510aa46fd5dddeB6eed1cf1103a6c188db780131493e0c76823f989'.toLowerCase()],
  ]) {
    const file = path.join(path.dirname(fixture), name);
    assert.equal(fs.statSync(file).size, size);
    assert.equal(hash(file), digest);
    assets[name] = { bytes: size, sha256: digest };
  }
  await open(fixture, 'Markaloo Visual Stress Document');
  const zoom = process.env.MARKALOO_INSTALLED_140_CONTROL === '100' ? 100 : 140;
  await page(`zoomLevel=${zoom}; updateZoom()`);
  await frame();
  const scale = await page(`({zoom:zoomLevel,css:getComputedStyle(viewer).zoom,dpr:devicePixelRatio,
    viewport:visualViewport.scale,width:innerWidth,height:innerHeight,screen:[screen.width,screen.height]})`);
  assert.equal(scale.zoom, zoom);
  assert.equal(scale.css, String(zoom / 100));
  assert.ok(Math.abs(scale.dpr - zoom / 100) < 0.02);
  const report = { fixture: { file: fixture, bytes: bytes.length, sha256: hash(fixture), assets }, scale,
    compositor: 'not independently measured; DOM/RAF and captured screenshots are separate', samples: [] };
  const stamp = () => fs.writeFileSync(path.join(evidence, 'perf-140.json'), JSON.stringify(report, null, 2));
  const ready = `!readingRenderCompletion && visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()`;
  const wait = (label, predicate) => waitPage(label, `(${ready}) && (${predicate})`, 24000);
  await page(`(async()=>{const module=await import('marked'); window.perf140Lex=[];
    for(const Lexer of new Set([marked.Lexer,module.Lexer])) { const lex=Lexer.prototype.lex;
      Lexer.prototype.lex=function(text,...rest){window.perf140Lex.push(text.length); return lex.call(this,text,...rest);};}
  })()`);
  const timed = async (label, operation, predicate) => {
    const start = Date.now();
    const generation = await page('renderGeneration');
    await page('window.perf140Lex=[]');
    await page(`(() => { window.perf140Start=performance.now(); window.perf140Raf=null; window.perf140Paint=null;
      const watch=()=>{if (${predicate}) {window.perf140Raf=performance.now()-window.perf140Start;
        requestAnimationFrame(()=>window.perf140Paint=performance.now()-window.perf140Start);}
        else if(performance.now()-window.perf140Start<12000) requestAnimationFrame(watch);}; requestAnimationFrame(watch); })()`);
    await operation();
    await wait(label, predicate);
    const observed = Date.now() - start;
    await waitPage(`${label}: RAF`, 'window.perf140Raf != null && window.perf140Paint != null');
    const frame = await page('({raf:window.perf140Raf,after:window.perf140Paint})');
    const detail = await page(`({generation:renderGeneration-${generation},lex:window.perf140Lex,
      validation:document.querySelector('#wysiwyg-surface [role=status]')?.dataset.validation})`);
    if (label !== 'Advanced table raw edit') {
      assert.equal(detail.generation, 0, `${label} must not render the document`);
      if (!['middle bullet off', 'middle ordered on'].includes(label)) {
        assert.ok(detail.lex.every(length => length < bytes.length * 0.95), `${label} must not lex the whole document`);
      }
    } else {
      assert.equal(detail.generation, 1, 'a local Advanced raw edit advances its generation without replacing the table');
      assert.ok(detail.lex.every(length => length < 10000), 'Advanced table raw edit must lex only its table');
    }
    const screenshotStart = Date.now();
    await screenshot(`perf-140-${label.replaceAll(' ', '-')}.png`);
    report.samples.push({ label, observed, ...frame, ...detail, screenshot: Date.now() - screenshotStart });
    stamp();
  };
  const select = async (expression, offset, end = offset) => {
    await page(`(() => { const host=${expression}; if (!host?.isContentEditable) throw new Error('No writable host');
      host.scrollIntoView({block:'center',behavior:'instant'}); host.focus({preventScroll:true});
      const text=host.firstChild; getSelection().setBaseAndExtent(text ?? host,${offset},text ?? host,${end});
    })()`);
    await frame();
  };
  const at = source.indexOf('Duplicate target: review this block without touching its identical neighbor.',
    source.indexOf('## Middle checkpoint'));
  assert.ok(at > 0);
  const prose = `visualRendered.blocks.find(b=>b.from===${at})?.body`;
  await select(prose, 'Duplicate target: review this block without touching its identical neighbor.'.length);
  await shortcut('Enter');
  await waitPage('cold paragraph gap', `!!viewer.querySelector('.wysiwyg-gap')`);
  await timed('cold paragraph first key', () => win.webContents.insertText('Q'),
    `document.activeElement?.textContent==='Q'`);
  await page(`window.perf140Items=()=>{const b=visualRendered.blocks,s=b.findIndex(x=>x.type==='heading'&&x.body.textContent==='Lists and links');
    const e=b.findIndex((x,i)=>i>s&&/^H[12]$/.test(x.body.tagName)); return b.slice(s+1,e).filter(x=>x.type==='list').flatMap(x=>[...x.body.querySelectorAll('li')]);};
    window.perf140Host=(text)=>{const item=perf140Items().find(i=>
      [...i.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE||n.matches?.('span[contenteditable=true]'))
        .map(n=>n.textContent).join('').trim()===text);
      return item?.isContentEditable?item:item?.querySelector(':scope > span[contenteditable=true]');}; void 0`);
  const nested = 'Nested observation';
  await page(`window.perf140NestedIndex=perf140Items().indexOf(perf140Host(${q(nested)}).closest('li'));
    window.perf140Nested=()=>{const item=perf140Items()[perf140NestedIndex];
      return item?.isContentEditable?item:item?.querySelector(':scope > span[contenteditable=true]');}; void 0`);
  const host = 'window.perf140Nested()';
  await select(host, 0, nested.length - 1);
  await page(`window.perf140Events=[]; viewer.addEventListener('beforeinput',e=>perf140Events.push([e.isTrusted,e.inputType,e.target===document.activeElement]),true)`);
  await shortcut('Backspace');
  try { await wait('nested row leaves one character', `(${host})?.textContent==='n'`); }
  catch (error) {
    console.log('NESTED STATE', await page(`({text:(${host})?.textContent,focus:document.activeElement?.textContent,
      selection:getSelection().toString(),events:perf140Events,source:window.CustomTabs.snapshotExactEditorContent().includes('Nested observation')})`));
    throw error;
  }
  await select(host, 1);
  await timed('mapped list last Backspace', () => shortcut('Backspace'), `(${host})?.textContent===''`);
  await timed('mapped list first key', () => win.webContents.insertText('R'), `(${host})?.textContent==='R'`);
  await timed('mapped list insert', () => win.webContents.insertText('X'), `(${host})?.textContent==='RX'`);
  const bullet = 'Bullet 050: inspect this entry before moving to the next block.';
  const flat = `perf140Host(${q(bullet)})`;
  await select(flat, bullet.length);
  try { await timed('add new bullet', () => shortcut('Enter'), `document.activeElement?.isContentEditable &&
    document.activeElement.closest('li') && document.activeElement.textContent===''`); }
  catch (error) {
    console.log('BULLET STATE', await page(`({focus:document.activeElement?.tagName,text:document.activeElement?.textContent,
      selection:getSelection().toString(),source:window.CustomTabs.snapshotExactEditorContent().includes('Bullet 050'),events:perf140Events,
      warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent})`));
    throw error;
  }
  await timed('new bullet first key', () => win.webContents.insertText('B'), `document.activeElement?.textContent==='B'`);
  await select(flat, bullet.length);
  try { await timed('middle bullet off', () => pointer(action('bullet'), { scroll: false }),
    `document.activeElement?.tagName==='P' && document.activeElement.textContent===${q(bullet)}`); }
  catch (error) { throw error; }
  await timed('middle ordered on', () => pointer(action('ordered'), { scroll: false }),
    `document.activeElement?.closest('li')?.parentElement.tagName==='OL'`);
  await select(`perf140Host(${q(bullet)})`, bullet.length);
  await timed('ordered Enter', () => shortcut('Enter'),
    `document.activeElement?.closest('li') && document.activeElement.textContent===''`);
  await timed('ordered Enter typing', () => win.webContents.insertText('M'), `document.activeElement?.textContent==='M'`);
  const table = `visualRendered.blocks.find(b=>b.type==='table')?.body`;
  await page(`(() => { const t=${table}; if(!t) throw new Error('No mounted table'); t.scrollIntoView({block:'center',behavior:'instant'});
    window.perf140Table=t; })()`);
  await frame();
  const advanced = Date.now();
  await page('window.perf140PointerStart=performance.now()');
  await pointer(action('advanced'), { scroll: false });
  await waitPage('Advanced visible input', 'document.querySelector("#editorPanel").getClientRects().length');
  const visible = Date.now() - advanced;
  await waitPage('Advanced focused input', 'document.activeElement===markdownEditor');
  const focus = Date.now() - advanced;
  assert.ok(focus < 1500, `raw focus exceeded the 140% budget: ${focus}ms`);
  assert.equal(await page('markdownEditor.getClientRects().length > 0'), true);
  report.samples.push({ label: 'Advanced click to visible input', observed: visible, focus });
  await screenshot('perf-140-advanced.png');
  assert.equal(await page(`(()=>{const item=perf140Host(${q(bullet)})?.closest('li'), r=item?.getBoundingClientRect(),
    v=viewer.getBoundingClientRect(); return !!r&&r.bottom>v.top&&r.top<v.bottom;})()`), true,
    'Advanced keeps the current list visible in Preview');
  const raw = await exact(), tableAt = raw.indexOf('Duplicate row 001, field 01, review state pending');
  assert.ok(tableAt > 0);
  await page(`markdownEditor.setSelectionRange(${tableAt},${tableAt + 'Duplicate'.length}); markdownEditor.focus()`);
  await timed('Advanced table raw edit', () => win.webContents.insertText('Changed'),
    `viewer.querySelector('td')?.textContent.startsWith('Changed') && viewer.querySelector('table')===window.perf140Table`);
  stamp();
  return [true];
};
