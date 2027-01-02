const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../src/renderer.js'), 'utf8');
const start = source.indexOf('function patchAdvancedMermaidLabel(');
const end = source.indexOf('function patchAdvancedPreview(', start);
assert.ok(start >= 0 && end > start);
const helper = source.slice(start, end);

function fixture(width = 120, labelWidth = 90, viewport = false) {
  const label = { textContent: 'Intake check 00', getBoundingClientRect: () => ({ width: labelWidth }),
    currentCSSZoom: 1, getAttribute: () => null, setAttribute() {} };
  const rect = { getBoundingClientRect: () => ({ left: -width / 2, right: width / 2, width }) };
  let foreign;
  if (viewport) {
    const attrs = { x: '0', width: String(labelWidth) };
    foreign = { width: { baseVal: { value: labelWidth } }, getAttribute: name => attrs[name],
      setAttribute(name, value) { attrs[name] = String(value); if (name === 'width') this.width.baseVal.value = Number(value); },
      removeAttribute(name) { delete attrs[name]; },
      getBoundingClientRect: () => { const left = -labelWidth / 2 + Number(attrs.x || 0);
        return { left, right: left + foreign.width.baseVal.value }; } };
    label.closest = () => foreign;
  }
  const node = { id: 'flowchart-n0-0', querySelector: selector => selector === '.nodeLabel' ? label : selector === 'rect' ? rect : null };
  const svg = { querySelectorAll: () => [node] };
  const context = vm.createContext({
    document: { createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 5 }) }) }),
      createRange: () => ({ selectNodeContents() {}, getClientRects: () => {
        const width = label.textContent.length * 5, bounds = foreign?.getBoundingClientRect();
        const left = bounds ? bounds.left + (foreign.width.baseVal.value - width) / 2 : 0;
        return [{ left, right: left + width, width, height: 10 }];
      } }) },
    getComputedStyle: () => ({ font: '10px monospace' }),
    beginProjectedViewerMutation: () => {},
  });
  vm.runInContext(`${helper}\nglobalThis.patch=patchAdvancedMermaidLabel;`, context);
  return { context, label, svg, foreign };
}
const before = 'flowchart LR\nn0["Intake check 00"]\nn1["Neighbor"]';
const after = 'flowchart LR\nn0["IntakQe check 00"]\nn1["Neighbor"]';
const range = { from: 0, to: before.length };

test('Mermaid label-only edit patches a fitting mounted label', () => {
  const f = fixture();
  assert.equal(f.context.patch({}, f.svg, before, after, range), true);
  assert.equal(f.label.textContent, 'IntakQe check 00');
});

test('Mermaid label edit refuses overflow and structural changes', () => {
  const f = fixture(75, 75);
  assert.equal(f.context.patch({}, f.svg, before, after, range), false);
  assert.equal(f.label.textContent, 'Intake check 00');
  assert.equal(f.context.patch({}, f.svg, before, after.replace('n1["Neighbor"]', 'n2["Neighbor"]'), range), false);
  const slack = fixture(120, 90);
  const longer = before.replace('Intake check 00', 'Intake check 00000000');
  assert.equal(slack.context.patch({}, slack.svg, before, longer, range), false);
  const viewport = fixture(120, 90, true);
  assert.equal(viewport.context.patch({}, viewport.svg, before, longer, range), true);
});

test('Mermaid label edit falls back when a later duplicate declaration is effective', () => {
  const f = fixture();
  const duplicate = before + '\nn0["Effective"]';
  const edited = after + '\nn0["Effective"]';
  assert.equal(f.context.patch({}, f.svg, duplicate, edited, { from: 0, to: duplicate.length }), false);
  const sameLine = before.replace('n0["Intake check 00"]', 'n0["Intake check 00"]; n0["Effective"]');
  const sameLineEdit = after.replace('n0["IntakQe check 00"]', 'n0["IntakQe check 00"]; n0["Effective"]');
  assert.equal(f.context.patch({}, f.svg, sameLine, sameLineEdit, { from: 0, to: sameLine.length }), false);
  const effective = 'n0["Earlier"]\n' + before;
  const effectiveEdit = 'n0["Earlier"]\n' + after;
  assert.equal(f.context.patch({}, f.svg, effective, effectiveEdit, { from: 0, to: effective.length }), true);
});

