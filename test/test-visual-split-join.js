"use strict";
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const surface = readFileSync(path.join(__dirname, "..", "poc", "wysiwyg", "markaloo.mjs"), "utf8");
const first = surface.indexOf("  viewer.addEventListener('beforeinput'");
const last = surface.indexOf("  viewer.addEventListener('input'", first);
assert.ok(first >= 0 && last > first, "the shipping beforeinput handler must be present");

function backspace({ receipt, trusted = true, composing = false, selected = false } = {}) {
  const element = {}, calls = [];
  const host = { element, position: 7, node: { type: { name: "paragraph" }, content: { size: 4 }, textContent: "Beta" },
    block: { type: "paragraph" } };
  const join = { status: "changed", caret: { from: 0, item: null, anchor: 5, head: 5 } };
  let handler;
  const context = {
    viewer: { addEventListener(type, fn) { assert.equal(type, "beforeinput"); handler = fn; } },
    shell: { hidden: false }, current: () => true, composing, tableInput: null, gap: null,
    document: { activeElement: element, getSelection: () => ({ isCollapsed: !selected }) },
    listTextHosts: new Map(), splitReceipt: receipt, graphemes: new Intl.Segmenter(),
    selectionPoints: () => null, hostFor: target => target === element ? host : null, readSelection: value => value,
    session: {
      state: {
        selection: { empty: !selected, from: 7, to: selected ? 9 : 7 },
        tr: { delete: (from, to) => ({ from, to }) },
      },
      joinSplit(value) {
        return value === receipt && receipt ? join : null;
      },
    },
    presentResult: (result, caret) => {
      assert.equal(result, join);
      assert.equal(caret, join.caret);
      calls.push("join");
    },
    submit: tr => calls.push(tr),
  };
  vm.runInNewContext(surface.slice(first, last), context);
  handler({ target: element, isTrusted: trusted, inputType: "deleteContentBackward",
    preventDefault: () => calls.push("preventDefault") });
  return calls;
}

test("Visual boundary Backspace presents the trusted split join", () => {
  assert.deepEqual(backspace({ receipt: {} }), ["preventDefault", "join"]);
});

test("Visual boundary Backspace leaves an unproved start alone", () => {
  assert.deepEqual(backspace(), ["preventDefault"]);
});

test("Visual boundary Backspace preserves selection and IME routing", () => {
  assert.deepEqual(backspace({ receipt: {}, selected: true }), ["preventDefault", { from: 7, to: 9 }]);
  assert.deepEqual(backspace({ receipt: {}, composing: true }), ["preventDefault"]);
  assert.deepEqual(backspace({ receipt: {}, trusted: false }), ["preventDefault"]);
});
