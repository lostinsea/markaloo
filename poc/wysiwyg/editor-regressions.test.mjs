import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { Lexer, Parser, defaults } from 'marked';
import { TextSelection } from 'prosemirror-state';
import { createSession, plainProse } from './source.mjs';
import { commands } from './commands.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
function between(source, start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
const surface = read('./markaloo.mjs'), formatting = read('../../src/inline-formatting.js'), renderer = read('../../src/renderer.js');
const preload = read('../../src/main-preload.js');
const scroll = read('../../src/editor-scroll.js');
const visualCss = read('./markaloo.css');
const doubleClick = between(surface, 'function tableWordDoubleClick(', 'function matchesProse(');
const whole = between(formatting, '  function planVisualCellInput(', '  function visualFrameSource(');
const submit = between(surface, '  function submitRange(', '  const projectsProse');
const advanced = between(renderer, 'function renderAdvancedPlacement(', 'function startAdvancedPlacement(');
const listTemplate = () => {
  const template = { content: { children: [] } };
  Object.defineProperty(template, 'innerHTML', { set(html) {
    const stack = [template.content];
    for (const match of html.matchAll(/<(\/?)([a-z][\w-]*)\b[^>]*>/gi)) {
      if (match[1]) { stack.pop(); continue; }
      const node = { tagName: match[2].toUpperCase(), children: [] };
      stack.at(-1).children.push(node);
      if (node.tagName !== 'INPUT' && node.tagName !== 'HR') stack.push(node);
    }
    template.content.firstElementChild = template.content.children[0];
  } });
  return template;
};

test('140 editor source controls remain independently executable', () => {
  assert.equal(typeof doubleClick, 'string');
  assert.equal(typeof whole, 'string');
  assert.equal(typeof submit, 'string');
  assert.equal(typeof advanced, 'string');
});

test('R1 table cells retain identical whitespace before and after editable focus', () => {
  const selector='table[data-wysiwyg-table] > :is(thead, tbody, tfoot) > tr > :is(td, th):not(:has(pre))';
  const from=visualCss.indexOf(selector);
  assert.ok(from>=0);
  assert.match(visualCss.slice(from,visualCss.indexOf('}',from)+1),/white-space: break-spaces/);
  assert.doesNotMatch(selector,/\[contenteditable/);
  assert.match(visualCss,/Native anchoring can jump to the bottom of a tall table/);
  assert.match(surface,/if \(block\.kind === 'Table'\) markVisualTable\(root\)/);
  assert.match(surface,/if \(entry\.type === 'table' && block\.kind === 'Table'\) markVisualTable\(entry\.body\)/);
  assert.match(surface,/table\.setAttribute\('data-wysiwyg-table', ''\)/);
  assert.match(surface,/table\.removeAttribute\('data-wysiwyg-table'\)/);
  assert.match(surface,/if \(!visualTables\.delete\(table\)\) return/);
  assert.match(surface,/for \(const table of visualTables\) if \(!viewer\.contains\(table\)\) unmarkVisualTable\(table\)/);
});

test('R1 mapped nowrap policy survives focus and raw HTML tables stay unmarked', () => {
  assert.match(visualCss,/:not\(code, td, th\)\[contenteditable="true"\]/);
  assert.match(visualCss,/table\[data-wysiwyg-table\]:not\(\.wrap-anyway, \.table-manually-sized\)[^{]+\{\s*white-space: pre;/);
  assert.match(visualCss,/table\[data-wysiwyg-table\] >[^{]+\{\s*white-space: break-spaces;/);
  assert.match(visualCss,/table\[data-wysiwyg-table\]\.wrap-anyway[^{]+\{\s*white-space: break-spaces;/);
  assert.doesNotMatch(visualCss,/>\s*#viewer\s+:is\(td, th\):not\(:has\(pre\)\)/);
  assert.match(surface,/if \(entry\.type === 'table'\) \{\s*if \(block\.kind === 'Table'\) markVisualTable\(root\)/);
  assert.match(surface,/if \(table\) \{ markVisualTable\(table\); addKeyboardTable\(table\); \}/);
});

test('R1 detached contextual tables are released but mounted replacements stay marked', () => {
  const method=between(surface,'  function unmarkVisualTable(','  function addKeyboardTable(');
  const marked=new Set(),notes=[];
  const old={removeAttribute:(name)=>notes.push(['old',name])},live={removeAttribute:(name)=>notes.push(['live',name])};
  marked.add(old);marked.add(live);
  const context=vm.createContext({visualTables:marked,viewer:{contains:table=>table===live},
    callbacks:{noteAttribute:(table,name)=>notes.push([table===old?'old-note':'live-note',name])}});
  vm.runInContext(`${method}\nglobalThis.run=pruneVisualTables;globalThis.unmark=unmarkVisualTable;`,context);
  context.run();
  assert.equal(marked.has(old),false);assert.equal(marked.has(live),true);
  assert.deepEqual(notes,[['old','data-wysiwyg-table'],['old-note','data-wysiwyg-table']]);
  context.unmark(old);
  assert.equal(notes.length,2);
  assert.match(surface,/for \(const table of keyboardTables\.keys\(\)\) \{\s*if \(!viewer\.contains\(table\)\) retireKeyboardTable\(table\);\s*\}\s*pruneVisualTables\(\)/);
});

test('140 word double-click selects painted text but not table padding', () => {
  const range = { collapsed: false, startContainer: {}, endContainer: {}, toString: () => 'Beta',
    getClientRects: () => [{ left: 10, top: 10, width: 20, height: 10, right: 30, bottom: 20 }] };
  const selection = { rangeCount: 1, getRangeAt: () => range };
  const cell = { contains: () => true };
  const context = vm.createContext({ Node: { TEXT_NODE: 3 }, document: { caretPositionFromPoint: () => null } });
  vm.runInContext(`${doubleClick}\nglobalThis.run=tableWordDoubleClick;`, context);
  assert.equal(context.run({ detail: 2, clientX: 20, clientY: 15 }, cell, selection), true);
  assert.equal(context.run({ detail: 2, clientX: 80, clientY: 15 }, cell, selection), false);
  assert.equal(context.run({ detail: 1, clientX: 20, clientY: 15 }, cell, selection), false);
});

test('native 140 table word selection excludes Blink trailing whitespace', () => {
  const text = { nodeType: 3 };
  let end = 10, selected;
  const word = { collapsed: false, startContainer: text, endContainer: text, startOffset: 0, endOffset: 10,
    toString: () => 'Duplicate ', setEnd(node, offset) { end = offset; },
    getClientRects: () => [{ left: 10, top: 10, width: 20, height: 10, right: 30, bottom: 20 }] };
  const context = vm.createContext({ Node: { TEXT_NODE: 3 }, document: { caretPositionFromPoint: () => null } });
  const cell = { contains: () => true };
  vm.runInContext(`${doubleClick}\nglobalThis.run=tableWordDoubleClick;`, context);
  assert.equal(context.run({ detail: 2, clientX: 20, clientY: 15 }, cell,
    { rangeCount: 1, getRangeAt: () => word, setBaseAndExtent: (a, b, c, d) => { selected = [a, b, c, d]; } }), true);
  assert.equal(end, 9); assert.deepEqual(selected, [text, 0, text, 9]);
});

test('140 whole-cell deletion clears list frames and keeps an empty-root caret', () => {
  let cleared = false;
  const child = { copy: { nodeType: 3, data: 'Beta' }, start: 1, end: 5 };
  const shape = { top: { children: [child], end: 8 }, root: { replaceChildren() { cleared = true; } }, groups: [] };
  const context = vm.createContext({ Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }, isCellList: () => false });
  vm.runInContext(`${whole}\nglobalThis.run=planVisualCellInput;`, context);
  const result = context.run(shape, 0, 8, 'deleteContentForward', null, () => assert.fail('whole deletion must not encode text'));
  assert.equal(result.whole, true);
  assert.equal(result.newSource, '');
  assert.deepEqual(Array.from(result.caret.path), []);
  assert.equal(result.caret.offset, 0);
  assert.equal(cleared, true);
});

test('140 whole-cell deletion preserves unselected images, comments and breaks', () => {
  const context = vm.createContext({ Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }, isCellList: () => false });
  vm.runInContext(`${whole}\nglobalThis.run=planVisualCellInput;`, context);
  for (const leaf of [
    { copy: { nodeType: 1, nodeName: 'IMG' }, start: 0, end: 2 },
    { copy: { nodeType: 8 }, start: 0, end: 1 },
    { copy: { nodeType: 1, nodeName: 'BR' }, start: 5, end: 7 },
    { copy: { nodeType: 1, nodeName: 'SPAN' }, start: 0, end: 2 },
    { copy: { nodeType: 1, nodeName: 'A' }, start: 0, end: 2 },
  ]) {
    const text = { copy: { nodeType: 3, data: 'Beta' }, start: 2, end: 6 };
    const children = leaf.start < 2 ? [leaf, text] : [text, leaf];
    const shape = { top: { children, end: 8 }, root: {}, groups: [] };
    // The early whole-cell branch must fall through; this fake has no text
    // unit provenance, so the ordinary ranged-delete path returns null.
    assert.equal(context.run(shape, 2, 6, 'deleteContentBackward', null, () => null), null);
  }
});

test('140 typing at former empty list boundary inserts before its BR and trailing prose', () => {
  const text=whole;
  const context=vm.createContext({Node:{TEXT_NODE:3,ELEMENT_NODE:1},isCellList:node=>node?.nodeName==='UL',
    cellBreak:fragment=>fragment?.tag==='BR',visualFrameSource:fragment=>({from:fragment.from,to:fragment.to})});
  vm.runInContext(`${text}\nglobalThis.run=planVisualCellInput;`,context);
  const doc={createTextNode:data=>({nodeType:3,data}),createRange:()=>{const r={collapse(){},setStart(n,o){this.startContainer=n;this.startOffset=o;}};return r;}};
  const root={ownerDocument:doc,childNodes:[],normalize(){},append(n){this.childNodes.push(n);n.parentNode=this;}};
  const list={nodeName:'UL'}, br={nodeName:'BR',previousSibling:{nodeName:'UL'},nextSibling:{nodeType:3},parentNode:root};
  const boundary={copy:br,start:10,end:12,fragment:{tag:'BR',from:8,to:12}};
  const top={copy:root,children:[boundary]};
  br.before=node=>{root.childNodes.splice(root.childNodes.indexOf(br),0,node);node.parentNode=root;};
  root.childNodes=[list,br,{nodeType:3}];
  const shape={root,top,groups:[]};
  const result=context.run(shape,10,10,'insertText','!',()=> '!');
  assert.equal(result.from,8);assert.equal(result.to,8);assert.equal(result.newSource,'!');
  assert.equal(root.childNodes[1].data,'!');assert.equal(root.childNodes[2],br);
});

test('140 former empty list boundary accepts end and formatted or list followers', () => {
  const context=vm.createContext({Node:{TEXT_NODE:3,ELEMENT_NODE:1},isCellList:node=>node?.nodeName==='UL',
    cellBreak:fragment=>fragment?.tag==='BR',visualFrameSource:fragment=>({from:fragment.from,to:fragment.to})});
  vm.runInContext(`${whole}\nglobalThis.run=planVisualCellInput;`,context);
  for(const next of [null,{nodeName:'STRONG',nodeType:1},{nodeName:'UL',nodeType:1}]) {
    const doc={createTextNode:data=>({nodeType:3,data}),createRange:()=>{const r={collapse(){},setStart(n,o){this.startContainer=n;this.startOffset=o;}};return r;}};
    const root={ownerDocument:doc,childNodes:[],normalize(){}};
    const list={nodeName:'UL'},br={nodeName:'BR',previousSibling:list,nextSibling:next,parentNode:root};
    const boundary={copy:br,start:10,end:12,fragment:{tag:'BR',from:8,to:12}};
    root.childNodes=next?[list,br,next]:[list,br];
    br.before=node=>{root.childNodes.splice(root.childNodes.indexOf(br),0,node);node.parentNode=root;};
    const shape={root,top:{copy:root,children:[boundary]},groups:[]};
    const result=context.run(shape,10,10,'insertText','!',()=> '!');
    assert.equal(result.from,8);assert.equal(result.to,8);assert.equal(root.childNodes[1].data,'!');
  }
});

test('140 former empty list boundary retains a real BR before trailing prose and refuses unrelated breaks', () => {
  const context=vm.createContext({Node:{TEXT_NODE:3,ELEMENT_NODE:1},isCellList:node=>node?.nodeName==='UL',
    cellBreak:fragment=>fragment?.tag==='BR',visualFrameSource:fragment=>({from:fragment.from,to:fragment.to})});
  vm.runInContext(`${whole}\nglobalThis.run=planVisualCellInput;`,context);
  const doc={createTextNode:data=>({nodeType:3,data}),createRange:()=>{const r={collapse(){},setStart(n,o){this.startContainer=n;this.startOffset=o;}};return r;}};
  const root={ownerDocument:doc,childNodes:[],normalize(){}};
  const list={nodeName:'UL'},br={nodeName:'BR',previousSibling:list,parentNode:root};
  const trailing={nodeType:3,data:' 03, review state pending',parentNode:root};
  const boundary={copy:br,start:10,end:12,fragment:{tag:'BR',from:8,to:12}};
  root.childNodes=[list,br,trailing];
  br.before=node=>{root.childNodes.splice(root.childNodes.indexOf(br),0,node);node.parentNode=root;};
  const shape={root,top:{copy:root,children:[boundary]},groups:[]};
  const result=context.run(shape,10,10,'insertText','Trying to type here',()=> 'Trying to type here');
  assert.equal(result.from,8);assert.equal(result.to,8);
  assert.equal(root.childNodes[1].data,'Trying to type here');
  assert.equal(root.childNodes[2],br);assert.equal(root.childNodes[3],trailing);
  const wrong={...boundary,copy:{...br,previousSibling:{nodeName:'P'}}};
  assert.equal(context.run({root,top:{copy:root,children:[wrong]},groups:[]},10,10,'insertText','Q',()=> 'Q'),null);
});

test('140 former empty list boundary survives a normalized whitespace node between list and BR', () => {
  const context=vm.createContext({Node:{TEXT_NODE:3,ELEMENT_NODE:1},isCellList:node=>node?.nodeName==='UL',
    cellBreak:fragment=>fragment?.tag==='BR',visualFrameSource:fragment=>({from:fragment.from,to:fragment.to})});
  vm.runInContext(`${whole}\nglobalThis.run=planVisualCellInput;`,context);
  const doc={createTextNode:data=>({nodeType:3,data}),createRange:()=>{const r={collapse(){},setStart(n,o){this.startContainer=n;this.startOffset=o;}};return r;}};
  const root={ownerDocument:doc,childNodes:[],normalize(){}};
  const list={nodeName:'UL'},space={nodeType:3,nodeName:'#text',data:' ',previousSibling:list},br={nodeName:'BR',previousSibling:space,parentNode:root};
  const boundary={copy:br,start:10,end:12,fragment:{tag:'BR',from:8,to:12}};
  root.childNodes=[list,space,br];
  br.before=node=>{root.childNodes.splice(root.childNodes.indexOf(br),0,node);node.parentNode=root;};
  const shape={root,top:{copy:root,children:[boundary]},groups:[]};
  const result=context.run(shape,10,10,'insertText','Trying to type here',()=> 'Trying to type here');
  assert.equal(result.from,8);assert.equal(result.to,8);
  assert.equal(root.childNodes[2].data,'Trying to type here');
  assert.equal(root.childNodes[3],br);
});

test('140 sole empty list unwrap places caret after BR when no preceding list remains', () => {
  const method=between(formatting,'  function changeCellList(','  function escapeCellListLinkClosers(');
  assert.ok(method.includes('const afterBreak = afterEmpty && !(node.previousSibling && isCellList(node.previousSibling));'));
  assert.ok(method.includes('indexOf(node) + Number(afterBreak)'));
});

test('140 middle list conversion requests a mounted flat-list projection', () => {
  const block = { type: 'list', from: 10, to: 40 };
  const host = { block, position: 0 };
  let range;
  const context = vm.createContext({
    writableRange: () => true, gap: null, schema: { nodes: { bullet_list: 'bullet', ordered_list: 'ordered' } },
    session: { submitRange: () => ({ status: 'changed' }) },
    presentResult: (result, caret, code, value) => { range = value; return result; }, formatResult: result => result,
  });
  vm.runInContext(`${submit}\nglobalThis.run=submitRange;`, context);
  assert.equal(context.run({ start: host, end: host, anchor: 0, head: 2 }, () => {}, true, 'bullet').status, 'changed');
  assert.equal(range.flatList, true);
  assert.equal(range.listConversion, true);
});

test('140 Advanced entry reuses an exact mounted preview without rendering again', () => {
  let positioned = 0, released = 0, rendered = 0;
  const entry = { source: 'same', tab: {}, revision: 1, sequence: 1, saved: {}, intent: {} };
  const context = vm.createContext({
    visualRendered: { source: 'same', tab: entry.tab, sequence: 1, generation: 1 },
    renderGeneration: 1, readingRenderCompletion: null, editorPreviewMermaidBusy: () => false,
    notesPanel: { classList: { contains: () => false } }, searchPanel: { classList: { contains: () => false } },
    positionPresentationViewport: () => positioned++, renderMarkdown: () => rendered++,
    editorScroll: { readySource: () => true },
  });
  vm.runInContext(`${advanced}\nglobalThis.run=renderAdvancedPlacement;`, context);
  context.run(entry, () => released++, 'full');
  assert.deepEqual([positioned, released, rendered], [1, 1, 0]);
});

test('140 terminal paragraph insertion owns its editor node before typing', () => {
  const edit = createSession('Existing paragraph.\n\n');
  const result = edit.insertParagraph(edit.source.length, 'Q');
  assert.equal(result.status, 'changed');
  const paragraph = edit.renderedBlocks().find(block => block.from === result.paragraphStart);
  assert.equal(paragraph.node.textContent, 'Q');
  edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, paragraph.position + 2)));
  assert.equal(edit.state.selection.$cursor.parent.textContent, 'Q');
  const unicode = createSession('Existing paragraph.\n\n');
  const inserted = unicode.insertParagraph(unicode.source.length, '𐐀');
  const record = unicode.renderedBlocks().find(block => block.from === inserted.paragraphStart);
  assert.equal(record.to - record.from, 2);
  assert.equal(record.node.textContent, '𐐀');
});

test('140 EOF local insertion refuses unclosed fenced and HTML blocks', () => {
  for (const source of ['```\ncode\n', '<!--\nopen\n', '<pre>\nx\n']) {
    const edit = createSession(source);
    assert.equal(edit.insertParagraph(source.length, 'Q').status, 'rejected');
    assert.equal(edit.source, source);
  }
});

test('140 local Advanced table scroll rebases sealed text owners and their bodies', () => {
  const method = between(scroll, '  function rebaseTablePreview(', '  function preparePlainPreviewUpdate(');
  assert.match(method, /const sealed = prior && sourceTextReceipts\.get\(prior\)/);
  assert.match(method, /sealed\.groups\.map\(rebaseGroup\)/);
  assert.match(method, /body = entry\.body && span\(entry\.body\)/);
});

test('140 stale Advanced scroll map takes light-format priming instead of reuse', () => {
  const entry = { source: 'same', tab: {}, revision: 1, sequence: 1, saved: {}, intent: {} };
  const calls = [];
  const context = vm.createContext({
    visualRendered: { source: 'same', tab: entry.tab, sequence: 1, generation: 1 },
    renderGeneration: 1, readingRenderCompletion: null, editorPreviewMermaidBusy: () => false,
    notesPanel: { classList: { contains: () => false } }, searchPanel: { classList: { contains: () => false } },
    positionPresentationViewport() {}, renderMarkdown: (source, mode) => { calls.push(mode); return Promise.resolve(); },
    editorScroll: { readySource: () => false }, readingViewport: { isPermitCurrent: () => true, isIntentCurrent: () => true },
    advancedPosition: entry, editorModeRevision: 1, advancedSequence: 1, fileOpenSequence: 1,
    currentDocumentActionOwner: () => entry.tab, frozenForShutdown: () => false,
    window: { CustomTabs: { snapshotExactEditorContent: () => 'same' } }, console,
    clearTimeout() {}, setTimeout(fn) { fn(); return 1; }, advancedScrollPrime: null, advancedScrollRelease: null,
    ownsVisualSource: () => false,
  });
  vm.runInContext(`${advanced}\nglobalThis.run=renderAdvancedPlacement;`, context);
  context.run(entry, () => {}, 'full');
  assert.deepEqual(calls, ['light-format']);
});

test('140 mid-cell Advanced edit includes the unchanged suffix', () => {
  const method = between(renderer, 'function advancedTableCellEdit(', 'function patchAdvancedPreview(');
  assert.match(method, /valueEnd = Math\.max\(right, from\) \+ source\.length - before\.length/);
  assert.match(method, /value = source\.slice\(left, valueEnd\)/);
  assert.match(method, /padding \+ candidate\.slice\(nextEnd - entry\.from\)/);
});

test('140 gap insertion distinguishes an existing block at its boundary', () => {
  assert.match(surface, /old\.from === from && to > from \? targetEnd/);
  assert.match(renderer, /gap\.parentElement\?\.contains\(slot\?\.parent\)/);
});

test('140 mapped Enter and empty-item typing retain mounted list ownership', () => {
  assert.match(surface, /session\.validation === 'local' && patchMappedListSplit\(host, result\)/);
  assert.match(surface, /emptyPath, emptyIndex, emptyTag/);
  assert.match(renderer, /function patchVisualMappedListSplit\(/);
});

test('140 Advanced hides bindings without tearing down mounted hosts', () => {
  assert.match(surface, /if \(!keepListHosts\)/);
  assert.equal(renderer.includes('visualSurface.hide(true)'), true);
});

test('140 Advanced restores its saved anchor after the large split settles', () => {
  assert.match(renderer, /if \(entry\?\.sequence === sequence\) requestAnimationFrame\(\(\) =>\s*positionPresentationViewport\(entry\.saved, entry\.tab, entry\.source\)\)/);
});

test('140 task spacing is restored before Advanced roundtrip rebinding', () => {
  assert.equal(surface.includes('if (keepListHosts && !spacing)'), true);
});

test('140 Advanced opening cleanup retires a tab-owned panel', () => {
  assert.equal(renderer.includes('cancelAdvancedLayout();'), true);
  assert.equal(renderer.replace(/\r\n/g, '\n').includes("cancelAdvancedLayout();\n  editorPanel.classList.remove(" +
    "'visual-advanced-opening-panel', 'visual-advanced-input-ready')"), true);
});

test('Advanced layout settles on frames and never applies a stale opening', () => {
  const method=between(renderer,'function cancelAdvancedLayout()','let advancedMermaidPending');
  let next=0,sequence=1,frames=new Map(),calls=[];
  const context=vm.createContext({advancedLayoutTimer:null,advancedSequence:1,advancedPosition:null,
    tableBreakoutCoalesceTimer:null,applyTableBreakout:()=>{calls.push(['breakout']);context.tableBreakoutCoalesceTimer=null;},
    editorPanel:{classList:{remove:(...items)=>calls.push(['remove',...items])}},
    contentWrapper:{classList:{add:item=>calls.push(['add',item]),remove:item=>calls.push(['remove',item])}},
    requestAnimationFrame:callback=>{frames.set(++next,callback);return next;},
    cancelAnimationFrame:id=>{frames.delete(id);calls.push(['cancel',id]);}});
  vm.runInContext(`let activeSequence=1;${method}\nglobalThis.settle=settleAdvancedLayout;globalThis.cancel=cancelAdvancedLayout;globalThis.timer=()=>advancedLayoutTimer;`,context);
  const frame=()=>{const [id,callback]=frames.entries().next().value;frames.delete(id);callback();};
  context.settle(sequence); assert.equal(frames.size,1); frame(); assert.equal(frames.size,1);
  assert.equal(calls.some(item=>item[0]==='add'),false); context.tableBreakoutCoalesceTimer=9;frame();
  assert.deepEqual(calls,[['add','split-view'],['remove','visual-edit'],['remove','visual-advanced-opening-panel'],['breakout']]);
  calls=[];context.settle(sequence);context.cancel();assert.equal(frames.size,0);
  assert.deepEqual(calls,[['cancel',3]]);
  calls=[];context.settle(sequence);context.advancedSequence=2;frame();frame();
  assert.deepEqual(calls,[['remove','visual-advanced-opening-panel','visual-advanced-input-ready']]);
  calls=[];context.advancedSequence=sequence;context.settle(sequence);frame();frame();
  assert.deepEqual(calls,[['add','split-view'],['remove','visual-edit'],['remove','visual-advanced-opening-panel'],['breakout']]);
  assert.doesNotMatch(method,/setTimeout|700/);
});

test('Advanced split global table layout reuses only identical visible table geometry', () => {
  const method=between(renderer,'function applyWideContentLayout(','// Read pass. Nothing is written');
  assert.match(method,/splitTableLayout\?\.width === width/);
  assert.match(method,/item\.table === tables\[index\]\.table/);
  assert.match(method,/item\.hash === tables\[index\]\.hash/);
  assert.match(method,/item\.wanted === tables\[index\]\.wanted/);
  assert.match(method,/item\.hidden === tables\[index\]\.hidden/);
  assert.match(method,/!onlyContainer && publishReading && !budgetChanged && splitTableLayout/);
  assert.match(renderer,/onLayout: table => \{\s*\/\/ Manual widths are stored in a generated style, not in the table hash\.\s*splitTableLayout = null;\s*applyWideContentLayout\(table\.parentElement\);/);
  assert.match(renderer,/function reset\(\) \{\s*cancelResizeLayout\(\);\s*finish\(false\);\s*clearControls\(\);\s*for \(const table of states\.keys\(\)\) removeWidths\(table\);/);
  assert.match(renderer,/wanted: table => states\.has\(table\)\s*\? states\.get\(table\)\.widths\.reduce/);
});

test('Advanced split geometry remeasures after manual widths are written and reset', () => {
  const method=between(renderer,'function applyWideContentLayout(','// Read pass. Nothing is written')+'}';
  let wanted=null,refresh=0;
  const table={dataset:{blockHash:'same'},classList:{remove:()=>{},toggle:()=>{}}};
  const container={clientWidth:500,scrollWidth:500,querySelector:()=>table,closest:()=>null,
    classList:{remove:()=>{}},style:{removeProperty:()=>{}}};
  const context=vm.createContext({splitTableLayout:null,tableBreakoutCoalesceTimer:null,clearTimeout:()=>{},
    viewer:{clientWidth:500,querySelectorAll:()=>[container],querySelector:()=>null},
    publishBreakoutBudget:()=>({splitView:true,available:500,zoomFactor:1,budgetChanged:false}),
    applyMermaidBreakout:()=>false,refreshReadingPresentation:()=>{},
    tableColumnSizing:{wanted:()=>wanted,isDragging:()=>false,refresh:()=>refresh++}});
  vm.runInContext(`${method}\nglobalThis.run=applyWideContentLayout;`,context);
  context.run();assert.equal(refresh,1);
  context.run();assert.equal(refresh,1);
  wanted=600;context.run();assert.equal(refresh,2);
  context.run();assert.equal(refresh,2);
  wanted=null;context.run();assert.equal(refresh,3);
  context.run();assert.equal(refresh,3);
});

test('140 single terminal newline can mount its inserted paragraph', () => {
  assert.equal(renderer.includes('!(!right && /^\\n$/.test(separator) && /^\\n$/.test(normaliseReloadSnapshot(leading)))'), true);
});

test('140 raw focus is scheduled without the old 520 ms delay', () => {
  assert.equal(renderer.includes("editorPanel.classList.add('visual-advanced-opening-panel', 'visual-advanced-input-ready');"), true);
  assert.equal(renderer.replace(/\r\n/g, '\n').includes('startAdvancedPlacement(source, tab, revision, saved, selection, intent, releaseAnchor);\n      markdownEditor.focus({ preventScroll: true });'), true);
  assert.equal(renderer.includes('if (large) positionAdvancedInput(source, saved, selection);'), true);
});

test('140 Advanced raw preview debounce leaves headroom below 200 ms', () => {
  assert.equal(renderer.includes('visualPreviewDebounceDelay: 40'), true);
});

test('Advanced raw cell padding insertion stays in the exact trimmed cell', () => {
  const method=between(renderer,'function advancedTableCellEdit(','function advancedListTextEdit(');
  const raw='| A | B |\n| --- | --- |\n| abc | xyz |';
  const at=raw.indexOf('abc')+3, end=raw.indexOf('xyz')+3;
  const index=text=>{
    const line=text.split('\n')[2],offset=text.lastIndexOf('\n')+1;
    const cells=line.split('|').slice(1,-1).map((part,column)=>{
      const begin=line.indexOf('|')+1+(column?line.indexOf('|',line.indexOf('|')+1)+1-line.indexOf('|')-1:0);
      const start=offset+begin+part.length-part.trimStart().length;
      return {start,end:start+part.trim().length};
    });
    return {tables:[{writable:true,start:0,end:text.length,rows:[{cells:[]},{cells:[]},{cells}]}],
      view:{offsets:Array.from({length:text.length+10},(_,i)=>i)},source:text};
  };
  const replace=({model},edits)=>{
    const {cell,text}=edits[0];
    return model.source.slice(0,cell.start)+text+model.source.slice(cell.end);
  };
  const context=vm.createContext({MarkalooTableCells:{index,replaceCells:replace},TableCellMode:{UPDATE_TABLE:'update'},
    marked:{},protectTableSource:()=>{}});
  vm.runInContext(`${method}\nglobalThis.run=advancedTableCellEdit;`,context);
  const body={rows:[{cells:[]},{cells:[]},{cells:[{textContent:'abc'},{textContent:'xyz'}]}]};
  const projection={blocks:[{type:'table',from:0,to:raw.length,body}]};
  context.candidate=raw.slice(0,at)+' '+raw.slice(at);
  const first=context.run(projection,raw,context.candidate);
  assert.equal(first?.row,2);assert.equal(first?.column,0);assert.equal(first?.insert,' ');
  assert.equal(first?.from,at+1);assert.equal(first?.candidate,context.candidate);
  context.candidate=raw.slice(0,end)+' '+raw.slice(end);
  const second=context.run(projection,raw,context.candidate);
  assert.equal(second?.row,2);assert.equal(second?.column,1);assert.equal(second?.from,end+1);
  context.candidate=raw.slice(0,at+1)+'|'+raw.slice(at+1);
  assert.equal(context.run(projection,raw,context.candidate),null);
  const prior=raw.slice(0,at+1)+'-  '+raw.slice(at+1);
  const next=prior.slice(0,at+4)+'D'+prior.slice(at+4);
  projection.blocks[0].to=prior.length;
  const sequential=context.run(projection,prior,next);
  assert.equal(sequential?.row,2);assert.equal(sequential?.column,0);assert.equal(sequential?.insert,'D');
  const spaced=raw.slice(0,at)+' '+raw.slice(at);
  const grouped=spaced.slice(0,at+1)+'-  '+spaced.slice(at+1);
  projection.blocks[0].to=spaced.length;
  const middle=context.run(projection,spaced,grouped);
  assert.equal(middle?.row,2);assert.equal(middle?.column,0);assert.equal(middle?.insert,'-  ');
});

test('140 double-click trims Blink trailing word whitespace', () => {
  assert.equal(doubleClick.includes('if (trailing) {'), true);
  assert.equal(doubleClick.includes('selection.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, end);'), true);
});

test('140 ordinary raw input retires Reading intent without consuming Advanced ownership', () => {
  const input = between(renderer, 'function publishReadingViewportInput(', 'function readingInputContext(');
  assert.equal(input.includes("if (event.type !== 'keydown' &&"), true);
  assert.equal(input.includes('!currentAdvancedPosition(currentDocumentActionOwner()))) readingViewport.beginChange(true);'), true);
});

test('140 ordinary mapped final Backspace admits an empty painted list run', () => {
  assert.equal(read('./source.mjs').includes('changed?.text === text && (emptying || (changed.painted ?? changed.text))'), true);
  const edit = createSession('- Alpha\n- Q\n- Tail\n  - Nested\n\nNext');
  const block = edit.renderedBlocks().find(entry => entry.type === 'list');
  const part = block.listText.items[1].parts[0];
  const result = edit.replaceListText(block.from, part.run, 0, 1, '', true);
  assert.equal(result.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, '- Alpha\n- \n- Tail\n  - Nested\n\nNext');
});

test('140 ordinary empty list host retains its canonical insertion slot', () => {
  const method = between(surface, '  function patchMountedListText(', '  function patchPlainText(');
  assert.equal(method.includes('if (!painted && path) {'), true);
  const text = { nodeType: 3, data: 'Q' };
  const element = { firstChild: text, childNodes: [text], nextSibling: { tagName: 'UL' } };
  const host = { element, block: { from: 10, to: 20 }, original: { data: 'Q', parentNode: null },
    root: {}, path: [1, 0], text: 'Q', run: 4 };
  const bindings = new Map([[element, host]]);
  let part = { text: '', painted: '' };
  const context = vm.createContext({
    Node: { TEXT_NODE: 3 }, mapping: { source: 'before' }, session: { source: 'after',
      renderedBlocks: () => [{ from: 10, to: 20, listText: {} }] },
    listTextHosts: bindings, document: { activeElement: element, getSelection: () => ({ collapse() {} }),
      createTextNode: data => ({ nodeType: 3, data }) },
    listTextLocation: () => ({ part }), bindingUpdates: () => [],
    callbacks: { patchListText: (...args) => { text.data = args[10]; return { source: context.session.source }; } },
    owner: 1, rebaseBindings() {}, revealCaret() {},
  });
  vm.runInContext(`${method}\nglobalThis.run=patchMountedListText;`, context);
  assert.equal(context.run(host, { from: 11, to: 12 }, { head: 0 }), true);
  assert.equal(host.original, null);
  assert.deepEqual(host.emptyPath, [1]);
  assert.equal(host.emptyIndex, 0);
  assert.equal(host.emptyTag, 'UL');
  part = { text: 'X', painted: 'X' };
  context.session.source = 'third';
  assert.equal(context.run(host, { from: 11, to: 11 }, { head: 1 }), true);
  assert.equal(host.original.data, 'X');
  assert.deepEqual(Array.from(host.path), [1, 0]);
  assert.equal(host.emptyPath, null);
});

test('mapped list drag resolves the painted end when Blink reports the parent LI at zero', () => {
  const method = between(surface, '  function mousePoint(', '  viewer.addEventListener(\'pointerdown\'');
  const element = { parentElement: {}, contains: () => false, getBoundingClientRect: () => ({ right: 100, left: 10, width: 90 }) };
  const host = { element, text: 'Beta', run: 1 };
  const target = { matches: () => true, contains: node => node === element };
  element.parentElement = target;
  const context = vm.createContext({ hostFor: () => null, listTextHosts: new Map([[element, host]]),
    mappedPoint: () => null, document: { caretPositionFromPoint: () => ({ offsetNode: target, offset: 0 }) },
    domTextOffset: () => null });
  vm.runInContext(`${method}\nglobalThis.run=mousePoint;`, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.run({ clientX: 101, clientY: 10 }, target))),
    { host: { element: { parentElement: {} }, text: 'Beta', run: 1 }, offset: 4 });
});

test('Shift+Right crosses separate list hosts and continues extending from the viewer', () => {
  const method = between(surface, '  function moveShiftArrow(', '  function moveArrow(');
  assert.match(method, /event\.target === viewer \|\| anchorHost && anchorHost !== origin/);
  assert.match(method, /selection\.setBaseAndExtent\(\.\.\.anchor, \.\.\.point\)/);
  assert.match(method, /selection\.setBaseAndExtent\(\.\.\.anchor, \.\.\.end\)/);
  assert.match(method, /nextArrowHost\(origin\.element, step\)/);
  assert.match(method, /domTextOffset\(anchorHost\.element, \.\.\.anchor\)/);
  assert.match(surface, /!heldCross\.keyboard && heldCross/);
});

test('private preview copies tracked Fira faces and binds them in the ASAR manifest', () => {
  const builder = read('./preview-builder.cjs'), provenance = read('./preview-provenance.cjs');
  assert.match(builder, /fs\.copyFileSync\(path\.join\(ROOT, "assets", "fonts", file\), path\.join\(fonts, file\)\)/);
  assert.match(provenance, /const FONTS = \["FiraCode-Regular\.ttf", "FiraCode-Bold\.ttf"/);
  assert.match(provenance, /"FiraCode-SemiBold\.ttf", "LICENSE-FiraCode\.txt"/);
  assert.match(provenance, /extract\(`fonts\/\$\{name\}`\)/);
  assert.match(provenance, /sha256\(bytes\) !== witness\.sha256/);
});

test('140 mid-paragraph Enter validates only the split paragraph', () => {
  assert.equal(surface.includes("(projectsProse(action) || trustedSplit) ? host.block"), true);
  assert.ok(surface.indexOf('const trustedSplit =') < surface.indexOf('const proseRange ='));
  const edit = createSession('Before\n\nPassage 054, checkpoint 01: ordinary text.\n\nAfter');
  const paragraph = edit.renderedBlocks().find(block => block.type === 'paragraph' && block.from === 8);
  const at = paragraph.position + 1 + 8;
  edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, at)));
  const tr = edit.state.tr.split(at);
  tr.setSelection(TextSelection.create(tr.doc, at + 2));
  const result = edit.submitSplit(tr);
  assert.equal(result.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, 'Before\n\nPassage&#32;\n\n054, checkpoint 01: ordinary text.\n\nAfter');
  const second = edit.renderedBlocks().find(block => block.type === 'paragraph' && block.from > paragraph.from);
  edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, second.position + 1)));
  const typed = edit.submit(edit.state.tr.insertText('Q'));
  assert.equal(typed.status, 'changed');
  assert.equal(edit.validation, 'local');
  assert.equal(edit.source, 'Before\n\nPassage&#32;\n\nQ054, checkpoint 01: ordinary text.\n\nAfter');
});

test('140 split preserves edge spaces and refuses newly exposed preprocessing', () => {
  for (const [source, offset, expected] of [
    ['Hello world', 5, 'Hello\n\n&#32;world'],
    ['Hello world', 6, 'Hello&#32;\n\nworld'],
  ]) {
    const edit = createSession(source), paragraph = edit.renderedBlocks()[0], at = paragraph.position + 1 + offset;
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, at)));
    const tr = edit.state.tr.split(at); tr.setSelection(TextSelection.create(tr.doc, at + 2));
    const result = edit.submitSplit(tr);
    assert.equal(result.status, 'changed');
    assert.equal(edit.validation, 'local');
    assert.equal(edit.source, expected);
    assert.equal(edit.joinSplit(result.splitReceipt).status, 'changed');
    assert.equal(edit.source, source);
  }
  const unsafe = createSession('Alpha @@@htmlharmless\n\n@@@', { opaqueRanges: source =>
    source.includes('@@@html\n\n') ? [{ from: 6, to: 13 }] : [] });
  const paragraph = unsafe.renderedBlocks()[0], at = paragraph.position + 1 + 13;
  unsafe.submit(unsafe.state.tr.setSelection(TextSelection.create(unsafe.state.doc, at)));
  const tr = unsafe.state.tr.split(at); tr.setSelection(TextSelection.create(tr.doc, at + 2));
  assert.notEqual(unsafe.submitSplit(tr).status, 'changed');
  const expand = (text, found) => text.replace(/(^|\s)(:star:)/g, (whole, prefix, alias, offset) => {
    found?.(alias, '⭐', offset + prefix.length);
    return prefix + '⭐';
  });
  const kept = createSession('Hello :star: world', { expandShortcodes: expand });
  const keptParagraph = kept.renderedBlocks()[0], keptAt = keptParagraph.position + 1 + 12;
  kept.submit(kept.state.tr.setSelection(TextSelection.create(kept.state.doc, keptAt)));
  const keptTr = kept.state.tr.split(keptAt); keptTr.setSelection(TextSelection.create(keptTr.doc, keptAt + 2));
  assert.equal(kept.submitSplit(keptTr).status, 'changed');
  assert.equal(kept.validation, 'local');
  const exposed = createSession('Alpha :notarealalias:star: suffix', { expandShortcodes: expand });
  const exposedParagraph = exposed.renderedBlocks()[0], exposedAt = exposedParagraph.position + 1 + 'Alpha :notarealalias'.length;
  exposed.submit(exposed.state.tr.setSelection(TextSelection.create(exposed.state.doc, exposedAt)));
  const exposedTr = exposed.state.tr.split(exposedAt); exposedTr.setSelection(TextSelection.create(exposedTr.doc, exposedAt + 2));
  assert.equal(exposed.submitSplit(exposedTr).status, 'rejected');
  const contextual = (text, found) => {
    if (!text.includes(':v2:1:star:')) return text;
    const at = text.indexOf(':star:');
    found?.(':star:', '⭐', at);
    return text.replace(':star:', '⭐');
  };
  const lost = createSession('Build :v2:1:star: status', { expandShortcodes: contextual });
  const lostParagraph = lost.renderedBlocks()[0], lostAt = lostParagraph.position + 1 + 'Build :v2'.length;
  lost.submit(lost.state.tr.setSelection(TextSelection.create(lost.state.doc, lostAt)));
  const lostTr = lost.state.tr.split(lostAt); lostTr.setSelection(TextSelection.create(lostTr.doc, lostAt + 2));
  assert.equal(lost.submitSplit(lostTr).status, 'rejected');
});

