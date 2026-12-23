"use strict";
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const surface = readFileSync(path.join(__dirname, "..", "poc", "wysiwyg", "markaloo.mjs"), "utf8");
function section(start, end) {
  const first = surface.indexOf(start), last = surface.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, `missing shipping Visual code: ${start}`);
  return surface.slice(first, last);
}

function selectionFixture(kind, { current = true, composing = false } = {}) {
  const calls = [], table = {}, cell = {}, bullet = {};
  const element = { closest: selector => selector === "td,th" && kind === "cell" ? cell :
    selector === "table" && kind === "row" ? table : null };
  const text = { nodeType: 3, parentElement: element };
  const range = { commonAncestorContainer: text };
  const selection = { rangeCount: 1, anchorNode: text, focusNode: text, getRangeAt: () => range };
  const node = { type: {} }, block = { from: 548, node }, point = { item: null, block };
  const context = {
    current: () => { calls.push("authority"); return current; }, composing,
    document: { getSelection: () => selection }, Node: { ELEMENT_NODE: 1 },
    viewer: { contains: node => node === cell || node === table },
    selectionPoints: () => { calls.push("prose selection"); return kind === "paragraph" ? { start: point, end: point } : null; },
    mappedSelection: () => { calls.push("mapped selection"); return kind === "bullet" ? { anchor: 4 } : null; },
    mappedPoint: () => ({ block: { listText: {} }, run: 89 }),
    listTextLocation: () => ({ plan: block }),
    schema: { nodes: { bullet_list: node.type, ordered_list: {} } },
    tableControls: new Map([["bullet", { element: bullet, label: "Bullet" }]]),
    tableActionReason: () => "",
    callbacks: { cellListState: () => "bullet", actionMessage: () => "" },
    cellCommands: new Map(),
  };
  vm.createContext(context);
  vm.runInContext(section("function selectedTableCell()", "  function tableActionReason"), context);
  vm.runInContext(section("function syncTableToolbar()", "  document.addEventListener('selectionchange'"), context);
  return { calls, bullet, cell, range, selection, selected: context.selectedTableCell, sync: context.syncTableToolbar };
}

for (const kind of ["paragraph", "bullet"]) {
  test(`Non-table ${kind} caret classification skips the exact-source read`, () => {
    const { selected, calls } = selectionFixture(kind);
    assert.equal(selected(), null);
    assert.deepEqual(calls, []);
  });
}

test("Table caret and row selections still require current authority and no IME", () => {
  for (const kind of ["cell", "row"]) {
    const { selected, calls, cell, range, selection } = selectionFixture(kind);
    const result = selected();
    assert.equal(result.cell, kind === "cell" ? cell : null);
    assert.equal(result.range, range);
    assert.equal(result.selection, selection);
    assert.deepEqual(calls, ["authority"]);
    assert.equal(selectionFixture(kind, { current: false }).selected(), null);
    assert.equal(selectionFixture(kind, { composing: true }).selected(), null);
  }
});

for (const kind of ["paragraph", "bullet"]) {
  test(`Visual toolbar checks ${kind} selection authority once`, () => {
    const { sync, calls, bullet } = selectionFixture(kind);
    sync();
    assert.equal(bullet.ariaPressed, String(kind === "bullet"));
    assert.deepEqual(calls, ["authority", "prose selection", "mapped selection"]);
    const stale = selectionFixture(kind, { current: false });
    stale.sync();
    assert.equal(stale.bullet.ariaPressed, "false");
    assert.deepEqual(stale.calls, ["authority"]);
  });
}

function focusFixture(kind, { current = true, composing = false, contextTarget = null, blockedImage = false } = {}) {
  const calls = [], target = { matches: selector => selector === "td,th" && kind === "cell" };
  let handler;
  const state = {
    viewer: { addEventListener(type, fn) { assert.equal(type, "focusin"); handler = fn; } },
    current: () => { calls.push("authority"); return current; }, composing, tableInput: null,
    isTableInput: cell => cell === target,
    focusTableInput: cell => { assert.equal(cell, target); calls.push("enable cell"); },
    document: { getSelection: () => ({ collapse(cell, offset) {
      assert.equal(cell, target);
      assert.equal(offset, 0);
      calls.push("place cell caret");
    } }) },
    imageHosts: new Map(kind === "image" ? [[target, {}]] : []),
    selectImage(image) { assert.ok(image === target || image === null); calls.push(image ? "select image" : "clear image"); },
    activeImage: null, blockedImage, contextTarget,
    hostFor: node => kind === "paragraph" && node === target ? {} : null,
  };
  vm.runInNewContext(section("  viewer.addEventListener('focusin'", "  viewer.addEventListener('beforeinput'"), state);
  handler({ target });
  return { calls, contextTarget: state.contextTarget, blockedImage: state.blockedImage };
}

for (const kind of ["paragraph", "bullet"]) {
  test(`First focus on ${kind} text skips an idle contextual authority check`, () => {
    const result = focusFixture(kind);
    assert.ok(!result.calls.includes("authority"));
    assert.equal(result.contextTarget, null);
    assert.equal(result.blockedImage, false);
  });
}

test("Contextual focus still admits only current table, image and context actions", () => {
  assert.deepEqual(focusFixture("cell").calls, ["authority", "enable cell", "place cell caret"]);
  assert.deepEqual(focusFixture("image").calls, ["authority", "select image"]);
  const contextTarget = {};
  assert.deepEqual(focusFixture("paragraph", { contextTarget }),
    { calls: ["authority", "clear image"], contextTarget: null, blockedImage: false });
  assert.deepEqual(focusFixture("paragraph", { contextTarget, blockedImage: true }),
    { calls: ["authority", "clear image"], contextTarget: null, blockedImage: false });
  assert.deepEqual(focusFixture("paragraph", { current: false, contextTarget }),
    { calls: ["authority"], contextTarget, blockedImage: false });
  assert.equal(focusFixture("bullet", { contextTarget }).contextTarget, contextTarget);
  assert.deepEqual(focusFixture("cell", { current: false }).calls, ["authority"]);
  assert.ok(!focusFixture("image", { composing: true }).calls.includes("select image"));
});
