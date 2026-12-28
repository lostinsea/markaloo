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

function fixture(width = 120, labelWidth = 90) {
  const label = { textContent: 'Intake check 00', getBoundingClientRect: () => ({ width: labelWidth }),
    currentCSSZoom: 1, getAttribute: () => null, setAttribute() {} };
  const rect = { getBoundingClientRect: () => ({ width }) };
  const node = { id: 'flowchart-n0-0', querySelector: selector => selector === '.nodeLabel' ? label : selector === 'rect' ? rect : null };
  const svg = { querySelectorAll: () => [node] };
  const context = vm.createContext({
    document: { createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 5 }) }) }) },
    getComputedStyle: () => ({ font: '10px monospace' }),
    beginProjectedViewerMutation: () => {},
  });
  vm.runInContext(`${helper}\nglobalThis.patch=patchAdvancedMermaidLabel;`, context);
  return { context, label, svg };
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
});