test('140 middle ordered list Enter remains mounted and local', () => {
  assert.equal(read('./source.mjs').includes('\n    validateLocalListInSection(current, owner, before, changed, original, replacement));'), true);
  assert.equal(surface.includes('flatList && !listConversion && !listGap ?'), true);
  assert.equal(surface.includes('const continuation = flatList && !listConversion && !listGap'), true);
  const edit = createSession('Before\n\n- QA140 left\n- QA140 middle\n- QA140 right\n\nAfter');
  const select = (text, offset) => {
    let at;
    edit.state.doc.descendants((node, position) => { if (node.isText && node.text === text) at = position; });
    assert.notEqual(at, undefined);
    edit.submit(edit.state.tr.setSelection(TextSelection.create(edit.state.doc, at + offset)));
  };
  select('QA140 middle', 5);
  assert.equal(commands.get('bullet')(edit.state, tr => edit.submit(tr)), true);
  select('QA140 middle', 5);
  assert.equal(commands.get('ordered')(edit.state, tr => edit.submit(tr)), true);
  select('QA140 middle', 'QA140 middle'.length);
  let transaction;
  assert.equal(commands.get('enter')(edit.state, tr => { transaction = tr; }), true);
  const result = edit.submitSplit(transaction);
  assert.equal(result.status, 'changed');
  assert.equal(edit.validation, 'local');
  const method = between(surface, '  function patchProseRange(', '  function patchImage(');
  let staged = false;
  const context = vm.createContext({
    owner: 1,
    mapping: { source: '0123456789\n\nright' }, session: { source: 'x'.repeat(20),
      renderedBlocks: () => [{ from: 0, to: 13, type: 'list', node: {} }] },
    bindingUpdates: () => [], callbacks: { stageProseRange() { staged = true; return null; } },
  });
  vm.runInContext(`${method}\nglobalThis.run=patchProseRange;`, context);
  assert.equal(context.run({ from: 11, to: 11, insert: '2.\n' }, { from: 0, to: 10, flatList: true }), false);
  assert.equal(staged, true);
  const grouped = between(read('./source.mjs'), 'function validateLocalListInSection(', 'function plainTokenOffset(');
  const node = type => ({ type, eq: other => other.type === type });
  const groupedContext = vm.createContext({ nodes: { bullet_list: 'bullet', ordered_list: 'ordered' } });
  vm.runInContext(`${grouped}\nglobalThis.run=validateLocalListInSection;`, groupedContext);
  assert.equal(groupedContext.run({ source: '', records: [{ type: 'paragraph' }, { type: 'list' }] },
    { from: 0, to: 1, first: 0, count: 2 },
    { childCount: 2, child: i => node(i ? 'bullet' : 'paragraph') },
    { childCount: 2, child: i => node(i ? 'ordered' : 'paragraph') }, '', ''), null);
});