test('Mermaid label resize stays centered in a translated label group', () => {
  const f = fixture(120, 90, true);
  const longer = before.replace('Intake check 00', 'Intake check 00000000');
  assert.equal(f.context.patch({}, f.svg, before, longer, range), true);
  assert.equal(Number(f.foreign.getAttribute('x')), -8);
  assert.equal(f.foreign.getBoundingClientRect().left, -53);
  assert.equal(f.foreign.getBoundingClientRect().right, 53);
});

test('Mermaid label edit falls back when an unquoted declaration overrides it', () => {
  const f = fixture();
  const duplicate = before + '\nn0[Ready]';
  const edited = after + '\nn0[Ready]';
  assert.equal(f.context.patch({}, f.svg, duplicate, edited, { from: 0, to: duplicate.length }), false);
});

test('Mermaid label preflight proves fit without mutating the mounted label', () => {
  const f = fixture(120, 90, true);
  const longer = before.replace('Intake check 00', 'Intake check 00000000');
  assert.equal(f.context.patch({}, f.svg, before, longer, range, false), true);
  assert.equal(f.label.textContent, 'Intake check 00');
  assert.equal(f.foreign.getAttribute('width'), '90');
  assert.equal(f.foreign.getAttribute('x'), '0');
  assert.equal(f.context.patch({}, f.svg, before, longer, range), true);
  assert.equal(f.label.textContent, 'Intake check 00000000');
});

test('Visual Mermaid stages a fitting label without a second drawing and validates with parse', () => {
  const stage = source.slice(source.indexOf('async function stageVisualMermaid('), source.indexOf('function visualMermaidLabelEdit('));
  assert.match(stage, /patchAdvancedMermaidLabel\(pre, originalSvg, exact, candidate, range, false\)/);
  assert.ok(stage.indexOf('if (label) return') < stage.indexOf('await queueMermaidWork'));
  assert.match(source, /validated = await validateMermaidDialogCode\(code, !!\(labelEdit \|\| visual && candidate !== null\), session\)/);
  assert.match(source, /if \(parseOnly\) return await mermaid\.parse\(code, \{ suppressErrors: false \}\) !== false/);
});

test('Advanced Mermaid keeps an exact syntax-error SVG mounted instead of forcing whole-viewer fallback', async () => {
  const patch = source.slice(source.indexOf('async function patchAdvancedMermaid('), source.indexOf('function patchAdvancedMermaidLabel('));
  const before = 'flowchart LR\nA[Database replica]', after = 'flowchart LR\nA[DB (x)]';
  const svg = { localName: 'svg', getAttribute: name => name === 'aria-roledescription' ? 'error' : null };
  const original = {};
  const pre = { firstElementChild: original, dataset: {}, parentElement: {}, innerHTML: 'error SVG',
    get children() { return [this.firstElementChild]; }, replaceChildren(value) { this.firstElementChild = value; } };
  const wrapper = { parentElement: {}, childNodes: [pre, {}], querySelector: () => ({}),
    cloneNode() { return { childNodes: [], append(...nodes) { this.childNodes.push(...nodes); for (const node of nodes) node.parentElement = this; } }; },
    replaceWith(replacement) { this.replacement = replacement; } };
  pre.parentElement = wrapper;
  const projection = { source: before, sequence: 1, blocks: [{ type: 'mermaid', from: 0, to: before.length, body: pre }] };
  const canonical = { dataset: { mermaidSrc: after }, innerHTML: 'canonical', outerHTML: 'canonical' };
  const context = vm.createContext({
    visualRendered: projection, renderGeneration: 2, ownsAdvancedPreview: () => true,
    visualSpecialBlockWitness: () => ({ replacement: { body: after } }),
    readingDiagramWrappers: new Map([[pre, wrapper]]), renderedBookmarkSvgs: new Map([[pre, original]]),
    viewer: { contains: () => true }, document: { createElement: () => ({ set innerHTML(value) { this.firstElementChild = canonical; } }) },
    sanitizeHtml: value => value, mermaidPreMarkup: value => value, _blockHash: () => 'hash',
    mermaidDocumentMeasurement: () => ({}), viewerMermaidColumnWidth: () => 100,
    patchAdvancedMermaidLabel: () => false, queueMermaidWork: fn => fn(),
    measureMermaidAtDocumentScale: async (entries, options) => {
      assert.equal(options.suppressErrors, true); return [{ clone: { children: [svg], firstElementChild: svg } }];
    },
    beginProjectedViewerMutation() {}, visualCanonical: new Map(), diagramFenceBodies: new Map([[pre, 'old']]),
    rememberReadingMermaidSvg() {}, mermaidSvgCache: new Map(), applyMermaidBreakout() {}, publishBreakoutBudget: () => ({}),
    admitVisualProjection: () => ({}), tocTracking: { invalidate() {} },
  });
  vm.runInContext(`${patch}\nglobalThis.patch=patchAdvancedMermaid;`, context);
  assert.equal(await context.patch({ source: after, sequence: 1 }, projection, 2, {}, after), true);
  assert.equal(pre.firstElementChild, svg);
  assert.equal(context.mermaidSvgCache.get(after), 'error SVG');
  assert.equal(pre.parentElement, wrapper.replacement);
});

