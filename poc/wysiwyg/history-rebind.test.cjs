const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'markaloo.mjs'), 'utf8');
const start = source.indexOf('    restoreListHistory(snapshot, source, rendered) {');
const end = source.indexOf('    visibleListRowOffset(', start);
assert.ok(start >= 0 && end > start);
const method = source.slice(start, end);

function fixture(replaced = true) {
  const oldParagraph = { isConnected: true }, oldHeading = { isConnected: true }, oldCode = { isConnected: true };
  const paragraph = replaced ? { tagName: 'P', isConnected: true } : oldParagraph;
  const heading = replaced ? { tagName: 'H2', isConnected: true } : oldHeading;
  const code = replaced ? { isConnected: true } : oldCode;
  const pre = { tagName: 'PRE', isConnected: true, querySelector: () => code };
  const block = (body, from, type, attrs = {}) => ({ body, from, to: from + 10, type,
    position: from, node: { type: { name: type, spec: { code: type === 'code' } }, attrs } });
  const old = [block(oldParagraph, 10, 'paragraph'), block(oldHeading, 30, 'heading', { level: 2 }),
    block(oldCode, 50, 'code')];
  const next = [block(paragraph, 10, 'paragraph'), block(heading, 30, 'heading', { level: 2 }),
    block(pre, 50, 'code')];
  const hosts = new Map([[oldParagraph, { block: old[0], position: 11 }],
    [oldHeading, { block: old[1], position: 31 }], [oldCode, { block: old[2], position: 51 }]]);
  const context = vm.createContext({
    mapping: { blocks: old }, hosts, listTextHosts: new Map(), imageHosts: new Map(), keyboardTables: new Map(),
    session: { restore: () => true, renderedBlocks: () => next },
    addHost: (element, position, node, block) => hosts.set(element, { block, position }),
    addCodeHost: (element, block) => hosts.set(code, { block, position: block.position + 1 }),
  });
  vm.runInContext(`globalThis.restore=({${method}}).restoreListHistory;`, context);
  return { context, hosts, oldParagraph, oldHeading, oldCode, paragraph, heading, code, next };
}

test('list history rebinds replaced paragraph, heading and code hosts', () => {
  const f = fixture();
  assert.equal(f.context.restore({ source: 'same' }, 'same', { blocks: f.next }), true);
  for (const old of [f.oldParagraph, f.oldHeading, f.oldCode]) assert.equal(f.hosts.has(old), false);
  for (const current of [f.paragraph, f.heading, f.code]) assert.equal(f.hosts.has(current), true);
});

test('list history retains an unchanged mounted projection', () => {
  const f = fixture(false);
  const rendered = f.context.mapping;
  assert.equal(f.context.restore({ source: 'same' }, 'same', rendered), true);
  assert.equal(f.hosts.has(f.oldParagraph), true);
});