test('140 middle Bullet off and Numbered remain local across exact list roots', () => {
  const text = 'Before\n\n- QA140 left\n- QA140 middle\n- QA140 right\n\nAfter';
  const select = (session, target, offset = 3) => {
    let at;
    session.state.doc.descendants((node, position) => { if (node.isText && node.text === target) at = position; });
    assert.notEqual(at, undefined);
    session.submit(session.state.tr.setSelection(TextSelection.create(session.state.doc, at + offset)));
  };
  for (const whole of [false, true]) {
    const session = createSession(text, { fullValidation: whole });
    select(session, 'QA140 middle');
    assert.equal(commands.get('bullet')(session.state, tr => session.submit(tr)), true);
    assert.equal(session.source, 'Before\n\n- QA140 left\n\nQA140 middle\n\n- QA140 right\n\nAfter');
    assert.equal(session.validation, whole ? 'whole' : 'local');
    assert.equal(session.renderedBlocks().length, 5);
    select(session, 'QA140 middle');
    assert.equal(commands.get('ordered')(session.state, tr => session.submit(tr)), true);
    assert.equal(session.source, 'Before\n\n- QA140 left\n\n1. QA140 middle\n\n- QA140 right\n\nAfter');
    assert.equal(session.validation, whole ? 'whole' : 'local');
    assert.equal(session.renderedBlocks().length, 5);
  }
});

