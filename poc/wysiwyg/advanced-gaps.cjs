'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const q = JSON.stringify;
const fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';
const media = {
  'markaloo-file.png': ['7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d', 109363],
  'markaloo-icon.png': ['dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989', 238151],
  'markaloo-logo.png': ['dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989', 238151],
};
const logo = '![Markaloo logo](markaloo-logo.png "Local logo")';
const diagram = '```mermaid\nflowchart LR\n  A[Reading] --> B[Visual editing] --> C[Save]\n```';
const bullet = 'Bullet 006: inspect this entry before moving to the next block.';
const step = 'Step 006: record the editing result and check Undo.';
const nested = 'Nested observation';
const table = 'Duplicate row 001, field 01, review state pending';
const wide = 'Intake row 001, field 08, review state pending';
const listGap = '- Bullet 100: inspect this entry before moving to the next block.\n\n1. Step 001';
const tableGap = '| Duplicate row 003, field 03, review state pending |\n\n| Field 01 | Field 02 | Field 03 |';
const diagramGap = diagram + '\n\n' + diagram;
const imageGap = '[local-icon]: markaloo-file.png "Local reference image"\n\n' + logo;
const gap = (label, anchor, text) => ({ label, anchor, text, kind: 'gap' });
const cases = [
  { id: 'bullet006', label: 'Bullet 006', kind: 'list', anchor: bullet, at: 5, selector: 'li', family: 'list' },
  { id: 'step006', label: 'Step 006', kind: 'list', anchor: step, at: 5, selector: 'li', family: 'list' },
  { id: 'nested', label: 'Nested observation', kind: 'list', anchor: nested, at: 4, selector: 'li', family: 'list' },
  { id: 'table-second', label: 'second duplicate table row 001 field 01', kind: 'table', anchor: table, occurrence: 2, at: 8, selector: 'td', family: 'table' },
  { id: 'table-wide', label: 'Intake row 001 middle field 08', kind: 'table', anchor: wide, at: 8, selector: 'td', family: 'table' },
  { id: 'image-alt', label: 'second logo alt', kind: 'image', anchor: logo, occurrence: 2, at: 2, selector: 'img', family: 'image' },
  { id: 'image-path', label: 'second logo path', kind: 'path', anchor: logo, occurrence: 2, old: 'markaloo-logo.png', replacement: 'markaloo-file.png', selector: 'img', family: 'image' },
  { id: 'mermaid-label', label: 'second Mermaid label', kind: 'mermaid', anchor: diagram, occurrence: 2, at: 'flowchart LR\n  A['.length, selector: '.mermaid', family: 'diagram' },
  { id: 'mermaid-body', label: 'second Mermaid body', kind: 'mermaid', anchor: diagram, occurrence: 2, old: 'A[Reading] --> B[Visual editing] --> C[Save]', replacement: 'A[Reading] --> B[Visual editing] --> C[Save] --> D[Done]', selector: '.mermaid', family: 'diagram' },
  { id: 'mermaid-invalid', label: 'second Mermaid invalid and recovery', kind: 'invalid', anchor: diagram, occurrence: 2, old: 'A[Reading] --> B[Visual editing] --> C[Save]', replacement: 'A[Reading] --> ???', selector: '.mermaid', family: 'diagram' },
  { id: 'list-gap-blank', ...gap('canonical blank between adjacent list runs', listGap, '\n\n'), canonical: true, at: listGap.indexOf('\n\n') + 1, family: 'gap' },
  { id: 'table-gap-blank', ...gap('canonical blank between duplicate tables', tableGap, '\n\n'), canonical: true, at: tableGap.indexOf('\n\n') + 1, family: 'gap' },
  { id: 'diagram-gap-blank', ...gap('canonical blank between duplicate diagrams', diagramGap, '\n\n'), canonical: true, at: diagram.length + 1, family: 'gap' },
  { id: 'image-gap-blank', ...gap('canonical blank between duplicate logos', imageGap, '\n\n'), canonical: true, at: imageGap.indexOf('\n\n') + 1, family: 'gap' },
  { id: 'list-gap-prose', ...gap('prose between adjacent list runs', listGap, '\n\nQA list gap.\n\n'), at: listGap.indexOf('\n\n') + 5, family: 'gap' },
  { id: 'table-gap-prose', ...gap('prose between duplicate tables', tableGap, '\n\nQA table gap.\n\n'), at: tableGap.indexOf('\n\n') + 6, family: 'gap' },
  { id: 'diagram-gap-prose', ...gap('prose between duplicate diagrams', diagramGap, '\n\nQA diagram gap.\n\n'), at: diagram.length + 7, family: 'gap' },
  { id: 'image-gap-prose', ...gap('prose between duplicate logos', imageGap, '\n\nQA image gap.\n\n'), at: imageGap.indexOf('\n\n') + 6, family: 'gap' },
  { id: 'history', label: 'generic Code toolbar and Ctrl history exact source', kind: 'history', anchor: 'Passage 054, checkpoint 01', family: 'history' },
];
function setup(source, item) {
  if (item.kind !== 'gap' || item.canonical) return source;
  const at = source.indexOf(item.anchor);
  assert.notEqual(at, -1, item.id + ' setup anchor');
  return source.slice(0, at) + item.anchor.replace('\n\n', item.text) + source.slice(at + item.anchor.length);
}
function occurrence(source, needle, number = 1) {
  let at = -1;
  for (let i = 0; i < number; i++) { at = source.indexOf(needle, at + 1); assert.notEqual(at, -1, `${needle}: ${number}`); }
  return at;
}
function offsets(source, item) {
  const anchor = item.kind === 'gap' && !item.canonical ? item.anchor.replace('\n\n', item.text) : item.anchor;
  const base = occurrence(source, anchor, item.occurrence || 1);
  if (item.kind === 'gap') return { at: base + item.at, end: base + item.at };
  if (item.kind === 'mermaid' && !item.old) return { at: base + item.anchor.indexOf('flowchart LR') + item.at,
    end: base + item.anchor.indexOf('flowchart LR') + item.at };
  if (item.old) {
    const at = base + item.anchor.indexOf(item.old); assert.ok(at >= base);
    return { at, end: at + item.old.length };
  }
  return { at: base + item.at, end: base + item.at };
}
function hash(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
function stats(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return { n: sorted.length, median, p95: sorted.at(-1), samples };
}
function checkManifest(directory) {
  const document = fs.readFileSync(path.join(directory, 'wysiwyg-stress.md'));
  assert.equal(document.length, 526366); assert.equal(hash(document), fixtureHash);
  for (const [name, [expected, size]] of Object.entries(media)) {
    const value = fs.readFileSync(path.join(directory, name));
    assert.equal(value.length, size); assert.equal(hash(value), expected);
  }
}
module.exports = { cases, setup, offsets, occurrence, hash, stats, fixtureHash, media, checkManifest };

async function run({ win, evidence, fixture, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot }) {
  const item = cases.find(entry => entry.id === process.env.MARKALOO_ADVANCED_CASE);
  assert.ok(item, 'Set MARKALOO_ADVANCED_CASE');
  const zoom = Number(process.env.MARKALOO_INSTALLED_140_CONTROL || 140);
  const rounds = Number(process.env.MARKALOO_ADVANCED_ROUNDS || 5);
  const canonical = process.env.MARKALOO_VISUAL_MANUAL_STRESS;
  const root = canonical ? path.dirname(canonical) : path.dirname(fixture);
  checkManifest(root);
  const initial = fs.readFileSync(fixture, 'utf8'), expectedSetup = setup(fs.readFileSync(path.join(root, 'wysiwyg-stress.md'), 'utf8'), item);
  if (process.env.MARKALOO_ADVANCED_REOPEN) assert.equal(hash(initial), process.env.MARKALOO_ADVANCED_REOPEN);
  else assert.equal(initial, expectedSetup, 'installed trial must be a fresh exact fixture/setup');
  const receipt = { id: item.id, label: item.label, family: item.family, zoom, rounds, canonical: item.kind !== 'gap' || !!item.canonical,
    initialHash: hash(initial), samples: [], verdict: 'UNVERIFIED', compositor: 'not measured' };
  const persist = () => fs.writeFileSync(path.join(evidence, 'advanced-receipt.json'), JSON.stringify(receipt, null, 2));
  const body = async label => {
    const file = `${item.id}-${label}.png`;
    await screenshot(file);
    // Screenshot capture and compositor work must settle before a timed key;
    // otherwise CDP can queue the next trusted input behind that capture.
    await frame();
    await page('new Promise(resolve=>requestIdleCallback(()=>resolve(true),{timeout:500}))');
    receipt.screenshots ||= []; receipt.screenshots.push(file);
  };
  const settle = () => waitPage('exact Advanced projection', 'visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion', 18000);
  const pos = (value, valueAt) => valueAt === 'end' ? value.length : valueAt;
  const choose = async (at, end = at) => {
    await page(`(()=>{markdownEditor.focus();markdownEditor.setSelectionRange(${at},${end});})()`);
    const selection = await page('({start:markdownEditor.selectionStart,end:markdownEditor.selectionEnd,focus:document.activeElement===markdownEditor})');
    assert.equal(selection.start, at); assert.equal(selection.end, end); assert.equal(selection.focus, true);
  };
  const raw = () => page(`(()=>{const e=markdownEditor,s=getViewerScroller();return {caret:e.selectionStart,rawLength:e.value.length,rawScroll:e.scrollTop,previewScroll:s.scrollTop,previewLeft:s.scrollLeft,generation:renderGeneration,lex:[...(window.visualAdvancedLex||[])],modes:[...(window.visualAdvancedModes||[])],scroll:editorScroll.diagnostics(),toc:document.querySelector('#toc .active')?.textContent??null};})()`);
  const target = async (needle, type, index = 0) => {
    const selector = type === 'img' ? 'img' : type === '.mermaid' ? '.mermaid' : type === 'td' ? 'table' : type === 'li' ? 'li' : 'p';
    const expression = type === 'img' ? `Array.from(viewer.querySelectorAll('img')).filter(n=>n.getAttribute('alt')?.includes('Markaloo logo'))[${index}]` :
      type === '.mermaid' ? `viewer.querySelectorAll('.mermaid')[${index}]` :
      type === 'td' ? `viewer.querySelectorAll('table')[${index === 2 ? 1 : 2}].rows[1].cells[${index === 2 ? 0 : 7}]` :
      type === 'li' ? `Array.from(viewer.querySelectorAll('li')).find(n=>n.childNodes[0]?.textContent===${q(needle)}||n.querySelector('[data-wysiwyg-list-host]')?.textContent===${q(needle)})` :
      `Array.from(viewer.querySelectorAll('p')).find(n=>n.textContent.includes(${q(needle)}))`;
    return page(`(()=>{const n=${expression};if(!n)throw new Error(${q(type + ':' + needle)});n.scrollIntoView({block:'center',behavior:'instant'});window.qaTarget=n;window.qaUnrelated=viewer.querySelector('h1');return {tag:n.tagName,text:n.textContent?.slice(0,110),alt:n.getAttribute?.('alt'),src:n.getAttribute?.('src'),svg:!!n.querySelector?.('svg'),html:n.outerHTML?.slice(0,180)};})()`);
  };
  const after = async () => page(`(()=>{const t=window.qaTarget;return {same:t?.isConnected&&viewer.contains(t),heading:window.qaUnrelated===viewer.querySelector('h1'),text:t?.textContent?.slice(0,140),alt:t?.getAttribute?.('alt'),src:t?.getAttribute?.('src'),resolved:t?.src,svg:!!t?.querySelector?.('svg'),diagram:t?.dataset?.mermaidSrc};})()`);
  const waitPreview = async (item, before, expected, kind) => {
    if (kind === 'invalid') {
      await waitPage('invalid diagram fallback', `visualRendered?.source===${q(expected)}&&!readingRenderCompletion`, 18000);
      await page(`window.qaTarget=viewer.querySelectorAll('.mermaid')[1]`);
      return;
    }
    if (kind === 'gap' && item.canonical) {
      await waitPage('canonical Q preview', `visualRendered?.source===${q(expected)}&&!readingRenderCompletion&&(()=>{const w=document.createTreeWalker(viewer,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(/(^|\\n)Q(\\n|$)/.test(n.data))return true;return false;})()`, 18000);
      return;
    }
    if (kind === 'mermaid') {
      await waitPage('diagram preview', `visualRendered?.source===${q(expected)}&&!readingRenderCompletion&&window.qaTarget?.querySelector('svg')&&window.qaTarget.dataset.mermaidSrc.includes(${q(item.replacement ? 'D[Done]' : 'QReading')})`, 18000);
      return;
    }
    await waitPage('exact preview', `visualRendered?.source===${q(expected)}&&!readingRenderCompletion`, 18000);
    if (kind === 'path') await waitPage('second logo rendered path', `window.qaTarget?.getAttribute('src')?.includes('markaloo-file.png')&&window.qaTarget.complete&&window.qaTarget.naturalWidth>0`, 18000);
    if (kind === 'image') await waitPage('second logo rendered alt', `window.qaTarget?.getAttribute('alt')===${q('QMarkaloo logo')}`, 18000);
    if (kind === 'table' || kind === 'list' || kind === 'gap') {
      const text = kind === 'gap' ? (item.canonical ? 'Q' : 'QA ' + item.id.split('-')[0] + ' gap.') : item.anchor;
      if (kind === 'gap' && item.canonical) return;
      const expectedText = kind === 'gap' ? text.slice(0, item.at - (item.anchor.indexOf('\n\n') + 2)) + 'Q' + text.slice(item.at - (item.anchor.indexOf('\n\n') + 2)) :
        item.anchor.slice(0, item.at) + 'Q' + item.anchor.slice(item.at);
      if (kind === 'gap') await waitPage('marked gap preview', `window.qaTarget?.textContent===${q(expectedText)}`, 18000);
      else {
        try { await waitPage('target preview', `window.qaTarget?.textContent?.includes(${q(expectedText)})`, 18000); }
        catch (error) {
          receipt.previewFailure = { expectedText, target: await after(), blocks: await page(`visualRendered.blocks.filter(b=>b.type===${q(item.kind)}).slice(0,4).map(b=>({from:b.from,to:b.to,text:b.body.textContent.slice(0,100)}))`) };
          throw error;
        }
      }
    }
  };
  const undo = async () => { await shortcut('Z', 'ctrl'); await settle(); };
  const redo = async () => { await shortcut('Y', 'ctrl'); await settle(); };
  const save = async expected => {
    await page('saveButton.click()');
    await waitPage('saved exact disk', `!hasUnsavedChanges`, 18000);
    assert.equal(fs.readFileSync(fixture, 'utf8'), expected);
    return hash(fs.readFileSync(fixture));
  };
  try {
    await open(fixture, 'Markaloo Visual Stress Document');
    await page(`zoomLevel=${zoom};updateZoom()`);
    await settle();
    if (process.env.MARKALOO_ADVANCED_REOPEN) {
      const disk = fs.readFileSync(fixture);
      assert.equal(await exact(), disk.toString('utf8'));
      assert.equal(hash(disk), process.env.MARKALOO_ADVANCED_REOPEN);
      receipt.verdict = 'PASS'; receipt.reopenedHash = hash(disk); await body('reopened'); persist(); return [true];
    }
    receipt.scale = await page('({zoom:zoomLevel,css:getComputedStyle(viewer).zoom,dpr:devicePixelRatio,screen:[screen.width,screen.height],viewport:visualViewport.scale})');
    assert.equal(receipt.scale.zoom, zoom);
    assert.equal(receipt.scale.css, String(zoom / 100));
    assert.ok(Math.abs(receipt.scale.dpr - 1) < .02);
    if (item.kind === 'history') {
      const states = [await exact()];
      for (const marker of ['Passage 054, checkpoint 01', 'Passage 055, checkpoint 01', 'Passage 056, checkpoint 01']) {
        await page(`(()=>{const n=[...viewer.querySelectorAll('p')].find(n=>n.textContent.includes(${q(marker)}));n.scrollIntoView({block:'center',behavior:'instant'});n.focus();const t=document.createTreeWalker(n,NodeFilter.SHOW_TEXT).nextNode();getSelection().setBaseAndExtent(t,2,t,2);})()`);
        await pointer(action('code'), { scroll: false });
        await waitPage('generic picker', `document.querySelector('#wysiwyg-field-title')?.textContent==='Create code block'`);
        await page(`(()=>{const d=document.querySelector('.wysiwyg-fields');d.querySelector('select').value='';d.querySelector('button[type=submit]').click();})()`);
        await settle(); states.push(await exact()); assert.notEqual(states.at(-1), states.at(-2));
      }
      const before = states[2], applied = states[3];
      await pointer(action('undo'), { scroll: false }); await settle(); assert.equal(await exact(), before);
      await pointer(action('redo'), { scroll: false }); await settle(); assert.equal(await exact(), applied);
      await undo(); assert.equal(await exact(), before);
      await redo(); assert.equal(await exact(), applied);
      const start = Date.now();
      for (let i = 0; i < 3; i++) await shortcut('Z', 'ctrl');
      await settle(); assert.equal(await exact(), states[0]);
      for (let i = 0; i < 3; i++) await shortcut('Y', 'ctrl');
      await settle(); assert.equal(await exact(), states[3]);
      receipt.rapidMs = Date.now() - start; receipt.savedHash = await save(states[3]);
      receipt.verdict = 'PASS'; persist(); return [true];
    }
    const anchor = item.kind === 'gap' && !item.canonical ? item.anchor.replace('\n\n', item.text) : item.anchor;
    const base = occurrence(initial, anchor, item.occurrence || 1);
    if (item.kind === 'gap' && item.canonical) {
      assert.equal(initial, fs.readFileSync(path.join(root, 'wysiwyg-stress.md'), 'utf8'));
      assert.equal(initial.slice(base + item.at - 1, base + item.at + 1), '\n\n');
    }
    if (item.kind === 'gap' && !item.canonical) assert.equal(initial.slice(base, base + anchor.length), anchor);
    const initialTarget = item.kind === 'gap' ? (item.canonical ? '## ' : item.text.trim()) :
      item.kind === 'table' ? item.anchor : item.kind === 'list' ? item.anchor : item.kind === 'mermaid' || item.kind === 'invalid' ? '' : 'Markaloo logo';
    if (item.kind === 'gap' && item.canonical) await page(`(()=>{const h=[...viewer.querySelectorAll('h2')].find(n=>n.textContent===${q(item.id.startsWith('list') ? 'Lists and links' : item.id.startsWith('table') ? 'Tables' : item.id.startsWith('diagram') ? 'Diagrams' : 'Images')});h.scrollIntoView({block:'center',behavior:'instant'});})()`);
    else await target(initialTarget, item.selector, item.kind === 'table' ? (item.id === 'table-second' ? 2 : 3) : item.occurrence ? item.occurrence - 1 : 0);
    await pointer(action('advanced'), { scroll: false });
    await waitPage('Advanced', 'advancedSequence===fileOpenSequence&&editorPanel.getClientRects().length');
    await waitPage('Advanced input and projection ready', `editorPanel.classList.contains('visual-advanced-input-ready')&&visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()&&!readingRenderCompletion`, 18000);
    if (item.kind === 'gap' && item.canonical) await page(`window.qaTarget=null`);
    else if (item.kind !== 'gap') await target(initialTarget, item.selector, item.kind === 'table' ? (item.id === 'table-second' ? 2 : 3) : item.occurrence ? item.occurrence - 1 : 0);
    else await target(item.text.trim(), 'p');
    await body('before');
    const first = await raw();
    receipt.entry = { generation: first.generation, scroll: first.scroll, target: await after() };
    for (let round = 1; round <= rounds; round++) {
      if (round > 1 && item.kind !== 'gap') await target(initialTarget, item.selector,
        item.kind === 'table' ? (item.id === 'table-second' ? 2 : 3) : item.occurrence ? item.occurrence - 1 : 0);
      if (round > 1 && item.kind === 'gap' && !item.canonical) await target(item.text.trim(), 'p');
      const source = await exact(), at = offsets(source, item);
      const inserted = item.replacement ?? 'Q';
      const expected = source.slice(0, at.at) + inserted + source.slice(at.end);
      const generation = (await raw()).generation;
      if (item.kind === 'gap' && item.canonical) receipt.seamBefore = await page(`(()=>{const s=${q(source)},at=${at.at},seam=advancedSeamEdit(visualRendered,${q(expected)}),slot=seam&&projectedImageInsertionSlot(seam.left,seam.right,null);return {seam,slot:slot&&{parent:slot.parent?.outerHTML.slice(0,100),reference:slot.reference?.outerHTML.slice(0,100),left:slot.left?.outerHTML.slice(0,100),right:slot.right?.outerHTML.slice(0,100)},right:seam&&{parent:seam.right.body.parentElement?.outerHTML.slice(0,100),outer:(readingDiagramWrappers.get(seam.right.body)??readingGeneratedContainers.get(seam.right.body)?.wrapper??seam.right.body).parentElement?.outerHTML.slice(0,100)},blocks:visualRendered.blocks.filter(b=>Math.abs(b.from-at)<150||Math.abs(b.to-at)<150).map(b=>({type:b.type,from:b.from,to:b.to,tag:b.body.tagName,text:b.body.textContent.slice(0,80)})),between:s.slice(at-65,at+65)};})()`);
      await page('window.visualAdvancedLex=[];window.visualAdvancedModes=[]');
      await choose(at.at, at.end);
      await frame();
      await page(`window.qaInput=[];if(!window.qaInputInstalled){window.qaInputInstalled=true;for(const [type,capture] of [['beforeinput',true],['input',true],['input',false]])markdownEditor.addEventListener(type,()=>window.qaInput.push({type,capture,t:performance.now()}),capture);}`);
      const start = Date.now();
      await win.webContents.insertText(inserted);
      const rawMs = Date.now() - start;
      const afterRaw = await raw();
      const input = await page('window.qaInput.slice()');
      assert.equal(await exact(), expected);
      try { await waitPreview(item, source, expected, item.kind); }
      catch (error) {
        receipt.failedProjection = await page(`({generation:renderGeneration,lex:window.visualAdvancedLex,ready:editorScroll.diagnostics(),blocks:visualRendered.blocks.filter(b=>b.type===${q(item.kind)}).slice(0,4).map(b=>({from:b.from,to:b.to,tag:b.body.tagName,connected:b.body.isConnected,text:b.body.textContent.slice(0,120)}))})`);
        throw error;
      }
      const previewMs = Date.now() - start;
      const observed = await raw(), mounted = await after();
      receipt.current = { round, observed, mounted }; persist();
      assert.equal(observed.generation - generation, 1);
      if (['list', 'table', 'image', 'path', 'gap'].includes(item.kind) && !(item.kind === 'gap' && item.canonical)) {
        assert.equal(mounted.same, true);
        assert.equal(observed.lex.some(size => size > 100000), false);
      }
      if (item.kind === 'mermaid' || item.kind === 'invalid') {
        assert.equal(mounted.heading, true);
        assert.equal(observed.lex.some(size => size > 100000), false);
      }
      if (item.kind === 'gap' && item.canonical) {
        if (!observed.modes.includes('seam-local')) receipt.seamFailure = await page(`(()=>{const s=${q(source)},at=${at.at};return {seam:advancedSeamEdit(visualRendered,${q(expected)}),blocks:visualRendered.blocks.filter(b=>Math.abs(b.from-at)<300||Math.abs(b.to-at)<300).map(b=>({type:b.type,from:b.from,to:b.to,tag:b.body.tagName,text:b.body.textContent.slice(0,80)}))};})()`);
        assert.equal(observed.modes.includes('seam-local'), true);
        assert.equal(observed.lex.some(size => size > 100000), false);
      }
      const row = { round, cold: round === 1, rawMs, previewMs, input, generation: observed.generation - generation,
        lex: observed.lex, modes: observed.modes, mounted, caret: observed.caret, rawScroll: observed.rawScroll, previewScroll: observed.previewScroll,
        scroll: observed.scroll, sourceHash: hash(expected) };
      receipt.samples.push(row); persist();
      if (round === 1) await body('edited');
      await undo(); assert.equal(await exact(), source);
      if (item.kind === 'path') {
        await page(`window.qaTarget=Array.from(viewer.querySelectorAll('img')).filter(n=>n.getAttribute('alt')?.includes('Markaloo logo'))[1]`);
        await waitPage('restored logo path', `window.qaTarget?.getAttribute('src')?.includes('markaloo-logo.png')`, 18000);
      }
      if (item.kind === 'invalid') {
        await page(`window.qaTarget=viewer.querySelectorAll('.mermaid')[1]`);
        await waitPage('recovered SVG', `!!window.qaTarget?.querySelector('svg')&&!window.qaTarget.querySelector('[aria-roledescription=error]')`, 18000);
      }
      if (round === 1) await body('undo');
      await redo(); assert.equal(await exact(), expected);
      if (round === 1 && item.family !== 'history') {
        row.savedHash = await save(expected);
        assert.equal(hash(fs.readFileSync(fixture)), row.savedHash);
      }
      await undo(); assert.equal(await exact(), source);
      if (item.kind === 'mermaid' || item.kind === 'invalid') await settle();
      await frame();
    }
    receipt.raw = stats(receipt.samples.map(row => row.rawMs));
    receipt.preview = stats(receipt.samples.map(row => row.previewMs));
    assert.ok(receipt.raw.p95 <= 200); assert.ok(receipt.preview.p95 <= 600);
    receipt.verdict = 'PASS'; persist(); return [true];
  } catch (error) {
    receipt.verdict = 'FAIL'; receipt.error = error.stack; persist();
    await body('failure'); console.error(error); return [false];
  }
}
module.exports.run = run;