test('Advanced Mermaid keeps an already rejected wrapper across later invalid keys', async () => {
  const patch = source.slice(source.indexOf('async function patchAdvancedMermaid('), source.indexOf('function patchAdvancedMermaidLabel('));
  const before = 'flowchart LR\nA[DB (]', after = 'flowchart LR\nA[DB (x)]';
  const svg = { localName: 'svg', getAttribute: name => name === 'aria-roledescription' ? 'error' : null };
  const pre = { firstElementChild: svg, dataset: {}, parentElement: {}, innerHTML: 'error SVG',
    get children() { return [this.firstElementChild]; }, replaceChildren(value) { this.firstElementChild = value; } };
  const wrapper = { parentElement: {}, querySelector: () => ({}), cloneNode() { assert.fail('must not replace an already rejected wrapper'); } };
  pre.parentElement = wrapper;
  const projection = { source: before, sequence: 1, blocks: [{ type: 'mermaid', from: 0, to: before.length, body: pre }] };
  const canonical = { dataset: { mermaidSrc: after }, innerHTML: 'canonical', outerHTML: 'canonical' };
  const context = vm.createContext({
    visualRendered: projection, renderGeneration: 2, ownsAdvancedPreview: () => true,
    visualSpecialBlockWitness: () => ({ replacement: { body: after } }),
    readingDiagramWrappers: new Map([[pre, wrapper]]), renderedBookmarkSvgs: new Map(),
    viewer: { contains: () => true }, document: { createElement: () => ({ set innerHTML(value) { this.firstElementChild = canonical; } }) },
    sanitizeHtml: value => value, mermaidPreMarkup: value => value, _blockHash: () => 'hash',
    mermaidDocumentMeasurement: () => ({}), viewerMermaidColumnWidth: () => 100,
    patchAdvancedMermaidLabel: () => false, queueMermaidWork: fn => fn(),
    measureMermaidAtDocumentScale: async () => [{ clone: { children: [{}, svg], querySelector: () => svg } }],
    beginProjectedViewerMutation() {}, visualCanonical: new Map(), diagramFenceBodies: new Map([[pre, 'old']]),
    rememberReadingMermaidSvg() {}, mermaidSvgCache: new Map(), applyMermaidBreakout() {}, publishBreakoutBudget: () => ({}),
    admitVisualProjection: () => ({}), tocTracking: { invalidate() {} },
  });
  vm.runInContext(`${patch}\nglobalThis.patch=patchAdvancedMermaid;`, context);
  assert.equal(await context.patch({ source: after, sequence: 1 }, projection, 2, {}, after), true);
  assert.equal(pre.parentElement, wrapper);
  assert.equal(pre.firstElementChild, svg);
});