test('140 literal list conversion refuses a local shortcut before indented followers', () => {
  for (const action of ['bullet', 'ordered']) for (const follower of ['  indented', '    code']) {
    const source = `Before\n\nQA140 middle\n\n${follower}\n\nAfter`;
    const session = createSession(source);
    const target = session.renderedBlocks().find(block => block.type === 'paragraph' &&
      block.node?.textContent === 'QA140 middle');
    assert.ok(target, `${action}: ${follower}`);
    session.submit(session.state.tr.setSelection(TextSelection.create(session.state.doc, target.position + 2)));
    let result;
    assert.equal(commands.get(action)(session.state, tr => { result = session.submit(tr); }), true);
    assert.ok(result.status === 'rejected' || result.status === 'changed' && session.validation === 'whole',
      `${action}: ${follower}: ${result.status}/${session.validation}`);
    if (result.status === 'rejected') assert.equal(session.source, source);
  }
  assert.match(read('./source.mjs'), /!follower\(record\.to, current\.records\[first \+ index \+ 1\]\)/);
  assert.match(read('./source.mjs'), /!follower\(to, current\.records\[first \+ 1\]\)/);
});

test('140 backward cross-host selection focuses the viewer rather than clamping to one host', () => {
  const method = between(surface, '  function place(', '  function revealCaret(');
  let focused = '', selection;
  const a = { element: { focus() { focused = 'a'; } } }, b = { element: { focus() { focused = 'b'; } } };
  const context = vm.createContext({
    viewer: { contains: () => true, focus() { focused = 'viewer'; } },
    pointAt: element => [element, 0], verticalArrow: null, active: null, selectImage() {},
    blockedImage: false, contextTarget: null, document: { getSelection: () => ({
      setBaseAndExtent(...args) { selection = args; },
    }) },
  });
  vm.runInContext(`${method}\nglobalThis.run=place;`, context);
  assert.equal(context.run(a, 0, 0, b), true);
  assert.equal(focused, 'viewer');
  assert.equal(selection[0], a.element); assert.equal(selection[2], b.element);
});

