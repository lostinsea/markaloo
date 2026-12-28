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