test('140 backward list conversion preserves nesting under wider ordered markers', () => {
  const source = '- Before\n- Parent\n  - Child\n    - Grandchild\n- After\n- Suffix\n';
  const session = createSession(source);
  const list = session.renderedBlocks().find(block => block.listText);
  const result = session.toggleMappedList(list.from, { run: 4, offset: 5 }, { run: 1, offset: 0 }, true);
  assert.equal(result.status, 'changed');
  assert.equal(new TextDecoder().decode(session.save()),
    '- Before\n\n1. Parent\n   - Child\n     - Grandchild\n2. After\n\n- Suffix\n');
});

test('140 list conversion restores cross-host endpoints without clamping to the head', () => {
  const restore = between(surface, '  function restoreListToggle(', '  function splitMappedListText(');
  assert.equal(restore.includes('const anchorHost = hostFor(a[0]) ?? mappedPoint(...a);'), true);
  assert.equal(restore.includes('const element = host && anchorHost && host.element !== anchorHost.element ? viewer : host?.element ?? viewer;'), true);
});

test('140 Advanced roundtrip restores cross-host endpoints without clamping to the head', () => {
  const restore = between(surface, '  function restorePresentationSelection(', '  function bindListText(');
  assert.equal(restore.includes('if (anchor.element !== head.element) viewer.focus({ preventScroll: true });'), true);
  assert.equal(restore.includes('else head.element.focus({ preventScroll: true });'), true);
});

test('140 explicit bookmark geometry settles without resuming passive scroll sync', () => {
  assert.equal(scroll.includes('if (placed && deferPassiveSync) {'), true);
  assert.equal(scroll.includes('if (dirty && (!deferPassiveSync || explicitGeometry)) rebuild();'), true);
  assert.equal(scroll.replace(/\r\n/g, '\n').includes('if (deferPassiveSync) {\n      explicitGeometry = false;\n      return;'), true);
});

test('140 Save conflict reports a replaced directory as a root save failure', async () => {
  const review = between(renderer, 'function reviewCurrentSaveConflict(', 'function saveMarkdownFile(');
  const owner = {}, dialogs = [], errors = [];
  const context = vm.createContext({
    savePageActive: true, isEditMode: true, editorModeRevision: 1, currentFilePath: 'target.md',
    currentDocumentActionOwner: () => owner, editorExitOperation: null, saveRequestSession: 'session',
    window: { CustomTabs: { reviewSaveConflict: () => Promise.reject(new Error('Owned tab target is not a file')) } },
    showNotification() {}, showMessageDialog: (...args) => dialogs.push(args),
    console: { error: (...args) => errors.push(args) }, submitMarkdownSave() {},
  });
  vm.runInContext(`let saveConflictReview=null;${review}\nglobalThis.run=reviewCurrentSaveConflict;`, context);
  context.run();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(dialogs[0][0], 'File could not be saved');
  assert.equal(dialogs[0][1].includes('no longer a file'), true);
  assert.equal(errors[0][0], 'Save failed: Could not review the Save conflict:');
});

test('140 invalid Save transport data settles instead of retrying forever', () => {
  const method = between(preload, '  reserveSave(request) {', '  async recoverSaveReservation(');
  let sends = 0, invalidResponse = false;
  const context = vm.createContext({
    TypeError,
    copySaveTransport: request => {
      if (!request) throw new TypeError('Invalid Save transport request');
      if (request.invalid) throw new TypeError('Invalid admitted document reference');
      return { path: request.path };
    },
    isSaveToken: () => true,
    ipcRenderer: { sendSync: () => { sends++; return {}; } },
    checkedSaveReservation: () => {
      if (invalidResponse) throw new TypeError('Invalid Save reservation response');
      return { accepted: true };
    },
  });
  vm.runInContext(`globalThis.run=({${method}}).reserveSave;`, context);
  assert.throws(() => context.run(null), /Invalid Save transport request/);
  assert.equal(sends, 0);
  assert.equal(context.run({ invalid: true, previousRelease: null }).accepted, false);
  assert.equal(sends, 0);
  assert.equal(context.run({ path: 'valid', previousRelease: null }).accepted, true);
  assert.equal(sends, 1);
  invalidResponse = true;
  assert.throws(() => context.run({ path: 'valid', previousRelease: null }), /Invalid Save reservation response/);
});

test('140 undelivered Save logs the exact refusal reason', () => {
  assert.equal(renderer.includes("console.error('Save request was not delivered:', refusal, refusal.error);"), true);
});

test('140 mixed list deletion removes only complete selected rows', () => {
  const source = '# H\n\n- A\n- B\n\n1. C\n2. D\n\n- E\n';
  const edit = createSession(source);
  const from = source.indexOf('- B'), to = source.indexOf('D\n') + 1;
  const result = edit.deleteListSelection({ from, to: from + 3, text: 'B', count: 3 },
    { from: source.indexOf('2. D'), to, text: 'D', count: 1 });
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '# H\n\n- A\n\n- E\n');
});

test('140 deleting a whole numbered list between paragraphs keeps one separator', () => {
  const source = 'Before.\n\n1. A\n2. B\n3. C\n\nAfter.\n';
  const edit = createSession(source);
  const first = source.indexOf('1. A'), last = source.indexOf('3. C');
  const result = edit.deleteListSelection({ from: first, to: first + 4, text: 'A', count: 3 },
    { from: last, to: last + 4, text: 'C', count: 1 });
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, 'Before.\n\nAfter.\n');
});

test('140 CRLF list deletion keeps a single CRLF between neighboring rows', () => {
  const source = '- A\r\n- B\r\n- C\r\n\r\nAfter.\r\n';
  const edit = createSession(source);
  const first = source.indexOf('- B'), last = source.indexOf('- C');
  const result = edit.deleteListSelection({ from:first,to:first+3,text:'B',count:2 },
    { from:last,to:last+3,text:'C',count:1 });
  assert.equal(result.status,'changed');
  assert.equal(edit.source,'- A\r\n\r\nAfter.\r\n');
});

test('140 CRLF whole list deletion keeps the preceding blank separator', () => {
  const source = 'Before.\r\n\r\n1. A\r\n2. B\r\n\r\nAfter.\r\n';
  const edit = createSession(source);
  const first = source.indexOf('1. A'), last = source.indexOf('2. B');
  const result = edit.deleteListSelection({from:first,to:first+4,text:'A',count:2},
    {from:last,to:last+4,text:'B',count:1});
  assert.equal(result.status,'changed');
  assert.equal(edit.source,'Before.\r\n\r\nAfter.\r\n');
});

test('140 empty mapped root list item between siblings is removed without changing neighbors', () => {
  const source = '# H\n\n- A\n  - Child\n-\n- B\n\nNext.\n';
  const edit = createSession(source);
  const record = edit.renderedBlocks().find(entry => entry.listText);
  const empty = record.listText.items[1].parts[0];
  const result = edit.removeMappedEmptyItem(record.from, empty.run);
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '# H\n\n- A\n  - Child\n- B\n\nNext.\n');
  assert.equal(result.gapAfter, undefined);
  assert.equal(result.caret.listTextRun, record.listText.items[0].parts[0].run);
});

test('140 first empty mapped item caret resolves the reparsed following root', () => {
  const source = '# H\n\n-\n- B\n  - Child\n\nNext.\n';
  const edit = createSession(source);
  const record = edit.renderedBlocks().find(entry => entry.listText);
  const empty = record.listText.items[0].parts[0];
  const result = edit.removeMappedEmptyItem(record.from,empty.run);
  assert.equal(result.status,'changed');
  assert.equal(edit.source,'# H\n\n- B\n  - Child\n\nNext.\n');
  const next=edit.renderedBlocks().find(entry=>entry.listText).listText.items[0].parts[0];
  assert.equal(result.caret.listTextRun,next.run);
  assert.equal(next.text,'B');
});

test('140 empty item in a second child list resolves its own reparsed caret before commit', () => {
  const source='- Parent\n  - First\n\n  Middle prose\n\n  - Second\n  -\n- Next\n';
  const edit=createSession(source);
  const record=edit.renderedBlocks().find(entry=>entry.listText);
  const lists=record.listText.items[0].following.filter(entry=>entry.list);
  assert.equal(lists.length,2);
  const empty=lists[1].list.items[1].parts[0];
  const result=edit.removeMappedEmptyItem(record.from,empty.run);
  assert.equal(result.status,'changed');
  assert.equal(edit.source,source.replace('  -\n- Next','- Next'));
  const next=edit.renderedBlocks().find(entry=>entry.listText).listText.items[0].following.filter(entry=>entry.list);
  assert.equal(result.caret.listTextRun,next[1].list.items[0].parts[0].run);
  assert.equal(next[1].list.items[0].parts[0].text,'Second');
});

test('140 first empty mapped item caret chooses the first run before a following link', () => {
  const source='-\n- [Link](#x) tail\n- Next\n';
  const edit=createSession(source);
  const record=edit.renderedBlocks().find(entry=>entry.listText);
  const empty=record.listText.items[0].parts[0];
  const result=edit.removeMappedEmptyItem(record.from,empty.run);
  assert.equal(result.status,'changed');
  assert.equal(edit.source,'- [Link](#x) tail\n- Next\n');
  const next=edit.renderedBlocks().find(entry=>entry.listText).listText.items[0].parts;
  assert.equal(result.caret.listTextRun,next.find(part=>Number.isInteger(part.run)).run);
  assert.equal(result.caret.anchor,0);
  assert.equal(next.find(part=>Number.isInteger(part.run)).text,'');
});

test('140 a sole empty second child list refuses before committing when no caret survives', () => {
  const source='- Parent\n  - First\n\n  Middle prose\n\n  -\n- Next\n';
  const edit=createSession(source);
  const record=edit.renderedBlocks().find(entry=>entry.listText);
  const second=record.listText.items[0].following.filter(entry=>entry.list)[1].list;
  const empty=second.items[0].parts[0];
  const result=edit.removeMappedEmptyItem(record.from,empty.run);
  assert.equal(result.status,'rejected');
  assert.equal(edit.source,source);
  assert.equal(edit.canUndo,false);
});

test('140 split history refuses a half that reparses as a list', () => {
  const method=between(renderer,'function patchVisualSplitHistory(','function stageVisualMermaidParagraphRemoval(');
  const before='Intro- item', after='Intro\n\n- item';
  const body={tagName:'P',childNodes:[{nodeType:3,data:before}],firstChild:{nodeType:3,data:before}};
  const context=vm.createContext({window:{},canPatchVisualProjection:()=>true,viewer:{contains:()=>true},
    Node:{TEXT_NODE:3},marked:{lexer:raw=>raw==='- item'?[{type:'list'}]:[{type:'paragraph'}]}});
  vm.runInContext(`${method}\nglobalThis.run=patchVisualSplitHistory;`,context);
  const projection={source:before,blocks:[{from:0,to:before.length,type:'paragraph',body}]};
  assert.equal(context.run(1,projection,{from:5,to:5,insert:'\n\n'},after,null),null);
});

test('140 image history invalidates viewer mutation before in-place alt/title updates', () => {
  const method=between(renderer,'function patchVisualContextHistory(','function patchAdvancedPreview(');
  const before='![A](same "old")', after='![A](same "new")';
  const attrs=new Map([['src','same'],['title','old']]), writes=[];
  let invalidations=0, staged=true, nextSrc='same', oldValid=true;
  const image={getAttribute:name=>attrs.get(name),hasAttribute:name=>attrs.has(name),
    setAttribute(name,value){writes.push([name,invalidations]);attrs.set(name,value);},
    removeAttribute(name){writes.push([name,invalidations]);attrs.delete(name);}};
  const body={tagName:'P',dataset:{},childNodes:[image],firstChild:image,querySelector:()=>image};
  const projection={source:before,blocks:[{from:0,to:before.length,type:'paragraph',body}]};
  const context=vm.createContext({window:{},viewer:{contains:()=>true},visualCanonical:new Map(),
    beginProjectedViewerMutation:()=>invalidations++,
    stageVisualImage:raw=>raw===before&&!oldValid?null:staged?{image:{getAttribute:name=>name==='src'?nextSrc:'new',hasAttribute:name=>name==='title'},
      body:{dataset:{blockHash:'hash'}},canonical:'canonical'}:null,
    admitVisualProjection:(projection,entry,body,type,source)=>({projection,entry,body,type,source})});
  vm.runInContext(`${method}\nglobalThis.run=patchVisualContextHistory;`,context);
  assert.equal(context.run(before,after,projection).projection.source,after);
  assert.deepEqual(writes,[['alt',1],['title',1]]);
  assert.equal(invalidations,1);
  oldValid=false; assert.equal(context.run(before,after,projection),null);
  assert.equal(invalidations,1);
  oldValid=true; nextSrc='different'; assert.equal(context.run(before,after,projection),null);
  assert.equal(invalidations,1);
  nextSrc='same'; staged=false; assert.equal(context.run(before,after,projection),null);
  assert.equal(invalidations,1);
});

test('140 image history refuses old paragraphs with adjacent text, another image or a link', () => {
  const method=between(renderer,'function patchVisualContextHistory(','function patchAdvancedPreview(');
  for(const before of ['![A](same) hello','hello ![A](same)','![A](same) ![B](other)','[![A](same)](target)']) {
    const after='![A](same)', image={getAttribute:()=> 'same'};
    const body={tagName:'P',childNodes:[image],firstChild:image,querySelector:()=>image};
    let invalidations=0;
    const context=vm.createContext({window:{},viewer:{contains:()=>true},visualCanonical:new Map(),
      beginProjectedViewerMutation:()=>invalidations++,
      stageVisualImage:raw=>raw===after?{image:{getAttribute:()=> 'same'},body:{dataset:{}},canonical:'new'}:null});
    vm.runInContext(`${method}\nglobalThis.run=patchVisualContextHistory;`,context);
    const projection={source:before,blocks:[{from:0,to:before.length,type:'paragraph',body}]};
    assert.equal(context.run(before,after,projection),null,before);
    assert.equal(invalidations,0,before);
  }
});

test('140 image history synchronizes authored relative src when resolved paths match', () => {
  const method=between(renderer,'function patchVisualContextHistory(','function patchAdvancedPreview(');
  const before='![A](pic.png)',after='![A](./pic.png)';
  const attrs=new Map([['src','resolved'],['data-original-src','pic.png']]);
  const image={getAttribute:name=>attrs.get(name),hasAttribute:name=>attrs.has(name),
    setAttribute:(name,value)=>attrs.set(name,value),removeAttribute:name=>attrs.delete(name)};
  const body={tagName:'P',dataset:{},childNodes:[image],firstChild:image,querySelector:()=>image};
  const context=vm.createContext({window:{},viewer:{contains:()=>true},visualCanonical:new Map(),
    beginProjectedViewerMutation:()=>{},
    stageVisualImage:raw=>({image:{getAttribute:name=>name==='src'?'resolved':name==='data-original-src'?raw.includes('./')?'./pic.png':'pic.png':null,
      hasAttribute:name=>name==='data-original-src'},body:{dataset:{}},canonical:'canonical'}),
    admitVisualProjection:(projection,entry,body,type,source)=>({projection,entry,body,type,source})});
  vm.runInContext(`${method}\nglobalThis.run=patchVisualContextHistory;`,context);
  const projection={source:before,blocks:[{from:0,to:before.length,type:'paragraph',body}]};
  assert.equal(context.run(before,after,projection).projection.source,after);
  assert.equal(attrs.get('data-original-src'),'./pic.png');
});

test('140 Mermaid history refuses cylinder syntax and embedded unquoted parentheses', () => {
  const method=between(renderer,'function patchAdvancedMermaidLabel(','function patchVisualContextHistory(');
  const context=vm.createContext({window:{}});
  vm.runInContext(`${method}\nglobalThis.run=patchAdvancedMermaidLabel;`,context);
  const svg={querySelectorAll:()=>{throw new Error('shape syntax must be refused before SVG lookup');}};
  for(const [before,after] of [['A[(DB)]','A[Database replica]'],['A[(DB)]','A[(DBQ)]'],
    ['A[Load]','A[Load(]'],['A[Load]','A[Load (x)]'],['A[Database replica]','A[DB (x)]']]) {
    assert.equal(context.run(null,svg,before,after,{from:0,to:before.length}),false);
  }
  const quoted={querySelectorAll:()=>{throw new Error('quoted SVG lookup reached');}};
  assert.throws(()=>context.run(null,quoted,'A["Load"]','A["Load (x)"]',{from:0,to:'A["Load"]'.length}),/quoted SVG lookup reached/);
});

test('Visual Mermaid edit parses once and stages the document-scale drawing without duplicate validation', async () => {
  const method=between(renderer,'async function validateMermaidDialogCode(','async function insertMermaidFromDialog(');
  const calls=[];
  const context=vm.createContext({mermaid:{parse:async(code,options)=>{calls.push(['parse',code,options.suppressErrors]);return true;}},
    renderMermaidDialogDraft:async(id,code)=>{calls.push(['draw',id,code]);}});
  vm.runInContext(`${method}\nglobalThis.run=validateMermaidDialogCode;`,context);
  assert.equal(await context.run('graph TD',true,7),true);
  assert.deepEqual(calls,[['parse','graph TD',false]]);
  calls.length=0;assert.equal(await context.run('graph TD',false,7),true);
  assert.deepEqual(calls,[['draw','mermaid-validate-7','graph TD']]);
  const insert=between(renderer,'async function insertMermaidFromDialog(','const refuseEdit =');
  assert.match(insert,/clearTimeout\(mermaidPreviewDebounce\)/);
  assert.match(insert,/validateMermaidDialogCode\(code, !!\(labelEdit \|\| visual && candidate !== null\), session\)/);
  assert.match(insert,/stage = await stageVisualMermaid\(visual, edited, isDialogCurrent\)/);
  assert.match(insert,/if \(mode === 'edit' && edited !== visual\.exact && !labelEdit && !stage\)/);
  assert.match(insert,/await validateMermaidDialogCode\(code, false, session\)/);
  assert.match(insert,/Could not stage the projected Visual Mermaid update:[\s\S]*?return;/);
  context.mermaid.parse=async()=>false;
  assert.equal(await context.run('invalid',true,7),false);
});

test('Visual Mermaid distinguishes unavailable staging from an explicit document-scale SVG error', () => {
  const method=between(renderer,'function visualMermaidStageSvg(','async function stageVisualMermaid(');
  const context=vm.createContext({});
  vm.runInContext(`${method}\nglobalThis.run=visualMermaidStageSvg;`,context);
  const svg={localName:'svg',namespaceURI:'http://www.w3.org/2000/svg',getAttribute:()=>null};
  assert.equal(context.run({children:[svg],firstElementChild:svg}),svg);
  assert.throws(()=>context.run({children:[],firstElementChild:null}),/did not produce/);
  const error={...svg,getAttribute:()=> 'error',querySelector:()=>({textContent:'  explicit diagram error  '})};
  assert.throws(()=>context.run({children:[error],firstElementChild:error}),/explicit diagram error/);
  const stage=between(renderer,'async function stageVisualMermaid(','function visualMermaidLabelEdit(');
  assert.match(stage,/if \(!measured \|\| !isCurrent\(\)\) return null;/);
  assert.match(stage,/const svg = visualMermaidStageSvg\(measured\.clone\)/);
  assert.match(renderer,/Could not stage the projected Visual Mermaid update:[\s\S]*?return;/);
});

test('140 mapped history preserves checkbox spacing and leaves unchanged saved text alone', () => {
  const method=between(surface,'  function refreshHistoryListText(','  function patchMountedListText(');
  const context=vm.createContext({Node:{TEXT_NODE:3}});
  vm.runInContext(`${method}\nglobalThis.run=refreshHistoryListText;`,context);
  const binding={text:'Confirm',painted:' Confirm',original:{nodeType:3,data:' Confirm'},spacing:{data:' '}};
  context.run(binding,{textContent:'ConfirmQ'});
  assert.equal(binding.original.data,' ConfirmQ');
  assert.equal(binding.painted,' ConfirmQ');
  binding.original.data=' preserved';
  context.run(binding,{textContent:'ConfirmQ'});
  assert.equal(binding.original.data,' preserved');
});

test('140 generic code history stages a local paragraph and code reversal', () => {
  const source = '# H\n\nPlain text.\n\nNext.\n';
  const edit = createSession(source);
  const block = edit.renderedBlocks().find(entry => entry.type === 'paragraph');
  const target = edit.historyBlock({ from: block.from, to: block.to });
  const result = edit.submitRange(block.position + 1, block.position + 1, commands.get('code'));
  assert.equal(result.status, 'changed');
  const current = edit.historyBlock(result.splice);
  assert.equal(current.record.type, 'code');
  assert.equal(typeof edit.stageHistoryBlock(current, target, source), 'function');
});

test('140 empty mapped list tail can be removed without whole lexer fallback', () => {
  const source = '# H\n\n- Parent\n  - Child\n  -\n\nNext.\n';
  const edit = createSession(source);
  const record = edit.renderedBlocks().find(entry => entry.listText);
  const nested = record.listText.items[0].nested;
  const empty = nested.items.at(-1).parts[0];
  const result = edit.removeMappedEmptyItem(record.from, empty.run);
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '# H\n\n- Parent\n  - Child\n\nNext.\n');
});

test('140 empty table padding never opens a structural editor', () => {
  assert.equal(surface.includes("if (event.detail === 2 && block?.kind === 'Table')"), true);
  assert.equal(surface.includes("if (event.target.closest('td,th') && tableWordDoubleClick"), true);
  assert.equal(surface.includes("range.collapsed && !callbacks.cellListState(cell, range) && cell.textContent.trim()"), true);
});

test('140 mixed deletion preserves an unselected duplicate', () => {
  const source = '# H\n\n- Same\n- Other\n- Same\n';
  const edit = createSession(source);
  const from = source.indexOf('- Same'), to = source.indexOf('Other') + 'Other'.length;
  const result = edit.deleteListSelection({ from, to: from + 6, text: 'Same', count: 2 },
    { from: source.indexOf('- Other'), to, text: 'Other', count: 1 });
  assert.equal(result.status, 'changed');
  assert.equal(edit.source, '# H\n\n- Same\n');
});

test('140 cross-host deletion only consumes handled list keys', () => {
  assert.equal(surface.includes("!viewer.contains(event.target) || !['Delete', 'Backspace'].includes(event.key) ||"), true);
  assert.equal(surface.includes('!deleteSelectedLists(true)) return;'), true);
  assert.equal(surface.includes("target.type === 'code' ? addCodeHost(projected.body, target)"), true);
});

test('140 forced Advanced Mermaid fallback bypasses the local patch', () => {
  assert.equal(renderer.includes("const typingOwner = forceMode !== 'full' && viewport?.advancedTyping && captureVisualFieldOwner();"), true);
  const patch = between(renderer, 'function patchAdvancedPreview(', 'function patchVisualPlainText(');
  assert.equal(patch.includes("renderMarkdown(source, 'full', viewport)"), true);
});

test('140 Advanced Mermaid declined and rejected patches await exactly one full render and placement', async () => {
  const patch = between(renderer, 'function patchAdvancedPreview(', 'function patchVisualPlainText(');
  for (const rejected of [false, true]) {
    let release, patches = 0, placed = 0, full = 0, logged = 0;
    const completion = new Promise(resolve => { release = resolve; });
    const source = '```mermaid\nA\n```', next = '```mermaid\nB\n```';
    const tab = {}, entry = { source: next, saved: {}, tab, sequence: 1 };
    const projection = { source, tab, sequence: 1, generation: 1,
      blocks: [{ type: 'mermaid', from: 0, to: source.length }] };
    const context = vm.createContext({
      advancedMermaidPending: null, visualRendered: projection, renderGeneration: 2, readingRenderCompletion: null,
      editorPreviewMermaidBusy: () => false, notesPanel: { classList: { contains: () => false } },
      searchPanel: { classList: { contains: () => false } }, advancedPlainParagraph: () => null,
      patchAdvancedMermaid: () => { patches++; return rejected ? Promise.reject(new Error('invalid SVG')) : Promise.resolve(false); },
      ownsAdvancedPreview: () => true, readingViewport: { isPermitCurrent: permit => permit === 1 },
      positionPresentationViewport: () => placed++, console: { error: () => logged++ },
      renderMarkdown: (source, mode, viewport) => {
        assert.equal(source, next); assert.equal(mode, 'full'); full++;
        viewport.permit = 1; viewport.completion = completion;
        return Promise.resolve();
      },
    });

    vm.runInContext(`${patch}\nglobalThis.run=patchAdvancedPreview;`, context);
    assert.equal(context.run(entry, projection, 2, 1, {}), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual([patches, full, placed, logged], [1, 1, 0, rejected ? 1 : 0]);
    let settled = false; context.advancedMermaidPending.promise.then(() => { settled = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    release();
    assert.equal(await context.advancedMermaidPending.promise, false);
    assert.deepEqual([patches, full, placed, logged], [1, 1, 1, rejected ? 1 : 0]);
  }
});

test('140 Advanced large opening keeps table scroll ownership before the split class lands', () => {
  const start = renderer.indexOf('  active: () => isEditMode &&');
  assert.ok(start >= 0);
  const declaration = renderer.slice(start, renderer.indexOf('  frozen:', start));
  const context = vm.createContext({
    isEditMode: true, contentWrapper: { classList: { contains: () => true } },
    window: { markaloo: { wysiwygPocEnabled: true } }, advancedSequence: 1, fileOpenSequence: 1,
  });
  vm.runInContext(`globalThis.run=({${declaration.trim()}}).active;`, context);
  assert.equal(context.run(), true);
  context.advancedSequence = null;
  assert.equal(context.run(), false);
  context.contentWrapper.classList.contains = () => false;
  assert.equal(context.run(), true);
});

test('140 Advanced canonical blank seams select local edits at exact mounted boundaries', () => {
  const method = between(renderer, 'function advancedSeamEdit(', 'function advancedTableCellEdit(');
  const context = vm.createContext({});
  vm.runInContext(`${method}\nglobalThis.run=advancedSeamEdit;`, context);
  const projection = { source: 'left\n\nright', blocks: [{ to: 4 }, { from: 6 }] };
  assert.equal(context.run(projection, 'left\nQ\nright').insert, 'Q');
  assert.equal(context.run(projection, 'left\n\nQ\n\nright').insert, '\nQ\n');
  assert.equal(context.run(projection, 'left\nQQ\nright'), null);
  assert.equal(context.run(projection, 'left\n\nQrght'), null);
  assert.equal(context.run({ ...projection, blocks: [{ to: 3 }, { from: 6 }] }, 'left\nQ\nright'), null);
});

test('140 Advanced plain heading edits keep their exact mounted root and refuse richer Markdown', () => {
  const method = between(renderer, 'function advancedPlainParagraph(', 'function advancedHeadingListParagraph(');
  const context = vm.createContext({
    visualMermaid: { plainProse }, marked: { lexer: text => Lexer.lex(text, { gfm: true }) },
    parseEmojis: text => text, normaliseReloadSnapshot: text => text.replace(/\r\n?/g, '\n'),
    advancedMermaidParagraph: () => false,
  });
  vm.runInContext(`${method}\nglobalThis.run=advancedPlainParagraph;`, context);
  const source = 'Before\n\n## Beginning checkpoint\n\nAfter', from = source.indexOf('##'), to = source.indexOf('\n\nAfter');
  const heading = { type: 'heading', from, to, body: {} };
  const projection = { source, blocks: [{ type: 'paragraph', from: 0, to: 6 }, heading,
    { type: 'paragraph', from: to + 2, to: source.length }] };
  const next = source.replace('checkpoint', 'checkpointQ');
  assert.deepEqual({ ...context.run(projection, next) }, { block: heading, old: 'Beginning checkpoint',
    text: 'Beginning checkpointQ', marker: '## ' });
  assert.equal(context.run(projection, source.replace('checkpoint', 'checkpoint#')), null);
  assert.equal(context.run(projection, source.replace('## ', '# ')), null);
  assert.equal(context.run(projection, source.replace('checkpoint', 'checkpoint&#32;')), null);
});

test('140 Advanced plain prose rejects encoded entities but keeps Unicode literal', () => {
  const method = between(renderer, 'function advancedPlainParagraph(', 'function advancedHeadingListParagraph(');
  const context = vm.createContext({
    visualMermaid: { plainProse }, marked: { lexer: text => Lexer.lex(text, { gfm: true }) },
    parseEmojis: text => text, normaliseReloadSnapshot: text => text.replace(/\r\n?/g, '\n'),
    advancedMermaidParagraph: () => false,
  });
  vm.runInContext(`${method}\nglobalThis.run=advancedPlainParagraph;`, context);
  const source = 'Before\n\nAlpha\n\nAfter', from = source.indexOf('Alpha'), to = from + 5;
  const block = { type: 'paragraph', from, to, body: {} };
  const projection = { source, blocks: [{ type: 'paragraph', from: 0, to: 6 }, block,
    { type: 'paragraph', from: to + 2, to: source.length }] };
  assert.equal(context.run(projection, source.replace('Alpha', 'Alpha&#32;')), null);
  assert.equal(context.run(projection, source.replace('Alpha', 'Alpha🙂')).text, 'Alpha🙂');
});

test('140 Advanced heading scroll rebases the inner text view without moving its ATX marker', () => {
  const method = between(scroll, '  function preparePlainPreviewUpdate(', '  function normalizedRangeBoundary(');
  const source = 'Before\n\n## Beginning checkpoint\n\nAfter';
  const from = source.indexOf('##'), to = source.indexOf('\n\nAfter'), textStart = from + 3;
  const body = { tagName: 'H2', textContent: 'Beginning checkpoint', innerHTML: 'Beginning checkpoint' };
  const binding = { root: true, element: body, kind: 'heading', start: from, end: to, lines: [] };
  const view = { at: offset => textStart + offset };
  const group = { element: body, text: body.textContent, runs: [{ from: 0, display: body.textContent, view }], owners: [] };
  const canonical = { outerHTML: '<h2>Beginning checkpointQ</h2>' };
  const prior = { original: source, source, selection: 1, bindings: [binding], textGroups: [group],
    captureGaps: [], editableTables: new Map(), warnings: new Set() };
  const receipts = new WeakMap([[prior, { groups: [group], gaps: [] }]]);
  const context = vm.createContext({
    committed: prior, sourceTextReceipts: receipts, active: () => true, frozen: () => false, identity: () => 1,
    editor: { value: source.replace('checkpoint', 'checkpointQ') }, Source: class { constructor(text) { this.source = text; } },
    shiftedPreviewViews: new WeakMap(), readingBodies: new WeakMap(), textReceipts: new WeakMap(), invalidate() {},
  });
  vm.runInContext(`${method}\nglobalThis.run=preparePlainPreviewUpdate;`, context);
  const apply = context.run(source, context.editor.value, body, from, to, 'Beginning checkpointQ', '## ');
  assert.equal(typeof apply, 'function');
  const result = apply(canonical);
  assert.equal(result.prior, prior);
  assert.equal(result.source.bindings[0].end, to + 1);
  assert.equal(result.source.editableText[0].runs[0].view.at(0), textStart);
  assert.equal(result.source.editableText[0].runs[0].view.at(1), textStart + 1);
  assert.equal(result.source.editableText[0].canonical, canonical.outerHTML);
});

test('140 Advanced task Enter admits a loose mounted list and still refuses rich task content', () => {
  const method = between(renderer, 'function advancedListEnter(', 'function advancedImageEdit(');
  const raw = '- [x] Confirm the document opened in Reading.\n- [ ] Edit a nested list item and undo the change.\n- [ ] Follow the [middle link][middle].';
  const source = raw + '\n\n[middle]: #middle-checkpoint', at = raw.indexOf('\n');
  const rows = [{}, {}, {}], body = { matches: () => true, querySelectorAll: () => rows,
    querySelector: () => null };
  const projection = { blocks: [{ type: 'list', from: 0, to: raw.length, body }],
    tableLinks: { middle: { href: '#middle-checkpoint', title: null } } };
  const document = { createElement: listTemplate };
  const lexes = [];
  const marked = { lexer: text => { lexes.push(text); return Lexer.lex(text, { gfm: true }); }, parser: tokens => Parser.parse(tokens),
    Lexer, defaults };
  const context = vm.createContext({ marked, document, viewer: { contains: () => true }, sanitizeHtml: html => html,
    normaliseReloadSnapshot: text => text.replace(/\r\n?/g, '\n'), parseEmojis: text => text });
  vm.runInContext(`${method}\nglobalThis.run=advancedListEnter;`, context);
  const result = context.run(projection, source, source.slice(0, at) + '\n' + source.slice(at));
  assert.equal(result.replacement, true);
  assert.equal(result.row, rows[0]);
  assert.equal(result.end, raw.length + 1);
  assert.ok(JSON.stringify(result.tokens.links).includes('middle-checkpoint'));
  assert.equal(lexes.some(text => text === source), false);
  body.querySelector = selector => selector.includes('pre') ? {} : null;
  assert.equal(context.run(projection, source, source.slice(0, at) + '\n' + source.slice(at)), null);
  body.querySelector = () => null;
  const rich = raw.replace('Reading.', '[Reading].');
  const richSource = rich + '\n\n[middle]: #middle-checkpoint';
  const richProjection = { blocks: [{ type: 'list', from: 0, to: rich.length, body }] };
  const richAt = rich.indexOf('\n');
  assert.equal(context.run(richProjection, richSource, richSource.slice(0, richAt) + '\n' + richSource.slice(richAt)), null);
});

test('140 Advanced Enter separates a list Setext heading from its exact thematic break', () => {
  const method = between(renderer, 'function advancedListEnter(', 'function advancedImageEdit(');
  const raw = '- alpha\n  ---\n- beta', at = raw.indexOf('\n'), rows = [{}, {}];
  const body = { matches: () => true, querySelectorAll: () => rows, querySelector: () => null };
  const projection = { blocks: [{ type: 'list', from: 0, to: raw.length, body }] };
  const marked = { lexer: text => Lexer.lex(text, { gfm: true }), parser: tokens => Parser.parse(tokens), Lexer, defaults };
  const context = vm.createContext({ marked, document: { createElement: listTemplate }, viewer: { contains: () => true },
    sanitizeHtml: html => html, normaliseReloadSnapshot: text => text.replace(/\r\n?/g, '\n'), parseEmojis: text => text });
  vm.runInContext(`${method}\nglobalThis.run=advancedListEnter;`, context);
  const result = context.run(projection, raw, raw.slice(0, at) + '\n' + raw.slice(at));
  assert.equal(result.replacement, true);
  assert.equal(result.row, rows[0]);
  assert.equal(result.end, raw.length + 1);
  assert.equal(Parser.parse(result.tokens).includes('<hr>'), true);
  const beta = raw.lastIndexOf('- beta') + '- beta'.length;
  assert.equal(context.run(projection, raw, raw.slice(0, beta) + '\n' + raw.slice(beta)).replacement, false);
});

test('140 Advanced reference-link edge repairs an unresolved mounted list only when its definition exists', () => {
  const method = between(renderer, 'function advancedListTextEdit(', 'function advancedListEnter(');
  const raw = '- [ ] Follow the [middle link][middle].', source = raw + '\n\n[middle]: #middle-checkpoint';
  const at = raw.length, oldText = 'Follow the [middle link][middle].';
  const text = data => ({ nodeType: 3, data, textContent: data });
  const row = { childNodes: [text(' ' + oldText)], closest: () => body, querySelectorAll: () => [] };
  const body = { matches: () => true, querySelectorAll: () => [row] };
  const projection = { blocks: [{ type: 'list', from: 0, to: raw.length, body }],
    tableLinks: { middle: { href: '#middle-checkpoint', title: null } } };
  const marked = { lexer: value => Lexer.lex(value, { gfm: true }), Lexer, defaults };
  const context = vm.createContext({ marked, window: {}, viewer: { contains: () => true },
    Node: { TEXT_NODE: 3 }, parseEmojis: value => value, normaliseReloadSnapshot: value => value.replace(/\r\n?/g, '\n') });
  vm.runInContext(`${method}\nglobalThis.run=advancedListTextEdit;`, context);
  const edit = context.run(projection, source, source.slice(0, at) + 'Q' + source.slice(at));
  assert.equal(edit.unresolved, true);
  assert.ok(JSON.stringify(edit.tokens.links).includes('middle-checkpoint'));
  assert.ok(Parser.parse(edit.tokens).includes('href="#middle-checkpoint"'));
  const suffix = text('.'), anchor = { textContent: 'middle link', closest: () => row,
    getAttribute: () => '#middle-checkpoint', nextSibling: suffix };
  row.querySelectorAll = () => [anchor];
  row.childNodes = [text(' Follow the '), anchor, suffix];
  const resolved = context.run(projection, source, source.slice(0, at) + 'Q' + source.slice(at));
  assert.equal(resolved.unresolved, undefined);
  assert.equal(resolved.node, suffix);
  assert.equal(resolved.text, '.Q');
});

test('140 an escaped sole numbered item can be staged beside reference definitions', () => {
  const method = between(renderer, 'function stageVisualProseRange(', 'function patchVisualCode(');
  assert.match(method, /!referenceSyntax\.test\(previous\) \|\| emptyOrderedEscape/);
  assert.match(method, /!referenceSyntax\.test\(raw\) \|\| emptyOrderedEscape/);
  const proof = between(renderer, '  const bareOrdered =', '  const referenceSafe =');
  const context = vm.createContext({});
  vm.runInContext(`globalThis.run=(previous,raw)=>{${proof};return emptyOrderedEscape;};`, context);
  assert.equal(context.run('1.', '1. \\-'), true);
  assert.equal(context.run('1. \\-', '1.'), true);
  assert.equal(context.run('1.', '1. &#32;'), true);
  assert.equal(context.run('1.', '2. \\-'), false);
  assert.equal(context.run('1. A', '1. \\-'), false);
});

test('140 Advanced seam refuses nested list text and prose-before-image absorption', () => {
  const seam = between(renderer, 'function advancedSeamEdit(', 'function patchAdvancedSeam(');
  const patch = between(renderer, 'function patchAdvancedSeam(', 'function advancedTableCellEdit(');
  const row = { children: [], querySelector: () => ({ firstChild: { nodeType: 3 }, parentElement: row, childNodes: [{ nodeType: 3 }] }) };
  const left = { type: 'list', from: 0, to: 4, body: { children: [row] } };
  const right = { type: 'list', from: 6, to: 11, body: {} };
  const context = vm.createContext({
    visualRendered: null, renderGeneration: 2, ownsAdvancedPreview: () => true,
    readingDiagramWrappers: new Map(), readingGeneratedContainers: new Map(),
    projectedImageInsertionSlot: () => ({ parent: {}, reference: null }),
    Node: { TEXT_NODE: 3 }, beginProjectedViewerMutation() {}, visualCanonical: new Map(),
    normaliseReloadSnapshot: value => value.replace(/\r\n?/g, '\n'),
  });
  const parent = {};
  left.body.parentElement = parent; right.body.parentElement = parent;
  context.projectedImageInsertionSlot = () => ({ parent, reference: null });
  vm.runInContext(`${seam}\n${patch}\nglobalThis.run=patchAdvancedSeam;`, context);
  const projection = { source: 'left\n\nright', generation: 1, blocks: [left, right] };
  context.visualRendered = projection;
  row.querySelector = selector => selector === 'ul,ol' ? {} : null;
  assert.equal(context.run({}, projection, 2, null, {}, 'left\nQ\nright'), false);
  const image = { tagName: 'IMG' }, imageBody = { tagName: 'P', children: [image], firstElementChild: image, querySelector: () => image, parentElement: parent };
  const prose = { type: 'paragraph', from: 0, to: 4, body: { parentElement: parent } };
  const picture = { type: 'paragraph', from: 6, to: 11, body: imageBody };
  const imageProjection = { source: 'left\n\nright', generation: 1, blocks: [prose, picture] };
  context.visualRendered = imageProjection;
  assert.equal(context.run({}, imageProjection, 2, null, {}, 'left\nQ\nright'), false);
});

test('140 Advanced first key splices LF source without building a whole-document offset array', () => {
  const method = between(formatting, '  function spliceInput(', '  // Only edited cells');
  const context = vm.createContext({ sourceView: () => { throw new Error('whole offset scan'); },
    normalise: value => value.replace(/\r\n?/g, '\n'), fail: message => { throw new Error(message); } });
  vm.runInContext(`${method}\nglobalThis.run=spliceInput;`, context);
  assert.equal(context.run('left\nright', 5, 5, 'Q'), 'left\nQright');
  assert.equal(context.run('left\nright', 5, 5, '\n'), 'left\n\nright');
  context.sourceView = source => ({ text: source.replace(/\r\n/g, '\n'), offsets: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11] });
  assert.equal(context.run('left\r\nright', 5, 5, '\n'), 'left\r\n\r\nright');
});

test('140 wide Advanced table key avoids breakout remeasurement for a single nonspace edit', () => {
  const patch = between(renderer, 'function patchAdvancedPreview(', 'function patchVisualPlainText(');
  assert.equal(patch.includes('if (block.body.rows.length <= 20 || from !== to || insert.length !== 1 || /\\s/.test(insert) || wideToken)'), true);
  assert.equal(patch.includes('advancedTableLayoutTimers.set(prepared.wrapper, setTimeout'), true);
});
